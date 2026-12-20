import { createHash, randomBytes } from 'node:crypto'
import { DesignCoreError } from './errors.mjs'

export function sha256(value) {
  const s = typeof value === 'string' ? value : stableStringify(value)
  return createHash('sha256').update(s).digest('hex')
}

/** Deterministic JSON: recursively sort object keys; arrays preserve order. */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map((x) => stableStringify(x)).join(',') + ']'
  return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}'
}

export function deepClone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

export function isObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

export function newId(prefix, bytes = 8) {
  return `${prefix}_${randomBytes(bytes).toString('hex')}`
}

export function toIso(clock) {
  const v = typeof clock === 'function' ? clock() : clock
  const d = v instanceof Date ? v : new Date(v)
  if (Number.isNaN(d.getTime())) throw new DesignCoreError('E_CLOCK_INVALID', 'clock did not produce a valid date')
  return d.toISOString()
}

export function nowMs(clock) {
  const v = typeof clock === 'function' ? clock() : clock
  const d = v instanceof Date ? v : new Date(v)
  return d.getTime()
}

export function normalizeActor(actor) {
  if (typeof actor === 'string') return { id: actor, roles: [] }
  if (!actor || typeof actor.id !== 'string' || !actor.id) {
    throw new DesignCoreError('E_ACTOR_REQUIRED', 'actor {id,roles} is required', null, 'Supply a named actor; anonymous writes are not allowed.')
  }
  const roles = Array.isArray(actor.roles) ? [...new Set(actor.roles)] : []
  return { id: actor.id, roles }
}

export function hasAnyRole(actor, allowed) {
  if (actor.roles.includes('ADMIN')) return true
  return allowed.some((r) => actor.roles.includes(r))
}

export function requireRole(actor, allowed, action) {
  if (!hasAnyRole(actor, allowed)) {
    throw new DesignCoreError('E_PERMISSION', `actor ${actor.id} lacks role for ${action}`, { actor: actor.id, action, allowed }, `Requires one of ${allowed.join(', ')} (ADMIN allowed).`)
  }
}

/**
 * Minimal JSON-schema validator for the Design Core A1 contract subset.
 * Missing required fields are E_INPUT_INCOMPLETE; present invalid values E_INPUT_INVALID.
 */
export function validateSchema(schema, value, path = '$') {
  const err = (code, p, msg, details = {}) => { throw new DesignCoreError(code, `${p}: ${msg}`, { path: p, ...details }) }
  if (schema === true || schema == null) return
  if (schema === false) err('E_INPUT_INVALID', path, 'value not allowed')
  if (schema.enum && !schema.enum.includes(value)) err('E_INPUT_INVALID', path, 'value not in enum', { allowed: schema.enum })
  if (schema.const !== undefined && value !== schema.const) err('E_INPUT_INVALID', path, 'value does not equal const', { const: schema.const })
  const t = schema.type
  if (t) {
    const ok = t === 'number' ? typeof value === 'number' && Number.isFinite(value)
      : t === 'integer' ? Number.isInteger(value)
      : t === 'array' ? Array.isArray(value)
      : t === 'object' ? isObject(value)
      : t === 'null' ? value === null
      : typeof value === t
    if (!ok) err('E_INPUT_INVALID', path, `expected ${t}`, { actual: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value })
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) err('E_INPUT_INVALID', path, 'string too short')
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) err('E_INPUT_INVALID', path, 'below minimum', { minimum: schema.minimum })
    if (schema.maximum !== undefined && value > schema.maximum) err('E_INPUT_INVALID', path, 'above maximum', { maximum: schema.maximum })
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) err('E_INPUT_INVALID', path, 'must be > exclusiveMinimum', { exclusiveMinimum: schema.exclusiveMinimum })
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) err('E_INPUT_INVALID', path, 'too few items', { minItems: schema.minItems })
    if (schema.items) value.forEach((v, i) => validateSchema(schema.items, v, `${path}[${i}]`))
  }
  if (isObject(value)) {
    for (const req of schema.required || []) if (!(req in value) || value[req] === undefined) err('E_INPUT_INCOMPLETE', path, `missing required field ${req}`, { missing: req })
    for (const [k, sub] of Object.entries(schema.properties || {})) if (value[k] !== undefined) validateSchema(sub, value[k], `${path}.${k}`)
    if (schema.additionalProperties === false) {
      const allowed = new Set(Object.keys(schema.properties || {}))
      for (const k of Object.keys(value)) if (!allowed.has(k)) err('E_INPUT_INVALID', path, `unknown property ${k}`, { property: k })
    }
  }
}
