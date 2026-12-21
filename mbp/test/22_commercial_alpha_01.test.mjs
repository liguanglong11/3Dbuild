import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const script=fileURLToPath(new URL('../examples/commercial-alpha-01/run-alpha.mjs',import.meta.url))
const evidence=fileURLToPath(new URL('../../交接包/docs/COMMERCIAL_ALPHA_01_2026-12-21/evidence/alpha-run.json',import.meta.url))

test('Commercial Alpha: AC-01 and AR-01 run through DesignCore; honest conditional statuses; divergence; iteration rollback', () => {
  const original=readFileSync(evidence)
  const r=spawnSync(process.execPath,[script],{encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  const x=JSON.parse(readFileSync(evidence,'utf8'))
  writeFileSync(evidence, original) // do not dirty a prior round's evidence by running this test
  for (const o of ['A','B']) {
    assert.equal(x.ac01[o].checks.area_range.outcome.evaluationStatus,'PASS')
    assert.equal(x.ac01[o].checks.capacity.outcome.evaluationStatus,'ASSUMPTION_BASED')
    assert.equal(x.ac01[o].checks.circulation.outcome.evaluationStatus,'ASSUMPTION_BASED')
    assert.equal(x.ac01[o].checks.cost.outcome.evaluationStatus,'PASS')
    assert.equal(x.ac01[o].allInOriginalRanges,true)
    assert.equal(x.ac01[o].totalEqualsNet,true)
  }
  assert.equal(x.ac01.divergence.outcome.evaluationStatus,'PASS')
  assert.ok(x.ac01.divergence.outcome.observedValue.significantDimensions.length>=2)
  assert.equal(x.ac01.iteration.outcome.evaluationStatus,'ASSUMPTION_BASED')
  assert.equal(x.ac01.iteration.outcome.resultStatus,'INFEASIBLE')
  assert.notEqual(x.ac01.iteration.rollback.currentRevisionId,x.ac01.iteration.rollback.expectedTargetRev)
  assert.equal(x.ac01.iteration.rollback.revertOf,x.ac01.iteration.rollback.expectedTargetRev)
  assert.equal(x.ac01.iteration.rollback.restoredIntentVersion,1)
  for (const o of ['A','B']) {
    assert.equal(x.ar01[o].checks.area.outcome.evaluationStatus,'ASSUMPTION_BASED')
    assert.equal(x.ar01[o].checks.circulation.outcome.evaluationStatus,'ASSUMPTION_BASED')
    assert.equal(x.ar01[o].checks.storage.outcome.evaluationStatus,'ASSUMPTION_BASED')
  }
  assert.equal(x.ar01.divergence.outcome.evaluationStatus,'ASSUMPTION_BASED')
})
