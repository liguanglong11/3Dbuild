// F-Bench v0.1 — A1 pilot. Measures old JSON path vs MBP prototype; writes raw JSON.
// Run: node mbp/bench/fbench.mjs [--out path]
import { readFileSync, statSync, mkdtempSync, cpSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir, cpus, totalmem, platform, release, arch } from 'node:os'
import { join, relative, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { importLegacyVena } from '../src/legacy-vena.mjs'
import { loadQueryIndex, loadL0, summaryFromL0 } from '../src/query.mjs'
import { loadState, readManifest } from '../src/store.mjs'
import { propose, commit } from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const LEGACY = join(ROOT, '交接包', '维纳乐园_园区规格.json')
const PROBE = join(HERE, 'probe.mjs')
const args = process.argv.slice(2)
let OUT = null
for (let i = 0; i < args.length; i++) if (args[i] === '--out') OUT = resolve(args[++i])
if (!OUT) OUT = join(HERE, 'results', 'fbench-' + new Date().toISOString().slice(0, 10) + '.json')

const hr = () => Number(process.hrtime.bigint()) / 1e6
function summarise(samples) {
  const s = [...samples].sort((a, b) => a - b)
  const mean = s.reduce((a, b) => a + b, 0) / s.length
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]
  return { n: s.length, min: +s[0].toFixed(3), median: +q(0.5).toFixed(3), p95: +q(0.95).toFixed(3), max: +s[s.length - 1].toFixed(3), mean: +mean.toFixed(3) }
}
function loop(fn, { warmup = 5, n = 100 } = {}) {
  for (let i = 0; i < warmup; i++) fn()
  const samples = []
  for (let i = 0; i < n; i++) { const t = hr(); fn(); samples.push(hr() - t) }
  return samples
}
function dirSize(dir) {
  let total = 0
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name)
    if (name.isDirectory()) total += dirSize(p); else total += statSync(p).size
  }
  return total
}
function filesMap(dir) {
  const out = new Map()
  ;(function walk(d) {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, ent.name)
      if (ent.isDirectory()) walk(p)
      else out.set(relative(dir, p).split('\\').join('/'), { size: statSync(p).size, mtimeMs: statSync(p).mtimeMs, sha: createHash('sha256').update(readFileSync(p)).digest('hex') })
    }
  })(dir)
  return out
}
function probe(mode) {
  const t = performance.now()
  const out = execFileSync(process.execPath, [PROBE, mode, baseDir], { encoding: 'utf8' })
  const wallMs = performance.now() - t
  return { ...JSON.parse(out.trim().split('\n').pop()), wallMs: +wallMs.toFixed(3) }
}

const benchmark = { schema: 'mbp.fbench/0.1', runAt: new Date().toISOString(), host: {
  platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, cores: cpus().length,
  totalMemGiB: +(totalmem() / 2 ** 30).toFixed(2), node: process.version,
}, data: {}, measurements: {}, aiTask: {}, incremental: {}, limitations: [] }

const work = mkdtempSync(join(tmpdir(), 'mbp-fbench-'))
const baseDir = join(work, 'vena-a1.mbp')

// --- data volume ---
const oldBuf = readFileSync(LEGACY)
const importStart = hr()
const imported = importLegacyVena({ specPath: LEGACY, outDir: baseDir })
const importMs = hr() - importStart
benchmark.data.legacyBytes = oldBuf.length
benchmark.data.legacyGzipBytes = gzipSync(oldBuf, { level: 9 }).length
benchmark.data.mbpTotalBytes = dirSize(baseDir)
benchmark.data.entitiesJsonlGzipBytes = gzipSync(readFileSync(join(baseDir, 'objects', 'entities', imported.store.manifest.parts.entities.slice(7) + '.jsonl')), { level: 9 }).length
benchmark.data.entitiesJsonlBytes = statSync(join(baseDir, 'objects', 'entities', imported.store.manifest.parts.entities.slice(7) + '.jsonl')).size
benchmark.data.relationsJsonlBytes = statSync(join(baseDir, 'objects', 'relations', imported.store.manifest.parts.relations.slice(7) + '.jsonl')).size
benchmark.data.assetBlobBytes = imported.store.manifest.assets.reduce((s, a) => s + a.bytes, 0)
benchmark.data.canonicalTextBytes = benchmark.data.entitiesJsonlBytes + benchmark.data.relationsJsonlBytes + statSync(join(baseDir, 'objects', 'constraints', imported.store.manifest.parts.constraints.slice(7) + '.jsonl')).size
benchmark.data.period = 'A1 legacy import baseline (no commits)'
benchmark.data.l0Bytes = statSync(join(baseDir, 'derived', 'l0.json')).size
benchmark.data.manifestBytes = statSync(join(baseDir, 'manifest.json')).size
benchmark.data.importMs = +importMs.toFixed(3)
benchmark.data.revision = imported.store.manifest.revision
benchmark.data.counts = imported.store.manifest.stats

// --- old path baseline: read + parse whole legacy JSON ---
let oldFirstReadMs = null, oldParseMs = null
{
  const a = hr(); const b = readFileSync(LEGACY); oldFirstReadMs = hr() - a
  const c = hr(); JSON.parse(b); oldParseMs = hr() - c
}
benchmark.measurements.old_full_json_read = { ms: +oldFirstReadMs.toFixed(3) }
benchmark.measurements.old_full_json_parse = { ms: +oldParseMs.toFixed(3) }
benchmark.measurements.old_full_index_load = { ms: +(oldFirstReadMs + oldParseMs).toFixed(3), note: '仅 readFile+JSON.parse 的旧路径代理；旧实现没有 query/index API' }

// --- L0 (manifest + derived/l0.json) warm & new-process ---
const l0samples = loop(() => loadL0(baseDir), { n: 200 })
benchmark.measurements.l0_warm_load = summarise(l0samples)
const l0probes = [probe('l0'), probe('l0'), probe('l0'), probe('l0'), probe('l0')]
benchmark.measurements.l0_new_process = { ...summarise(l0probes.map((x) => x.ms)), wallMs: summarise(l0probes.map((x) => x.wallMs)), samples: l0probes }
const l0 = loadL0(baseDir).l0
benchmark.measurements.l0_json_bytes = JSON.stringify(l0).length

// --- QueryIndex load and first query ---
const qStart = hr(); const index = loadQueryIndex(baseDir); const qLoadMs = hr() - qStart
const firstQStart = hr(); const firstQ = index.query({ type: 'space', building: 'B1', limit: 20 }); const firstQMs = hr() - firstQStart
benchmark.measurements.query_index_load_first = { ms: +qLoadMs.toFixed(3) }
benchmark.measurements.first_query = { ms: +firstQMs.toFixed(3), count: firstQ.total }
const qprobes = [probe('query'), probe('query'), probe('query')]
benchmark.measurements.query_first_queryable_new_process = { totalMs: summarise(qprobes.map((x) => x.totalMs)), wallMs: summarise(qprobes.map((x) => x.wallMs)), samples: qprobes }

// --- local query latency (index resident) ---
const qSamples = loop(() => index.query({ type: 'space', building: 'B1', limit: 20 }), { n: 500 })
benchmark.measurements.local_query_spaces_b1 = summarise(qSamples)
const idSamples = loop(() => index.get('vena.space.B1.0.0'), { n: 2000 })
benchmark.measurements.local_get_by_id = summarise(idSamples)

// --- small change: propose + commit timings (same base copy) ---
const mutDir = join(work, 'mutate.mbp'); cpSync(baseDir, mutDir, { recursive: true })
let state = loadState(mutDir)
const proposeMs = [], commitMs = []
for (let i = 0; i < 8; i++) {
  const rev = state.manifest.revision
  const t1 = hr(); const p = propose(mutDir, { baseRevision: rev, actor: 'agent:fbench', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__bench_i': i } }] }); proposeMs.push(hr() - t1)
  const t2 = hr(); const c = commit(mutDir, { previewId: p.id, baseRevision: rev, actor: 'agent:fbench' }); commitMs.push(hr() - t2)
  state = loadState(mutDir)
}
benchmark.measurements.small_change_propose = summarise(proposeMs)
benchmark.measurements.small_change_commit = summarise(commitMs)

// --- one more change to measure files touched ---
const before = filesMap(mutDir)
const beforeRev = state.manifest.revision
const pLast = propose(mutDir, { baseRevision: beforeRev, actor: 'agent:fbench', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__bench_i': 99 } }] })
const cLast = commit(mutDir, { previewId: pLast.id, baseRevision: beforeRev, actor: 'agent:fbench' })
const after = filesMap(mutDir)
const changed = [...after.keys()].filter((k) => !before.has(k) || before.get(k).sha !== after.get(k).sha)
const removed = [...before.keys()].filter((k) => !after.has(k))
const assetChanged = changed.filter((k) => k.startsWith('assets/'))
const oldObjectsChanged = changed.filter((k) => k.startsWith('objects/') && before.has(k))
benchmark.incremental = {
  changeSetId: cLast.changesetId, revision: cLast.revision,
  filesChangedCount: changed.length, filesChanged: changed.sort(), filesRemoved: removed,
  assetsChanged: assetChanged, existingObjectFilesRewritten: oldObjectsChanged,
  assetsUntouched: assetChanged.length === 0 && oldObjectsChanged.length === 0,
  bytesChangedOrNew: changed.reduce((s, k) => s + after.get(k).size, 0),
  note: 'exactly the manifest pointer, one new entity part, new revision/changeset/event, preview state changed',
}

// --- AI task read amount ---
{
  const summary = summaryFromL0(l0)
  const q1 = index.query({ type: 'space', building: 'B1', limit: 20, fields: ['id', 'ref', 'name'] })
  const first = q1.items[0]
  const q2 = index.query({ type: 'prop', space: first.id, limit: 5, fields: ['id', 'name', 'type'] })
  const payloads = [summary, q1, q2]
  const aiPayloadBytes = payloads.reduce((s, x) => s + Buffer.byteLength(JSON.stringify(x)), 0)
  const filesRead = ['manifest.json', 'derived/l0.json'].reduce((s, p) => s + statSync(join(baseDir, p)).size, 0)
  const partBytes = ['entities', 'relations', 'constraints'].reduce((s, k) => s + statSync(join(baseDir, 'objects', k, index.manifest.parts[k].slice(7) + '.jsonl')).size, 0)
  benchmark.aiTask = {
    description: 'B1 空间清单（20 条上限）→ 取第一个 space → 其 prop 前 5 条 + count',
    aiFacingPayloadBytes: aiPayloadBytes, oldFullJsonBytes: oldBuf.length, ratioOldOverAi: +(oldBuf.length / aiPayloadBytes).toFixed(1),
    engineFileReadBytes: { manifestAndL0: filesRead, canonicalParts: partBytes, assets: 0 },
    sampleSpace: first.id, propTotal: q2.total,
    note: 'AI-facing bytes = JSON of three query responses (not rendered images); engine still parses all canonical entity JSONL to build its in-memory index (no asset blob read).',
  }
}

benchmark.limitations = [
  '本机一次运行；cold = 新 Node 进程（OS 文件缓存不一定冷），不是清空内核页缓存。',
  '旧架构没有 query API，旧基线仅 readFile+JSON.parse 全量 spec（没有渲染/构建）。',
  'F-Bench 不含 three.js 首帧/渲染；A1 范围不加入 renderer。',
  '计时受系统负载影响；保留原始样本数组和样本量，p95 基于小样本需谨慎。',
  'MBP total bytes 含 2 个 asset blob（旧 JSON 把它们 base64 内嵌）；不是只比 canonical 文本。',
]
benchmark.workDir = work

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(benchmark, null, 2) + '\n')
console.log(JSON.stringify({ out: OUT, data: benchmark.data, measurements: benchmark.measurements, incremental: benchmark.incremental, aiTask: benchmark.aiTask }, null, 2))
