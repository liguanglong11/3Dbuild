// MBP A1 minimal operation loop: propose → preview → validate → commit → revert.
// The transaction lock (commit.lock) serializes commits; the preview is an
// isolated in-memory overlay which only touches canonical files on commit.
import { randomUUID } from 'node:crypto'
import { readFileSync, existsSync, unlinkSync, openSync, closeSync, writeSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  canonicalJson, canonicalizeEntityArray, canonicalizeRelationArray,
  canonicalizeConstraintArray, computeRevision, sha256HexText,
} from './canonical.mjs'
import {
  MbpError, atomicWriteFile, loadState, loadStateAtRevision,
  manifestPath, revisionPath, changesetPath, previewPath, approvalPath, readEvents, appendEvent,
  statePartHashes, stateStats, writeParts, ensureDir,
  buildShardedStorage, writeStateLayout, chooseBucketCount, putStateInCache, readManifest,
  buildIncrementalShardedStorage, writeIncrementalShardedStorage,
} from './store.mjs'
import { validateProject, validateEntity, validateRelation } from './validate.mjs'

export const DEFAULT_PREVIEW_TTL_MS = 15 * 60 * 1000
export const DEFAULT_APPROVAL_TTL_MS = 30 * 60 * 1000

function newId(prefix) { return prefix + randomUUID().replace(/-/g, '').slice(0, 24) }
function iso(d) { return (d instanceof Date ? d : new Date(d)).toISOString() }
function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x) }

function assertSafePath(path) {
  if (typeof path !== 'string' || !path) throw new MbpError('E_BAD_PATH', 'patch path must be a non-empty string')
  for (const seg of path.split('.')) {
    if (!seg || seg === '__proto__' || seg === 'prototype' || seg === 'constructor')
      throw new MbpError('E_BAD_PATH', 'unsafe patch path: ' + path)
  }
}
function setPath(obj, path, value) {
  assertSafePath(path)
  const seg = path.split('.')
  let cur = obj
  for (let i = 0; i < seg.length - 1; i++) {
    if (!isObj(cur[seg[i]])) throw new MbpError('E_BAD_PATH', `path segment is not object: ${seg.slice(0, i + 1).join('.')}`)
    cur = cur[seg[i]]
  }
  cur[seg[seg.length - 1]] = structuredClone(value)
}
function unsetPath(obj, path) {
  assertSafePath(path)
  const seg = path.split('.')
  let cur = obj
  for (let i = 0; i < seg.length - 1; i++) {
    if (!isObj(cur[seg[i]])) throw new MbpError('E_BAD_PATH', `path segment is not object: ${seg.join('.')}`)
    cur = cur[seg[i]]
  }
  delete cur[seg[seg.length - 1]]
}

/**
 * Apply a minimal semantic operation list to an isolated copy of the state.
 * Never mutates the input. Returns canonicalized arrays and a small diff.
 */
export function applyOps(state, ops) {
  if (!Array.isArray(ops) || ops.length === 0) throw new MbpError('E_BAD_OPS', 'ops must be a non-empty array')
  if (ops.length > 500) throw new MbpError('E_TOO_MANY_OPS', 'A1 limit: at most 500 operations per changeset')
  const entities = structuredClone(state.entities)
  const relations = structuredClone(state.relations)
  const constraints = structuredClone(state.constraints)
  const byId = new Map(entities.map((e) => [e.id, e]))
  const diff = { created: [], updated: [], deleted: [], relationsAdded: [], relationsRemoved: [], relationChanges: [], constraintChanges: [] }
  const find = (id) => {
    const e = byId.get(id)
    if (!e) throw new MbpError('E_NOT_FOUND', 'entity not found: ' + id)
    return e
  }
  for (const op of ops) {
    if (!isObj(op) || typeof op.op !== 'string') throw new MbpError('E_BAD_OP', 'each operation needs a string `op`')
    switch (op.op) {
      case 'entity.create': {
        if (!isObj(op.entity)) throw new MbpError('E_SCHEMA', 'entity.create requires entity object')
        const e = structuredClone(op.entity)
        if (!e.id) throw new MbpError('E_SCHEMA', 'entity.create requires entity.id')
        if (byId.has(e.id)) throw new MbpError('E_ALREADY_EXISTS', 'entity already exists: ' + e.id)
        const errs = validateEntity(e)
        if (errs.length) throw new MbpError('E_SCHEMA', 'new entity invalid: ' + errs.slice(0, 3).map((x) => x.path + ' ' + x.message).join('; '), { errors: errs })
        entities.push(e); byId.set(e.id, e); diff.created.push(e.id); break
      }
      case 'entity.update': {
        const e = find(op.id)
        for (const [p, v] of Object.entries(op.set || {})) setPath(e, p, v)
        for (const p of op.unset || []) unsetPath(e, p)
        const errs = validateEntity(e)
        if (errs.length) throw new MbpError('E_SCHEMA', `entity.update invalid for ${op.id}: ` + errs.slice(0, 3).map((x) => x.path + ' ' + x.message).join('; '), { errors: errs })
        diff.updated.push(op.id); break
      }
      case 'entity.move': {
        const e = find(op.id)
        if (!Array.isArray(op.position) || op.position.length !== 3 || !op.position.every(Number.isFinite))
          throw new MbpError('E_SCHEMA', 'entity.move requires position [x,y,z] finite numbers')
        e.transform = { ...(e.transform || {}), position: [...op.position] }
        if (op.rotationDeg !== undefined) {
          if (!Number.isFinite(op.rotationDeg)) throw new MbpError('E_SCHEMA', 'rotationDeg must be finite')
          e.transform.rotationDeg = op.rotationDeg
        }
        diff.updated.push(op.id); break
      }
      case 'entity.delete': {
        const e = find(op.id)
        const refs = relations.filter((r) => r.from === e.id || r.to === e.id)
        if (refs.length && op.cascade !== true) throw new MbpError('E_HAS_RELATIONS', `entity ${op.id} still has ${refs.length} relation(s); remove them or set cascade:true`)
        if (op.cascade === true) {
          for (const r of refs) {
            const idx = relations.indexOf(r); relations.splice(idx, 1)
            diff.relationsRemoved.push(`${r.from} ${r.kind} ${r.to}`); diff.relationChanges.push({ action: 'remove', from: r.from, kind: r.kind, to: r.to })
          }
        }
        entities.splice(entities.indexOf(e), 1); byId.delete(e.id); diff.deleted.push(e.id); break
      }
      case 'relation.add': {
        const r = { from: op.from, kind: op.kind, to: op.to }
        if (op.attrs !== undefined) r.attrs = structuredClone(op.attrs)
        const errs = validateRelation(r); if (errs.length) throw new MbpError('E_SCHEMA', 'relation invalid: ' + errs.map((x) => x.message).join('; '), { errors: errs })
        if (!byId.has(r.from) || !byId.has(r.to)) throw new MbpError('E_REF', 'relation endpoints must exist')
        if (relations.some((x) => x.from === r.from && x.kind === r.kind && x.to === r.to)) throw new MbpError('E_RELATION_EXISTS', 'relation already exists')
        relations.push(r); diff.relationsAdded.push(`${r.from} ${r.kind} ${r.to}`); diff.relationChanges.push({ action: 'add', from: r.from, kind: r.kind, to: r.to }); break
      }
      case 'relation.remove': {
        const i = relations.findIndex((x) => x.from === op.from && x.kind === op.kind && x.to === op.to)
        if (i < 0) throw new MbpError('E_NOT_FOUND', 'relation not found')
        const [r] = relations.splice(i, 1); diff.relationsRemoved.push(`${r.from} ${r.kind} ${r.to}`); diff.relationChanges.push({ action: 'remove', from: r.from, kind: r.kind, to: r.to }); break
      }
      case 'constraint.add': {
        const c = structuredClone(op.constraint)
        if (!isObj(c) || !c.id) throw new MbpError('E_SCHEMA', 'constraint.add requires constraint with id')
        if (constraints.some((x) => x.id === c.id)) throw new MbpError('E_ALREADY_EXISTS', 'constraint exists: ' + c.id)
        constraints.push(c); diff.constraintChanges.push({ action: 'add', id: c.id }); break
      }
      case 'constraint.remove': {
        const i = constraints.findIndex((x) => x.id === op.id)
        if (i < 0) throw new MbpError('E_NOT_FOUND', 'constraint not found: ' + op.id)
        constraints.splice(i, 1); diff.constraintChanges.push({ action: 'remove', id: op.id }); break
      }
      default:
        throw new MbpError('E_BAD_OP', 'unsupported operation: ' + op.op)
    }
  }
  return {
    state: {
      manifest: state.manifest,
      entities: canonicalizeEntityArray(entities),
      relations: canonicalizeRelationArray(relations),
      constraints: canonicalizeConstraintArray(constraints),
    },
    diff,
  }
}

export function stateToParts(state) {
  return { entities: state.entities, relations: state.relations, constraints: state.constraints }
}

export function candidateManifest(baseManifest, stateParts, { storage = undefined } = {}) {
  const m = { ...baseManifest, parts: statePartHashes(stateParts) }
  delete m.revision
  delete m.storage
  if (storage) m.storage = storage
  m.stats = stateStats(stateParts)
  m.revision = computeRevision(m)
  return m
}

function scopeOfOps(ops) {
  const ids = new Set()
  for (const o of ops) {
    if (['entity.create', 'entity.update', 'entity.move', 'entity.delete'].includes(o.op)) {
      if (o.op === 'entity.create') ids.add(o.entity?.id)
      else ids.add(o.id)
    } else if (['relation.add', 'relation.remove'].includes(o.op)) {
      ids.add(o.from); ids.add(o.to)
    } else if (o.op === 'constraint.add' && o.constraint?.id) ids.add('constraint:' + o.constraint.id)
  }
  return [...ids].filter(Boolean).sort()
}

export function previewDigestOf({ projectId, baseRevision, actor, intent, ops, scope }) {
  return 'sha256:' + sha256HexText(canonicalJson({ projectId, baseRevision, actor, intent, ops, scope }))
}

export function writePreviewRecord(dir, p) {
  atomicWriteFile(previewPath(dir, p.id), JSON.stringify(p, null, 2) + '\n')
}
export function readPreviewRecord(dir, id) {
  const f = previewPath(dir, id)
  if (!existsSync(f)) throw new MbpError('E_PREVIEW_NOT_FOUND', 'preview not found: ' + id)
  return JSON.parse(readFileSync(f, 'utf8'))
}
export function readChangesetRecord(dir, id) {
  const f = changesetPath(dir, id)
  if (!existsSync(f)) throw new MbpError('E_CHANGESET_NOT_FOUND', 'changeset not found: ' + id)
  return JSON.parse(readFileSync(f, 'utf8'))
}

// ---------------------------------------------------------------------------
// Locking. The lock file records the owning pid; if that process is gone, the
// lock is stale and may be removed by the next writer (needed after kill -9).
// ---------------------------------------------------------------------------
function pidAlive(pid) {
  try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' }
}
function sleepSync(ms) {
  const sab = new Int32Array(new SharedArrayBuffer(4))
  Atomics.wait(sab, 0, 0, ms)
}
function acquireLock(dir, timeoutMs = 8000) {
  ensureDir(dir)
  const file = join(dir, '.lock')
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      const fd = openSync(file, 'wx')
      try { writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }) + '\n') } finally { closeSync(fd) }
      return () => { try { unlinkSync(file) } catch {} }
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
      let info = null
      try { info = JSON.parse(readFileSync(file, 'utf8')) } catch { /* maybe a mid-write lock */ }
      if (!info || !info.pid) {
        try { info = { pid: Number(readFileSync(file, 'utf8').split(/\s+/)[0]) } } catch {}
      }
      if (info && info.pid && !pidAlive(info.pid)) {
        try { unlinkSync(file) } catch {}
        continue
      }
      if (Date.now() > deadline) throw new MbpError('E_LOCKED', 'commit lock busy: another writer is committing')
      sleepSync(10)
    }
  }
}
export function withLock(dir, fn) {
  const release = acquireLock(dir)
  try { return fn() } finally { release() }
}

// ---------------------------------------------------------------------------
// Transaction journal (runtime/tx/*.json). This is bookkeeping, not canonical
// truth. It exists so a crash between HEAD switch and history/preview updates
// can be classified and finalized (or explicitly marked UNRESOLVED).
// ---------------------------------------------------------------------------
export function txPathLocal(dir, id) { return join(txDirLocal(dir), `${id}.json`) }
function txDirLocal(dir) { return join(dir, 'runtime', 'tx') }
export function writeTxRecord(dir, tx) { atomicWriteFile(txPathLocal(dir, tx.id), JSON.stringify(tx, null, 2) + '\n') }
export function listTxRecords(dir) {
  try { return readdirSync(txDirLocal(dir)).filter((n) => n.endsWith('.json')).sort().map((n) => JSON.parse(readFileSync(join(txDirLocal(dir), n), 'utf8'))) } catch (e) { if (e.code === 'ENOENT') return []; throw e }
}

/**
 * Finish post-HEAD bookkeeping for a transaction whose manifest switch succeeded.
 * Never throws: a failure is a pending recovery warning (caller remains successful
 * with committed=true). Idempotent: only appends an event if it is not present.
 */
export function finalizeCommittedTx(dir, tx, options = {}) {
  const warnings = []
  try {
    const f = changesetPath(dir, tx.changeSet.id)
    if (!existsSync(f)) atomicWriteFile(f, JSON.stringify(tx.changeSet, null, 2) + '\n')
  } catch (e) { warnings.push('changeset: ' + (e.code || e.message)) }
  try {
    if (options.failEvent) throw Object.assign(new Error('injected event failure'), { code: 'E_INJECTED_EVENT' })
    const evs = readEvents(dir)
    if (!evs.some((e) => e.changeSetId === tx.changeSet.id)) appendEvent(dir, { ...tx.event, seq: evs.length })
  } catch (e) { warnings.push('event: ' + (e.code || e.message)) }
  try {
    if (tx.previewId) {
      const p = readPreviewRecord(dir, tx.previewId)
      if (p.state !== 'consumed' || p.changeSetId !== tx.changeSet.id || p.committedRevision !== tx.targetRevision) {
        p.state = 'consumed'; p.consumedAt = tx.at; p.changeSetId = tx.changeSet.id; p.committedRevision = tx.targetRevision
        writePreviewRecord(dir, p)
      }
    }
  } catch (e) { warnings.push('preview: ' + (e.code || e.message)) }
  if (warnings.length === 0) {
    try { tx.state = 'committed'; tx.completedAt = tx.at; delete tx.lastWarnings; writeTxRecord(dir, tx) } catch (e) { warnings.push('tx: ' + (e.code || e.message)) }
  } else {
    try { tx.lastWarnings = warnings; tx.lastAttemptAt = new Date().toISOString(); writeTxRecord(dir, tx) } catch {}
  }
  return warnings
}

/**
 * Resolve pending (prepared) transactions. MUST be called while holding the lock.
 * - HEAD == targetRevision -> the switch succeeded: finalize bookkeeping (idempotent)
 * - HEAD == baseRevision   -> the switch did not happen: mark aborted (no data change)
 * - anything else          -> UNRESOLVED: do not guess, do not overwrite.
 */
export function recoverPendingLocked(dir, { now = new Date() } = {}) {
  const results = []
  const at = iso(now)
  for (const tx of listTxRecords(dir)) {
    if (tx.state !== 'prepared') continue
    let manifest = null
    try { manifest = readManifest(dir) } catch (e) {
      tx.state = 'unresolved'; tx.unresolvedAt = at; tx.unresolvedReason = 'manifest unreadable: ' + (e.code || e.message)
      try { writeTxRecord(dir, tx) } catch {}
      results.push({ txId: tx.id, decision: 'unresolved', reason: tx.unresolvedReason }); continue
    }
    if (tx.targetRevision === tx.baseRevision) {
      tx.state = 'unresolved'; tx.unresolvedAt = at; tx.unresolvedReason = 'targetRevision equals baseRevision (ambiguous)'
      try { writeTxRecord(dir, tx) } catch {}
      results.push({ txId: tx.id, decision: 'unresolved', reason: tx.unresolvedReason }); continue
    }
    if (manifest.revision === tx.targetRevision) {
      const warnings = finalizeCommittedTx(dir, tx)
      results.push({ txId: tx.id, decision: warnings.length ? 'still_pending' : 'commit_recovered', warnings })
    } else if (manifest.revision === tx.baseRevision) {
      tx.state = 'aborted'; tx.abortedAt = at; tx.abortReason = 'manifest still at baseRevision (switch did not happen)'
      try { writeTxRecord(dir, tx) } catch {}
      results.push({ txId: tx.id, decision: 'aborted' })
    } else {
      tx.state = 'unresolved'; tx.unresolvedAt = at; tx.unresolvedReason = `manifest revision ${manifest.revision} is neither base nor target`
      try { writeTxRecord(dir, tx) } catch {}
      results.push({ txId: tx.id, decision: 'unresolved', reason: tx.unresolvedReason })
    }
  }
  return results
}

export function recoverPending(dir, opts = {}) {
  return withLock(dir, () => recoverPendingLocked(dir, opts))
}

function assertNoUnresolvedTx(dir) {
  const bad = listTxRecords(dir).filter((t) => t.state === 'unresolved')
  if (bad.length) throw new MbpError('E_TX_UNRESOLVED', 'unresolved transaction(s) require investigation: ' + bad.map((t) => t.id).join(', '))
}


function doCrash(options, stage) {
  if (options?.crashAt === stage) process.kill(process.pid, 'SIGKILL')
}

/**
 * Propose: validate in overlay, persist only a preview (under runtime/previews).
 * No canonical file is written. A preview is state 'open' while awaiting an
 * optional approval; approve() transitions open -> approved; commit() consumes it.
 */
export function propose(dir, { baseRevision, ops, actor, intent = '', now = new Date(), ttlMs = DEFAULT_PREVIEW_TTL_MS }) {
  if (!baseRevision) throw new MbpError('E_BAD_REQUEST', 'baseRevision is required')
  if (!actor) throw new MbpError('E_BAD_REQUEST', 'actor is required')
  const state = loadState(dir)
  if (state.manifest.revision !== baseRevision) {
    throw new MbpError('E_STALE', `baseRevision is stale: expected ${state.manifest.revision}, got ${baseRevision}`)
  }
  const { state: next, diff } = applyOps(state, ops)
  const manifest = candidateManifest(state.manifest, stateToParts(next))
  const v = validateProject({ manifest, ...stateToParts(next) })
  if (!v.ok) throw new MbpError('E_VALIDATION', 'preview validation failed: ' + v.message, v)
  const scope = scopeOfOps(ops)
  const preview = {
    id: newId('pv_'), projectId: state.manifest.projectId, baseRevision, actor, intent,
    ops: structuredClone(ops), scope, previewDigest: previewDigestOf({ projectId: state.manifest.projectId, baseRevision, actor, intent, ops, scope }),
    requiresApproval: ops.some((o) => o.op === 'entity.delete') || ops.length > 100,
    approvalReason: ops.some((o) => o.op === 'entity.delete') ? 'entity.delete' : (ops.length > 100 ? 'bulk>100' : null),
    createdAt: iso(now), expiresAt: iso(new Date(new Date(now).getTime() + ttlMs)),
    state: 'open', predictedRevision: manifest.revision, diff,
    nextStats: stateStats(stateToParts(next)),
  }
  writePreviewRecord(dir, preview)
  return preview
}

function assertPreviewOpen(p) {
  if (p.state === 'consumed') throw new MbpError('E_PREVIEW_CONSUMED', 'preview already consumed')
  if (p.state === 'cancelled') throw new MbpError('E_PREVIEW_CANCELLED', 'preview was cancelled')
  if (p.state === 'expired') throw new MbpError('E_PREVIEW_EXPIRED', 'preview is marked expired')
}

export function cancelPreview(dir, { previewId, now = new Date() }) {
  return withLock(dir, () => {
    recoverPendingLocked(dir, { now })
    assertNoUnresolvedTx(dir)
    const p = readPreviewRecord(dir, previewId)
    if (['consumed', 'cancelled', 'expired'].includes(p.state)) throw new MbpError('E_PREVIEW_STATE', `preview is ${p.state}, cannot cancel`)
    p.state = 'cancelled'; p.cancelledAt = iso(now)
    writePreviewRecord(dir, p)
    return p
  })
}

/** Approve a preview: under the commit lock, open -> approved, one approval only. */
export function approve(dir, { previewId, approver, now = new Date(), ttlMs = DEFAULT_APPROVAL_TTL_MS }) {
  return withLock(dir, () => {
    recoverPendingLocked(dir, { now })
    assertNoUnresolvedTx(dir)
    const p = readPreviewRecord(dir, previewId)
    if (p.state !== 'open') throw new MbpError('E_PREVIEW_STATE', `preview is ${p.state}, cannot approve`)
    if (!p.requiresApproval) throw new MbpError('E_APPROVAL_NOT_REQUIRED', 'this preview does not need approval')
    if (new Date(now) > new Date(p.expiresAt)) {
      p.state = 'expired'; writePreviewRecord(dir, p)
      throw new MbpError('E_PREVIEW_EXPIRED', 'preview expired')
    }
    if (!approver) throw new MbpError('E_BAD_REQUEST', 'approver identity is required')
    const a = {
      id: newId('apr_'), previewId, projectId: p.projectId, actor: p.actor, baseRevision: p.baseRevision,
      previewDigest: p.previewDigest, scope: p.scope, approver,
      approvedAt: iso(now), expiresAt: iso(new Date(new Date(now).getTime() + ttlMs)),
    }
    atomicWriteFile(approvalPath(dir, a.id), JSON.stringify(a, null, 2) + '\n')
    p.state = 'approved'; p.approvalId = a.id; p.approvedAt = iso(now)
    writePreviewRecord(dir, p)
    return a
  })
}

function verifyApproval(dir, p, approvalId, now) {
  if (!approvalId) throw new MbpError('E_APPROVAL_REQUIRED', 'this preview requires an approvalId')
  const f = approvalPath(dir, approvalId)
  if (!existsSync(f)) throw new MbpError('E_APPROVAL_REQUIRED', 'approval not found: ' + approvalId)
  const a = JSON.parse(readFileSync(f, 'utf8'))
  if (a.previewId !== p.id) throw new MbpError('E_APPROVAL_MISMATCH', 'approval binding mismatch: previewId')
  const fields = ['projectId', 'actor', 'baseRevision', 'previewDigest']
  for (const k of fields) if (a[k] !== p[k]) throw new MbpError('E_APPROVAL_MISMATCH', `approval binding mismatch: ${k}`)
  if (canonicalJson(a.scope) !== canonicalJson(p.scope)) throw new MbpError('E_APPROVAL_MISMATCH', 'approval scope mismatch')
  if (new Date(now) > new Date(a.expiresAt)) throw new MbpError('E_APPROVAL_EXPIRED', 'approval expired')
  return a
}

/**
 * Commit a preview. Under one directory lock: validate, journal (prepared), write
 * immutable content objects, atomically switch manifest.json (HEAD), then finalize.
 * If anything fails before the switch, the journal is marked aborted and canonical
 * state is untouched. After the switch we return success even if post-commit
 * bookkeeping is pending; recoverPending() will finish it (never a thrown error
 * for a commit that actually happened).
 */
export function commit(dir, { previewId, baseRevision, actor, approvalId = null, now = new Date() }, options = {}) {
  return withLock(dir, () => {
    recoverPendingLocked(dir, { now })
    assertNoUnresolvedTx(dir)
    const p = readPreviewRecord(dir, previewId)
    assertPreviewOpen(p)
    if (new Date(now) > new Date(p.expiresAt)) {
      p.state = 'expired'; writePreviewRecord(dir, p)
      throw new MbpError('E_PREVIEW_EXPIRED', 'preview expired')
    }
    if (p.actor !== actor) throw new MbpError('E_ACTOR_MISMATCH', `preview actor is ${p.actor}`)
    if (baseRevision !== p.baseRevision) throw new MbpError('E_STALE', 'commit baseRevision does not match preview baseRevision')
    const digest = previewDigestOf(p)
    if (digest !== p.previewDigest) throw new MbpError('E_PREVIEW_DIGEST', 'preview digest mismatch (record was modified)')
    const state = loadState(dir)
    if (state.manifest.revision !== baseRevision) throw new MbpError('E_STALE', 'baseRevision is stale at commit time')
    if (state.manifest.projectId !== p.projectId) throw new MbpError('E_PROJECT_MISMATCH', 'preview projectId does not match store')

    let approval = null
    if (p.requiresApproval) {
      approval = verifyApproval(dir, p, approvalId, now)
      if (p.state !== 'approved' || p.approvalId !== approval.id) throw new MbpError('E_PREVIEW_STATE', 'preview must be approved before commit')
    } else if (p.state !== 'open') {
      throw new MbpError('E_PREVIEW_STATE', `preview is ${p.state}, cannot commit`)
    }

    const { state: next, diff } = applyOps(state, p.ops)
    const nextParts = stateToParts(next)
    const manifest = candidateManifest(state.manifest, nextParts)
    if (manifest.revision !== p.predictedRevision) throw new MbpError('E_PREVIEW_STALE', 'predicted revision differs; re-propose')
    if (manifest.revision === state.manifest.revision) throw new MbpError('E_NO_CHANGE', 'operations produce no canonical change')
    const v = validateProject({ manifest, ...nextParts })
    if (!v.ok) throw new MbpError('E_VALIDATION', 'commit validation failed: ' + v.message, v)

    let storageBuilt
    if (state.manifest.storage) {
      storageBuilt = buildIncrementalShardedStorage(state.manifest, nextParts, diff)
      manifest.storage = storageBuilt.storage
    }

    const changesetId = newId('cs_')
    const txId = newId('tx_')
    const at = iso(now)
    manifest.meta = { ...manifest.meta, lastChangeSetId: changesetId, lastChangeAt: at, updatedAt: at }
    const changeset = {
      id: changesetId, projectId: manifest.projectId, kind: 'change', status: 'committed',
      intent: p.intent, actor, createdAt: at, baseRevision, revision: manifest.revision,
      template: p.ops, ops: p.ops, changed: diff, scope: p.scope, previewId, previewDigest: p.previewDigest,
      approvalId: approval?.id || null, approver: approval?.approver || null, sourceRevision: state.manifest.revision,
    }
    const event = { at, kind: 'commit', actor, changeSetId: changesetId, revision: manifest.revision, parentRevision: baseRevision, intent: p.intent }
    const tx = {
      id: txId, kind: 'commit', state: 'prepared', at, createdAt: at, baseRevision, targetRevision: manifest.revision,
      changeSetId: changesetId, previewId, changeSet: changeset, event, actor,
    }
    let switched = false
    try {
      writeTxRecord(dir, tx)
      if (state.manifest.storage) writeIncrementalShardedStorage(dir, storageBuilt)
      else writeStateLayout(dir, nextParts, { layout: 'single' })
      if (options.faultAfterObjectWrites) throw new MbpError('E_INJECTED_FAULT', 'injected fault after canonical object writes')
      doCrash(options, 'afterObjectWrites')
      atomicWriteFile(revisionPath(dir, manifest.revision), JSON.stringify(manifest, null, 2) + '\n')
      doCrash(options, 'beforeManifestSwitch')
      atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
      switched = true
    } catch (e) {
      if (!switched) {
        try { tx.state = 'aborted'; tx.abortedAt = iso(new Date()); tx.abortReason = e.code || e.message; writeTxRecord(dir, tx) } catch {}
      }
      throw e
    }
    doCrash(options, 'afterManifestSwitch')
    putStateInCache(dir, { ...next, manifest })
    const warnings = finalizeCommittedTx(dir, tx, { failEvent: options.faultFinalizeEvent === true })
    return { ok: true, committed: true, revision: manifest.revision, changesetId, previewId, changed: diff, requiresApproval: p.requiresApproval, approvalId: approval?.id || null, scope: p.scope, warnings, recoveryPending: warnings.length > 0 }
  })
}

/**
 * A1 revert: only the current HEAD change can be reverted; append a compensation
 * changeset. Uses the same journal/result semantics as commit. The old changeset,
 * revision snapshots and historical events are never rewritten.
 */
export function revert(dir, { changeSetId, actor, now = new Date(), intent = '' }, options = {}) {
  return withLock(dir, () => {
    recoverPendingLocked(dir, { now })
    assertNoUnresolvedTx(dir)
    const cs = readChangesetRecord(dir, changeSetId)
    if (cs.kind === 'revert') throw new MbpError('E_NOT_REVERTIBLE', 'A1 cannot revert a revert changeset')
    if (cs.projectId !== readManifestProject(dir)) throw new MbpError('E_PROJECT_MISMATCH', 'changeset belongs to another project')
    const state = loadState(dir)
    if (state.manifest.meta?.lastChangeSetId !== changeSetId) throw new MbpError('E_NOT_HEAD', 'A1 revert supports only the current HEAD change set')
    if (state.manifest.revision !== cs.revision) throw new MbpError('E_CORRUPT', 'HEAD revision differs from changeset recorded revision')
    const target = loadStateAtRevision(dir, cs.baseRevision)
    const targetParts = stateToParts(target)
    const manifest = { ...target.manifest }
    manifest.meta = { ...(manifest.meta || {}) }
    manifest.storage = state.manifest.storage ? buildShardedStorage(targetParts, state.manifest.storage.bucketCount).storage : undefined
    if (!state.manifest.storage) delete manifest.storage
    const at = iso(now)
    const rid = newId('cs_')
    const txId = newId('tx_')
    manifest.meta = { ...manifest.meta, lastChangeSetId: rid, lastChangeAt: at, updatedAt: at }
    if (computeRevision(manifest) !== target.manifest.revision) throw new MbpError('E_REVISION', 'revert manifest revision mismatch')
    const rec = {
      id: rid, projectId: manifest.projectId, kind: 'revert', status: 'committed',
      intent: intent || `revert ${changeSetId}`, actor, createdAt: at, baseRevision: state.manifest.revision,
      revision: target.manifest.revision, ops: [], reverts: changeSetId, restoredFrom: cs.baseRevision,
    }
    const event = { at, kind: 'revert', actor, changeSetId: rid, reverts: changeSetId, revision: manifest.revision, parentRevision: state.manifest.revision, intent: rec.intent }
    const tx = { id: txId, kind: 'revert', state: 'prepared', at, createdAt: at, baseRevision: state.manifest.revision, targetRevision: manifest.revision, changeSetId: rid, previewId: null, changeSet: rec, event, actor }
    let switched = false
    try {
      writeTxRecord(dir, tx)
      writeStateLayout(dir, targetParts, { layout: state.manifest.storage ? 'sharded' : 'single', built: state.manifest.storage ? buildShardedStorage(targetParts, state.manifest.storage.bucketCount) : undefined })
      doCrash(options, 'afterObjectWrites')
      atomicWriteFile(revisionPath(dir, manifest.revision), JSON.stringify(manifest, null, 2) + '\n')
      doCrash(options, 'beforeManifestSwitch')
      atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
      switched = true
    } catch (e) {
      if (!switched) {
        try { tx.state = 'aborted'; tx.abortedAt = iso(new Date()); tx.abortReason = e.code || e.message; writeTxRecord(dir, tx) } catch {}
      }
      throw e
    }
    doCrash(options, 'afterManifestSwitch')
    putStateInCache(dir, { ...target, manifest })
    const warnings = finalizeCommittedTx(dir, tx, { failEvent: options.faultFinalizeEvent === true })
    return { ok: true, committed: true, revision: manifest.revision, changesetId: rid, reverts: changeSetId, warnings, recoveryPending: warnings.length > 0 }
  })
}

/**
 * One-shot physical layout upgrade: single-part (A1) -> sharded. Content revision
 * is identical because sharding is not part of revisionInput. Old single parts
 * and old revision snapshots remain readable. Idempotent when already sharded.
 */
export function upgradeStorage(dir, { bucketCount = undefined, actor = 'system:storage-upgrade', now = new Date() } = {}) {
  return withLock(dir, () => {
    recoverPendingLocked(dir, { now })
    const state = loadState(dir)
    if (state.manifest.storage) return { ok: true, alreadySharded: true, revision: state.manifest.revision }
    const parts = stateToParts(state)
    const n = bucketCount ?? chooseBucketCount(state.entities.length)
    const { storage } = buildShardedStorage(parts, n)
    writeStateLayout(dir, parts, { layout: 'sharded', bucketCount: n })
    const manifest = { ...state.manifest, storage }
    manifest.meta = { ...state.manifest.meta, canonicalization: 'mbp-canon/0.1', storageUpgradedAt: iso(now) }
    if (computeRevision(manifest) !== state.manifest.revision) throw new MbpError('E_REVISION', 'storage upgrade changed revision')
    atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
    appendEvent(dir, { seq: readEvents(dir).length, at: iso(now), kind: 'storage_migration', actor, changeSetId: null, revision: manifest.revision, parentRevision: manifest.revision, intent: `single -> ${storage.layout} (${storage.bucketCount} buckets)` })
    putStateInCache(dir, { ...state, manifest })
    return { ok: true, revision: manifest.revision, bucketCount: n, storage }
  })
}

/** Maintenance-only: re-shard the current content (SPLIT/MERGE buckets). Revision is unchanged. */
export function repartitionStorage(dir, { bucketCount, actor = 'system:storage-repartition', now = new Date() } = {}) {
  return withLock(dir, () => {
    recoverPendingLocked(dir, { now })
    const state = loadState(dir)
    if (!state.manifest.storage) throw new MbpError('E_NOT_SHARDED', 'repartition requires sharded storage')
    const old = state.manifest.storage.bucketCount
    if (!Number.isInteger(bucketCount) || bucketCount < 1 || bucketCount > 1024 || (bucketCount & (bucketCount - 1))) throw new MbpError('E_STORAGE', 'bucketCount must be a power of two in 1..1024')
    if (bucketCount === old) return { ok: true, noop: true, revision: state.manifest.revision, bucketCount }
    const parts = stateToParts(state)
    const built = buildShardedStorage(parts, bucketCount)
    writeStateLayout(dir, parts, { layout: 'sharded', built })
    const manifest = { ...state.manifest, storage: built.storage }
    manifest.meta = { ...state.manifest.meta, storageRepartitionedAt: iso(now) }
    if (computeRevision(manifest) !== state.manifest.revision) throw new MbpError('E_REVISION', 'repartition changed revision')
    atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
    appendEvent(dir, { seq: readEvents(dir).length, at: iso(now), kind: 'storage_repartition', actor, changeSetId: null, revision: manifest.revision, parentRevision: manifest.revision, intent: `bucketCount ${old} -> ${bucketCount}` })
    putStateInCache(dir, { ...state, manifest })
    return { ok: true, revision: manifest.revision, oldBucketCount: old, bucketCount }
  })
}

function readManifestProject(dir) {
  return JSON.parse(readFileSync(manifestPath(dir), 'utf8')).projectId
}
