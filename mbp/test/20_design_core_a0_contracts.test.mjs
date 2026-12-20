import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { LIFECYCLE_FREEZE, AREA_METHOD_CONTRACT } from '../design-core/index.mjs'
import { newCore, addEvidence, activateAreaMethod, ADMIN, DESIGNER, REVIEWER, APPROVER } from './design-core-helpers.mjs'

const lifecyclePath = fileURLToPath(new URL('../design-core/contracts/lifecycle-state-machine.json', import.meta.url))
const frozenPath = fileURLToPath(new URL('../../交接包/docs/A0-A1_DESIGN_CORE_2026-12-21/evidence/lifecycle-state-machine.frozen.json', import.meta.url))
const lifecycle = JSON.parse(readFileSync(lifecyclePath, 'utf8'))
const frozen = JSON.parse(readFileSync(frozenPath, 'utf8'))
const key = (t) => `${t.from}->${t.to}`
const sorted = (a) => [...a].sort()

test('A0 F-06: code and docs freeze the same complete illegal transition set (exact pairs, not count only)', () => {
  const sha = (s) => createHash('sha256').update(s).digest('hex')
  assert.equal(sha(readFileSync(lifecyclePath)), sha(readFileSync(frozenPath)))
  assert.deepEqual(lifecycle, frozen)
  assert.deepEqual(LIFECYCLE_FREEZE.states, lifecycle.states)
  assert.deepEqual(LIFECYCLE_FREEZE.allowedTransitions.map(key), lifecycle.allowedTransitions.map(key))
  assert.deepEqual(LIFECYCLE_FREEZE.illegalTransitions.map(key), lifecycle.illegalTransitions.map(key))
  const allowed = new Set(lifecycle.allowedTransitions.map(key))
  const expectedIllegal = []
  for (const a of lifecycle.states) for (const b of lifecycle.states) if (!allowed.has(`${a}->${b}`)) expectedIllegal.push(`${a}->${b}`)
  assert.deepEqual(sorted(lifecycle.illegalTransitions.map(key)), sorted(expectedIllegal))
  assert.equal(lifecycle.illegalTransitions.length, 7 * 7 - lifecycle.allowedTransitions.length)
  assert.equal(lifecycle.allowedTransitions.length, 11)
  assert.equal(lifecycle.illegalTransitions.length, 38)
  // exact set intersections and union
  const overlap = lifecycle.illegalTransitions.map(key).filter((x) => allowed.has(x))
  assert.deepEqual(overlap, [])
  assert.equal(new Set([...lifecycle.allowedTransitions, ...lifecycle.illegalTransitions].map(key)).size, 49)
})

test('A0: only lifecycleState is authoritative; legacy fields are rejected at registration', () => {
  const { core, cleanup } = newCore()
  try {
    const m = core.registerMethod(structuredClone(AREA_METHOD_CONTRACT), ADMIN).method
    assert.equal(m.lifecycleState, 'DRAFT')
    assert.equal(m.implementationState, undefined)
    assert.equal(m.active, undefined)
    assert.equal(core.executionEligibility(m.id).eligible, false)
    assert.equal(core.executionEligibility(m.id).code, 'E_METHOD_NOT_ACTIVE')
    for (const legacy of [{ implementationState: 'SPEC_ONLY' }, { active: true }, { lifecycleState: 'ACTIVE' }]) {
      assert.throws(() => core.registerMethod({ ...structuredClone(AREA_METHOD_CONTRACT), id: `dm.legacy.${Object.keys(legacy)[0]}.v1`, ...legacy }, ADMIN), (e) => e.code === 'E_INPUT_INVALID')
    }
  } finally { cleanup() }
})

test('A0: illegal transitions are rejected, do not change state, and do not create a revision', () => {
  const { core, cleanup } = newCore()
  try {
    const m = core.registerMethod(structuredClone(AREA_METHOD_CONTRACT), ADMIN).method
    const before = core.getHistory().length
    const beforeRev = core.currentRevisionId
    assert.throws(() => core.transitionMethod(m.id, { to: 'ACTIVE', actor: ADMIN, activationRef: 'x', validUntil: new Date(Date.now() + 100000).toISOString(), scope: ['test'] }, ADMIN), (e) => e.code === 'E_METHOD_STATE_TRANSITION')
    assert.equal(core.getMethod(m.id).lifecycleState, 'DRAFT')
    assert.equal(core.getHistory().length, before)
    assert.equal(core.currentRevisionId, beforeRev)
    assert.throws(() => core.transitionMethod(m.id, { to: 'NOT_A_STATE', actor: ADMIN }, ADMIN), (e) => e.code === 'E_INPUT_INVALID')
  } finally { cleanup() }
})

test('A0: REVIEWED gate needs independent reviewer and its gate evidence; incomplete gates never advance', () => {
  const { core, cleanup } = newCore()
  try {
    const m = core.registerMethod(structuredClone(AREA_METHOD_CONTRACT), ADMIN).method
    const ev = addEvidence(core, { claim: 'review evidence' })
    assert.throws(() => core.transitionMethod(m.id, { to: 'REVIEWED', actor: REVIEWER }, REVIEWER), (e) => e.code === 'E_METHOD_GATE_EVIDENCE_REQUIRED')
    assert.equal(core.getMethod(m.id).lifecycleState, 'DRAFT')
    assert.throws(() => core.transitionMethod(m.id, { to: 'REVIEWED', actor: ADMIN, evidenceRefs: [ev.id], reviewRef: 'r' }, ADMIN), (e) => e.code === 'E_NOT_INDEPENDENT')
    assert.throws(() => core.transitionMethod(m.id, { to: 'REVIEWED', actor: DESIGNER, evidenceRefs: [ev.id], reviewRef: 'r' }, DESIGNER), (e) => e.code === 'E_PERMISSION')
    const res = core.transitionMethod(m.id, { to: 'REVIEWED', actor: REVIEWER, evidenceRefs: [ev.id], reviewRef: 'review-1' }, REVIEWER)
    assert.equal(res.method.lifecycleState, 'REVIEWED')
    assert.equal(core.executionEligibility(m.id).eligible, false)
    assert.equal(core.executionEligibility(m.id).code, 'E_METHOD_NOT_ACTIVE')
  } finally { cleanup() }
})

test('A0: full evidence-gated lifecycle reaches ACTIVE; no skip; eligibility reflects ACTIVE + gate validity', () => {
  const { core, cleanup } = newCore()
  try {
    const m = activateAreaMethod(core)
    assert.equal(m.lifecycleState, 'ACTIVE')
    const e = core.executionEligibility(m.id)
    assert.equal(e.eligible, true)
    assert.deepEqual(e.reasons, [])
    assert.deepEqual(m.lifecycleHistory.map((h) => h.to), ['DRAFT', 'REVIEWED', 'IMPLEMENTED', 'TESTED', 'VALIDATED', 'ACTIVE'])
    assert.ok(m.lifecycleHistory.every((h, i) => i === 0 || h.from === m.lifecycleHistory[i - 1].to))
    assert.deepEqual(Object.keys(m.gateRecords), ['REVIEWED', 'IMPLEMENTED', 'TESTED', 'VALIDATED', 'ACTIVE'])
    // each gate is evidence and a single attempt to jump is impossible
    assert.throws(() => core.transitionMethod(m.id, { to: 'DRAFT', actor: ADMIN }, ADMIN), (e) => e.code === 'E_METHOD_STATE_TRANSITION')
    assert.equal(core.getMethod(m.id).lifecycleState, 'ACTIVE')
  } finally { cleanup() }
})
