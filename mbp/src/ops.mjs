// MBP A1 minimal operation loop: propose → preview → validate → commit → revert.
// The transaction lock (commit.lock) serializes commits; the preview is an
// isolated in-memory overlay which only touches canonical files on commit.
import { randomUUID } from 'node:crypto'
import { readFileSync, existsSync, unlinkSync, openSync, closeSync, writeSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  canonicalJson, canonicalizeEntityArray, canonicalizeRelationArray,
  canonicalizeConstraintArray, computeRevision, sha256HexText,
} from './canonical.mjs'
import {
  MbpError, atomicWriteFile, loadState, loadStateAtRevision,
  manifestPath, revisionPath, changesetPath, previewPath, approvalPath, readEvents, appendEvent,
  statePartHashes, stateStats, writeParts, ensureDir,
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
  const diff = { created: [], updated: [], deleted: [], relationsAdded: [], relationsRemoved: [] }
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
            diff.relationsRemoved.push(`${r.from} ${r.kind} ${r.to}`)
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
        relations.push(r); diff.relationsAdded.push(`${r.from} ${r.kind} ${r.to}`); break
      }
      case 'relation.remove': {
        const i = relations.findIndex((x) => x.from === op.from && x.kind === op.kind && x.to === op.to)
        if (i < 0) throw new MbpError('E_NOT_FOUND', 'relation not found')
        const [r] = relations.splice(i, 1); diff.relationsRemoved.push(`${r.from} ${r.kind} ${r.to}`); break
      }
      case 'constraint.add': {
        const c = structuredClone(op.constraint)
        if (!isObj(c) || !c.id) throw new MbpError('E_SCHEMA', 'constraint.add requires constraint with id')
        if (constraints.some((x) => x.id === c.id)) throw new MbpError('E_ALREADY_EXISTS', 'constraint exists: ' + c.id)
        constraints.push(c); break
      }
      case 'constraint.remove': {
        const i = constraints.findIndex((x) => x.id === op.id)
        if (i < 0) throw new MbpError('E_NOT_FOUND', 'constraint not found: ' + op.id)
        constraints.splice(i, 1); break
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

export function candidateManifest(baseManifest, stateParts) {
  const m = { ...baseManifest, parts: statePartHashes(stateParts) }
  delete m.revision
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

function acquireLock(dir, timeoutMs = 8000) {
  ensureDir(dir)
  const file = join(dir, '.lock')
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      const fd = openSync(file, 'wx')
      try { writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`) } finally { closeSync(fd) }
      return () => { try { unlinkSync(file) } catch {} }
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
      if (Date.now() > deadline) throw new MbpError('E_LOCKED', 'commit lock busy: another writer is committing')
      // short synchronous sleep (10 ms) without a dependency
      const sab = new Int32Array(new SharedArrayBuffer(4))
      Atomics.wait(sab, 0, 0, 10)
    }
  }
}
export function withLock(dir, fn) {
  const release = acquireLock(dir)
  try { return fn() } finally { release() }
}

/**
 * Propose: validate in overlay, persist only a preview (under runtime/previews).
 * No canonical file is written.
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

export function cancelPreview(dir, { previewId, now = new Date() }) {
  const p = readPreviewRecord(dir, previewId)
  if (p.state !== 'open') throw new MbpError('E_PREVIEW_STATE', `preview is ${p.state}, cannot cancel`)
  p.state = 'cancelled'; p.cancelledAt = iso(now)
  writePreviewRecord(dir, p)
  return p
}

/** Approve a preview: approval is bound to previewDigest + all identity fields. */
export function approve(dir, { previewId, approver, now = new Date(), ttlMs = DEFAULT_APPROVAL_TTL_MS }) {
  const p = readPreviewRecord(dir, previewId)
  if (p.state !== 'open') throw new MbpError('E_PREVIEW_STATE', `preview is ${p.state}`)
  if (new Date(now) > new Date(p.expiresAt)) throw new MbpError('E_PREVIEW_EXPIRED', 'preview expired')
  if (!approver) throw new MbpError('E_BAD_REQUEST', 'approver identity is required')
  const a = {
    id: newId('apr_'), previewId, projectId: p.projectId, actor: p.actor, baseRevision: p.baseRevision,
    previewDigest: p.previewDigest, scope: p.scope, approver,
    approvedAt: iso(now), expiresAt: iso(new Date(new Date(now).getTime() + ttlMs)),
  }
  atomicWriteFile(approvalPath(dir, a.id), JSON.stringify(a, null, 2) + '\n')
  return a
}

function verifyApproval(dir, p, approvalId, now) {
  if (!approvalId) throw new MbpError('E_APPROVAL_REQUIRED', 'this preview requires an approvalId')
  const f = approvalPath(dir, approvalId)
  if (!existsSync(f)) throw new MbpError('E_APPROVAL_REQUIRED', 'approval not found: ' + approvalId)
  const a = JSON.parse(readFileSync(f, 'utf8'))
  if (a.previewId !== p.id) throw new MbpError('E_APPROVAL_MISMATCH', 'approval binding mismatch: previewId')
  const fields = ['projectId', 'actor', 'baseRevision', 'previewDigest']
  for (const k of fields) {
    if (a[k] !== p[k]) throw new MbpError('E_APPROVAL_MISMATCH', `approval binding mismatch: ${k}`)
  }
  if (canonicalJson(a.scope) !== canonicalJson(p.scope)) throw new MbpError('E_APPROVAL_MISMATCH', 'approval scope mismatch')
  if (new Date(now) > new Date(a.expiresAt)) throw new MbpError('E_APPROVAL_EXPIRED', 'approval expired')
  return a
}

/**
 * Commit a preview. Synchronous; uses a directory lock; atomic HEAD via manifest rename.
 * `faultAfterObjectWrites` is a test-only fault injection to prove canonical state
 * is untouched when persistence fails before the manifest switch.
 */
export function commit(dir, { previewId, baseRevision, actor, approvalId = null, now = new Date() }, options = {}) {
  return withLock(dir, () => {
    const p = readPreviewRecord(dir, previewId)
    if (p.state === 'consumed') throw new MbpError('E_PREVIEW_CONSUMED', 'preview already consumed')
    if (p.state === 'cancelled') throw new MbpError('E_PREVIEW_CANCELLED', 'preview was cancelled')
    if (p.state === 'expired') throw new MbpError('E_PREVIEW_EXPIRED', 'preview is marked expired')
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
    if (p.requiresApproval) approval = verifyApproval(dir, p, approvalId, now)

    const { state: next, diff } = applyOps(state, p.ops)
    const manifest = candidateManifest(state.manifest, stateToParts(next))
    if (manifest.revision !== p.predictedRevision) throw new MbpError('E_PREVIEW_STALE', 'predicted revision differs; re-propose')
    const v = validateProject({ manifest, ...stateToParts(next) })
    if (!v.ok) throw new MbpError('E_VALIDATION', 'commit validation failed: ' + v.message, v)

    const changesetId = newId('cs_')
    const at = iso(now)
    manifest.meta = { ...manifest.meta, lastChangeSetId: changesetId, lastChangeAt: at, updatedAt: at }
    // New immutable objects first. If anything fails here the manifest still points at old state.
    writeParts(dir, stateToParts(next))
    if (options.faultAfterObjectWrites) throw new MbpError('E_INJECTED_FAULT', 'injected fault after canonical object writes')
    atomicWriteFile(revisionPath(dir, manifest.revision), JSON.stringify(manifest, null, 2) + '\n')
    const changeset = {
      id: changesetId, projectId: manifest.projectId, kind: 'change', status: 'committed',
      intent: p.intent, actor, createdAt: at, baseRevision, revision: manifest.revision,
      template: p.ops, ops: p.ops, changed: diff, scope: p.scope, previewId, previewDigest: p.previewDigest,
      approvalId: approval?.id || null, approver: approval?.approver || null,
      sourceRevision: state.manifest.revision,
    }
    atomicWriteFile(changesetPath(dir, changesetId), JSON.stringify(changeset, null, 2) + '\n')
    // ---- atomic HEAD switch ----
    atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
    // Post-commit bookkeeping must not turn a committed HEAD into a thrown error.
    // (The changeset file was written before the manifest switch and is the durable audit source.)
    try { appendEvent(dir, { seq: readEvents(dir).length, at, kind: 'commit', actor, changeSetId: changesetId, revision: manifest.revision, parentRevision: baseRevision, intent: p.intent }) } catch { /* best effort; changeset remains */ }
    p.state = 'consumed'; p.consumedAt = at; p.changeSetId = changesetId; p.committedRevision = manifest.revision
    try { writePreviewRecord(dir, p) } catch { /* retry after a successful HEAD switch becomes E_STALE, never a duplicate commit */ }
    return { ok: true, revision: manifest.revision, changesetId, previewId, changed: diff, requiresApproval: p.requiresApproval, approvalId: approval?.id || null, scope: p.scope }
  })
}

/** A1 revert: only the current HEAD change can be reverted; append a compensation changeset. */
export function revert(dir, { changeSetId, actor, now = new Date(), intent = '' }) {
  return withLock(dir, () => {
    const cs = readChangesetRecord(dir, changeSetId)
    if (cs.kind === 'revert') throw new MbpError('E_NOT_REVERTIBLE', 'A1 cannot revert a revert changeset')
    if (cs.projectId !== readManifestProject(dir)) throw new MbpError('E_PROJECT_MISMATCH', 'changeset belongs to another project')
    const state = loadState(dir)
    if (state.manifest.meta?.lastChangeSetId !== changeSetId) throw new MbpError('E_NOT_HEAD', 'A1 revert supports only the current HEAD change set')
    if (state.manifest.revision !== cs.revision) throw new MbpError('E_CORRUPT', 'HEAD revision differs from changeset recorded revision')
    const target = loadStateAtRevision(dir, cs.baseRevision)
    const manifest = { ...target.manifest }
    const at = iso(now)
    const rid = newId('cs_')
    manifest.meta = { ...(manifest.meta || {}), lastChangeSetId: rid, lastChangeAt: at, updatedAt: at }
    // Compensation changeset points at restored content; previous files & changesets are untouched.
    const rec = {
      id: rid, projectId: manifest.projectId, kind: 'revert', status: 'committed',
      intent: intent || `revert ${changeSetId}`, actor, createdAt: at, baseRevision: state.manifest.revision,
      revision: target.manifest.revision, ops: [], reverts: changeSetId, restoredFrom: cs.baseRevision,
    }
    atomicWriteFile(changesetPath(dir, rid), JSON.stringify(rec, null, 2) + '\n')
    atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
    appendEvent(dir, { seq: readEvents(dir).length, at, kind: 'revert', actor, changeSetId: rid, reverts: changeSetId, revision: manifest.revision, parentRevision: state.manifest.revision, intent: rec.intent })
    return { ok: true, revision: manifest.revision, changesetId: rid, reverts: changeSetId }
  })
}

function readManifestProject(dir) {
  return JSON.parse(readFileSync(manifestPath(dir), 'utf8')).projectId
}
