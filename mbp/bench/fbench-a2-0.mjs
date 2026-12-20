// F-Bench A2-0 — compare A1 baseline (results/a1-baseline-2026-12-20.json) with
// sharded/cached MBP (this file). Writes raw JSON with all samples.
// Run: node mbp/bench/fbench-a2-0.mjs [--out path]
import { readFileSync, statSync, mkdtempSync, cpSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { cpus, totalmem, platform, release, arch, tmpdir } from 'node:os'
import { join, dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { importLegacyVena } from '../src/legacy-vena.mjs'
import { loadQueryIndex, loadL0, summaryFromL0 } from '../src/query.mjs'
import { loadState, loadStateFromDisk, stateCacheStats, resetStateCacheStats, clearStateCache, getEntityFromStorage, readManifest } from '../src/store.mjs'
import { propose, commit, recoverPending, listTxRecords, readPreviewRecord } from '../src/ops.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const LEGACY = join(ROOT, '交接包', '维纳乐园_园区规格.json')
const PROBE = join(HERE, 'probe.mjs')
const TESTDIR = join(ROOT, 'mbp', 'test')
const args = process.argv.slice(2)
let OUT = null
for (let i = 0; i < args.length; i++) if (args[i] === '--out') OUT = resolve(args[++i])
if (!OUT) OUT = join(HERE, 'results', 'fbench-a2-0.json')
const hr = () => Number(process.hrtime.bigint()) / 1e6
function summarise(samples) {
  const s = [...samples].sort((a, b) => a - b)
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]
  return { n: s.length, min: +s[0].toFixed(3), median: +q(0.5).toFixed(3), p95: +q(0.95).toFixed(3), max: +s[s.length - 1].toFixed(3), mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3) }
}
function loop(fn, { warmup = 5, n = 100 } = {}) { for (let i = 0; i < warmup; i++) fn(); const a = []; for (let i = 0; i < n; i++) { const t = hr(); fn(); a.push(hr() - t) } return a }
function dirSize(dir) { let n = 0; for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); n += e.isDirectory() ? dirSize(p) : statSync(p).size } return n }
function filesMap(dir) { const out = new Map(); ;(function walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else out.set(relative(dir, p).split('\\').join('/'), { size: statSync(p).size, sha: createHash('sha256').update(readFileSync(p)).digest('hex') }) } })(dir); return out }
function probe(mode, dir) { const t = performance.now(); const out = execFileSync(process.execPath, [PROBE, mode, dir], { encoding: 'utf8' }); return { ...JSON.parse(out.trim().split('\n').pop()), wallMs: +(performance.now() - t).toFixed(3) } }

const R = { schema: 'mbp.fbench-a2-0/0.1', runAt: new Date().toISOString(), host: {
  platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, cores: cpus().length,
  totalMemGiB: +(totalmem() / 2 ** 30).toFixed(2), node: process.version,
}, data: {}, measurements: {}, a1Reference: null }

// A1 reference is recorded from the pre-change rerun in this same session.
try { R.a1Reference = JSON.parse(readFileSync(join(HERE, 'results', 'a1-baseline-2026-12-20.json'), 'utf8')).measurements } catch {}

const work = mkdtempSync(join(tmpdir(), 'mbp-a2bench-'))
const baseDir = join(work, 'vena-a2-0.mbp')
const oldBuf = readFileSync(LEGACY)

const tImport = hr()
const imported = importLegacyVena({ specPath: LEGACY, outDir: baseDir })
R.data.importMs = +(hr() - tImport).toFixed(3)
const m0 = imported.store.manifest
R.data.legacyBytes = oldBuf.length
R.data.legacyGzipBytes = gzipSync(oldBuf, { level: 9 }).length
R.data.mbpTotalBytes = dirSize(baseDir)
R.data.manifestBytes = statSync(join(baseDir, 'manifest.json')).size
R.data.l0Bytes = statSync(join(baseDir, 'derived', 'l0.json')).size
R.data.assetBlobBytes = m0.assets.reduce((s, a) => s + a.bytes, 0)
R.data.storage = { layout: m0.storage?.layout, bucketCount: m0.storage?.bucketCount, entityShards: m0.storage?.parts.entities.length, relationShards: m0.storage?.parts.relations.length, constraintShards: m0.storage?.parts.constraints.length }
let ens = 0, maxShard = 0
for (const kind of ['entities', 'relations', 'constraints']) for (const e of m0.storage.parts[kind]) { ens += e.bytes; if (e.bytes > maxShard) maxShard = e.bytes }
R.data.canonicalTextBytes = ens
R.data.largestShardBytes = maxShard
R.data.entitiesPartBytes = m0.storage.parts.entities.reduce((s, e) => s + e.bytes, 0)
R.data.relationsPartBytes = m0.storage.parts.relations.reduce((s, e) => s + e.bytes, 0)
R.data.revision = m0.revision
R.data.stats = m0.stats
R.data.entityShardCount = m0.storage.parts.entities.length

// Full verification / QueryIndex / L0
clearStateCache(); resetStateCacheStats()
R.measurements.full_verify_first = { ms: +(function () { const t = hr(); loadStateFromDisk(baseDir); return hr() - t }()).toFixed(3) }
R.measurements.full_verify_warm = summarise(loop(() => loadStateFromDisk(baseDir), { warmup: 2, n: 20 }))
R.measurements.l0_warm_load = summarise(loop(() => loadL0(baseDir), { n: 200 }))
const lp = [probe('l0', baseDir), probe('l0', baseDir), probe('l0', baseDir)]
R.measurements.l0_new_process = { ...summarise(lp.map((x) => x.ms)), wallMs: summarise(lp.map((x) => x.wallMs)), samples: lp }
const q0 = hr(); const index = loadQueryIndex(baseDir); const qLoadMs = hr() - q0
const fq = hr(); const firstQ = index.query({ type: 'space', building: 'B1', limit: 20 }); const fqMs = hr() - fq
R.measurements.query_index_load_first = { ms: +qLoadMs.toFixed(3), reads: index.reads.length, readBytesFromManifest: index.reads.reduce((s, p) => { try { return s + statSync(join(baseDir, p)).size } catch { return s } }, 0) }
R.measurements.first_query = { ms: +fqMs.toFixed(3), count: firstQ.total }
const qp = [probe('query', baseDir), probe('query', baseDir), probe('query', baseDir)]
R.measurements.query_first_queryable_new_process = { totalMs: summarise(qp.map((x) => x.totalMs)), wallMs: summarise(qp.map((x) => x.wallMs)), samples: qp }
R.measurements.local_query_spaces_b1 = summarise(loop(() => index.query({ type: 'space', building: 'B1', limit: 20 }), { n: 500 }))
R.measurements.local_get_by_id = summarise(loop(() => index.get('vena.space.B1.0.0'), { n: 2000 }))

// AI-facing task payload (same shape as A1 fbench): summary + B1 space list + one space's prop count/first props
{
  const l0doc = loadL0(baseDir).l0
  const q1 = index.query({ type: 'space', building: 'B1', limit: 20, fields: ['id', 'ref', 'name'] })
  const q2 = index.query({ type: 'prop', space: q1.items[0].id, limit: 5, fields: ['id', 'name', 'type'] })
  R.aiTask = { description: 'summary → B1 spaces (<=20) → first space props (5)+count', aiFacingPayloadBytes: [summaryFromL0(l0doc), q1, q2].reduce((s, x) => s + Buffer.byteLength(JSON.stringify(x)), 0), oldFullJsonBytes: oldBuf.length, engineFileReadBytes: { canonicalParts: ens, assets: 0 }, note: 'AI-facing bytes only; engine independently reads canonical parts to build the in-memory index' }
}
const localRead = getEntityFromStorage(baseDir, 'vena.space.B1.0.0')
R.measurements.single_entity_local_disk_read = { fileBytes: localRead.approximateBytes, manifestBytes: R.data.manifestBytes, totalBytes: localRead.approximateBytes + R.data.manifestBytes, reads: localRead.reads.length, shardBucket: localRead.shardBucket, shardCount: localRead.shardCount, note: 'manifest + one entity shard; A1 had to parse all 751,830B entities JSONL (its loadState did not expose a local read)' }

// Check state cache hit/miss behaviour + local verify bypass
clearStateCache(); resetStateCacheStats()
loadState(baseDir)
const hit0 = stateCacheStats()
loadState(baseDir)
const hit1 = stateCacheStats()
R.measurements.state_cache = { first: hit0, afterSecond: hit1, note: 'first load miss, second same-process revision hit; keyed by manifest.revision; cross-process invalidation tested in 10_cache_consistency' }

// Small change loop with cache on a private copy (same as A1 fbench approach)
const mutDir = join(work, 'mutate.mbp'); cpSync(baseDir, mutDir, { recursive: true })
let state = loadState(mutDir)
const prop = [], com = []
for (let i = 0; i < 8; i++) {
  const rev = state.manifest.revision
  const t = hr(); const p = propose(mutDir, { baseRevision: rev, actor: 'agent:fbench', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__bench_a2': i } }] }); prop.push(hr() - t)
  const t2 = hr(); const c = commit(mutDir, { previewId: p.id, baseRevision: rev, actor: 'agent:fbench' }); com.push(hr() - t2)
  state = loadState(mutDir)
}
R.measurements.small_change_propose = summarise(prop)
R.measurements.small_change_commit = summarise(com)
R.measurements.full_verify_after_8_changes = summarise(loop(() => loadStateFromDisk(mutDir), { warmup: 1, n: 10 }))

// One more small change: exact files touched/bytes
const before = filesMap(mutDir)
const revBefore = state.manifest.revision
const pLast = propose(mutDir, { baseRevision: revBefore, actor: 'agent:fbench', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__bench_a2': 99 } }] })
const cLast = commit(mutDir, { previewId: pLast.id, baseRevision: revBefore, actor: 'agent:fbench' })
const after = filesMap(mutDir)
const changed = [...after.keys()].filter((k) => !before.has(k) || before.get(k).sha !== after.get(k).sha)
const added = changed.filter((k) => !before.has(k))
const changedExisting = changed.filter((k) => before.has(k))
R.incrementalSmallChange = { filesChanged: changed.sort(), filesAdded: added, filesChangedExisting: changedExisting, bytesChangedOrNew: changed.reduce((s, k) => s + after.get(k).size, 0), assetsChanged: changed.filter((k) => k.startsWith('assets/')), entityShardsChanged: changed.filter((k) => k.startsWith('objects/entities/')).map((k) => after.get(k).size), fullEntitiesPartBytesA1: 751830, note: 'look at objects/entities entries; a small entity update should create exactly one new entity shard, not the 751,830B whole part' }

// Change ONE building object, exactly how many shards? Compare storage descriptors.
const bdir = join(work, 'building-edit.mbp'); cpSync(baseDir, bdir, { recursive: true })
let bs = loadState(bdir)
const bref = bs.manifest.storage
const bp = propose(bdir, { baseRevision: bs.manifest.revision, actor: 'agent:fbench', ops: [{ op: 'entity.update', id: 'vena.building.B1', set: { 'attrs.__bench_building': 1 } }] })
const bc = commit(bdir, { previewId: bp.id, baseRevision: bs.manifest.revision, actor: 'agent:fbench' })
const bm = readManifest(bdir).storage
let changedShardEntries = 0, totalShardEntries = 0
for (const kind of ['entities', 'relations', 'constraints']) {
  const a = new Map(bref.parts[kind].map((e) => [e.bucket, e]))
  for (const e of bm.parts[kind]) { totalShardEntries++; if (!a.has(e.bucket) || a.get(e.bucket).sha256 !== e.sha256) changedShardEntries++ }
}
R.measurements.building_object_edit_shards = { changedShardEntries, totalShardEntries, note: 'changed storage shard entries in new manifest vs previous (one hash-bucket shard)' }

// Multi-process race (same script as test 06)
{
  const dir = join(work, 'race.mbp'); cpSync(baseDir, dir, { recursive: true })
  const s = loadState(dir); const rev = s.manifest.revision
  const pa = propose(dir, { baseRevision: rev, actor: 'agent:race', ops: [{ op: 'entity.create', entity: { id: 'test.race.a2', type: 'config' } }] })
  const pb = propose(dir, { baseRevision: rev, actor: 'agent:race', ops: [{ op: 'entity.create', entity: { id: 'test.race.b2', type: 'config' } }] })
  const spawnP = (p) => new Promise((res) => { const c = spawn(process.execPath, [join(TESTDIR, 'commit-child.mjs'), dir, p.id, rev, 'agent:race']); let o = ''; c.stdout.on('data', (d) => (o += d)); c.on('close', () => res(JSON.parse(o.trim().split('\n').pop()))) })
  const both = await Promise.all([spawnP(pa), spawnP(pb)])
  R.measurements.concurrent_commit = { outcomes: both, exactlyOneWin: both.filter((x) => x.ok).length === 1 && both.filter((x) => !x.ok && x.code === 'E_STALE').length === 1 }
}

// Crash-after-switch recovery timing
{
  const dir = join(work, 'crash.mbp'); cpSync(baseDir, dir, { recursive: true })
  const s = loadState(dir); const rev = s.manifest.revision
  const p = propose(dir, { baseRevision: rev, actor: 'agent:crash', ops: [{ op: 'entity.update', id: 'vena.space.B1.0.0', set: { 'attrs.__crash_bench': 1 } }] })
  spawnSync(process.execPath, [join(TESTDIR, 'commit-crash-child.mjs'), dir, p.id, rev, 'agent:crash', 'afterManifestSwitch'], { stdio: 'ignore' })
  const started = hr()
  const rec = recoverPending(dir)
  const ms = hr() - started
  R.faultRecovery = { ms: +ms.toFixed(3), decisions: rec.map((x) => x.decision), previewState: readPreviewRecord(dir, p.id).state, txStates: listTxRecords(dir).map((t) => t.state), note: 'SIGKILL after manifest switch; recoverPending completed bookkeeping' }
}

R.limitations = [
  '单个机器一次运行；cold = 新 Node 进程，不是清空 OS page cache 的 OS-cold 测量。',
  'A1 参考是同一 session 在修改前重跑的结果（results/a1-baseline-2026-12-20.json）；两次之间 A1 代码未变。',
  'fbench 不包含 three.js 渲染、几何内核、视图。',
  '旧架构没有 query API，旧基线只是 readFile+JSON.parse 全量 spec 代理。',
  '计时是单机 CPU，p95 基于小样本；保留原始 samples/样本量。',
  'disk-full 测试在 test/12 用 RLIMIT_FSIZE 触发 OS EFBIG（不是填满整个磁盘）；kill -9 见 test/11 与 fbench.faultRecovery。',
]
benchmarkWrite(OUT, R)
function benchmarkWrite(file, obj) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(obj, null, 2) + '\n'); console.log(JSON.stringify({ out: file, data: obj.data, measurements: obj.measurements, incrementalSmallChange: obj.incrementalSmallChange, building: obj.measurements.building_object_edit_shards, concurrent: obj.measurements.concurrent_commit, faultRecovery: obj.faultRecovery }, null, 2)) }
