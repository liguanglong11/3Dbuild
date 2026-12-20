import test from 'node:test'
import assert from 'node:assert/strict'
import { venaBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { applyOps, candidateManifest, stateToParts } from '../src/ops.mjs'
import { designPlan, compilePlan } from '../examples/a3-1s/scenario.mjs'
import { buildAssetReuseReview, REUSE_EVIDENCE_FIELDS } from '../examples/a3-1s/reuse-review.mjs'

const base = loadState(venaBase())
const states = { A: applyOps(base, compilePlan(base, designPlan(base, 'A'))).state, B: applyOps(base, compilePlan(base, designPlan(base, 'B'))).state }
const baseline = buildAssetReuseReview({ baseState: base, states })
const TARGET = 'vena.prop.B1.0.0.0' // 沙发, previously REUSABLE via generic type

function reviewAfter(mutate) {
  const s = structuredClone(base)
  mutate(s)
  return buildAssetReuseReview({ baseState: s, states: {} })
}
function item(rev, id = TARGET) { return rev.items.find((x) => x.id === id) }
function oldProp(s, id = TARGET) { return s.entities.find((e) => e.id === id) }

test('F-08: mandatory evidence fields are declared; 39-item evidence gate reproduces 23/0/16', () => {
  assert.deepEqual(REUSE_EVIDENCE_FIELDS.map((x) => x.key), ['uniqueId', 'type', 'originalPosition', 'rotation', 'sizeSource', 'provenance'])
  assert.equal(baseline.schema, 'a3-1s-asset-reuse-review/2')
  assert.equal(baseline.total, 39)
  assert.deepEqual(baseline.counts, { REUSABLE: 23, NOT_REUSABLE: 0, INSUFFICIENT_DATA: 16 })
  assert.deepEqual(baseline.evidenceAudit.requiredFieldPassCounts, { uniqueId: 39, type: 39, originalPosition: 39, rotation: 39, sizeSource: 34, provenance: 39 })
  assert.equal(baseline.evidenceAudit.allRequiredFieldsPassed, 34)
  assert.equal(baseline.evidenceAudit.whitelistCandidates, 23)
  assert.equal(baseline.evidenceAudit.whitelistButEvidenceFailed, 0)
  assert.equal(baseline.evidenceRules.sourceVerification.propSizesSourceVerified, true)
  assert.equal(baseline.evidenceRules.sourceVerification.legacySpecSha256, '69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566')
  for (const x of baseline.items.filter((y) => y.classification === 'REUSABLE')) {
    assert.equal(x.allRequiredEvidencePassed, true, x.id)
    for (const f of REUSE_EVIDENCE_FIELDS) assert.equal(x.evidence[f.key].passed, true, x.id + ' ' + f.key)
    assert.equal(x.evidence.type.eligibleGenericType, true)
    assert.ok(x.dataGaps.some((g) => g.includes('实物是否存在')))
  }
  // The evidence gate does NOT change the two A/B plan revisions.
  assert.equal(candidateManifest(base.manifest, stateToParts(states.A), { storage: base.manifest.storage }).revision, 'rev_5a0613cd27c6d18b04f26c41e8b68a6b93cef45d4c2ba132c6063cca013f68f2')
  assert.equal(candidateManifest(base.manifest, stateToParts(states.B), { storage: base.manifest.storage }).revision, 'rev_423a340476a0e861e70726f586e2ed1cf642456f2e6dbb7da7b6f536eb021322')
})

test('F-08: missing unique ID / type / position / rotation downgrades a whitelisted REUSABLE item', () => {
  const cases = [
    ['uniqueId', (s) => { oldProp(s).attrs.id = '' }],
    ['uniqueId', (s) => { delete oldProp(s).legacy.legacyId }],
    ['uniqueId', (s) => { oldProp(s).attrs.id = s.entities.find((e) => e.id === 'vena.prop.B1.0.0.1').attrs.id }],
    ['uniqueId', (s) => { oldProp(s).legacy.legacyId = s.entities.find((e) => e.id === 'vena.prop.B1.0.0.1').legacy.legacyId }],
    ['type', (s) => { delete oldProp(s).attrs.类型 }],
    ['originalPosition', (s) => { delete oldProp(s).transform.position }],
    ['originalPosition', (s) => { oldProp(s).transform.position = [NaN, 57, 0.45] }],
    ['rotation', (s) => { delete oldProp(s).transform.rotationDeg }],
    ['rotation', (s) => { oldProp(s).transform.rotationDeg = NaN }],
  ]
  for (const [field, mutate] of cases) {
    const x = item(reviewAfter(mutate))
    assert.equal(x.classification, 'INSUFFICIENT_DATA', field)
    assert.equal(x.allRequiredEvidencePassed, false, field)
    assert.ok(x.failedEvidenceFields.includes(field), field + ': ' + x.failedEvidenceFields)
    if (field !== 'type') assert.equal(x.evidence.type.eligibleGenericType, true) // whitelist alone must not rescue it
  }
})

test('F-08: invalid/ambiguous dimensions and unknown types are not REUSABLE', () => {
  const cases = [
    (s) => { oldProp(s).attrs.参数 = { 长_m: 0, 宽_m: 2 } },
    (s) => { oldProp(s).attrs.参数 = { 长_m: -1, 宽_m: 0.8 } },
    (s) => { oldProp(s).attrs.参数 = { 宽_m: 1.6 } }, // incomplete pair (like old 书架)
    (s) => { oldProp(s).attrs.参数 = { 长度_m: 2.4 } }, // unrecognized key (like old 接待台)
    (s) => { oldProp(s).attrs.参数 = { 高_m: 2.2 } }, // insufficient alone (like old 壁灯)
    (s) => { oldProp(s).attrs.类型 = '不存在的类型' },
  ]
  for (const mutate of cases) {
    const x = item(reviewAfter(mutate))
    assert.equal(x.classification, 'INSUFFICIENT_DATA')
    assert.ok(x.failedEvidenceFields.includes('sizeSource') || x.failedEvidenceFields.includes('type'))
  }
  // Existing ambiguous types stay degraded with a sizeSource failure.
  for (const t of ['书架', '接待台', '壁灯']) for (const x of baseline.items.filter((y) => y.type === t)) {
    assert.equal(x.classification, 'INSUFFICIENT_DATA', x.id)
    assert.equal(x.evidence.sizeSource.passed, false)
    assert.ok(x.failedEvidenceFields.includes('sizeSource'))
  }
})

test('F-08: missing/wrong provenance or source identity mismatch downgrades REUSABLE', () => {
  const cases = [
    (s) => { oldProp(s).legacy.sourceSha256 = '0'.repeat(64) },
    (s) => { delete oldProp(s).legacy },
    (s) => { oldProp(s).legacy.path = '/不存在/摆件/0' },
    (s) => { oldProp(s).legacy.path = '/园区/建筑/B1/楼层/0/房间/0/摆件/1' }, // another real node, wrong item
    (s) => { oldProp(s).legacy.legacyId = 'eng-other' },
  ]
  for (const mutate of cases) {
    const x = item(reviewAfter(mutate))
    assert.equal(x.classification, 'INSUFFICIENT_DATA')
    assert.equal(x.allRequiredEvidencePassed, false)
    assert.ok(x.failedEvidenceFields.includes('provenance') || x.failedEvidenceFields.includes('uniqueId'))
  }
  const p0 = item(reviewAfter((s) => { oldProp(s).legacy.sourceSha256 = '0'.repeat(64) }))
  assert.equal(p0.evidence.provenance.shaMatches, false)
})

test('F-08: whitelist alone is not sufficient; record-level candidate is not physical acceptance', () => {
  const broken = item(reviewAfter((s) => { oldProp(s).transform.position = [0, 0, 0.45] }))
  assert.equal(broken.evidence.type.eligibleGenericType, true)
  assert.equal(broken.evidence.originalPosition.passed, false)
  assert.equal(broken.evidence.originalPosition.insideRecordedSpace, false)
  assert.equal(broken.classification, 'INSUFFICIENT_DATA')
  assert.match(baseline.scope, /record-level/)
  assert.match(baseline.scope, /NOT physical/)
  assert.match(baseline.classificationDefinition.REUSABLE, /not physical acceptance/)
  assert.equal(baseline.counts.NOT_REUSABLE, 0)
})

test('F-08: invalid sizes and unknown positions fail closed (no throw, no REUSABLE)', () => {
  // Unknown/garbage type with no propSizes entry; ensure no exception and count stays 39.
  const rev = reviewAfter((s) => { oldProp(s).attrs.类型 = '???'; oldProp(s).transform.position = null })
  assert.equal(rev.total, 39)
  const x = item(rev)
  assert.equal(x.classification, 'INSUFFICIENT_DATA')
  assert.ok(x.failedEvidenceFields.includes('type') && x.failedEvidenceFields.includes('sizeSource') && x.failedEvidenceFields.includes('originalPosition'))
  assert.ok(x.footprintByRule_m === null)
})
