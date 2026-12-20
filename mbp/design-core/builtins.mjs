import { DesignCoreError } from './errors.mjs'
import { validateSchema } from './utils.mjs'

const evidenceInput = { type: 'array', items: { type: 'string' } }

export const AREA_METHOD_CONTRACT = {
  id: 'dm.area_range_feasibility.v1',
  name: 'Area interval feasibility check',
  version: '1.0.0',
  domain: ['generic'],
  purpose: 'Deterministically check whether seven-independent area intervals can sum to a supplied total; no geometry or professional compliance claim.',
  sourceRefs: ['A3-3 DM-01', 'A3-4-FR aiarea-model', 'A1-A0 controlled method'],
  evidenceGrade: 'B',
  applicability: ['controlled numerical feasibility check within a frozen DesignIntent', 'all inputs supplied as numbers by the caller'],
  nonApplicability: ['real site measurement', 'professional code compliance', 'geometry/adjoining/layout feasibility', 'business prediction'],
  inputSchema: {
    type: 'object',
    required: ['totalAreaM2', 'ranges', 'evidenceRefs'],
    properties: {
      totalAreaM2: { type: 'number', exclusiveMinimum: 0 },
      ranges: { type: 'array', minItems: 1, items: { type: 'object', required: ['program', 'min', 'max'], properties: { program: { type: 'string', minLength: 1 }, min: { type: 'number', minimum: 0 }, max: { type: 'number', minimum: 0 } } } },
      evidenceRefs: evidenceInput,
    },
  },
  preconditions: [
    { id: 'P1', check: 'DesignIntent is FROZEN_FOR_RUN' },
    { id: 'P2', check: 'method is ACTIVE and isExecutable, required capabilities registered' },
    { id: 'P3', check: 'all input evidence references exist and are ACTIVE' },
  ],
  steps: [
    { id: 'S1', op: 'VALIDATE_INPUTS', executor: 'core.validate_inputs', toolCapability: 'core.validate_inputs@1', outputKey: 'inputValidation', onFailure: 'BLOCK_INPUT' },
    { id: 'S2', op: 'COMPUTE', executor: 'area.range_feasibility', toolCapability: 'area.range_feasibility@1', outputKey: 'computedFeasibility', onFailure: 'STOP' },
    { id: 'S3', op: 'CHECK', executor: 'evidence.require_refs', toolCapability: 'evidence.require_refs@1', outputKey: 'evidenceGate', onFailure: 'NOT_VERIFIED' },
  ],
  toolCapabilities: [
    { capabilityId: 'core.validate_inputs', version: '1', required: true },
    { capabilityId: 'area.range_feasibility', version: '1', required: true },
    { capabilityId: 'evidence.require_refs', version: '1', required: true },
  ],
  outputSchema: { type: 'object', required: ['resultStatus', 'evaluationStatus', 'evidenceStatus', 'observedValue'], properties: { resultStatus: { type: 'string' }, evaluationStatus: { type: 'string' }, evidenceStatus: { type: 'string' }, errorCode: { type: ['string', 'null'] } } },
  qualityRequirements: [
    { id: 'Q1', requirement: 'minSum/maxSum/total are exact finite numbers; no hidden defaults' },
    { id: 'Q2', requirement: 'missing evidence cannot become PASS or SUFFICIENT' },
  ],
  validationRules: [
    { id: 'V1', rule: 'total >= sum(min) AND total <= sum(max) => feasible; otherwise infeasible', type: 'deterministic' },
    { id: 'V2', rule: 'missing evidence => NOT_VERIFIED/UNDETERMINED/INSUFFICIENT', type: 'evidence-gated' },
  ],
  failurePolicies: [
    { code: 'E_INPUT_INCOMPLETE', handling: 'WAITING_INPUT / NOT_VERIFIED / UNDETERMINED / INSUFFICIENT' },
    { code: 'E_INPUT_INVALID', handling: 'BLOCKED / NOT_VERIFIED / UNDETERMINED / INSUFFICIENT' },
    { code: 'E_TOOL_UNAVAILABLE', handling: 'BLOCKED / NOT_VERIFIED / UNDETERMINED / INSUFFICIENT' },
    { code: 'E_TOOL_ERROR', handling: 'FAILED / NOT_VERIFIED / UNDETERMINED / INSUFFICIENT' },
    { code: 'E_TIMEOUT', handling: 'INCOMPLETE / NOT_VERIFIED / UNDETERMINED / INSUFFICIENT' },
  ],
  degradationPolicy: { allowFallback: false, mode: 'fail-closed' },
  confidencePolicy: { arithmetic: 'high for declared numbers', evidence: 'depends on evidence status', aggregation: 'evidence gate cannot be averaged away' },
  evidenceRequirements: ['evidenceRefs nonempty; active evidence for the declared input basis', 'every execution stores inputsHash and capability/tool versions'],
  reviewRequirement: { requiredRoles: [], independentOfDesigner: true, signoffRequired: false, scope: 'automatic numerical feasibility only' },
  executionClass: 'AUTO_CHECK',
  notes: 'A1 foundation method, not an AC-01 product implementation. It performs real deterministic arithmetic; no LLM, no external tool claims.',
}

function cap(capabilityId, version, title, handler, extra = {}) {
  return { capabilityId, version, title, provider: 'internal', deterministic: true, sideEffects: ['READ'], status: 'ACTIVE', handler, ...extra }
}

export function builtinCapabilities() {
  return [
    cap('core.validate_inputs', '1', 'Validate method input schema', ({ inputs, method }) => {
      validateSchema(method.inputSchema, inputs)
      return { valid: true }
    }),
    cap('area.range_feasibility', '1', 'Sum interval bounds and evaluate feasibility', ({ inputs }) => {
      for (const [i, r] of inputs.ranges.entries()) {
        if (!(r.min <= r.max)) throw new DesignCoreError('E_INPUT_INVALID', `range[${i}] has min>max`, { index: i, min: r.min, max: r.max })
      }
      const minSumM2 = inputs.ranges.reduce((s, r) => s + r.min, 0)
      const maxSumM2 = inputs.ranges.reduce((s, r) => s + r.max, 0)
      const totalAreaM2 = inputs.totalAreaM2
      const feasible = minSumM2 <= totalAreaM2 && totalAreaM2 <= maxSumM2
      return {
        observedValue: { minSumM2, maxSumM2, totalAreaM2, feasible },
        threshold: 'sum(min) <= totalAreaM2 <= sum(max)',
        evaluationStatus: feasible ? 'PASS' : 'FAIL',
        resultStatus: feasible ? 'FEASIBLE' : 'INFEASIBLE',
        errorCode: feasible ? null : 'E_DESIGN_INFEASIBLE',
        limitations: ['numerical interval feasibility only; not geometry/professional/real-world validation'],
      }
    }),
    cap('evidence.require_refs', '1', 'Gate verdict on evidence presence/status/grade', ({ inputs, previous, evidence }) => {
      const refs = inputs.evidenceRefs
      const prev = previous || {}
      if (inputs.applicability === 'not_applicable') return { ...prev, evaluationStatus: 'NOT_APPLICABLE', resultStatus: 'NOT_APPLICABLE', evidenceStatus: 'NOT_APPLICABLE', errorCode: null }
      if (!Array.isArray(refs) || refs.length === 0) return { ...prev, evaluationStatus: 'NOT_VERIFIED', resultStatus: 'UNDETERMINED', evidenceStatus: 'INSUFFICIENT', errorCode: 'E_EVIDENCE_REQUIRED', limitations: [...(prev.limitations || []), 'no evidenceRefs supplied'] }
      const ev = Array.isArray(evidence) ? evidence : []
      if (ev.length !== refs.length || ev.some((e) => !e)) return { ...prev, evaluationStatus: 'NOT_VERIFIED', resultStatus: 'UNDETERMINED', evidenceStatus: 'INSUFFICIENT', errorCode: 'E_EVIDENCE_REQUIRED', limitations: [...(prev.limitations || []), 'evidence ref missing'] }
      const assumed = ev.some((e) => e.evidenceGrade === 'D' || e.reviewStatus !== 'ACTIVE')
      if (assumed) return { ...prev, evaluationStatus: 'ASSUMPTION_BASED', resultStatus: prev.resultStatus === 'INFEASIBLE' ? 'INFEASIBLE' : 'FEASIBLE_CONDITIONAL', evidenceStatus: 'PROVISIONAL', errorCode: prev.resultStatus === 'INFEASIBLE' ? prev.errorCode : null, limitations: [...(prev.limitations || []), 'one or more evidence records are assumption-grade or not active'] }
      return { ...prev, evidenceStatus: 'SUFFICIENT' }
    }),
  ]
}
