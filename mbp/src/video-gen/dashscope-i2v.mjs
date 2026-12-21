/**
 * MAIBuild adaptation of the MAICut image-to-video adapter (src/ai/image-to-video.ts in liguanglong11/MAICut).
 *
 * What is reused from MAICut:
 *   - DashScope (Alibaba Bailian) async video-synthesis flow: local file -> temporary OSS upload -> submit task
 *     -> poll task status -> download the result -> content-hash cache.
 *   - cost estimation and a hard cost ceiling before submission.
 *   - ffmpeg fallback that turns a still into a static clip when generation is unavailable.
 *
 * What is changed for MAIBuild:
 *   - the default prompt and the whole framing are architectural, not portrait talking-head;
 *   - a design-fidelity contract: the caller must pass the reference frame and declare that the clip is
 *     an artistic concept shot unless a fidelity check has been run;
 *   - the cost ceiling defaults to 0, so the adapter refuses to spend unless a human authorises a budget;
 *   - no key is read from a project .env file; the key must be supplied explicitly by the caller.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join } from 'node:path';

const BASE = 'https://dashscope.aliyuncs.com';
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);

export const DEFAULT_ARCHITECTURAL_PROMPT =
  '保持建筑与室内的几何、墙体、门窗、家具位置、材质和光线不变；镜头做缓慢平滑的前推或横移；'
  + '不要改变布局，不要新增或删除家具，不要切换镜头，不要出现人物，不要变形；画面稳定，真实摄影质感。';

export function estimateCostUsd({ durationSec, pricePerSec = Number(process.env.WAN_I2V_PRICE_PER_SEC ?? 0.036) }) {
  return +(pricePerSec * durationSec).toFixed(4);
}

/** Hard gate: MAIBuild does not spend money without an explicit human authorisation. */
export function assertAuthorised({ durationSec, maxCostUsd = Number(process.env.MAIBUILD_I2V_MAX_COST_USD ?? 0) }) {
  const est = estimateCostUsd({ durationSec });
  if (!(maxCostUsd > 0)) throw new Error(`i2v blocked: no authorised budget (max ${maxCostUsd} USD, estimate ${est} USD)`);
  if (est > maxCostUsd) throw new Error(`i2v blocked: estimate ${est} USD exceeds authorised ${maxCostUsd} USD`);
  return est;
}

async function uploadTempFile(file, key, model) {
  const policyRes = await fetch(`${BASE}/api/v1/uploads?action=getPolicy&model=${encodeURIComponent(model)}`, {
    headers: { Authorization: `Bearer ${key}`, 'X-DashScope-OssResourceResolve': 'enable' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!policyRes.ok) throw new Error(`upload policy failed ${policyRes.status}`);
  const policy = (await policyRes.json()).data;
  const objectKey = `${policy.upload_dir}/${file.split('/').pop()}`;
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    OSSAccessKeyId: policy.oss_access_key_id, policy: policy.policy, Signature: policy.signature, key: objectKey,
    'x-oss-object-acl': policy.x_oss_object_acl, 'x-oss-forbid-overwrite': policy.x_oss_forbid_overwrite,
    success_action_status: '200',
  })) fd.append(k, v);
  fd.append('file', new Blob([readFileSync(file)]), file.split('/').pop());
  const up = await fetch(policy.upload_host, { method: 'POST', body: fd, signal: AbortSignal.timeout(120_000) });
  if (!up.ok) throw new Error(`temp upload failed ${up.status}`);
  return `oss://${objectKey}`;
}

/**
 * Generate a short clip from a reference frame.
 * The caller must pass `referenceFrame` (a real render of the design) and `fidelityChecked`.
 * Without `fidelityChecked: true` the result is labelled artistic and must not be presented as an accurate design view.
 */
export async function imageToVideo({
  referenceFrame, prompt = DEFAULT_ARCHITECTURAL_PROMPT, durationSec = 5, apiKey, cacheDir,
  model = process.env.WAN_I2V_MODEL ?? 'wan2.6-i2v-flash', resolution = process.env.WAN_I2V_RESOLUTION ?? '720P',
  maxCostUsd, fidelityChecked = false,
}) {
  if (!referenceFrame || !existsSync(referenceFrame)) throw new Error('reference frame missing');
  if (!IMAGE_EXT.has(extname(referenceFrame).toLowerCase())) throw new Error('reference frame must be jpg/png/webp/bmp');
  if (statSync(referenceFrame).size > 10 * 1024 * 1024) throw new Error('reference frame exceeds the 10MB limit');
  if (!apiKey) throw new Error('no api key supplied; MAIBuild does not read keys from project files');
  const costUsd = assertAuthorised({ durationSec, maxCostUsd });
  const key = createHash('sha1').update(JSON.stringify({ model, resolution, prompt, durationSec, file: `${referenceFrame}|${statSync(referenceFrame).size}` })).digest('hex').slice(0, 20);
  mkdirSync(cacheDir, { recursive: true });
  const cacheFile = join(cacheDir, `${key}.mp4`);
  if (existsSync(cacheFile)) return { file: cacheFile, model, durationSec, costUsd: 0, cached: true, fidelityChecked };

  const imgUrl = await uploadTempFile(referenceFrame, apiKey, model);
  const sub = await fetch(`${BASE}/api/v1/services/aigc/video-generation/video-synthesis`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-DashScope-Async': 'enable', 'X-DashScope-OssResourceResolve': 'enable' },
    body: JSON.stringify({ model, input: { prompt, negative_prompt: '变形, 改变布局, 新增家具, 删除家具, 镜头切换, 人物, 模糊, 低质量', img_url: imgUrl },
      parameters: { resolution, duration: durationSec, prompt_extend: false, watermark: false } }),
    signal: AbortSignal.timeout(60_000),
  });
  const sj = await sub.json().catch(() => ({}));
  const taskId = sj?.output?.task_id;
  if (!sub.ok || !taskId) throw new Error(`submit failed ${sub.status}: ${sj?.message ?? sj?.code ?? ''}`);
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    const q = await fetch(`${BASE}/api/v1/tasks/${encodeURIComponent(taskId)}`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(60_000) });
    const qj = await q.json().catch(() => ({}));
    const st = String(qj?.output?.task_status ?? 'UNKNOWN');
    if (st === 'SUCCEEDED') {
      const url = String(qj?.output?.video_url ?? '');
      if (!url) throw new Error('succeeded but no video_url');
      const vr = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!vr.ok) throw new Error(`download failed ${vr.status}`);
      const buffer = Buffer.from(await vr.arrayBuffer());
      writeFileSync(cacheFile, buffer);
      return { file: cacheFile, model, durationSec, costUsd, cached: false, fidelityChecked };
    }
    if (st === 'FAILED' || st === 'UNKNOWN') throw new Error(`generation failed: ${qj?.output?.message ?? qj?.output?.code ?? st}`);
  }
  throw new Error('generation timed out after 10 minutes');
}

/** Fallback used by MAICut and kept here: a still turned into a static clip. */
export function imageToStaticClip(imageFile, out, durationSec = 5, width = 1280, height = 720) {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-i', imageFile,
    '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
    '-t', String(durationSec), '-r', '30', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', out],
  { maxBuffer: 32 * 1024 * 1024, timeout: 120_000 });
  return out;
}
