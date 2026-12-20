import test from 'node:test'
import assert from 'node:assert/strict'
import { venaBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { applyOps } from '../src/ops.mjs'
import { designPlan, compilePlan } from '../examples/a3-1s/scenario.mjs'
import { designView, evaluateDesign } from '../src/design.mjs'
import { buildOperationLedger, summarizeChangedEffects } from '../src/op-ledger.mjs'
import { buildAssetReuseReview } from '../examples/a3-1s/reuse-review.mjs'

const base = loadState(venaBase())
const states = { A: applyOps(base, compilePlan(base, designPlan(base, 'A'))).state, B: applyOps(base, compilePlan(base, designPlan(base, 'B'))).state }
const check = (ev, id) => ev.checks.find((c) => c.id === id)

test('F-01: 172 actual ops = mutually exclusive op types; 39 relation removals are cascade effects, not ops', () => {
  for (const o of ['A', 'B']) {
    const ops = compilePlan(base, designPlan(base, o))
    const ledger = buildOperationLedger(ops)
    assert.equal(ledger.total, 172)
    assert.deepEqual(ledger.byOp, { 'entity.delete': 39, 'entity.create': 46, 'constraint.add': 7, 'relation.add': 80 })
    assert.equal(ledger.byOp['relation.remove'] || 0, 0)
    assert.equal(ledger.byOpSum, 172)
    assert.equal(ledger.byOp['entity.create'] + ledger.byOp['entity.delete'] + ledger.byOp['constraint.add'] + ledger.byOp['relation.add'], 172)
    assert.equal(ledger.ledgerIdsUnique, true)
    assert.equal(new Set(ledger.entries.map((e) => e.ledgerId)).size, 172)
    assert.equal(ledger.entries[0].ledgerId, 'MOP-0001')
    assert.equal(ledger.entries[0].op, 'entity.delete')
    assert.deepEqual(ledger.createByType, { design_meta: 1, program_requirement: 5, zone: 5, prop: 35 })
    assert.deepEqual(ledger.relationAddByKind, { located_in: 5, implements: 5, contains: 35, zone_contains_prop: 35 })

    const applied = applyOps(base, ops)
    const eff = summarizeChangedEffects(applied.diff)
    assert.equal(eff.created, 46); assert.equal(eff.deleted, 39); assert.equal(eff.relationsAdded, 80); assert.equal(eff.relationsRemoved, 39); assert.equal(eff.constraintAdds, 7)
    // 46 + 39 + 7 + 80 = 172. Adding cascade-only removals gives 211, which is NOT an op count.
    assert.equal(eff.created + eff.deleted + eff.relationsAdded + eff.constraintAdds, 172)
    assert.equal(eff.created + eff.deleted + eff.relationsAdded + eff.constraintAdds + eff.relationsRemoved, 211)
    // The 39 cascade removals are exactly the old prop containment relations.
    const oldIds = new Set(ops.filter((x) => x.op === 'entity.delete').map((x) => x.id))
    assert.equal(base.relations.filter((r) => r.kind === 'contains' && oldIds.has(r.to)).length, 39)
    assert.equal(eff.relationsRemoved, 39)
    assert.equal(ledger.contentHashesUnique, 172)
  }
})

test('F-02: 1.2m is checked per primary route and per interior door; passage and door width are separate', () => {
  const evA = evaluateDesign(states.A)
  const a = check(evA, 'circulation_min_width').details.routes
  assert.equal(a.experience.status, 'PASS')
  assert.deepEqual(a.experience.spacePath, ['vena.space.B1.0.0'])
  assert.equal(a.experience.doors.length, 0)
  assert.equal(a.experience.door_requirement_applies_here, false)
  assert.ok(a.experience.passage_clear_width_m >= 1.2)
  for (const k of ['lightfood', 'retail']) {
    assert.equal(a[k].status, 'NOT_VERIFIED')
    assert.deepEqual(a[k].spacePath, ['vena.space.B1.0.0', 'vena.space.B1.0.1', 'vena.space.B1.0.2'])
    assert.equal(a[k].doors.length, 2)
    assert.equal(a[k].door_clear_width_m, 0.9)
    assert.equal(a[k].door_width_meets_1_2_if_position_assumed, false)
    assert.equal(a[k].combined_width_under_assumed_door_geometry_m, 0.9)
    assert.ok(a[k].passage_clear_width_m >= 1.2) // diagnostic passage does NOT rescue the 0.9 door
    assert.notEqual(a[k].status, 'PASS')
  }
  const evB = evaluateDesign(states.B)
  const b = check(evB, 'circulation_min_width').details.routes
  assert.equal(b.experience.status, 'NOT_VERIFIED')
  assert.equal(b.experience.doors.length, 2); assert.equal(b.experience.door_clear_width_m, 0.9)
  for (const k of ['lightfood', 'retail']) { assert.equal(b[k].status, 'PASS'); assert.equal(b[k].doors.length, 0); assert.ok(b[k].passage_clear_width_m >= 1.2) }
  for (const ev of [evA, evB]) {
    assert.equal(check(ev, 'circulation_min_width').status, 'NOT_VERIFIED') // not all primary routes verified
    assert.equal(ev.summary.PASS + ev.summary.FAIL + ev.summary.NOT_VERIFIED + ev.summary.ASSUMPTION_BASED, ev.summary.total)
  }
  // Only primary-route doors are checked; there are 2 assumed room doors in the floor.
  assert.equal(check(evA, 'circulation_min_width').details.assumedInteriorDoors.length, 2)
  assert.equal(a.experience.doors.length, 0)
})

test('F-02: unknown door position stays NOT_VERIFIED even if door width is made 1.2m+; a blocked no-door route can FAIL', () => {
  const s = structuredClone(states.A)
  for (const e of s.entities) if (e.attrs?.门洞) e.attrs.门洞.宽_m = 1.5
  const r = check(evaluateDesign(s), 'circulation_min_width').details.routes
  assert.equal(r.lightfood.door_clear_width_m, 1.5)
  assert.equal(r.lightfood.door_width_meets_1_2_if_position_assumed, true)
  assert.equal(r.lightfood.status, 'NOT_VERIFIED') // location is still viewer-derived assumption
  assert.ok(r.lightfood.door_position_basis.includes('ASSUMPTION_BASED'))

  // Remove door metadata entirely: fallback is still only an assumption; no PASS.
  const s2 = structuredClone(states.A)
  for (const e of s2.entities) if (e.attrs?.门洞) delete e.attrs.门洞
  const r2 = check(evaluateDesign(s2), 'circulation_min_width').details.routes
  assert.equal(r2.lightfood.status, 'NOT_VERIFIED')
  assert.equal(r2.lightfood.door_clear_width_m, 0.9) // fallback in heuristic, still not measured

  // A same-room (no-interior-door) route CAN fail when an actual obstacle blocks it.
  const s3 = structuredClone(states.A)
  const t = s3.entities.find((e) => e.id.endsWith('.exp.table.01'))
  t.transform.position = [-38.265, 58.57, 0.45]
  t.attrs.参数 = { 长_m: 15.87, 宽_m: 3.7 }
  const e3 = evaluateDesign(s3)
  assert.equal(check(e3, 'circulation_route.experience').status, 'FAIL')
  assert.equal(check(e3, 'circulation_min_width').status, 'FAIL')
  assert.equal(check(e3, 'circulation_route.experience').details.passage_clear_width_m, 0)
})

test('F-03: PROPOSED program targets are unconfirmed assumptions; out-of-range is not a formal PASS/FAIL', () => {
  for (const o of ['A', 'B']) {
    const ev = evaluateDesign(states[o])
    assert.equal(ev.requirementConfirmation.humanConfirmed, false)
    assert.equal(ev.requirementConfirmation.allProgramsHumanConfirmed, false)
    assert.match(ev.requirementConfirmation.source, /area targets authored in A3-1S/)
    for (const p of designView(states[o]).programs) {
      assert.equal(p.attrs.humanConfirmed, false)
      assert.equal(p.attrs.requirementStatus, 'PROPOSED_ASSUMPTION')
      assert.equal(p.attrs.areaRequirement.basis, 'ASSUMPTION_BASED')
      assert.equal(p.attrs.capacityRequirement.basis, 'ASSUMPTION_BASED')
      assert.match(p.attrs.areaRequirement.source, /NOT in A3 Assessment AC-07/)
      if (p.attrs.programKey === 'circulation') assert.match(p.attrs.capacityRequirement.source, /no capacity threshold/)
      else assert.match(p.attrs.capacityRequirement.source, /A3 Assessment AC-07 PROPOSED/)
    }
    for (const c of ev.checks.filter((x) => x.id.startsWith('program_area_target'))) assert.equal(c.status, 'ASSUMPTION_BASED', c.id)
    for (const c of ev.checks.filter((x) => x.id.startsWith('program_area_target.'))) assert.equal(c.details.requirementConfirmed, false)
    assert.equal(check(ev, 'capacity_indicators_provisional') || true, true)
    assert.equal(ev.metrics.find((m) => m.id === 'capacity_indicators_provisional').status, 'ASSUMPTION_BASED')
  }
  // Make the proposed range miss current area. It must stay ASSUMPTION_BASED, not become a formal FAIL/PASS.
  const s = structuredClone(states.A)
  const p = s.entities.find((e) => e.type === 'program_requirement' && e.attrs.programKey === 'experience')
  p.attrs.areaRequirement = { ...p.attrs.areaRequirement, min_m2: 60, target_m2: 65, max_m2: 70 }
  const ev = evaluateDesign(s)
  const c = check(ev, 'program_area_target.experience')
  assert.equal(c.status, 'ASSUMPTION_BASED')
  assert.equal(c.details.comparison, 'outside_proposed_range')
  assert.equal(c.details.requirementConfirmed, false)
  assert.equal(ev.summary.FAIL, 0)
})

test('F-04: all 39 old props have a per-item reuse classification with evidence, gaps and dispositions', () => {
  const review = buildAssetReuseReview({ baseState: base, states })
  assert.equal(review.total, 39)
  assert.equal(review.items.length, 39)
  assert.deepEqual(review.counts, { REUSABLE: 23, NOT_REUSABLE: 0, INSUFFICIENT_DATA: 16 })
  assert.equal(review.counts.REUSABLE + review.counts.NOT_REUSABLE + review.counts.INSUFFICIENT_DATA, 39)
  const oldIds = base.entities.filter((e) => e.type === 'prop' && e.id.startsWith('vena.prop.B1.0.')).map((e) => e.id).sort()
  assert.deepEqual(review.items.map((x) => x.id).sort(), oldIds)
  const byId = new Map(review.items.map((x) => [x.id, x]))
  for (const x of review.items) {
    assert.ok(x.oldSpaceId && x.oldPosition && x.footprintByRule_m)
    assert.ok(x.basis && x.basis.length > 0 && x.dataGaps.length > 0)
    assert.equal(x.aDisposition, 'not_participating'); assert.equal(x.bDisposition, 'not_participating')
    assert.match(x.dispositionNote, /不等于 NOT_REUSABLE/)
    assert.equal(x.classification, x.classification.toUpperCase())
  }
  for (const t of ['书架', '接待台', '壁灯', '挂画', '青瓷赏碗', '仙鹤铜塑', '陶制茶罐·中式']) {
    for (const x of review.items.filter((y) => y.type === t)) assert.equal(x.classification, 'INSUFFICIENT_DATA', t)
  }
  for (const x of review.items.filter((y) => y.type === '长椅')) {
    assert.equal(x.classification, 'REUSABLE'); assert.equal(x.sameTypeNewCountByOption.A, 2); assert.equal(x.sameTypeNewCountByOption.B, 2); assert.equal(x.directTypeMatchCandidate, true)
  }
  // Design not using an item is never the classification reason.
  assert.equal(review.categories.notReusableCount, 0)
  assert.equal(review.items.some((x) => x.classification === 'NOT_REUSABLE'), false)
})
