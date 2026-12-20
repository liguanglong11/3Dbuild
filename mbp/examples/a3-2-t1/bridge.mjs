// A3-2-T1 experimental design-agent bridge (isolated branch only; NOT main).
// Addresses concrete blind-test gaps: compile independent plan, apply a
// structured revision as an incremental change-set, validate/rollback, and
// produce quantity/cost takeoff from the same evaluated state.
import fs from 'node:fs'
import { designView, evaluateDesign, validateDesignProject } from '../../src/design.mjs'
import { applyOps, candidateManifest } from '../../src/ops.mjs'
import { propCreateOps, propDeleteOps, propMoveOps, entityUpdate } from '../../src/design-ops.mjs'

export function revisionOf(state, baseManifest = state.manifest) {
  return candidateManifest(baseManifest, state, { storage: baseManifest.storage }).revision
}

export function quantityCost(state, unitPrices) {
  const v = designView(state)
  const counts = new Map()
  for (const id of v.floorPropIds) { const p = v.byId.get(id); if (!p) continue; const t = p.attrs?.['类型'] || p.attrs?.type || 'UNKNOWN'; counts.set(t, (counts.get(t) || 0) + 1) }
  const items = []; let low = 0, high = 0; const unpriced = []
  for (const [type, quantity] of [...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0],'zh-Hans-CN'))) {
    const rate = unitPrices[type]
    if (!rate) { unpriced.push({ type, quantity }); continue }
    const [unitLow, unitHigh] = rate; const lo = quantity*unitLow, hi = quantity*unitHigh; low += lo; high += hi
    items.push({ type, quantity, unitLow, unitHigh, low: lo, high: hi })
  }
  return { schema: 'a3-2-t1-quantity-cost/1', currency: 'CNY', basis: 'counts from the evaluated state × original asset_registry static unit price table; not quotes', totalProps: [...counts.values()].reduce((a,b)=>a+b,0), items, unpriced, totalLow: low, totalHigh: high, excluded: ['设计','运输','安装','税','照明','布艺','施工','养护','设备机电'], budgetCompliance: 'UNKNOWN (budget B not supplied)' }
}

function nextPropId(prevState, used, i) {
  let n = 1000 + i; while (used.has(`a32t1.prop.A.inc.${n}`)) n++
  return `a32t1.prop.A.inc.${n}`
}

/** Experiment: derive only the change from the previously evaluated A plan to the revised plan. Covers the blind iteration (add 2 chairs); throws on unsupported zone/removal changes rather than silently rebuild. */
export function incrementalRevision(prevState, blind, prevOptionsIndex, nextOptionsIndex) {
  const nextOpt = blind.iteration?.options?.[nextOptionsIndex ?? 0]
  const prevOpt = blind.options[prevOptionsIndex ?? 0]
  const pv = designView(prevState)
  const stateProps = pv.floorPropIds.map((id) => pv.byId.get(id)).filter(Boolean)
  const oldPropByName = new Map(prevOpt.props.map((p) => { const e = stateProps.find((x) => x.name === p.name); if (!e) throw new Error(`prev state missing prop ${p.name}`); return [p.name, { p, id: e.id }] }))
  const newPropByName = new Map(nextOpt.props.map((p) => [p.name, p]))
  const used = new Set(prevState.entities.map((e) => e.id))
  const ops = []; const added = []; const removed = []; const changed = []
  for (const [name, np] of newPropByName) if (!oldPropByName.has(name)) {
    const id = nextPropId(prevState, used, added.length); used.add(id)
    const zoneId = prevViewZoneId(pv, np.zoneKey); const zoneEntity = pv.byId.get(zoneId); const zi = pv.zoneInfos.find((z) => z.id === zoneId)
    if (!zi?.spaceIds?.[0]) throw new Error(`no space for zone ${np.zoneKey}`)
    const entity = { id, type: 'prop', name: np.name, transform: { position: np.position, rotationDeg: np.rotationDeg }, attrs: { '名称': np.name, '类型': np.type, '托管': '设计稿', '颜色': '#8AA37B', '数据来源': 'A3-2-T1 blind design; catalog type sizes' } }
    ops.push(...propCreateOps(entity, { spaceId: zi.spaceIds[0], zoneId }))
    added.push({ name, id })
  }
  for (const [name, old] of oldPropByName) if (!newPropByName.has(name)) { ops.push(...propDeleteOps(old.id)); removed.push(name) }
  for (const [name, old] of oldPropByName) {
    const np = newPropByName.get(name); if (!np) continue
    if (np.zoneKey !== old.p.zoneKey) throw new Error(`incremental unsupported zone change for prop ${name}`)
    if (JSON.stringify(np.position) !== JSON.stringify(old.p.position) || np.rotationDeg !== old.p.rotationDeg) { ops.push(...propMoveOps(old.id, np.position, np.rotationDeg)); changed.push({ name, kind: 'move', position: np.position, rotationDeg: np.rotationDeg }) }
    if (np.type !== old.p.type) throw new Error(`incremental unsupported type change for prop ${name}`)
  }
  // Preserve the same zones/programs/constraint ids: only confirm zone geometry is unchanged.
  if (JSON.stringify(prevOpt.zones) !== JSON.stringify(nextOpt.zones)) throw new Error('incremental unsupported zone geometry change')
  const metaId = pv.meta.id; const oldMeta = { name: pv.meta.name, optionId: pv.meta.attrs.optionId, title: pv.meta.attrs.title, baseRevision: pv.meta.attrs.baseRevision }
  const prevRev = revisionOf(prevState, prevState.manifest)
  const metaSet = { name: `A3-2-T1 blind design ${nextOpt.key}`, 'attrs.optionId': nextOpt.key, 'attrs.title': nextOpt.title, 'attrs.baseRevision': prevRev }
  // only add update ops if values differ
  ops.push(entityUpdate(metaId, metaSet))
  const r = applyOps(prevState, ops) // atomic validation inside applyOps
  const state = r.state
  const vp = validateDesignProject(state)
  const rev = revisionOf(state, prevState.manifest)
  const rollbackOps = [...added.map((a) => propDeleteOps(a.id)).flat(), entityUpdate(metaId, { name: oldMeta.name, 'attrs.optionId': oldMeta.optionId, 'attrs.title': oldMeta.title, 'attrs.baseRevision': oldMeta.baseRevision }), ...changed.map((c) => { const old = oldPropByName.get(c.name).p; return propMoveOps(oldPropByName.get(c.name).id, old.position, old.rotationDeg) })]
  const rb = applyOps(state, rollbackOps).state
  const rollbackRev = revisionOf(rb, prevState.manifest)
  return { prevRevision: prevRev, newRevision: rev, ops, opCount: ops.length, state, validation: vp, added, removed, changed, metaSet, oldMeta, rollbackOps, rollbackRevision: rollbackRev, rollbackEqualsPrev: rollbackRev === prevRev }
}
function prevViewZoneId(v, key) { const zi = v.zoneInfos.find((z) => z.programKey === key); if (!zi) throw new Error('no zone for '+key); return zi.id }

export function compareValidation(results) {
  const out = {}
  for (const [k, r] of Object.entries(results)) { const e = r.evaluation || evaluateDesign(r.state); const m = Object.fromEntries((e.metrics || []).map((x) => [x.id, x.value])); out[k] = { revision: r.revision || revisionOf(r.state, r.state.manifest), summary: e.summary, metrics: { areas: Object.fromEntries(Object.entries(m).filter(([x])=>x.startsWith('program_area.'))), capacity: m.capacity_indicators_provisional, prop_count: m.prop_count }, checks: e.checks.map((c)=>({id:c.id,status:c.status,severity:c.severity,message:c.message})) } }
  return out
}

if (process.argv[1] && process.argv[1].endsWith('bridge.mjs')) {
  const [cmd, ...args] = process.argv.slice(2)
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8')); const write = (p, x) => fs.writeFileSync(p, JSON.stringify(x, null, 2) + '\n')
  if (cmd === 'quantity') { const [statePath, pricePath, outPath] = args; const priceDoc = read(pricePath); write(outPath, quantityCost(read(statePath), priceDoc.prices || priceDoc)); console.log('wrote', outPath) }
  else if (cmd === 'increment') { const [statePath, blindPath, outDir] = args; fs.mkdirSync(outDir, { recursive: true }); const out = incrementalRevision(read(statePath), read(blindPath)); write(outDir+'/incremental-result.json', out); write(outDir+'/incremental-state.json', out.state); write(outDir+'/incremental-ops.json', out.ops); write(outDir+'/rollback-ops.json', out.rollbackOps); console.log('incremental', out.prevRevision, '->', out.newRevision, 'ops', out.opCount, 'errors', out.validation.errors.length, 'rollbackEqualsPrev', out.rollbackEqualsPrev) }
  else console.error('usage: bridge.mjs quantity <state> <prices> <out> | bridge.mjs increment <state> <blind> <outDir>')
}
