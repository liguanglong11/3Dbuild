import test from 'node:test'
import assert from 'node:assert/strict'
import { venaBase } from './helpers.mjs'
import { loadQueryIndex, loadL0, summaryFromL0, buildL0 } from '../src/query.mjs'

test('local query loads manifest + canonical parts only — never asset blobs, images, or derived analysis', () => {
  const index = loadQueryIndex(venaBase())
  assert.equal(index.reads[0], 'manifest.json')
  assert.ok(index.reads.length > 4, 'sharded layout reads multiple shard objects')
  assert.ok(index.reads.every((r) => !r.startsWith('assets/') && !r.includes('blobs')))
  assert.ok(index.reads.every((r) => r.startsWith('objects/') || r === 'manifest.json'))
  assert.ok(!index.reads.some((r) => r.includes('derived/')))
  const shardFiles = ['entities', 'relations', 'constraints'].reduce((n, k) => n + index.manifest.storage.parts[k].length, 0)
  assert.equal(index.reads.length, 1 + shardFiles)
})

test('L0 is tiny and loads from manifest + derived/l0.json only', () => {
  const { l0, reads } = loadL0(venaBase())
  assert.deepEqual(reads, ['manifest.json', 'derived/l0.json'])
  assert.equal(l0.stats.entities, 1583)
  assert.equal(l0.stats.byType.space, 51)
  assert.equal(l0.outline.buildings.length, 9)
  assert.equal(l0.outline.buildings.find((b) => b.ref === 'B1').levels.length, 4)
  assert.ok(Buffer.byteLength(JSON.stringify(l0)) < 5000)
  const s = summaryFromL0(l0)
  assert.equal(s.revision, l0.revision)
  const again = buildL0(loadQueryIndex(venaBase()))
  assert.deepEqual(again, l0)
})

test('query: summary-like counts, get by id, object catalog, by type', () => {
  const index = loadQueryIndex(venaBase())
  assert.equal(index.query({ type: 'space' }).total, 51)
  assert.equal(index.query({ type: 'prop' }).total, 1337)
  assert.equal(index.get('vena.building.B1').ref, 'B1')
  assert.equal(index.get('nope'), null)
  const cat = index.catalog({ type: 'building', limit: 100 })
  assert.equal(cat.total, 9)
  assert.equal(cat.items.length, 9)
  assert.deepEqual(Object.keys(cat.items[0]).sort(), ['id', 'name', 'ref', 'type'])
})

test('query: building / level / space scope filters resolve via relations', () => {
  const index = loadQueryIndex(venaBase())
  const b1 = index.query({ type: 'space', building: 'B1', limit: 100 })
  assert.equal(b1.total, 12)
  assert.ok(b1.items.every((e) => index.ancestorsOf(e.id).some((id) => index.byId.get(id)?.ref === 'B1')))
  assert.equal(index.query({ type: 'space', building: 'vena.building.B1', limit: 100 }).total, 12)

  const level = index.query({ type: 'level', building: 'B1', limit: 100 }).items[0]
  const byLevel = index.query({ type: 'space', level: level.id, limit: 100 })
  const brute = index.entities.filter((e) => e.type === 'space' && index.ancestorsOf(e.id).includes(level.id)).length
  assert.equal(byLevel.total, brute)
  assert.ok(brute > 0)

  const space = index.get('vena.space.B1.0.0')
  const bySpace = index.query({ type: 'prop', space: space.id, limit: 500 })
  const bruteProps = index.entities.filter((e) => e.type === 'prop' && index.ancestorsOf(e.id).includes(space.id)).length
  assert.equal(bySpace.total, bruteProps)
  assert.ok(bruteProps > 0)
})

test('query: pagination + field projection keeps local responses small', () => {
  const index = loadQueryIndex(venaBase())
  const p1 = index.query({ type: 'prop', limit: 5 })
  assert.equal(p1.items.length, 5)
  assert.equal(p1.total, 1337)
  assert.equal(p1.nextCursor, '5')
  const p2 = index.query({ type: 'prop', limit: 5, offset: 5 })
  assert.notDeepEqual(p1.items.map((e) => e.id), p2.items.map((e) => e.id))
  const proj = index.query({ type: 'building', limit: 1, fields: ['id', 'ref', 'attrs.层数'] })
  assert.deepEqual(Object.keys(proj.items[0]).sort(), ['attrs', 'id', 'ref'])
  assert.ok(proj.items[0].attrs['层数'] !== undefined)
  assert.ok(Buffer.byteLength(JSON.stringify(proj)) < 500)
})
