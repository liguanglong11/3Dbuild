// A3-2-T1 evaluation-only harness.
// This file is NOT part of the product improvement. It compiles the sanitized
// blind output into the existing current MBP design schema so we can evaluate it
// with the current deterministic checker. It does NOT read A3-1S plan layouts.
// The only scaffold reused is the existing program/constraint schema (the test
// brief numbers are supplied as explicit PROPOSED_TEST_ASSUMPTION).
import fs from 'node:fs'
import path from 'node:path'
import { venaBase } from '../../test/helpers.mjs'
import { loadState } from '../../src/store.mjs'
import { applyOps, candidateManifest } from '../../src/ops.mjs'
import { designPlan } from '../a3-1s/scenario.mjs'
import { metaCreateOps, programCreateOps, constraintCreateOps, zoneCreateOps, propCreateOps, propDeleteOps } from '../../src/design-ops.mjs'
import { validateDesignProject, evaluateDesign } from '../../src/design.mjs'

const STANDARD = ['experience', 'lightfood', 'retail', 'welcome', 'circulation']
const clone = (x) => structuredClone(x)

function optionalProgram(key, label, optionKey) {
  return {
    id: `a32t1.program.${key}.${optionKey}`, type: 'program_requirement', name: label,
    attrs: {
      programKey: key, label, category: 'optional_self_defined', requirementStatus: 'PROPOSED_TEST_ASSUMPTION',
      humanConfirmed: false, requirementAuthority: 'A3-2-T1 blind design option-defined optional program; not a test requirement',
      areaRequirement: { basis: 'ASSUMPTION_BASED', source: 'blind design option-defined optional program', confirmationRequired: true },
      capacityRequirement: { basis: 'ASSUMPTION_BASED', source: 'blind design option-defined optional program; no capacity target', confirmationRequired: true },
      must: [], mustNot: [], source: 'A3-2-T1 blind design option-defined optional program; NOT a test requirement', confidence: 'low',
      assumptionStatus: 'ASSUMPTION_BASED', mustIsProposed: true
    },
    provenance: [{ source: 'A3-2-T1 blind design; option-defined optional program', optionId: optionKey }]
  }
}

export function planFromBlind(base, blind, option) {
  const template = designPlan(base, 'A') // ONLY structure/program/constraint schema; old zones & props are ignored
  const key = option.key
  const standardZones = option.zones.filter((z) => STANDARD.includes(z.key))
  for (const k of STANDARD) {
    if (!standardZones.some((z) => z.key === k)) throw new Error(`${key}: missing required zone key ${k}`)
  }
  const meta = {
    id: `a32t1.meta.${key}`, type: 'design_meta', name: `A3-2-T1 blind design ${key}`,
    attrs: {
      schema: template.meta.attrs.schema, scenarioId: 'B1-1F-a3-2-t1-blind', optionId: key,
      title: option.title || key, floorId: template.meta.attrs.floorId,
      entranceOpeningId: template.meta.attrs.entranceOpeningId, sourceProjectId: template.meta.attrs.sourceProjectId,
      baseRevision: base.manifest.revision, author: 'agent:deepseek-harness-a3-2-t1-blind',
      status: 'concept-proposal', requirementStatus: 'PROPOSED_TEST_ASSUMPTION', humanConfirmed: false,
      requirementAuthority: 'A3-2-T1 blind test brief (test-only; not a real project decision)',
      requiredProgramKeys: STANDARD, accessProgramKeys: ['experience', 'lightfood', 'retail'],
      assumptions: [{ id: 'T1-A1', statement: 'A3-2-T1 blind test: all numeric/business values are PROPOSED_TEST_ASSUMPTION; no field measurement; budget B not supplied.' }]
    },
    provenance: [{ source: 'A3-2-T1 blind design output; current MBP design schema', optionId: key }]
  }
  const programs = template.programs.map((p, i) => {
    const q = clone(p); const pk = q.attrs.programKey
    q.id = `a32t1.program.${pk}.${key}`; q.name = q.attrs.label
    q.attrs.programKey = pk
    q.attrs.requirementStatus = 'PROPOSED_TEST_ASSUMPTION'
    q.attrs.requirementAuthority = 'A3-2-T1 blind test brief; PROPOSED_TEST_ASSUMPTION; not Human-confirmed'
    q.attrs.source = 'A3-2-T1 blind test brief; PROPOSED_TEST_ASSUMPTION; not Human-confirmed'
    q.attrs.assumptionStatus = 'ASSUMPTION_BASED'; q.attrs.humanConfirmed = false
    if (q.attrs.areaRequirement) q.attrs.areaRequirement.source = 'A3-2-T1 blind test brief test assumption; NOT Human-confirmed'
    if (q.attrs.capacityRequirement) q.attrs.capacityRequirement.source = 'A3-2-T1 blind test brief test assumption; NOT Human-confirmed'
    q.provenance = [{ source: 'A3-2-T1 blind test brief', optionId: key }]
    return q
  })
  for (const z of option.zones) if (!STANDARD.includes(z.key) && !programs.some((p) => p.attrs.programKey === z.key)) programs.push(optionalProgram(z.key, z.label || z.key, key))
  const constraints = template.constraints.map((c, i) => {
    const q = clone(c); q.id = `a32t1.constraint.${c.kind}.${key}`
    q.attrs.source = 'A3-2-T1 blind test brief (PROPOSED_TEST_ASSUMPTION); current MBP domain constraint';
    q.attrs.note = 'A3-2-T1 test gate; not building-code compliance'; q.attrs.description = q.attrs.note
    return q
  })
  const zEntities = option.zones.map((z) => ({
    id: `a32t1.zone.${key}.${z.key}`, type: 'zone', name: z.label || z.key,
    geometry: { kind: 'rect', x_m: z.x_m, y_m: z.y_m, width_m: z.width_m, depth_m: z.depth_m },
    attrs: { zoneKey: z.key, label: z.label || z.key, note: 'A3-2-T1 blind design zone; concept boundary, not a wall' },
    provenance: [{ source: 'A3-2-T1 blind design', optionId: key }]
  }))
  const zoneByKey = new Map(option.zones.map((z) => [z.key, z]))
  const props = option.props.map((p, i) => {
    const z = zoneByKey.get(p.zoneKey); if (!z) throw new Error(`${key}: prop references unknown zone ${p.zoneKey}`)
    return {
      id: `a32t1.prop.${key}.${String(i + 1).padStart(3, '0')}`, type: 'prop', name: p.name,
      transform: { position: p.position, rotationDeg: p.rotationDeg },
      attrs: { '名称': p.name, '类型': p.type, '托管': '设计稿', '颜色': '#8AA37B', '数据来源': 'A3-2-T1 blind design; catalog type sizes' },
      spaceId: z.spaceId, zoneId: `a32t1.zone.${key}.${z.key}`
    }
  })
  return { schema: template.schema, optionId: key, title: option.title, meta, programs, constraints, zones: zEntities, props }
}

export function compileBlind(base, blind, option) {
  const plan = planFromBlind(base, blind, option)
  const ops = []
  // All 39 old engine props are placeholder baseline records. Evaluation normalizes
  // them away for both baseline and retest; this is not a design-quality score.
  for (const e of base.entities.filter((e) => e.type === 'prop' && e.id.startsWith('vena.prop.B1.0.'))) ops.push(...propDeleteOps(e.id))
  ops.push(...metaCreateOps(plan.meta))
  for (const p of plan.programs) ops.push(...programCreateOps(p))
  for (const c of plan.constraints) ops.push(...constraintCreateOps(c))
  for (const z of plan.zones) ops.push(...zoneCreateOps(z, { spaceId: option.zones.find((b) => b.key === z.attrs.zoneKey).spaceId, programId: plan.programs.find((p) => p.attrs.programKey === z.attrs.zoneKey).id }))
  for (const p of plan.props) {
    const entity = { id: p.id, type: p.type, name: p.name, transform: p.transform, attrs: p.attrs }
    ops.push(...propCreateOps(entity, { spaceId: p.spaceId, zoneId: p.zoneId }))
  }
  const r = applyOps(base, ops)
  const state = r.state
  const vp = validateDesignProject(state)
  const ev = vp.evaluation || (vp.applicable ? evaluateDesign(state) : null)
  const cm = candidateManifest(base.manifest, state, { storage: base.manifest.storage })
  return { plan, ops, state, revision: cm.revision, validation: vp, evaluation: ev, opCount: ops.length }
}

export function summarize(result) {
  const e = result.evaluation || {}
  const checks = e.checks || []
  const byStatus = {}; for (const c of checks) byStatus[c.status] = (byStatus[c.status] || 0) + 1
  const allMetrics = Object.fromEntries((e.metrics || []).map((m) => [m.id, m]))
  const metrics = Object.fromEntries(Object.entries(allMetrics).filter(([k]) => k.startsWith('program_area.') || k.startsWith('capacity_indicator') || k === 'prop_count' || k === 'zone_area_total' || k === 'space_utilization_pct').map(([k, m]) => [k, m.value]))
  return {
    optionId: result.plan.optionId, revision: result.revision, opCount: result.opCount,
    structureErrors: result.validation.errors || [], checkCount: checks.length, byStatus,
    summary: e.summary || null, metrics, capacity: allMetrics.capacity_indicators_provisional?.value || null,
    routes: e.metrics?.find((m) => m.id === 'circulation_route_passage_width_m')?.value || null,
    checks: checks.map((c) => ({ id: c.id, status: c.status, severity: c.severity, message: c.message }))
  }
}

if (process.argv[1] && process.argv[1].endsWith('harness.mjs')) {
  const blindPath = process.argv[2]
  const outDir = process.argv[3]
  if (!blindPath || !outDir) { console.error('usage: node harness.mjs <blind_design.json> <outDir>'); process.exit(2) }
  const base = loadState(venaBase()); const blind = JSON.parse(fs.readFileSync(blindPath, 'utf8'))
  const opts = [...blind.options, ...(blind.iteration?.options || [])]
  fs.mkdirSync(outDir, { recursive: true })
  for (const o of opts) {
    const r = compileBlind(base, blind, o)
    fs.writeFileSync(path.join(outDir, `state-${o.key}.json`), JSON.stringify(r.state))
    fs.writeFileSync(path.join(outDir, `ops-${o.key}.json`), JSON.stringify(r.ops, null, 2) + '\n')
    fs.writeFileSync(path.join(outDir, `evaluation-${o.key}.json`), JSON.stringify({ ...summarize(r), validation: r.validation, fullEvaluation: r.evaluation }, null, 2) + '\n')
    console.log(o.key, r.revision, 'ops', r.opCount, 'errors', (r.validation.errors || []).length, 'checks', r.evaluation?.checks?.length)
  }
}
