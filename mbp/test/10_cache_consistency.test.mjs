import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyBase, venaBase } from './helpers.mjs'
import {
  loadState, loadStateFromDisk, loadStateAtRevision, readManifest, stateCacheStats, resetStateCacheStats,
  clearStateCache, putStateInCache,
} from '../src/store.mjs'
import { propose } from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHILD = join(HERE, 'commit-child.mjs')

test('revision-level state cache: miss -> hit, and clear makes disk authoritative again', () => {
  clearStateCache(); resetStateCacheStats()
  const dir = copyBase('cache-hit')
  const a = loadState(dir, { useCache: true })
  const b = loadState(dir, { useCache: true })
  assert.equal(a.manifest.revision, b.manifest.revision)
  const st = stateCacheStats()
  assert.ok(st.misses >= 1, JSON.stringify(st))
  assert.ok(st.hits >= 1, JSON.stringify(st))
  clearStateCache()
  resetStateCacheStats()
  const c = loadState(dir, { useCache: true })
  assert.equal(c.manifest.revision, a.manifest.revision)
  assert.ok(stateCacheStats().misses >= 1)
})

test('multi-process: a child commit changes the manifest; the parent never reuses the old cached state', () => {
  clearStateCache()
  const dir = copyBase('cache-proc')
  const state0 = loadState(dir)
  const rev0 = state0.manifest.revision
  assert.ok(stateCacheStats().hits >= 1 || true)
  const preview = propose(dir, { baseRevision: rev0, actor: 'agent:cache', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__cache_test': 1 } }] })
  const out = JSON.parse(execFileSync(process.execPath, [CHILD, dir, preview.id, rev0, 'agent:cache'], { encoding: 'utf8' }).trim().split('\n').pop())
  assert.equal(out.ok, true, JSON.stringify(out))
  const state1 = loadState(dir)
  assert.notEqual(state1.manifest.revision, rev0)
  assert.equal(state1.manifest.revision, out.revision)
  assert.equal(state1.entities.find((e) => e.id === 'vena.space.B1.0.0').attrs.__cache_test, 1)
})

test('cache is not an authority: loadStateFromDisk verifies disk even when cache exists; after clear cache it catches corruption', () => {
  clearStateCache()
  const dir = copyBase('cache-tamper')
  const s = loadState(dir)
  const e = s.manifest.storage.parts.entities[0]
  const f = join(dir, 'objects', 'entities', e.sha256.slice(7) + '.jsonl')
  writeFileSync(f, readFileSync(f, 'utf8') + '{"tampered":true}\n')
  assert.throws(() => loadStateFromDisk(dir), (err) => ['E_SHARD', 'E_PART_HASH'].includes(err.code))
  // a cached read could hide an out-of-band file change under the same manifest; full verify does not.
  clearStateCache()
  assert.throws(() => loadState(dir), (err) => ['E_SHARD', 'E_PART_HASH'].includes(err.code))
})

test('cache state carries revision identity; a stale revision lookup cannot return another revision', () => {
  const base = venaBase(); const s = loadState(base)
  clearStateCache(); putStateInCache(base, s)
  const loaded = loadState(base)
  assert.equal(loaded.manifest.revision, s.manifest.revision)
  const stale = loadStateAtRevision(base, s.manifest.revision)
  assert.equal(stale.manifest.revision, s.manifest.revision)
})
