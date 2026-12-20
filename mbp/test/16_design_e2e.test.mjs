import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, copyFileSync, existsSync, readdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { venaBase, copyBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { applyOps, propose, approve, commit, revert } from '../src/ops.mjs'
import { designPlan, compilePlan } from '../examples/a3-1s/scenario.mjs'
import { designView, evaluateDesign } from '../src/design.mjs'
import { zoneSetGeometryOps, propMoveOps, propRotateOps, propDeleteOps, propRestoreOps } from '../src/design-ops.mjs'
import { buildA31s } from '../examples/a3-1s/build-a3-1s.mjs'

// one shared build for transaction/evidence assertions (about 3 s)
const build = buildA31s({ quiet: true })
const base = loadState(venaBase())
const stateA = loadState(join(build.files.workDir, 'option-A.mbp'))
const stateB = loadState(join(build.files.workDir, 'option-B.mbp'))

test('E2E: same base produces two different, independently committed designs with 39 explicit dispositions each', () => {
  assert.equal(build.baseRevision, 'rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2')
  assert.equal(build.options.A.baseRevision, build.baseRevision)
  assert.equal(build.options.B.baseRevision, build.baseRevision)
  assert.notEqual(build.options.A.revision, build.options.B.revision)
  assert.notEqual(build.options.A.revision, build.baseRevision)
  assert.notEqual(build.options.A.changesetId, build.options.B.changesetId)
  for (const o of ['A', 'B']) {
    const x = build.options[o]
    assert.equal(x.oldDispositions.dispositions.length, 39)
    assert.equal(new Set(x.oldDispositions.dispositions.map((d) => d.propId)).size, 39)
    assert.ok(x.oldDispositions.dispositions.every((d) => d.action === 'not_participating' && d.reason))
    assert.equal(x.oldIdsAbsentAfter, true)
    assert.equal(x.eval.summary.FAIL, 0)
    assert.deepEqual(x.eval.blockingFailures, [])
    assert.equal(x.changeCounts.deleted, 39)
    assert.equal(x.changeCounts.created, 46)
    assert.equal(x.changeCounts.constraintsAdded, 7)
    assert.equal(x.eval.metrics.find((m) => m.id === 'prop_count').value, 35)
  }
})

test('E2E: design states carry ProgramRequirement/Zone/Constraint semantics and derived metrics', () => {
  for (const s of [stateA, stateB]) {
    const v = designView(s)
    assert.equal(v.programs.length, 5); assert.equal(v.zones.length, 5); assert.equal(v.constraints.length, 7)
    assert.equal(v.meta.attrs.scenarioId, 'B1-1F-rainforest')
    assert.equal(v.meta.attrs.floorId, 'vena.level.B1.0')
    assert.equal(v.meta.attrs.entranceOpeningId, 'vena.opening.0067')
    assert.equal(v.programs.every((p) => p.attrs.assumptionStatus === 'ASSUMPTION_BASED'), true)
    const ev = evaluateDesign(s)
    assert.equal(ev.summary.total, 20)
    assert.equal(ev.summary.FAIL, 0)
    assert.ok(ev.metrics.some((m) => m.id === 'capacity_indicators_provisional' && m.status === 'ASSUMPTION_BASED'))
    assert.ok(ev.checks.some((c) => c.status === 'NOT_VERIFIED' && c.id === 'circulation_min_width'))
  }
})

test('E2E: each option can be reverted to the exact base revision with an audited revert change set', () => {
  for (const o of ['A', 'B']) {
    const rb = build.options[o].rollback
    assert.equal(rb.equalsBaseRevision, true)
    assert.equal(rb.resultRevision, build.baseRevision)
    assert.equal(rb.entitiesRestored, true)
    assert.equal(rb.auditKind, 'revert')
    assert.equal(rb.reverts, build.options[o].changesetId)
  }
})

test('domain ops: zone geometry adjustment, move/rotate, delete and restore a new prop are structured and evaluation follows geometry', () => {
  let s = applyOps(base, compilePlan(base, designPlan(base, 'A'))).state
  const zone = s.entities.find((e) => e.type === 'zone' && e.attrs.zoneKey === 'experience')
  const oldArea = zone.geometry.width_m * zone.geometry.depth_m
  s = applyOps(s, zoneSetGeometryOps(zone.id, { ...zone.geometry, width_m: 10.2 })).state
  const z2 = s.entities.find((e) => e.id === zone.id)
  assert.equal(z2.geometry.width_m, 10.2)
  assert.ok(Math.abs(evaluateDesign(s).metrics.find((m) => m.id === 'program_area.experience').value - 10.2 * 3.7) < 1e-6)
  assert.ok(oldArea > 10.2 * 3.7)

  const chair = s.entities.find((e) => e.id.endsWith('.exp.chair.01'))
  const oldPos = [...chair.transform.position]
  s = applyOps(s, propMoveOps(chair.id, [-45.0, 57.8, 0.45], 0)).state
  assert.deepEqual(s.entities.find((e) => e.id === chair.id).transform.position, [-45.0, 57.8, 0.45])
  s = applyOps(s, propRotateOps(chair.id, 90)).state
  assert.equal(s.entities.find((e) => e.id === chair.id).transform.rotationDeg, 90)

  const record = structuredClone(s.entities.find((e) => e.id === chair.id))
  const zoneId = designView(s).zoneInfos.find((z) => z.programKey === 'experience').id
  s = applyOps(s, propDeleteOps(chair.id)).state
  assert.equal(s.entities.some((e) => e.id === chair.id), false)
  s = applyOps(s, propRestoreOps(record, { spaceId: 'vena.space.B1.0.0', zoneId })).state
  assert.ok(s.entities.some((e) => e.id === chair.id))
  assert.ok(s.relations.some((r) => r.from === 'vena.space.B1.0.0' && r.kind === 'contains' && r.to === chair.id))
  assert.ok(oldPos.length === 3)
})

test('invalid design is rejected by propose/validateProject and leaves the state and previews untouched', () => {
  const dir = copyBase('design-invalid')
  const before = loadState(dir).manifest.revision
  const ops = compilePlan(loadState(dir), designPlan(loadState(dir), 'A'))
  const zoneId = ops.find((o) => o.op === 'entity.create' && o.entity?.type === 'zone' && o.entity.attrs?.zoneKey === 'experience').entity.id
  ops.push({ op: 'entity.update', id: zoneId, set: { geometry: { kind: 'rect', x_m: -47.2, y_m: 56.72, width_m: 12.2, depth_m: 3.7 } } })
  assert.throws(() => propose(dir, { baseRevision: before, ops, actor: 'agent:test', intent: 'invalid-zone' }), (e) => e.code === 'E_VALIDATION')
  assert.equal(loadState(dir).manifest.revision, before)
  const pvDir = join(dir, 'runtime', 'previews')
  assert.equal(existsSync(pvDir) ? readdirSync(pvDir).length : 0, 0)
})

test('transaction gates: expired preview, stale base and failed preview do not change HEAD; failed commit leaves no new change set', () => {
  const dir = copyBase('design-txn')
  const st = loadState(dir); const rev = st.manifest.revision
  const ops = compilePlan(st, designPlan(st, 'A'))
  const old = new Date(Date.now() - 20 * 60 * 1000)
  const pe = propose(dir, { baseRevision: rev, ops, actor: 'agent:test', intent: 'expired', now: old })
  assert.equal(loadState(dir).manifest.revision, rev)
  assert.throws(() => commit(dir, { previewId: pe.id, baseRevision: rev, actor: 'agent:test' }), (e) => e.code === 'E_PREVIEW_EXPIRED')
  assert.equal(loadState(dir).manifest.revision, rev)

  const p = propose(dir, { baseRevision: rev, ops, actor: 'agent:test', intent: 'fresh' })
  assert.throws(() => commit(dir, { previewId: p.id, baseRevision: 'rev_wrong', actor: 'agent:test' }), (e) => e.code === 'E_STALE')
  assert.equal(loadState(dir).manifest.revision, rev)
  const a = approve(dir, { previewId: p.id, approver: 'agent:test' })
  const c = commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:test', approvalId: a.id })
  assert.equal(c.ok, true); assert.notEqual(c.revision, rev)
  const cs = JSON.parse(readFileSync(join(dir, 'history', 'changesets', c.changesetId + '.json'), 'utf8'))
  assert.equal(cs.kind, 'change'); assert.equal(cs.baseRevision, rev)
  const rv = revert(dir, { changeSetId: c.changesetId, actor: 'agent:test', intent: 'test-rollback' })
  assert.equal(rv.ok, true); assert.equal(rv.revision, rev)
  const revcs = JSON.parse(readFileSync(join(dir, 'history', 'changesets', rv.changesetId + '.json'), 'utf8'))
  assert.equal(revcs.kind, 'revert'); assert.equal(revcs.reverts, c.changesetId); assert.equal(revcs.baseRevision, c.revision)
})

test('cost/quantity reports separate new furniture, known baseline reference, unknown renovation and missing budget', () => {
  const c = build.options.A.cost
  assert.equal(c.newFurniture.low, 31400); assert.equal(c.newFurniture.high, 78000)
  assert.equal(c.baselineOldFurnitureReference.low, 19480); assert.equal(c.baselineOldFurnitureReference.high, 54900)
  assert.equal(c.budget.amount, null); assert.equal(c.budget.status, 'NOT_PROVIDED'); assert.equal(c.budget.canJudgeBudgetCompliance, false)
  assert.ok(c.excluded.includes('construction labour') && c.excluded.includes('MEP'))
  assert.equal(build.options.B.cost.newFurniture.low, 28000); assert.equal(build.options.B.cost.newFurniture.high, 70000)
  for (const o of ['A', 'B']) for (const l of build.options[o].cost.newFurniture.lines) { assert.ok(l.priced); assert.equal(l.low, l.unitLow * l.count) }
})

test('comparison is structural, same-base, same-rule and shows material allocation differences', () => {
  const c = build.comparison
  assert.equal(c.sameBase, true); assert.equal(c.sameAlgorithms, true)
  assert.equal(c.revisions.A, build.options.A.revision); assert.equal(c.revisions.B, build.options.B.revision)
  const diff = Object.fromEntries(c.differences.filter((x) => typeof x.delta_B_minus_A === 'number').map((x) => [x.metric, x]))
  assert.ok(diff.experience_area_m2 && Math.abs(diff.experience_area_m2.delta_B_minus_A - 13.579) < 1e-6)
  assert.ok(diff.retail_area_m2.delta_B_minus_A < 0)
  assert.ok(diff.welcome_area_m2.delta_B_minus_A < 0)
  assert.deepEqual(c.evalSummary.A, build.options.A.eval.summary)
  assert.deepEqual(c.evalSummary.B, build.options.B.eval.summary)
})

test('E2E determinism: a fresh rebuild from the same base yields the same design revisions and evaluation', () => {
  const again = buildA31s({ quiet: true })
  for (const o of ['A', 'B']) {
    assert.equal(again.options[o].revision, build.options[o].revision)
    assert.equal(again.options[o].changesetId === build.options[o].changesetId, false) // change ids are random/audit ids; revisions are content identity
    assert.deepEqual(again.options[o].eval, build.options[o].eval)
    assert.equal(again.options[o].rollback.equalsBaseRevision, true)
  }
  assert.deepEqual(again.comparison.differences, build.comparison.differences)
})
