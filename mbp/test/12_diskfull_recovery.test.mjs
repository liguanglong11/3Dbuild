import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyBase } from './helpers.mjs'
import { loadState, readManifest } from '../src/store.mjs'
import { propose, commit, recoverPending, listTxRecords, readPreviewRecord } from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHILD = join(HERE, 'commit-child.mjs')

test('disk-full (OS EFBIG via RLIMIT_FSIZE): commit aborts without switching HEAD, tx is aborted, preview can retry', () => {
  const dir = copyBase('diskfull')
  const rev = loadState(dir).manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__diskfull': 1 } }] })
  // A real OS error from the filesystem, not a mocked exception: set the child's
  // file-size limit to 32 KiB and let its shard write exceed it (shards are ~40-56KB).
  const cmd = `ulimit -f 32; exec "${process.execPath}" "${CHILD}" "${dir}" "${p.id}" "${rev}" "agent:t"`
  const r = spawnSync('/bin/sh', ['-c', cmd], { encoding: 'utf8' })
  assert.equal(r.stdout.trim().startsWith('{'), true, 'child returned a JSON error: ' + r.stderr.slice(0, 300))
  const out = JSON.parse(r.stdout.trim().split('\n').pop())
  assert.equal(out.ok, false)
  assert.equal(out.code, 'EFBIG', JSON.stringify(out))
  assert.equal(readManifest(dir).revision, rev, 'HEAD must not switch on disk-full')
  assert.equal(listTxRecords(dir).every((t) => t.state === 'aborted'), true, JSON.stringify(listTxRecords(dir).map((t) => t.state)))
  assert.equal(readPreviewRecord(dir, p.id).state, 'open')
  assert.equal(recoverPending(dir).filter((x) => x.decision === 'unresolved').length, 0)
  const ok = commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:t' })
  assert.equal(ok.ok, true)
  assert.equal(loadState(dir).entities.find((e) => e.id === 'vena.space.B1.0.0').attrs.__diskfull, 1)
})
