import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  canonicalJson, canonicalBytes, sha256HexText, assertWellFormedString,
} from '../src/canonical.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const VECTORS = join(HERE, 'fixtures', 'canonical-vectors.json')
const PY = join(HERE, '..', 'tools', 'mbp_canon.py')

test('F-05 MBP-Canon 0.1: non-BMP keys sort by Unicode code point (not UTF-16) and are documented as such', () => {
  const v = { '\uE000': 'bmp-private', '😀': 'non-bmp', '\uFF61': 'halfwidth', a: 'ascii' }
  const s = canonicalJson(v)
  assert.equal(s, '{"a":"ascii","\uE000":"bmp-private","\uFF61":"halfwidth","😀":"non-bmp"}')
  // UTF-16 order would put 😀 before U+E000; this assertion fails loudly if we "align to JCS" silently.
  assert.ok(s.indexOf('😀') > s.indexOf('\uFF61'))
})

test('F-05 numeric boundaries and string escaping are deterministic', () => {
  assert.equal(canonicalJson([0, -0, 1e-6, 1e-7, 1e20, 1e21, 9007199254740991, 5e-324]),
    '[0,0,0.000001,1e-7,100000000000000000000,1e+21,9007199254740991,5e-324]')
  assert.equal(canonicalJson('a"b\\c\nd\te\u0000'), '"a\\"b\\\\c\\nd\\te\\u0000"')
  assert.equal(canonicalJson({ a: '😀\u2028' }), '{"a":"😀\u2028"}')
  assert.equal(canonicalJson({ keep: 1, drop: undefined }), '{"keep":1}')
})

test('F-05 illegal values are rejected, never silently serialized', () => {
  assert.throws(() => canonicalJson(NaN), /non-finite/)
  assert.throws(() => canonicalJson(Infinity), /non-finite/)
  assert.throws(() => canonicalJson(1n), /unsupported/)
  assert.throws(() => canonicalJson(() => {}), /unsupported/)
  assert.throws(() => canonicalJson('\uD800'), /lone/)
  assert.throws(() => assertWellFormedString('a\uDC00b'), /lone/)
  const sparse = []; sparse[1] = 2
  assert.throws(() => canonicalJson(sparse), /sparse/)
  assert.throws(() => canonicalJson(undefined), /unsupported/)
})

test('F-05 independent Python reference implementation matches Node bytes + hashes on all vectors', () => {
  const { vectors } = JSON.parse(readFileSync(VECTORS, 'utf8'))
  const out = JSON.parse(execFileSync('python3', [PY, VECTORS], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }))
  assert.equal(out.length, vectors.length)
  for (let i = 0; i < vectors.length; i++) {
    const n = canonicalJson(vectors[i])
    assert.equal(out[i].canonical, n, `vector ${i}`)
    assert.equal(out[i].sha256, sha256HexText(n), `vector ${i} hash`)
    assert.deepEqual(canonicalBytes(vectors[i]), Buffer.from(out[i].canonical, 'utf8'))
  }
})

test('F-05 cross-language number fuzz: 200 deterministic doubles agree with Python', () => {
  let seed = 12345n
  const rnd = () => Number((seed = (seed * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n)) >> 11n) / 2 ** 53
  const vectors = []
  for (let i = 0; i < 200; i++) vectors.push((rnd() * 2 - 1) * 10 ** (rnd() * 15) * 10 ** ((rnd() * 70 - 35) | 0))
  vectors.push(1e-6, 1e-7, 1e21, 1e20, 5e-324)
  const tmp = join('/tmp', 'mbp-canon-fuzz-' + process.pid + '.json')
  writeFileSync(tmp, JSON.stringify({ vectors }))
  try {
    const out = JSON.parse(execFileSync('python3', [PY, tmp], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }))
    for (let i = 0; i < vectors.length; i++) assert.equal(out[i].canonical, canonicalJson(vectors[i]), `fuzz ${i}`)
  } finally { unlinkSync(tmp) }
})
