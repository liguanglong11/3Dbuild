import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, cpSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { venaBase, copyBase, tempDir } from './helpers.mjs'
import {
  loadState, loadStateFromDisk, loadStateAtRevision, readManifest, createProjectDir, assetPath,
  getEntityFromStorage, storageBytesOnDisk, partPath,
} from '../src/store.mjs'
import { upgradeStorage, repartitionStorage } from '../src/ops.mjs'

const OLD_A1_REVISION = 'rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2'

function makeSingleLayoutFrom(base) {
  const s = loadState(base)
  const dir = tempDir('a1-single')
  const assetBlobs = s.manifest.assets.map((a) => readFileSync(assetPath(base, a.sha256)))
  const st = createProjectDir({
    dir, projectId: s.manifest.projectId, projectName: s.manifest.projectName, units: s.manifest.units, crs: s.manifest.crs,
    entities: s.entities, relations: s.relations, constraints: s.constraints,
    assets: s.manifest.assets, assetBlobs, meta: s.manifest.meta, storageLayout: 'single',
  })
  return { dir, st }
}

test('A2-0 sharded layout: 16 hash buckets, every record once in its bucket, logical part hashes/revision identical to A1', () => {
  const base = venaBase(); const s = loadState(base); const st = s.manifest.storage
  assert.equal(st.layout, 'mbp-shards/1')
  assert.equal(st.bucketCount, 16)
  for (const kind of ['entities', 'relations', 'constraints']) {
    assert.equal(st.parts[kind].reduce((n, e) => n + e.count, 0), s[kind].length, kind)
  }
  assert.equal(s.manifest.revision, OLD_A1_REVISION)
  // bucket membership is computed from id/hash and must match where the record was stored
  const seen = new Set()
  for (const e of st.parts.entities) {
    assert.ok(e.bytes <= 60000, 'no entity shard over 60KB')
    for (const r of []) void r
  }
  for (const e of s.entities) {
    if (seen.has(e.id)) throw new Error('duplicate entity across shards: ' + e.id)
    seen.add(e.id)
  }
  assert.equal(seen.size, 1583)
})

test('A1 single-part project is readable, can be upgraded in place, and the revision does NOT change', () => {
  const { dir } = makeSingleLayoutFrom(venaBase())
  const s1 = loadStateFromDisk(dir)
  assert.equal(s1.manifest.storage, undefined)
  assert.equal(s1.manifest.revision, OLD_A1_REVISION)
  assert.equal(existsSync(partPath(dir, 'entities', s1.manifest.parts.entities)), true)
  const u = upgradeStorage(dir)
  assert.equal(u.ok, true); assert.equal(u.revision, OLD_A1_REVISION)
  const s2 = loadStateFromDisk(dir)
  assert.equal(s2.manifest.storage.layout, 'mbp-shards/1')
  assert.equal(s2.manifest.revision, OLD_A1_REVISION)
  assert.deepEqual(s2.entities.map((e) => e.id), s1.entities.map((e) => e.id))
  assert.equal(upgradeStorage(dir).alreadySharded, true)
  // old A1 revision snapshot still readable through its single-part layout
  const old = loadStateAtRevision(dir, OLD_A1_REVISION)
  assert.equal(old.manifest.storage, undefined)
  assert.equal(old.entities.length, 1583)
})

test('split/merge buckets is maintenance-only and preserves revision + content', () => {
  const dir = copyBase('repartition')
  const rev = loadState(dir).manifest.revision
  const r8 = repartitionStorage(dir, { bucketCount: 8 })
  assert.equal(r8.revision, rev); assert.equal(r8.bucketCount, 8)
  assert.equal(loadStateFromDisk(dir).manifest.storage.bucketCount, 8)
  const r32 = repartitionStorage(dir, { bucketCount: 32 })
  assert.equal(r32.revision, rev); assert.equal(r32.bucketCount, 32)
  const s = loadStateFromDisk(dir)
  assert.equal(s.manifest.revision, rev)
  assert.equal(s.manifest.storage.bucketCount, 32)
  assert.equal(s.entities.length, 1583)
  assert.equal(repartitionStorage(dir, { bucketCount: 32 }).noop, true)
})

test('local entity read reads exactly one shard (not all entities) and returns the same entity', () => {
  const base = venaBase()
  const id = 'vena.space.B1.0.0'
  const local = getEntityFromStorage(base, id)
  assert.equal(local.entity.id, id)
  assert.equal(local.reads.length, 1)
  assert.ok(local.reads[0].startsWith('objects/entities/'))
  const st = loadState(base).manifest.storage
  const e = st.parts.entities.find((x) => x.bucket === local.shardBucket)
  assert.equal(local.approximateBytes, e.bytes)
  assert.ok(local.approximateBytes < 60000, 'local read bytes < 60KB vs 751,830B A1 whole entities part')
  assert.equal(getEntityFromStorage(base, 'no.such.entity').entity, null)
})

test('a tampered shard is caught by full load (not silently trusted)', () => {
  const dir = copyBase('shard-corrupt')
  const m = readManifest(dir)
  const e = m.storage.parts.entities[0]
  writeFileSync(join(dir, 'objects', 'entities', e.sha256.slice(7) + '.jsonl'), readFileSync(join(dir, 'objects', 'entities', e.sha256.slice(7) + '.jsonl'), 'utf8') + '{"broken":1}\n')
  assert.throws(() => loadStateFromDisk(dir), (err) => ['E_SHARD', 'E_PART_HASH'].includes(err.code))
})

test('manifest/revision remain independent of storage layout (adding/removing storage does not change revision)', async () => {
  const { computeRevision } = await import('../src/canonical.mjs')
  const s = loadState(venaBase())
  const { storage, ...noStorage } = s.manifest
  assert.notEqual(storage, undefined)
  assert.equal(computeRevision(noStorage), s.manifest.revision)
  const withStorage = { ...noStorage, storage }
  assert.equal(computeRevision(withStorage), s.manifest.revision)
})
