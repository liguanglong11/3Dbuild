import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canonicalJson, assertNoCycles, partHash, computeRevision, revisionInput, verifyRevision,
} from '../src/canonical.mjs'

function baseManifest() {
  const entities = [{ id: 'ent.a', type: 'config' }, { id: 'ent.b', type: 'config' }]
  const relations = [{ from: 'ent.b', kind: 'contains', to: 'ent.a' }]
  const parts = { entities: partHash(entities), relations: partHash(relations), constraints: partHash([]) }
  const m = {
    format: 'mbp', formatVersion: '0.1', projectId: 'rev-test', projectName: 'Revision Test',
    units: { length: 'm', angle: 'deg' }, crs: 'site-local', parts, assets: [],
  }
  m.revision = computeRevision(m)
  return m
}

test('canonicalJson: key ordering, nesting, number handling, failure on non-finite', () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] }), '{"a":[2,{"c":3,"d":4}],"b":1}')
  assert.equal(canonicalJson({ z: '中', a: -0 }), '{"a":0,"z":"中"}')
  assert.throws(() => canonicalJson(NaN), /non-finite/)
  assert.throws(() => canonicalJson(Infinity), /non-finite/)
})

test('F-01: revision input range is explicit and excludes self-reference / derived fields', () => {
  const m = baseManifest()
  assert.deepEqual(Object.keys(revisionInput(m)).sort(), ['assets', 'crs', 'format', 'formatVersion', 'parts', 'projectId', 'projectName', 'units'])
  assert.equal('revision' in revisionInput(m), false)
  const a = computeRevision({ ...m, revision: 'rev_' + '0'.repeat(64) })
  const b = computeRevision({ ...m, stats: { entities: 999, derived: 'should-not-count' }, meta: { updatedAt: 'day2' } })
  assert.equal(a, m.revision)
  assert.equal(b, m.revision)
})

test('F-01: same canonical content = same revision (key order and object insertion order irrelevant)', () => {
  const m = baseManifest()
  const reordered = {
    units: { angle: 'deg', length: 'm' }, crs: 'site-local',
    parts: Object.fromEntries(Object.entries(m.parts).reverse()),
    assets: [], projectName: m.projectName, projectId: m.projectId, formatVersion: '0.1', format: 'mbp',
  }
  assert.equal(computeRevision(reordered), m.revision)
  assert.equal(partHash([{ id: 'x', attrs: { b: 1, a: 2 } }]), partHash([{ attrs: { a: 2, b: 1 }, id: 'x' }]))
})

test('F-01: changing canonical content changes revision; assets participate', () => {
  const m = baseManifest()
  const changed = { ...m, projectName: 'Different name' }
  assert.notEqual(computeRevision(changed), m.revision)
  const withAsset = { ...m, assets: [{ sha256: 'a'.repeat(64), bytes: 1 }] }
  assert.notEqual(computeRevision(withAsset), m.revision)
  const otherParts = { ...m, parts: { ...m.parts, relations: partHash([]) } }
  assert.notEqual(computeRevision(otherParts), m.revision)
})

test('F-01: verifyRevision detects tamper; no cyclic object graph is hashable', () => {
  const m = baseManifest()
  assert.equal(verifyRevision(m), true)
  assert.equal(verifyRevision({ ...m, revision: 'rev_' + 'f'.repeat(64) }), false)
  const cyc = {}; cyc.self = cyc
  assert.throws(() => assertNoCycles(cyc), /cyclic/)
  assert.throws(() => computeRevision(cyc), /cyclic|missing field/i)
})

test('F-01: part hashes change when a set is reordered (sets are canonicalized by caller)', () => {
  const a = [{ id: 'b' }, { id: 'a' }]
  const b = [{ id: 'a' }, { id: 'b' }]
  assert.notEqual(partHash(a), partHash(b))
})
