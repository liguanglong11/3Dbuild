// A3-2-T2 generic preview adapter (2D SVG + real existing three.js viewer HTML).
// No viewer source modification. 3D is produced by building a temporary legacy
// spec from the evaluated design state, not from an old A3-1S plan.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { designView } from '../../src/design.mjs'
import { renderPlanSvg } from '../a3-2-t1/render.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')
const LEGACY = path.join(ROOT, '交接包', '维纳乐园_园区规格.json')
const VIEWER_BUILD = path.join(ROOT, '交接包', 'viewer', 'build.mjs')
const PROJECT_CWD = path.join(ROOT, '交接包')
const ZONE_COLORS = { experience: '#43a36a', lightfood: '#e29a4a', retail: '#b17ad9', welcome: '#4c8bd8', circulation: '#8b929a' }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function legacySpecFromState(state) {
  const v = designView(state); if (!v.applicable) throw new Error('preview requires design_meta')
  const spec = JSON.parse(fs.readFileSync(LEGACY, 'utf8'))
  const floorRooms = spec['园区']['建筑']['B1']['楼层'][0]['房间']
  for (const r of floorRooms) r['摆件'] = []
  const byName = new Map(floorRooms.map((r, i) => [r['名称'], i]))
  const spaceName = new Map(v.floorSpaces.map((s) => [s.id, s.name]))
  const spaceOfProp = new Map()
  for (const r of state.relations) if (r.kind === 'contains' && spaceName.has(r.from)) spaceOfProp.set(r.to, r.from)
  for (const id of v.floorPropIds) {
    const p = v.byId.get(id); if (!p) continue
    const sid = spaceOfProp.get(id); const ix = byName.get(spaceName.get(sid))
    if (ix === undefined) throw new Error('no legacy room for space ' + sid + ' / ' + spaceName.get(sid))
    const a = p.attrs || {}
    floorRooms[ix]['摆件'].push({ ...a, id: p.id, '名称': p.name, '类型': a['类型'], '位置': [...p.transform.position], '旋转': p.transform.rotationDeg || 0 })
  }
  return spec
}

const OVERLAY_CSS = `<style>#t2-hud{position:fixed;right:14px;top:14px;width:460px;max-height:calc(100vh - 28px);overflow:auto;z-index:99999;background:rgba(255,255,255,.96);border:1px solid #b7c9b7;border-radius:12px;padding:14px 16px;box-shadow:0 8px 28px rgba(0,0,0,.22);font:12px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#17301f}#t2-hud h1{font-size:16px;margin:0 0 4px}#t2-hud h2{font-size:13px;margin:12px 0 4px;border-top:1px solid #d6e2d6;padding-top:8px}#t2-hud .badge{display:inline-block;padding:0 5px;border-radius:4px;font-weight:600;font-size:11px;margin-right:4px}.badge.PASS{background:#e2f2e5;color:#196338}.badge.FAIL{background:#fbe3e3;color:#9b1e1e}.badge.NOT_VERIFIED{background:#fff0cc;color:#7a5600}.badge.ASSUMPTION_BASED{background:#e5edff;color:#244b9b}.badge.NOT_APPLICABLE{background:#eceff3;color:#555}#t2-hud .row{margin:4px 0}#t2-hud .sw{display:inline-block;width:9px;height:9px;margin-right:4px;border-radius:2px}</style>`

function jsonScript(obj) { return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e') }

function overlayHtml({ state, report, optionId }) {
  const v = designView(state)
  const zdata = v.zoneInfos.filter((z) => z.rect).map((z) => ({ key: z.programKey, label: z.entity.name, color: ZONE_COLORS[z.programKey] || '#888', geometry: { x_m: z.rect.x0, y_m: z.rect.y0, width_m: z.rect.x1 - z.rect.x0, depth_m: z.rect.y1 - z.rect.y0 } }))
  const s = report.summary || {}
  const cap = (report.capacityChecks || []).map((c) => `<div class="row"><span class="badge ${c.status}">${c.status}</span>capacity.${esc(c.programKey)} observed=${c.observed} threshold=${c.threshold} meets=${c.meetsThreshold}</div>`).join('')
  const cks = report.checks.filter((c) => c.status === 'FAIL' || c.id.startsWith('program_area_target.') || c.id.startsWith('circulation_route.')).map((c) => `<div class="row"><span class="badge ${c.status}">${c.status}</span>${esc(c.id)} — ${esc(c.message)}</div>`).join('')
  const legend = zdata.map((z) => `<span style="margin-right:8px"><span class="sw" style="background:${z.color}"></span>${esc(z.label || z.key)}</span>`).join('')
  const hud = `<aside id="t2-hud" aria-label="A3-2-T2 3D validation HUD"><h1>A3-2-T2 · B1 1F · option ${esc(optionId)}</h1><p>${esc(v.meta.attrs.title)}</p><p>revision: ${esc(state.manifest.revision)}</p><p><span class="badge ASSUMPTION_BASED">ASSUMPTION_BASED ${s.byStatus?.ASSUMPTION_BASED ?? '?'}</span><span class="badge PASS">PASS ${s.byStatus?.PASS ?? '?'}</span><span class="badge FAIL">FAIL ${s.byStatus?.FAIL ?? '?'}</span><span class="badge NOT_VERIFIED">NOT_VERIFIED ${s.byStatus?.NOT_VERIFIED ?? '?'}</span></p><p>provisional area targets: ${s.provisionalTargetsInRange}/${s.provisionalTargetsTotal} in range; out-of-range: ${s.provisionalTargetsOutOfRange}</p><h2>zones (same colors in 3D planes)</h2><p>${legend}</p><h2>capacity checks</h2>${cap}<h2>key checks (area/routes)</h2>${cks}<p style="color:#52624f">3D scene = existing offline three.js viewer; translucent planes = zones, props = design state. This is concept verification, not building-code compliance. Door 0.9m data / unknown positions remain NOT_VERIFIED.</p></aside>`
  const data = { schema: 'a3-2-t2-preview3d/1', optionId, revision: state.manifest.revision, zones: zdata, floorElevation: 0.45 }
  const script = `<script>(function(){var DATA=JSON.parse(document.getElementById('t2-preview-data').textContent);var boot=function(){if(!window.__vena||!window.THREE){setTimeout(boot,250);return;}if(window.__t2OverlayApplied)return;window.__t2OverlayApplied=true;try{window.__vena.setAutoExplode(false);window.__vena.focusTo({level:'floor',bid:'B1',fidx:0});}catch(e){}var T=window.THREE,scene=window.__vena.scene,group=new T.Group();DATA.zones.forEach(function(z){var g=z.geometry;var m=new T.Mesh(new T.BoxGeometry(g.width_m,0.01,g.depth_m),new T.MeshBasicMaterial({color:z.color,transparent:true,opacity:0.18,depthWrite:false,side:T.DoubleSide}));m.position.set(g.x_m+g.width_m/2,DATA.floorElevation+0.03,-(g.y_m+g.depth_m/2));group.add(m);});scene.add(group);window.__t2ZoneGroup=group;try{window.__vena.renderFrame();}catch(e){} };setTimeout(boot,250);})();</script>`
  return OVERLAY_CSS + hud + `<script id="t2-preview-data" type="application/json">${jsonScript(data)}</script>` + script
}

export function build3DPreview(state, report, optionId, outHtml) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'a32t2-preview-'))
  const sp = path.join(tmp, 'spec.json'); fs.writeFileSync(sp, JSON.stringify(legacySpecFromState(state)))
  fs.mkdirSync(path.dirname(outHtml), { recursive: true })
  execFileSync(process.execPath, [VIEWER_BUILD, `--spec=${sp}`, `--out=${outHtml}`], { cwd: PROJECT_CWD, stdio: 'pipe', maxBuffer: 100 * 1024 * 1024 })
  let html = fs.readFileSync(outHtml, 'utf8'); const i = html.lastIndexOf('</body>'); if (i < 0) throw new Error('no </body>')
  html = html.slice(0, i) + overlayHtml({ state, report, optionId }) + '\n' + html.slice(i); fs.writeFileSync(outHtml, html)
  return outHtml
}

export function render2D(state, report, optionId) {
  const rows = report.checks.map((c) => `<tr><td><code>${esc(c.id)}</code></td><td>${esc(c.status)}</td><td>${esc(c.severity)}</td><td>${esc(c.message)}</td></tr>`).join('')
  const caps = (report.capacityChecks || []).map((c) => `<tr><td><code>${esc(c.id)}</code></td><td>${esc(c.status)}</td><td>${esc(c.message)}</td></tr>`).join('')
  const s = report.summary || {}
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>A3-2-T2 ${esc(optionId)} 2D</title><style>body{font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;margin:24px;background:#fbfcfa;color:#17301f}h1{font-size:21px}table{border-collapse:collapse;width:100%;margin:8px 0 18px}td,th{border:1px solid #d5dfd5;padding:5px 8px;text-align:left;vertical-align:top}code{background:#eef3ec;padding:1px 5px;border-radius:4px}.muted{color:#52624f}</style><body><h1>A3-2-T2 · 2D plan · ${esc(optionId)}</h1><p class="muted">Generated directly from evaluated state ${esc(state.manifest.revision)}. Not a construction drawing. 3D preview is a separate real three.js viewer page.</p><p>status: ${Object.entries(s.byStatus || {}).map(([k, v]) => `${esc(k)}=${v}`).join(' · ')}</p>${renderPlanSvg(state)}<h2>Capacity (independent checks)</h2><table>${caps}</table><h2>All checks (${report.checks.length})</h2><table>${rows}</table><p class="muted">ASSUMPTION_BASED / NOT_VERIFIED are not PASS; out-of-range provisional targets are separately counted: ${s.provisionalTargetsOutOfRange ?? 'n/a'}.</p></body></html>`
}

export function write2D(state, report, optionId, outHtml) { fs.mkdirSync(path.dirname(outHtml), { recursive: true }); fs.writeFileSync(outHtml, render2D(state, report, optionId)); return outHtml }
