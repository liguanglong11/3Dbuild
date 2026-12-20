// A3-1S minimal design domain.
//
// This module is deliberately small and scenario-scoped: ProgramRequirement,
// Zone, Constraint definitions and derived Metrics for B1 floor 1. It does NOT
// try to be general BIM or a geometry kernel. It reads only normal MBP state
// (`entities`, `relations`, `constraints`, `manifest`).
//
// Design entities are normal MBP entities with types:
//   design_meta, program_requirement, zone
// Constraints are normal MBP constraint records (kind = one of the checked kinds).
// Metrics are DERIVED (not canonical entities) and written by evaluateDesign to
// reports. They are always recomputed from the state + rule snapshot.
//
// Relationships are relations, never attrs.duplicated ids:
//   zone --located_in--> space
//   zone --implements--> program_requirement
//   zone --zone_contains_prop--> prop
//   space --contains--> prop   (existing relation for the floor's props)
import { readFileSync } from 'node:fs'

const RULES_URL = new URL('../design/a3-1s-rules.json', import.meta.url)
const RULES = JSON.parse(readFileSync(RULES_URL, 'utf8'))

export const A31S_SCHEMA = 'a3-1s/1'
export const A31S_VALIDATION_SCHEMA = 'a3-1s-validation/1'
export const DESIGN_STATUSES = Object.freeze(['PASS', 'FAIL', 'NOT_VERIFIED', 'ASSUMPTION_BASED'])

export const REQUIRED_CONSTRAINT_KINDS = Object.freeze([
  'program_coverage',
  'zone_within_space',
  'zone_non_overlap',
  'prop_within_space',
  'prop_non_overlap',
  'entrance_clearance',
  'circulation_min_width',
])

// Word-for-word copy of the old furnish engine's DESIGN_ADJACENT pair list is
// in the rule snapshot (allowedAdjacentPairs). This module only consumes it.
const WALL_MOUNTED = new Set(['挂画', '壁灯'])
const SEAT_WEIGHTS = Object.freeze({ 椅子: 1, 吧椅: 1, 扶手椅: 1, 长椅: 2, 沙发: 2, 凳子: 1 })
const DISPLAY_TYPES = new Set(['展示柜', '书架'])

export function getRules() { return RULES }

// ---------------------------------------------------------------------------
// deterministic 2D geometry helpers (all coordinates in m; site-local x,y)
// ---------------------------------------------------------------------------
/** Accept MBP rect geometry ({kind:'rect', x_m,y_m,width_m,depth_m}). */
export function rectOfGeometry(g) {
  if (!g || g.kind !== 'rect') return null
  const x = Number(g.x_m), y = Number(g.y_m), w = Number(g.width_m), d = Number(g.depth_m)
  if (![x, y, w, d].every(Number.isFinite) || w <= 0 || d <= 0) return null
  return { x0: x, y0: y, x1: x + w, y1: y + d, width_m: w, depth_m: d, area_m2: w * d }
}

export function overlapArea(a, b) {
  if (!a || !b) return 0
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
  return w > 0 && h > 0 ? w * h : 0
}

export function rectContains(outer, inner, tol = 0) {
  return !!outer && !!inner && inner.x0 >= outer.x0 - tol && inner.y0 >= outer.y0 - tol && inner.x1 <= outer.x1 + tol && inner.y1 <= outer.y1 + tol
}

export function pointInRect(r, x, y, tol = 0) {
  return !!r && x >= r.x0 - tol && x <= r.x1 + tol && y >= r.y0 - tol && y <= r.y1 + tol
}

function rounded(v, n = 4) { return Number(Number(v).toFixed(n)) }

/** Return the 2D AABB footprint of one prop, or null if type/size/position missing. */
export function propFootprint(prop, rules = RULES) {
  const attrs = prop?.attrs || {}
  const type = attrs['类型']
  const size = rules.propSizes?.[type]
  if (!size) return null
  const p = attrs['参数'] || {}
  let w = Number(size.宽), d = Number(size.深), h = Number(size.高)
  const target = Number(p['目标尺寸_m'])
  if (target > 0) {
    const k = target / Math.max(size.宽, size.深, size.高 || target)
    w = size.宽 * k; d = size.深 * k; h = (size.高 || 0) * k
  } else {
    const L = Number(p['长_m']), Wd = Number(p['宽_m'])
    if (L > 0 && Wd > 0) { w = L; d = Wd; h = Number(p['高_m']) || h }
  }
  const pos = prop?.transform?.position
  if (!Array.isArray(pos) || pos.length < 2 || !Number.isFinite(pos[0]) || !Number.isFinite(pos[1])) return null
  const rot = ((Number(prop?.transform?.rotationDeg || 0) % 360) + 360) % 360
  if (rot % 90 !== 0) { const m = Math.max(w, d); w = m; d = m }
  else if (rot === 90 || rot === 270) { const t = w; w = d; d = t }
  return { x0: pos[0] - w / 2, x1: pos[0] + w / 2, y0: pos[1] - d / 2, y1: pos[1] + d / 2, width_m: w, depth_m: d, height_m: h, baseZ_m: Number(pos[2] || 0), cx: pos[0], cy: pos[1] }
}

export function isWallMounted(prop) { return WALL_MOUNTED.has(prop?.attrs?.['类型']) }
export function isFloorCovering(prop) { return (RULES.thresholds.floorCoveringTypes || []).includes(prop?.attrs?.['类型']) }
export function isFloorObstacle(prop) { return !isWallMounted(prop) && !isFloorCovering(prop) }

// ---------------------------------------------------------------------------
// design view (indexes relations; never trusts duplicated attrs ids)
// ---------------------------------------------------------------------------
export function designView(state) {
  const entities = state?.entities || []
  const relations = state?.relations || []
  const constraints = state?.constraints || []
  const metas = entities.filter((e) => e.type === 'design_meta')
  if (!metas.length) return { applicable: false, meta: null, metas: [], programs: [], zones: [], zoneInfos: [], floorSpaces: [], floorPropIds: [], constraints: [], byId: new Map(entities.map((e) => [e.id, e])) }
  const meta = metas[0]
  const byId = new Map(entities.map((e) => [e.id, e]))
  const programs = entities.filter((e) => e.type === 'program_requirement')
  const zones = entities.filter((e) => e.type === 'zone')
  const out = (id, kind) => relations.filter((r) => r.from === id && r.kind === kind).map((r) => r.to)
  const programByKey = new Map(programs.map((p) => [p.attrs?.programKey, p]))
  const programById = new Map(programs.map((p) => [p.id, p]))
  const spaceIds = new Set(entities.filter((e) => e.type === 'space').map((e) => e.id))
  const zoneInfos = zones.map((z) => {
    const spaceIdsOf = out(z.id, 'located_in')
    const progIds = out(z.id, 'implements')
    const p = progIds.length === 1 ? programById.get(progIds[0]) : null
    return {
      id: z.id, entity: z, rect: rectOfGeometry(z.geometry), spaceIds: spaceIdsOf, programIds: progIds,
      programKey: p?.attrs?.programKey || null, programId: p?.id || null,
      propIds: out(z.id, 'zone_contains_prop'),
    }
  })
  const floor = meta.attrs?.floorId ? byId.get(meta.attrs.floorId) : null
  const floorSpaceIds = floor
    ? relations.filter((r) => r.from === floor.id && r.kind === 'contains' && spaceIds.has(r.to)).map((r) => r.to)
    : entities.filter((e) => e.type === 'space').map((e) => e.id)
  const floorSpaces = floorSpaceIds.map((id) => byId.get(id)).filter(Boolean)
  const floorSpaceSet = new Set(floorSpaceIds)
  const floorPropIds = relations.filter((r) => r.kind === 'contains' && floorSpaceSet.has(r.from)).map((r) => r.to).filter((id) => byId.get(id)?.type === 'prop')
  const constraintByKind = new Map()
  for (const c of constraints) if (c.kind) { if (!constraintByKind.has(c.kind)) constraintByKind.set(c.kind, []); constraintByKind.get(c.kind).push(c) }
  return { applicable: true, meta, metas, programs, programByKey, programById, zones, zoneInfos, floor, floorSpaces, floorSpaceIds: [...floorSpaceSet], floorPropIds, constraints, constraintByKind, byId, relations }
}

// ---------------------------------------------------------------------------
// structural validation (shape/references; no quality judgements)
// ---------------------------------------------------------------------------
export function validateDesignStructure(state) {
  const v = designView(state)
  if (!v.applicable) return { applicable: false, errors: [], view: v }
  const errors = []
  const push = (path, message) => errors.push({ path, message })
  if (v.metas.length !== 1) push('design_meta', `expected exactly 1 design_meta, got ${v.metas.length}`)
  const a = v.meta.attrs || {}
  if (a.schema !== A31S_SCHEMA) push('design_meta.attrs.schema', `must be ${A31S_SCHEMA}`)
  for (const k of ['scenarioId', 'optionId', 'title', 'floorId', 'entranceOpeningId']) if (typeof a[k] !== 'string' || !a[k]) push(`design_meta.attrs.${k}`, 'must be a non-empty string')
  if (!Array.isArray(a.requiredProgramKeys) || a.requiredProgramKeys.length === 0) push('design_meta.attrs.requiredProgramKeys', 'must be a non-empty array')
  if (!Array.isArray(a.accessProgramKeys)) push('design_meta.attrs.accessProgramKeys', 'must be an array')
  if (!Array.isArray(a.assumptions)) push('design_meta.attrs.assumptions', 'must be an array')
  if (typeof a.humanConfirmed !== 'boolean') push('design_meta.attrs.humanConfirmed', 'must be a boolean (false while targets are PROPOSED)')
  if (typeof a.requirementStatus !== 'string' || !a.requirementStatus) push('design_meta.attrs.requirementStatus', 'must be a non-empty string')

  const pkeys = new Set()
  for (const p of v.programs) {
    const pa = p.attrs || {}
    if (!pa.programKey) push(`program[${p.id}].attrs.programKey`, 'required')
    else if (pkeys.has(pa.programKey)) push(`program[${p.id}].attrs.programKey`, 'duplicate programKey: ' + pa.programKey)
    else pkeys.add(pa.programKey)
    for (const k of ['label', 'source', 'confidence', 'assumptionStatus']) if (typeof pa[k] !== 'string' || !pa[k]) push(`program[${p.id}].attrs.${k}`, 'must be a non-empty string')
    if (typeof pa.humanConfirmed !== 'boolean') push(`program[${p.id}].attrs.humanConfirmed`, 'must be a boolean')
    if (typeof pa.requirementStatus !== 'string' || !pa.requirementStatus) push(`program[${p.id}].attrs.requirementStatus`, 'must be a non-empty string')
    if (pa.humanConfirmed === false) {
      if (pa.assumptionStatus !== 'ASSUMPTION_BASED') push(`program[${p.id}].attrs.assumptionStatus`, 'must be ASSUMPTION_BASED while humanConfirmed is false')
      for (const f of ['areaRequirement', 'capacityRequirement']) if (pa[f] && pa[f].basis !== 'ASSUMPTION_BASED') push(`program[${p.id}].attrs.${f}.basis`, 'must be ASSUMPTION_BASED while humanConfirmed is false')
    }
    if (!pa.areaRequirement || typeof pa.areaRequirement !== 'object') push(`program[${p.id}].attrs.areaRequirement`, 'required object')
    if (!pa.capacityRequirement || typeof pa.capacityRequirement !== 'object') push(`program[${p.id}].attrs.capacityRequirement`, 'required object')
    if (!Array.isArray(pa.must)) push(`program[${p.id}].attrs.must`, 'required array')
    if (!Array.isArray(pa.mustNot)) push(`program[${p.id}].attrs.mustNot`, 'required array')
    if (pa.areaRequirement) {
      for (const [k, val] of Object.entries(pa.areaRequirement)) if (['min_m2', 'target_m2', 'max_m2'].includes(k) && val !== null && !Number.isFinite(val)) push(`program[${p.id}].attrs.areaRequirement.${k}`, 'must be finite or null')
      const { min_m2: lo, max_m2: hi } = pa.areaRequirement
      if (Number.isFinite(lo) && Number.isFinite(hi) && lo > hi) push(`program[${p.id}].attrs.areaRequirement`, 'min_m2 > max_m2')
    }
  }
  for (const k of (a.requiredProgramKeys || [])) if (!pkeys.has(k)) push('design_meta.attrs.requiredProgramKeys', 'unknown programKey: ' + k)
  for (const k of (a.accessProgramKeys || [])) if (!pkeys.has(k)) push('design_meta.attrs.accessProgramKeys', 'unknown programKey: ' + k)

  const zoneSpaceIds = v.floorSpaceIds
  for (const zi of v.zoneInfos) {
    if (!zi.rect) push(`zone[${zi.id}].geometry`, 'must be a valid rect geometry')
    if (zi.spaceIds.length !== 1) push(`zone[${zi.id}] located_in`, `expected exactly 1 located_in relation, got ${zi.spaceIds.length}`)
    else if (!zoneSpaceIds.includes(zi.spaceIds[0])) push(`zone[${zi.id}] located_in`, 'space is not on the design floor: ' + zi.spaceIds[0])
    if (zi.programIds.length !== 1) push(`zone[${zi.id}] implements`, `expected exactly 1 implements relation, got ${zi.programIds.length}`)
    else if (!v.programById.has(zi.programIds[0])) push(`zone[${zi.id}] implements`, 'target is not a program_requirement: ' + zi.programIds[0])
  }
  if (!v.zones.length) push('zone', 'at least one zone is required when design_meta exists')

  const kinds = new Set(v.constraints.map((c) => c.kind))
  for (const k of REQUIRED_CONSTRAINT_KINDS) if (!kinds.has(k)) push('constraints', 'missing required constraint kind: ' + k)
  for (const c of v.constraints) {
    if (REQUIRED_CONSTRAINT_KINDS.includes(c.kind)) {
      if (!c.attrs || typeof c.attrs.source !== 'string') push(`constraint[${c.id}].attrs.source`, 'required for design constraints')
      if (!c.attrs || typeof c.attrs.severity !== 'string') push(`constraint[${c.id}].attrs.severity`, 'required for design constraints')
    }
  }
  return { applicable: true, errors, view: v }
}

// ---------------------------------------------------------------------------
// deterministic evaluator
// ---------------------------------------------------------------------------
function resultSummary(checks) {
  const counts = { PASS: 0, FAIL: 0, NOT_VERIFIED: 0, ASSUMPTION_BASED: 0 }
  for (const c of checks) counts[c.status] = (counts[c.status] || 0) + 1
  const verified = counts.PASS + counts.FAIL
  return { ...counts, total: checks.length, verified_pass_rate: verified ? rounded(counts.PASS / verified, 4) : null, note: 'pass rate counts only PASS+FAIL; NOT_VERIFIED/ASSUMPTION_BASED are excluded' }
}

/**
 * Return checks + metrics (deterministic: no timestamps, no randomness).
 * `applicable:false` for a normal MBP without design_meta (A1/A2 data).
 */
export function evaluateDesign(state) {
  const v = designView(state)
  if (!v.applicable) return { applicable: false, schema: A31S_VALIDATION_SCHEMA, checks: [], metrics: [], summary: null, optionId: null }
  const checks = []
  const metrics = []
  const conflict = []
  const push = (id, kind, status, severity, message, details = {}) => {
    const constraintKind = REQUIRED_CONSTRAINT_KINDS.includes(kind) ? kind : null
    const constraint = constraintKind ? (v.constraintByKind.get(constraintKind) || [])[0] : null
    const c = { id, kind, status, severity, message, details, ...(constraint ? { constraintId: constraint.id } : {}) }
    checks.push(c)
    if (severity === 'hard' && status === 'FAIL') conflict.push(c)
    return c
  }
  const addMetric = (id, name, value, unit, status, formula, inputs) => metrics.push({ id, name, value, unit, status, formula, inputs })

  const spaces = v.floorSpaces.map((s) => ({ id: s.id, name: s.name, rect: rectOfGeometry(s.geometry), area_m2: rectOfGeometry(s.geometry)?.area_m2 || 0 }))
  const totalArea = spaces.reduce((s, x) => s + x.area_m2, 0)
  addMetric('space_area_total', '空间面积合计', rounded(totalArea, 4), 'm²', 'PASS', 'Σ(width_m × depth_m) over floor spaces', spaces.map((s) => s.id))
  for (const s of spaces) addMetric('space_area.' + s.id, '空间面积 ' + s.name, rounded(s.area_m2, 4), 'm²', 'PASS', 'width_m × depth_m', [s.id])

  const spacelike = spaces.filter((s) => s.rect)
  const dimBad = spaces.filter((s) => {
    const e = v.byId.get(s.id); return !s.rect || Math.abs(Number(e.attrs.宽_m) - s.rect.width_m) > 1e-6 || Math.abs(Number(e.attrs.深_m) - s.rect.depth_m) > 1e-6
  })
  push('area_space_basis', 'space_area_basis', dimBad.length ? 'FAIL' : 'PASS', 'hard', dimBad.length ? '空间面积/属性不一致' : '空间面积由 geometry.width_m×depth_m 重算，且与 attrs 宽/深一致（未用 __corr）', { spaces: spacelike.map((s) => ({ id: s.id, width_m: s.rect?.width_m, depth_m: s.rect?.depth_m, area_m2: rounded(s.area_m2, 4) })), __corr_ignored: true })
  if (spaces.length === 0) push('area_space_basis', 'space_area_basis', 'FAIL', 'hard', 'floor has no spaces')
  addMetric('space_area_dimension_check', '面积与属性一致', dimBad.length ? 'FAIL' : 'PASS', '', dimBad.length ? 'FAIL' : 'PASS', 'geometry vs attrs.宽_m/深_m', spaces.map((s) => s.id))

  const tol = RULES.thresholds.boundaryTolerance_m
  const badBoundary = []
  for (const zi of v.zoneInfos) {
    if (!zi.rect) { badBoundary.push({ zoneId: zi.id, reason: 'no rect geometry' }); continue }
    if (zi.spaceIds.length !== 1) { badBoundary.push({ zoneId: zi.id, reason: 'missing/ambiguous space' }); continue }
    const s = spaces.find((x) => x.id === zi.spaceIds[0])
    if (!s?.rect) { badBoundary.push({ zoneId: zi.id, reason: 'unknown space ' + zi.spaceIds[0] }); continue }
    if (!rectContains(s.rect, zi.rect, tol)) badBoundary.push({ zoneId: zi.id, spaceId: s.id, zone: zi.rect, space: s.rect, reason: 'outside space boundary' })
  }
  push('zone_within_space', 'zone_within_space', badBoundary.length ? 'FAIL' : 'PASS', 'hard', badBoundary.length ? 'zone 超出所属空间' : '所有 zone 位于所属空间内（容差 0.001m）', { tolerance_m: tol, failures: badBoundary })
  addMetric('zone_boundary_fail_count', 'zone 越界数量', badBoundary.length, 'count', badBoundary.length ? 'FAIL' : 'PASS', 'rect containment (tol 0.001m)', v.zoneInfos.map((z) => z.id))

  const overlapConf = []
  let overlapPairs = 0
  for (let i = 0; i < v.zoneInfos.length; i++) for (let j = i + 1; j < v.zoneInfos.length; j++) {
    const a = v.zoneInfos[i], b = v.zoneInfos[j]
    if (!a.rect || !b.rect) continue
    const ar = overlapArea(a.rect, b.rect)
    if (ar > 1e-6) { overlapPairs++; overlapConf.push({ a: a.id, b: b.id, overlap_m2: rounded(ar, 4) }) }
  }
  push('zone_non_overlap', 'zone_non_overlap', overlapConf.length ? 'FAIL' : 'PASS', 'hard', overlapConf.length ? 'zone 之间存在未授权重叠' : 'zone 之间无重叠', { allowed_overlap_m2: 0, overlaps: overlapConf })
  addMetric('zone_overlap_count', 'zone 重叠数量', overlapConf.length, 'count', overlapConf.length ? 'FAIL' : 'PASS', 'pairwise rect overlap > 0', v.zoneInfos.map((z) => z.id))

  const spaceBy = (id) => spaces.find((s) => s.id === id)
  const unassignedBySpace = []
  let unassignedTotal = 0
  for (const s of spaces) {
    const zones = v.zoneInfos.filter((z) => z.spaceIds.length === 1 && z.spaceIds[0] === s.id && z.rect)
    const sum = zones.reduce((a, z) => a + (z.rect?.area_m2 || 0), 0)
    const unassigned = s.area_m2 - sum
    unassignedTotal += Math.max(0, unassigned)
    unassignedBySpace.push({ spaceId: s.id, area_m2: rounded(s.area_m2, 4), zone_area_m2: rounded(sum, 4), unassigned_m2: rounded(unassigned, 4), zoneCount: zones.length })
  }
  const overCommitted = unassignedBySpace.filter((x) => x.unassigned_m2 < -1e-6)
  push('zone_area_balance', 'zone_within_space', overCommitted.length ? 'FAIL' : 'PASS', 'hard', overCommitted.length ? 'zone 面积大于空间面积' : 'zone 面积合计不超过空间面积；未分配区域已明确', { bySpace: unassignedBySpace, unassigned_total_m2: rounded(unassignedTotal, 4) })
  addMetric('zone_area_total', 'zone 面积合计', rounded(v.zoneInfos.reduce((a, z) => a + (z.rect?.area_m2 || 0), 0), 4), 'm²', 'PASS', 'Σ zone rect area', v.zoneInfos.map((z) => z.id))
  addMetric('space_utilization_pct', '空间利用率', totalArea ? rounded(100 * (totalArea - unassignedTotal) / totalArea, 2) : null, '%', 'PASS', '(Σ zone area / Σ space area) ×100; zones are non-overlapping if zone_non_overlap PASS', spaces.map((s) => s.id))

  const areaByProgram = {}
  for (const p of v.programs) areaByProgram[p.attrs.programKey] = 0
  for (const zi of v.zoneInfos) if (zi.programKey && zi.rect) areaByProgram[zi.programKey] = (areaByProgram[zi.programKey] || 0) + zi.rect.area_m2
  const requiredKeys = v.meta.attrs.requiredProgramKeys || []
  const missingPrograms = requiredKeys.filter((k) => !v.programByKey.has(k) || !(areaByProgram[k] > 0))
  push('program_coverage', 'program_coverage', missingPrograms.length ? 'FAIL' : 'PASS', 'hard', missingPrograms.length ? '功能需求无 zone 覆盖：' + missingPrograms.join(', ') : '所有 requiredProgramKeys 都有 >0 m² 的 zone', { requiredProgramKeys: requiredKeys, areaByProgram: Object.fromEntries(Object.entries(areaByProgram).map(([k, x]) => [k, rounded(x, 4)])), missing: missingPrograms })
  for (const [k, val] of Object.entries(areaByProgram)) addMetric('program_area.' + k, '功能面积 ' + k, rounded(val, 4), 'm²', 'PASS', 'Σ zone rect area where implements -> programKey', v.zoneInfos.filter((z) => z.programKey === k).map((z) => z.id))

  // Program area ranges are provisional assumptions (not human-confirmed facts).
  const areaTargets = []
  for (const [key, p] of v.programByKey.entries()) {
    const ar = p.attrs.areaRequirement || {}
    if (![ar.min_m2, ar.max_m2, ar.target_m2].some((x) => Number.isFinite(x))) continue
    const actual = areaByProgram[key] || 0
    const ok = (ar.min_m2 == null || actual >= ar.min_m2) && (ar.max_m2 == null || actual <= ar.max_m2)
    const confirmed = v.meta.attrs.humanConfirmed === true && p.attrs.humanConfirmed === true
    const targetStatus = confirmed ? (ok ? 'PASS' : 'FAIL') : 'ASSUMPTION_BASED'
    const comparison = ok ? 'within_proposed_range' : 'outside_proposed_range'
    areaTargets.push({ programKey: key, actual_m2: rounded(actual, 4), min_m2: ar.min_m2, target_m2: ar.target_m2, max_m2: ar.max_m2, inRange: ok, requirementConfirmed: confirmed })
    push('program_area_target.' + key, 'program_area', targetStatus, 'soft', confirmed ? (ok ? `面积在已确认需求内 (${key}: ${rounded(actual, 4)}m²)` : `面积超出已确认需求 (${key}: ${rounded(actual, 4)}m²)`) : (ok ? `与未经 Human 确认的 PROPOSED 区间比较：在此区间内 (${key}: ${rounded(actual, 4)}m²)；不算正式需求 PASS` : `与未经 Human 确认的 PROPOSED 区间比较：超出此区间 (${key}: ${rounded(actual, 4)}m²)；不算正式需求 FAIL`), { programKey: key, actual_m2: rounded(actual, 4), areaRequirement: ar, requirementConfirmed: confirmed, comparison })
  }
  const confirmedTargets = areaTargets.length > 0 && areaTargets.every((t) => t.requirementConfirmed) && v.meta.attrs.humanConfirmed === true
  if (areaTargets.length) push('program_area_targets', 'program_area', confirmedTargets ? (areaTargets.every((t) => t.inRange) ? 'PASS' : 'FAIL') : 'ASSUMPTION_BASED', 'soft', confirmedTargets ? '已确认的 program area targets' : 'program area targets 是 A3-1S 自拟的 PROPOSED 假设（不是 A3 Assessment AC-07 的值），未经 Human 确认；不是正式需求', { targets: areaTargets, requirementConfirmed: confirmedTargets, proposalSource: 'A3-1S-authored area targets (not AC-07)' })

  // floor props: membership via existing `space contains prop` relations
  const floorProps = v.floorPropIds.map((id) => v.byId.get(id)).filter(Boolean)
  const fp = []
  for (const p of floorProps) {
    const f = propFootprint(p)
    fp.push({ p, f })
  }
  const noFootprint = fp.filter((x) => !x.f).map((x) => x.p.id)
  const propBoundaryBad = []
  for (const { p, f } of fp) {
    if (!f || isWallMounted(p)) continue
    const owners = v.relations.filter((r) => r.to === p.id && r.kind === 'contains' && spaces.some((s) => s.id === r.from)).map((r) => r.from)
    if (!owners.length) { propBoundaryBad.push({ propId: p.id, reason: 'no containing floor space' }); continue }
    const s = spaces.find((x) => x.id === owners[0])
    if (!s?.rect || !rectContains(s.rect, f, 1e-6)) propBoundaryBad.push({ propId: p.id, type: p.attrs?.类型, spaceId: s?.id, rect: f, reason: 'outside space boundary' })
  }
  const propBoundaryStatus = propBoundaryBad.length ? 'FAIL' : (noFootprint.length ? 'NOT_VERIFIED' : 'PASS')
  push('prop_within_space', 'prop_within_space', propBoundaryStatus, 'hard', propBoundaryStatus === 'PASS' ? '所有可定位陈设的 AABB 位于所属空间内' : (propBoundaryBad.length ? '陈设超出边界' : '部分陈设缺少尺寸/位置，无法核对边界'), { failures: propBoundaryBad, missingFootprint: noFootprint, tolerance_m: 1e-6 })
  addMetric('prop_count', 'B1 1F 陈设数量', floorProps.length, 'count', 'PASS', 'props linked by space contains', spaces.map((s) => s.id))
  addMetric('prop_boundary_fail_count', '陈设越界数量', propBoundaryBad.length, 'count', propBoundaryBad.length ? 'FAIL' : 'PASS', 'AABB inside containing space', floorProps.map((p) => p.id))
  addMetric('prop_missing_footprint_count', '缺尺寸陈设数', noFootprint.length, 'count', noFootprint.length ? 'NOT_VERIFIED' : 'PASS', 'propSizes + transform', noFootprint)

  const overlapMin = RULES.thresholds.propOverlapMin_m2
  const obst = fp.filter((x) => x.f && isFloorObstacle(x.p))
  const propOverlaps = []; const allowedOverlaps = []
  for (let i = 0; i < obst.length; i++) for (let j = i + 1; j < obst.length; j++) {
    const a = obst[i], b = obst[j]
    const ar = overlapArea(a.f, b.f)
    if (ar <= overlapMin) continue
    const pair = [a.p.attrs?.类型, b.p.attrs?.类型].sort().join('|')
    const allowed = RULES.allowedAdjacentPairs.includes(pair)
    const rec = { a: a.p.id, b: b.p.id, types: [a.p.attrs?.类型, b.p.attrs?.类型], overlap_m2: rounded(ar, 4), pair }
    if (allowed) allowedOverlaps.push(rec); else propOverlaps.push(rec)
  }
  push('prop_non_overlap', 'prop_non_overlap', propOverlaps.length ? 'FAIL' : 'PASS', 'hard', propOverlaps.length ? '陈设之间存在未授权重叠' : '陈设之间无未授权重叠（允许接触/设计相邻另行列出）', { threshold_m2: overlapMin, unauthorized: propOverlaps, allowedAdjacent: allowedOverlaps })
  addMetric('prop_overlap_count', '未授权陈设重叠数量', propOverlaps.length, 'count', propOverlaps.length ? 'FAIL' : 'PASS', 'AABB overlap > 0.02 m², excluding allowed adjacency', floorProps.map((p) => p.id))
  addMetric('prop_allowed_adjacent_overlap_count', '允许的邻接重叠数量', allowedOverlaps.length, 'count', 'PASS', 'allowedAdjacentPairs from legacy rules', floorProps.map((p) => p.id))

  // Entrance projection. Uses the legacy viewer facade constant snapshot and
  // the record's 水平定位_m. Swing direction is NOT in the data.
  const opening = v.byId.get(v.meta.attrs.entranceOpeningId)
  const entrance = entranceGeometry(viewopeningAttrs(opening), spaces, v, RULES)
  if (entrance.problem) {
    push('entrance_opening_geometry', 'entrance_clearance', 'NOT_VERIFIED', 'hard', '入口几何无法从数据确定: ' + entrance.problem, { openingId: v.meta.attrs.entranceOpeningId })
  } else {
    push('entrance_opening_geometry', 'entrance_clearance', 'PASS', 'hard', '入口投影由 门窗记录 + facade 定位表 + 水平定位_m 推导；在房间1内', entrance)
    const clearObstacles = obst.filter((x) => overlapArea(x.f, entrance.clearRect) > 1e-6).map((x) => x.p.id)
    const ownerZones = v.zoneInfos.filter((z) => z.rect && pointInRect(z.rect, entrance.center[0], entrance.clearRect.y0 + 0.5, 1e-6)).map((z) => ({ zoneId: z.id, programKey: z.programKey }))
    const ownerOk = ownerZones.some((z) => z.programKey === 'welcome')
    const clearanceStatus = clearObstacles.length ? 'FAIL' : 'ASSUMPTION_BASED'
    push('entrance_clearance_1m', 'entrance_clearance', clearanceStatus, 'hard', clearObstacles.length ? '门洞前 1m 净空被陈设占用' : '门内 1m 净空在“朝内矩形”假设下无陈设；实际门扇摆向未在数据中', { clearRect: entrance.clearRect, obstacles: clearObstacles, swingDirection: 'not in data; assumed inward (south facade -> north/+y)' })
    push('entrance_zone_owner', 'entrance_clearance', ownerOk ? 'PASS' : 'FAIL', 'hard', ownerOk ? '入口 1m 净空中心属于 welcome zone' : '入口 1m 净空中心不在 welcome 功能分区', { center: entrance.center, ownerZones })
    addMetric('entrance_clearance_status', '入口净空状态', clearanceStatus, '', clearanceStatus, 'no floor prop intersects door-side 1m rect; swing assumption', [v.meta.attrs.entranceOpeningId])
  }

  // Circulation: the clarified rule applies to the primary route from the
  // entrance to each listed access program, including any interior doorway
  // that route crosses. It does NOT automatically require every room door.
  // Passage clearance and doorway width are separate fields.
  const circ = circulationModel(state, v, entrance)
  const perProgram = circ.programs || {}
  const routes = circ.routeChecks || {}
  const accessKeys = Array.isArray(v.meta.attrs.accessProgramKeys) ? v.meta.attrs.accessProgramKeys : []
  const routeList = Object.values(routes)
  const routeStatuses = routeList.map((r) => r.status)
  const overallStatus = routeList.length === accessKeys.length && routeStatuses.every((x) => x === 'PASS') ? 'PASS'
    : (routeStatuses.includes('FAIL') ? 'FAIL' : 'NOT_VERIFIED')
  const countStatus = (st) => routeList.filter((r) => r.status === st).length
  push('circulation_min_width', 'circulation_min_width', overallStatus, 'hard',
    `入口→主要功能区的逐条主要路线：PASS ${countStatus('PASS')} / NOT_VERIFIED ${countStatus('NOT_VERIFIED')} / FAIL ${countStatus('FAIL')}。1.2m 适用于入口→每个主要功能区的路线及路线上经过的内部门洞；不自动适用于所有门。门洞宽与通道净宽分开计算；0.9m 门洞不能靠绕行/栅格/开敞诊断算作满足 1.2m。` + (circ.reason ? ' ' + circ.reason : ''),
    { min_width_m: RULES.thresholds.circulationMinWidth_m, accessProgramKeys: accessKeys, routes, programs: perProgram, assumedInteriorDoors: circ.assumedDoors, method: circ.method, note: '1.2m is a this-round product design constraint, not building code compliance; only primary routes are checked' })
  for (const [k, r] of Object.entries(routes)) push('circulation_route.' + k, 'circulation_min_width', r.status, 'soft', `主要路线入口→${k}：${r.status}。${r.reason}`, r)
  addMetric('circulation_route_passage_width_m', '主要路线通道净宽（不含内部门洞宽）', Object.fromEntries(Object.entries(routes).map(([k, r]) => [k, r.passage_clear_width_m])), 'm', overallStatus, 'with-door routes: open-connection diagnostic (interior boundaries open, door width excluded); no-door routes: grid clearance with real walls', routeList.map((r) => r.targetZoneIds).flat())
  addMetric('circulation_route_door_width_m', '主要路线内部门洞净宽（数据字段）', Object.fromEntries(Object.entries(routes).map(([k, r]) => [k, r.door_clear_width_m])), 'm', overallStatus, 'min room.attrs.门洞.宽_m for doors on route; door positions are viewer.roomDoorSpec assumption (NOT_VERIFIED). null means no interior door on route', routeList.flatMap((r) => r.doors.map((d) => d.id)))
  addMetric('circulation_route_combined_width_under_door_assumption_m', '若假设门位成立的合并瓶颈', Object.fromEntries(Object.entries(routes).map(([k, r]) => [k, r.combined_width_under_assumed_door_geometry_m])), 'm', overallStatus, 'min(passage_clear_width_m, door_clear_width_m) for door routes; no-door routes use passage; conditional only', routeList.map((r) => r.targetZoneIds).flat())

  // Assumption-based capacity indicators: count conventions are explicit
  // assumptions; never canonical truth.
  const seats = (zoneFilter) => {
    let n = 0
    for (const zi of v.zoneInfos.filter(zoneFilter)) for (const pid of zi.propIds) {
      const p = v.byId.get(pid); n += SEAT_WEIGHTS[p?.attrs?.['类型']] || 0
    }
    return n
  }
  const displayM = (zoneFilter) => {
    let n = 0
    for (const zi of v.zoneInfos.filter(zoneFilter)) for (const pid of zi.propIds) {
      const p = v.byId.get(pid); const t = p?.attrs?.['类型']; if (DISPLAY_TYPES.has(t)) n += Number(RULES.propSizes[t]?.宽 || 0)
    }
    return n
  }
  const capacities = {
    experience_workstations: seats((z) => z.programKey === 'experience'),
    lightfood_seats: seats((z) => z.programKey === 'lightfood'),
    retail_display_m: rounded(displayM((z) => z.programKey === 'retail'), 2),
    welcome_seats: seats((z) => z.programKey === 'welcome'),
  }
  addMetric('capacity_indicators_provisional', '容量指标（假设计数）', capacities, 'mixed', 'ASSUMPTION_BASED', 'seat weights {椅子/吧椅/扶手椅/凳子:1, 长椅/沙发:2}; display width 展示柜/书架; targets are A3 Assessment proposals, unconfirmed', v.zoneInfos.map((z) => z.id))

  const summary = resultSummary(checks)
  return {
    applicable: true, schema: A31S_VALIDATION_SCHEMA, scenarioId: v.meta.attrs.scenarioId, optionId: v.meta.attrs.optionId,
    revision: state.manifest?.revision || null, checks, metrics, summary,
    blockingFailures: conflict.map((c) => c.id), assumptions: v.meta.attrs.assumptions || [],
    requirementConfirmation: { humanConfirmed: v.meta.attrs.humanConfirmed === true, allProgramsHumanConfirmed: v.programs.every((p) => p.attrs.humanConfirmed === true), requirementStatus: v.meta.attrs.requirementStatus || null, source: 'A3-1S provisional plan; capacity minima from A3 Assessment AC-07; area targets authored in A3-1S; all unconfirmed', note: 'proposed numbers are not formal requirements; deterministic counts are separate from business acceptance' },
  }
}

function viewopeningAttrs(opening) { return opening?.attrs || null }

/** Compute entrance projection from the archived viewer facade constant. */
export function entranceGeometry(opening, spaces, v, rules = RULES) {
  if (!opening || typeof opening !== 'object') return { problem: 'opening attrs missing' }
  const key = `${opening['建筑']}|${opening['立面']}`
  const seg = rules.facadeGeometry?.[key]
  if (!seg) return { problem: 'no facade geometry in rule snapshot for ' + key }
  const s = Number(opening['水平定位_m']), w = Number(opening['洞口宽_m']), h = Number(opening['洞口高_m'])
  if (![s, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return { problem: 'opening dimensions invalid' }
  if (s < seg.s0 - 1e-6 || s > seg.s1 + 1e-6) return { problem: 'horizontal positioning outside facade s range' }
  const t = (s - seg.s0) / (seg.s1 - seg.s0)
  const cx = seg.from[0] + (seg.to[0] - seg.from[0]) * t
  const cy = seg.from[1] + (seg.to[1] - seg.from[1]) * t
  const horiz = Math.abs(seg.to[1] - seg.from[1]) < 1e-9
  // Find the room immediately inside this facade point.
  const candidates = spaces.filter((s0) => s0.rect && (horiz ? cx >= s0.rect.x0 && cx <= s0.rect.x1 && (s0.rect.y0 <= cy + 0.5 || s0.rect.y1 >= cy - 0.5) : cy >= s0.rect.y0 && cy <= s0.rect.y1))
  // More precise: room center on the interior side of the line.
  const room = candidates.find((s0) => {
    if (!s0.rect) return false
    if (horiz) return Math.min(Math.abs(s0.rect.y0 - cy), Math.abs(s0.rect.y1 - cy)) <= 0.5
    return Math.min(Math.abs(s0.rect.x0 - cx), Math.abs(s0.rect.x1 - cx)) <= 0.5
  }) || candidates[0]
  if (!room) return { problem: 'no space inside facade projection' }
  const r = room.rect
  let inward, clearRect
  if (horiz) {
    if (Math.abs(cy - r.y0) <= 0.5) { inward = [0, 1]; clearRect = { x0: cx - w / 2, x1: cx + w / 2, y0: r.y0, y1: r.y0 + 1.0 } }
    else if (Math.abs(cy - r.y1) <= 0.5) { inward = [0, -1]; clearRect = { x0: cx - w / 2, x1: cx + w / 2, y0: r.y1 - 1.0, y1: r.y1 } }
    else return { problem: 'door record is not on a room boundary' }
  } else {
    if (Math.abs(cx - r.x0) <= 0.5) { inward = [1, 0]; clearRect = { x0: r.x0, x1: r.x0 + 1.0, y0: cy - w / 2, y1: cy + w / 2 } }
    else if (Math.abs(cx - r.x1) <= 0.5) { inward = [-1, 0]; clearRect = { x0: r.x1 - 1.0, x1: r.x1, y0: cy - w / 2, y1: cy + w / 2 } }
    else return { problem: 'door record is not on a room boundary' }
  }
  return { center: [cx, cy], width_m: w, height_m: h, facadeKey: key, facadeSegment: seg, t, inward, clearRect, roomId: room.id, projectingSource: 'viewer FACADES snapshot + open record 水平定位_m; swing not in data' }
}

// ---------------------------------------------------------------------------
// Circulation raster model (assumed room doors from old viewer roomDoorSpec)
// ---------------------------------------------------------------------------
export function assumedRoomDoors(v) {
  const spaces = v.floorSpaces.map((e) => ({ entity: e, rect: rectOfGeometry(e.geometry), id: e.id, name: e.name })).filter((s) => s.rect)
  const corr = spaces.find((s) => s.entity.attrs?.类型 === '走廊')
  if (!corr) return []
  const doors = []
  for (const s of spaces) {
    if (s === corr) continue
    const r = s.rect, c = corr.rect
    const cx = r.x0 + r.width_m / 2, cy = r.y0 + r.depth_m / 2
    const ccx = c.x0 + c.width_m / 2, ccy = c.y0 + c.depth_m / 2
    const dx = ccx - cx, dy = ccy - cy
    const dw = Math.max(0.3, Math.min(Number(s.entity.attrs?.门洞?.宽_m) || 0.9, r.width_m - 0.2, r.depth_m - 0.2))
    const dh = Math.min(Number(s.entity.attrs?.门洞?.高_m) || 2.05, 3)
    let side, cAlong
    if (Math.abs(dy) >= Math.abs(dx)) {
      side = dy > 0 ? 'N' : 'S'
      cAlong = Math.min(Math.max(ccx, r.x0 + dw / 2 + 0.25), r.x0 + r.width_m - dw / 2 - 0.25)
    } else {
      side = dx > 0 ? 'E' : 'W'
      cAlong = Math.min(Math.max(ccy, r.y0 + dw / 2 + 0.25), r.y0 + r.depth_m - dw / 2 - 0.25)
    }
    doors.push({ id: 'assumed-door.' + s.id, roomId: s.id, roomName: s.name, side, centerAlong_m: cAlong, width_m: dw, height_m: dh, source: 'viewer.roomDoorSpec heuristic; NOT in room data', positionStatus: 'ASSUMPTION_BASED' })
  }
  return doors
}

function spacesShareBoundary(a, b) {
  const eps = 1e-6
  const yAdjacent = Math.abs(a.rect.y1 - b.rect.y0) < eps || Math.abs(b.rect.y1 - a.rect.y0) < eps
  if (yAdjacent) return Math.min(a.rect.x1, b.rect.x1) - Math.max(a.rect.x0, b.rect.x0) > 0.3
  const xAdjacent = Math.abs(a.rect.x1 - b.rect.x0) < eps || Math.abs(b.rect.x1 - a.rect.x0) < eps
  if (xAdjacent) return Math.min(a.rect.y1, b.rect.y1) - Math.max(a.rect.y0, b.rect.y0) > 0.3
  return false
}

function spacePathBetween(spaces, fromId, toId) {
  if (fromId === toId) return [fromId]
  const adj = new Map(spaces.map((s) => [s.id, []]))
  for (let i = 0; i < spaces.length; i++) for (let j = i + 1; j < spaces.length; j++) {
    if (spacesShareBoundary(spaces[i], spaces[j])) { adj.get(spaces[i].id).push(spaces[j].id); adj.get(spaces[j].id).push(spaces[i].id) }
  }
  const q = [fromId]; const prev = new Map([[fromId, null]])
  for (let i = 0; i < q.length; i++) {
    for (const nb of adj.get(q[i]) || []) if (!prev.has(nb)) { prev.set(nb, q[i]); q.push(nb) }
  }
  if (!prev.has(toId)) return null
  const out = []; for (let cur = toId; cur !== null; cur = prev.get(cur)) out.push(cur)
  return out.reverse()
}

function doorIsOnSpaceEdge(door, a, b) {
  const eps = 1e-6
  const room = door.roomId === a.id ? a : (door.roomId === b.id ? b : null)
  if (!room) return false
  const other = room === a ? b : a
  if (door.side === 'N') return Math.abs(other.rect.y0 - room.rect.y1) < eps && Math.min(other.rect.x1, room.rect.x1) - Math.max(other.rect.x0, room.rect.x0) > 0.2
  if (door.side === 'S') return Math.abs(other.rect.y1 - room.rect.y0) < eps && Math.min(other.rect.x1, room.rect.x1) - Math.max(other.rect.x0, room.rect.x0) > 0.2
  if (door.side === 'E') return Math.abs(other.rect.x0 - room.rect.x1) < eps && Math.min(other.rect.y1, room.rect.y1) - Math.max(other.rect.y0, room.rect.y0) > 0.2
  if (door.side === 'W') return Math.abs(other.rect.x1 - room.rect.x0) < eps && Math.min(other.rect.y1, room.rect.y1) - Math.max(other.rect.y0, room.rect.y0) > 0.2
  return false
}

export function circulationModel(state, v = designView(state), entrance = null) {
  const rules = RULES
  const step = rules.thresholds.gridStep_m
  const minWidth = rules.thresholds.circulationMinWidth_m
  const spaces = v.floorSpaces.map((e) => ({ id: e.id, name: e.name, rect: rectOfGeometry(e.geometry), entity: e })).filter((s) => s.rect)
  if (!spaces.length) return { programs: {}, routeChecks: {}, reason: 'no floor spaces', method: 'grid' }
  if (!entrance || !entrance.clearRect) return { programs: {}, routeChecks: {}, reason: 'entrance geometry unavailable', method: 'grid' }
  const assumedDoors = assumedRoomDoors(v)
  const x0 = Math.min(...spaces.map((s) => s.rect.x0)), x1 = Math.max(...spaces.map((s) => s.rect.x1))
  const y0 = Math.min(...spaces.map((s) => s.rect.y0)), y1 = Math.max(...spaces.map((s) => s.rect.y1))
  const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step)
  const N = nx * ny
  const center = (ix, iy) => [x0 + (ix + 0.5) * step, y0 + (iy + 0.5) * step]
  const idx = (ix, iy) => iy * nx + ix
  const inb = (ix, iy) => ix >= 0 && iy >= 0 && ix < nx && iy < ny
  const isInside = (x, y) => spaces.some((s) => x >= s.rect.x0 - 1e-12 && x <= s.rect.x1 + 1e-12 && y >= s.rect.y0 - 1e-12 && y <= s.rect.y1 + 1e-12)

  // runRaster(true): the conditional model with wall boundaries and assumed
  // door gaps (legacy diagnostic). runRaster(false): interior room boundaries
  // are open, which isolates "passage / furniture obstruction" from the
  // interior-door width. The latter must NOT be called a valid full route.
  const runRaster = (useAssumedDoorGaps) => {
    const blocked = new Uint8Array(N)
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const [x, y] = center(ix, iy); let b = !isInside(x, y)
      if (!b && useAssumedDoorGaps) {
        for (const d of assumedDoors) {
          const r = spaces.find((s) => s.id === d.roomId)?.rect; if (!r) continue
          const th = rules.thresholds.wallThickness_m / 2
          if ((d.side === 'N' || d.side === 'S') && Math.abs(y - (d.side === 'N' ? r.y1 : r.y0)) <= th) {
            if (!(Math.abs(x - d.centerAlong_m) <= d.width_m / 2)) b = true
          } else if ((d.side === 'E' || d.side === 'W') && Math.abs(x - (d.side === 'E' ? r.x1 : r.x0)) <= th) {
            if (!(Math.abs(y - d.centerAlong_m) <= d.width_m / 2)) b = true
          }
        }
      }
      if (b) blocked[idx(ix, iy)] = 1
    }
    for (const pid of v.floorPropIds) {
      const p = v.byId.get(pid); if (!p || !isFloorObstacle(p)) continue
      const f = propFootprint(p); if (!f) continue
      const ix0 = Math.max(0, Math.floor((f.x0 - x0) / step)), ix1 = Math.min(nx - 1, Math.floor((f.x1 - x0) / step))
      const iy0 = Math.max(0, Math.floor((f.y0 - y0) / step)), iy1 = Math.min(ny - 1, Math.floor((f.y1 - y0) / step))
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
        const [x, y] = center(ix, iy)
        if (x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1) blocked[idx(ix, iy)] = 1
      }
    }
    const INF = 1e9
    const d = new Float32Array(N)
    for (let i = 0; i < N; i++) d[i] = blocked[i] ? 0 : INF
    const diag = Math.SQRT2
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = idx(ix, iy); if (!d[i]) continue
      let v0 = d[i]
      if (ix > 0) v0 = Math.min(v0, d[i - 1] + 1)
      if (iy > 0) { v0 = Math.min(v0, d[i - nx] + 1); if (ix > 0) v0 = Math.min(v0, d[i - nx - 1] + diag); if (ix < nx - 1) v0 = Math.min(v0, d[i - nx + 1] + diag) }
      d[i] = v0
    }
    for (let iy = ny - 1; iy >= 0; iy--) for (let ix = nx - 1; ix >= 0; ix--) {
      const i = idx(ix, iy); if (!d[i]) continue
      let v0 = d[i]
      if (ix < nx - 1) v0 = Math.min(v0, d[i + 1] + 1)
      if (iy < ny - 1) { v0 = Math.min(v0, d[i + nx] + 1); if (ix < nx - 1) v0 = Math.min(v0, d[i + nx + 1] + diag); if (ix > 0) v0 = Math.min(v0, d[i + nx - 1] + diag) }
      d[i] = v0
    }
    const best = new Float64Array(N).fill(-1)
    const heap = []
    const heapPush = (i, val) => { let j = heap.length; heap.push({ i, v: val }); while (j > 0) { const p = (j - 1) >> 1; if (heap[p].v >= heap[j].v) break; const t = heap[p]; heap[p] = heap[j]; heap[j] = t; j = p } }
    const heapPop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let j = 0; for (;;) { let c = j * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].v > heap[c].v) c++; if (heap[c].v <= heap[j].v) break; const t = heap[j]; heap[j] = heap[c]; heap[c] = t; j = c } } return top }
    const startCells = []
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const [x, y] = center(ix, iy)
      if (x >= entrance.clearRect.x0 && x <= entrance.clearRect.x1 && y >= entrance.clearRect.y0 && y <= entrance.clearRect.y1 && !blocked[idx(ix, iy)]) startCells.push(idx(ix, iy))
    }
    for (const i of startCells) { const v0 = d[i] * step; if (v0 > best[i]) { best[i] = v0; heapPush(i, v0) } }
    while (heap.length) {
      const { i, v: cv } = heapPop(); if (cv < best[i]) continue
      const ix = i % nx, iy = Math.floor(i / nx)
      for (const [dx2, dy2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx2, jy = iy + dy2; if (!inb(jx, jy)) continue
        const j = idx(jx, jy); if (blocked[j]) continue
        const nv = Math.min(cv, d[j] * step)
        if (nv > best[j]) { best[j] = nv; heapPush(j, nv) }
      }
    }
    return best
  }

  const best = runRaster(true)    // conditional: walls + assumed 0.9m door gaps
  const bestOpen = runRaster(false) // diagnostic only: interior boundaries open, door width excluded
  const accessKeys = Array.isArray(v.meta.attrs.accessProgramKeys) ? v.meta.attrs.accessProgramKeys : []
  const programs = {}
  const routeChecks = {}
  for (const key of accessKeys) {
    const targetZones = v.zoneInfos.filter((z) => z.programKey === key && z.rect)
    const targetSpaceIds = [...new Set(targetZones.flatMap((z) => z.spaceIds))]
    let bottleneck = 0, anyReachable = false, openBottleneck = 0
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const [x, y] = center(ix, iy); const i = idx(ix, iy)
      const zhit = targetZones.some((z0) => pointInRect(z0.rect, x, y, 0))
      if (!zhit) continue
      if (best[i] >= 0) { anyReachable = true; bottleneck = Math.max(bottleneck, best[i]) }
      if (bestOpen[i] >= 0) openBottleneck = Math.max(openBottleneck, bestOpen[i])
    }
    const closedWidth = rounded(2 * bottleneck, 3)
    const openWidth = rounded(2 * openBottleneck, 3)
    programs[key] = {
      bottleneck_clearance_m: rounded(bottleneck, 3), bottleneck_width_m: closedWidth,
      reachable_at_1_2: bottleneck + 1e-9 >= minWidth / 2, reachable_by_any_free_route: anyReachable,
      passage_width_without_door_limit_m: openWidth,
    }

    // Main route: entrance room -> target zone's space, following the floor
    // adjacency graph. If the target is in another room, every shared boundary
    // on the path must contain an interior door; its assumed position is NOT
    // observed data. Only primary routes are checked (not every unrelated door).
    let spacePath = null
    if (targetSpaceIds.includes(entrance.roomId)) spacePath = [entrance.roomId]
    else if (targetSpaceIds.length === 1) spacePath = spacePathBetween(spaces, entrance.roomId, targetSpaceIds[0])
    const routeDoors = []
    if (spacePath) {
      for (let i = 0; i + 1 < spacePath.length; i++) {
        const a = spaces.find((s) => s.id === spacePath[i]); const b = spaces.find((s) => s.id === spacePath[i + 1])
        for (const d of assumedDoors) if (doorIsOnSpaceEdge(d, a, b) && !routeDoors.some((x) => x.id === d.id)) routeDoors.push(d)
      }
    }
    const doorMin = routeDoors.length ? rounded(Math.min(...routeDoors.map((d) => d.width_m)), 3) : null
    const hasDoor = routeDoors.length > 0
    const passageWidth = hasDoor ? openWidth : closedWidth
    let status = 'NOT_VERIFIED'
    let reason = ''
    if (!spacePath) {
      reason = 'no unambiguous space path from entrance room to target zone; NOT_VERIFIED'
    } else if (hasDoor) {
      reason = `main route crosses ${routeDoors.length} interior door(s). Position is viewer roomDoorSpec assumption, not measured; data 门洞.宽_m=${doorMin}m < ${minWidth}m. Door width cannot be satisfied by detour/raster/open-diagnostic. Route remains NOT_VERIFIED (if the assumed door location is correct, the door fails 1.2m).`
    } else if (passageWidth + 1e-9 >= minWidth) {
      status = 'PASS'
      reason = `main route is in the entrance room (no interior door on this route); passage clear width ${passageWidth}m >= ${minWidth}m`
    } else {
      status = 'FAIL'
      reason = `main route is in the entrance room (no interior door); passage clear width ${passageWidth}m < ${minWidth}m`
    }
    routeChecks[key] = {
      programKey: key, fromOpeningId: v.meta.attrs.entranceOpeningId, entranceRoomId: entrance.roomId,
      targetZoneIds: targetZones.map((z) => z.id), targetSpaceIds, spacePath, status, reason,
      doors: routeDoors.map((d) => ({ id: d.id, roomId: d.roomId, roomName: d.roomName, side: d.side, centerAlong_m: d.centerAlong_m, width_m: d.width_m, source: d.source, positionStatus: d.positionStatus })),
      door_clear_width_m: doorMin, door_width_source: hasDoor ? 'room.attrs.门洞.宽_m; location only viewer.roomDoorSpec assumption' : 'no interior door on this route',
      door_position_basis: hasDoor ? 'ASSUMPTION_BASED (not in room data)' : 'NOT_APPLICABLE',
      passage_clear_width_m: passageWidth,
      passage_width_basis: hasDoor ? 'open-connection diagnostic: interior boundaries treated open to isolate passage/furniture; door width excluded — NOT a valid full route' : 'grid clearance with actual interior boundary walls; no door on route',
      width_with_assumed_doors_m: closedWidth,
      combined_width_under_assumed_door_geometry_m: hasDoor ? rounded(Math.min(openWidth, doorMin), 3) : closedWidth,
      door_width_meets_1_2_if_position_assumed: hasDoor ? doorMin + 1e-9 >= minWidth : null,
      door_requirement_applies_here: hasDoor,
    }
  }
  return {
    method: `raster ${step}m; chamfer clearance; widest 4-neighbour path; walls ${rules.thresholds.wallThickness_m}m with assumed doors; separate open-connection passage diagnostic`,
    assumedDoors, programs, routeChecks, grid: { nx, ny, step },
    note: 'bottleneck ≈ 2×clearance distance; 0.05m raster approx; door positions are viewer-derived assumptions. Door width and passage width are separate; door 0.9m cannot pass 1.2m via detours.',
  }
}

/** Convenience wrapper used by validate.mjs: design structure + hard checks. */
export function validateDesignProject(state) {
  const s = validateDesignStructure(state)
  if (!s.applicable) return { applicable: false, errors: [], evaluation: null }
  const errors = [...s.errors]
  let evaluation = null
  if (!errors.length) {
    evaluation = evaluateDesign(state)
    for (const c of evaluation.checks) if (c.severity === 'hard' && c.status === 'FAIL') errors.push({ path: 'design.' + c.id, message: c.message })
  }
  return { applicable: true, errors, evaluation }
}
