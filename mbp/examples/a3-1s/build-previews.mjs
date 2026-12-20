// Build A3-1S previews by REUSING the current three.js viewer.
// The only change is a small appended overlay HUD + translucent zone planes;
// viewer/viewer.js is NOT modified or rewritten.
//
// Usage: node mbp/examples/a3-1s/build-previews.mjs [--evidence <dir>]
// Output: <evidence>/preview/{option-a.html,option-b.html,compare.html,index.html}
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { ZONE_RECTS, designPlan } from './scenario.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../../..')
const DOCS = join(ROOT, '交接包/docs/A3-1S_2026-12-20')
const EVID = process.argv.includes('--evidence') ? resolve(process.argv[process.argv.indexOf('--evidence') + 1]) : join(DOCS, 'evidence')
const LEGACY = join(ROOT, '交接包/维纳乐园_园区规格.json')
const VIEWER_BUILD = join(ROOT, '交接包/viewer/build.mjs')
const PROJECT_CWD = join(ROOT, '交接包')

export const ZONE_COLORS = { experience: '#43a36a', lightfood: '#e29a4a', retail: '#b17ad9', welcome: '#4c8bd8', circulation: '#8b929a' }
export const ZONE_LABELS = { experience: '亲子体验', lightfood: '轻食', retail: '文创零售', welcome: '入口接待', circulation: '通行' }

function escapeHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') }
function jsonScript(obj) { return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e') }

/** Produce a legacy viewer spec for B1 1F, replacing only the 39 B1 1F props. */
export function optionPreviewSpec(plan) {
  const spec = JSON.parse(readFileSync(LEGACY, 'utf8'))
  const rooms = spec['园区']['建筑']['B1']['楼层'][0]['房间']
  for (const r of rooms) r['摆件'] = []
  const spaceToIdx = { 'vena.space.B1.0.0': 0, 'vena.space.B1.0.1': 1, 'vena.space.B1.0.2': 2 }
  for (const p of plan.props) {
    const idx = spaceToIdx[p.spaceId]; if (idx === undefined) throw new Error('unexpected preview space: ' + p.spaceId)
    const a = p.attrs || {}
    const item = { ...a, id: p.id, '名称': p.name, '类型': a['类型'], '位置': [...p.transform.position], '旋转': p.transform.rotationDeg || 0 }
    rooms[idx]['摆件'].push(item)
  }
  return spec
}

const OVERLAY_STYLE = `
<style>
#a31s-hud{position:fixed;right:14px;top:14px;width:420px;max-height:calc(100vh - 28px);overflow:auto;z-index:99999;background:rgba(255,255,255,.95);border:1px solid #b7c9b7;border-radius:12px;padding:16px 18px;box-shadow:0 8px 28px rgba(0,0,0,.22);font:13px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#17301f}
#a31s-hud h1{font-size:17px;margin:0 0 6px;line-height:1.3}#a31s-hud h2{font-size:14px;margin:14px 0 6px;border-top:1px solid #d6e2d6;padding-top:10px}#a31s-hud p{margin:4px 0}#a31s-hud .meta{color:#52624f;font-size:12px}#a31s-hud .legend span{display:inline-block;margin:2px 8px 2px 0}#a31s-hud .sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:1px}
#a31s-hud table{width:100%;border-collapse:collapse;margin:4px 0}#a31s-hud td,#a31s-hud th{border-bottom:1px solid #e3ece4;padding:4px 5px;text-align:left;vertical-align:top;font-size:12px}#a31s-hud th{color:#3d5a42;font-weight:600}
#a31s-hud .badge{display:inline-block;border-radius:4px;padding:0 5px;font-size:11px;font-weight:600;white-space:nowrap}.PASS{background:#e2f2e5;color:#196338}.FAIL{background:#fbe3e3;color:#9b1e1e}.NOT_VERIFIED{background:#fff0cc;color:#7a5600}.ASSUMPTION_BASED{background:#e5edff;color:#244b9b}
#a31s-hud .check{margin:5px 0;font-size:12px}#a31s-hud .check b{font-weight:600}#a31s-hud .checks .check{opacity:.96}
#a31s-hud a{color:#225a34;font-weight:600}#a31s-hud button{border:1px solid #829b87;background:#fff;border-radius:6px;padding:4px 8px;cursor:pointer;margin:3px 4px 0 0}
#a31s-hud details{margin-top:6px}#a31s-hud summary{cursor:pointer;font-weight:600}
</style>`


function miniPlanSvg(plan) {
  const zs = plan.zones.map((z) => ({ ...z.geometry, key: z.attrs.zoneKey }))
  const xs = zs.flatMap((z) => [z.x_m, z.x_m + z.width_m]); const ys = zs.flatMap((z) => [z.y_m, z.y_m + z.depth_m])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const W = 390, H = 190, pad = 8, sx = (x) => pad + (x - x0) / (x1 - x0) * (W - pad * 2), sy = (y) => H - pad - (y - y0) / (y1 - y0) * (H - pad * 2)
  const rects = zs.map((z) => `<rect x="${sx(z.x_m)}" y="${sy(z.y_m + z.depth_m)}" width="${(z.width_m/(x1-x0))*(W-pad*2)}" height="${(z.depth_m/(y1-y0))*(H-pad*2)}" fill="${ZONE_COLORS[z.key]||'#888'}" fill-opacity=".45" stroke="${ZONE_COLORS[z.key]||'#888'}" stroke-width="1.5"/><text x="${sx(z.x_m)+3}" y="${sy(z.y_m+z.depth_m)+13}" font-size="10" fill="#17301f">${escapeHtml(ZONE_LABELS[z.key]||z.key)}</text>`).join('')
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="190" role="img" aria-label="B1 1F zone plan"><rect width="${W}" height="${H}" fill="#f7faf6"/>${rects}<circle cx="${sx(plan.zones.find(z=>z.attrs.zoneKey==='welcome').geometry.x_m + plan.zones.find(z=>z.attrs.zoneKey==='welcome').geometry.width_m - 2.2)}" cy="${sy(y0)}" r="3" fill="#c0392b"/></svg>`
}

function hudHtml({ optionId, plan, summary, checks, revision, baseRevision, baselineRevision, comparison }) {
  const colorOf = (key) => ZONE_COLORS[key] || '#888'
  const zones = plan.zones.map((z) => {
    const k = z.attrs.zoneKey; const r = z.geometry
    return { key: k, label: ZONE_LABELS[k] || z.name, color: colorOf(k), area: Number((r.width_m * r.depth_m).toFixed(3)), id: z.id }
  })
  const rows = checks.map((c) => `<div class="check"><span class="badge ${c.status}">${c.status}</span> <b>${escapeHtml(c.id)}</b> — ${escapeHtml(c.message)}</div>`).join('')
  const areaRows = zones.map((z) => `<tr><td><span class="sw" style="background:${z.color}"></span>${escapeHtml(z.label)}</td><td>${z.area.toFixed(3)}</td><td>${z.id}</td></tr>`).join('')
  const summaryBadges = Object.entries(summary).filter(([k]) => ['PASS', 'FAIL', 'NOT_VERIFIED', 'ASSUMPTION_BASED'].includes(k)).map(([k, v]) => `<span class="badge ${k}">${k} ${v}</span>`).join(' ')
  const diff = comparison.differences.map((d) => `<tr><td>${escapeHtml(d.metric)}</td><td>${typeof d.A === 'object' ? JSON.stringify(d.A) : d.A}</td><td>${typeof d.B === 'object' ? JSON.stringify(d.B) : d.B}</td></tr>`).join('')
  return `<aside id="a31s-hud" aria-label="A3-1S validation HUD">
<h1>A3-1S · B1 1F · 方案 ${optionId}</h1>
<p>${escapeHtml(plan.title)}</p>
<p class="meta">base revision: ${escapeHtml(baseRevision)}<br>design revision: ${escapeHtml(revision)}</p>
<p class="meta">基线 <b>${escapeHtml(baselineRevision)}</b> · 同一 base 独立方案 · 未回写维纳生产 JSON。</p>
<p class="meta">${summaryBadges}</p>
<p class="meta">PASS+FAIL 的“verified_pass_rate” ${summary.verified_pass_rate} 只是已核实子集；<b>NOT_VERIFIED 与 ASSUMPTION_BASED 不计入通过率</b>。</p>
<h2>功能分区（图例与面积）</h2>
<div class="legend">${zones.map((z) => `<span><span class="sw" style="background:${z.color}"></span>${escapeHtml(z.label)} ${z.area.toFixed(2)} m²</span>`).join('')}</div>
<table><thead><tr><th>program</th><th>m²</th><th>zone id</th></tr></thead><tbody>${areaRows}</tbody></table>
<p class="meta">三维场景里同色半透明薄片 = 分区（仅显示，不是墙体/施工）。</p>
${miniPlanSvg(plan)}
<p class="meta">上图为同一 zone 几何的 2D 平面示意；红点为已发布南入口位置。</p>
<h2>确定性检查结果（${checks.length} 条）</h2>
<div class="checks">${rows}</div>
<h2>两方案差异（结构化解算）</h2>
<table><tr><th>metric</th><th>A</th><th>B</th></tr>${diff}</table>
<p><a href="compare.html">打开 A/B 对比与平面示意</a> · <a href="option-${optionId === 'A' ? 'b' : 'a'}.html">切到方案 ${optionId === 'A' ? 'B' : 'A'}</a> · <a href="index.html">预览首页</a></p>
<button id="a31s-toggle-zones">显示/隐藏分区薄片</button>
<details><summary>这不是什么</summary><p class="meta">不是施工图、不是消防/无障碍/结构合规，不是现场测量。内部门位置与门扇方向是已知假设；1.2m 净宽检查为 NOT_VERIFIED。没有引入 Blender/Manifold/OCCT/IfcOpenShell/MCP。</p></details>
</aside>`
}

function overlayScript(optionId) {
  return `<script>(function(){
    var DATA = JSON.parse(document.getElementById('a3-1s-data').textContent);
    var boot = function(){
      if (!window.__vena || !window.THREE) { setTimeout(boot, 250); return; }
      if (window.__a31sOverlayApplied) return; window.__a31sOverlayApplied = true;
      try { window.__vena.setAutoExplode(false); } catch(e){}
      try { window.__vena.focusTo({ level:'floor', bid:'B1', fidx:0 }); } catch(e){}
      var T = window.THREE, scene = window.__vena.scene;
      var group = new T.Group(); group.name = 'A3-1S zone overlay';
      DATA.zones.forEach(function(z){
        var g = z.geometry, floorY = DATA.floorElevation;
        var mat = new T.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide });
        var m = new T.Mesh(new T.BoxGeometry(g.width_m, 0.01, g.depth_m), mat);
        m.position.set(g.x_m + g.width_m/2, floorY + 0.03, -(g.y_m + g.depth_m/2));
        m.userData.a31sZone = z.key; m.renderOrder = 3; group.add(m);
        var pts = [[g.x_m,g.y_m],[g.x_m+g.width_m,g.y_m],[g.x_m+g.width_m,g.y_m+g.depth_m],[g.x_m,g.y_m+g.depth_m]].map(function(p){ return new T.Vector3(p[0], floorY+0.04, -p[1]); });
        var line = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: z.color }));
        line.userData.a31sZone = z.key; group.add(line);
      });
      scene.add(group); window.__a31sZoneGroup = group;
      try { window.__vena.renderFrame(); } catch(e){}
      var btn = document.getElementById('a31s-toggle-zones');
      if (btn) btn.addEventListener('click', function(){ group.visible = !group.visible; try { window.__vena.renderFrame(); } catch(e){} });
    };
    setTimeout(boot, 250);
  })();</script>`
}

function injectOverlay(html, data, optionId, hud) {
  const payload = jsonScript(data)
  const insert = OVERLAY_STYLE + hud + `<script id="a3-1s-data" type="application/json">${payload}</script>` + overlayScript(optionId)
  const i = html.lastIndexOf('</body>')
  if (i < 0) throw new Error('no </body> to inject')
  return html.slice(0, i) + insert + '\n' + html.slice(i)
}

function buildOption(optionId, summary, validation) {
  const plan = designPlan({ manifest: { projectId: 'vena-a1', revision: summary.baseRevision } }, optionId, summary.baseRevision)
  const specPath = join(tmpdir(), `a31s-preview-${optionId}-${process.pid}.json`)
  writeFileSync(specPath, JSON.stringify(optionPreviewSpec(plan)))
  const outDir = join(EVID, 'preview'); mkdirSync(outDir, { recursive: true })
  const outFile = join(outDir, `option-${optionId.toLowerCase()}.html`)
  execFileSync(process.execPath, [VIEWER_BUILD, `--spec=${specPath}`, `--out=${outFile}`], { cwd: PROJECT_CWD, stdio: 'pipe', maxBuffer: 100 * 1024 * 1024 })
  const html = readFileSync(outFile, 'utf8')
  const floorElevation = 0.45
  const zones = plan.zones.map((z) => ({ key: z.attrs.zoneKey, label: ZONE_LABELS[z.attrs.zoneKey] || z.name, color: ZONE_COLORS[z.attrs.zoneKey] || '#888', geometry: z.geometry }))
  const data = { schema: 'a3-1s-preview/1', optionId, title: plan.title, baseRevision: summary.baseRevision, revision: summary.revision, checks: validation.checks, metrics: validation.metrics, summary: validation.summary, zones, floorElevation }
  const comparison = JSON.parse(readFileSync(join(EVID, 'comparison.json'), 'utf8'))
  const withOverlay = injectOverlay(html, data, optionId, hudHtml({ optionId, plan, summary: validation.summary, checks: validation.checks, revision: summary.revision, baseRevision: summary.baseRevision, baselineRevision: summary.baseRevision, comparison }))
  writeFileSync(outFile, withOverlay)
  return { outFile, plan, data }
}

function compareHtml(a, b, comparison) {
  const esc = escapeHtml
  const mkSvg = (data) => {
    const xs = data.zones.map((z) => [z.geometry.x_m, z.geometry.x_m + z.geometry.width_m]).flat()
    const ys = data.zones.map((z) => [z.geometry.y_m, z.geometry.y_m + z.geometry.depth_m]).flat()
    const x0 = Math.min(...xs) - 0.2, x1 = Math.max(...xs) + 0.2, y0 = Math.min(...ys) - 0.2, y1 = Math.max(...ys) + 0.2
    const W = 520, H = 320, pad = 18
    const sx = (x) => pad + (x - x0) / (x1 - x0) * (W - pad * 2), sy = (y) => H - pad - (y - y0) / (y1 - y0) * (H - pad * 2)
    return `<svg viewBox="0 0 ${W} ${H}" width="520" height="320" role="img" aria-label="方案 ${data.optionId} 平面示意"><rect x="0" y="0" width="${W}" height="${H}" fill="#f6f7f3"/><text x="14" y="18" font-size="13" fill="#203b28">方案 ${data.optionId} · B1 1F · 平面示意（y 向上）</text>${data.zones.map((z) => `<rect x="${sx(z.geometry.x_m)}" y="${sy(z.geometry.y_m + z.geometry.depth_m)}" width="${(z.geometry.width_m/(x1-x0))*(W-pad*2)}" height="${(z.geometry.depth_m/(y1-y0))*(H-pad*2)}" fill="${z.color}" fill-opacity=".42" stroke="${z.color}" stroke-width="2"/><text x="${sx(z.geometry.x_m)+4}" y="${sy(z.geometry.y_m+z.geometry.depth_m)+15}" font-size="11" fill="#12301d">${esc(z.label)}</text>`).join('')}${data.optionId === 'A' || data.optionId === 'B' ? `<circle cx="${sx(-31.7771)}" cy="${sy(56.72)}" r="4" fill="#c0392b"/><text x="${sx(-31.7771)+7}" y="${sy(56.72)+14}" font-size="11" fill="#9b1e1e">南入口</text>` : ''}</svg>`
  }
  const meter = (name, show) => `<tr><td>${esc(name)}</td>${['A', 'B'].map((o) => `<td>${show(o)}</td>`).join('')}</tr>`
  const rows = comparison.metrics.map((m) => `<tr><td>${esc(m.metric)}</td><td>${typeof m.A === 'object' ? esc(JSON.stringify(m.A)) : m.A}</td><td>${typeof m.B === 'object' ? esc(JSON.stringify(m.B)) : m.B}</td><td>${typeof m.A === 'number' && typeof m.B === 'number' ? (m.B - m.A > 0 ? '+' : '') + (m.B - m.A).toFixed(3) : ''}</td></tr>`).join('')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>A3-1S A/B compare</title><style>body{font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;margin:24px;background:#fbfcfa;color:#17301f} h1{font-size:22px} h2{font-size:17px;margin-top:24px} table{border-collapse:collapse;margin:8px 0 18px}td,th{border:1px solid #d5dfd5;padding:5px 8px;text-align:left;vertical-align:top}th{background:#e8f0e5} .cols{display:flex;gap:18px;flex-wrap:wrap}.card{border:1px solid #cbd9cb;border-radius:10px;padding:12px;background:white}.badge{display:inline-block;padding:0 5px;border-radius:4px;font-size:11px;font-weight:600}.PASS{background:#e2f2e5;color:#196338}.FAIL{background:#fbe3e3;color:#9b1e1e}.NOT_VERIFIED{background:#fff0cc;color:#7a5600}.ASSUMPTION_BASED{background:#e5edff;color:#244b9b}a{color:#225a34} small{color:#52624f} pre{white-space:pre-wrap;background:#f1f4ee;padding:8px;border-radius:6px}</style><body><h1>A3-1S · A/B 概念方案对比（B1 一层 146.01 m²）</h1><p>同一 base revision：<code>${esc(comparison.baseRevision)}</code> · 固定模型 <code>6b73f85</code> 之后的本轮交付见 Workbench round 06。</p><p><a href="option-a.html">打开方案 A 的 3D 预览</a> · <a href="option-b.html">打开方案 B 的 3D 预览</a> · <a href="index.html">预览首页</a></p><div class="cols"><div class="card">${mkSvg(a.data)}<p><b>方案 A</b> — ${esc(comparison.options.A)}<br><small>${esc(a.data.revision)}</small></p></div><div class="card">${mkSvg(b.data)}<p><b>方案 B</b> — ${esc(comparison.options.B)}<br><small>${esc(b.data.revision)}</small></p></div></div><h2>结构化比较（同一算法同口径）</h2><table><thead><tr><th>metric</th><th>A</th><th>B</th><th>B−A</th></tr></thead><tbody>${rows}</tbody></table><h2>验证摘要</h2><table><tr><th></th><th>A</th><th>B</th></tr>${['PASS','FAIL','NOT_VERIFIED','ASSUMPTION_BASED'].map((k) => `<tr><td>${k}</td><td>${comparison.evalSummary.A[k]}</td><td>${comparison.evalSummary.B[k]}</td></tr>`).join('')}</table><p>颜色仅区分 program；<b>这些图不是施工图、不是现场测量</b>。A/B 的 3D 预览由现有 three.js viewer 生成，并叠加了 zone 薄片与检查 HUD。</p><h2>成本（家具/软装，非项目总价）</h2><table><tr><th></th><th>A</th><th>B</th></tr><tr><td>新增陈设估算（低）</td><td>${comparison.cost.A.low}</td><td>${comparison.cost.B.low}</td></tr><tr><td>新增陈设估算（高）</td><td>${comparison.cost.A.high}</td><td>${comparison.cost.B.high}</td></tr></table><p class="meta">仅 asset_registry 家具软装价；不含人工/辅材/机电/装修；预算 B 未提供，不能判断预算符合性。</p></body></html>`
}

export function buildPreviews(evidenceDir = EVID) {
  const build = JSON.parse(readFileSync(join(evidenceDir, 'build-result.json'), 'utf8'))
  const comparison = JSON.parse(readFileSync(join(evidenceDir, 'comparison.json'), 'utf8'))
  const vals = {}
  for (const o of ['A', 'B']) {
    const s = JSON.parse(readFileSync(join(evidenceDir, `option-${o.toLowerCase()}`, 'summary.json'), 'utf8'))
    const val = JSON.parse(readFileSync(join(evidenceDir, `option-${o.toLowerCase()}`, 'validation.json'), 'utf8'))
    vals[o] = buildOption(o, s, val)
  }
  const compare = compareHtml(vals.A, vals.B, comparison)
  writeFileSync(join(evidenceDir, 'preview', 'compare.html'), compare)
  const idx = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>A3-1S preview index</title><style>body{font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;margin:28px;background:#fbfcfa;color:#17301f}h1{font-size:24px}a{color:#225a34}code{background:#eef3ec;padding:1px 5px;border-radius:4px}li{margin:6px 0}</style><body><h1>A3-1S · B1 1F 概念设计预览入口</h1><p>这两个页面复用现有 three.js 查看器；右侧为确定性验证 HUD，三维里同色薄片为功能分区。</p><ul><li><a href="option-a.html">方案 A · 亲子体验优先</a></li><li><a href="option-b.html">方案 B · 复合经营</a></li><li><a href="compare.html">A/B 对比（平面示意 + 指标）</a></li></ul><p><a href="../A3_1S_IMPLEMENTATION_REPORT.md">实施报告</a> · <a href="../A3_1S_VALIDATION_RULES.md">验证规则</a> · <a href="../A3_1S_OPEN_FINDINGS.md">未解决 Findings</a></p><p>预览仅是设计与检查辅助，不是施工图、不是现场测量、不是合规证明。</p></body></html>`
  writeFileSync(join(evidenceDir, 'preview', 'index.html'), idx)
  return { A: vals.A.outFile, B: vals.B.outFile, compare: join(evidenceDir, 'preview', 'compare.html'), index: join(evidenceDir, 'preview', 'index.html') }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = buildPreviews(EVID); console.log(JSON.stringify(r, null, 2))
}
