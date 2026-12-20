// A3-2-T1 evidence renderer: simple, deterministic 2D SVG plan from an MBP state.
// It is an assessment/visualisation aid, not a 3D renderer or compliance proof.
import fs from 'node:fs'
import path from 'node:path'
import { designView, propFootprint } from '../../src/design.mjs'

const COLORS = { experience: '#43a36a', lightfood: '#e29a4a', retail: '#b17ad9', welcome: '#4c8bd8', circulation: '#8b929a', nature_nook: '#68b3a5' }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function renderPlanSvg(state) {
  const v = designView(state); if (!v.applicable) throw new Error('no design_meta')
  const zs = v.zoneInfos.filter((z) => z.rect).map((z) => ({ ...z.rect, key: z.programKey, id: z.id, label: z.entity.name }))
  const xs = zs.flatMap((z) => [z.x0, z.x1]); const ys = zs.flatMap((z) => [z.y0, z.y1])
  const x0 = Math.min(...xs) - 0.15, x1 = Math.max(...xs) + 0.15, y0 = Math.min(...ys) - 0.15, y1 = Math.max(...ys) + 0.15
  const W = 940, H = 440, pad = 42; const sx = (x) => pad + (x - x0) / (x1 - x0) * (W - pad * 2), sy = (y) => H - pad - (y - y0) / (y1 - y0) * (H - pad * 2)
  const rectSvg = (r, fill, stroke, extra = '') => `<rect x="${sx(r.x0)}" y="${sy(r.y1)}" width="${(r.x1 - r.x0) / (x1 - x0) * (W - pad * 2)}" height="${(r.y1 - r.y0) / (y1 - y0) * (H - pad * 2)}" fill="${fill}" stroke="${stroke}" stroke-width="1.3" ${extra}/>`
  const zoneMarkup = zs.map((z) => `${rectSvg(z, COLORS[z.key] || '#aaa', COLORS[z.key] || '#aaa', 'fill-opacity=".22"')}<text x="${sx(z.x0) + 4}" y="${sy(z.y1) + 15}" font-size="12" fill="#17301f">${esc(z.key)} · ${(z.area_m2).toFixed(2)} m²</text>`).join('')
  const props = v.floorPropIds.map((id) => v.byId.get(id)).filter(Boolean).map((p) => propFootprint(p)).filter(Boolean)
  const propMarkup = props.map((r) => `${rectSvg(r, '#ffffff', '#52624f', 'fill-opacity=".58" stroke-width=".8"')}<circle cx="${sx(r.cx)}" cy="${sy(r.cy)}" r="1.2" fill="#17301f"/>`).join('')
  // entrance opening projection hard-coded from source record for the drawing, not a new measurement.
  const entrance = `<rect x="${sx(-32.6771)}" y="${sy(57.72)}" width="${(1.8 / (x1 - x0)) * (W - pad * 2)}" height="${(1.0 / (y1 - y0)) * (H - pad * 2)}" fill="#c0392b" fill-opacity=".18" stroke="#c0392b" stroke-dasharray="4 3"/><text x="${sx(-32.52)}" y="${sy(56.93) + 14}" font-size="10" fill="#9b1e1e">entrance 1m clear (assumed swing)</text>`
  const legend = Object.entries(COLORS).filter(([k]) => zs.some((z) => z.key === k)).map(([k, c]) => `<span class="sw" style="background:${c}"></span>${k}`).join(' · ')
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="A3-2-T1 plan"><rect width="${W}" height="${H}" fill="#f7faf6"/><text x="8" y="18" font-size="13" fill="#17301f">2D plan (site-local metres, y up) — ${esc(v.meta.attrs.optionId)} · ${props.length} props · ${esc(v.meta.attrs.title)}</text>${zoneMarkup}${propMarkup}${entrance}<g font-size="11" fill="#244b9b"><text x="8" y="H-8">${legend} · red dashed = entrance 1m clear; white = prop footprints</text></g></svg>`
}

export function renderEvidenceHtml(state, evaluation, label) {
  const e = evaluation.fullEvaluation || evaluation.evaluation || evaluation
  const m = new Map((e.metrics || []).map((x) => [x.id, x])); const cap = m.get('capacity_indicators_provisional')?.value || {}
  const checkRows = (e.checks || []).map((c) => `<tr><td><code>${esc(c.id)}</code></td><td>${esc(c.status)}</td><td>${esc(c.severity)}</td><td>${esc(c.message)}</td></tr>`).join('')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>A3-2-T1 baseline ${esc(label)}</title><style>body{font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;margin:24px;background:#fbfcfa;color:#17301f}h1{font-size:22px}h2{font-size:17px}table{border-collapse:collapse;margin:8px 0 18px;width:100%}td,th{border:1px solid #d5dfd5;padding:5px 8px;text-align:left;vertical-align:top}code{background:#eef3ec;padding:1px 5px;border-radius:4px}.muted{color:#52624f}.warn{color:#9b1e1e}</style><body><h1>A3-2-T1 盲测基线 · ${esc(label)}</h1><p class="muted">由评估 harness 从固定盲测输出编译（非生产写回）。这是 2D 有效的概念可视化，不是施工图、不是合规证明；门扇/门位/结构未知。</p><p>revision <code>${esc(e.revision || '')}</code> · checks ${e.checks?.length || 0} · ${Object.entries(e.summary || {}).filter(([k]) => !['total','verified_pass_rate','note'].includes(k)).map(([k, v]) => `${k}=${v}`).join(' ')}</p>${renderPlanSvg(state)}<h2>Capacity (PROPOSED_TEST_ASSUMPTION)</h2><p>${esc(JSON.stringify(cap))}</p><h2>Current deterministic checks (20)</h2><table>${checkRows}</table><p class="warn">NOT_VERIFIED / ASSUMPTION_BASED 不是 PASS；0.9m内部门洞不能报1.2m满足。视觉是辅助，不替代专业验证。</p></body></html>`
}

if (process.argv[1] && process.argv[1].endsWith('render.mjs')) {
  const dir = process.argv[2]; const out = process.argv[3]
  if (!dir || !out) { console.error('usage: node render.mjs <evaluatedDir> <outDir>'); process.exit(2) }
  fs.mkdirSync(out, { recursive: true })
  for (const k of ['A', 'B', 'A-v2']) {
    const state = JSON.parse(fs.readFileSync(path.join(dir, `state-${k}.json`))); const ev = JSON.parse(fs.readFileSync(path.join(dir, `evaluation-${k}.json`)))
    fs.writeFileSync(path.join(out, `plan-${k}.html`), renderEvidenceHtml(state, ev, k))
  }
  fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>A3-2-T1 baseline previews</title><body style="font:16px/1.6 -apple-system,sans-serif;margin:28px"><h1>A3-2-T1 盲测基线 · 可视化</h1><ul><li><a href="plan-A.html">Option A</a></li><li><a href="plan-B.html">Option B</a></li><li><a href="plan-A-v2.html">A-v2 (iteration)</a></li></ul><p>2D plan SVGs generated deterministically from evaluated state. No A3-1S plan used.</p></body>`)
  console.log('wrote', out)
}
