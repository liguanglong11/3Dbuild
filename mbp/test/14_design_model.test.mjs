import test from 'node:test'
import assert from 'node:assert/strict'
import { venaBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { applyOps } from '../src/ops.mjs'
import { designPlan, compilePlan } from '../examples/a3-1s/scenario.mjs'
import { designView, evaluateDesign, validateDesignProject, rectOfGeometry, REQUIRED_CONSTRAINT_KINDS } from '../src/design.mjs'

const base = loadState(venaBase())

function stateFor(option) {
  return applyOps(base, compilePlan(base, designPlan(base, option))).state
}

test('no design_meta: design validation is not applicable, old A1/A2 state is untouched', () => {
  assert.equal(designView(base).applicable, false)
  assert.equal(evaluateDesign(base).applicable, false)
  assert.equal(validateDesignProject(base).applicable, false)
  assert.equal(validateDesignProject(base).errors.length, 0)
})

test('A/B plans are structurally valid; required semantic objects, sources and assumptions are present', () => {
  for (const o of ['A', 'B']) {
    const s = stateFor(o)
    const v = designView(s)
    assert.equal(v.applicable, true)
    assert.equal(v.meta.attrs.optionId, o)
    assert.equal(v.programs.length, 5)
    assert.equal(v.zones.length, 5)
    assert.equal(v.constraints.length, 7)
    assert.deepEqual(new Set(v.constraints.map((c) => c.kind)), new Set(REQUIRED_CONSTRAINT_KINDS))
    for (const p of v.programs) {
      assert.equal(p.attrs.assumptionStatus, 'ASSUMPTION_BASED')
      assert.ok(p.attrs.source && p.attrs.confidence && p.attrs.areaRequirement && p.attrs.capacityRequirement)
      assert.ok(Array.isArray(p.attrs.must) && Array.isArray(p.attrs.mustNot))
    }
    for (const z of v.zoneInfos) {
      assert.ok(z.rect && z.rect.area_m2 > 0)
      assert.equal(z.spaceIds.length, 1)
      assert.equal(z.programIds.length, 1)
      assert.ok(v.floorSpaceIds.includes(z.spaceIds[0]))
    }
    const allAssumptions = v.meta.attrs.assumptions
    assert.ok(allAssumptions.some((a) => a.status === 'ASSUMPTION_BASED'))
    assert.ok(allAssumptions.some((a) => a.status === 'NOT_VERIFIED'))
    assert.equal(validateDesignProject(s).errors.length, 0)
  }
})

test('zone area is derived from rect geometry (146.004 m2 total), not copied from an attr or __corr', () => {
  for (const o of ['A', 'B']) {
    const s = stateFor(o); const v = designView(s)
    const total = v.floorSpaces.reduce((a, x) => a + rectOfGeometry(x.geometry).area_m2, 0)
    assert.ok(Math.abs(total - 146.004) < 1e-6)
    assert.ok(v.zoneInfos.every((z) => z.entity.attrs.area_m2 === undefined))
    const ev = evaluateDesign(s)
    assert.equal(ev.metrics.find((m) => m.id === 'space_area_total').value, 146.004)
    assert.equal(ev.metrics.find((m) => m.id === 'space_utilization_pct').value, 100)
  }
})

test('design metrics are derived (formula + inputs) and not LLM-provided numbers', () => {
  const s = stateFor('A'); const ev = evaluateDesign(s)
  for (const m of ev.metrics) {
    assert.ok(m.formula, 'missing formula: ' + m.id)
    assert.ok(Array.isArray(m.inputs), 'missing inputs: ' + m.id)
  }
  for (const key of ['space_area_total', 'zone_area_total', 'space_utilization_pct', 'prop_count', 'prop_overlap_count', 'entrance_clearance_status', 'capacity_indicators_provisional']) {
    const m = ev.metrics.find((x) => x.id === key)
    assert.ok(m, 'missing metric ' + key)
    assert.ok(m.formula)
  }
  assert.equal(ev.metrics.find((m) => m.id === 'capacity_indicators_provisional').status, 'ASSUMPTION_BASED')
})

test('evaluation is deterministic (same state -> same JSON) and does not mutate state', () => {
  const s = stateFor('A'); const before = JSON.stringify(s)
  const a = JSON.stringify(evaluateDesign(s))
  const b = JSON.stringify(evaluateDesign(s))
  assert.equal(a, b)
  assert.equal(JSON.stringify(s), before)
})

test('a zone outside its space fails the hard gate and validateDesignProject reports it', () => {
  const s = structuredClone(stateFor('A'))
  const zone = s.entities.find((e) => e.type === 'zone' && e.attrs?.zoneKey === 'experience')
  zone.geometry = { ...zone.geometry, x_m: zone.geometry.x_m - 1 }
  const ev = evaluateDesign(s)
  assert.equal(ev.checks.find((c) => c.id === 'zone_within_space').status, 'FAIL')
  assert.ok(ev.blockingFailures.includes('zone_within_space'))
  const v = validateDesignProject(s)
  assert.ok(v.errors.some((e) => e.path === 'design.zone_within_space'))
})

test('missing design_meta fields / wrong constraint kinds are rejected structurally', () => {
  const s = structuredClone(stateFor('A'))
  const meta = s.entities.find((e) => e.type === 'design_meta')
  delete meta.attrs.floorId
  s.constraints = s.constraints.filter((c) => c.kind !== 'zone_non_overlap')
  const errors = validateDesignProject(s).errors
  assert.ok(errors.some((e) => e.path.includes('floorId')))
  assert.ok(errors.some((e) => e.path === 'constraints' && /zone_non_overlap/.test(e.message)))
})
