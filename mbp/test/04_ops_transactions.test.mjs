import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { copyBase } from './helpers.mjs'
import { loadState, readManifest, changesetPath, previewPath } from '../src/store.mjs'
import {
  propose, commit, approve, cancelPreview, revert, readChangesetRecord, readPreviewRecord,
} from '../src/ops.mjs'

const errCode = (code) => (e) => { assert.equal(e.code, code, `expected ${code}, got ${e.code}: ${e.message}`); return true }

test('happy path: create → update → move → add/remove relation; preview never mutates canonical state', () => {
  const dir = copyBase('ops-happy')
  const rev0 = loadState(dir).manifest.revision

  const pCreate = propose(dir, { baseRevision: rev0, actor: 'agent:test', intent: 'create note', ops: [
    { op: 'entity.create', entity: { id: 'test.site.note', type: 'config', name: 'A1 note', attrs: { value: 'a' } } },
  ] })
  assert.equal(pCreate.requiresApproval, false)
  assert.equal(readManifest(dir).revision, rev0, 'propose must not change HEAD')
  const c1 = commit(dir, { previewId: pCreate.id, baseRevision: rev0, actor: 'agent:test' })
  assert.equal(c1.revision, pCreate.predictedRevision)
  assert.ok(loadState(dir).entities.some((e) => e.id === 'test.site.note'))

  const pUpdate = propose(dir, { baseRevision: c1.revision, actor: 'agent:test', ops: [
    { op: 'entity.update', id: 'test.site.note', set: { 'attrs.value': 'b', name: 'Note updated' } },
  ] })
  const c2 = commit(dir, { previewId: pUpdate.id, baseRevision: c1.revision, actor: 'agent:test' })
  let st = loadState(dir)
  assert.equal(st.entities.find((e) => e.id === 'test.site.note').attrs.value, 'b')
  assert.equal(st.entities.find((e) => e.id === 'test.site.note').name, 'Note updated')

  const pid = 'vena.prop.B1.2.0.0'
  const oldPos = [...st.entities.find((e) => e.id === pid).transform.position]
  const pMove = propose(dir, { baseRevision: c2.revision, actor: 'agent:test', ops: [
    { op: 'entity.move', id: pid, position: [9, 8, 7], rotationDeg: 45 },
  ] })
  const c3 = commit(dir, { previewId: pMove.id, baseRevision: c2.revision, actor: 'agent:test' })
  st = loadState(dir)
  assert.deepEqual(st.entities.find((e) => e.id === pid).transform.position, [9, 8, 7])
  assert.equal(st.entities.find((e) => e.id === pid).transform.rotationDeg, 45)
  assert.notDeepEqual(oldPos, [9, 8, 7])

  const rel = { from: 'vena.space.B1.2.0', kind: 'references', to: 'test.site.note' }
  const pRel = propose(dir, { baseRevision: c3.revision, actor: 'agent:test', ops: [{ op: 'relation.add', ...rel }] })
  const c4 = commit(dir, { previewId: pRel.id, baseRevision: c3.revision, actor: 'agent:test' })
  assert.ok(loadState(dir).relations.some((r) => r.from === rel.from && r.kind === rel.kind && r.to === rel.to))
  const pRelRemove = propose(dir, { baseRevision: c4.revision, actor: 'agent:test', ops: [{ op: 'relation.remove', ...rel }] })
  commit(dir, { previewId: pRelRemove.id, baseRevision: c4.revision, actor: 'agent:test' })
  assert.equal(loadState(dir).relations.some((r) => r.from === rel.from && r.kind === rel.kind && r.to === rel.to), false)
})

test('invalid operations are rejected and leave canonical state untouched', () => {
  const dir = copyBase('ops-invalid')
  const rev = loadState(dir).manifest.revision
  const base = { baseRevision: rev, actor: 'agent:test' }
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'entity.update', id: 'no.such.entity', set: { name: 'x' } }] }), errCode('E_NOT_FOUND'))
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'entity.create', entity: { id: 'vena.site', type: 'config' } }] }), errCode('E_ALREADY_EXISTS'))
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'relation.add', from: 'vena.site', kind: 'contains', to: 'no.such.entity' }] }), errCode('E_REF'))
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'entity.delete', id: 'vena.site' }] }), errCode('E_HAS_RELATIONS'))
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'entity.update', id: 'vena.site', set: { parent: 'something' } }] }), errCode('E_SCHEMA'))
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'entity.create', entity: { id: 'test.nope', type: 'config', parent: 'x' } }] }), errCode('E_SCHEMA'))
  assert.throws(() => propose(dir, { ...base, ops: [{ op: 'nope' }] }), errCode('E_BAD_OP'))
  assert.throws(() => propose(dir, { ...base, ops: [] }), errCode('E_BAD_OPS'))
  assert.equal(loadState(dir).manifest.revision, rev)
})

test('optimistic CAS: stale preview and stale baseRevision are rejected; first winner stays', () => {
  const dir = copyBase('ops-cas')
  const rev0 = loadState(dir).manifest.revision
  const pA = propose(dir, { baseRevision: rev0, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.a', type: 'config' } }] })
  const pB = propose(dir, { baseRevision: rev0, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.b', type: 'config' } }] })
  const cA = commit(dir, { previewId: pA.id, baseRevision: rev0, actor: 'agent:test' })
  assert.throws(() => commit(dir, { previewId: pB.id, baseRevision: rev0, actor: 'agent:test' }), errCode('E_STALE'))
  assert.equal(readManifest(dir).revision, cA.revision)
  const st = loadState(dir)
  assert.ok(st.entities.some((e) => e.id === 'test.a'))
  assert.equal(st.entities.some((e) => e.id === 'test.b'), false)
  assert.throws(() => propose(dir, { baseRevision: rev0, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.c', type: 'config' } }] }), errCode('E_STALE'))
})

test('preview lifecycle: expiry, cancel, one-time consumption', () => {
  const dir = copyBase('ops-life')
  const rev = loadState(dir).manifest.revision
  const ops = [{ op: 'entity.create', entity: { id: 'test.life', type: 'config' } }]

  const pExp = propose(dir, { baseRevision: rev, actor: 'agent:test', ops, now: new Date('2026-12-20T00:00:00Z'), ttlMs: 1000 })
  assert.throws(() => commit(dir, { previewId: pExp.id, baseRevision: rev, actor: 'agent:test', now: new Date('2026-12-20T00:00:02Z') }), errCode('E_PREVIEW_EXPIRED'))
  assert.equal(readPreviewRecord(dir, pExp.id).state, 'expired')
  assert.equal(loadState(dir).manifest.revision, rev)

  const pCan = propose(dir, { baseRevision: rev, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.cancel', type: 'config' } }] })
  cancelPreview(dir, { previewId: pCan.id })
  assert.throws(() => commit(dir, { previewId: pCan.id, baseRevision: rev, actor: 'agent:test' }), errCode('E_PREVIEW_CANCELLED'))

  const pOne = propose(dir, { baseRevision: rev, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.once', type: 'config' } }] })
  const ok = commit(dir, { previewId: pOne.id, baseRevision: rev, actor: 'agent:test' })
  assert.throws(() => commit(dir, { previewId: pOne.id, baseRevision: rev, actor: 'agent:test' }), errCode('E_PREVIEW_CONSUMED'))
  assert.equal(readPreviewRecord(dir, pOne.id).committedRevision, ok.revision)
})

test('F-04 approval is bound to project, actor, baseRevision, preview digest and scope', () => {
  const dir = copyBase('ops-approval')
  let st = loadState(dir); const rev0 = st.manifest.revision
  const pC = propose(dir, { baseRevision: rev0, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.delete.me', type: 'config' } }] })
  const cC = commit(dir, { previewId: pC.id, baseRevision: rev0, actor: 'agent:test' })

  const pD = propose(dir, { baseRevision: cC.revision, actor: 'agent:test', ops: [{ op: 'entity.delete', id: 'test.delete.me' }] })
  assert.equal(pD.requiresApproval, true)
  assert.throws(() => commit(dir, { previewId: pD.id, baseRevision: cC.revision, actor: 'agent:test' }), errCode('E_APPROVAL_REQUIRED'))
  // wrong actor cannot consume even with a valid approval later
  const ap = approve(dir, { previewId: pD.id, approver: 'human:reviewer' })
  assert.throws(() => commit(dir, { previewId: pD.id, baseRevision: cC.revision, actor: 'agent:other', approvalId: ap.id }), errCode('E_ACTOR_MISMATCH'))
  assert.equal(loadState(dir).entities.some((e) => e.id === 'test.delete.me'), true, 'failed commit must not delete')

  // An approval for one preview cannot authorize another preview.
  const pOther = propose(dir, { baseRevision: cC.revision, actor: 'agent:test', ops: [
    { op: 'entity.create', entity: { id: 'test.d3', type: 'config' } }, { op: 'entity.delete', id: 'test.d3' },
  ] })
  assert.equal(pOther.requiresApproval, true)
  assert.throws(() => commit(dir, { previewId: pOther.id, baseRevision: cC.revision, actor: 'agent:test', approvalId: ap.id }), errCode('E_APPROVAL_MISMATCH'))

  const ok = commit(dir, { previewId: pD.id, baseRevision: cC.revision, actor: 'agent:test', approvalId: ap.id })
  st = loadState(dir)
  assert.equal(st.entities.some((e) => e.id === 'test.delete.me'), false)
  assert.equal(ok.revision, pD.predictedRevision)
})

test('F-04 failed object persistence does not pollute canonical state and the same preview can retry', () => {
  const dir = copyBase('ops-fault')
  const rev = loadState(dir).manifest.revision
  const before = readFileSync(join(dir, 'manifest.json'), 'utf8')
  const csBefore = readdirSync(join(dir, 'history', 'changesets')).length
  const p = propose(dir, { baseRevision: rev, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.fault', type: 'config' } }] })
  assert.throws(() => commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:test' }, { faultAfterObjectWrites: true }), errCode('E_INJECTED_FAULT'))
  assert.equal(readFileSync(join(dir, 'manifest.json'), 'utf8'), before)
  assert.equal(loadState(dir).manifest.revision, rev)
  assert.equal(readdirSync(join(dir, 'history', 'changesets')).length, csBefore)
  assert.equal(loadState(dir).entities.some((e) => e.id === 'test.fault'), false)
  const ok = commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:test' })
  assert.equal(loadState(dir).manifest.revision, ok.revision)
  assert.equal(loadState(dir).entities.some((e) => e.id === 'test.fault'), true)
})

test('F-04 revert appends compensation, restores business state, and does not rewrite history', () => {
  const dir = copyBase('ops-revert')
  const rev0 = loadState(dir).manifest.revision
  const p = propose(dir, { baseRevision: rev0, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'test.to.revert', type: 'config', attrs: { n: 1 } } }] })
  const c = commit(dir, { previewId: p.id, baseRevision: rev0, actor: 'agent:test' })
  const csFile = changesetPath(dir, c.changesetId)
  const beforeCs = readFileSync(csFile, 'utf8')
  const r = revert(dir, { changeSetId: c.changesetId, actor: 'agent:test' })
  assert.equal(r.revision, rev0)
  const st = loadState(dir)
  assert.equal(st.entities.some((e) => e.id === 'test.to.revert'), false)
  assert.equal(readFileSync(csFile, 'utf8'), beforeCs, 'original changeset must not be rewritten')
  const rev = readChangesetRecord(dir, r.changesetId)
  assert.equal(rev.kind, 'revert'); assert.equal(rev.reverts, c.changesetId)
  const events = readFileSync(join(dir, 'history', 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  assert.ok(events.some((e) => e.kind === 'commit' && e.changeSetId === c.changesetId))
  assert.ok(events.some((e) => e.kind === 'revert' && e.changeSetId === r.changesetId))
  assert.throws(() => revert(dir, { changeSetId: c.changesetId, actor: 'agent:test' }), errCode('E_NOT_HEAD'))
})

test('approval record carries the bound fields explicitly', () => {
  const dir = copyBase('ops-approval-record')
  const rev = loadState(dir).manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:test', ops: [{ op: 'entity.create', entity: { id: 'x.del', type: 'config' } }] })
  const c = commit(dir, { previewId: p.id, baseRevision: rev, actor: 'agent:test' })
  const p2 = propose(dir, { baseRevision: c.revision, actor: 'agent:test', ops: [{ op: 'entity.delete', id: 'x.del' }] })
  const a = approve(dir, { previewId: p2.id, approver: 'human:reviewer' })
  assert.equal(a.projectId, 'vena-a1'); assert.equal(a.actor, 'agent:test')
  assert.equal(a.baseRevision, c.revision); assert.equal(a.previewDigest, p2.previewDigest)
  assert.deepEqual(a.scope, ['x.del'])
  assert.ok(a.id.startsWith('apr_'))
})
