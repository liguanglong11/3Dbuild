// A3-2-T2 experimental layout solver (isolated branch).
// Deterministic bounded enumeration over program→space assignments, a transparent
// min-slack area allocation, and catalog-based furniture kits. No external solver.
// Reads only a structured request + raw space facts (never A3-1S plans).
import { getRules } from '../../src/design.mjs'

const sum = (a) => a.reduce((s, x) => s + x, 0)
const r3 = (x) => Math.round(x * 1000) / 1000
const r4 = (x) => Math.round(x * 10000) / 10000

function allocateEven(group, totalArea) {
  const lo = sum(group.map((p) => p.areaRequirement.min_m2))
  const hi = sum(group.map((p) => p.areaRequirement.max_m2))
  if (lo > totalArea + 1e-9) return { ok: false, reason: `min area sum ${lo} > available ${r3(totalArea)}` }
  if (hi < totalArea - 1e-9) return { ok: false, reason: `max area sum ${hi} < available ${r3(totalArea)}` }
  const areas = new Map(group.map((p) => [p.programKey, p.areaRequirement.min_m2]))
  let remaining = totalArea - lo
  const active = new Set(group.map((p) => p.programKey))
  for (let guard = 0; remaining > 1e-9 && guard < 50; guard++) {
    const share = remaining / active.size
    let used = 0
    for (const p of group) {
      if (!active.has(p.programKey)) continue
      const cur = areas.get(p.programKey); const cap = p.areaRequirement.max_m2 - cur
      const add = Math.min(share, Math.max(0, cap), remaining - used)
      if (add > 0) { areas.set(p.programKey, cur + add); used += add }
      if (cur + add >= p.areaRequirement.max_m2 - 1e-9) active.delete(p.programKey)
    }
    remaining -= used
    if (used <= 1e-12) break
  }
  if (remaining > 1e-6) return { ok: false, reason: `cannot allocate min-slack remaining ${r4(remaining)} within maxima` }
  return { ok: true, areas }
}
function widthFor(area, depth) { return r3(area / depth) }

function iterateAssignments(programs, spaceIds) {
  const out = []
  const cur = new Map(spaceIds.map((s) => [s, []]))
  function rec(i) {
    if (i === programs.length) {
      if (spaceIds.every((s) => cur.get(s).length > 0)) out.push(new Map([...cur.entries()].map(([k, v]) => [k, [...v]])))
      return
    }
    for (const sid of spaceIds) { cur.get(sid).push(programs[i]); rec(i + 1); cur.get(sid).pop() }
  }
  rec(0); return out
}

function zonesForSpace(space, entries, request) {
  const order = request.requiredProgramKeys.map((k) => entries.find((e) => e.program.programKey === k)).filter(Boolean)
  const entrance = space.id === request.entranceSpaceId
  const ordered = entrance ? [...order.filter((e) => e.program.programKey !== 'welcome'), ...order.filter((e) => e.program.programKey === 'welcome')] : order
  const width = space.width_m, depth = space.depth_m
  const widths = ordered.map((e, i) => i < ordered.length - 1 ? widthFor(e.area, depth) : r4(width - sum(ordered.slice(0, i).map((x) => widthFor(x.area, depth)))))
  let x = space.x_m; const out = []
  ordered.forEach((e, i) => { const w = widths[i]; out.push({ key: e.program.programKey, label: e.program.label || e.program.programKey, spaceId: space.id, x_m: r4(x), y_m: r4(space.y_m), width_m: r4(w), depth_m: r4(depth), area_m2: r3(w * depth) }); x += w })
  return out
}

function addTableRow(props, zone, n, chairsPerTable, prefix) {
  const cy = zone.y_m + zone.depth_m - 1.37
  for (let i = 0; i < n; i++) {
    const cx = zone.x_m + zone.width_m * (i + 0.5) / n
    props.push({ name: `${prefix}桌${String(i + 1).padStart(2, '0')}`, type: '桌子', zoneKey: zone.key, position: [r3(cx), r3(cy), 0.45], rotationDeg: 0 })
    for (const dx of [-0.35, 0.35]) {
      props.push({ name: `${prefix}南椅${String(i + 1).padStart(2, '0')}-${dx < 0 ? 'a' : 'b'}`, type: '椅子', zoneKey: zone.key, position: [r3(cx + dx), r3(cy - 0.8), 0.45], rotationDeg: 0 })
      if (chairsPerTable === 4) props.push({ name: `${prefix}北椅${String(i + 1).padStart(2, '0')}-${dx < 0 ? 'a' : 'b'}`, type: '椅子', zoneKey: zone.key, position: [r3(cx + dx), r3(cy + 0.8), 0.45], rotationDeg: 180 })
    }
  }
}
function addRetailPack(props, zone) {
  const seq = [['展示柜', 1.4, 0.422], ['展示柜', 1.4, 0.422], ['书架', 1.8, 0.32], ['书架', 1.8, 0.32], ['书架', 1.8, 0.32]]
  let top = zone.y_m + zone.depth_m - 0.1, cursor = zone.x_m + 0.1, rowDepth = 0
  seq.forEach(([type, w, d], i) => {
    if (cursor + w > zone.x_m + zone.width_m - 0.1) { top -= rowDepth + 0.1; cursor = zone.x_m + 0.1; rowDepth = 0 }
    props.push({ name: `零售${type}${i + 1}`, type, zoneKey: zone.key, position: [r3(cursor + w / 2), r3(top - d / 2), 0.45], rotationDeg: 0 })
    cursor += w + 0.1; rowDepth = Math.max(rowDepth, d)
  })
}
function addBenches(props, zone) {
  const y = zone.y_m + zone.depth_m - 0.1 - getRules().propSizes['长椅']['深'] / 2
  for (let i = 0; i < 2; i++) props.push({ name: `入口长椅${String(i + 1).padStart(2, '0')}`, type: '长椅', zoneKey: zone.key, position: [r3(zone.x_m + 0.1 + 0.8 + i * 1.7), r3(y), 0.45], rotationDeg: 0 })
}
export function furnitureForZones(zones) {
  const props = []
  for (const z of zones) {
    if (z.key === 'experience') addTableRow(props, z, 4, 2, '体验')
    else if (z.key === 'lightfood') addTableRow(props, z, 3, 4, '轻食')
    else if (z.key === 'retail') addRetailPack(props, z)
    else if (z.key === 'welcome') addBenches(props, z)
  }
  return props
}
export function countCapacity(props, zones) {
  const cat = getRules().propSizes
  const inZone = (pk) => props.filter((p) => zones.find((z) => z.key === p.zoneKey)?.key === pk)
  const seatWeight = (t) => ({ '椅子': 1, '吧椅': 1, '扶手椅': 1, '凳子': 1, '长椅': 2, '沙发': 2 }[t] || 0)
  return {
    experience_workstations: inZone('experience').filter((p) => p.type === '椅子').length,
    lightfood_seats: inZone('lightfood').reduce((s, p) => s + seatWeight(p.type), 0),
    retail_display_m: r3(inZone('retail').filter((p) => ['展示柜', '书架'].includes(p.type)).reduce((s, p) => s + (cat[p.type]?.['宽'] || 0), 0)),
    welcome_seats: inZone('welcome').reduce((s, p) => s + seatWeight(p.type), 0)
  }
}
function objectiveScore(c, weights) { return Object.entries(weights).reduce((s, [k, w]) => s + w * (c.areaByProgram[k] || 0), 0) }

export function solveLayout(request, spaces) {
  const programByKey = new Map(request.programs.map((p) => [p.programKey, p]))
  const circProgram = programByKey.get('circulation')
  const required = request.requiredProgramKeys
  const circSpace = [...spaces].sort((a, b) => (a.depth_m * a.width_m) - (b.depth_m * b.width_m))[0]
  const otherSpaces = spaces.filter((s) => s.id !== circSpace.id)
  if (!circProgram || !circSpace) return { ok: false, code: 'E_LAYOUT_UNSAT', message: 'request must include circulation and at least one other space' }
  const circArea = circSpace.width_m * circSpace.depth_m
  if (circArea < circProgram.areaRequirement.min_m2 - 1e-9 || circArea > circProgram.areaRequirement.max_m2 + 1e-9) return { ok: false, code: 'E_LAYOUT_UNSAT', message: `circulation space area ${r3(circArea)} outside [${circProgram.areaRequirement.min_m2},${circProgram.areaRequirement.max_m2}]`, conflicts: [{ programKey: 'circulation', actual: r3(circArea), want: circProgram.areaRequirement }] }
  const others = required.filter((k) => k !== 'circulation').map((k) => programByKey.get(k))
  const assignments = iterateAssignments(others, otherSpaces.map((s) => s.id))
  const feasible = []; const rejected = []
  for (const assign of assignments) {
    const areaByProgram = {}; let ok = true; const reasons = []
    if (!assign.get(request.entranceSpaceId)?.some((p) => p.programKey === 'welcome')) { rejected.push({ assignment: Object.fromEntries([...assign].map(([k, v]) => [k, v.map((p) => p.programKey)])), reason: 'no welcome zone in entrance space' }); continue }
    for (const [sid, progs] of assign) {
      const sp = otherSpaces.find((s) => s.id === sid); if (!sp) continue
      const a = allocateEven(progs, sp.width_m * sp.depth_m)
      if (!a.ok) { ok = false; reasons.push(`${sid}: ${a.reason}`); break }
      for (const p of progs) areaByProgram[p.programKey] = a.areas.get(p.programKey)
    }
    if (!ok) { rejected.push({ assignment: Object.fromEntries([...assign].map(([k, v]) => [k, v.map((p) => p.programKey)])), reason: reasons.join('; ') }); continue }
    const zs = []
    for (const [sid, progs] of assign) { const sp = otherSpaces.find((s) => s.id === sid); const entries = progs.map((p) => ({ program: p, area: areaByProgram[p.programKey] })); zs.push(...zonesForSpace(sp, entries, request)) }
    const cz = [{ key: 'circulation', label: circProgram.label, spaceId: circSpace.id, x_m: circSpace.x_m, y_m: circSpace.y_m, width_m: circSpace.width_m, depth_m: circSpace.depth_m, area_m2: r3(circArea) }]
    const zones = [...zs, ...cz].sort((a, b) => a.spaceId.localeCompare(b.spaceId) || a.x_m - b.x_m)
    const props = furnitureForZones(zones); const cap = countCapacity(props, zones)
    const metricMap = { workstations: 'experience_workstations', seats: 'lightfood_seats', display_frontage_m: 'retail_display_m', waiting_seats: 'welcome_seats' }
    for (const p of request.programs) if (p.capacityRequirement?.min != null) {
      const m = metricMap[p.capacityRequirement.metric]; const key = p.programKey
      const mapTo={experience:'experience_workstations',lightfood:'lightfood_seats',retail:'retail_display_m',welcome:'welcome_seats'}[key]
      if (mapTo && cap[mapTo] < p.capacityRequirement.min) { ok = false; reasons.push(`${key} capacity ${cap[mapTo]} < ${p.capacityRequirement.min}`) }
    }
    if (!ok) { rejected.push({ assignment: Object.fromEntries([...assign].map(([k, v]) => [k, v.map((p) => p.programKey)])), reason: reasons.join('; ') }); continue }
    feasible.push({ assignment: Object.fromEntries([...assign.entries()].map(([k, v]) => [k, v.map((p) => p.programKey)])), areas: { ...Object.fromEntries(Object.entries(areaByProgram).map(([k, v]) => [k, r3(v)])), circulation: r3(circArea) }, zones, props, capacity: cap, areaByProgram, totalArea: r3(sum(Object.values(areaByProgram)) + circArea) })
  }
  if (!feasible.length) return { ok: false, code: 'E_LAYOUT_UNSAT', message: 'no program→space assignment satisfies area bounds and entrance-welcome constraint', rejected }
  const profiles = request.solver?.profiles || []
  const selected=[]; const used=new Set()
  for (const prof of profiles) {
    const ranked = feasible.map((c, i) => ({ c, i, score: objectiveScore(c, prof.objective) })).sort((a,b)=>b.score-a.score||a.i-b.i)
    const pick=ranked.find((x)=>!used.has(x.i)) || ranked[0]; used.add(pick.i)
    selected.push({ ...pick.c, id: prof.id, name: prof.name, objective: prof.objective, objectiveScore: r3(pick.score), profileId: prof.id })
  }
  if (selected.length < 2 && feasible.length >= 2) { const idx = feasible.findIndex((_, i) => !used.has(i)); if (idx >= 0) selected.push({ ...feasible[idx], id: 'ALT', name: 'next feasible alternative', objective: null, objectiveScore: null, profileId: 'fallback' }) }
  return { ok: true, method: 'deterministic feasible-topology enumeration + min-slack uniform area allocation + catalog furniture kits; no external solver', candidateCount: feasible.length, feasible, rejected, selected, diagnostics: { assignmentCount: assignments.length, rejectedCount: rejected.length, circulationSpace: circSpace.id } }
}
export const solveLayoutFromFacts = (request, buildingFacts) => solveLayout(request, buildingFacts.spaces.map((s) => ({ id: s.id, name: s.name, x_m: s.geometry.x_m, y_m: s.geometry.y_m, width_m: s.geometry.width_m, depth_m: s.geometry.depth_m })))
