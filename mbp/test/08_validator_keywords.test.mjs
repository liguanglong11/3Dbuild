import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SCHEMAS, findUnknownSchemaKeywords, validateSchema, SUPPORTED_SCHEMA_KEYWORDS, ANNOTATION_SCHEMA_KEYWORDS,
} from '../src/validate.mjs'

test('F-08 shipped MBP schemas use only keywords the validator executes', () => {
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    assert.deepEqual(findUnknownSchemaKeywords(schema), [], name)
  }
  assert.ok(SUPPORTED_SCHEMA_KEYWORDS.includes('additionalProperties'))
  assert.ok(ANNOTATION_SCHEMA_KEYWORDS.includes('$schema'))
})

test('F-08 unknown keywords are hard errors at root and nested schema positions (not silently ignored)', () => {
  assert.throws(() => validateSchema({ type: 'object', format: 'date-time' }, {}), /UNSUPPORTED_SCHEMA_KEYWORD: format/)
  assert.throws(() => validateSchema({ type: 'object', properties: { a: { type: 'string', format: 'email' } } }, { a: 'x' }), /UNSUPPORTED_SCHEMA_KEYWORD.*format/)
  assert.throws(() => validateSchema({ type: 'array', items: { type: 'string', patternProperties: {} } }, []), /UNSUPPORTED_SCHEMA_KEYWORD.*patternProperties/)
  assert.throws(() => validateSchema({ type: 'object', additionalProperties: { type: 'string', allOf: [] } }, {}), /UNSUPPORTED_SCHEMA_KEYWORD.*allOf/)
  assert.deepEqual(findUnknownSchemaKeywords({ type: 'string', title: 'doc', $comment: 'ok' }), [])
})

test('F-08 every declared keyword has an effect (positive / negative cases)', () => {
  const cases = [
    [{ type: 'string' }, 'x', true, 1],
    [{ type: 'string' }, 1, false],
    [{ type: 'object', required: ['a'] }, {}, false],
    [{ type: 'object', properties: { a: { type: 'number' } } }, { a: 'x' }, false],
    [{ type: 'object', additionalProperties: false, properties: { a: {} } }, { b: 1 }, false],
    [{ type: 'object', additionalProperties: { type: 'string' } }, { b: 1 }, false],
    [{ type: 'array', items: { type: 'number' } }, [1, 'x'], false],
    [{ enum: ['a', 'b'] }, 'c', false],
    [{ const: 5 }, 6, false],
    [{ type: 'string', pattern: '^a+$' }, 'b', false],
    [{ type: 'string', minLength: 2 }, 'a', false],
    [{ type: 'string', maxLength: 1 }, 'ab', false],
    [{ type: 'array', minItems: 2 }, [1], false],
    [{ type: 'array', maxItems: 1 }, [1, 2], false],
    [{ minimum: 1 }, 0, false],
    [{ maximum: 1 }, 2, false],
  ]
  for (const [schema, value, ok] of cases) {
    const errs = validateSchema(schema, value)
    assert.equal(errs.length === 0, ok, JSON.stringify({ schema, value, errs }))
  }
})

test('F-08 valid schemas still validate the real 1583-entity Vena state', async () => {
  const { loadState } = await import('../src/store.mjs')
  const { validateProject } = await import('../src/validate.mjs')
  const { venaBase } = await import('./helpers.mjs')
  const s = loadState(venaBase())
  assert.equal(validateProject(s).ok, true)
  assert.equal(validateSchema(SCHEMAS.manifest, s.manifest).length, 0)
})
