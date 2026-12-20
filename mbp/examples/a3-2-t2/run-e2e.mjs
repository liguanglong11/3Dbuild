// A3-2-T2 end-to-end orchestration: frozen request → solver → MBP propose/
// approve/commit → validation/cost/previews → natural-language change →
// incremental commit → rollback proof. Experiment only; temp MBP projects.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { copyBase } from '../../test/helpers.mjs'
import { loadState } from '../../src/store.mjs'
import { openAgentToolchain } from './agent-api.mjs'
import { parseChangeRequest, applySeatRequest } from './change-request.mjs'
import { validateIntegrated } from './validator.mjs'
import { quantityCostV2 } from './costing.mjs'
import { write2D, build3DPreview } from './preview.mjs'
import { designStateSummary } from './compiler.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const DOC = path.join(ROOT, '交接包/docs/A3-2-T2_2026-12-21')
const OUT = path.join(DOC, 'evidence')
const request = JSON.parse(fs.readFileSync(path.join(DOC, 'inputs/design-request.json'), 'utf8'))
const facts = JSON.parse(fs.readFileSync(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/building-facts.json'), 'utf8'))
const priceDoc = JSON.parse(fs.readFileSync(path.join(ROOT, '交接包/docs/A3-2-T1_2026-12-21/inputs/unit-prices.json'), 'utf8'))
const priceMeta = { priceDate: null, retrievedAt: '2026-12-21', sourceSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, '交接包/asset_registry.json'))).digest('hex') }
const ACTOR = 'agent:deepseek-harness-a3-2-t2'; const APPROVER = 'experiment:evaluator-a3-2-t2'
const calls = []; const timing = []
const write = (rel, obj) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(obj, null, 2) + '\n'); return f }
const log = (method, result = null) => calls.push({ at: new Date().toISOString(), method, ok: result?.ok ?? true, resultSummary: result?.summary ? { total: result.summary.total, byStatus: result.summary.byStatus } : result?.revision ? { revision: result.revision } : undefined })
function measure(label, fn) { const t = performance.now(); const v = fn(); timing.push({ label, ms: +(performance.now() - t).toFixed(3) }); return v }

fs.mkdirSync(OUT, { recursive: true })
const solved = measure('solveLayout', () => openAgentToolchain({ dir: copyBase('a32t2-solver-dummy'), request, buildingFacts: facts, actor: ACTOR, approver: APPROVER }).solveLayout())
if (!solved.ok) throw new Error('solver failed: ' + JSON.stringify(solved))
// The dummy project above is not used further. Real projects are separate copies of the same base.
write('solver-result.json', { ...solved, selected: solved.selected, feasible: solved.feasible?.map(c => ({ assignment: c.assignment, areas: c.areas, capacity: c.capacity, totalArea: c.totalArea })) })
log('solveLayout', { ok: true })
const candidateA = solved.selected.find((c) => c.id === 'A'), candidateB = solved.selected.find((c) => c.id === 'B')
if (!candidateA || !candidateB) throw new Error('missing candidate A/B')

function makeProject(label) { const dir = copyBase('a32t2-' + label); const api = openAgentToolchain({ dir, request, buildingFacts: facts, actor: ACTOR, approver: APPROVER }); log('openAgentToolchain'); return { dir, api } }

function summarizeState(state) { const v = designStateSummary(state); const vp = validateIntegrated(state, request); return { ...v, validationSummary: vp.summary } }

// ---------- candidate A (experience-led) full create via transactions ----------
const A = makeProject('A'); const baseRev = A.api.getProject().revision
log('getProject', A.api.getProject()); const spaces = A.api.getSpaces(); log('getSpaces'); write('spaces-A.json', spaces)
const intentA = A.api.intentFromCandidate(candidateA, { baseRevision: baseRev })
write('intent-A-initial.json', intentA)
const pA = measure('A_initial_compile_propose', () => A.api.proposeIntent(intentA, { intentText: 'A3-2-T2 auto-layout candidate A (experience-led) from frozen request' })); log('proposeIntent', pA); write('preview-A-initial.json', pA)
const vApre = measure('A_initial_validatePreview', () => A.api.validatePreview(pA.previewId)); write('validation-preview-A-initial.json', vApre)
const apA = A.api.approvePreview(pA.previewId); log('approvePreview', apA)
const cA = measure('A_initial_commit', () => A.api.commitPreview(pA.previewId, { approvalId: apA.approvalId })); log('commitPreview', cA)
const stateA = loadState(A.dir); const revA = stateA.manifest.revision; const reportA = A.api.getValidationReport(); const costA = A.api.getCostReport(priceDoc, priceMeta)
write('state-A-initial.json', stateA); write('validation-A-initial.json', reportA); write('cost-A-initial.json', costA); write('history-A-initial.json', A.api.getHistory())
log('getValidationReport', reportA.summary); log('getCostReport', { ok: true, total: costA.total })
write2D(stateA, reportA, 'A', path.join(OUT, 'preview/plan2d-A.html')); build3DPreview(stateA, reportA, 'A', path.join(OUT, 'preview/plan3d-A.html'))

// ---------- candidate B (lightfood-led) in its own project ----------
const B = makeProject('B'); const pB = measure('B_initial_compile_propose', () => B.api.proposeIntent(B.api.intentFromCandidate(candidateB, { baseRevision: B.api.getProject().revision }), { intentText: 'A3-2-T2 auto-layout candidate B (lightfood-led) from frozen request' })); log('proposeIntent', pB); write('preview-B-initial.json', pB)
const apB = B.api.approvePreview(pB.previewId); const cB = measure('B_initial_commit', () => B.api.commitPreview(pB.previewId, { approvalId: apB.approvalId })); log('commitPreview', cB)
const stateB = loadState(B.dir); const reportB = B.api.getValidationReport(); const costB = B.api.getCostReport(priceDoc, priceMeta)
write('state-B.json', stateB); write('validation-B.json', reportB); write('cost-B.json', costB); write('history-B.json', B.api.getHistory())
write2D(stateB, reportB, 'B', path.join(OUT, 'preview/plan2d-B.html')); build3DPreview(stateB, reportB, 'B', path.join(OUT, 'preview/plan3d-B.html'))

// ---------- natural-language modification of A: +2 experience workstations ----------
const changeText = '把 experience 的工位增加 2 个（至 10 个），其他指标尽量不降低；如果这会使通道/边界/重叠不满足，请明确说明并给出可实现的最小改动。'
const cr = parseChangeRequest(changeText); if (!cr.ok) throw new Error('NL change not parsed: ' + JSON.stringify(cr)); write('change-request-parsed.json', cr); log('parseChangeRequest', cr)
const ch = applySeatRequest(candidateA, cr); if (!ch.ok) throw new Error('change apply failed: ' + JSON.stringify(ch)); write('change-request-result.json', { ...ch, candidate: undefined })
const intentA2 = A.api.intentFromCandidate(ch.candidate, { baseRevision: revA, revisionNote: 'v2: ' + changeText })
write('intent-A-v2.json', intentA2)
const pA2 = measure('A_v2_delta_compile_propose', () => A.api.proposeIntent(intentA2, { intentText: changeText })); log('proposeIntent', pA2); write('preview-A-v2.json', pA2)
const vA2pre = A.api.validatePreview(pA2.previewId); write('validation-preview-A-v2.json', vA2pre)
const cA2 = pA2.requiresApproval ? (() => { const ap = A.api.approvePreview(pA2.previewId); return A.api.commitPreview(pA2.previewId, { approvalId: ap.approvalId }) })() : measure('A_v2_delta_commit', () => A.api.commitPreview(pA2.previewId)); log('commitPreview', cA2)
const stateA2 = loadState(A.dir); const revA2 = stateA2.manifest.revision; const reportA2 = A.api.getValidationReport(); const costA2 = A.api.getCostReport(priceDoc, priceMeta)
write('state-A-v2.json', stateA2); write('validation-A-v2.json', reportA2); write('cost-A-v2.json', costA2); write('history-A-after-v2.json', A.api.getHistory())
write2D(stateA2, reportA2, 'A-v2', path.join(OUT, 'preview/plan2d-A-v2.html')); build3DPreview(stateA2, reportA2, 'A-v2', path.join(OUT, 'preview/plan3d-A-v2.html'))
const changeSetA2 = A.api.getChangeset(cA2.changeSetId); write('changeset-A-v2.json', changeSetA2)
const apiUsage = { project: A.api.getProject(), zones: A.api.queryObjects({ type: 'zone', idPrefix: 'a32t2.', limit: 20 }), propsSample: A.api.queryObjects({ type: 'prop', idPrefix: 'a32t2.', limit: 3 }), zoneRelations: A.api.queryRelations({ from: 'a32t2.zone.A.experience', limit: 20 }), constraintCount: A.api.queryConstraints({ idPrefix: 'a32t2.' }).length, historyChangeSets: A.api.getHistory().changesets.map((c) => c.id), previewKeys: Object.keys(A.api.getPreview(pA2.previewId)), changesetKeys: Object.keys(changeSetA2) }
write('api-usage-evidence.json', apiUsage); log('queryObjects'); log('queryRelations'); log('queryConstraints'); log('getHistory'); log('getChangeset'); log('getPreview')
const beforeSummary = summarizeState(stateA), afterSummary = summarizeState(stateA2)

// ---------- rollback on an identical copy of the v2 project ----------
const rbDir = A.dir + '-rollback-copy'; fs.cpSync(A.dir, rbDir, { recursive: true })
const rbApi = openAgentToolchain({ dir: rbDir, request, buildingFacts: facts, actor: ACTOR, approver: APPROVER })
const rb = measure('rollback_A_v2', () => rbApi.rollback(cA2.changeSetId)); write('rollback-result.json', rb)
const rbState = loadState(rbDir); const rbRevision = rbState.manifest.revision; const rbReport = validateIntegrated(rbState, request)
write('history-rollback-copy.json', rbApi.getHistory()); log('rollback', { ok: true, revision: rb.revision })
fs.rmSync(rbDir, { recursive: true, force: true })

// ---------- high-level e2e evidence summary ----------
const summary = { schema: 'a3-2-t2-e2e/1', generatedAt: new Date().toISOString(), requestSha: crypto.createHash('sha256').update(fs.readFileSync(path.join(DOC, 'inputs/design-request.json'))).digest('hex'), sourceFrozen: request.source,
 solver: { method: solved.method, candidateCount: solved.candidateCount, selected: solved.selected.map((c) => ({ id: c.id, name: c.name, objectiveScore: c.objectiveScore, areas: c.areas, capacity: c.capacity })), diagnostics: solved.diagnostics },
 initial: { A: { revision: cA.revision, changeSetId: cA.changeSetId, previewId: pA.previewId, opCount: pA.opCount, requiresApproval: pA.requiresApproval, summary: reportA.summary, capacity: reportA.capacityChecks.map((c) => ({ id: c.id, status: c.status, observed: c.observed, threshold: c.threshold, meets: c.meetsThreshold })) }, B: { revision: cB.revision, changeSetId: cB.changeSetId, previewId: pB.previewId, opCount: pB.opCount, requiresApproval: pB.requiresApproval, summary: reportB.summary, capacity: reportB.capacityChecks.map((c) => ({ id: c.id, status: c.status, observed: c.observed, threshold: c.threshold, meets: c.meetsThreshold })) } },
 modification: { text: changeText, parsed: cr, beforeRevision: revA, afterRevision: revA2, previewId: pA2.previewId, opCount: pA2.opCount, requiresApproval: pA2.requiresApproval, changeSetId: cA2.changeSetId, addedProps: ch.addedProps, beforeCapacity: ch.beforeCapacity, afterCapacity: ch.afterCapacity, otherMetricsNonDecrease: ch.otherMetricsNonDecrease, summary: reportA2.summary },
 rollback: { targetChangeSetId: cA2.changeSetId, revision: rbRevision, returnedToInitialA: rbRevision === revA, revisionAfterRollback: rbAgentRevisionForReport(rb), capacityAfterRollback: rbReport.capacityChecks.filter((c) => c.programKey === 'experience').map((c) => c.observed), summary: rbReport.summary },
 note: 'All MBP directories are temporary experiment copies from copyBase; production Vena JSON and main were not modified. Full raw transaction dirs remain in /tmp only; this evidence contains state/evaluation/history snapshots.' }
function rbAgentRevisionForReport(rb) { return rb.revision }
write('e2e-summary.json', summary); write('api-calls.json', { calls, timing, note: 'single-run timings used only for e2e context; dedicated benchmark repeated separately' })
console.log(JSON.stringify({ summary: summary.initial.A.revision, B: summary.initial.B.revision, revA2, rollback: summary.rollback, timings: timing }, null, 2))
