import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyOps } from '../src/ops.mjs'
import { incrementalRevision, quantityCost } from '../examples/a3-2-t1/bridge.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const EV = path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/evidence/baseline')
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const stateA = read(path.join(EV, 'evaluated/state-A.json'))
const blind = read(path.join(EV, 'blind_design.json'))
const prices = read(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/unit-prices.json')).prices

test('A3-2-T1 experiment: A→A-v2 is an actual 7-op incremental change, not a full rebuild', () => {
  const r = incrementalRevision(stateA, blind, 0, 0)
  assert.equal(r.prevRevision, 'rev_af22ddb111b7d3d532ed787c3419496c9cb72df1eec6a270cd31d75b821dfd0d')
  assert.equal(r.opCount, 7)
  assert.equal(r.ops.filter((o) => o.op === 'entity.create').length, 2)
  assert.deepEqual(r.added.map((a) => a.name), ['体验椅09', '体验椅10'])
  assert.equal(r.removed.length, 0)
  assert.equal(r.changed.length, 0)
  assert.equal(r.validation.errors.length, 0)
  assert.equal(r.validation.evaluation.summary.PASS, 11)
  assert.equal(r.validation.evaluation.summary.FAIL, 0)
  assert.equal(r.validation.evaluation.metrics.find((m) => m.id === 'capacity_indicators_provisional').value.experience_workstations, 10)
  assert.equal(r.validation.evaluation.metrics.find((m) => m.id === 'prop_count').value, 38)
  assert.equal(r.rollbackEqualsPrev, true)
  // baseline full rebuild of A-v2 was 181 ops; only 7 are needed incrementally.
  assert.equal(r.opCount, 7)
})

test('A3-2-T1 experiment: incremental revision is deterministic and leaves prior state untouched', () => {
  const before = JSON.stringify(stateA)
  const r1 = incrementalRevision(stateA, blind, 0, 0)
  const r2 = incrementalRevision(stateA, blind, 0, 0)
  assert.equal(r1.newRevision, r2.newRevision)
  assert.equal(JSON.stringify(stateA), before)
  assert.equal(r1.newRevision, 'rev_a6044ddbca90a0555f24740c2365c267a4f17f383d6299416d18fa9c3cefacfa')
})

test('A3-2-T1 experiment: quantity/cost uses original asset_registry prices and is reproducible', () => {
  const a = quantityCost(stateA, prices), b = quantityCost(read(path.join(EV, 'evaluated/state-B.json')), prices), av2 = quantityCost(read(path.join(EV, 'evaluated/state-A-v2.json')), prices)
  assert.deepEqual([a.totalLow, a.totalHigh, a.totalProps], [26900, 66900, 36])
  assert.deepEqual([b.totalLow, b.totalHigh, b.totalProps], [26200, 66800, 44])
  assert.deepEqual([av2.totalLow, av2.totalHigh, av2.totalProps], [27500, 68500, 38])
  assert.equal(a.unpriced.length, 0)
  assert.match(a.budgetCompliance, /UNKNOWN/)
})

test('A3-2-T1 experiment: rollback via inverse ops restores exact previous revision', () => {
  const r = incrementalRevision(stateA, blind, 0, 0)
  const rb = applyOps(r.state, r.rollbackOps).state
  assert.equal(rb.manifest.revision, 'rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2')
  assert.equal(r.rollbackRevision, r.prevRevision)
})
