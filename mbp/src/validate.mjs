// MBP A1 validator. Implements the JSON Schema 2020-12 keyword subset we use
// (type, required, properties, additionalProperties, items, enum, const, pattern,
// min*/max*, minimum/maximum) and then semantic project consistency checks.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  canonicalizeEntityArray, canonicalizeRelationArray, canonicalizeConstraintArray,
  partHash, computeRevision,
} from './canonical.mjs'
import { validateDesignProject } from './design.mjs'

const SCHEMA_DIR = new URL('../schema/', import.meta.url)

// F-08: only these JSON Schema keywords are executed. Unknown keywords are a hard
// error, not silently ignored. Annotations are accepted but have no validation effect.
export const SUPPORTED_SCHEMA_KEYWORDS = Object.freeze([
  'type', 'required', 'properties', 'additionalProperties', 'items',
  'enum', 'const', 'pattern', 'minLength', 'maxLength', 'minItems', 'maxItems',
  'minimum', 'maximum',
])
export const ANNOTATION_SCHEMA_KEYWORDS = Object.freeze(['$schema', '$id', '$comment', 'title', 'description', 'default', 'examples'])
const ALLOWED = new Set([...SUPPORTED_SCHEMA_KEYWORDS, ...ANNOTATION_SCHEMA_KEYWORDS])
const checkedKeywordSchemas = new WeakSet()
const SCHEMA_CONTAINER_KEYWORDS = ['properties', 'items', 'additionalProperties']

/** Return [{path, keyword}] for every keyword this validator would silently ignore. */
export function findUnknownSchemaKeywords(schema, path = '$') {
  const out = []
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return [{ path, keyword: '<schema-not-object>' }]
  for (const k of Object.keys(schema)) if (!ALLOWED.has(k)) out.push({ path, keyword: k })
  if (schema.properties && typeof schema.properties === 'object') {
    for (const [k, sub] of Object.entries(schema.properties)) out.push(...findUnknownSchemaKeywords(sub, `${path}.properties.${k}`))
  }
  if (schema.items && typeof schema.items === 'object' && !Array.isArray(schema.items)) out.push(...findUnknownSchemaKeywords(schema.items, `${path}.items`))
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') out.push(...findUnknownSchemaKeywords(schema.additionalProperties, `${path}.additionalProperties`))
  return out
}

function assertSupportedSchema(schema, path = '$') {
  const unknown = findUnknownSchemaKeywords(schema, path)
  if (unknown.length) {
    throw new Error('UNSUPPORTED_SCHEMA_KEYWORD: ' + unknown.map((x) => `${x.keyword} at ${x.path}`).join('; '))
  }
}

export function loadSchema(name) {
  return JSON.parse(readFileSync(new URL(name, SCHEMA_DIR), 'utf8'))
}
export const SCHEMAS = {
  manifest: loadSchema('manifest.schema.json'),
  entity: loadSchema('entity.schema.json'),
  relation: loadSchema('relation.schema.json'),
  constraint: loadSchema('constraint.schema.json'),
}

function jsonType(v) {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (Number.isInteger(v)) return 'integer'
  return typeof v
}
function matchesType(expected, v) {
  const t = jsonType(v)
  if (expected === 'number') return t === 'number' || t === 'integer'
  return t === expected
}

/** Validate a value against the subset of JSON Schema used by MBP schemas. */
export function validateSchema(schema, value, path = '$') {
  if (!checkedKeywordSchemas.has(schema)) {
    assertSupportedSchema(schema)
    checkedKeywordSchemas.add(schema)
  }
  const errors = []
  if (schema.const !== undefined && JSON.stringify(value) !== JSON.stringify(schema.const)) {
    errors.push({ path, message: `expected const ${JSON.stringify(schema.const)}` })
  }
  if (schema.enum && !schema.enum.some((x) => JSON.stringify(x) === JSON.stringify(value))) {
    errors.push({ path, message: `expected one of ${schema.enum.join(', ')}` })
  }
  if (schema.type) {
    const expected = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!expected.some((t) => matchesType(t, value))) {
      errors.push({ path, message: `expected type ${expected.join('|')}, got ${jsonType(value)}` })
      return errors
    }
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push({ path, message: `string shorter than ${schema.minLength}` })
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push({ path, message: `string longer than ${schema.maxLength}` })
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) errors.push({ path, message: `does not match pattern ${schema.pattern}` })
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push({ path, message: `below minimum ${schema.minimum}` })
    if (schema.maximum !== undefined && value > schema.maximum) errors.push({ path, message: `above maximum ${schema.maximum}` })
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push({ path, message: `fewer than ${schema.minItems} items` })
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push({ path, message: `more than ${schema.maxItems} items` })
    if (schema.items) value.forEach((v, i) => errors.push(...validateSchema(schema.items, v, `${path}[${i}]`)))
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const req of schema.required || []) {
      if (!(req in value)) errors.push({ path, message: `missing required property '${req}'` })
    }
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties && k in schema.properties) {
        errors.push(...validateSchema(schema.properties[k], v, `${path}.${k}`))
      } else if (schema.additionalProperties === false) {
        errors.push({ path: `${path}.${k}`, message: `additional property not allowed: '${k}'` })
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        errors.push(...validateSchema(schema.additionalProperties, v, `${path}.${k}`))
      }
    }
  }
  return errors
}

export function validateManifest(manifest) {
  return validateSchema(SCHEMAS.manifest, manifest)
}
export function validateEntity(entity) {
  return validateSchema(SCHEMAS.entity, entity)
}
export function validateRelation(rel) {
  return validateSchema(SCHEMAS.relation, rel)
}
export function validateConstraint(c) {
  return validateSchema(SCHEMAS.constraint, c)
}

function formatted(errors, limit = 8) {
  return errors.slice(0, limit).map((e) => `${e.path}: ${e.message}`).join('; ')
}

/**
 * Full semantic validation of an MBP canonical state.
 * If options.verifyHashes is true (default), hashes must agree with manifest.
 */
export function validateProject({ manifest, entities, relations, constraints }, options = {}) {
  const errors = []
  const push = (path, message) => errors.push({ path, message })
  for (const e of validateManifest(manifest)) push(e.path, e.message)
  if (!Array.isArray(entities) || !Array.isArray(relations) || !Array.isArray(constraints)) {
    push('$', 'entities, relations, constraints must all be arrays')
    return { ok: false, errors }
  }
  for (const [i, e] of entities.entries()) for (const x of validateEntity(e)) push(`entities[${i}]${x.path.slice(1)}`, x.message)
  for (const [i, r] of relations.entries()) for (const x of validateRelation(r)) push(`relations[${i}]${x.path.slice(1)}`, x.message)
  for (const [i, c] of constraints.entries()) for (const x of validateConstraint(c)) push(`constraints[${i}]${x.path.slice(1)}`, x.message)

  const ids = new Set()
  for (const e of entities) {
    if (ids.has(e.id)) push('entities', `duplicate entity id: ${e.id}`)
    ids.add(e.id)
  }
  const seenRel = new Set()
  for (const r of relations) {
    const key = `${r.from}\u0000${r.kind}\u0000${r.to}`
    if (seenRel.has(key)) push('relations', `duplicate relation: ${r.from} ${r.kind} ${r.to}`)
    seenRel.add(key)
    if (!ids.has(r.from)) push('relations', `relation from unknown entity: ${r.from}`)
    if (!ids.has(r.to)) push('relations', `relation to unknown entity: ${r.to}`)
  }
  const assetMap = new Map((manifest.assets || []).map((a) => [a.sha256, a.bytes]))
  for (const e of entities) {
    for (const a of e.assets || []) {
      if (!assetMap.has(a.sha256)) push('entities', `entity ${e.id} references asset not in manifest.assets: ${a.sha256}`)
    }
  }
  const seenAssets = new Set()
  for (const a of manifest.assets || []) {
    if (seenAssets.has(a.sha256)) push('assets', `duplicate asset entry: ${a.sha256}`)
    seenAssets.add(a.sha256)
  }

  if (options.verifyHashes !== false) {
    const parts = manifest.parts || {}
    const actual = {
      entities: partHash(canonicalizeEntityArray(entities)),
      relations: partHash(canonicalizeRelationArray(relations)),
      constraints: partHash(canonicalizeConstraintArray(constraints)),
    }
    for (const [k, v] of Object.entries(parts)) {
      if (actual[k] !== undefined && actual[k] !== v) push('manifest.parts.' + k, `part hash mismatch (manifest ${v}, actual ${actual[k]})`)
    }
    for (const k of Object.keys(actual)) {
      if (parts[k] === undefined) push('manifest.parts', `missing part hash for ${k}`)
    }
    const expectedRev = computeRevision(manifest)
    if (manifest.revision !== expectedRev) push('manifest.revision', `revision mismatch (manifest ${manifest.revision}, expected ${expectedRev})`)
  }
  // A3-1S design state: structural + deterministic hard checks (no-op when no design_meta).
  const design = validateDesignProject({ manifest, entities, relations, constraints })
  if (design.applicable) for (const e of design.errors) push(e.path, e.message)
  return { ok: errors.length === 0, errors, message: errors.length ? formatted(errors) : '' }
}
