// MBP A2-0 store: canonical content = logical parts (same content hash semantics as A1)
// + optional sharded physical storage (layout mbp-shards/1); manifest.json is the
// single atomic HEAD pointer. A manifest's `revision` is the content hash defined
// in canonical.mjs — it is NOT a commit id.
import {
  readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, openSync, closeSync,
  fsyncSync, readdirSync, statSync,
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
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
export const SHARD_LAYOUT = 'mbp-shards/1'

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
export function txDir(dir) { return join(dir, 'runtime', 'tx') }
export function txPath(dir, id) { return join(txDir(dir), `${id}.json`) }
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

// ---------------------------------------------------------------------------
// Sharding: deterministic hash buckets by stable ID. Entities bucket by id;
// relations by their `from` id (cross-shard references are ordinary IDs);
// constraints by id. Logical part hash is unchanged from A1 so A1 revisions and
// the revision preimage stay identical. Sharding is storage, not content identity.
// ---------------------------------------------------------------------------

export function chooseBucketCount(n) {
  // target ~128 records/shard; power of two 4..64 (1583 -> 16)
  let b = 4
  while (b < 64 && b * 128 < n) b *= 2
  return b
}

/** stable bucket for a record: first 32 bits of sha256(key) big-endian mod N */
export function bucketForKey(key, bucketCount) {
  if (!Number.isInteger(bucketCount) || bucketCount < 1) throw new Error('bad bucketCount')
  const d = createHash('sha256').update(String(key)).digest()
  return d.readUInt32BE(0) % bucketCount
}
export function bucketOfRecord(kind, rec, bucketCount) {
  if (kind === 'entities') return bucketForKey(rec.id, bucketCount)
  if (kind === 'relations') return bucketForKey(rec.from, bucketCount)
  if (kind === 'constraints') return bucketForKey(rec.id, bucketCount)
  throw new Error('unknown kind ' + kind)
}

/**
 * Pure computation of a sharded storage descriptor + grouped records.
 * parts must be canonicalized (sorted); groups preserve that order inside a bucket.
 */
export function buildShardedStorage(parts, bucketCount = chooseBucketCount(parts.entities.length)) {
  if (!Number.isInteger(bucketCount) || bucketCount < 1 || bucketCount > 1024 || (bucketCount & (bucketCount - 1))) {
    throw new MbpError('E_STORAGE', 'bucketCount must be a power of two in 1..1024')
  }
  const groups = {}
  const entries = {}
  for (const kind of KINDS) {
    const by = new Map()
    for (const rec of parts[kind]) {
      const bucket = bucketOfRecord(kind, rec, bucketCount)
      if (!by.has(bucket)) by.set(bucket, [])
      by.get(bucket).push(rec)
    }
    const buckets = [...by.keys()].sort((a, b) => a - b)
    groups[kind] = new Map(buckets.map((b) => [b, by.get(b)]))
    entries[kind] = buckets.map((bucket) => {
      const records = by.get(bucket)
      return {
        bucket, sha256: partHash(records), bytes: Buffer.byteLength(serializeJsonl(records)), count: records.length,
      }
    })
  }
  return {
    storage: { layout: SHARD_LAYOUT, bucketCount, parts: entries },
    groups,
  }
}

/**
 * Incremental descriptor update: recompute only buckets known to contain changed
 * records. `diff` is applyOps' diff (created/updated/deleted + relationChanges +
 * constraintChanges). All other buckets reuse the old descriptor entries.
 */
export function buildIncrementalShardedStorage(baseManifest, nextParts, diff) {
  const base = baseManifest.storage
  if (!base) throw new MbpError('E_STORAGE', 'incremental sharding requires an existing sharded manifest')
  const N = base.bucketCount
  const changed = { entities: new Set(), relations: new Set(), constraints: new Set() }
  for (const id of [...(diff.created || []), ...(diff.updated || []), ...(diff.deleted || [])]) changed.entities.add(bucketForKey(id, N))
  for (const c of diff.relationChanges || []) changed.relations.add(bucketForKey(c.from, N))
  for (const c of diff.constraintChanges || []) changed.constraints.add(bucketForKey(c.id, N))
  const storageParts = {}
  const groups = { entities: new Map(), relations: new Map(), constraints: new Map() }
  for (const kind of KINDS) {
    const map = new Map(base.parts[kind].map((e) => [e.bucket, e]))
    for (const bucket of changed[kind]) {
      const recs = nextParts[kind].filter((r) => bucketOfRecord(kind, r, N) === bucket)
      if (recs.length === 0) { map.delete(bucket); continue }
      map.set(bucket, { bucket, sha256: partHash(recs), bytes: Buffer.byteLength(serializeJsonl(recs)), count: recs.length })
      groups[kind].set(bucket, recs)
    }
    storageParts[kind] = [...map.values()].sort((a, b) => a.bucket - b.bucket)
  }
  return { storage: { ...base, parts: storageParts }, changed, groups }
}

export function writeIncrementalShardedStorage(dir, built) {
  for (const kind of KINDS) {
    for (const [bucket, recs] of built.groups[kind]) {
      const e = built.storage.parts[kind].find((x) => x.bucket === bucket)
      if (!e) throw new MbpError('E_STORAGE', 'incremental storage missing bucket ' + bucket)
      const file = partPath(dir, kind, e.sha256)
      if (existsSync(file)) {
        if (statSync(file).size !== e.bytes) throw new MbpError('E_CORRUPT', 'existing shard byte size differs: ' + file)
      } else atomicWriteFile(file, serializeJsonl(recs))
    }
  }
}

export function validateStorageDescriptor(manifest) {
  const st = manifest.storage
  if (st === undefined) return []
  const errors = []
  if (!st || typeof st !== 'object' || Array.isArray(st)) return ['manifest.storage must be an object']
  if (st.layout !== SHARD_LAYOUT) errors.push('manifest.storage.layout must be ' + SHARD_LAYOUT)
  if (!Number.isInteger(st.bucketCount) || st.bucketCount < 1 || st.bucketCount > 1024 || (st.bucketCount & (st.bucketCount - 1))) errors.push('manifest.storage.bucketCount must be power of two in 1..1024')
  if (!st.parts || typeof st.parts !== 'object') { errors.push('manifest.storage.parts missing'); return errors }
  for (const kind of KINDS) {
    if (!Array.isArray(st.parts[kind])) { errors.push(`manifest.storage.parts.${kind} must be an array`); continue }
    const seen = new Set()
    for (const [i, e] of st.parts[kind].entries()) {
      if (!Number.isInteger(e.bucket) || e.bucket < 0 || (Number.isInteger(st.bucketCount) && e.bucket >= st.bucketCount)) errors.push(`storage.${kind}[${i}].bucket invalid`)
      if (seen.has(e.bucket)) errors.push(`storage.${kind} duplicate bucket ${e.bucket}`)
      seen.add(e.bucket)
      if (typeof e.sha256 !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(e.sha256)) errors.push(`storage.${kind}[${i}].sha256 invalid`)
      if (!Number.isInteger(e.count) || e.count < 1) errors.push(`storage.${kind}[${i}].count invalid`)
      if (!Number.isInteger(e.bytes) || e.bytes < 0) errors.push(`storage.${kind}[${i}].bytes invalid`)
    }
  }
  return errors
}

function readText(file) { return readFileSync(file, 'utf8') }

/**
 * Read all canonical parts via whichever layout the manifest declares.
 * Returns { parts (canonical sorted), reads: relative paths, touchedCounts }.
 * Verifies every shard hash + aggregate logical part hash when verify=true.
 */
export function readStateParts(dir, manifest, { verify = true, collectReads = false, verifyShardHashes = true } = {}) {
  const reads = []
  const addRead = (file) => { if (collectReads) reads.push(relative(dir, file).split('\\').join('/')) }
  const raw = { entities: [], relations: [], constraints: [] }
  if (manifest.storage === undefined) {
    // A1 / single-part layout: read-only compatible
    for (const kind of KINDS) {
      const file = partPath(dir, kind, manifest.parts[kind]); addRead(file)
      const recs = parseJsonl(readText(file))
      if (verify && partHash(recs) !== manifest.parts[kind]) throw new MbpError('E_PART_HASH', `${kind} part hash mismatch`)
      raw[kind] = recs
    }
  } else {
    const stErr = validateStorageDescriptor(manifest)
    if (stErr.length) throw new MbpError('E_STORAGE', 'invalid storage descriptor: ' + stErr.join('; '))
    const st = manifest.storage
    const N = st.bucketCount
    for (const kind of KINDS) {
      for (const e of st.parts[kind]) {
        const file = partPath(dir, kind, e.sha256); addRead(file)
        const text = readText(file)
        if (verify && Buffer.byteLength(text) !== e.bytes) throw new MbpError('E_SHARD', `${kind} shard bucket ${e.bucket} byte length mismatch`)
        const recs = parseJsonl(text)
        if (verify && verifyShardHashes && partHash(recs) !== e.sha256) throw new MbpError('E_SHARD', `${kind} shard bucket ${e.bucket} hash mismatch`)
        if (verify && recs.length !== e.count) throw new MbpError('E_SHARD', `${kind} shard bucket ${e.bucket} count mismatch`)
        if (verify) for (const r of recs) if (bucketOfRecord(kind, r, N) !== e.bucket) throw new MbpError('E_SHARD', `${kind} record is in wrong bucket: ${r.id ?? r.from}`)
        for (const r of recs) raw[kind].push(r)
      }
    }
  }
  const p = canonicalStateParts(raw)
  if (verify) {
    for (const kind of KINDS) if (partHash(p[kind]) !== manifest.parts[kind]) throw new MbpError('E_PART_HASH', `${kind} part hash mismatch`)
    const st = manifest.storage
    if (st) for (const kind of KINDS) {
      const cnt = st.parts[kind].reduce((s, e) => s + e.count, 0)
      if (cnt !== p[kind].length) throw new MbpError('E_STORAGE', `${kind} shard count total ${cnt} != array length ${p[kind].length}`)
    }
  }
  return { parts: p, reads }
}

// ---------------------------------------------------------------------------
// Revision-level state cache. Process-local; keyed by (dir, manifest.revision).
// Always reads + verifies manifest.json first: another process that commits
// changes the revision, so this process can never reuse an old state. The cache
// exists only in memory; it can be cleared and is never written to disk.
// loadStateFromDisk() bypasses it for independent full verification.
// ---------------------------------------------------------------------------
const stateCache = new Map()
const cacheStats = { hits: 0, misses: 0, evictions: 0 }
const CACHE_MAX = 8
function cacheKey(dir, revision) { return dir + '\u0000' + revision }
export function stateCacheStats() { return { ...cacheStats, size: stateCache.size } }
export function resetStateCacheStats() { cacheStats.hits = cacheStats.misses = cacheStats.evictions = 0 }
export function clearStateCache() { stateCache.clear(); cacheStats.hits = 0; cacheStats.misses = 0; cacheStats.evictions = 0 }
export function putStateInCache(dir, state) {
  const key = cacheKey(dir, state.manifest.revision)
  if (stateCache.has(key)) stateCache.delete(key)
  stateCache.set(key, state)
  while (stateCache.size > CACHE_MAX) {
    stateCache.delete(stateCache.keys().next().value); cacheStats.evictions++
  }
  return state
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

/** Load and fully validate current canonical state (never reads asset blobs). */
export function loadState(dir, { verify = true, useCache = true, collectReads = false } = {}) {
  const manifest = readManifest(dir, { verify })
  if (useCache && verify && !collectReads) {
    const cached = stateCache.get(cacheKey(dir, manifest.revision))
    if (cached) { cacheStats.hits++; return { ...cached, manifest } }
  }
  if (useCache) cacheStats.misses++
  const { parts, reads } = readStateParts(dir, manifest, { verify, collectReads })
  const v = validateProject({ manifest, ...parts }, { verifyHashes: verify })
  if (!v.ok) throw new MbpError('E_VALIDATION', `canonical state invalid: ${v.message}`, v)
  const state = { dir, manifest, ...parts }
  if (useCache && verify) putStateInCache(dir, state)
  return collectReads ? { ...state, reads: ['manifest.json', ...reads] } : state
}
export function loadStateFromDisk(dir, opts = {}) { return loadState(dir, { ...opts, useCache: false }) }

/** Load canonical state at a specific content revision (for revert/compare). */
export function loadStateAtRevision(dir, revision, { useCache = false } = {}) {
  let manifest
  try { manifest = JSON.parse(readFileSync(revisionPath(dir, revision), 'utf8')) } catch (e) {
    throw new MbpError('E_NO_SUCH_REVISION', `no saved manifest for revision ${revision}`)
  }
  if (manifest.revision !== revision) throw new MbpError('E_REVISION', 'revision record mismatch')
  if (manifest.revision !== computeRevision(manifest)) throw new MbpError('E_REVISION', 'revision hash mismatch')
  if (useCache) {
    const cached = stateCache.get(cacheKey(dir, manifest.revision))
    if (cached) { cacheStats.hits++; return { ...cached, manifest } }
  }
  const { parts } = readStateParts(dir, manifest, { verify: true })
  const v = validateProject({ manifest, ...parts }, { verifyHashes: true })
  if (!v.ok) throw new MbpError('E_VALIDATION', `revision state invalid: ${v.message}`, v)
  const state = { dir, manifest, ...parts }
  putStateInCache(dir, state)
  return state
}

/** Write single (A1) content-addressed parts. Kept for A1 compatibility. */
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

/**
 * Write canonical parts in the requested layout. Returns the storage descriptor
 * for sharded, or undefined for single. Reuses content-addressed files.
 */
export function writeStateLayout(dir, parts, { layout = 'sharded', bucketCount = undefined, built = undefined } = {}) {
  if (layout === 'single' || layout === undefined) {
    writeParts(dir, parts); return undefined
  }
  if (layout !== 'sharded') throw new MbpError('E_STORAGE', 'unknown storage layout: ' + layout)
  const b = built ?? buildShardedStorage(parts, bucketCount ?? chooseBucketCount(parts.entities.length))
  const { storage, groups } = b
  for (const kind of KINDS) {
    const byBucket = new Map(storage.parts[kind].map((e) => [e.bucket, e]))
    for (const [bucket, records] of groups[kind]) {
      const e = byBucket.get(bucket)
      if (!e) throw new MbpError('E_STORAGE', 'built storage is missing bucket ' + bucket)
      const file = partPath(dir, kind, e.sha256)
      if (existsSync(file)) {
        // Cheap size guard; full hash verification is done by loadState/verify.
        if (statSync(file).size !== e.bytes) throw new MbpError('E_CORRUPT', 'existing shard byte size differs: ' + file)
      } else {
        atomicWriteFile(dir === undefined ? file : file, serializeJsonl(records))
      }
    }
  }
  return storage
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
 * storageLayout: 'sharded' (A2 default) or 'single' (A1 compatibility fixture).
 */
export function createProjectDir({
  dir, projectId, projectName, units = { length: 'm', angle: 'deg' }, crs = 'site-local',
  entities, relations = [], constraints = [], assets = [], assetBlobs = [],
  meta = {}, actor = 'system:maibuild-a2-0', now = new Date(),
  storageLayout = 'sharded', bucketCount = undefined,
}) {
  if (existsSync(manifestPath(dir))) throw new MbpError('E_EXISTS', 'project already exists at ' + dir)
  ensureDir(dir)
  ensureDir(join(dir, 'history', 'changesets'))
  ensureDir(join(dir, 'runtime', 'previews'))
  ensureDir(join(dir, 'runtime', 'approvals'))
  ensureDir(txDir(dir))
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
  const storage = writeStateLayout(dir, parts, { layout: storageLayout, bucketCount })
  const manifest = {
    ...shell,
    parts: statePartHashes(parts),
    ...(storage ? { storage } : {}),
    meta: { ...meta, generator: meta.generator || 'maibuild-mbp-a2-0/0.1', createdAt: now.toISOString(), ...(storage ? { canonicalization: 'mbp-canon/0.1' } : {}) },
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

/** Local single-entity read in sharded layout: reads exactly one shard (after manifest). */
export function getEntityFromStorage(dir, id) {
  const manifest = readManifest(dir)
  if (manifest.storage === undefined) {
    const state = loadState(dir, { useCache: false })
    return { entity: state.entities.find((e) => e.id === id) || null, reads: [], approximateBytes: null }
  }
  const st = manifest.storage
  const errs = validateStorageDescriptor(manifest); if (errs.length) throw new MbpError('E_STORAGE', errs.join('; '))
  const bucket = bucketForKey(id, st.bucketCount)
  const e = st.parts.entities.find((x) => x.bucket === bucket)
  if (!e) return { entity: null, reads: [], approximateBytes: 0 }
  const file = partPath(dir, 'entities', e.sha256)
  const text = readText(file)
  const recs = parseJsonl(text)
  if (partHash(recs) !== e.sha256) throw new MbpError('E_SHARD', 'shard hash mismatch on local read')
  if (recs.length !== e.count) throw new MbpError('E_SHARD', 'shard count mismatch on local read')
  return { entity: recs.find((x) => x.id === id) || null, reads: [relative(dir, file).split('\\').join('/')], approximateBytes: Buffer.byteLength(text), shardBucket: bucket, shardCount: e.count }
}

export function storageBytesOnDisk(manifest) {
  if (!manifest.storage) return null
  let total = 0, files = 0, largest = 0
  for (const kind of KINDS) for (const e of manifest.storage.parts[kind]) { total += e.bytes; files++; if (e.bytes > largest) largest = e.bytes }
  return { files, totalBytes: total, largestBytes: largest, bucketCount: manifest.storage.bucketCount }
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
