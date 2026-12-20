// A3-2-T2 repeated benchmark: real MBP propose/commit path, increment, rollback,
// validation, cost and one 3D build. All values are local wall-clock samples;
// report medians AND all runs, not just the best run.
import fs from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { copyBase } from '../../test/helpers.mjs'
import { loadState } from '../../src/store.mjs'
import { designView } from '../../src/design.mjs'
import { openAgentToolchain } from './agent-api.mjs'
import { parseChangeRequest, applySeatRequest } from './change-request.mjs'
import { validateIntegrated } from './validator.mjs'
import { build3DPreview, write2D } from './preview.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const DOC = path.join(ROOT, '交接包/docs/A3-2-T2_2026-12-21')
const request = JSON.parse(fs.readFileSync(path.join(DOC, 'inputs/design-request.json'), 'utf8'))
const facts = JSON.parse(fs.readFileSync(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/building-facts.json'), 'utf8'))
const priceDoc = JSON.parse(fs.readFileSync(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/unit-prices.json'), 'utf8'))
const N = Number(process.env.T2_BENCH_RUNS || 5)
const round3 = (x) => Math.round(x * 1000) / 1000
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))] }
const out = { schema: 'a3-2-t2-benchmark/1', runs: N, note: 'local wall-clock, warm/cold mixture; all samples reported', samples: [], sizes: {}, preview3d: null, aggregate: null }
const solver = openAgentToolchain({ dir: copyBase('a32t2-bench-solver'), request, buildingFacts: facts, actor: 'agent:bench' }).solveLayout()
const candA = solver.selected.find((c) => c.id === 'A'); const change = applySeatRequest(candA, parseChangeRequest('把 experience 的工位增加 2 个（至 10 个），其他指标尽量不降低'))
for (let i = 0; i < N; i++) {
  if (global.gc) global.gc()
  const mem0 = process.memoryUsage(); const tCopy = performance.now(); const dir = copyBase('a32t2-bench-' + i); const copyMs = performance.now() - tCopy
  const api = openAgentToolchain({ dir, request, buildingFacts: facts, actor: 'agent:bench', approver: 'experiment:evaluator' }); const initial = loadState(dir); const initialBytes = dirSize(dir)
  const intent = api.intentFromCandidate(candA, { baseRevision: initial.manifest.revision })
  let t = performance.now(); const p1 = api.proposeIntent(intent, { intentText: 'bench A' }); const tPropose = performance.now() - t
  t = performance.now(); const a1 = api.approvePreview(p1.previewId); const tApprove = performance.now() - t
  t = performance.now(); const c1 = api.commitPreview(p1.previewId, { approvalId: a1.approvalId }); const tCommit = performance.now() - t
  const stateA = loadState(dir); const revA = stateA.manifest.revision; const afterInitialBytes = dirSize(dir)
  const intent2 = api.intentFromCandidate(change.candidate, { baseRevision: revA, revisionNote: 'bench v2' })
  t = performance.now(); const p2 = api.proposeIntent(intent2, { intentText: 'bench +2 chairs' }); const tProposeDelta = performance.now() - t
  t = performance.now(); let c2 = null; if (p2.requiresApproval) { const aa = api.approvePreview(p2.previewId); c2 = api.commitPreview(p2.previewId, { approvalId: aa.approvalId }) } else { c2 = api.commitPreview(p2.previewId) } const tCommitDelta = performance.now() - t
  const stateA2 = loadState(dir); const revA2 = stateA2.manifest.revision; const afterDeltaBytes = dirSize(dir)
  t = performance.now(); const v = validateIntegrated(stateA2, request); const tValidate = performance.now() - t
  t = performance.now(); const cost = api.getCostReport(priceDoc, { priceDate: null }); const tCost = performance.now() - t
  // rollback on an identical copy so the main benchmarking state stays at v2
  const rdir = dir + '-rb'; fs.cpSync(dir, rdir, { recursive: true }); const rbApi = openAgentToolchain({ dir: rdir, request, buildingFacts: facts, actor: 'agent:bench' }); t = performance.now(); const rb = rbApi.rollback(c2.changeSetId); const tRollback = performance.now() - t; const rbState = loadState(rdir); const rbOk = rbState.manifest.revision === revA && designView(rbState).floorPropIds.length === 34
  // restore and remove temp dirs (dir names stay in this JSON only)
  fs.rmSync(rdir, { recursive: true, force: true })
  if (i === 0) { write2D(stateA2, v, 'A-v2', path.join(DOC, 'evidence/preview/plan2d-A-v2-bench.html')); const ts = performance.now(); build3DPreview(stateA2, v, 'A-v2', path.join(DOC, 'evidence/preview/plan3d-A-v2-bench.html')); out.preview3d = { buildMs: round3(performance.now() - ts), htmlBytes: fs.statSync(path.join(DOC, 'evidence/preview/plan3d-A-v2-bench.html')).size } }
  const mem1 = process.memoryUsage()
  out.samples.push({ run: i, copyBase_ms: round3(copyMs), initial_propose_ms: round3(tPropose), initial_approve_ms: round3(tApprove), initial_commit_ms: round3(tCommit), initial_total_ms: round3(tPropose + tApprove + tCommit), initial_ops: p1.opCount, delta_propose_ms: round3(tProposeDelta), delta_commit_ms: round3(tCommitDelta), delta_total_ms: round3(tProposeDelta + tCommitDelta), delta_ops: p2.opCount, validate_ms: round3(tValidate), cost_ms: round3(tCost), rollback_ms: round3(tRollback), rollback_exact: rbOk, revision: revA, revision_v2: revA2, initialDirBytes: initialBytes, afterInitialDirBytes: afterInitialBytes, afterDeltaDirBytes: afterDeltaBytes, heapUsedMB_0: round3(mem0.heapUsed/1048576), heapUsedMB_1: round3(mem1.heapUsed/1048576) })
  fs.rmSync(dir, { recursive: true, force: true })
}
const med = (key) => round3(median(out.samples.map((s) => s[key]))); const p90 = (key) => round3(pct(out.samples.map((s) => s[key]), 0.9))
out.aggregate = { initial_propose_ms_median: med('initial_propose_ms'), initial_commit_ms_median: med('initial_commit_ms'), initial_total_ms_median: med('initial_total_ms'), initial_total_ms_p90: p90('initial_total_ms'), delta_propose_ms_median: med('delta_propose_ms'), delta_commit_ms_median: med('delta_commit_ms'), delta_total_ms_median: med('delta_total_ms'), delta_total_ms_p90: p90('delta_total_ms'), delta_ops: 7, initial_ops: out.samples[0].initial_ops, speedup_median_total: round3(med('initial_total_ms') / med('delta_total_ms')), validate_ms_median: med('validate_ms'), cost_ms_median: med('cost_ms'), rollback_ms_median: med('rollback_ms'), rollback_all_exact: out.samples.every((s) => s.rollback_exact), heapDeltaMB_median: round3(median(out.samples.map((s) => s.heapUsedMB_1 - s.heapUsedMB_0))), initial_dir_bytes_median: median(out.samples.map((s) => s.afterInitialDirBytes)), after_delta_dir_bytes_median: median(out.samples.map((s) => s.afterDeltaDirBytes)) }
fs.mkdirSync(path.join(DOC, 'evidence/bench'), { recursive: true }); fs.writeFileSync(path.join(DOC, 'evidence/bench/t2-benchmark.json'), JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out.aggregate, null, 2)); console.log('preview3d', out.preview3d)
function dirSize(dir) { let n = 0; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); try { if (e.isDirectory()) n += dirSize(f); else n += fs.statSync(f).size } catch {} } return n }
