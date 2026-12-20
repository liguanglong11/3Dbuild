import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AREA_METHOD_CONTRACT } from '../design-core/index.mjs'
import {
  newCore, addEvidence, activateAreaMethod, areaPlan, areaIntent, prepareAreaCase,
  FEASIBLE_INPUT, INFEASIBLE_INPUT, INFEASIBLE_MAX_INPUT,
  ADMIN, DESIGNER, REVIEWER, APPROVER, VIEWER,
} from './design-core-helpers.mjs'

const hasCode = (code) => (e) => { assert.equal(e.code, code, e.message); return true }
const cloneWithId = (id) => ({ ...structuredClone(AREA_METHOD_CONTRACT), id })

function swapStepCapability(contract, newCapId, newVersion) {
  const c = structuredClone(contract)
  c.id = `${contract.id}.${newCapId.replaceAll('.', '_')}.probe.v1`
  c.steps = c.steps.map((s) => s.id === 'S2' ? { ...s, toolCapability: `${newCapId}@${newVersion}` } : s)
  c.toolCapabilities = c.toolCapabilities.filter((x) => x.capabilityId !== 'area.range_feasibility').concat([{ capabilityId: newCapId, version: newVersion, required: true }])
  return c
}

function withMissingCapability(contract) {
  const c = structuredClone(contract)
  c.id = `${contract.id}.missingcap.probe.v1`
  c.toolCapabilities = [...c.toolCapabilities, { capabilityId: 'test.unregistered', version: '1', required: true }]
  return c
}

async function runArea(core, { methodId = AREA_METHOD_CONTRACT.id, plan, intent, inputs, key, timeoutMs, signal, baseRevisionRef, actor = DESIGNER } = {}) {
  return core.runMethod({ intentId: intent.id, methodId, evaluationPlanId: plan.id, inputs: { ...inputs }, actor, idempotencyKey: key, timeoutMs, signal, baseRevisionRef })
}

test('Scenario A/B/H: normal evidence-gated run records all nine objects, four result records, and traceable decision', async () => {
  const { core, cleanup } = newCore()
  try {
    // DesignKnowledge is one of the nine core objects and is persisted before the run.
    const k = core.addKnowledge({ knowledgeClass: 'K4_HEURISTIC', statement: 'Interval feasibility is an arithmetic precheck, not a design compliance conclusion.', domain: 'generic', jurisdiction: 'TEST_ONLY', applicability: ['controlled A1 tests'], nonApplicability: ['real project/regulatory'], sourceRefs: ['A3-3 DM-01'], evidenceGrade: 'B', reviewStatus: 'REVIEWED' }, DESIGNER).knowledge
    assert.equal(k.id.startsWith('dk_'), true)
    const m = activateAreaMethod(core)
    const ev = addEvidence(core, { claim: 'normal scenario controlled input evidence' })
    const { plan, intent } = prepareAreaCase(core, { title: 'Scenario A controlled area feasibility', evidenceRefs: [ev.id] })
    const result = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'normal-a-1' })
    assert.equal(result.ok, true)
    assert.equal(result.execution.outcome.executionStatus, 'SUCCEEDED')
    assert.equal(result.execution.outcome.evaluationStatus, 'PASS')
    assert.equal(result.execution.outcome.resultStatus, 'FEASIBLE')
    assert.equal(result.execution.outcome.errorCode, null)
    assert.equal(result.execution.outcome.evidenceStatus, 'SUFFICIENT')
    assert.equal(result.execution.stepResults.length, 3)
    assert.deepEqual(result.execution.stepResults.map((s) => s.status), ['OK', 'OK', 'OK'])
    assert.equal(result.evaluationRecords.length, 1)
    const er = result.evaluationRecords[0]
    assert.equal(er.evaluationStatus, 'PASS')
    assert.equal(er.resultStatus, 'FEASIBLE')
    assert.equal(er.evidenceStatus, 'SUFFICIENT')
    assert.equal(er.evidenceRefs.includes(ev.id), true)
    assert.equal(er.evaluator.type, 'AUTO_DETERMINISTIC')
    assert.equal(er.evaluator.independent, false)
    assert.equal(er.executionRef, result.execution.id)
    assert.equal(result.execution.outcome.evaluationRecordRefs[0], er.id)

    const d = core.proposeDecision({ executionRef: result.execution.id, evaluationRefs: [er.id], chosenCandidateRef: result.execution.id, candidateRefs: [result.execution.id], rationale: 'only for controlled A1 normal-path test', criteriaRefs: [plan.id], rejectedReasons: [], residualRisks: ['not field evidence'], unknownRefs: [], owner: 'human:owner', conditions: [] }, DESIGNER).decision
    assert.equal(d.decisionType, 'PROVISIONAL')
    assert.deepEqual(d.approverRefs, [])
    assert.equal(d.resultRevisionRef, result.revision.id)
    assert.throws(() => core.approveDecision(d.id, { actor: DESIGNER, note: 'not allowed' }), hasCode('E_PERMISSION'))
    assert.throws(() => core.approveDecision(d.id, { actor: { id: DESIGNER.id, roles: ['APPROVER'] }, note: 'must be independent' }), hasCode('E_NOT_INDEPENDENT'))
    const approved = core.approveDecision(d.id, { actor: APPROVER, note: 'test approval' }).decision
    assert.equal(approved.decisionType, 'APPROVED')
    assert.equal(approved.supersedes, d.id)
    assert.equal(approved.approverRefs[0].id, APPROVER.id)
    assert.equal(core.getDecision(d.id).decisionType, 'PROVISIONAL')

    const trace = core.traceDecision(approved.id)
    assert.equal(trace.decision.id, approved.id)
    assert.equal(trace.evaluationRecords[0].id, er.id)
    assert.equal(trace.execution.id, result.execution.id)
    assert.equal(trace.method.id, m.id)
    assert.equal(trace.method.version, m.version)
    assert.equal(trace.intent.id, intent.id)
    assert.equal(trace.inputs.totalAreaM2, 100)
    assert.equal(trace.evidenceRecords.some((e) => e.id === ev.id), true)
    assert.equal(trace.evidenceRecords.some((e) => e.claim.includes('inputs and provenance')), true)
    assert.equal(trace.evidenceRecords.some((e) => e.claim.startsWith('blocked execution attempt')), false)

    const snap = core.getSnapshot()
    for (const kind of ['knowledge', 'methods', 'intents', 'executions', 'evaluations', 'evaluationRecords', 'evidence', 'decisions']) assert.ok(Object.keys(snap[kind]).length > 0, `${kind} object not persisted`)
    assert.ok(core.getHistory().length > 0)
    const cur = core.getCurrentRevision()
    assert.equal(cur.status, 'COMMITTED')
    assert.ok(cur.stateHash && cur.changeSetRef && Array.isArray(cur.linkedRecords))
  } finally { cleanup() }
})

test('Scenario B: DRAFT and REVIEWED methods cannot execute; blocked attempt is recorded and returns explicit error', async () => {
  const { core, cleanup } = newCore()
  try {
    const m = core.registerMethod(structuredClone(AREA_METHOD_CONTRACT), ADMIN).method
    const plan = areaPlan(core)
    const intent = areaIntent(core, { evidenceRefs: [] })
    core.freezeIntent(intent.id, DESIGNER)
    const ev = addEvidence(core, { claim: 'B input evidence' })
    const r = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'blocked-draft' })
    assert.equal(r.ok, false)
    assert.equal(r.execution.outcome.executionStatus, 'BLOCKED')
    assert.equal(r.execution.outcome.errorCode, 'E_METHOD_NOT_ACTIVE')
    assert.equal(r.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(r.execution.outcome.resultStatus, 'UNDETERMINED')
    assert.equal(r.execution.outcome.evidenceStatus, 'INSUFFICIENT')
    assert.deepEqual(r.execution.stepResults, [])
    assert.deepEqual(r.evaluationRecords, [])
    assert.equal(core.getMethod(m.id).lifecycleState, 'DRAFT')
    assert.ok(core.listEvidence().some((e) => e.id === r.execution.outcome.evidenceRefs?.[0] || e.claim.includes('blocked execution attempt')))
    // REVIEWED also must be blocked (not executable)
    const contract2 = cloneWithId('dm.area_range_feasibility.reviewed-probe.v1')
    core.registerMethod(contract2, ADMIN)
    const revEv = addEvidence(core, { claim: 'review gate evidence' })
    core.transitionMethod(contract2.id, { to: 'REVIEWED', actor: REVIEWER, evidenceRefs: [revEv.id], reviewRef: 'review-probe' }, REVIEWER)
    const r2 = await runArea(core, { methodId: contract2.id, plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'blocked-reviewed' })
    assert.equal(r2.execution.outcome.executionStatus, 'BLOCKED')
    assert.equal(r2.execution.outcome.errorCode, 'E_METHOD_NOT_ACTIVE')
    assert.equal(core.getMethod(contract2.id).lifecycleState, 'REVIEWED')
  } finally { cleanup() }
})

test('Scenario C: normal solver proof of infeasibility is SUCCEEDED + FAIL + INFEASIBLE, never a runtime failure', async () => {
  const { core, cleanup } = newCore()
  try {
    activateAreaMethod(core)
    const ev = addEvidence(core, { claim: 'C controlled input evidence' })
    const { plan, intent } = prepareAreaCase(core, { title: 'Scenario C infeasible', evidenceRefs: [ev.id] })
    for (const [idx, input] of [INFEASIBLE_INPUT, INFEASIBLE_MAX_INPUT].entries()) {
      const r = await runArea(core, { plan, intent, inputs: { ...input, evidenceRefs: [ev.id] }, key: `infeasible-${idx}` })
      assert.equal(r.ok, true)
      const o = r.execution.outcome
      assert.equal(o.executionStatus, 'SUCCEEDED')
      assert.equal(o.evaluationStatus, 'FAIL')
      assert.equal(o.resultStatus, 'INFEASIBLE')
      assert.equal(o.errorCode, 'E_DESIGN_INFEASIBLE')
      assert.equal(o.evidenceStatus, 'SUFFICIENT')
      assert.equal(r.evaluationRecords.length, 1)
      assert.equal(r.evaluationRecords[0].evaluationStatus, 'FAIL')
      assert.equal(r.evaluationRecords[0].resultStatus, 'INFEASIBLE')
      assert.equal(r.evaluationRecords[0].evidenceStatus, 'SUFFICIENT')
    }
  } finally { cleanup() }
})

test('Scenario D: tool unavailable, crash, timeout, missing/invalid input and abort are distinct from design FAIL', async () => {
  const { core, cleanup } = newCore()
  try {
    // setup active normal method + plan/intent
    activateAreaMethod(core)
    const ev = addEvidence(core, { claim: 'D controlled input evidence' })
    let plan = areaPlan(core)
    let intent = areaIntent(core, { evidenceRefs: [ev.id] }); core.freezeIntent(intent.id, DESIGNER)
    const base = { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'd-normal' }
    const missing = await runArea(core, { ...base, inputs: { ranges: FEASIBLE_INPUT.ranges, evidenceRefs: [ev.id] }, key: 'd-missing' })
    assert.equal(missing.execution.outcome.executionStatus, 'WAITING_INPUT')
    assert.equal(missing.execution.outcome.errorCode, 'E_INPUT_INCOMPLETE')
    assert.equal(missing.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(missing.execution.outcome.resultStatus, 'UNDETERMINED')
    assert.equal(missing.execution.outcome.evidenceStatus, 'INSUFFICIENT')
    assert.deepEqual(missing.evaluationRecords, [])
    const invalid = await runArea(core, { ...base, inputs: { ...FEASIBLE_INPUT, ranges: [{ program: 'a', min: 50, max: 20 }], evidenceRefs: [ev.id] }, key: 'd-invalid' })
    assert.equal(invalid.execution.outcome.executionStatus, 'BLOCKED')
    assert.equal(invalid.execution.outcome.errorCode, 'E_INPUT_INVALID')
    assert.equal(invalid.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(invalid.execution.outcome.resultStatus, 'UNDETERMINED')
    assert.deepEqual(invalid.evaluationRecords, [])
    const ac = new AbortController(); ac.abort()
    const cancelled = await runArea(core, { ...base, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'd-cancelled', signal: ac.signal })
    assert.equal(cancelled.execution.outcome.executionStatus, 'CANCELLED')
    assert.equal(cancelled.execution.outcome.errorCode, 'E_CANCELLED')
    assert.equal(cancelled.execution.outcome.evaluationStatus, 'NOT_VERIFIED')

    // missing required capability makes ACTIVE method ineligible -> BLOCKED/E_TOOL_UNAVAILABLE
    const missingContract = withMissingCapability(AREA_METHOD_CONTRACT)
    activateAreaMethod(core, { contract: missingContract })
    const rUnavailable = await runArea(core, { methodId: missingContract.id, plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'd-unavailable' })
    assert.equal(rUnavailable.execution.outcome.executionStatus, 'BLOCKED')
    assert.equal(rUnavailable.execution.outcome.errorCode, 'E_TOOL_UNAVAILABLE')
    assert.equal(rUnavailable.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(rUnavailable.execution.outcome.resultStatus, 'UNDETERMINED')

    // runtime-injected test capabilities are explicitly test-only; not real external tools.
    core.registerCapability({ capabilityId: 'test.area_throw', version: '1', title: 'A1 test-only throwing capability', provider: 'test-only', deterministic: false, handler: () => { throw new Error('injected tool crash') } }, ADMIN)
    const crashContract = swapStepCapability(AREA_METHOD_CONTRACT, 'test.area_throw', '1')
    activateAreaMethod(core, { contract: crashContract })
    const rCrash = await runArea(core, { methodId: crashContract.id, plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'd-crash' })
    assert.equal(rCrash.execution.outcome.executionStatus, 'FAILED')
    assert.equal(rCrash.execution.outcome.errorCode, 'E_TOOL_ERROR')
    assert.equal(rCrash.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(rCrash.execution.outcome.resultStatus, 'UNDETERMINED')
    assert.equal(rCrash.execution.outcome.evidenceStatus, 'INSUFFICIENT')
    assert.deepEqual(rCrash.evaluationRecords, [])

    core.registerCapability({ capabilityId: 'test.area_hang', version: '1', title: 'A1 test-only hanging capability', provider: 'test-only', deterministic: false, handler: () => new Promise(() => {}) }, ADMIN)
    const hangContract = swapStepCapability(AREA_METHOD_CONTRACT, 'test.area_hang', '1')
    activateAreaMethod(core, { contract: hangContract })
    const rTimeout = await runArea(core, { methodId: hangContract.id, plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'd-timeout', timeoutMs: 15 })
    assert.equal(rTimeout.execution.outcome.executionStatus, 'INCOMPLETE')
    assert.equal(rTimeout.execution.outcome.errorCode, 'E_TIMEOUT')
    assert.equal(rTimeout.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(rTimeout.execution.outcome.resultStatus, 'UNDETERMINED')
    assert.equal(rTimeout.execution.outcome.evidenceStatus, 'INSUFFICIENT')
    assert.deepEqual(rTimeout.evaluationRecords, [])
    assert.equal(core.getMethod(missingContract.id).lifecycleState, 'ACTIVE')
  } finally { cleanup() }
})

test('Scenario E: missing evidence never becomes PASS; ASSUMPTION_BASED and NOT_APPLICABLE paths are explicit', async () => {
  const { core, cleanup } = newCore()
  try {
    activateAreaMethod(core)
    const { plan, intent } = prepareAreaCase(core, { title: 'Scenario E evidence gate' })
    const noEv = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [] }, key: 'e-none' })
    assert.equal(noEv.execution.outcome.executionStatus, 'SUCCEEDED')
    assert.equal(noEv.execution.outcome.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(noEv.execution.outcome.resultStatus, 'UNDETERMINED')
    assert.equal(noEv.execution.outcome.errorCode, 'E_EVIDENCE_REQUIRED')
    assert.equal(noEv.execution.outcome.evidenceStatus, 'INSUFFICIENT')
    assert.equal(noEv.evaluationRecords.length, 1)
    assert.equal(noEv.evaluationRecords[0].evaluationStatus, 'NOT_VERIFIED')
    assert.notEqual(noEv.evaluationRecords[0].evaluationStatus, 'PASS')

    const assumptionEv = addEvidence(core, { claim: 'assumption-grade input', evidenceGrade: 'D', reviewStatus: 'ACTIVE' })
    const assumed = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [assumptionEv.id] }, key: 'e-assumption' })
    assert.equal(assumed.execution.outcome.executionStatus, 'SUCCEEDED')
    assert.equal(assumed.execution.outcome.evaluationStatus, 'ASSUMPTION_BASED')
    assert.equal(assumed.execution.outcome.resultStatus, 'FEASIBLE_CONDITIONAL')
    assert.equal(assumed.execution.outcome.evidenceStatus, 'PROVISIONAL')
    assert.equal(assumed.evaluationRecords[0].evaluationStatus, 'ASSUMPTION_BASED')

    const goodEv = addEvidence(core, { claim: 'not applicable branch evidence' })
    const na = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [goodEv.id], applicability: 'not_applicable' }, key: 'e-na' })
    assert.equal(na.execution.outcome.executionStatus, 'SUCCEEDED')
    assert.equal(na.execution.outcome.evaluationStatus, 'NOT_APPLICABLE')
    assert.equal(na.execution.outcome.resultStatus, 'NOT_APPLICABLE')
    assert.equal(na.execution.outcome.evidenceStatus, 'NOT_APPLICABLE')
  } finally { cleanup() }
})

test('Scenario F: revised design creates version; rollback restores exact snapshot and traceable decision without stale records', async () => {
  const { core, cleanup } = newCore()
  try {
    const method = activateAreaMethod(core)
    const ev = addEvidence(core, { claim: 'F input evidence' })
    const { plan, intent } = prepareAreaCase(core, { title: 'F original version', evidenceRefs: [ev.id] })
    const r1 = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'f-run-1' })
    const d1 = core.proposeDecision({ executionRef: r1.execution.id, evaluationRefs: [r1.evaluationRecords[0].id], chosenCandidateRef: r1.execution.id, candidateRefs: [r1.execution.id], rationale: 'v1 is suitable for controlled feasibility', criteriaRefs: [plan.id], owner: 'human:f', residualRisks: [] }, DESIGNER).decision
    const targetRev = core.currentRevisionId
    const targetSnapshot = core.getSnapshot(targetRev)

    core.reviseIntent(intent.id, { title: 'F revised version', inputs: { note: 'changed in scenario F' }, evidenceRefs: [ev.id] }, DESIGNER)
    assert.equal(core.getIntent(intent.id).version, 2)
    assert.equal(core.getIntent(intent.id).status, 'DRAFT')
    core.freezeIntent(intent.id, DESIGNER)
    const plan2 = areaPlan(core)
    const r2 = await runArea(core, { plan: plan2, intent, inputs: { ...INFEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'f-run-2' })
    assert.equal(r2.execution.outcome.resultStatus, 'INFEASIBLE')
    assert.equal(core.getIntent(intent.id).version, 2)
    const revBefore = core.currentRevisionId
    const rb = core.rollback(targetRev, { actor: DESIGNER, reason: 'F scenario rollback' })
    assert.equal(rb.currentRevisionId, core.currentRevisionId)
    assert.notEqual(rb.revision.id, targetRev)
    assert.equal(rb.revision.revertOf, targetRev)
    assert.deepEqual(core.getSnapshot(), targetSnapshot)
    assert.equal(core.getRevision(rb.revision.id).stateHash, core.getRevision(targetRev).stateHash)
    assert.equal(core.getIntent(intent.id).version, 1)
    assert.equal(core.getIntent(intent.id).status, 'FROZEN_FOR_RUN')
    assert.equal(core.getIntent(intent.id).title, 'F original version')
    assert.equal(core.getExecution(r2.execution.id), null)
    assert.equal(core.getExecution(r1.execution.id).id, r1.execution.id)
    assert.equal(core.getEvaluationRecord(r1.evaluationRecords[0].id).evaluationStatus, 'PASS')
    assert.equal(core.getDecision(d1.id).decisionType, 'PROVISIONAL')
    const tr = core.traceDecision(d1.id)
    assert.equal(tr.execution.id, r1.execution.id)
    assert.equal(tr.evaluationRecords[0].id, r1.evaluationRecords[0].id)
    assert.ok(tr.evidenceRecords.length > 0)
    assert.equal(core.getHistory().some((r) => r.id === revBefore), true)
    assert.equal(core.getHistory().some((r) => r.id === rb.revision.id && r.revertOf === targetRev), true)
    assert.equal(core.getMethod(method.id).lifecycleState, 'ACTIVE')
  } finally { cleanup() }
})

test('Scenario G: permissions, duplicate execution, stale base revision and conflicting legacy state are blocked', async () => {
  const { core, cleanup } = newCore()
  try {
    activateAreaMethod(core)
    const ev = addEvidence(core, { claim: 'G evidence' })
    const { plan, intent } = prepareAreaCase(core, { title: 'G permission/stale', evidenceRefs: [ev.id] })
    const before = core.currentRevisionId
    const beforeCount = core.getHistory().length
    await assert.rejects(runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'g-viewer', actor: VIEWER }), hasCode('E_PERMISSION'))
    assert.equal(core.currentRevisionId, before)
    assert.equal(core.getHistory().length, beforeCount)

    const r = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'g-duplicate' })
    const afterFirst = core.currentRevisionId, afterCount = core.getHistory().length
    const replay = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'g-duplicate' })
    assert.equal(replay.idempotentReplay, true)
    assert.equal(replay.execution.id, r.execution.id)
    assert.equal(core.currentRevisionId, afterFirst)
    assert.equal(core.getHistory().length, afterCount)
    await assert.rejects(runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id], totalAreaM2: 999 }, key: 'g-duplicate' }), hasCode('E_IDEMPOTENCY_CONFLICT'))
    await assert.rejects(runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'g-stale', baseRevisionRef: before }), hasCode('E_REVISION_STALE'))
    assert.equal(core.currentRevisionId, afterFirst)
    assert.equal(core.getHistory().length, afterCount)
    // old fields are not a way around lifecycle. Registration itself rejects them.
    assert.throws(() => core.registerMethod({ ...structuredClone(AREA_METHOD_CONTRACT), id: 'dm.badlegacy.v1', implementationState: 'VALIDATED', active: true }, ADMIN), hasCode('E_INPUT_INVALID'))
  } finally { cleanup() }
})

test('A1 status/role unit: PASS manual evaluation requires SUFFICIENT evidence; viewer cannot record; reviewer can record NOT_VERIFIED', async () => {
  const { core, cleanup } = newCore()
  try {
    activateAreaMethod(core)
    const ev = addEvidence(core, { claim: 'manual eval evidence' })
    const { plan, intent } = prepareAreaCase(core, { title: 'manual evaluation' })
    const r = await runArea(core, { plan, intent, inputs: { ...FEASIBLE_INPUT, evidenceRefs: [ev.id] }, key: 'manual-eval' })
    const er = r.evaluationRecords[0]
    assert.throws(() => core.recordEvaluation({ evaluationRef: plan.id, candidateRef: r.execution.id, dimensionId: 'professional_review', evaluationStatus: 'PASS', resultStatus: 'FEASIBLE', evidenceStatus: 'INSUFFICIENT', evidenceRefs: [ev.id], evaluator: { type: 'PROFESSIONAL_REVIEW', id: 'reviewer-pro', independent: true } }, REVIEWER), hasCode('E_EVIDENCE_REQUIRED'))
    assert.throws(() => core.recordEvaluation({ evaluationRef: plan.id, candidateRef: r.execution.id, dimensionId: 'professional_review', evaluationStatus: 'PASS', resultStatus: 'FEASIBLE', evidenceStatus: 'SUFFICIENT', evidenceRefs: [ev.id], evaluator: { type: 'PROFESSIONAL_REVIEW', id: 'viewer', independent: true } }, VIEWER), hasCode('E_PERMISSION'))
    const rec = core.recordEvaluation({ evaluationRef: plan.id, candidateRef: r.execution.id, dimensionId: 'professional_review', evaluationStatus: 'NOT_VERIFIED', resultStatus: 'UNDETERMINED', evidenceStatus: 'AWAITING_REVIEW', evidenceRefs: [ev.id], evaluator: { type: 'PROFESSIONAL_REVIEW', id: REVIEWER.id, independent: true }, limitations: ['no professional review performed in automated A1 test'] }, REVIEWER).evaluationRecord
    assert.equal(rec.evaluationStatus, 'NOT_VERIFIED')
    assert.equal(rec.evaluator.independent, true)
    assert.equal(rec.executionRef, r.execution.id)
  } finally { cleanup() }
})
