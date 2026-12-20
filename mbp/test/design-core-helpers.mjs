import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDesignCore, AREA_METHOD_CONTRACT } from '../design-core/index.mjs'

export const ADMIN = { id: 'actor:admin', roles: ['ADMIN'] }
export const DESIGNER = { id: 'actor:designer', roles: ['DESIGNER'] }
export const REVIEWER = { id: 'actor:reviewer', roles: ['REVIEWER'] }
export const APPROVER = { id: 'actor:approver', roles: ['APPROVER'] }
export const VIEWER = { id: 'actor:viewer', roles: ['VIEWER'] }

export function newCore() {
  const dir = mkdtempSync(join(tmpdir(), 'maibuild-design-core-a1-'))
  const core = openDesignCore({ dir })
  return { core, dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

export function evidenceInput(over = {}) {
  return {
    claim: 'controlled A1 test input basis; not field evidence',
    source: { type: 'A1_TEST_FIXTURE', title: 'controlled A1 test input', publisher: 'MAIBuild test suite', urlOrRef: 'test://a1/controlled', versionOrDate: '1', accessedAt: '2026-12-21' },
    evidenceGrade: 'C', domain: 'generic', jurisdiction: 'TEST_ONLY', applicability: 'controlled A1 test only', confidence: 'high', reviewStatus: 'ACTIVE',
    ...over,
  }
}

export function addEvidence(core, over = {}, actor = REVIEWER) {
  return core.addEvidence(evidenceInput(over), actor).evidence
}

/** Register then perform the complete, evidence-gated lifecycle to ACTIVE. */
export function activateAreaMethod(core, { contract = AREA_METHOD_CONTRACT, validUntil = new Date(Date.now() + 3600_000).toISOString() } = {}) {
  const reg = core.registerMethod(structuredClone(contract), ADMIN)
  const id = contract.id
  const evReview = addEvidence(core, { claim: `review evidence for ${id}`, domain: 'design-core' })
  core.transitionMethod(id, { to: 'REVIEWED', actor: REVIEWER, evidenceRefs: [evReview.id], reviewRef: `review:${id}:1` }, REVIEWER)
  core.transitionMethod(id, { to: 'IMPLEMENTED', actor: ADMIN, implementationRef: `implementation:${id}:1` }, ADMIN)
  const evTest = addEvidence(core, { claim: `contract test evidence for ${id}`, domain: 'design-core' })
  core.transitionMethod(id, { to: 'TESTED', actor: REVIEWER, testRefs: [`test:${id}:1`], evidenceRefs: [evTest.id] }, REVIEWER)
  const evVal = addEvidence(core, { claim: `independent validation evidence for ${id}`, domain: 'design-core' })
  core.transitionMethod(id, { to: 'VALIDATED', actor: REVIEWER, validationRef: `validation:${id}:1`, evidenceRefs: [evVal.id] }, REVIEWER)
  const evAct = addEvidence(core, { claim: `activation approval for ${id}`, domain: 'design-core' })
  core.transitionMethod(id, { to: 'ACTIVE', actor: APPROVER, activationRef: `activation:${id}:1`, validUntil, scope: ['controlled A1 test only'], evidenceRefs: [evAct.id] }, APPROVER)
  return core.getMethod(contract.id)
}

export function areaPlan(core) {
  return core.createEvaluationPlan({ rubricVersion: 'a1-v1', dimensions: [{ dimensionId: 'area_feasibility', name: 'Area interval feasibility', metric: 'rangeFeasibility', threshold: 'sum(min) <= totalAreaM2 <= sum(max)' }, { dimensionId: 'professional_review', name: 'Professional relevance review (not performed automatically)', metric: 'professionalJudgement', evaluatorType: 'PROFESSIONAL_REVIEW' }] }, DESIGNER).evaluation
}

export function areaIntent(core, { title = 'A1 controlled area feasibility intent', evidenceRefs = [] } = {}) {
  return core.createIntent({ title, goal: 'check whether area intervals can sum to a target (controlled numerical test)', domain: 'generic', inputs: {}, evidenceRefs, methodId: AREA_METHOD_CONTRACT.id }, DESIGNER).intent
}

export const FEASIBLE_INPUT = { totalAreaM2: 100, ranges: [{ program: 'a', min: 20, max: 50 }, { program: 'b', min: 30, max: 70 }] }
export const INFEASIBLE_INPUT = { totalAreaM2: 10, ranges: [{ program: 'a', min: 20, max: 50 }, { program: 'b', min: 30, max: 70 }] }
export const INFEASIBLE_MAX_INPUT = { totalAreaM2: 200, ranges: [{ program: 'a', min: 20, max: 50 }, { program: 'b', min: 30, max: 70 }] }

/** Prepare frozen intent + pre-registered plan for the activated area method. */
export function prepareAreaCase(core, { title, evidenceRefs = [], plan = null, intent = null } = {}) {
  const p = plan || areaPlan(core)
  const i = intent || areaIntent(core, { title: title || 'A1 controlled area intent', evidenceRefs })
  if (i.status === 'DRAFT') core.freezeIntent(i.id, DESIGNER)
  return { plan: p, intent: i }
}
