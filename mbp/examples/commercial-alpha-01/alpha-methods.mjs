// Commercial Design Intelligence Alpha — method/capability library (controlled synthetic).
import { AREA_METHOD_CONTRACT } from '../../design-core/index.mjs'
import { DesignCoreError } from '../../design-core/errors.mjs'

export const COMMERCIAL_METHODS = [
  { id:'dm.alpha.circulation_ratio.v1', capabilityId:'alpha.circulation_ratio', name:'Circulation share screening', purpose:'Screen circulation area share against a declared test range; no code/egress compliance.', evidenceGrade:'C' },
  { id:'dm.alpha.capacity_target.v1', capabilityId:'alpha.capacity_target', name:'Cafe seat / studio participant target screen', purpose:'Screen supply counts against proposed design targets; thresholds are test assumptions, not facts.', evidenceGrade:'D' },
  { id:'dm.alpha.cost_coverage.v1', capabilityId:'alpha.cost_coverage', name:'Furniture cost coverage (reference prices)', purpose:'Aggregate declared furniture quantities with provided reference low/high units; flags unpriced; not construction budget.', evidenceGrade:'C' },
  { id:'dm.alpha.option_divergence.v1', capabilityId:'alpha.option_divergence', name:'Option divergence screen', purpose:'Quantify whether candidate program allocations differ materially (>=2 dimensions >5%); not aesthetic merit.', evidenceGrade:'C' },
]

export const RESIDENTIAL_METHODS = [
  { id:'dm.residential.storage_per_occupant.v1', capabilityId:'alpha.storage_per_occupant', name:'Residential storage per occupant screen', purpose:'screen declared storage area per occupant against a proposed test threshold; not a norm.', evidenceGrade:'D' },
]

export const AREA_CONTRACT_ID = AREA_METHOD_CONTRACT.id
export const CAPABILITY_HANDLERS = {
  'alpha.circulation_ratio': ({ inputs }) => {
    const share = inputs.areaM2 / inputs.totalM2
    const ok = share >= inputs.minShare && share <= inputs.maxShare
    return { observedValue:{circulationM2:inputs.areaM2,totalM2:inputs.totalM2,share:+share.toFixed(4),minShare:inputs.minShare,maxShare:inputs.maxShare}, threshold:'minShare <= circulation/total <= maxShare', evaluationStatus:ok?'PASS':'FAIL', resultStatus:ok?'FEASIBLE':'INFEASIBLE', errorCode:ok?null:'E_DESIGN_INFEASIBLE', limitations:['area-share screen only; no corridor/path/emergency interpretation'] }
  },
  'alpha.capacity_target': ({ inputs }) => {
    const keys=Object.keys(inputs.targets); const rows=keys.map(k=>({metric:k,target:inputs.targets[k],supply:inputs.supply[k],margin:inputs.supply[k]-inputs.targets[k]}))
    const ok=rows.every(r=>r.margin>=0)
    return { observedValue:{rows}, threshold:'supply >= proposed target for each metric', evaluationStatus:ok?'PASS':'FAIL', resultStatus:ok?'FEASIBLE':'INFEASIBLE', errorCode:ok?null:'E_DESIGN_INFEASIBLE', limitations:['targets are proposed test assumptions, not confirmed operator requirements; no actual furniture/occupancy validation'] }
  },
  'alpha.cost_coverage': ({ inputs }) => {
    const rows=inputs.items.map(i=>({type:i.type,quantity:i.quantity,low:i.low,high:i.high,lowTotal:i.quantity*i.low,highTotal:i.quantity*i.high,unpriced:typeof i.low!=='number'||typeof i.high!=='number'}))
    const unpriced=rows.filter(r=>r.unpriced).map(r=>r.type); const low=rows.reduce((s,r)=>s+(r.lowTotal||0),0); const high=rows.reduce((s,r)=>s+(r.highTotal||0),0)
    const ok=unpriced.length===0
    return { observedValue:{low,high,unpriced,lineItems:rows.length}, threshold:'all declared items have reference price low/high; no unpriced types', evaluationStatus:ok?'PASS':'NOT_VERIFIED', resultStatus:ok?'FEASIBLE':'UNDETERMINED', errorCode:ok?null:'E_EVIDENCE_REQUIRED', limitations:['furniture/soft reference price only; NOT construction/MEP/labour budget; price source static/no date; quantities are design assumptions'] }
  },
  'alpha.storage_per_occupant': ({ inputs }) => {
    const per = inputs.storageM2 / inputs.occupants
    const ok = per >= inputs.minM2PerOccupant
    return { observedValue:{storageM2:inputs.storageM2,occupants:inputs.occupants,m2PerOccupant:+per.toFixed(2),minM2PerOccupant:inputs.minM2PerOccupant}, threshold:'storageM2 / occupants >= minM2PerOccupant', evaluationStatus:ok?'PASS':'FAIL', resultStatus:ok?'FEASIBLE':'INFEASIBLE', errorCode:ok?null:'E_DESIGN_INFEASIBLE', limitations:['storage area declaration only; household needs are synthetic assumptions; not a residential norm'] }
  },
  'alpha.option_divergence': ({ inputs }) => {
    const keys=Object.keys(inputs.areaA); const diffs=keys.map(k=>({dimension:k,a:inputs.areaA[k],b:inputs.areaB[k],absDiff:+Math.abs(inputs.areaA[k]-inputs.areaB[k]).toFixed(2),relDiff:+Math.abs(inputs.areaA[k]-inputs.areaB[k])/Math.max(inputs.areaA[k],inputs.areaB[k],1e-9)}))
    const significant=diffs.filter(d=>d.relDiff>=inputs.threshold)
    const ok=significant.length>=2
    return { observedValue:{threshold:inputs.threshold,significantDimensions:significant.map(d=>d.dimension),allDiffs:diffs}, threshold:'>=2 functional-area dimensions differ by >= threshold (not furniture/colour)', evaluationStatus:ok?'PASS':'FAIL', resultStatus:ok?'FEASIBLE':'INFEASIBLE', errorCode:ok?null:'E_DESIGN_INFEASIBLE', limitations:['only declared program area differences; not a qualitative strategy review and not proof of design quality'] }
  },
}

export function methodContract(spec) {
  const base=structuredClone(AREA_METHOD_CONTRACT)
  base.id=spec.id; base.name=spec.name; base.version='1.0.0'; base.purpose=spec.purpose; base.evidenceGrade=spec.evidenceGrade
  base.sourceRefs=['A3-3 commercial intelligence research','A3-4 AC-01 area/evidence rules','Commercial Alpha controlled A1 extension']
  base.applicability=['controlled AC-01/AR-01 synthetic screening with declared numeric inputs']; base.nonApplicability=['real site engineering','statutory compliance','professional sign-off','causal business forecast']
  base.inputSchema={type:'object',required:['evidenceRefs'],properties:{evidenceRefs:{type:'array',items:{type:'string'}}}}
  base.steps=[{id:'S1',op:'VALIDATE_INPUTS',executor:'core.validate_inputs',toolCapability:'core.validate_inputs@1',outputKey:'validated_inputs',onFailure:'BLOCK_INPUT'},{id:'S2',op:'CALL_TOOL',executor:'alpha.'+spec.capabilityId,toolCapability:spec.capabilityId+'@1',outputKey:'alpha_check',onFailure:'STOP'},{id:'S3',op:'CHECK',executor:'evidence.require_refs',toolCapability:'evidence.require_refs@1',outputKey:'evidence_gate',onFailure:'NOT_VERIFIED'}]
  base.toolCapabilities=[{capabilityId:'core.validate_inputs',version:'1',required:true},{capabilityId:spec.capabilityId,version:'1',required:true},{capabilityId:'evidence.require_refs',version:'1',required:true}]
  base.qualityRequirements=['numeric outputs trace to declared inputs; no hidden defaults']; base.validationRules=['explicit predicate in capability output.threshold']; base.failurePolicies=base.failurePolicies||[]; base.confidencePolicy={arithmetic:'deterministic',basis:'controlled input evidence',limitation:'only scope of declared screen'}; base.evidenceRequirements=['evidenceRefs resolve to EvidenceRecord; D-grade/non-active evidence yields ASSUMPTION_BASED, never formal PASS']; base.reviewRequirement={requiredRoles:[],independentOfDesigner:true,signoffRequired:false,scope:'controlled alpha numeric screen'}; base.executionClass='AUTO_CHECK'; base.notes='Commercial Alpha experimental method; not statutory/professional judgement.'
  return base
}

export const DRAFT_METHOD_SPECS = [
  {id:'dm.commercial.positioning_hypothesis.v1',name:'Commercial positioning hypothesis brief',domain:'commercial',executionClass:'ADVISORY_ONLY',lifecycleState:'DRAFT',purpose:'structure business positioning/客群/offer hypotheses with source/unknown statuses',applicability:'concept framing',nonApplicability:'revenue prediction',source:'A3-3 commercial intelligence'},
  {id:'dm.commercial.customer_journey.v1',name:'Customer journey / service blueprint',domain:'commercial',executionClass:'ADVISORY_ONLY',lifecycleState:'DRAFT',purpose:'map arrival→exploration→experience→purchase→leave; identify data needs',applicability:'concept journey mapping',nonApplicability:'causal conversion proof without operational data',source:'A3-3 DM-03'},
  {id:'dm.commercial.entrance_visibility.v1',name:'Entrance visibility and display frontage screen',domain:'commercial',executionClass:'PROFESSIONAL_CONFIRMATION',lifecycleState:'DRAFT',purpose:'precheck entrance/display visibility and frontage if measured geometry exists',applicability:'early geometric screen',nonApplicability:'real sightline/signage compliance without measurement',source:'A3-3 commercial intelligence'},
  {id:'dm.residential.lifestyle_requirements.v1',name:'Residential lifestyle / household requirements',domain:'residential',executionClass:'ADVISORY_ONLY',lifecycleState:'DRAFT',purpose:'elicit household profiles, privacy, storage, child/aging needs as hypotheses',applicability:'AR-01 brief framing',nonApplicability:'confirmed resident fact',source:'A3-4 residential model'},
  {id:'dm.residential.daylight_ventilation.v1',name:'Residential daylight and ventilation pre-screen',domain:'residential',executionClass:'PROFESSIONAL_CONFIRMATION',lifecycleState:'DRAFT',purpose:'identify missing climate/window/orientation inputs and request professional simulation',applicability:'data completeness screening',nonApplicability:'compliance or comfort prediction without measured data',source:'A3-4 AR-01'},
]
