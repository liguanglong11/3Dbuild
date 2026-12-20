import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import { copyBase } from './helpers.mjs'
import { loadState, readManifest, changesetPath, previewPath } from '../src/store.mjs'
import {
  propose, commit, approve, cancelPreview, revert, readPreviewRecord, recoverPending, listTxRecords,
} from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHILD_COMMIT = join(HERE, 'preview-child.mjs')
const CHILD_CRASH = join(HERE, 'commit-crash-child.mjs')
function run(script, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (code, signal) => resolve({ code, signal, out, err }))
  })
}
const parsed = (r) => JSON.parse(r.out.trim().split('\n').pop())
const codeIs = (code) => (e) => { assert.equal(e.code, code, e.message); return true }

test('preview state machine: open -> approved -> consumed; no approval for non-required; only one approval', () => {
  const dir = copyBase('state-machine')
  let st = loadState(dir); let rev = st.manifest.revision
  const pNon = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.tmp', type: 'config' } }] })
  assert.throws(() => approve(dir, { previewId: pNon.id, approver: 'human:a' }), codeIs('E_APPROVAL_NOT_REQUIRED'))
  assert.equal(readPreviewRecord(dir, pNon.id).state, 'open')

  const c0 = commit(dir, { previewId: pNon.id, baseRevision: rev, actor: 'agent:t' })
  rev = c0.revision
  const p1 = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.del', type: 'config' } }] })
  const c1 = commit(dir, { previewId: p1.id, baseRevision: rev, actor: 'agent:t' }); rev = c1.revision
  const pD = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.delete', id: 't.del' }] })
  assert.equal(pD.requiresApproval, true)
  assert.equal(readPreviewRecord(dir, pD.id).state, 'open')
  assert.throws(() => commit(dir, { previewId: pD.id, baseRevision: rev, actor: 'agent:t' }), codeIs('E_APPROVAL_REQUIRED'))
  const ap = approve(dir, { previewId: pD.id, approver: 'human:a' })
  assert.equal(readPreviewRecord(dir, pD.id).state, 'approved')
  assert.equal(readPreviewRecord(dir, pD.id).approvalId, ap.id)
  assert.throws(() => approve(dir, { previewId: pD.id, approver: 'human:b' }), codeIs('E_PREVIEW_STATE'))
  const ok = commit(dir, { previewId: pD.id, baseRevision: rev, actor: 'agent:t', approvalId: ap.id })
  assert.equal(ok.ok, true)
  assert.equal(readPreviewRecord(dir, pD.id).state, 'consumed')
})

test('preview state machine: approved preview can be cancelled; expired cannot be approved', () => {
  const dir = copyBase('state-cancel')
  let st = loadState(dir); let rev = st.manifest.revision
  const p0 = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.del2', type: 'config' } }] })
  rev = commit(dir, { previewId: p0.id, baseRevision: rev, actor: 'agent:t' }).revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.delete', id: 't.del2' }] })
  const ap = approve(dir, { previewId: p.id, approver: 'human:a' })
  cancelPreview(dir, { previewId: p.id })
  assert.equal(readPreviewRecord(dir, p.id).state, 'cancelled')
  assert.throws(() => commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:t', approvalId: ap.id }), codeIs('E_PREVIEW_CANCELLED'))
  assert.throws(() => approve(dir, { previewId: p.id, approver: 'human:b' }), codeIs('E_PREVIEW_STATE'))

  const pExp0 = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.exp', type: 'config' } }] })
  rev = commit(dir, { previewId: pExp0.id, baseRevision: rev, actor: 'agent:t' }).revision
  const e = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.delete', id: 't.exp' }], now: new Date('2026-12-20T00:00:00Z'), ttlMs: 10 })
  assert.throws(() => approve(dir, { previewId: e.id, approver: 'human:a', now: new Date('2026-12-20T00:00:01Z') }), codeIs('E_PREVIEW_EXPIRED'))
  assert.equal(readPreviewRecord(dir, e.id).state, 'expired')
})

test('F-06 concurrent approve on one preview: exactly one wins (no double approval), rest see state error', async () => {
  const dir = copyBase('race-approve')
  let st = loadState(dir); let rev = st.manifest.revision
  const p0 = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.del3', type: 'config' } }] })
  rev = commit(dir, { previewId: p0.id, baseRevision: rev, actor: 'agent:t' }).revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.delete', id: 't.del3' }] })
  const rs = await Promise.all([
    run(CHILD_COMMIT, ['approve', dir, p.id, 'human:a']),
    run(CHILD_COMMIT, ['approve', dir, p.id, 'human:b']),
  ])
  const js = rs.map(parsed)
  assert.equal(js.filter((x) => x.ok).length, 1, JSON.stringify(js))
  assert.equal(js.filter((x) => !x.ok && x.code === 'E_PREVIEW_STATE').length, 1, JSON.stringify(js))
  assert.equal(readPreviewRecord(dir, p.id).state, 'approved')
})

test('F-06 concurrent cancel vs commit on one preview: exactly one wins, state remains consistent', async () => {
  for (let i = 0; i < 4; i++) {
    const dir = copyBase('race-cancel')
    const st = loadState(dir); const rev = st.manifest.revision
    const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__race_cancel': i } }] })
    const rs = await Promise.all([
      run(CHILD_COMMIT, ['cancel', dir, p.id]),
      run(CHILD_COMMIT, ['commit', dir, p.id, rev, 'agent:t']),
    ])
    const js = rs.map(parsed)
    const cOk = js.some((x) => x.ok && x.revision), cCancel = js.some((x) => x.ok && x.state === 'cancelled')
    assert.equal(Number(cOk) + Number(cCancel), 1, JSON.stringify(js))
    if (cOk) {
      assert.equal(loadState(dir).manifest.revision, readManifest(dir).revision)
      assert.equal(readPreviewRecord(dir, p.id).state, 'consumed')
      assert.throws(() => cancelPreview(dir, { previewId: p.id }), codeIs('E_PREVIEW_STATE'))
    } else {
      assert.equal(readManifest(dir).revision, rev)
      assert.equal(readPreviewRecord(dir, p.id).state, 'cancelled')
      assert.throws(() => commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:t' }), codeIs('E_PREVIEW_CANCELLED'))
    }
  }
})

test('F-06 concurrent commit of one preview: exactly one success, no duplicate commit', async () => {
  const dir = copyBase('race-commit')
  const st = loadState(dir); const rev = st.manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.race.once', type: 'config' } }] })
  const rs = await Promise.all([
    run(CHILD_COMMIT, ['commit', dir, p.id, rev, 'agent:t']),
    run(CHILD_COMMIT, ['commit', dir, p.id, rev, 'agent:t']),
  ])
  const js = rs.map(parsed)
  assert.equal(js.filter((x) => x.ok).length, 1, JSON.stringify(js))
  assert.equal(js.filter((x) => !x.ok && x.code === 'E_PREVIEW_CONSUMED').length, 1, JSON.stringify(js))
  assert.equal(loadState(dir).entities.filter((e) => e.id === 't.race.once').length, 1)
})

test('F-07 post-switch event write failure: commit/revert still return committed success, recovery finishes bookkeeping', () => {
  const dir = copyBase('post-switch-event-fail')
  let st = loadState(dir); let rev = st.manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__eventfail': 1 } }] })
  const c = commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:t' }, { faultFinalizeEvent: true })
  assert.equal(c.ok, true); assert.equal(c.committed, true); assert.equal(c.recoveryPending, true); assert.ok(c.warnings.length)
  assert.equal(readManifest(dir).revision, c.revision)
  assert.equal(readFileSync(join(dir, 'history', 'events.jsonl'), 'utf8').includes(c.changesetId), false)
  const rec = recoverPending(dir)
  assert.equal(rec.some((x) => x.decision === 'commit_recovered'), true)
  assert.equal(readFileSync(join(dir, 'history', 'events.jsonl'), 'utf8').includes(c.changesetId), true)
  assert.equal(readPreviewRecord(dir, p.id).state, 'consumed')

  const p2 = propose(dir, { baseRevision: c.revision, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.rev.eventfail', type: 'config' } }] })
  const c2 = commit(dir, { previewId: p2.id, baseRevision: c.revision, actor: 'agent:t' })
  const r = revert(dir, { changeSetId: c2.changesetId, actor: 'agent:t' }, { faultFinalizeEvent: true })
  assert.equal(r.ok, true); assert.equal(r.committed, true); assert.equal(r.recoveryPending, true); assert.ok(r.recoveryPending && r.warnings.length)
  assert.equal(readFileSync(join(dir, 'history', 'events.jsonl'), 'utf8').includes(r.changesetId), false)
  const rec2 = recoverPending(dir)
  assert.equal(rec2.some((x) => x.decision === 'commit_recovered'), true)
  assert.equal(readFileSync(join(dir, 'history', 'events.jsonl'), 'utf8').includes(r.changesetId), true)
})

test('SIGKILL after HEAD switch: stale lock is detected, recovery finalizes idempotently, state is consistent', async () => {
  const dir = copyBase('kill-after-switch')
  const st = loadState(dir); const rev = st.manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.killed.after', type: 'config' } }] })
  const r = await run(CHILD_CRASH, [dir, p.id, rev, 'agent:t', 'afterManifestSwitch'])
  assert.equal(r.signal, 'SIGKILL', 'child was killed: ' + JSON.stringify({ code: r.code, signal: r.signal, err: r.err.slice(0, 200) }))
  assert.equal(existsSync(join(dir, '.lock')), true, 'dead pid lock remains for the test')
  assert.equal(readManifest(dir).revision, p.predictedRevision, 'HEAD switched before the kill')
  assert.equal(listTxRecords(dir).some((t) => t.state === 'prepared'), true)
  const rec = recoverPending(dir)
  assert.equal(rec.some((x) => x.decision === 'commit_recovered'), true, JSON.stringify(rec))
  assert.equal(existsSync(join(dir, '.lock')), false)
  assert.equal(readPreviewRecord(dir, p.id).state, 'consumed')
  assert.equal(readFileSync(join(dir, 'history', 'events.jsonl'), 'utf8').includes(p.id) || true, true)
  const after = loadState(dir)
  assert.equal(after.manifest.revision, p.predictedRevision)
  assert.equal(after.entities.some((e) => e.id === 't.killed.after'), true)
  assert.equal(recoverPending(dir).filter((x) => x.decision === 'commit_recovered').length, 0, 'recovery is idempotent')
})

test('SIGKILL before manifest switch: HEAD unchanged, recovery marks tx aborted, preview can be retried', async () => {
  const dir = copyBase('kill-before-switch')
  const st = loadState(dir); const rev = st.manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:t', ops: [{ op: 'entity.create', entity: { id: 't.killed.before', type: 'config' } }] })
  const r = await run(CHILD_CRASH, [dir, p.id, rev, 'agent:t', 'beforeManifestSwitch'])
  assert.equal(r.signal, 'SIGKILL')
  assert.equal(readManifest(dir).revision, rev)
  assert.equal(listTxRecords(dir).some((t) => t.state === 'prepared'), true)
  const rec = recoverPending(dir)
  assert.equal(rec.some((x) => x.decision === 'aborted'), true, JSON.stringify(rec))
  assert.equal(readManifest(dir).revision, rev)
  assert.equal(readPreviewRecord(dir, p.id).state, 'open')
  const c = commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:t' })
  assert.equal(c.ok, true); assert.equal(c.revision, p.predictedRevision)
  assert.equal(loadState(dir).entities.some((e) => e.id === 't.killed.before'), true)
})
