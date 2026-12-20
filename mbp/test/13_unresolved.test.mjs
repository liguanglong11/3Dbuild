import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyBase } from './helpers.mjs'
import {
  loadState, readManifest, atomicWriteFile, revisionPath, manifestPath, writeStateLayout, buildShardedStorage,
} from '../src/store.mjs'
import {
  propose, commit, applyOps, stateToParts, candidateManifest, recoverPending, listTxRecords,
} from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHILD = join(HERE, 'commit-crash-child.mjs')

function errCode(code) { return (e) => { assert.equal(e.code, code, e.message); return true } }

test('UNRESOLVED: if HEAD is neither base nor target, recovery refuses to guess or overwrite; new writes are blocked', () => {
  const dir = copyBase('unresolved')
  const rev0 = loadState(dir).manifest.revision
  const p = propose(dir, { baseRevision: rev0, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.pending.target', type: 'config' } }] })
  const r = spawnSync(process.execPath, [CHILD, dir, p.id, rev0, 'agent:t', 'beforeManifestSwitch'], { encoding: 'utf8' })
  assert.equal(r.signal, 'SIGKILL')
  assert.equal(readManifest(dir).revision, rev0)

  // Build a different, valid HEAD outside recovery (simulate an external actor).
  const s = loadState(dir)
  const a = applyOps(s, [{ op: 'entity.create', entity: { id: 't.unresolved.other', type: 'config' } }])
  const parts = stateToParts(a.state)
  const m = candidateManifest(s.manifest, parts)
  if (s.manifest.storage) m.storage = buildShardedStorage(parts, s.manifest.storage.bucketCount).storage
  writeStateLayout(dir, parts, { layout: s.manifest.storage ? 'sharded' : 'single', built: s.manifest.storage ? buildShardedStorage(parts, s.manifest.storage.bucketCount) : undefined })
  atomicWriteFile(revisionPath(dir, m.revision), JSON.stringify(m, null, 2) + '\n')
  atomicWriteFile(manifestPath(dir), JSON.stringify(m, null, 2) + '\n')
  assert.equal(loadState(dir).manifest.revision, m.revision)

  const rec = recoverPending(dir)
  assert.equal(rec.some((x) => x.decision === 'unresolved'), true, JSON.stringify(rec))
  const tx = listTxRecords(dir).find((t) => t.state === 'unresolved')
  assert.ok(tx, 'tx must be flagged UNRESOLVED')
  assert.equal(readManifest(dir).revision, m.revision, 'UNRESOLVED recovery must not overwrite HEAD')
  const rec2 = recoverPending(dir)
  assert.equal(rec2.length, 0, 'an already-UNRESOLVED tx is not automatically retried forever')
  assert.equal(listTxRecords(dir).some((t) => t.state === 'unresolved'), true)

  assert.throws(() => commit(dir, { previewId: p.id, baseRevision: rev0, actor: 'agent:t' }), errCode('E_TX_UNRESOLVED'))
  assert.equal(readManifest(dir).revision, m.revision)
})
