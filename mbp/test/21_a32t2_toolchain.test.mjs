import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyBase, venaBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { solveLayoutFromFacts } from '../examples/a3-2-t2/layout-solver.mjs'
import { compileIntent, intentFromCandidate } from '../examples/a3-2-t2/compiler.mjs'
import { validateIntegrated } from '../examples/a3-2-t2/validator.mjs'
import { quantityCostV2 } from '../examples/a3-2-t2/costing.mjs'
import { parseChangeRequest, applySeatRequest } from '../examples/a3-2-t2/change-request.mjs'
import { openAgentToolchain } from '../examples/a3-2-t2/agent-api.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DOC = path.join(ROOT, '交接包/docs/A3-2-T2_2026-12-21')
const request = JSON.parse(fs.readFileSync(path.join(DOC, 'inputs/design-request.json'), 'utf8'))
const facts = JSON.parse(fs.readFileSync(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/building-facts.json'), 'utf8'))
const priceDoc = JSON.parse(fs.readFileSync(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/unit-prices.json'), 'utf8'))
const fixed = solveLayoutFromFacts(request, facts)

test('T2 solver: deterministic search yields two different feasible candidates with stated areas/capacities', () => {
  assert.equal(fixed.ok, true)
  assert.equal(fixed.candidateCount, 3)
  assert.deepEqual(fixed.selected.map((c) => c.id), ['A', 'B'])
  const a = fixed.selected[0], b = fixed.selected[1]
  assert.deepEqual(a.assignment['vena.space.B1.0.0'], ['lightfood', 'retail', 'welcome'])
  assert.deepEqual(a.assignment['vena.space.B1.0.2'], ['experience'])
  assert.deepEqual(b.assignment['vena.space.B1.0.0'], ['lightfood', 'welcome'])
  assert.deepEqual(b.assignment['vena.space.B1.0.2'], ['experience', 'retail'])
  assert.ok(a.areas.experience > b.areas.experience)
  assert.ok(b.areas.lightfood > a.areas.lightfood)
  for (const c of fixed.selected) {
    assert.ok(Math.abs(Object.values(c.areas).reduce((x, y) => x + y, 0) - 146.004) < 0.006)
    assert.deepEqual(c.capacity, { experience_workstations: 8, lightfood_seats: 12, retail_display_m: 8.2, welcome_seats: 4 })
    for (const p of request.programs) {
      if (p.areaRequirement?.min_m2 == null) continue
      assert.ok(c.areas[p.programKey] >= p.areaRequirement.min_m2 - 1e-6)
      assert.ok(c.areas[p.programKey] <= p.areaRequirement.max_m2 + 1e-6)
    }
  }
})

test('T2 solver: impossible request returns explicit unsat reason, not a fabricated candidate', () => {
  const bad = structuredClone(request); bad.programs.find((p) => p.programKey === 'experience').areaRequirement.min_m2 = 100
  const r = solveLayoutFromFacts(bad, facts)
  assert.equal(r.ok, false); assert.equal(r.code, 'E_LAYOUT_UNSAT'); assert.match(r.message, /no program/)
  assert.ok(Array.isArray(r.rejected) && r.rejected.length > 0)
})

test('T2 compiler: intent→ops is generic, yields 0 structure errors and semantic diff equality', () => {
  const base = loadState(venaBase()); const intent = intentFromCandidate(request, fixed.selected[0])
  const r = compileIntent(base, intent)
  assert.equal(r.validation.errors.length, 0); assert.equal(r.evaluation?.checks?.length || 0, 0) // evaluation is on validation.evaluation below
  assert.equal(r.validation.evaluation.summary.PASS, 11)
  assert.equal(r.validation.evaluation.summary.FAIL, 0)
  assert.equal(r.ops.length, 169)
  assert.equal(r.intent.zones.length, 5); assert.equal(r.intent.props.length, 34)

  const v2 = structuredClone(fixed.selected[0]); const before = v2.props.length
  v2.props[0].position = [v2.props[0].position[0] + 0.01, v2.props[0].position[1], v2.props[0].position[2]]
  v2.props.splice(before - 1, 1) // delete the last generated prop
  v2.props[0].zoneKey = 'experience' // relation change (may affect validity; the diff operation builder is what is tested)
  const r2 = compileIntent(base, intentFromCandidate(request, v2), { fromState: r.state })
  const kinds = new Set(r2.ops.map((o) => o.op))
  assert.equal(r2.semanticEqual, true)
  assert.ok(kinds.has('entity.update')); assert.ok(kinds.has('entity.delete')); assert.ok(kinds.has('relation.remove')); assert.ok(kinds.has('relation.add'))
  // Attribute/parameter change (program area requirement) is an entity update, not a rebuild.
  const v3 = structuredClone(fixed.selected[0]); const req3 = structuredClone(request); req3.programs.find((p) => p.programKey === 'lightfood').areaRequirement.target_m2 = 32
  const r3 = compileIntent(base, intentFromCandidate(req3, v3), { fromState: r.state })
  assert.ok(r3.ops.some((o) => o.op === 'entity.update')); assert.equal(r3.semanticEqual, true)
})

test('T2 validator: 25 checks with five statuses and explicit capacity checks; provisional out-of-range is not hidden', () => {
  const base = loadState(venaBase()); const r = compileIntent(base, intentFromCandidate(request, fixed.selected[0])); const state = r.state
  const v = validateIntegrated(state, request)
  assert.equal(v.checks.length, 25)
  assert.deepEqual(v.summary.byStatus, { PASS: 11, FAIL: 0, NOT_VERIFIED: 2, ASSUMPTION_BASED: 11, NOT_APPLICABLE: 1 })
  assert.equal(v.capacityChecks.length, 5)
  assert.equal(v.capacityChecks.find((c) => c.programKey === 'experience').status, 'ASSUMPTION_BASED')
  assert.equal(v.capacityChecks.find((c) => c.programKey === 'experience').meetsThreshold, true)
  assert.equal(v.capacityChecks.find((c) => c.programKey === 'circulation').status, 'NOT_APPLICABLE')
  assert.equal(v.summary.provisionalTargetsOutOfRange, 0)
  const badReq = structuredClone(request); badReq.programs.find((p) => p.programKey === 'welcome').areaRequirement.max_m2 = 12
  const vb = validateIntegrated(state, badReq)
  assert.equal(vb.summary.provisionalTargetsOutOfRange, 1); assert.equal(vb.hasProvisionalOutOfRange, true)
  assert.equal(vb.checks.find((c) => c.id === 'program_area_target.welcome').status, 'ASSUMPTION_BASED')
  assert.equal(vb.summary.formalFailures, 0)
})

test('T2 API: real propose→approve→commit gives design revision, history, validation and cost; stale/commit concurrency rejected', () => {
  const dir = copyBase('a32t2-api-test'); const api = openAgentToolchain({ dir, request, buildingFacts: facts, actor: 'agent:test', approver: 'experiment:evaluator' })
  const baseRev = api.getProject().revision
  const intent = api.intentFromCandidate(fixed.selected[0])
  const p = api.proposeIntent(intent, { intentText: 'test A' })
  assert.equal(p.ok, true); assert.equal(p.requiresApproval, true); assert.equal(p.opCount, 169)
  const vr = api.validatePreview(p.previewId); assert.equal(vr.summary.byStatus.PASS, 11)
  const a = api.approvePreview(p.previewId); const c = api.commitPreview(p.previewId, { approvalId: a.approvalId })
  assert.equal(c.ok, true); assert.match(c.revision, /^rev_/); assert.equal(api.getProject().revision, c.revision)
  assert.equal(api.getHistory().changesets.length, 1); assert.equal(api.getHistory().events.length, 2)
  assert.equal(api.getDesignState().capacity.experience_workstations, 8)
  const q = api.getCostReport(priceDoc, { priceDate: null }); assert.equal(q.total.low, 23000); assert.equal(q.total.high, 58000); assert.equal(q.unpriced.length, 0); assert.equal(q.budget.status, 'UNKNOWN')
  assert.match(api.getValidationReport().summary.byStatus ? 'ok' : '', /ok/)
  // stale proposal: different design intent against the old revision
  const other = structuredClone(intent); other.title += ' (stale)'
  let err; try { api.proposeIntent(other, { baseRevision: baseRev }) } catch (e) { err = e }
  assert.equal(err?.code, 'E_STALE'); assert.match(err.hint, /Reload/)
})

test('T2 NL change: applies via 7-op delta, increments only requested capacity, and rollback returns exact prior revision', () => {
  const dir = copyBase('a32t2-nl-test'); const api = openAgentToolchain({ dir, request, buildingFacts: facts, actor: 'agent:test', approver: 'experiment:evaluator' })
  const p1 = api.proposeIntent(api.intentFromCandidate(fixed.selected[0]), { intentText: 'initial' }); const a1 = api.approvePreview(p1.previewId); const c1 = api.commitPreview(p1.previewId, { approvalId: a1.approvalId }); const rev1 = c1.revision
  const cr = parseChangeRequest('把 experience 的工位增加 2 个（至 10 个），其他指标尽量不降低'); assert.equal(cr.ok, true); assert.equal(cr.delta, 2)
  const ch = applySeatRequest(fixed.selected[0], cr); assert.equal(ch.ok, true); assert.equal(ch.afterCapacity.experience_workstations, 10); assert.equal(ch.otherMetricsNonDecrease, true)
  const p2 = api.proposeIntent(api.intentFromCandidate(ch.candidate, { baseRevision: rev1, revisionNote: 'v2: text' }), { intentText: cr.text })
  assert.equal(p2.opCount, 7); assert.equal(p2.requiresApproval, false)
  const c2 = api.commitPreview(p2.previewId); assert.equal(c2.revision !== rev1, true); assert.equal(api.getValidationReport().capacityChecks.find((x) => x.programKey === 'experience').observed, 10)
  const cs = api.getChangeset(c2.changeSetId); assert.equal(cs.ops.length, 7)
  const r = api.rollback(c2.changeSetId); assert.equal(r.revision, rev1); assert.equal(api.getProject().revision, rev1); assert.equal(api.getDesignState().capacity.experience_workstations, 8)
})

test('T2 visualization/cost evidence: real 3D and 2D files are present, linked to revision, and cost is state-derived', () => {
  const d = path.join(DOC, 'evidence/preview'); const html3 = fs.readFileSync(path.join(d, 'plan3d-A.html'), 'utf8'), html2 = fs.readFileSync(path.join(d, 'plan2d-A.html'), 'utf8')
  assert.ok(html3.length > 1_000_000); assert.match(html3, /t2-hud/); assert.match(html3, /t2-preview-data/); assert.match(html3, /THREE|three/); assert.match(html2, /A3-2-T2/); assert.ok(fs.existsSync(path.join(d, 'plan3d-A-v2.html')))
  const a = JSON.parse(fs.readFileSync(path.join(DOC, 'evidence/validation-A-initial.json'), 'utf8')); const st = JSON.parse(fs.readFileSync(path.join(DOC, 'evidence/state-A-initial.json'), 'utf8'))
  assert.equal(a.checks.length, 25); const q = quantityCostV2(st, priceDoc, { priceDate: null }); assert.equal(q.total.low, 23000); assert.equal(q.total.high, 58000); assert.equal(q.scope.includes('not a construction budget'), true); assert.equal(q.budget.status, 'UNKNOWN')
})

test('T2 concurrency/CAS: two proposals from same revision → only first commits; second is E_STALE and state is not corrupted', () => {
  const dir = copyBase('a32t2-cas-test'); const api = openAgentToolchain({ dir, request, buildingFacts: facts, actor: 'agent:test', approver: 'experiment:evaluator' })
  const p0 = api.proposeIntent(api.intentFromCandidate(fixed.selected[0]), { intentText: 'CAS initial' }); const a0 = api.approvePreview(p0.previewId); const c0 = api.commitPreview(p0.previewId, { approvalId: a0.approvalId })
  const rev0 = c0.revision; const ch = applySeatRequest(fixed.selected[0], parseChangeRequest('把 experience 的工位增加 2 个（至 10 个）')); const i2 = api.intentFromCandidate(ch.candidate, { baseRevision: rev0, revisionNote: 'CAS v2' })
  const pA = api.proposeIntent(i2, { intentText: 'CAS proposal A' }); const pB = api.proposeIntent(i2, { intentText: 'CAS proposal B' })
  assert.equal(pA.predictedRevision, pB.predictedRevision)
  const cA = api.commitPreview(pA.previewId); assert.equal(api.getHistory().events.at(-1).parentRevision, rev0)
  let err; try { api.commitPreview(pB.previewId) } catch (e) { err = e }
  assert.equal(err?.code, 'E_STALE'); assert.match(err.hint, /Reload|re-propose/i)
  assert.equal(api.getProject().revision, cA.revision); assert.equal(api.getDesignState().capacity.experience_workstations, 10)
  // report the losing preview still exists; the global state stayed at the winning revision
  assert.equal(api.getPreview(pB.previewId).predictedRevision, cA.revision)
})

test('T2 failed validation: invalid intent does not alter HEAD; error exposes E_VALIDATION and hint', () => {
  const dir = copyBase('a32t2-validation-fail'); const api = openAgentToolchain({ dir, request, buildingFacts: facts, actor: 'agent:test', approver: 'experiment:evaluator' })
  const before = api.getProject().revision
  const c = structuredClone(fixed.selected[0]); c.props[0].position = [c.props[0].position[0] - 10, c.props[0].position[1], c.props[0].position[2]]
  const intent = api.intentFromCandidate(c, { baseRevision: before, revisionNote: 'invalid overlap/out-of-space test' })
  let err; try { api.proposeIntent(intent, { intentText: 'invalid test' }) } catch (e) { err = e }
  assert.ok(err); assert.equal(err.code, 'E_VALIDATION'); assert.ok(err.hint && err.hint.length > 0)
  assert.equal(api.getProject().revision, before); assert.equal(api.getDesignState().applicable, false)
})
