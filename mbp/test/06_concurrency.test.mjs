import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { copyBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { propose } from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHILD = join(HERE, 'commit-child.mjs')
function runChild(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [CHILD, ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (code) => resolve({ code, out, err }))
  })
}

test('F-04 two concurrent commits from the same base: exactly one wins, the other is E_STALE', async () => {
  const dir = copyBase('ops-race')
  const rev0 = loadState(dir).manifest.revision
  const pA = propose(dir, { baseRevision: rev0, actor: 'agent:race', ops: [{ op: 'entity.create', entity: { id: 'test.race.a', type: 'config' } }] })
  const pB = propose(dir, { baseRevision: rev0, actor: 'agent:race', ops: [{ op: 'entity.create', entity: { id: 'test.race.b', type: 'config' } }] })
  const results = await Promise.all([
    runChild([dir, pA.id, rev0, 'agent:race']),
    runChild([dir, pB.id, rev0, 'agent:race']),
  ])
  const js = results.map((r) => { assert.equal(r.code, 0, r.err); return JSON.parse(r.out.trim().split('\n').pop()) })
  assert.equal(js.filter((x) => x.ok).length, 1, JSON.stringify(js))
  assert.equal(js.filter((x) => !x.ok && x.code === 'E_STALE').length, 1, JSON.stringify(js))
  const st = loadState(dir)
  const hasA = st.entities.some((e) => e.id === 'test.race.a')
  const hasB = st.entities.some((e) => e.id === 'test.race.b')
  assert.notEqual(hasA, hasB, 'exactly one winner should be present')
  const winner = js.find((x) => x.ok)
  assert.equal(st.manifest.revision, winner.revision)
})
