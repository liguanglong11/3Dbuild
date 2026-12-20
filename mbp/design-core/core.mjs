// MAIBuild Design Core A1 — controlled foundation implementation.
// This is NOT an AC-01 design product, geometry engine or LLM wrapper.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { atomicWriteFile, ensureDir } from '../src/store.mjs'
import { DesignCoreError } from './errors.mjs'
import { AREA_METHOD_CONTRACT, builtinCapabilities } from './builtins.mjs'
import {
  deepClone, sha256, stableStringify, newId, toIso, nowMs, normalizeActor,
  hasAnyRole, requireRole, validateSchema, isObject,
} from './utils.mjs'

const STORE_SCHEMA = 'maibuild/design-core-store/1'
const LIFECYCLE = JSON.parse(readFileSync(fileURLToPath(new URL('./contracts/lifecycle-state-machine.json', import.meta.url)), 'utf8'))
const STATES = LIFECYCLE.states
const ALLOWED = LIFECYCLE.allowedTransitions
const ALLOWED_BY_PAIR = new Map(ALLOWED.map((t) => [`${t.from}->${t.to}`, t]))
const COLLECTIONS = ['knowledge', 'methods', 'intents', 'executions', 'evaluations', 'evaluationRecords', 'evidence', 'decisions']

export const LIFECYCLE_FREEZE = Object.freeze({
  states: [...STATES],
  allowedTransitions: ALLOWED.map((t) => ({ ...t, roles: [...t.roles], required: [...t.required] })),
  illegalTransitions: LIFECYCLE.illegalTransitions.map((t) => ({ ...t })),
})

function emptyRecords() {
  return Object.fromEntries(COLLECTIONS.map((k) => [k, {}]))
}

function emptyStore() {
  return {
    schema: STORE_SCHEMA, revisionSeq: 0, currentRevisionId: null,
    records: emptyRecords(), revisions: {}, snapshots: {}, idempotency: {},
  }
}

function diffRecords(prev, next) {
  const added = [], removed = [], changed = []
  for (const kind of COLLECTIONS) {
    const a = prev[kind] || {}, b = next[kind] || {}
    for (const id of Object.keys(b)) {
      if (!(id in a)) added.push({ kind, id })
      else if (stableStringify(a[id]) !== stableStringify(b[id])) changed.push({ kind, id })
    }
    for (const id of Object.keys(a)) if (!(id in b)) removed.push({ kind, id })
  }
  return { added, removed, changed }
}

function missingFields(obj, fields) {
  return fields.filter((f) => obj[f] === undefined || obj[f] === null || obj[f] === '')
}

function assertActor(actor) { return normalizeActor(actor) }

function copyEvidenceRequired(evidence) {
  return {
    id: evidence.id, claim: evidence.claim, evidenceGrade: evidence.evidenceGrade,
    reviewStatus: evidence.reviewStatus, domain: evidence.domain,
  }
}

function convertCompErrorToOutcome(e) {
  const code = e?.code || 'E_TOOL_ERROR'
  let executionStatus = 'FAILED'
  if (code === 'E_INPUT_INCOMPLETE' || code === 'E_EVIDENCE_REQUIRED') executionStatus = 'WAITING_INPUT'
  else if (code === 'E_INPUT_INVALID' || code === 'E_PRECONDITION_FAILED' || code === 'E_TOOL_UNAVAILABLE' || code === 'E_PERMISSION' || code === 'E_CAPABILITY_MISMATCH') executionStatus = 'BLOCKED'
  else if (code === 'E_TIMEOUT' || code === 'E_BUDGET_EXHAUSTED') executionStatus = 'INCOMPLETE'
  else if (code === 'E_CANCELLED') executionStatus = 'CANCELLED'
  else if (code === 'E_TOOL_ERROR') executionStatus = 'FAILED'
  else if (code === 'E_DESIGN_INFEASIBLE') { executionStatus = 'SUCCEEDED' }
  return {
    executionStatus,
    resultStatus: code === 'E_DESIGN_INFEASIBLE' ? 'INFEASIBLE' : 'UNDETERMINED',
    evaluationStatus: code === 'E_DESIGN_INFEASIBLE' ? 'FAIL' : 'NOT_VERIFIED',
    errorCode: code,
    evidenceStatus: 'INSUFFICIENT',
    summary: `execution ended: ${code}`,
  }
}

async function withTimeout(promise, ms, label) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new DesignCoreError('E_TIMEOUT', `${label} timed out after ${ms}ms`, { timeoutMs: ms })), ms)
  })
  try { return await Promise.race([Promise.resolve(promise), timeout]) }
  finally { clearTimeout(timer) }
}

function validateMethodContract(contract) {
  const required = ['id', 'name', 'version', 'domain', 'purpose', 'sourceRefs', 'evidenceGrade', 'applicability', 'nonApplicability', 'inputSchema', 'preconditions', 'steps', 'toolCapabilities', 'outputSchema', 'qualityRequirements', 'validationRules', 'failurePolicies', 'degradationPolicy', 'confidencePolicy', 'evidenceRequirements', 'reviewRequirement', 'executionClass']
  if (!isObject(contract)) throw new DesignCoreError('E_INPUT_INVALID', 'method contract must be an object')
  if ('implementationState' in contract || 'active' in contract || 'lifecycleState' in contract) throw new DesignCoreError('E_INPUT_INVALID', 'method registration must not supply implementationState/active/lifecycleState', null, 'lifecycleState is managed only by the registry; legacy fields are ignored/imported separately.')
  const missing = missingFields(contract, required)
  if (missing.length) throw new DesignCoreError('E_INPUT_INCOMPLETE', 'method contract missing required fields', { missing })
  if (!Array.isArray(contract.domain) || !contract.domain.length) throw new DesignCoreError('E_INPUT_INVALID', 'method.domain must be non-empty array')
  if (!Array.isArray(contract.sourceRefs) || !contract.sourceRefs.length) throw new DesignCoreError('E_INPUT_INVALID', 'method.sourceRefs must be non-empty array')
  if (!['A', 'B', 'C', 'D'].includes(contract.evidenceGrade)) throw new DesignCoreError('E_INPUT_INVALID', 'method.evidenceGrade must be A-D')
  if (!Array.isArray(contract.steps) || !contract.steps.length) throw new DesignCoreError('E_INPUT_INVALID', 'method.steps must be non-empty')
  for (const [i, s] of contract.steps.entries()) {
    if (!s || !s.id || !s.op || !s.executor || !s.toolCapability || !s.outputKey || !s.onFailure) throw new DesignCoreError('E_INPUT_INVALID', `method step ${i} lacks required executable fields`, { step: s })
    if (!/^[\w.-]+@\d+$/.test(s.toolCapability)) throw new DesignCoreError('E_INPUT_INVALID', `step ${s.id} toolCapability must be capabilityId@version`, { step: s.id })
  }
  if (!Array.isArray(contract.toolCapabilities) || !contract.toolCapabilities.length) throw new DesignCoreError('E_INPUT_INVALID', 'method.toolCapabilities must be non-empty')
  const capIds = new Set(contract.toolCapabilities.map((c) => `${c.capabilityId}@${c.version}`))
  for (const s of contract.steps) if (!capIds.has(s.toolCapability)) throw new DesignCoreError('E_INPUT_INVALID', `step ${s.id} uses unbound capability ${s.toolCapability}`)
  if (!['AUTO_CHECK', 'AUTO_WITH_GATE', 'PROFESSIONAL_CONFIRMATION', 'ADVISORY_ONLY', 'HUMAN_APPROVAL_REQUIRED'].includes(contract.executionClass)) throw new DesignCoreError('E_INPUT_INVALID', 'method.executionClass invalid')
}

function assertIntentPayload(input) {
  if (!isObject(input)) throw new DesignCoreError('E_INPUT_INVALID', 'intent payload object required')
  for (const f of ['title', 'goal', 'domain']) if (typeof input[f] !== 'string' || !input[f]) throw new DesignCoreError('E_INPUT_INCOMPLETE', `intent requires ${f}`)
  if (input.inputs !== undefined && !isObject(input.inputs)) throw new DesignCoreError('E_INPUT_INVALID', 'intent.inputs must be object if present')
  if (input.evidenceRefs !== undefined && !Array.isArray(input.evidenceRefs)) throw new DesignCoreError('E_INPUT_INVALID', 'intent.evidenceRefs must be array if present')
}

function assertEvidenceInput(e) {
  if (!isObject(e)) throw new DesignCoreError('E_INPUT_INVALID', 'evidence payload required')
  if (typeof e.claim !== 'string' || !e.claim) throw new DesignCoreError('E_INPUT_INCOMPLETE', 'evidence.claim required')
  if (!isObject(e.source)) throw new DesignCoreError('E_INPUT_INCOMPLETE', 'evidence.source object required')
  for (const f of ['type', 'title', 'publisher', 'urlOrRef', 'versionOrDate', 'accessedAt']) if (typeof e.source[f] !== 'string' || !e.source[f]) throw new DesignCoreError('E_INPUT_INCOMPLETE', `evidence.source.${f} required`)
  if (!['A', 'B', 'C', 'D'].includes(e.evidenceGrade)) throw new DesignCoreError('E_INPUT_INVALID', 'evidenceGrade must be A-D')
  for (const f of ['domain', 'jurisdiction', 'applicability', 'confidence', 'reviewStatus']) if (typeof e[f] !== 'string' || !e[f]) throw new DesignCoreError('E_INPUT_INCOMPLETE', `evidence.${f} required`)
}

class DesignCore {
  constructor({ dir, clock = () => new Date() }) {
    if (!dir) throw new DesignCoreError('E_INPUT_INVALID', 'DesignCore requires dir')
    this.dir = dir
    this.file = join(dir, 'design-core.json')
    this.clock = clock
    this.capabilities = new Map()
    for (const c of builtinCapabilities()) this.capabilities.set(`${c.capabilityId}@${c.version}`, c)
    ensureDir(dir)
    if (existsSync(this.file)) {
      const s = JSON.parse(readFileSync(this.file, 'utf8'))
      if (s.schema !== STORE_SCHEMA) throw new DesignCoreError('E_STORE_SCHEMA', 'unsupported Design Core store schema', { got: s.schema })
      for (const kind of COLLECTIONS) if (!s.records[kind]) s.records[kind] = {}
      this.state = s
    } else {
      this.state = emptyStore()
      atomicWriteFile(this.file, JSON.stringify(this.state, null, 2) + '\n')
    }
  }

  _now() { return toIso(this.clock) }
  get currentRevisionId() { return this.state.currentRevisionId }
  getCurrentRevision() { return this.getRevision(this.state.currentRevisionId) }
  getRevision(id) { return id && this.state.revisions[id] ? deepClone(this.state.revisions[id]) : null }
  getHistory() { return deepClone(Object.values(this.state.revisions).sort((a, b) => a.ordinal - b.ordinal)) }
  getSnapshot(revisionId = this.state.currentRevisionId) { return revisionId && this.state.snapshots[revisionId] ? deepClone(this.state.snapshots[revisionId]) : null }

  _commit(actor, message, mutate, { baseRevisionRef = null, revertOf = null } = {}) {
    if (baseRevisionRef !== null && baseRevisionRef !== this.state.currentRevisionId) {
      throw new DesignCoreError('E_REVISION_STALE', 'baseRevisionRef is not current', { baseRevisionRef, currentRevisionId: this.state.currentRevisionId }, 'Reload current revision and retry; do not overwrite newer work.')
    }
    const next = deepClone(this.state)
    const revisionId = newId('rev')
    const changeSetId = newId('cs')
    const at = this._now()
    const ctx = { revisionId, changeSetId, at, actorId: actor.id }
    const result = mutate(next, ctx)
    const diff = diffRecords(this.state.records, next.records)
    const linked = [...diff.added, ...diff.changed].map((r) => ({ ...r }))
    const revision = {
      id: revisionId, schemaVersion: 1, parentRevisionRef: this.state.currentRevisionId,
      stateHash: sha256(next.records), changeSetRef: changeSetId, createdAt: at, createdBy: actor.id,
      status: 'COMMITTED', linkedRecords: linked, commitMessage: message, approvalRefs: [], revertOf,
      ordinal: next.revisionSeq, changeSet: { id: changeSetId, parentRevisionRef: this.state.currentRevisionId, ...diff },
    }
    next.revisionSeq = (next.revisionSeq || 0) + 1
    next.revisions[revisionId] = revision
    next.snapshots[revisionId] = deepClone(next.records)
    next.currentRevisionId = revisionId
    atomicWriteFile(this.file, JSON.stringify(next, null, 2) + '\n')
    this.state = next
    return { revision: deepClone(revision), result }
  }

  rollback(targetRevisionId, { actor, reason = '', baseRevisionRef = null } = {}) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER', 'ADMIN'], 'design.rollback')
    if (!targetRevisionId || !this.state.snapshots[targetRevisionId]) throw new DesignCoreError('E_NOT_FOUND', 'target revision not found', { targetRevisionId })
    if (baseRevisionRef !== null && baseRevisionRef !== this.state.currentRevisionId) throw new DesignCoreError('E_REVISION_STALE', 'baseRevisionRef is not current', { baseRevisionRef, currentRevisionId: this.state.currentRevisionId })
    if (targetRevisionId === this.state.currentRevisionId) throw new DesignCoreError('E_NO_CHANGE', 'target revision equals current revision')
    const restored = this.state.snapshots[targetRevisionId]
    const { revision } = this._commit(a, `rollback to ${targetRevisionId}: ${reason}`, (next) => {
      next.records = deepClone(restored)
      return { restoredRevisionRef: targetRevisionId }
    }, { baseRevisionRef, revertOf: targetRevisionId })
    return { revision, restoredRevisionRef: targetRevisionId, currentRevisionId: revision.id }
  }

  // ---- capability registry (runtime-bound handlers; metadata not persisted as design facts) ----
  registerCapability(def, actor) {
    const a = assertActor(actor); requireRole(a, ['ADMIN'], 'capability.register')
    const id = def?.capabilityId, version = def?.version
    if (!id || !version || typeof def.handler !== 'function') throw new DesignCoreError('E_INPUT_INCOMPLETE', 'capability requires capabilityId,version,handler')
    const key = `${id}@${version}`
    if (this.capabilities.has(key)) throw new DesignCoreError('E_CAPABILITY_EXISTS', `capability ${key} already registered`)
    this.capabilities.set(key, { ...def, provider: def.provider || 'runtime', deterministic: def.deterministic !== false, sideEffects: def.sideEffects || ['READ'], status: def.status || 'ACTIVE' })
    return { capabilityId: id, version, key, provider: this.capabilities.get(key).provider, status: this.capabilities.get(key).status }
  }

  getCapability(key) { return this.capabilities.has(key) ? {...this.capabilities.get(key), handler: undefined} : null }
  listCapabilities() { return [...this.capabilities.values()].map((c) => ({...c, handler: undefined})) }

  // ---- DesignKnowledge ----
  addKnowledge(input, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','REVIEWER','ADMIN'], 'knowledge.add')
    if (!isObject(input)) throw new DesignCoreError('E_INPUT_INVALID', 'knowledge input required')
    for (const f of ['knowledgeClass','statement','domain','jurisdiction','reviewStatus']) if (typeof input[f] !== 'string' || !input[f]) throw new DesignCoreError('E_INPUT_INCOMPLETE', `knowledge.${f} required`)
    if (!['K1_LAW','K2_SCIENCE','K3_STANDARD','K4_HEURISTIC','K5_THEORY','K6_SOFTWARE_TECH','K7_VERIFIED_CASE','K8_ASSUMPTION'].includes(input.knowledgeClass)) throw new DesignCoreError('E_INPUT_INVALID','invalid knowledgeClass')
    if (!Array.isArray(input.sourceRefs) || !input.sourceRefs.length) throw new DesignCoreError('E_INPUT_INCOMPLETE','knowledge.sourceRefs required')
    if (!['A','B','C','D'].includes(input.evidenceGrade)) throw new DesignCoreError('E_INPUT_INVALID','knowledge.evidenceGrade A-D required')
    const id = newId('dk')
    const { revision } = this._commit(a, `knowledge add ${id}`, (next, ctx) => {
      next.records.knowledge[id] = { id, schema:'maibuild/design-core/DesignKnowledge/1', ...deepClone(input), version: 1, reviewStatus: input.reviewStatus, createdAt: ctx.at, createdBy: a.id, revisionRef: ctx.revisionId }
      return { id }
    })
    return { knowledge: this.getKnowledge(id), revision }
  }
  getKnowledge(id) { return this.state.records.knowledge[id] ? deepClone(this.state.records.knowledge[id]) : null }
  listKnowledge() { return deepClone(Object.values(this.state.records.knowledge)) }

  // ---- Evidence ----
  addEvidence(input, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','REVIEWER','APPROVER','ADMIN'], 'evidence.add')
    assertEvidenceInput(input)
    const id = newId('ev')
    const { revision } = this._commit(a, `evidence add ${id}`, (next, ctx) => {
      const rec = { id, schema:'maibuild/design-core/EvidenceRecord/1', ...deepClone(input), recordedAt: ctx.at, recordedBy: a.id, revisionRef: ctx.revisionId, contentHash: sha256(input) }
      next.records.evidence[id] = rec
      return { id }
    })
    return { evidence: this.getEvidence(id), revision }
  }
  getEvidence(id) { return this.state.records.evidence[id] ? deepClone(this.state.records.evidence[id]) : null }
  listEvidence() { return deepClone(Object.values(this.state.records.evidence)) }

  // ---- DesignMethod registry ----
  registerMethod(contract, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','ADMIN'], 'method.register')
    validateMethodContract(contract)
    if (this.state.records.methods[contract.id]) throw new DesignCoreError('E_CONFLICT', `method id already exists: ${contract.id}`)
    const record = ({ ...deepClone(contract), schema:'maibuild/design-core/DesignMethod/1', lifecycleState:'DRAFT', lifecycleHistory:[], gateRecords:{}, createdBy:a.id, createdAt:this._now() })
    const { revision } = this._commit(a, `method register ${contract.id}`, (next, ctx) => {
      record.createdAt = ctx.at; record.revisionRef = ctx.revisionId
      record.lifecycleHistory.push({ transitionId: newId('tr'), from: null, to: 'DRAFT', at: ctx.at, actorId: a.id, note: 'registered' })
      next.records.methods[record.id] = record
      return { id: record.id }
    })
    return { method: this.getMethod(record.id), revision }
  }
  getMethod(id) { return this.state.records.methods[id] ? deepClone(this.state.records.methods[id]) : null }
  listMethods({ state = null, domain = null } = {}) {
    return Object.values(this.state.records.methods).filter((m) => (!state || m.lifecycleState === state) && (!domain || m.domain.includes(domain))).map((m) => deepClone(m))
  }
  executionEligibility(methodId, at = this.clock()) {
    const m = this.state.records.methods[methodId]
    if (!m) return { eligible:false, code:'E_NOT_FOUND', reasons:[{code:'E_NOT_FOUND', message:'method not found'}] }
    const reasons = []
    if (m.lifecycleState !== 'ACTIVE') reasons.push({ code:'E_METHOD_NOT_ACTIVE', message:`method lifecycleState=${m.lifecycleState}; only ACTIVE can execute` })
    if (m.lifecycleState === 'ACTIVE') {
      const gate = m.gateRecords?.ACTIVE
      const until = gate?.validUntil ? new Date(gate.validUntil).getTime() : NaN
      if (!gate || !gate.activationRef || !Number.isFinite(until) || until <= nowMs(at)) reasons.push({ code:'E_METHOD_NOT_EXECUTABLE', message:'ACTIVE gate lacks current validUntil/activation' })
      const validationGate = m.gateRecords?.VALIDATED
      if (!validationGate?.validationRef) reasons.push({ code:'E_METHOD_NOT_EXECUTABLE', message:'no accepted validation gate' })
      for (const c of m.toolCapabilities.filter((c) => c.required)) {
        const key = `${c.capabilityId}@${c.version}`
        const cap = this.capabilities.get(key)
        if (!cap || cap.status !== 'ACTIVE') reasons.push({ code:'E_TOOL_UNAVAILABLE', message:`required capability unavailable: ${key}` })
      }
      for (const s of m.steps) if (!this.capabilities.has(s.toolCapability)) reasons.push({ code:'E_TOOL_UNAVAILABLE', message:`step capability unavailable: ${s.toolCapability}` })
    }
    return { eligible: reasons.length === 0, code: reasons[0]?.code || null, reasons }
  }
  transitionMethod(id, transition, actor) {
    const a = assertActor(actor)
    const m = this.state.records.methods[id]
    if (!m) throw new DesignCoreError('E_NOT_FOUND', `method not found: ${id}`)
    const to = transition?.to
    if (!STATES.includes(to)) throw new DesignCoreError('E_INPUT_INVALID', `unknown target lifecycleState: ${to}`)
    const allowed = ALLOWED_BY_PAIR.get(`${m.lifecycleState}->${to}`)
    if (!allowed) throw new DesignCoreError('E_METHOD_STATE_TRANSITION', `illegal lifecycle transition ${m.lifecycleState}->${to}`, { from:m.lifecycleState, to, illegalSetSource:'mbp/design-core/contracts/lifecycle-state-machine.json' })
    requireRole(a, allowed.roles, `method.transition ${m.lifecycleState}->${to}`)
    if (['REVIEWED','TESTED','VALIDATED'].includes(to) && a.id === m.createdBy) throw new DesignCoreError('E_NOT_INDEPENDENT', 'review/test/validation actor must differ from method author', { methodId:id, authorId:m.createdBy, actorId:a.id })
    const missing = missingFields(transition, allowed.required)
    if (missing.length) throw new DesignCoreError('E_METHOD_GATE_EVIDENCE_REQUIRED', `transition ${m.lifecycleState}->${to} missing gate fields`, { missing, gate:allowed.gate })
    if (transition.evidenceRefs !== undefined) {
      if (!Array.isArray(transition.evidenceRefs) || transition.evidenceRefs.some((e) => !this.state.records.evidence[e])) throw new DesignCoreError('E_METHOD_GATE_EVIDENCE_REQUIRED', 'evidenceRefs must reference existing EvidenceRecords')
    }
    if (to === 'ACTIVE') {
      const until = new Date(transition.validUntil).getTime()
      if (!Number.isFinite(until) || until <= nowMs(this.clock())) throw new DesignCoreError('E_INPUT_INVALID', 'ACTIVE validUntil must be in the future')
      if (!Array.isArray(transition.scope) || !transition.scope.length) throw new DesignCoreError('E_METHOD_GATE_EVIDENCE_REQUIRED', 'ACTIVE requires scope array', { missing: ['scope'] })
    }
    const { revision } = this._commit(a, `method ${id}: ${m.lifecycleState} -> ${to}`, (next, ctx) => {
      const rec = next.records.methods[id]
      const from = rec.lifecycleState
      rec.lifecycleState = to
      rec.gateRecords = rec.gateRecords || {}
      const gateRec = { ...deepClone(transition), from, to, gate: allowed.gate, at: ctx.at, actorId: a.id, transitionId: newId('tr'), revisionRef: ctx.revisionId }
      rec.gateRecords[to] = gateRec
      rec.lifecycleHistory.push({ transitionId: gateRec.transitionId, from, to, at: ctx.at, actorId: a.id, gate: allowed.gate, evidenceRefs: transition.evidenceRefs || [] })
      rec.revisionRef = ctx.revisionId
      return { methodId: id, from, to }
    })
    return { method: this.getMethod(id), revision }
  }

  // ---- DesignIntent ----
  createIntent(input, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','ADMIN'], 'intent.create')
    assertIntentPayload(input)
    const id = newId('di')
    const { revision } = this._commit(a, `intent create ${id}`, (next, ctx) => {
      next.records.intents[id] = { id, schema:'maibuild/design-core/DesignIntent/1', ...deepClone(input), version:1, status:'DRAFT', createdBy:a.id, createdAt:ctx.at, updatedAt:ctx.at, revisionRef:ctx.revisionId }
      return { id }
    })
    return { intent: this.getIntent(id), revision }
  }
  getIntent(id) { return this.state.records.intents[id] ? deepClone(this.state.records.intents[id]) : null }
  freezeIntent(id, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','ADMIN'], 'intent.freeze')
    const intent = this.state.records.intents[id]
    if (!intent) throw new DesignCoreError('E_NOT_FOUND', `intent not found: ${id}`)
    if (intent.status !== 'DRAFT') throw new DesignCoreError('E_INTENT_NOT_DRAFT', `intent status=${intent.status}; freeze requires DRAFT`)
    if (intent.evidenceRefs && intent.evidenceRefs.some((e) => !this.state.records.evidence[e])) throw new DesignCoreError('E_EVIDENCE_REQUIRED', 'intent references missing evidence', { evidenceRefs:intent.evidenceRefs })
    const { revision } = this._commit(a, `intent freeze ${id}`, (next, ctx) => {
      const i = next.records.intents[id]; i.status = 'FROZEN_FOR_RUN'; i.frozenAt = ctx.at; i.frozenBy = a.id; i.revisionRef = ctx.revisionId; return { id }
    })
    return { intent: this.getIntent(id), revision }
  }
  reviseIntent(id, patch, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','ADMIN'], 'intent.revise')
    const old = this.state.records.intents[id]
    if (!old) throw new DesignCoreError('E_NOT_FOUND', `intent not found: ${id}`)
    const allowedKeys = ['title','goal','domain','inputs','evidenceRefs','constraints','objectives','acceptanceCriteria','methodId','notes']
    if (!isObject(patch) || Object.keys(patch).some((k) => !allowedKeys.includes(k))) throw new DesignCoreError('E_INPUT_INVALID','intent patch has unsupported keys',{allowed:allowedKeys})
    const { revision } = this._commit(a, `intent revise ${id}`, (next, ctx) => {
      const i = next.records.intents[id]
      Object.assign(i, deepClone(patch)); i.version = (i.version||1)+1; i.status = 'DRAFT'; i.updatedAt = ctx.at; i.updatedBy = a.id; i.supersedesVersion = old.version; i.revisionRef = ctx.revisionId; return { id, version:i.version }
    })
    return { intent:this.getIntent(id), revision }
  }
  eligibleMethods(intentId, at = this.clock()) {
    const intent = this.state.records.intents[intentId]
    if (!intent) return []
    return Object.values(this.state.records.methods).filter((m) => {
      const domain = m.domain.includes(intent.domain) || m.domain.includes('generic')
      return domain && this.executionEligibility(m.id, at).eligible
    }).map((m) => m.id)
  }

  // ---- Evaluation plans and evidence ----
  createEvaluationPlan(input, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','REVIEWER','ADMIN'], 'evaluation.plan')
    if (!isObject(input) || !Array.isArray(input.dimensions) || !input.dimensions.length) throw new DesignCoreError('E_INPUT_INCOMPLETE','evaluation plan needs dimensions[]')
    for (const d of input.dimensions) if (!d || !d.dimensionId || !d.name || !d.metric) throw new DesignCoreError('E_INPUT_INCOMPLETE','each dimension needs dimensionId/name/metric')
    const id = newId('de')
    const { revision } = this._commit(a, `evaluation plan ${id}`, (next, ctx) => {
      next.records.evaluations[id] = { id, schema:'maibuild/design-core/DesignEvaluation/1', ...deepClone(input), rubricVersion: input.rubricVersion || 'a1-v1', status:'PRE_REGISTERED', preRegisteredAt:ctx.at, createdBy:a.id, createdAt:ctx.at, revisionRef:ctx.revisionId }
      return { id }
    })
    return { evaluation: this.getEvaluationPlan(id), revision }
  }
  getEvaluationPlan(id) { return this.state.records.evaluations[id] ? deepClone(this.state.records.evaluations[id]) : null }
  getEvaluationRecord(id) { return this.state.records.evaluationRecords[id] ? deepClone(this.state.records.evaluationRecords[id]) : null }
  listEvaluationRecords() { return deepClone(Object.values(this.state.records.evaluationRecords)) }
  getExecution(id) { return this.state.records.executions[id] ? deepClone(this.state.records.executions[id]) : null }
  listExecutions() { return deepClone(Object.values(this.state.records.executions)) }
  getDecision(id) { return this.state.records.decisions[id] ? deepClone(this.state.records.decisions[id]) : null }
  listDecisions() { return deepClone(Object.values(this.state.records.decisions)) }

  async runIntent(args) {
    const intent = this.state.records.intents[args?.intentId]
    if (!intent) throw new DesignCoreError('E_NOT_FOUND', `intent not found: ${args?.intentId}`)
    let methodId = args.methodId
    if (!methodId) {
      const candidates = this.eligibleMethods(intent.id)
      if (candidates.length === 0) throw new DesignCoreError('E_NO_ELIGIBLE_METHOD', 'no ACTIVE executable method matches intent domain', { domain: intent.domain })
      methodId = candidates[0]
    }
    return this.runMethod({ ...args, methodId })
  }

  async runMethod(args) {
    const a = assertActor(args.actor); requireRole(a, ['DESIGNER','ADMIN'], 'design.run')
    const { intentId, methodId, evaluationPlanId, inputs, idempotencyKey, baseRevisionRef = null } = args
    if (typeof idempotencyKey !== 'string' || !idempotencyKey) throw new DesignCoreError('E_INPUT_INCOMPLETE', 'idempotencyKey required')
    if (baseRevisionRef !== null && baseRevisionRef !== this.state.currentRevisionId) throw new DesignCoreError('E_REVISION_STALE', 'baseRevisionRef is not current', { baseRevisionRef, currentRevisionId: this.state.currentRevisionId })
    const startRevision = this.state.currentRevisionId
    const intent = this.state.records.intents[intentId]
    if (!intent) throw new DesignCoreError('E_NOT_FOUND', `intent not found: ${intentId}`)
    if (intent.status !== 'FROZEN_FOR_RUN') throw new DesignCoreError('E_INTENT_NOT_FROZEN', `intent ${intentId} is ${intent.status}; freeze before run`)
    const method = this.state.records.methods[methodId]
    if (!method) throw new DesignCoreError('E_NOT_FOUND', `method not found: ${methodId}`)
    if (!method.domain.includes(intent.domain) && !method.domain.includes('generic')) throw new DesignCoreError('E_CAPABILITY_MISMATCH', 'method domain does not match intent', { intentDomain:intent.domain, methodDomain:method.domain })
    const plan = this.state.records.evaluations[evaluationPlanId]
    if (!plan) throw new DesignCoreError('E_NOT_FOUND', `evaluation plan not found: ${evaluationPlanId}`)
    if (!Array.isArray(plan.dimensions) || !plan.dimensions.length) throw new DesignCoreError('E_INPUT_INVALID', 'evaluation plan has no dimensions')
    if (!isObject(inputs)) throw new DesignCoreError('E_INPUT_INCOMPLETE', 'inputs object required')
    const requestHash = sha256(stableStringify({ intentId, methodId, inputs, evaluationPlanId }))
    const idem = this.state.idempotency?.[idempotencyKey]
    if (idem) {
      if (idem.requestHash !== requestHash) throw new DesignCoreError('E_IDEMPOTENCY_CONFLICT', 'same idempotencyKey reused with different request', { idempotencyKey })
      const ex = this.getExecution(idem.executionId)
      if (!ex) throw new DesignCoreError('E_IDEMPOTENCY_STALE', 'idempotent result no longer in current snapshot')
      return { ok: ex.outcome.executionStatus === 'SUCCEEDED', idempotentReplay: true, execution: ex, evaluationRecords: ex.outcome?.evaluationRecordRefs?.map((id) => this.getEvaluationRecord(id)).filter(Boolean) || [] }
    }
    const elig = this.executionEligibility(methodId)
    if (!elig.eligible) return this._blockedAttempt({ actor:a, intent, method, evaluationPlanId, inputs, idempotencyKey, requestHash, startRevision, code:elig.code || 'E_METHOD_NOT_EXECUTABLE', message:elig.reasons.map((r) => r.message).join('; '), reasons:elig.reasons })
    if (method.executionClass === 'ADVISORY_ONLY') return this._blockedAttempt({ actor:a, intent, method, evaluationPlanId, inputs, idempotencyKey, requestHash, startRevision, code:'E_METHOD_NOT_EXECUTABLE', message:'ADVISORY_ONLY methods cannot be executed as automated checks', reasons:[{ code:'E_METHOD_NOT_EXECUTABLE', message:'ADVISORY_ONLY is not an automatic executable verdict' }] })

    const executionId = newId('dx')
    const runEvidenceId = newId('ev')
    const inputsHash = sha256(stableStringify(inputs))
    const evidenceRefs = Array.isArray(inputs.evidenceRefs) ? inputs.evidenceRefs : []
    const resolvedEvidence = evidenceRefs.map((id) => this.state.records.evidence[id])
    const availableEvidence = resolvedEvidence.filter(Boolean).map(copyEvidenceRequired)
    const stepResults = []
    let outcome = null
    let evaluationRecordId = null
    let failedError = null
    let prior = null
    try {
      for (const step of method.steps) {
        if (args.signal?.aborted) throw new DesignCoreError('E_CANCELLED', 'execution aborted by external signal')
        const capKey = step.toolCapability
        const cap = this.capabilities.get(capKey)
        if (!cap) throw new DesignCoreError('E_TOOL_UNAVAILABLE', `capability unavailable: ${capKey}`, { capability: capKey })
        const t0 = Date.now()
        const out = await withTimeout(cap.handler({ inputs, method, step, previous: prior, evidence: availableEvidence, intent, actor: a }), args.timeoutMs || step.timeoutMs || 2000, capKey)
        if (args.signal?.aborted) throw new DesignCoreError('E_CANCELLED', 'execution aborted by external signal')
        stepResults.push({ stepId: step.id, op: step.op, capability: capKey, capabilityVersion: cap.version, status: 'OK', elapsedMs: Date.now() - t0, output: deepClone(out), outputHash: sha256(out) })
        prior = out
      }
      const final = prior || {}
      const es = final.evaluationStatus || 'NOT_VERIFIED'
      const rs = final.resultStatus || 'UNDETERMINED'
      const evidenceStatus = final.evidenceStatus || 'INSUFFICIENT'
      outcome = {
        executionStatus: 'SUCCEEDED',
        resultStatus: rs,
        evaluationStatus: es,
        errorCode: final.errorCode === undefined ? null : final.errorCode,
        evidenceStatus,
        summary: es === 'FAIL' && rs === 'INFEASIBLE' ? 'normal execution completed with proven infeasible result' : `normal execution completed: ${es}/${rs}`,
        missingRequirements: [], limitations: final.limitations || [],
        observedValue: final.observedValue, threshold: final.threshold,
        evaluationRecordRefs: [],
      }
    } catch (e) {
      failedError = e instanceof Error ? e : new Error(String(e))
      const co = convertCompErrorToOutcome(failedError)
      outcome = { ...co, missingRequirements: failedError.code === 'E_INPUT_INCOMPLETE' ? [failedError.message] : [], limitations: [failedError.message], evaluationRecordRefs: [] }
      stepResults.push({ stepId: method.steps[stepResults.length]?.id || null, status: 'ERROR', errorCode: failedError.code || 'E_TOOL_ERROR', message: failedError.message })
    }
    // async race guard: if another mutation happened while awaiting, no write
    if (this.state.currentRevisionId !== startRevision) throw new DesignCoreError('E_REVISION_STALE', 'state changed while execution was in flight', { startRevision, currentRevisionId: this.state.currentRevisionId })

    const worker = (next, ctx) => {
      const evidenceRec = { id: runEvidenceId, schema:'maibuild/design-core/EvidenceRecord/1', claim:`inputs and provenance for execution ${executionId}`, source:{type:'DESIGN_CORE_RUN', title:'Design Core A1 run input and tool trace', publisher:'MAIBuild Design Core A1', urlOrRef:`design-core://execution/${executionId}`, versionOrDate:'1', accessedAt:ctx.at}, evidenceGrade:'C', domain:'design-core', jurisdiction:'INTERNAL_TEST', applicability:'controlled A1 test / not field evidence', recordedAt:ctx.at, recordedBy:a.id, confidence:'deterministic-hash', reviewStatus:'ACTIVE', revisionRef:ctx.revisionId, contentHash:sha256({inputsHash,stepResults}) }
      next.records.evidence[runEvidenceId] = evidenceRec
      const execution = { id:executionId, schema:'maibuild/design-core/DesignExecution/1', intentRef:{id:intent.id,version:intent.version}, methodRef:{id:method.id,version:method.version,lifecycleState:method.lifecycleState}, actor:a.id, inputEvidenceRefs:evidenceRefs, inputsHash, inputsSnapshot:deepClone(inputs), stepResults, outcome:{...outcome, evidenceRefs:[runEvidenceId], evaluationRecordRefs:[]}, createdAt:ctx.at, revisionRef:ctx.revisionId }
      next.records.executions[executionId] = execution
      if (outcome.executionStatus === 'SUCCEEDED') {
        evaluationRecordId = newId('er')
        // A1 automatic dimension: the plan's first dimension labels the feasibility evaluation. Other dimensions remain un-evaluated until a dedicated evaluator records them.
        const dim = plan.dimensions[0]
        const er = { id:evaluationRecordId, schema:'maibuild/design-core/EvaluationRecord/1', evaluationRef:plan.id, candidateRef:executionId, revisionRef:ctx.revisionId, dimensionId:dim.dimensionId, methodRef:{id:method.id,version:method.version}, evaluationStatus:outcome.evaluationStatus, resultStatus:outcome.resultStatus, evidenceStatus:outcome.evidenceStatus, errorCode:outcome.errorCode, observedValue:outcome.observedValue ?? null, unit:'boolean', threshold:outcome.threshold ?? dim.threshold ?? null, evidenceRefs:[...evidenceRefs, runEvidenceId], evaluator:{type:'AUTO_DETERMINISTIC', id:`runner:${method.id}`, independent:false}, inputsHash, evaluatedAt:ctx.at, executionRef:executionId, limitations:outcome.limitations || [] }
        next.records.evaluationRecords[evaluationRecordId] = er
        execution.outcome.evaluationRecordRefs = [evaluationRecordId]
        execution.evaluationRecordRefs = [evaluationRecordId]
        outcome.evaluationRecordRefs = [evaluationRecordId]
      }
      next.idempotency[idempotencyKey] = { requestHash, executionId, revisionId:ctx.revisionId, createdAt:ctx.at }
      return { executionId, evaluationRecordId }
    }
    const { revision } = this._commit(a, `execute ${method.id} for ${intent.id}`, worker, { baseRevisionRef: startRevision })
    const execution = this.getExecution(executionId)
    const er = evaluationRecordId ? this.getEvaluationRecord(evaluationRecordId) : null
    return { ok: execution.outcome.executionStatus === 'SUCCEEDED', idempotentReplay:false, execution, evaluationRecords: er ? [er] : [], revision }
  }

  _blockedAttempt({ actor, intent, method, evaluationPlanId, inputs, idempotencyKey, requestHash, startRevision, code, message, reasons }) {
    const executionId = newId('dx')
    const evidenceId = newId('ev')
    const outcome = { executionStatus: code === 'E_METHOD_NOT_ACTIVE' ? 'BLOCKED' : (code === 'E_INPUT_INCOMPLETE' ? 'WAITING_INPUT' : 'BLOCKED'), resultStatus:'UNDETERMINED', evaluationStatus:'NOT_VERIFIED', errorCode:code, evidenceStatus:'INSUFFICIENT', summary:message, missingRequirements:[], limitations:reasons.map((r) => r.message), evaluationRecordRefs:[] }
    const worker = (next, ctx) => {
      next.records.evidence[evidenceId] = { id:evidenceId, schema:'maibuild/design-core/EvidenceRecord/1', claim:`blocked execution attempt ${executionId}: ${code}`, source:{type:'DESIGN_CORE_BLOCK', title:'method eligibility denial evidence', publisher:'MAIBuild Design Core A1', urlOrRef:`design-core://execution/${executionId}`, versionOrDate:'1', accessedAt:ctx.at}, evidenceGrade:'C', domain:'design-core', jurisdiction:'INTERNAL_TEST', applicability:'method execution eligibility', recordedAt:ctx.at, recordedBy:actor.id, confidence:'state-snapshot', reviewStatus:'ACTIVE', revisionRef:ctx.revisionId, contentHash:sha256({code, methodId:method.id, lifecycleState:method.lifecycleState}) }
      next.records.executions[executionId] = { id:executionId, schema:'maibuild/design-core/DesignExecution/1', intentRef:{id:intent.id,version:intent.version}, methodRef:{id:method.id,version:method.version,lifecycleState:method.lifecycleState}, actor:actor.id, inputsHash:sha256(stableStringify(inputs)), inputsSnapshot:deepClone(inputs), stepResults:[], outcome, blockedReasons:deepClone(reasons), createdAt:ctx.at, revisionRef:ctx.revisionId }
      next.idempotency[idempotencyKey] = { requestHash, executionId, revisionId:ctx.revisionId, createdAt:ctx.at }
      return { executionId }
    }
    const { revision } = this._commit(actor, `blocked execution attempt ${method.id}: ${code}`, worker, { baseRevisionRef: startRevision })
    return { ok:false, idempotentReplay:false, execution:this.getExecution(executionId), evaluationRecords:[], error:{code,message,details:reasons}, revision }
  }

  recordEvaluation(input, actor) {
    const a = assertActor(actor); requireRole(a, ['REVIEWER','APPROVER','ADMIN'], 'evaluation.record')
    if (!isObject(input)) throw new DesignCoreError('E_INPUT_INVALID','evaluation record payload required')
    if (!input.evaluationRef || !this.state.records.evaluations[input.evaluationRef]) throw new DesignCoreError('E_NOT_FOUND','evaluationRef plan not found')
    if (!input.candidateRef || !this.state.records.executions[input.candidateRef]) throw new DesignCoreError('E_NOT_FOUND','candidate/executionRef not found')
    if (!input.dimensionId) throw new DesignCoreError('E_INPUT_INCOMPLETE','dimensionId required')
    if (!this.state.records.evaluations[input.evaluationRef].dimensions.some((d) => d.dimensionId === input.dimensionId)) throw new DesignCoreError('E_INPUT_INVALID','dimensionId is not in pre-registered evaluation plan')
    const allowedEval = ['PASS','FAIL','NOT_VERIFIED','ASSUMPTION_BASED','NOT_APPLICABLE']
    const allowedResult = ['FEASIBLE','FEASIBLE_CONDITIONAL','INFEASIBLE','UNDETERMINED','PENDING_PROFESSIONAL','NOT_APPLICABLE']
    const allowedEvidence = ['SUFFICIENT','PROVISIONAL','INSUFFICIENT','AWAITING_REVIEW','NOT_APPLICABLE']
    if (!allowedEval.includes(input.evaluationStatus)) throw new DesignCoreError('E_INPUT_INVALID','invalid evaluationStatus')
    if (!allowedResult.includes(input.resultStatus)) throw new DesignCoreError('E_INPUT_INVALID','invalid resultStatus')
    if (!allowedEvidence.includes(input.evidenceStatus)) throw new DesignCoreError('E_INPUT_INVALID','invalid evidenceStatus')
    if (!Array.isArray(input.evidenceRefs) || input.evidenceRefs.some((id) => !this.state.records.evidence[id])) throw new DesignCoreError('E_EVIDENCE_REQUIRED','evidenceRefs must reference existing EvidenceRecords')
    if (input.evaluationStatus === 'PASS' && (input.evidenceStatus !== 'SUFFICIENT' || input.evidenceRefs.length === 0)) throw new DesignCoreError('E_EVIDENCE_REQUIRED','PASS requires SUFFICIENT evidence and evidenceRefs')
    const e = input.evaluator || {}
    if (!e.type || !e.id) throw new DesignCoreError('E_INPUT_INCOMPLETE','evaluator {type,id,independent} required')
    const id = newId('er')
    const { revision } = this._commit(a, `evaluation record ${id}`, (next, ctx) => {
      next.records.evaluationRecords[id] = { id, schema:'maibuild/design-core/EvaluationRecord/1', evaluationRef:input.evaluationRef, candidateRef:input.candidateRef, revisionRef:ctx.revisionId, dimensionId:input.dimensionId, methodRef:input.methodRef || null, evaluationStatus:input.evaluationStatus, resultStatus:input.resultStatus, evidenceStatus:input.evidenceStatus, errorCode:input.errorCode ?? null, observedValue:input.observedValue ?? null, unit:input.unit || null, threshold:input.threshold ?? null, evidenceRefs:[...new Set(input.evidenceRefs)], evaluator:{type:e.type,id:e.id,independent:e.independent === true}, inputsHash:sha256(input), evaluatedAt:ctx.at, executionRef:input.candidateRef, limitations:input.limitations || [], revisionRef:ctx.revisionId, createdBy:a.id }
      return { id }
    })
    return { evaluationRecord:this.getEvaluationRecord(id), revision }
  }

  // ---- decisions ----
  proposeDecision(input, actor) {
    const a = assertActor(actor); requireRole(a, ['DESIGNER','ADMIN'], 'decision.propose')
    if (!isObject(input)) throw new DesignCoreError('E_INPUT_INVALID','decision payload required')
    const exec = this.state.records.executions[input.executionRef]
    if (!exec) throw new DesignCoreError('E_NOT_FOUND','executionRef not found')
    const evalIds = input.evaluationRefs || []
    if (!Array.isArray(evalIds) || !evalIds.length || evalIds.some((id) => !this.state.records.evaluationRecords[id])) throw new DesignCoreError('E_EVIDENCE_REQUIRED','decision requires existing evaluationRefs')
    if (!input.rationale || !input.owner) throw new DesignCoreError('E_INPUT_INCOMPLETE','decision requires rationale and owner')
    const id = newId('dec')
    const { revision } = this._commit(a, `provisional decision ${id}`, (next, ctx) => {
      next.records.decisions[id] = { id, schema:'maibuild/design-core/DecisionRecord/1', version:1, intentRef:exec.intentRef, executionRef:exec.id, candidateRefs: input.candidateRefs || [], chosenCandidateRef: input.chosenCandidateRef ?? null, decisionType:'PROVISIONAL', rationale:input.rationale, criteriaRefs: input.criteriaRefs || [], evaluationRefs:evalIds, rejectedReasons: input.rejectedReasons || [], residualRisks: input.residualRisks || [], unknownRefs: input.unknownRefs || [], owner:input.owner, approverRefs:[], conditions:input.conditions || [], createdAt:ctx.at, createdBy:a.id, revisionRef:ctx.revisionId, resultRevisionRef: this.state.currentRevisionId, supersedes:null }
      return { id }
    })
    return { decision:this.getDecision(id), revision }
  }
  approveDecision(id, { actor, conditions = [], note = '' } = {}) {
    const a = assertActor(actor); requireRole(a, ['APPROVER','ADMIN'], 'decision.approve')
    const old = this.state.records.decisions[id]
    if (!old) throw new DesignCoreError('E_NOT_FOUND',`decision not found: ${id}`)
    if (old.decisionType !== 'PROVISIONAL') throw new DesignCoreError('E_DECISION_NOT_PROVISIONAL','only PROVISIONAL decision can be approved')
    if (a.id === old.createdBy) throw new DesignCoreError('E_NOT_INDEPENDENT','proposer cannot approve own decision')
    const newIdVal = newId('dec')
    const { revision } = this._commit(a, `approve decision ${id} by ${a.id}`, (next, ctx) => {
      next.records.decisions[newIdVal] = { ...deepClone(old), id:newIdVal, version:(old.version||1)+1, decisionType:'APPROVED', approverRefs:[{id:a.id, role:'APPROVER', at:ctx.at, note}], conditions:[...old.conditions, ...deepClone(conditions)], approvedAt:ctx.at, createdAt:ctx.at, createdBy:a.id, revisionRef:ctx.revisionId, resultRevisionRef: old.resultRevisionRef, supersedes:id }
      return { id:newIdVal }
    })
    return { decision:this.getDecision(newIdVal), revision }
  }
  traceDecision(id) {
    const d = this.state.records.decisions[id]
    if (!d) throw new DesignCoreError('E_NOT_FOUND',`decision not found: ${id}`)
    const evals = (d.evaluationRefs || []).map((eid) => this.state.records.evaluationRecords[eid]).filter(Boolean)
    const exec = this.state.records.executions[d.executionRef]
    const evidenceIds = [...new Set(evals.flatMap((e) => e.evidenceRefs || []))]
    const evidence = evidenceIds.map((eid) => this.state.records.evidence[eid]).filter(Boolean)
    return { decision:deepClone(d), evaluationRecords:deepClone(evals), evidenceRecords:deepClone(evidence), execution:deepClone(exec || null), method: exec ? deepClone(this.state.records.methods[exec.methodRef.id] || null) : null, intent: exec ? deepClone(this.state.records.intents[exec.intentRef.id] || null) : null, inputs: exec ? deepClone(exec.inputsSnapshot) : null }
  }
}

export function openDesignCore(opts) { return new DesignCore(opts) }
export { DesignCore, LIFECYCLE, STATES, ALLOWED, ALLOWED_BY_PAIR }
