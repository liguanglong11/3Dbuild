import test from 'node:test'
import assert from 'node:assert/strict'
import { venaBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { applyOps } from '../src/ops.mjs'
import { designPlan, compilePlan } from '../examples/a3-1s/scenario.mjs'
import {
  rectOfGeometry, overlapArea, rectContains, propFootprint, evaluateDesign, designView,
  assumedRoomDoors, circulationModel,
} from '../src/design.mjs'

const base = loadState(venaBase())
const stateA = applyOps(base, compilePlan(base, designPlan(base, 'A'))).state
const stateB = applyOps(base, compilePlan(base, designPlan(base, 'B'))).state
const check = (ev, id) => ev.checks.find((c) => c.id === id)

test('rect geometry / overlap helpers and footprint rotation are deterministic', () => {
  const r = rectOfGeometry({ kind: 'rect', x_m: 1, y_m: 2, width_m: 4, depth_m: 3 })
  assert.deepEqual({ area: r.area_m2, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }, { area: 12, x0: 1, y0: 2, x1: 5, y1: 5 })
  assert.equal(overlapArea(r, { x0: 4, y0: 4, x1: 8, y1: 8 }), 1)
  assert.equal(rectContains(r, { x0: 1, y0: 2, x1: 5, y1: 5 }), true)
  assert.equal(rectContains(r, { x0: 0.9, y0: 2, x1: 5, y1: 5 }), false)

  const sofa = base.entities.find((e) => e.id === 'vena.prop.B1.0.0.0')
  const f = propFootprint(sofa)
  assert.ok(f && Math.abs(f.width_m - 1.8) < 1e-9 && Math.abs(f.depth_m - 0.8) < 1e-9)
  const rotated = structuredClone(sofa); rotated.transform.rotationDeg = 90
  const fr = propFootprint(rotated)
  assert.ok(Math.abs(fr.width_m - 0.8) < 1e-9 && Math.abs(fr.depth_m - 1.8) < 1e-9)
})

test('A/B satisfy area, boundary, overlap, program coverage and entrance-region checks (hard FAIL = 0)', () => {
  for (const s of [stateA, stateB]) {
    const ev = evaluateDesign(s)
    assert.equal(ev.summary.FAIL, 0)
    assert.deepEqual(ev.blockingFailures, [])
    for (const id of ['area_space_basis', 'zone_within_space', 'zone_non_overlap', 'zone_area_balance', 'program_coverage', 'prop_within_space', 'prop_non_overlap', 'entrance_opening_geometry', 'entrance_zone_owner']) {
      assert.equal(check(ev, id)?.status, 'PASS', id)
    }
    assert.equal(check(ev, 'entrance_clearance_1m').status, 'ASSUMPTION_BASED')
    assert.equal(check(ev, 'circulation_min_width').status, 'NOT_VERIFIED')
    assert.ok(ev.summary.ASSUMPTION_BASED > 0 && ev.summary.NOT_VERIFIED > 0)
    assert.equal(ev.summary.verified_pass_rate, ev.summary.PASS / (ev.summary.PASS + ev.summary.FAIL))
  }
})

test('zone overlapping or crossing the space boundary is a hard FAIL', () => {
  const s1 = structuredClone(stateA)
  const z = s1.entities.find((e) => e.type === 'zone' && e.attrs.zoneKey === 'experience')
  z.geometry.x_m -= 1
  assert.equal(check(evaluateDesign(s1), 'zone_within_space').status, 'FAIL')

  const s2 = structuredClone(stateA)
  const w = s2.entities.find((e) => e.type === 'zone' && e.attrs.zoneKey === 'welcome')
  w.geometry = { kind: 'rect', x_m: -45, y_m: 56.72, width_m: 2, depth_m: 1 }
  assert.equal(check(evaluateDesign(s2), 'zone_non_overlap').status, 'FAIL')
})

test('unauthorized prop overlap and prop out-of-bound are hard FAIL', () => {
  const s = structuredClone(stateA)
  const a = s.entities.find((e) => e.id.endsWith('.exp.chair.01'))
  const b = s.entities.find((e) => e.id.endsWith('.exp.chair.02'))
  b.transform.position = [...a.transform.position]
  const ev = evaluateDesign(s)
  assert.equal(check(ev, 'prop_non_overlap').status, 'FAIL')
  assert.ok(check(ev, 'prop_non_overlap').details.unauthorized.length >= 1)

  const s2 = structuredClone(stateA)
  const chair = s2.entities.find((e) => e.id.endsWith('.exp.chair.01'))
  chair.transform.position = [-46.19, 57.0, 0.45]
  assert.equal(check(evaluateDesign(s2), 'prop_within_space').status, 'FAIL')
})

test('furniture inside the 1m entrance apron is a hard FAIL; missing entrance is NOT_VERIFIED', () => {
  const s = structuredClone(stateA)
  const chair = s.entities.find((e) => e.id.endsWith('.exp.chair.08'))
  chair.transform.position = [-31.8, 57.1, 0.45]
  const ev = evaluateDesign(s)
  assert.equal(check(ev, 'entrance_clearance_1m').status, 'FAIL')
  assert.ok(check(ev, 'entrance_clearance_1m').details.obstacles.includes(chair.id))

  const s2 = structuredClone(stateA)
  s2.entities.find((e) => e.type === 'design_meta').attrs.entranceOpeningId = 'nope'
  const ev2 = evaluateDesign(s2)
  assert.equal(check(ev2, 'entrance_opening_geometry').status, 'NOT_VERIFIED')
  assert.equal(check(ev2, 'circulation_min_width').status, 'NOT_VERIFIED')
})

test('interior doors are explicit assumptions: 0.9m doorway limits the conditional 1.2m route', () => {
  const v = designView(stateA)
  const doors = assumedRoomDoors(v)
  assert.equal(doors.length, 2)
  for (const d of doors) {
    assert.equal(d.width_m, 0.9)
    assert.equal(d.centerAlong_m, -38.265)
    assert.match(d.source, /NOT in room data/)
  }
  const evA = evaluateDesign(stateA)
  const cA = check(evA, 'circulation_min_width')
  assert.equal(cA.status, 'NOT_VERIFIED')
  assert.equal(cA.details.programs.experience.reachable_at_1_2, true)
  assert.equal(cA.details.programs.lightfood.reachable_at_1_2, false)
  assert.ok(Math.abs(cA.details.programs.lightfood.bottleneck_width_m - 0.9) < 0.1)

  const evB = evaluateDesign(stateB)
  const cB = check(evB, 'circulation_min_width')
  assert.equal(cB.status, 'NOT_VERIFIED')
  assert.equal(cB.details.programs.experience.reachable_at_1_2, false) // must pass the corridor door
  assert.equal(cB.details.programs.lightfood.reachable_at_1_2, true)
  assert.equal(cB.details.programs.retail.reachable_at_1_2, true)
})

test('circulationModel alone returns the assumed-door raster model and conditional results', () => {
  const v = designView(stateA)
  // Use the preflight entrance projection indirectly through evaluation's details.
  const ev = evaluateDesign(stateA)
  const entrance = check(ev, 'entrance_opening_geometry').details
  const m = circulationModel(stateA, v, entrance)
  assert.equal(m.grid.step, 0.05)
  assert.equal(m.assumedDoors.length, 2)
  assert.ok(m.programs.experience && m.programs.lightfood && m.programs.retail)
  assert.ok(m.programs.experience.reachable_by_any_free_route)
})
