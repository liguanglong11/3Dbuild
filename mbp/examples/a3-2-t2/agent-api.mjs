// A3-2-T2 unified Agent Toolchain API (isolated branch).
// One stable interface over MBP state, the generic compiler, layout solver,
// validation, cost and preview modules. Transactions use the real MBP CAS /
// preview / approval / commit / revert machinery (stage in a temporary project).
import fs from 'node:fs'
import path from 'node:path'
import { loadState, readEvents } from '../../src/store.mjs'
import { applyOps, propose, approve, commit, revert, readPreviewRecord, readChangesetRecord } from '../../src/ops.mjs'
import { designView } from '../../src/design.mjs'
import { compileIntent, intentFromCandidate, designStateSummary } from './compiler.mjs'
import { validateIntegrated } from './validator.mjs'
import { quantityCostV2 } from './costing.mjs'
import { solveLayoutFromFacts } from './layout-solver.mjs'

const HINTS = {
  E_STALE: 'Reload the project (getProject) and re-propose against the current revision.',
  E_VALIDATION: 'Inspect the error.details (checks/errors), fix the intent or layout, and re-propose. Nothing was committed.',
  E_APPROVAL_REQUIRED: 'Ask an authorized approver to call approvePreview(previewId), then retry commitPreview with its approvalId.',
  E_PREVIEW_EXPIRED: 'Re-propose the intent; this preview is expired.',
  E_PREVIEW_STATE: 'Check getPreview(previewId); re-propose if it was consumed/cancelled.',
  E_PREVIEW_NOT_FOUND: 'Check previewId; call proposeIntent again.',
  E_LOCKED: 'Another writer holds the commit lock. Re-read getProject and retry after it clears.',
  E_NO_CHANGE: 'The intent produces no canonical change. Change a prop/zone/program or skip this revision.',
  E_BAD_REQUEST: 'Check required arguments (baseRevision,actor,previewId,approvalId).',
  E_CHANGESET_NOT_FOUND: 'Call getHistory() to list existing changesets/revisions.',
  E_NOT_REVERTIBLE: 'Only the current HEAD changeset can be reverted; read getHistory() first.'
}
export function explainError(e) {
  const code = e?.code || 'E_UNKNOWN'
  return { code, message: e?.message || String(e), hint: HINTS[code] || 'Inspect the state via getProject/getValidationReport; no retry with the same stale input.', details: e?.details ?? null }
}

function floorSpaceInfo(state, floorId) {
  const rel = state.relations.filter((r) => r.from === floorId && r.kind === 'contains').map((r) => r.to)
  const byId = new Map(state.entities.map((e) => [e.id, e]))
  return rel.map((id) => byId.get(id)).filter((e) => e && e.type === 'space').map((e) => ({ id: e.id, name: e.name, geometry: e.geometry, area_m2: Math.round((e.geometry.width_m * e.geometry.depth_m) * 1000) / 1000 }))
}

export class AgentToolchain {
  constructor({ dir, request, buildingFacts, actor = 'agent:deepseek-harness-a3-2-t2', approver = 'experiment:evaluator-a3-2-t2', canApprove = true }) {
    if (!dir || !request || !buildingFacts) throw new Error('AgentToolchain requires dir, request, buildingFacts')
    this.dir = dir; this.request = request; this.buildingFacts = buildingFacts; this.actor = actor; this.approver = approver; this.canApprove = canApprove
    this.initialState = loadState(dir)
  }
  get capabilities() { return ['project/spaces query', 'object/relation/constraint query', 'structured solver', 'generic intent compiler', 'real MBP transaction propose/approve/commit/revert', 'validation report (base + capacity checks)', '2D/3D preview adapter', 'quantity/cost report', 'history/change-set lookup', 'structured error hints'] }
  getProject() { const s = loadState(this.dir); return { projectId: s.manifest.projectId, projectName: s.manifest.projectName || null, revision: s.manifest.revision, stats: s.manifest.stats, floorId: this.request.floorId, entranceOpeningId: this.request.entranceOpeningId, requestId: this.request.requestId, requirementStatus: this.request.requirementStatus } }
  getSpaces(floorId = this.request.floorId) { return floorSpaceInfo(loadState(this.dir), floorId) }
  queryObjects({ type = null, idPrefix = null, where = null, limit = 100 } = {}) {
    const s = loadState(this.dir); let es = s.entities
    if (type) es = es.filter((e) => e.type === type)
    if (idPrefix) es = es.filter((e) => e.id.startsWith(idPrefix))
    if (where) es = es.filter((e) => Object.entries(where).every(([k, v]) => PathValue(e, k) === v))
    return es.slice(0, limit).map((e) => ({ id: e.id, type: e.type, name: e.name, attrs: e.attrs || null, geometry: e.geometry || null, transform: e.transform || null }))
  }
  queryRelations({ from = null, to = null, kind = null, limit = 1000 } = {}) { const s = loadState(this.dir); return s.relations.filter((r) => (!from || r.from === from) && (!to || r.to === to) && (!kind || r.kind === kind)).slice(0, limit) }
  queryConstraints({ idPrefix = null } = {}) { const s = loadState(this.dir); return (s.constraints || []).filter((c) => !idPrefix || c.id.startsWith(idPrefix)) }
  getDesignState() { const s = loadState(this.dir); return designStateSummary(s) }
  getValidationReport() { return validateIntegrated(loadState(this.dir), this.request) }
  getHistory() {
    const s = loadState(this.dir); const events = readEvents(this.dir)
    const csDir = path.join(this.dir, 'history', 'changesets')
    const changesets = fs.existsSync(csDir) ? fs.readdirSync(csDir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(csDir, f), 'utf8'))) : []
    return { revision: s.manifest.revision, events: events.map((e) => ({ at: e.at, kind: e.kind, actor: e.actor, revision: e.revision, parentRevision: e.parentRevision, changeSetId: e.changeSetId, intent: e.intent })), changesets: changesets.map((c) => ({ id: c.id, kind: c.kind, status: c.status, revision: c.revision, baseRevision: c.baseRevision, parentRevision: c.parentRevision, actor: c.actor, intent: c.intent, opCount: c.ops?.length ?? 0, seq: c.seq ?? null })) }
  }
  getPreview(previewId) { return readPreviewRecord(this.dir, previewId) }
  getChangeset(changeSetId) { return readChangesetRecord(this.dir, changeSetId) }
  getRevisionState(revision = null) { const s = loadState(this.dir); if (revision && revision !== s.manifest.revision) throw Object.assign(new Error('only current revision is loaded by getRevisionState in this experimental API; getHistory lists historical revisions'), { code: 'E_HISTORY_ONLY' }); return s }
  solveLayout() { return solveLayoutFromFacts(this.request, this.buildingFacts) }
  intentFromCandidate(candidate, opts = {}) { return intentFromCandidate(this.request, candidate, opts) }
  compileIntentPreview(intent, { fromState = null } = {}) {
    const s = fromState || loadState(this.dir)
    try {
      const r = compileIntent(this.initialState, intent, { fromState: s })
      if (!r.semanticEqual) throw Object.assign(new Error('compiled intent delta is not semantically equal to full target'), { code: 'E_COMPILER_DIFF', details: { optionId: intent.optionId } })
      return { ops: r.ops, fullOps: r.fullOps, opCount: r.opCount, fullOpCount: r.fullOpCount, validation: r.validation, targetState: r.targetState, state: r.state, semanticEqual: r.semanticEqual }
    } catch (e) { if (e.code === 'E_COMPILER_DIFF') throw e; throw e }
  }
  proposeIntent(intent, { intentText = '', baseRevision = null } = {}) {
    const s = loadState(this.dir); const base = baseRevision || s.manifest.revision
    try {
      const c = this.compileIntentPreview(intent, { fromState: s })
      if (c.ops.length === 0) throw Object.assign(new Error('intent produces no operations'), { code: 'E_NO_CHANGE' })
      const p = propose(this.dir, { baseRevision: base, ops: c.ops, actor: this.actor, intent: intentText })
      return { ok: true, previewId: p.id, baseRevision: p.baseRevision, predictedRevision: p.predictedRevision, opCount: p.ops.length, requiresApproval: p.requiresApproval, approvalReason: p.approvalReason || null, validationBeforeCommit: c.validation ? { summary: c.validation.evaluation?.summary || null } : null }
    } catch (e) { throw Object.assign(new Error(e.message), { code: e.code || 'E_UNKNOWN', hint: explainError(e).hint, details: e.details ?? null }) }
  }
  validatePreview(previewId) { const p = readPreviewRecord(this.dir, previewId); const s = loadState(this.dir); const n = applyOps(s, p.ops).state; return validateIntegrated(n, this.request) }
  approvePreview(previewId, { approver = this.approver } = {}) {
    if (!this.canApprove) throw Object.assign(new Error('this API instance is not an authorized approver'), { code: 'E_FORBIDDEN', hint: 'Use a separate authorized approval role.' })
    try { const a = approve(this.dir, { previewId, approver }); return { ok: true, approvalId: a.id, approver: a.approver, previewId: a.previewId } } catch (e) { throw Object.assign(new Error(e.message), { code: e.code || 'E_UNKNOWN', hint: explainError(e).hint, details: e.details ?? null }) }
  }
  commitPreview(previewId, { baseRevision = null, approvalId = null } = {}) {
    const p = readPreviewRecord(this.dir, previewId); const br = baseRevision || p.baseRevision
    try { const c = commit(this.dir, { previewId, baseRevision: br, actor: this.actor, approvalId }); return { ok: true, revision: c.revision, changeSetId: c.changesetId, previewId, changed: c.changed, requiresApproval: c.requiresApproval, approvalId: c.approvalId || null, warnings: c.warnings } } catch (e) { throw Object.assign(new Error(e.message), { code: e.code || 'E_UNKNOWN', hint: explainError(e).hint, details: e.details ?? null }) }
  }
  rollback(changeSetId) { try { const r = revert(this.dir, { changeSetId, actor: this.actor, intent: 'rollback requested via AgentToolchain.rollback' }); return r } catch (e) { throw Object.assign(new Error(e.message), { code: e.code || 'E_UNKNOWN', hint: explainError(e).hint, details: e.details ?? null }) } }
  getCostReport(priceDoc, meta = {}) { return quantityCostV2(loadState(this.dir), priceDoc, meta) }
  resourceUsage() { const s = loadState(this.dir); return { stateBytes: fs.existsSync(this.dir) ? dirSize(this.dir) : 0, stats: s.manifest.stats } }
  explainError(e) { return explainError(e) }
}
function PathValue(o, p) { return p.split('.').reduce((v, k) => v == null ? undefined : v[k], o) }
function dirSize(dir) { let n = 0; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); try { if (e.isDirectory()) n += dirSize(f); else n += fs.statSync(f).size } catch {} } return n }

export function openAgentToolchain(opts) { return new AgentToolchain(opts) }
