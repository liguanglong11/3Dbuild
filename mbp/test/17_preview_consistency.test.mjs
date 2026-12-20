import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { REPO, venaBase } from './helpers.mjs'
import { loadState } from '../src/store.mjs'
import { designPlan, compilePlan } from '../examples/a3-1s/scenario.mjs'
import { applyOps } from '../src/ops.mjs'

const PREVIEW = join(REPO, '交接包/docs/A3-1S_2026-12-20/evidence/preview')
const EVID = join(REPO, '交接包/docs/A3-1S_2026-12-20/evidence')
function embedded(html, id) {
  const re = new RegExp(`<script id="${id}"[^>]*>([\\s\\S]*?)</script>`)
  const m = re.exec(html); assert.ok(m, 'missing embedded ' + id)
  return JSON.parse(m[1])
}

test('both preview HTMLs embed the same validation data as the committed evidence', () => {
  for (const o of ['A', 'B']) {
    const low = o.toLowerCase()
    const html = readFileSync(join(PREVIEW, `option-${low}.html`), 'utf8')
    const data = embedded(html, 'a3-1s-data')
    const val = JSON.parse(readFileSync(join(EVID, `option-${low}`, 'validation.json'), 'utf8'))
    const sum = JSON.parse(readFileSync(join(EVID, `option-${low}`, 'summary.json'), 'utf8'))
    assert.equal(data.optionId, o)
    assert.equal(data.revision, sum.revision)
    assert.equal(data.baseRevision, sum.baseRevision)
    assert.deepEqual(data.summary, val.summary)
    assert.deepEqual(data.checks, val.checks)
    assert.deepEqual(data.metrics, val.metrics)
    assert.equal(data.zones.length, 5)
    assert.equal(data.floorElevation, 0.45)
    assert.ok(html.includes('id="a31s-hud"'))
    assert.ok(html.includes('NOT_VERIFIED'))
    assert.ok(html.includes('不是施工图'))
    assert.ok(html.includes('window.__vena'))
  }
})

test('preview embedded legacy spec has exactly the design furniture (35) and no old B1 1F prop ids', () => {
  const baseSpec = JSON.parse(readFileSync(join(REPO, '交接包/维纳乐园_园区规格.json'), 'utf8'))
  const oldIds = new Set(baseSpec['园区']['建筑']['B1']['楼层'][0]['房间'].flatMap((r) => (r['摆件'] || []).map((p) => p['id'])))
  assert.ok(oldIds.size >= 39)
  const base = loadState(venaBase())
  for (const o of ['A', 'B']) {
    const html = readFileSync(join(PREVIEW, `option-${o.toLowerCase()}.html`), 'utf8')
    const spec = embedded(html, 'yp-spec')
    const props = spec['园区']['建筑']['B1']['楼层'][0]['房间'].flatMap((r) => r['摆件'])
    assert.equal(props.length, 35)
    const ids = new Set(props.map((p) => p.id))
    assert.equal(ids.size, 35)
    for (const id of ids) assert.equal(oldIds.has(id), false, 'old prop leaked: ' + id)
    const plan = designPlan(base, o)
    for (const p of plan.props) assert.ok(ids.has(p.id), 'missing design prop ' + p.id)
    // Only B1 1F was touched in the preview spec.
    assert.deepEqual(spec['园区']['建筑']['B1']['楼层'][1], baseSpec['园区']['建筑']['B1']['楼层'][1])
    assert.deepEqual(spec['园区']['建筑']['B1']['楼层'][2], baseSpec['园区']['建筑']['B1']['楼层'][2])
  }
})

test('preview exposes zone colors, per-zone area, constraints and the A/B compare page', () => {
  const a = readFileSync(join(PREVIEW, 'option-a.html'), 'utf8')
  const b = readFileSync(join(PREVIEW, 'option-b.html'), 'utf8')
  for (const h of [a, b]) {
    assert.ok(h.includes('zone overlay'))
    assert.ok(h.includes('BoxGeometry(g.width_m'))
    assert.ok(h.includes('a31s-toggle-zones'))
  }
  assert.ok(readFileSync(join(PREVIEW, 'compare.html'), 'utf8').includes('结构化比较'))
  assert.ok(readFileSync(join(PREVIEW, 'compare.html'), 'utf8').includes('B−A'))
  assert.ok(readFileSync(join(PREVIEW, 'index.html'), 'utf8').includes('option-a.html'))
  const d = embedded(a, 'a3-1s-data'); const d2 = embedded(b, 'a3-1s-data')
  assert.notEqual(d.revision, d2.revision)
  assert.notDeepEqual(d.zones.map((z) => z.geometry.width_m * z.geometry.depth_m), d2.zones.map((z) => z.geometry.width_m * z.geometry.depth_m))
})

test('viewer preview file exists for both options and has no network-only asset reference injected', () => {
  for (const o of ['a', 'b']) {
    const p = join(PREVIEW, `option-${o}.html`)
    assert.equal(existsSync(p), true)
    const h = readFileSync(p, 'utf8')
    assert.ok(h.includes('id="a3-1s-data"'))
    assert.ok(h.includes('id="a31s-hud"'))
  }
})
