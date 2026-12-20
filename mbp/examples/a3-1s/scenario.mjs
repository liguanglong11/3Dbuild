// A3-1S :: B1 floor 1 concept-design vertical slice.
//
// `designPlan(state, optionId)` is a structured intent authored for this task.
// It contains no natural-language-to-mutation shortcut: every action is data and
// is compiled into normal MOP operations by `compilePlan(state, plan)`.
//
// The PROVISIONAL_PLAN numbers are explicit assumptions carried over from A3
// SCENARIO AC-07. They are not site measurements and not Human-confirmed facts.
import {
  metaCreateOps, programCreateOps, constraintCreateOps, zoneCreateOps, propCreateOps, propDeleteOps,
  propMoveOps, relationAdd, relationRemove, entityUpdate, entityDelete,
} from '../../src/design-ops.mjs'

export const ACTOR = 'agent:deepseek-harness-a3-1s'
export const BASE_REVISION_FOR_TESTS = 'rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2'

const AREA_TARGETS = Object.freeze({
  experience: { min_m2: 34, target_m2: 45, max_m2: 60 },
  lightfood: { min_m2: 25, target_m2: 31, max_m2: 40 },
  retail: { min_m2: 12, target_m2: 20, max_m2: 30 },
  welcome: { min_m2: 10, target_m2: 15, max_m2: 25 },
  circulation: { min_m2: 28, target_m2: 28.57, max_m2: 29 },
})
const CAPACITY_TARGETS = Object.freeze({
  experience: { metric: 'workstations', min: 8, unit: 'seat', counting: 'each 椅子 in an experience zone = 1 workstation' },
  lightfood: { metric: 'seats', min: 12, unit: 'seat', counting: 'seat-equivalent: 椅子/吧椅/扶手椅/凳子=1; 长椅/沙发=2' },
  retail: { metric: 'display_frontage_m', min: 8, unit: 'm', counting: 'sum 宽 of 展示柜 and 书架 in retail zones' },
  welcome: { metric: 'waiting_seats', min: 4, unit: 'seat', counting: 'same seat weights, welcome zone only' },
  circulation: { metric: null, min: null, unit: null, counting: 'not applicable' },
})
const LABELS = { experience: '亲子自然体验', lightfood: '轻食', retail: '文创零售', welcome: '入口接待/导览/等候', circulation: '通行与集散' }

const zoneRects = {
  A: {
    experience: { spaceId: 'vena.space.B1.0.0', x_m: -46.2, y_m: 56.72, width_m: 12.2, depth_m: 3.7 },
    welcome: { spaceId: 'vena.space.B1.0.0', x_m: -34.0, y_m: 56.72, width_m: 3.67, depth_m: 3.7 },
    lightfood: { spaceId: 'vena.space.B1.0.2', x_m: -46.2, y_m: 62.22, width_m: 8.2, depth_m: 3.7 },
    retail: { spaceId: 'vena.space.B1.0.2', x_m: -38.0, y_m: 62.22, width_m: 7.67, depth_m: 3.7 },
    circulation: { spaceId: 'vena.space.B1.0.1', x_m: -46.2, y_m: 60.42, width_m: 15.87, depth_m: 1.8 },
  },
  B: {
    experience: { spaceId: 'vena.space.B1.0.2', x_m: -46.2, y_m: 62.22, width_m: 15.87, depth_m: 3.7 },
    lightfood: { spaceId: 'vena.space.B1.0.0', x_m: -46.2, y_m: 56.72, width_m: 8.2, depth_m: 3.7 },
    retail: { spaceId: 'vena.space.B1.0.0', x_m: -38.0, y_m: 56.72, width_m: 4.8, depth_m: 3.7 },
    welcome: { spaceId: 'vena.space.B1.0.0', x_m: -33.2, y_m: 56.72, width_m: 2.87, depth_m: 3.7 },
    circulation: { spaceId: 'vena.space.B1.0.1', x_m: -46.2, y_m: 60.42, width_m: 15.87, depth_m: 1.8 },
  },
}

const TITLES = { A: 'A · 亲子体验优先：前场体验与后场轻餐/文创', B: 'B · 复合经营：后场整层体验，前场轻餐+零售+入口' }

export const ZONE_RECTS = zoneRects

/** Return the declarative design plan for B1 floor 1, option A or B. */
export function designPlan(state, optionId, baseRevision = state.manifest.revision) {
  if (!['A', 'B'].includes(optionId)) throw new Error('optionId must be A or B')
  const prefix = (s) => `a3.1s.${s}.${optionId}`
  const meta = {
    id: `a3.1s.meta.${optionId}`, type: 'design_meta', name: `A3-1S B1 1F design ${optionId}`,
    attrs: {
      schema: 'a3-1s/1', scenarioId: 'B1-1F-rainforest', optionId, title: TITLES[optionId],
      floorId: 'vena.level.B1.0', entranceOpeningId: 'vena.opening.0067',
      sourceProjectId: state.manifest.projectId, baseRevision, author: ACTOR, status: 'concept-proposal',
      requirementStatus: 'PROPOSED_ASSUMPTION', humanConfirmed: false,
      programSetBasis: { experience: 'A3 brief / AC-07', lightfood: 'A3 brief / AC-07', retail: 'A3 brief / AC-07', welcome: 'A3-1S auxiliary planning assumption', circulation: 'A3-1S planning assumption' },
      requiredProgramKeys: ['experience', 'lightfood', 'retail', 'welcome', 'circulation'],
      accessProgramKeys: ['experience', 'lightfood', 'retail'],
      // These are assumptions, not facts about the real site/business.
      assumptions: [
        { id: 'AS-01', status: 'ASSUMPTION_BASED', text: 'Program targets are PROVISIONAL: capacity minima come from A3 Assessment AC-07; area ranges/targets were authored in A3-1S and are NOT in AC-07. None are confirmed by a business owner.' },
        { id: 'AS-02', status: 'ASSUMPTION_BASED', text: 'Interior room-door positions use the old viewer roomDoorSpec rule (0.9m doors, x=-38.265); the data has no door position.' },
        { id: 'AS-03', status: 'ASSUMPTION_BASED', text: 'Entrance swing direction is not in the data; the 1m clearance rectangle is taken inside the south facade.' },
        { id: 'AS-04', status: 'NOT_VERIFIED', text: 'No structural, MEP, fire/accessibility data; concept only, not for construction or compliance.' },
        { id: 'AS-05', status: 'ASSUMPTION_BASED', text: 'Cost uses asset_registry furniture prices only; no labor, finishes, MEP, demolition, tax or contingency; budget B was not supplied.' },
      ],
    },
    provenance: [{ source: 'A3-1S structured design plan', date: '2026-12-20', optionId }],
  }

  const programs = Object.keys(AREA_TARGETS).map((key) => ({
    id: prefix(`program.${key}`), type: 'program_requirement', name: LABELS[key],
    attrs: {
      programKey: key, label: LABELS[key], category: key === 'circulation' ? 'circulation' : (key === 'welcome' ? 'welcome' : key),
      requirementStatus: 'PROPOSED_ASSUMPTION', humanConfirmed: false, requirementAuthority: 'A3-1S provisional plan; capacity minima from A3 Assessment AC-07; not Human-confirmed',
      areaRequirement: { ...AREA_TARGETS[key], basis: 'ASSUMPTION_BASED', source: 'A3-1S-authored provisional plan assumption; NOT in A3 Assessment AC-07; not Human-confirmed', confirmationRequired: true },
      capacityRequirement: { ...CAPACITY_TARGETS[key], basis: 'ASSUMPTION_BASED', source: CAPACITY_TARGETS[key].min != null ? 'A3 Assessment AC-07 PROPOSED (capacity minimum only); not Human-confirmed' : 'A3-1S provisional plan (no capacity threshold); not Human-confirmed', confirmationRequired: true },
      must: key === 'experience' ? ['accessible from main entrance', '8 work stations'] : key === 'lightfood' ? ['accessible in the circulation design', '12 seats'] : key === 'retail' ? ['display frontage >= 8m'] : key === 'welcome' ? ['keep the 1m entrance apron clear', '4 waiting seats'] : ['keep a continuous clear route'],
      mustNot: ['change exterior envelope or structural walls', 'claim building-code compliance'],
      source: 'A3-1S provisional plan; capacity minima from A3 Assessment AC-07; all PROPOSED and not Human-confirmed', confidence: 'low', assumptionStatus: 'ASSUMPTION_BASED', mustIsProposed: true,
    },
    provenance: [{ source: 'A3-1S structured design plan', date: '2026-12-20', optionId }],
  }))

  const zones = Object.keys(zoneRects[optionId]).map((key) => {
    const r = zoneRects[optionId][key]
    return {
      id: prefix(`zone.${key}`), type: 'zone', name: `${LABELS[key]} · ${optionId}`,
      geometry: { kind: 'rect', x_m: r.x_m, y_m: r.y_m, width_m: r.width_m, depth_m: r.depth_m },
      attrs: { zoneKey: key, label: LABELS[key], note: 'Design zone geometry in the same site-local metres as its space; area is derived from geometry.' },
      provenance: [{ source: 'A3-1S structured design plan', date: '2026-12-20', optionId }],
    }
  })

  const programsByKey = Object.fromEntries(programs.map((p) => [p.attrs.programKey, p.id]))
  const zonesByKey = Object.fromEntries(zones.map((z) => [z.attrs.zoneKey, z.id]))
  const constraints = [
    ['program_coverage', { requiredProgramKeys: ['experience', 'lightfood', 'retail', 'welcome', 'circulation'] }],
    ['zone_within_space', { tolerance_m: 0.001 }],
    ['zone_non_overlap', { allowed_overlap_m2: 0 }],
    ['prop_within_space', { tolerance_m: 0 }],
    ['prop_non_overlap', { threshold_m2: 0.02, allowedAdjacentFrom: 'mbp/design/a3-1s-rules.json' }],
    ['entrance_clearance', { depth_m: 1.0, openingId: 'vena.opening.0067', swingAssumption: 'inside south facade' }],
    ['circulation_min_width', { min_m: 1.2, from: 'entrance', to: 'accessProgramKeys', interiorDoorAssumption: 'viewer.roomDoorSpec' }],
  ].map(([kind, expr]) => ({
    id: prefix(`constraint.${kind.replace(/_/g, '-')}`), kind, expr,
    attrs: { source: 'A3-1S instruction / accepted A3 Assessment', severity: 'hard', description: 'A3-1S product design gate (not building-code compliance)' },
    hard: true,
  }))

  const props = []
  const add = (kind, type, name, x, y, rot = 0, params = undefined, extra = {}) => {
    const id = `a3.1s.prop.${optionId}.${kind}`
    const attrs = { 名称: name, 类型: type, 托管: '设计稿', ...(params ? { 参数: params } : {}), 颜色: extra.color || '#8AA37B', 数据来源: 'A3-1S design plan; type/size conventions from legacy prop catalogue' }
    props.push({ id, type: 'prop', name, transform: { position: [x, y, 0.45], rotationDeg: rot }, attrs, spaceId: zoneRects[optionId][extra.zone].spaceId, zoneId: zonesByKey[extra.zone], planKey: extra.planKey })
  }
  const addTable = (kind, name, x, y, rot, params, zone) => add(kind, '桌子', name, x, y, rot, params, { zone })
  const addChair = (kind, name, x, y, rot, zone) => add(kind, '椅子', name, x, y, rot, undefined, { zone, color: '#A7B78F' })
  const addBench = (kind, name, x, y, rot, zone) => add(kind, '长椅', name, x, y, rot, undefined, { zone })
  const addDesk = (kind, name, x, y, rot, params, zone) => add(kind, '接待台', name, x, y, rot, params, { zone })
  const addShow = (kind, name, x, y, rot, zone) => add(kind, '展示柜', name, x, y, rot, undefined, { zone })
  const addShelf = (kind, name, x, y, rot, zone) => add(kind, '书架', name, x, y, rot, undefined, { zone })

  if (optionId === 'A') {
    // room1 west: experience (2 x 2.4m tables, 8 chairs)
    addTable('exp.table.01', '体验桌01', -45.0, 57.65, 0, undefined, 'experience')
    addTable('exp.table.02', '体验桌02', -42.0, 57.65, 0, undefined, 'experience')
    for (const [i, [x, y]] of [[-45.55, 58.65], [-44.45, 58.65], [-45.55, 57.0], [-44.45, 57.0], [-42.55, 58.65], [-41.45, 58.65], [-42.55, 57.0], [-41.45, 57.0]].entries()) addChair(`exp.chair.${String(i + 1).padStart(2, '0')}`, `体验椅${String(i + 1).padStart(2, '0')}`, x, y, 0, 'experience')
    // room1 east: welcome (desk + 2 benches)
    addDesk('welcome.desk.01', '入口接待台', -30.65, 59.0, 90, { 长_m: 1.8, 宽_m: 0.6 }, 'welcome')
    addBench('welcome.bench.01', '等候长椅01', -33.65, 59.3, 90, 'welcome')
    addBench('welcome.bench.02', '等候长椅02', -32.95, 59.3, 90, 'welcome')
    // room2 west: lightfood (4 x 1.2m tables, 12 chairs)
    const xs = [-45.2, -43.4, -41.6, -39.8]
    for (const [i, x] of xs.entries()) addTable(`lf.table.${String(i + 1).padStart(2, '0')}`, `轻食桌${i + 1}`, x, 64.45, 0, { 长_m: 1.2, 宽_m: 0.7 }, 'lightfood')
    let ci = 0
    for (const x of xs) for (const [dx, y] of [[-0.28, 63.75], [0.28, 63.75], [0, 65.2]]) { ci++; addChair(`lf.chair.${String(ci).padStart(2, '0')}`, `轻食椅${String(ci).padStart(2, '0')}`, x + dx, y, 0, 'lightfood') }
    // room2 east: retail (4 showcase on north wall + 2 on east wall = 8.4m display)
    for (const [i, x] of [-36.8, -35.1, -33.4, -31.7].entries()) addShow(`retail.show.${String(i + 1).padStart(2, '0')}`, `文创展柜${i + 1}`, x, 65.6, 0, 'retail')
    addShow('retail.show.05', '文创展柜05', -30.65, 63.2, 90, 'retail')
    addShow('retail.show.06', '文创展柜06', -30.65, 64.75, 90, 'retail')
  } else {
    // room2 whole: experience (2 x 2.4m tables, 8 chairs)
    addTable('exp.table.01', '体验桌01', -45.0, 64.0, 0, undefined, 'experience')
    addTable('exp.table.02', '体验桌02', -42.0, 64.0, 0, undefined, 'experience')
    for (const [i, [x, y]] of [[-45.55, 65.0], [-44.45, 65.0], [-45.55, 63.35], [-44.45, 63.35], [-42.55, 65.0], [-41.45, 65.0], [-42.55, 63.35], [-41.45, 63.35]].entries()) addChair(`exp.chair.${String(i + 1).padStart(2, '0')}`, `体验椅${String(i + 1).padStart(2, '0')}`, x, y, 0, 'experience')
    // room1 west: lightfood (4 x 1.2m tables, 12 chairs all on the south side → clear north passage)
    const xs = [-45.2, -43.4, -41.6, -39.8]
    for (const [i, x] of xs.entries()) addTable(`lf.table.${String(i + 1).padStart(2, '0')}`, `轻食桌${i + 1}`, x, 58.4, 0, { 长_m: 1.2, 宽_m: 0.7 }, 'lightfood')
    let ci = 0
    for (const x of xs) for (const dx of [-0.5, 0, 0.5]) { ci++; addChair(`lf.chair.${String(ci).padStart(2, '0')}`, `轻食椅${String(ci).padStart(2, '0')}`, x + dx, 57.6, 0, 'lightfood') }
    // room1 middle: retail (north+south rows: each shelf 1.8 + 2 showcases 2.8 = 4.6m → 9.2m total)
    addShelf('retail.shelf.01', '文创书架01', -37.1, 60.2, 0, 'retail')
    addShow('retail.show.01', '文创展柜01', -35.4, 60.2, 0, 'retail')
    addShow('retail.show.02', '文创展柜02', -33.9, 60.2, 0, 'retail')
    addShelf('retail.shelf.02', '文创书架02', -37.1, 56.9, 0, 'retail')
    addShow('retail.show.03', '文创展柜03', -35.4, 56.94, 0, 'retail')
    addShow('retail.show.04', '文创展柜04', -33.9, 56.94, 0, 'retail')
    // room1 east: welcome (2 benches + small desk)
    addBench('welcome.bench.01', '等候长椅01', -32.9, 59.3, 90, 'welcome')
    addBench('welcome.bench.02', '等候长椅02', -32.3, 59.3, 90, 'welcome')
    addDesk('welcome.desk.01', '入口接待台', -30.65, 59.0, 90, { 长_m: 1.4, 宽_m: 0.55 }, 'welcome')
  }

  return {
    schema: 'a3-1s-plan/1', optionId, title: TITLES[optionId], meta, programs, zones, constraints, props,
    accessProgramKeys: meta.attrs.accessProgramKeys,
    zoneKeys: Object.keys(zoneRects[optionId]),
  }
}

/** Enumerate the 39 base-state B1 1F props and a disposition for every one. */
export function dispositionsFor(state, optionId) {
  const old = state.entities.filter((e) => e.type === 'prop' && e.id.startsWith('vena.prop.B1.0.'))
  return old.map((p) => {
    const spaceId = state.relations.find((r) => r.from.startsWith('vena.space.B1.0.') && r.kind === 'contains' && r.to === p.id)?.from || null
    return {
      propId: p.id, name: p.name, type: p.attrs?.类型 || null, oldSpaceId: spaceId,
      oldPosition: p.transform?.position || null, oldRotationDeg: p.transform?.rotationDeg || 0,
      action: 'not_participating', dispositionKind: 'DESIGN_SELECTION_NOT_REUSE_DETERMINATION', newZoneId: null, newPosition: null,
      reason: 'DESIGN_CHOICE: not selected for this A/B concept because the original baseline was a generic engine lounge kit (same kit repeated in both rooms) and this concept uses a purpose-built programme. This is NOT a finding that the item is non-reusable; see the per-item asset-reuse review (A3-1S-FINDINGS-RESOLUTION) — not silently dropped. This record is for option ' + optionId + '.',
    }
  })
}

/** Compile a plan + the current base state into MOP operations. */
export function compilePlan(state, plan) {
  const ops = []
  // 1) remove all 39 baseline props; every one must have an explicit disposition.
  const ds = dispositionsFor(state, plan.optionId)
  for (const d of ds) ops.push(...propDeleteOps(d.propId))
  // 2) meta, programs, constraints, zones
  ops.push(...metaCreateOps(plan.meta))
  for (const p of plan.programs) ops.push(...programCreateOps(p))
  for (const c of plan.constraints) ops.push(...constraintCreateOps(c))
  for (const z of plan.zones) {
    const key = z.attrs.zoneKey
    ops.push(...zoneCreateOps(z, { spaceId: zoneRects[plan.optionId][key].spaceId, programId: plan.programs.find((p) => p.attrs.programKey === key).id }))
  }
  // 3) new props + containers + zone membership (relations only)
  for (const p of plan.props) {
    const entity = { id: p.id, type: p.type, name: p.name, transform: p.transform, attrs: p.attrs }
    ops.push(...propCreateOps(entity, { spaceId: p.spaceId, zoneId: p.zoneId }))
  }
  return ops
}

/** Plan with only JSON-serializable fields; also used as the persisted intent. */
export function serializablePlan(state, optionId) { return designPlan(state, optionId) }
