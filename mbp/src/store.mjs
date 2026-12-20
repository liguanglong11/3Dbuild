// Low-level MBP A1 store: canonical parts are content addressed; manifest.json
// is the single atomic head pointer. A manifest's `revision` is the content hash
// defined in canonical.mjs — it is NOT a commit id.
import {
  readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, openSync, closeSync,
  fsyncSync, readdirSync, statSync, rmSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'
import {
  canonicalJson, canonicalizeEntityArray, canonicalizeRelationArray,
  canonicalizeConstraintArray, partHash, computeRevision,
} from './canonical.mjs'
import { validateManifest, validateProject, validateSchema, SCHEMAS } from './validate.mjs'

export class MbpError extends Error {
  constructor(code, message, details = null) {
    super(message)
    this.name = 'MbpError'
    this.code = code
    this.details = details
  }
}

export const KINDS = ['entities', 'relations', 'constraints']
const PART_TO_KIND = { entities: 'entities', relations: 'relations', constraints: 'constraints' }

export function emptyState(manifest) {
  return { manifest, entities: [], relations: [], constraints: [] }
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true })
}
export function fsyncDirectory(dir) {
  try {
    const fd = openSync(dir, 'r'); fsyncSync(fd); closeSync(fd)
  } catch { /* directory fsync is best effort on some platforms */ }
}

/** Write to <file>.tmp-xxx, fsync, then atomic rename in same directory. */
export function atomicWriteFile(file, data) {
  ensureDir(dirname(file))
  const tmp = `${file}.tmp-${process.pid}-${randomBytes(4).toString('hex')}`
  const fd = openSync(tmp, 'w')
  try {
    writeFileSync(fd, data)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(tmp, file)
  fsyncDirectory(dirname(file))
}

export function partPath(dir, kind, hash) {
  const hex = hash.replace(/^sha256:/, '')
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('bad part hash')
  return join(dir, 'objects', kind, hex + '.jsonl')
}
export function assetPath(dir, sha256) {
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error('bad asset sha256')
  return join(dir, 'assets', 'blobs', sha256)
}
export function revisionPath(dir, revision) {
  return join(dir, 'revisions', `${revision}.json`)
}
export function manifestPath(dir) { return join(dir, 'manifest.json') }
export function changesetPath(dir, id) { return join(dir, 'history', 'changesets', `${id}.json`) }
export function previewPath(dir, id) { return join(dir, 'runtime', 'previews', `${id}.json`) }
export function approvalPath(dir, id) { return join(dir, 'runtime', 'approvals', `${id}.json`) }
export function l0Path(dir) { return join(dir, 'derived', 'l0.json') }
export function eventsPath(dir) { return join(dir, 'history', 'events.jsonl') }

export function parseJsonl(text) {
  if (!text.trim()) return []
  const out = []
  for (const [i, line] of text.split('\n').entries()) {
    if (!line.trim()) continue
    try { out.push(JSON.parse(line)) } catch (e) {
      throw new MbpError('E_CORRUPT', `invalid JSONL at line ${i + 1}: ${e.message}`)
    }
  }
  return out
}

/** Canonical JSONL: sorted records, canonical key order, LF, final newline or empty. */
export function serializeJsonl(records) {
  return records.length ? records.map((r) => canonicalJson(r)).join('\n') + '\n' : ''
}

export function canonicalStateParts({ entities, relations, constraints }) {
  return {
    entities: canonicalizeEntityArray(entities),
    relations: canonicalizeRelationArray(relations),
    constraints: canonicalizeConstraintArray(constraints),
  }
}

export function statePartHashes(parts) {
  return {
    entities: partHash(parts.entities),
    relations: partHash(parts.relations),
    constraints: partHash(parts.constraints),
  }
}

export function stateStats(parts) {
  const byType = {}
  for (const e of parts.entities) byType[e.type] = (byType[e.type] || 0) + 1
  const byTypeSorted = Object.fromEntries(Object.keys(byType).sort().map((k) => [k, byType[k]]))
  return {
    entities: parts.entities.length,
    relations: parts.relations.length,
    constraints: parts.constraints.length,
    byType: byTypeSorted,
  }
}

/** Build a manifest (and revision) for a canonical state from a base manifest shell. */
export function manifestForParts(shell, parts) {
  const m = { ...shell, parts: statePartHashes(parts) }
  delete m.revision
  m.revision = computeRevision(m)
  return m
}

export function readManifest(dir, { verify = true } = {}) {
  let m
  try { m = JSON.parse(readFileSync(manifestPath(dir), 'utf8')) } catch (e) {
    throw new MbpError('E_MANIFEST', `cannot read manifest.json: ${e.message}`)
  }
  const errors = validateManifest(m)
  if (errors.length) throw new MbpError('E_SCHEMA', `manifest schema invalid: ${errors.slice(0, 3).map((x) => x.path + ' ' + x.message).join('; ')}`, { errors })
  if (verify && m.revision !== computeRevision(m)) {
    throw new MbpError('E_REVISION', `manifest revision mismatch (file ${m.revision}, recompute ${computeRevision(m)})`)
  }
  return m
}

function readPart(dir, kind, hash) {
  let text
  try { text = readFileSync(partPath(dir, kind, hash), 'utf8') } catch (e) {
    throw new MbpError('E_PART', `cannot read ${kind} part ${hash}: ${e.message}`)
  }
  return parseJsonl(text)
}

/** Load and fully validate the current canonical state (never reads asset blobs). */
export function loadState(dir, { verify = true } = {}) {
  const manifest = readManifest(dir, { verify })
  const parts = {}
  for (const kind of KINDS) parts[kind] = readPart(dir, kind, manifest.parts[kind])
  const p = canonicalStateParts(parts)
  if (verify) {
    for (const kind of KINDS) {
      const got = statePartHashes(p)[kind]
      if (got !== manifest.parts[kind]) throw new MbpError('E_PART_HASH', `${kind} part hash mismatch`)
    }
  }
  const v = validateProject({ manifest, ...p }, { verifyHashes: verify })
  if (!v.ok) throw new MbpError('E_VALIDATION', `canonical state invalid: ${v.message}`, v)
  return { dir, manifest, ...p }
}

/** Load canonical state at a specific content revision (for revert/compare). */
export function loadStateAtRevision(dir, revision) {
  let manifest
  try { manifest = JSON.parse(readFileSync(revisionPath(dir, revision), 'utf8')) } catch (e) {
    throw new MbpError('E_NO_SUCH_REVISION', `no saved manifest for revision ${revision}`)
  }
  if (manifest.revision !== revision) throw new MbpError('E_REVISION', 'revision record mismatch')
  if (manifest.revision !== computeRevision(manifest)) throw new MbpError('E_REVISION', 'revision hash mismatch')
  const parts = {}
  for (const kind of KINDS) parts[kind] = readPart(dir, kind, manifest.parts[kind])
  const p = canonicalStateParts(parts)
  const v = validateProject({ manifest, ...p }, { verifyHashes: true })
  if (!v.ok) throw new MbpError('E_VALIDATION', `revision state invalid: ${v.message}`, v)
  return { dir, manifest, ...p }
}

/** Write the content-addressed canonical parts; existing wrong bytes are a hard error. */
export function writeParts(dir, parts) {
  for (const kind of KINDS) {
    const data = parts[kind]
    const hash = partHash(data)
    const file = partPath(dir, kind, hash)
    if (existsSync(file)) {
      const existing = parseJsonl(readFileSync(file, 'utf8'))
      if (partHash(existing) !== hash) throw new MbpError('E_CORRUPT', `existing part does not match its hash: ${file}`)
    } else {
      atomicWriteFile(file, serializeJsonl(data))
    }
  }
  return statePartHashes(parts)
}

export function writeAssetBlob(dir, sha256, bytes) {
  const file = assetPath(dir, sha256)
  if (existsSync(file)) {
    if (readFileSync(file).length !== bytes.length) throw new MbpError('E_CORRUPT', 'asset blob size mismatch for ' + sha256)
    return
  }
  atomicWriteFile(file, bytes)
}

export function appendEvent(dir, event) {
  const file = eventsPath(dir)
  ensureDir(dirname(file))
  appendJsonLine(file, event)
}
export function appendJsonLine(file, obj) {
  const fd = openSync(file, 'a'); try { writeFileSync(fd, canonicalJson(obj) + '\n'); fsyncSync(fd) } finally { closeSync(fd) }
}
export function readEvents(dir) {
  try { return parseJsonl(readFileSync(eventsPath(dir), 'utf8')) } catch (e) {
    if (e.code === 'ENOENT') return []
    throw e
  }
}

/**
 * Initialize a brand-new store. Never overwrites an existing manifest.
 * assetBlobs: optional array of Buffers (their sha256 must match assets[i].sha256).
 */
export function createProjectDir({
  dir, projectId, projectName, units = { length: 'm', angle: 'deg' }, crs = 'site-local',
  entities, relations = [], constraints = [], assets = [], assetBlobs = [],
  meta = {}, actor = 'system:maibuild-a1', now = new Date(),
}) {
  if (existsSync(manifestPath(dir))) throw new MbpError('E_EXISTS', 'project already exists at ' + dir)
  ensureDir(dir)
  ensureDir(join(dir, 'history', 'changesets'))
  ensureDir(join(dir, 'runtime', 'previews'))
  ensureDir(join(dir, 'runtime', 'approvals'))
  const parts = canonicalStateParts({ entities, relations, constraints })
  for (const a of assets) {
    if (!assets.every((x) => /^[0-9a-f]{64}$/.test(x.sha256) && Number.isInteger(x.bytes))) throw new MbpError('E_BAD_ASSET', 'bad asset entry')
  }
  for (const buf of assetBlobs) {
    if (!Buffer.isBuffer(buf)) throw new MbpError('E_BAD_ASSET', 'asset blob must be Buffer')
    const sha = bufferSha256(buf)
    if (!assets.some((a) => a.sha256 === sha && a.bytes === buf.length)) throw new MbpError('E_BAD_ASSET', 'asset blob is not listed with matching sha256/bytes: ' + sha)
    writeAssetBlob(dir, sha, buf)
  }
  for (const a of assets) {
    if (!assetBlobs.some((b) => bufferSha256(b) === a.sha256 && b.length === a.bytes)) throw new MbpError('E_BAD_ASSET', 'asset listed but blob not provided: ' + a.sha256)
  }
  const shell = {
    format: 'mbp', formatVersion: '0.1', projectId, projectName,
    units, crs,
    assets: [...assets].sort((a, b) => (a.sha256 < b.sha256 ? -1 : 1)),
  }
  writeParts(dir, parts)
  const manifest = {
    ...shell,
    ...{ parts: statePartHashes(parts) },
    meta: { ...meta, generator: meta.generator || 'maibuild-mbp-a1/0.1', createdAt: now.toISOString() },
    stats: stateStats(parts),
  }
  manifest.revision = computeRevision(manifest)
  atomicWriteFile(revisionPath(dir, manifest.revision), JSON.stringify(manifest, null, 2) + '\n')
  atomicWriteFile(manifestPath(dir), JSON.stringify(manifest, null, 2) + '\n')
  const events = readEvents(dir)
  appendEvent(dir, { seq: events.length, at: now.toISOString(), kind: 'initial', actor, changeSetId: null, revision: manifest.revision, parentRevision: null, intent: 'initial import' })
  return { dir, manifest, ...parts }
}

export function bufferSha256(buf) {
  return createHash('sha256').update(buf).digest('hex')
}

export function listStoreFiles(dir) {
  const out = []
  ;(function walk(d) {
    for (const name of readdirSync(d)) {
      if (name === '.lock' || name === 'runtime') continue
      const f = join(d, name)
      const st = statSync(f)
      if (st.isDirectory()) walk(f)
      else out.push(f.slice(dir.length + 1).split('\\').join('/'))
    }
  })(dir)
  return out.sort()
}
