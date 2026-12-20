// A3-2-T2 integrated validation wrapper. Keeps the A3-1S deterministic 20 checks
// as authoritative base checks, adds explicit machine-decidable capacity checks
// and exposes provisional target out-of-range facts separately from formal FAIL.
import { validateDesignProject, evaluateDesign, designView } from '../../src/design.mjs'

const STATUSES = ['PASS','FAIL','NOT_VERIFIED','ASSUMPTION_BASED','NOT_APPLICABLE']

export function capacityChecks(request, evaluation) {
  const m = new Map((evaluation.metrics || []).map((x) => [x.id, x.value]))
  const cap = m.get('capacity_indicators_provisional') || {}
  const map = { experience: { metric: 'workstations', key: 'experience_workstations' }, lightfood: { metric: 'seats', key: 'lightfood_seats' }, retail: { metric: 'display_frontage_m', key: 'retail_display_m' }, welcome: { metric: 'waiting_seats', key: 'welcome_seats' } }
  const out = []
  for (const p of request.programs) {
    const c = p.capacityRequirement || {}
    if (c.min == null || !map[p.programKey]) {
      out.push({ id: 'capacity.' + p.programKey, family: 'capacity', programKey: p.programKey, status: 'NOT_APPLICABLE', severity: 'soft', message: 'no numeric capacity target for this program', metric: c.metric ?? null, observed: null, threshold: null, unit: c.unit ?? null, meetsThreshold: null, requirementStatus: p.requirementStatus || request.requirementStatus || 'UNKNOWN' })
      continue
    }
    const k = map[p.programKey].key; const observed = cap[k]; const threshold = c.min
    if (observed == null || !Number.isFinite(observed)) {
      out.push({ id: 'capacity.' + p.programKey, family: 'capacity', programKey: p.programKey, status: 'NOT_VERIFIED', severity: 'soft', message: 'capacity metric unavailable; cannot decide', metric: c.metric, observed: null, threshold, unit: c.unit, meetsThreshold: null, requirementStatus: p.requirementStatus || request.requirementStatus || 'UNKNOWN' })
      continue
    }
    const meets = observed + 1e-9 >= threshold
    const confirmed = p.humanConfirmed === true
    out.push({ id: 'capacity.' + p.programKey, family: 'capacity', programKey: p.programKey, status: confirmed ? (meets ? 'PASS' : 'FAIL') : 'ASSUMPTION_BASED', severity: 'soft', message: confirmed ? (meets ? `容量达到已确认阈值 ${observed} >= ${threshold}` : `容量低于已确认阈值 ${observed} < ${threshold}`) : (meets ? `测试假设阈值下达标 ${observed} >= ${threshold}；不是正式 PASS` : `测试假设阈值下未达标 ${observed} < ${threshold}；不是正式 FAIL`), metric: c.metric, observed, threshold, unit: c.unit, meetsThreshold: meets, requirementStatus: confirmed ? 'HUMAN_CONFIRMED' : (p.requirementStatus || request.requirementStatus || 'UNKNOWN'), source: c.source || null })
  }
  return out
}

export function provisionalAreaTargets(request, evaluation) {
  const m = new Map((evaluation.metrics || []).map((x) => [x.id, x.value]))
  return request.programs.filter((p) => p.areaRequirement && [p.areaRequirement.min_m2, p.areaRequirement.max_m2].some((x) => Number.isFinite(x))).map((p) => {
    const actual = m.get('program_area.' + p.programKey); const ar = p.areaRequirement
    const inRange = actual != null && (ar.min_m2 == null || actual >= ar.min_m2) && (ar.max_m2 == null || actual <= ar.max_m2)
    return { programKey: p.programKey, observed_m2: actual ?? null, min_m2: ar.min_m2 ?? null, max_m2: ar.max_m2 ?? null, inRange: inRange === true, requirementStatus: p.humanConfirmed === true ? 'HUMAN_CONFIRMED' : (p.requirementStatus || request.requirementStatus || 'UNKNOWN'), status: p.humanConfirmed === true ? (inRange ? 'PASS' : 'FAIL') : 'ASSUMPTION_BASED', diagnosticStatus: inRange ? 'within-proposed-range' : 'outside-proposed-range' }
  })
}

export function validateIntegrated(state, request) {
  const vp = validateDesignProject(state)
  const evaluation = vp.evaluation || (vp.applicable ? evaluateDesign(state) : null)
  if (!evaluation) return { schema: 'a3-2-t2-validation/1', applicable: false, structuralErrors: vp.errors || [], checks: [], summary: { byStatus: Object.fromEntries(STATUSES.map((s) => [s, 0])) }, statuses: STATUSES, provisionalAreaTargets: [], capacityChecks: [], hasFormalFailure: false, hasProvisionalOutOfRange: false }
  const cap = capacityChecks(request, evaluation)
  const area = provisionalAreaTargets(request, evaluation)
  const raw = evaluation.checks.map((c) => ({ ...c, family: c.id.startsWith('program_area') ? 'area' : c.id.startsWith('circulation') ? 'circulation' : c.id.startsWith('prop_') ? 'furniture' : c.id.startsWith('zone_') ? 'zoning' : c.id.startsWith('entrance') ? 'entrance' : c.id === 'area_space_basis' ? 'area' : 'other', source: 'current-evaluateDesign' }))
  const checks = [...raw, ...cap]
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])); for (const c of checks) byStatus[c.status] = (byStatus[c.status] || 0) + 1
  const areaOut = area.filter((x) => !x.inRange)
  return {
    schema: 'a3-2-t2-validation/1', applicable: true, revision: state.manifest.revision, requestId: request.requestId,
    structuralErrors: vp.errors || [], baseEvaluationSummary: evaluation.summary, checks, capacityChecks: cap, provisionalAreaTargets: area,
    summary: { total: checks.length, byStatus, formalFailures: byStatus.FAIL, notVerified: byStatus.NOT_VERIFIED, provisionalTargetsTotal: area.length, provisionalTargetsInRange: area.filter((x) => x.inRange).length, provisionalTargetsOutOfRange: areaOut.length, capacityThresholds: { total: cap.length, met: cap.filter((x) => x.meetsThreshold === true).length, below: cap.filter((x) => x.meetsThreshold === false).length, notApplicable: cap.filter((x) => x.status === 'NOT_APPLICABLE').length }, assumptionBasedBelowThreshold: cap.filter((x) => x.status === 'ASSUMPTION_BASED' && x.meetsThreshold === false).length },
    hasFormalFailure: byStatus.FAIL > 0 || (vp.errors || []).length > 0, hasProvisionalOutOfRange: areaOut.length > 0 || cap.some((x) => x.status === 'ASSUMPTION_BASED' && x.meetsThreshold === false), policy: { statuses: STATUSES, note: 'ASSUMPTION_BASED never counts as formal PASS; provisional out-of-range is surfaced separately and never hidden in FAIL0.' }
  }
}

export const VALIDATION_STATUSES = STATUSES
