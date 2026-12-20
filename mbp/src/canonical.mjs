// MAIBuild Project Format (MBP) A1 — canonical serialization and revision hash.
// Normative definition: see mbp/docs/REVISION_HASH_SPEC.md (F-01).
import { createHash } from 'node:crypto'

export const MBP_FORMAT_VERSION = '0.1'
export const REVISION_INPUT_DOMAIN = 'mbp-revision-input/0.1'

/** UTF-8 byte hash, returned with the sha256: prefix used in part hashes. */
export function sha256HexBytes(data) {
  return createHash('sha256').update(data).digest('hex')
}
export function sha256HexText(text) {
  return sha256HexBytes(Buffer.from(text, 'utf8'))
}
export function partHash(value) {
  return 'sha256:' + sha256HexText(canonicalJson(value))
}
export function revisionFromHex(hex) {
  return 'rev_' + hex
}

/**
 * Deterministic JSON serialization for the subset used by MBP.
 *
 * - Object keys are sorted by Unicode code point (RFC 8785 uses UTF-16 code units;
 *   for our ASCII keys both orders are identical; compareCodePoints is used here).
 * - Arrays keep their order. Callers canonicalize *sets* (entities by id,
 *   relations by (from,kind,to), assets by sha256) before hashing.
 * - No whitespace; no trailing newline; UTF-8 when encoded.
 * - Finite numbers use ECMAScript's shortest round-trip JSON representation;
 *   -0 is normalized to 0, non-finite numbers are rejected.
 */
export function canonicalJson(value) {
  if (value === null) return 'null'
  const t = typeof value
  if (t === 'string') return JSON.stringify(value)
  if (t === 'boolean') return value ? 'true' : 'false'
  if (t === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('canonicalJson: non-finite number')
    return JSON.stringify(Object.is(value, -0) ? 0 : value)
  }
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  if (t === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort(compareCodePoints)
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}'
  }
  throw new TypeError('canonicalJson: unsupported value type ' + t)
}

function compareCodePoints(a, b) {
  const aa = Array.from(a), bb = Array.from(b)
  for (let i = 0; i < Math.min(aa.length, bb.length); i++) {
    const ca = aa[i].codePointAt(0), cb = bb[i].codePointAt(0)
    if (ca !== cb) return ca - cb
  }
  return aa.length - bb.length
}

/** Recursively reject cyclic JS object graphs (JSON has no references anyway). */
export function assertNoCycles(value) {
  const seen = new Set()
  ;(function walk(v) {
    if (v === null || typeof v !== 'object') return
    if (seen.has(v)) throw new TypeError('canonicalJson: cyclic object reference')
    seen.add(v)
    for (const x of Object.values(v)) walk(x)
    seen.delete(v)
  })(value)
}

/** Guarantee prefix and lowercase hex. */
export function hexOfHash(value) {
  if (typeof value !== 'string') throw new TypeError('hash must be string')
  return value.startsWith('sha256:') ? value.slice(7) : value
}

/**
 * Canonicalize the *set-like* arrays that make up canonical state.
 * Returns new arrays; never mutates input.
 */
export function canonicalizeEntityArray(entities) {
  return [...entities].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
export function canonicalizeRelationArray(relations) {
  return [...relations].sort((a, b) => {
    for (const k of ['from', 'kind', 'to']) {
      if (a[k] < b[k]) return -1
      if (a[k] > b[k]) return 1
    }
    return 0
  })
}
export function canonicalizeConstraintArray(constraints) {
  return [...constraints].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * Normalize all hash-relevant manifest fields. Derived/volatile fields are NOT
 * in this object: revision, meta, stats, history, updatedAt, derived/*, etc.
 *
 * Exhaustive hash input (F-01):
 *   format, formatVersion, projectId, projectName, units, crs, parts, assets
 * `parts` is a name→"sha256:<hex>" map of canonical part hashes.
 * `assets` is [{sha256,bytes}] sorted by sha256.
 */
export function revisionInput(manifest) {
  if (!manifest || typeof manifest !== 'object') throw new TypeError('manifest required')
  for (const f of ['format', 'formatVersion', 'projectId', 'units', 'crs', 'parts']) {
    if (manifest[f] === undefined) throw new Error('revision input missing field: ' + f)
  }
  const parts = {}
  for (const k of Object.keys(manifest.parts).sort()) {
    const v = manifest.parts[k]
    if (typeof v !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(v)) {
      throw new Error(`revision input: bad part hash for ${k}`)
    }
    parts[k] = v
  }
  const assets = (manifest.assets || []).map((a) => {
    if (!a || typeof a.sha256 !== 'string' || !Number.isInteger(a.bytes) || a.bytes < 0) {
      throw new Error('revision input: bad asset entry')
    }
    if (!/^[0-9a-f]{64}$/.test(a.sha256)) throw new Error('revision input: bad asset sha256')
    return { sha256: a.sha256, bytes: a.bytes }
  }).sort((a, b) => (a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0))
  const out = {
    format: manifest.format,
    formatVersion: manifest.formatVersion,
    projectId: manifest.projectId,
    units: manifest.units,
    crs: manifest.crs,
    parts,
    assets,
  }
  if (manifest.projectName !== undefined) out.projectName = manifest.projectName
  return out
}

/** The full revision string includes a domain separator before the canonical input. */
export function computeRevision(manifest) {
  assertNoCycles(manifest)
  const preimage = REVISION_INPUT_DOMAIN + '\n' + canonicalJson(revisionInput(manifest))
  return revisionFromHex(sha256HexText(preimage))
}
export function verifyRevision(manifest) {
  return typeof manifest?.revision === 'string' && manifest.revision === computeRevision(manifest)
}
