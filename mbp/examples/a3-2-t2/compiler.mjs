// A3-2-T2 generic design compiler (isolated branch).
// Materialises a structured intent (programs/zones/props) against the current MBP
// schema; can diff a previous compiled design into the next intent. No scenario
// constants from A3-1S are imported. All ids are stable for a design lineage.
import { designView, validateDesignProject, evaluateDesign, getRules } from '../../src/design.mjs'
import { applyOps } from '../../src/ops.mjs'
import { metaCreateOps, programCreateOps, constraintCreateOps, zoneCreateOps, propCreateOps } from '../../src/design-ops.mjs'

const clone = (x) => structuredClone(x)
const REQUIRED_KINDS = ['program_coverage', 'zone_within_space', 'zone_non_overlap', 'prop_within_space', 'prop_non_overlap', 'entrance_clearance', 'circulation_min_width']
export const T2_NS = 'a32t2.'

export function baselineFloorProps(state, floorId) {
  const ids = new Set()
  const spaces = new Set(state.relations.filter((r) => r.from === floorId && r.kind === 'contains').map((r) => r.to))
  for (const r of state.relations) if (r.kind === 'contains' && spaces.has(r.from)) ids.add(r.to)
  return [...ids].filter((id) => state.entities.some((e) => e.id === id && e.type === 'prop'))
}

function programEntity(p, optionId, request) {
  const ar = { ...p.areaRequirement, basis: 'ASSUMPTION_BASED', source: p.areaRequirement?.source || 'A3-2-T1 frozen brief; PROPOSED_TEST_ASSUMPTION', confirmationRequired: true }
  const cr = { ...p.capacityRequirement, basis: 'ASSUMPTION_BASED', source: p.capacityRequirement?.source || 'A3-2-T1 frozen brief; PROPOSED_TEST_ASSUMPTION', confirmationRequired: true }
  return {
    id: `${T2_NS}program.${optionId}.${p.programKey}`, type: 'program_requirement', name: p.label,
    attrs: {
      programKey: p.programKey, label: p.label, category: p.category || p.programKey,
      requirementStatus: 'PROPOSED_TEST_ASSUMPTION', humanConfirmed: false,
      requirementAuthority: 'A3-2-T1 frozen test brief; test-only assumption; not Human-confirmed',
      areaRequirement: ar, capacityRequirement: cr, must: p.must || [], mustNot: p.mustNot || [],
      source: p.areaRequirement?.source || 'A3-2-T1 frozen test brief; PROPOSED_TEST_ASSUMPTION', confidence: 'low',
      assumptionStatus: 'ASSUMPTION_BASED', mustIsProposed: true
    },
    provenance: [{ source: 'A3-2-T2 solver request (derived from frozen A3-2-T1 brief)', optionId }]
  }
}

export function intentFromCandidate(request, candidate, { baseRevision = null, title = null, revisionNote = null } = {}) {
  const optionId = candidate.id
  return {
    schema: 'a3-2-t2-design-intent/1', optionId, title: title || candidate.name || `${request.requestId} ${optionId}`,
    revisionNote: revisionNote || null, requestId: request.requestId,
    floorId: request.floorId, entranceOpeningId: request.entranceOpeningId,
    baseRevision, requiredProgramKeys: [...request.requiredProgramKeys], accessProgramKeys: [...request.accessProgramKeys],
    programs: clone(request.programs), zones: clone(candidate.zones), props: clone(candidate.props),
    assumptions: [
      { id: 'T2-AS-01', statement: 'All numeric/business values are PROPOSED_TEST_ASSUMPTION from the frozen A3-2-T1 brief; not Human-confirmed.' },
      { id: 'T2-AS-02', statement: 'No field measurement; door swing, internal door positions, structural/MEP data are unknown.' },
      { id: 'T2-AS-03', statement: 'The 39 old engine props are placeholder baseline records; this concept design does not reuse or dispose of physical assets.' }
    ],
    dispositions: { policy: 'replace-baseline-engine-props', note: 'old 39 records not used in this concept design; not a physical disposition decision' }
  }
}

function makeConstraints(intent) {
  const c = intent.constraints || {}
  const maps = {
    program_coverage: { requiredProgramKeys: intent.requiredProgramKeys },
    zone_within_space: { tolerance_m: 0.001 },
    zone_non_overlap: { overlapMin_m2: 0.02 },
    prop_within_space: { tolerance_m: 0.001 },
    prop_non_overlap: { overlapMin_m2: 0.02 },
    entrance_clearance: { distance_m: 1.0, doorSwing: 'UNKNOWN' },
    circulation_min_width: { minWidth_m: 1.2 }
  }
  return REQUIRED_KINDS.map((kind) => ({ id: `${T2_NS}constraint.${intent.optionId}.${kind}`, kind, expr: maps[kind], attrs: { source: 'A3-2-T1 frozen test brief (PROPOSED_TEST_ASSUMPTION); current MBP design domain rules', severity: 'hard', description: 'A3-2-T2 test gate; not building-code compliance' }, hard: true }))
}

export function entitiesForIntent(intent) {
  const meta = {
    id: `${T2_NS}meta.${intent.optionId}`, type: 'design_meta', name: `T2 ${intent.optionId}: ${intent.title}`,
    attrs: {
      schema: 'a3-1s/1', scenarioId: 'A3-2-T2-B1-1F-rainforest', optionId: intent.optionId, title: intent.title,
      floorId: intent.floorId, entranceOpeningId: intent.entranceOpeningId, sourceProjectId: 'vena-a1',
      baseRevision: intent.baseRevision || null, author: 'agent:deepseek-harness-a3-2-t2', status: 'concept-proposal',
      requirementStatus: 'PROPOSED_TEST_ASSUMPTION', humanConfirmed: false,
      requiredProgramKeys: [...intent.requiredProgramKeys], accessProgramKeys: [...intent.accessProgramKeys],
      assumptions: clone(intent.assumptions || []),
      programSetBasis: 'A3-2-T1 frozen test brief; PROPOSED_TEST_ASSUMPTION; not Human-confirmed',
      ...(intent.revisionNote ? { revisionNote: intent.revisionNote } : {})
    },
    provenance: [{ source: 'A3-2-T2 compiler from structured intent; no A3-1S plan', optionId: intent.optionId }]
  }
  const programs = intent.programs.map((p) => programEntity(p, intent.optionId, intent))
  const constraints = makeConstraints(intent)
  const zoneByKey = new Map(intent.zones.map((z) => [z.key, z]))
  const zones = intent.zones.map((z) => ({ id: `${T2_NS}zone.${intent.optionId}.${z.key}`, type: 'zone', name: z.label || z.key, geometry: { kind: 'rect', x_m: z.x_m, y_m: z.y_m, width_m: z.width_m, depth_m: z.depth_m }, attrs: { zoneKey: z.key, label: z.label || z.key, note: 'A3-2-T2 auto-layout zone; concept boundary, not a wall' }, provenance: [{ source: 'A3-2-T2 layout solver', optionId: intent.optionId }] }))
  const props = intent.props.map((p, i) => { const z = zoneByKey.get(p.zoneKey); if (!z) throw new Error(`intent prop ${p.name} references unknown zone ${p.zoneKey}`); return { id: `${T2_NS}prop.${intent.optionId}.${String(i + 1).padStart(3, '0')}`, type: 'prop', name: p.name, transform: { position: [...p.position], rotationDeg: p.rotationDeg }, attrs: { '名称': p.name, '类型': p.type, '托管': '设计稿', '颜色': '#8AA37B', '数据来源': 'A3-2-T2 solver kit; catalog propSizes' }, spaceId: z.spaceId, zoneId: `${T2_NS}zone.${intent.optionId}.${z.key}` } })
  return { meta, programs, constraints, zones, props }
}

/** Full compile from the frozen raw base. Deletes baseline engine props as placeholders. */
export function fullOpsFromBase(baseState, intent) {
  const { meta, programs, constraints, zones, props } = entitiesForIntent(intent)
  const ops = []
  for (const id of baselineFloorProps(baseState, intent.floorId)) ops.push({ op: 'entity.delete', id, cascade: true })
  ops.push(...metaCreateOps(meta))
  for (const p of programs) ops.push(...programCreateOps(p))
  for (const c of constraints) ops.push(...constraintCreateOps(c))
  for (const z of zones) { const zz = intent.zones.find((x) => x.key === z.attrs.zoneKey); const pr = programs.find((p) => p.attrs.programKey === z.attrs.zoneKey); ops.push(...zoneCreateOps(z, { spaceId: zz.spaceId, programId: pr.id })) }
  for (const p of props) ops.push(...propCreateOps({ id: p.id, type: 'prop', name: p.name, transform: p.transform, attrs: p.attrs }, { spaceId: p.spaceId, zoneId: p.zoneId }))
  return ops
}

function entitySetFor(target, prev) {
  const set = {}
  for (const k of ['name', 'attrs', 'geometry', 'provenance', 'transform']) {
    if (JSON.stringify(target[k]) !== JSON.stringify(prev[k])) { if (target[k] !== undefined) set[k] = clone(target[k]) }
  }
  return set
}

/**
 * Diff all design-namespace entities/relations/constraints between previous and
 * target state. Supports entity add/delete/update, relations add/remove, and
 * constraint add/remove/update. Order is safe: relation removals first, then
 * deletes, creates, updates, relation adds, constraint changes.
 */
export function diffStateOps(prevState, targetState) {
  const isNs = (id) => typeof id === 'string' && id.startsWith(T2_NS)
  const prevEnt = new Map(prevState.entities.filter((e) => isNs(e.id)).map((e) => [e.id, e]))
  const tarEnt = new Map(targetState.entities.filter((e) => isNs(e.id)).map((e) => [e.id, e]))
  const relKey = (r) => `${r.from}|${r.kind}|${r.to}`
  const prevRel = new Map(prevState.relations.filter((r) => isNs(r.from) || isNs(r.to)).map((r) => [relKey(r), r]))
  const tarRel = new Map(targetState.relations.filter((r) => isNs(r.from) || isNs(r.to)).map((r) => [relKey(r), r]))
  const ops = []
  // relation removals before entity deletes (otherwise cascade confuses a relation)
  for (const [k, r] of prevRel) if (!tarRel.has(k)) ops.push({ op: 'relation.remove', from: r.from, kind: r.kind, to: r.to })
  for (const id of prevEnt.keys()) if (!tarEnt.has(id)) ops.push({ op: 'entity.delete', id, cascade: true })
  for (const [id, e] of tarEnt) if (!prevEnt.has(id)) ops.push({ op: 'entity.create', entity: clone(e) })
  for (const [id, e] of tarEnt) if (prevEnt.has(id)) { const set = entitySetFor(e, prevEnt.get(id)); if (Object.keys(set).length) ops.push({ op: 'entity.update', id, set }) }
  for (const [k, r] of tarRel) if (!prevRel.has(k)) ops.push({ op: 'relation.add', from: r.from, kind: r.kind, to: r.to })
  // constraints (array in state)
  const pc = new Map((prevState.constraints || []).filter((c) => isNs(c.id)).map((c) => [c.id, c]))
  const tc = new Map((targetState.constraints || []).filter((c) => isNs(c.id)).map((c) => [c.id, c]))
  for (const [id] of pc) if (!tc.has(id)) ops.push({ op: 'constraint.remove', id })
  for (const [id, c] of tc) if (!pc.has(id)) ops.push({ op: 'constraint.add', constraint: clone(c) })
  for (const [id, c] of tc) if (pc.has(id) && JSON.stringify(pc.get(id)) !== JSON.stringify(c)) { ops.push({ op: 'constraint.remove', id }); ops.push({ op: 'constraint.add', constraint: clone(c) }) }
  return ops
}

export function compileIntent(baseState, intent, { fromState = null } = {}) {
  const fullOps = fullOpsFromBase(baseState, intent)
  const targetResult = applyOps(baseState, fullOps)
  const targetState = targetResult.state
  const vp = validateDesignProject(targetState)
  const hasExistingDesign = !!(fromState && designView(fromState).applicable)
  const ops = fromState && hasExistingDesign ? diffStateOps(fromState, targetState) : fullOps
  const applied = fromState && hasExistingDesign ? applyOps(fromState, ops).state : (fromState ? applyOps(fromState, ops).state : targetState)
  const va = fromState ? validateDesignProject(applied) : vp
  const semanticEqual = JSON.stringify({ e: applied.entities, r: applied.relations, c: applied.constraints }) === JSON.stringify({ e: targetState.entities, r: targetState.relations, c: targetState.constraints })
  return { intent, fullOps, targetState, targetValidation: vp, ops, state: applied, validation: va, semanticEqual, opCount: ops.length, fullOpCount: fullOps.length }
}

export function designStateSummary(state) {
  const v = designView(state); if (!v.applicable) return { applicable: false }
  const e = evaluateDesign(state)
  const metric = Object.fromEntries((e.metrics || []).map((m) => [m.id, m.value]))
  return { applicable: true, optionId: v.meta.attrs.optionId, title: v.meta.attrs.title, revision: state.manifest.revision, zoneCount: v.zones.length, propCount: v.floorPropIds.length, capacity: metric.capacity_indicators_provisional, areas: Object.fromEntries(Object.entries(metric).filter(([k]) => k.startsWith('program_area.'))), summary: e.summary, checks: e.checks.map((c) => ({ id: c.id, status: c.status, severity: c.severity, message: c.message })) }
}

// Optional CLI for candidate materialization to a JSON snapshot (no store writes).
if (process.argv[1] && process.argv[1].endsWith('compiler.mjs')) {
  const fs = await import('node:fs')
  const [requestPath, factsPath, candidateId, outPath] = process.argv.slice(2)
  const request = JSON.parse(fs.readFileSync(requestPath, 'utf8')); const facts = JSON.parse(fs.readFileSync(factsPath, 'utf8'))
  const { solveLayoutFromFacts } = await import('./layout-solver.mjs'); const { venaBase } = await import('../../test/helpers.mjs'); const { loadState } = await import('../../src/store.mjs')
  const solved = solveLayoutFromFacts(request, facts); const cand = solved.selected.find((c) => c.id === candidateId)
  if (!cand) throw new Error('candidate not found: ' + candidateId)
  const intent = intentFromCandidate(request, cand); const base = loadState(venaBase()); const r = compileIntent(base, intent)
  fs.writeFileSync(outPath, JSON.stringify({ intent, ops: r.ops, opCount: r.opCount, revision: null, summary: designStateSummary(r.state), errors: r.validation.errors, validation: r.validation, intentState: r.state }, null, 2) + '\n')
  console.log(candidateId, 'ops', r.opCount, 'errors', r.validation.errors.length, 'summary', r.validation.evaluation?.summary)
}
