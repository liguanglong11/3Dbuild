import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  loadSchema, validateSchema, validateManifest, validateEntity, validateRelation, validateProject, SCHEMAS,
} from '../src/validate.mjs'
import { loadState } from '../src/store.mjs'
import { venaBase } from './helpers.mjs'

test('schemas declare JSON Schema 2020-12 and load', () => {
  for (const s of ['manifest', 'entity', 'relation', 'constraint']) {
    const sch = loadSchema(s + '.schema.json')
    assert.equal(sch.$schema, 'https://json-schema.org/draft/2020-12/schema')
    assert.ok(sch.$id.includes('mbp-0.1'))
  }
  assert.ok(SCHEMAS.manifest)
})

test('actual imported Vena state satisfies schemas + semantic checks', () => {
  const state = loadState(venaBase())
  assert.equal(validateProject(state).ok, true)
  assert.equal(validateManifest(state.manifest).length, 0)
})

test('manifest square: valid passes; missing required / wrong units / bad revision fail', () => {
  const state = loadState(venaBase())
  const m = state.manifest
  assert.equal(validateManifest(m).length, 0)
  const noRev = { ...m }; delete noRev.revision
  assert.ok(validateManifest(noRev).some((e) => e.message.includes("missing required property 'revision'")))
  assert.ok(validateManifest({ ...m, units: { length: 'cm', angle: 'deg' } }).some((e) => e.message.includes('expected const "m"')))
  assert.ok(validateManifest({ ...m, revision: 'nope' }).some((e) => e.message.includes('pattern')))
})

test('entity schema: valid and negative tests; parent is forbidden', () => {
  assert.deepEqual(validateEntity({ id: 'ent.test.1', type: 'config', attrs: { a: 1 } }), [])
  assert.deepEqual(validateEntity({ id: 'ent.test.1', type: 'prop', transform: { position: [0, 0, 0], rotationDeg: 30 } }), [])
  assert.ok(validateEntity({ type: 'config' }).some((e) => e.message.includes("missing required property 'id'")))
  assert.ok(validateEntity({ id: 'x y', type: 'config' }).some((e) => e.message.includes('pattern')))
  assert.ok(validateEntity({ id: 'ent.x', type: 'space', parent: 'ent.y' }).some((e) => e.message.includes("additional property not allowed: 'parent'")))
  assert.ok(validateEntity({ id: 'ent.x', type: 'space', transform: { position: [0, 0] } }).some((e) => e.message.includes('fewer than 3 items')))
  assert.ok(validateEntity({ id: 'ent.x', type: 'space', assets: [{ sha256: 'xyz' }] }).some((e) => e.message.includes('pattern')))
})

test('relation schema: valid and negative tests', () => {
  assert.deepEqual(validateRelation({ from: 'a', kind: 'contains', to: 'b' }), [])
  assert.ok(validateRelation({ from: 'a', kind: 'contains' }).some((e) => e.message.includes("missing required property 'to'")))
  assert.ok(validateRelation({ from: 'a', kind: 'Contains', to: 'b' }).some((e) => e.message.includes('pattern')))
  assert.ok(validateRelation({ from: 'a', kind: 'contains', to: 'b', parent: 'x' }).some((e) => e.message.includes('additional property')))
})

test('semantic validation: duplicate IDs, dangling relations, bad asset refs, hash mismatch are caught', () => {
  const state = loadState(venaBase())
  const dup = { ...state, entities: [...state.entities, structuredClone(state.entities[0])] }
  assert.ok(validateProject(dup, { verifyHashes: false }).errors.some((e) => e.message.includes('duplicate entity id')))
  const dang = { ...state, relations: [...state.relations, { from: state.entities[0].id, kind: 'contains', to: 'no.such.id' }] }
  assert.ok(validateProject(dang, { verifyHashes: false }).errors.some((e) => e.message.includes('relation to unknown entity')))
  const badAsset = { ...state, entities: [{ ...state.entities[0], assets: [{ sha256: 'f'.repeat(64) }] }, ...state.entities.slice(1)] }
  assert.ok(validateProject(badAsset, { verifyHashes: false }).errors.some((e) => e.message.includes('references asset not in manifest.assets')))
  const tampered = { ...state, entities: state.entities.map((e, i) => i === 0 ? { ...e, name: (e.name || '') + ' tampered' } : e) }
  const v = validateProject(tampered, { verifyHashes: true })
  assert.equal(v.ok, false)
  assert.ok(v.errors.some((e) => e.message.includes('part hash mismatch') || e.message.includes('revision mismatch')))
})

test('manifest stats are not part of the revision preimage', () => {
  const state = loadState(venaBase())
  const m = { ...state.manifest, stats: { ...state.manifest.stats, entities: 42 } }
  assert.equal(validateManifest(m).length, 0)
  assert.equal(validateProject({ ...state, manifest: m }).ok, true)
})
