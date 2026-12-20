// Commercial Design Intelligence Alpha controlled run — AC-01 + AR-01.
// Uses DesignCore lifecycle/runner; all values are synthetic test assumptions; not a professional design.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { newCore, addEvidence, activateAreaMethod, DESIGNER, ADMIN, REVIEWER, APPROVER, VIEWER } from '../../test/design-core-helpers.mjs'
import { AREA_METHOD_CONTRACT } from '../../design-core/index.mjs'
import { COMMERCIAL_METHODS, RESIDENTIAL_METHODS, CAPABILITY_HANDLERS, methodContract } from './alpha-methods.mjs'

const AC=A=> ({ name:'Studio-led / experience priority', areas:{welcome:20,retail:79.8,cafe:48,studio:47.64,boh:24,circulation:30.04}, supply:{cafeSeats:17,studioParticipants:15}, affordability:'proposed test assumption' })
const BC={areas:{welcome:22,retail:90.64,cafe:48,studio:40.09,boh:24,circulation:24.75}, supply:{cafeSeats:17,studioParticipants:13}}
const COST_A=[{type:'接待台',quantity:1,low:2000,high:5000},{type:'展示柜',quantity:4,low:2500,high:6000},{type:'书架',quantity:4,low:800,high:2000},{type:'桌子',quantity:6,low:1200,high:3000},{type:'椅子',quantity:16,low:300,high:800},{type:'长椅',quantity:2,low:600,high:1500},{type:'凳子',quantity:12,low:150,high:400}]
const COST_B=[{type:'接待台',quantity:1,low:2000,high:5000},{type:'展示柜',quantity:5,low:2500,high:6000},{type:'书架',quantity:5,low:800,high:2000},{type:'桌子',quantity:6,low:1200,high:3000},{type:'椅子',quantity:16,low:300,high:800},{type:'长椅',quantity:2,low:600,high:1500},{type:'凳子',quantity:10,low:150,high:400}]
const AR_A={living:24,mainBed:14,childRoom:9,flexOffice:4,kitchen:6,bath:4,storage:7,circulation:20}
const AR_B={living:21,mainBed:13,childRoom:12,flexOffice:5,kitchen:5.5,bath:4,storage:9,circulation:18.5}
const AR_RANGES={living:[18,26],mainBed:[12,16],childRoom:[8,13],flexOffice:[3,6],kitchen:[5,7],bath:[3,5],storage:[6,11],circulation:[16,24]}
const AC_RANGES={welcome:[12,24],retail:[68,94],cafe:[42,62],studio:[32,50],boh:[22,36],circulation:[22,34]}

function evidenceFor(core, over={}) { return addEvidence(core, over, REVIEWER).id }

async function runCheck(core, methodId, domain, title, inputs, evidenceId) {
  const plan=core.createEvaluationPlan({ rubricVersion:'commercial-alpha-01/rubric-v1', dimensions:[{dimensionId:methodId,name:methodId,metric:'controlled_check'}] }, DESIGNER).evaluation
  const intent=core.createIntent({ title, goal:'controlled commercial alpha numeric screen (not a real project)', domain, inputs, evidenceRefs:[evidenceId], methodId }, DESIGNER).intent
  core.freezeIntent(intent.id, DESIGNER)
  const r=await core.runMethod({intentId:intent.id,methodId,evaluationPlanId:plan.id,inputs:{...inputs,evidenceRefs:[evidenceId]},actor:DESIGNER,idempotencyKey:'alpha-'+core.getHistory().length+'-'+methodId})
  assert.equal(r.execution.outcome.executionStatus, r.ok ? 'SUCCEEDED' : r.execution.outcome.executionStatus)
  return { intentId:intent.id, planId:plan.id, executionId:r.execution.id, outcome:r.execution.outcome, evaluationRecord:r.evaluationRecords[0]||null, revisionId:r.revision?.id||r.execution.revisionRef }
}

const { core, cleanup } = newCore()
try {
  // Register runtime handlers (explicitly this is an alpha experiment, not production tool integration).
  for (const [name, handler] of Object.entries(CAPABILITY_HANDLERS)) core.registerCapability({ capabilityId:name, version:'1', title:name, provider:'alpha-builtin', deterministic:true, handler }, ADMIN)
  // Activate pre-existing area range feasibility method and 4 new commercial methods + residential storage.
  const methodIds=[AREA_METHOD_CONTRACT.id]
  await activateAreaMethod(core, {contract:structuredClone(AREA_METHOD_CONTRACT)})
  for (const s of [...COMMERCIAL_METHODS, ...RESIDENTIAL_METHODS]) {
    const c=methodContract(s); await activateAreaMethod(core,{contract:c}); methodIds.push(s.id)
  }
  const get=(id)=>core.getMethod(id)

  // AC-01 evidence (C) and separate assumption evidence (D) for capacity/circulation.
  const evC=evidenceFor(core,{claim:'AC-01 synthetic geometry/program values: controlled alpha fixture only', domain:'commercial', jurisdiction:'TEST_ONLY', applicability:'AC-01 synthetic alpha test only', evidenceGrade:'C', reviewStatus:'ACTIVE'})
  const evD=evidenceFor(core,{claim:'AC-01 proposed design targets (seats/participants/circulation share) are assumptions, not confirmed facts', domain:'commercial', jurisdiction:'TEST_ONLY', applicability:'AC-01 synthetic alpha test only', evidenceGrade:'D', reviewStatus:'ACTIVE'})
  const options={A:AC(),B:BC}
  const ac={}
  for (const [opt,o] of Object.entries(options)) {
    const areaInputs={ totalAreaM2:249.48, ranges:Object.entries(o.areas).map(([program,area])=>({program,min:area,max:area})) }
    const checks={}
    checks.area_range=await runCheck(core,AREA_METHOD_CONTRACT.id,'generic',`AC-01 ${opt} area sum coverage`,areaInputs,evC)
    checks.circulation=await runCheck(core,'dm.alpha.circulation_ratio.v1','generic',`AC-01 ${opt} circulation share`,{areaM2:o.areas.circulation,totalM2:249.48,minShare:0.08,maxShare:0.16},evD)
    checks.capacity=await runCheck(core,'dm.alpha.capacity_target.v1','generic',`AC-01 ${opt} capacity target screen`,{supply:o.supply,targets:{cafeSeats:16,studioParticipants:12}},evD)
    checks.cost=await runCheck(core,'dm.alpha.cost_coverage.v1','generic',`AC-01 ${opt} furniture reference cost coverage`,{items:opt==='A'?COST_A:COST_B},evC)
    const rangeFit=Object.entries(o.areas).map(([k,v])=>({program:k,area:v,min:AC_RANGES[k][0],max:AC_RANGES[k][1],inRange:v>=AC_RANGES[k][0]&&v<=AC_RANGES[k][1]}) ); const totalArea=Object.values(o.areas).reduce((a,b)=>a+b,0);
    ac[opt]={areas:o.areas,supply:o.supply,checks,revisions:Object.values(checks).map(c=>c.revisionId),originalRangeConformance:rangeFit,allInOriginalRanges:rangeFit.every(x=>x.inRange),areaTotal:totalArea,totalEqualsNet:Math.abs(totalArea-249.48)<=0.01}
  }
  const divergence=await runCheck(core,'dm.alpha.option_divergence.v1','generic','AC-01 A vs B substantive allocation difference',{areaA:options.A.areas,areaB:options.B.areas,threshold:0.05},evC)
  ac.divergence=divergence
  // AC-01 iteration: revise A's proposed seat target from 16 to 18 => supply 17 must fail (assumption-based).
  const capA=ac.A.checks.capacity; const capIntent=core.getIntent(capA.intentId)
  const beforeIterationRev=core.currentRevisionId
  core.reviseIntent(capIntent.id,{inputs:{supply:options.A.supply,targets:{cafeSeats:18,studioParticipants:12}}},DESIGNER)
  core.freezeIntent(capIntent.id,DESIGNER)
  const iter=await core.runMethod({intentId:capIntent.id,methodId:'dm.alpha.capacity_target.v1',evaluationPlanId:capA.planId,inputs:{supply:options.A.supply,targets:{cafeSeats:18,studioParticipants:12},evidenceRefs:[evD]},actor:DESIGNER,idempotencyKey:'alpha-ac01-A-capacity-rev'})
  ac.iteration={fromSeatTarget:16,toSeatTarget:18,supply:17,newVersion:core.getIntent(capIntent.id).version,outcome:iter.execution.outcome,evaluationRecord:iter.evaluationRecords[0]||null,revisionId:iter.revision?.id||iter.execution.revisionRef}
  const rb=core.rollback(beforeIterationRev,{actor:DESIGNER,reason:'return to pre-change AC-01 evidence revision'})
  ac.iteration.rollback={currentRevisionId:core.currentRevisionId,revertOf:core.getCurrentRevision().revertOf,restoredIntentVersion:core.getIntent(capIntent.id).version,restoredTargets:core.getIntent(capIntent.id).inputs.targets,expectedTargetRev:beforeIterationRev}

  // AR-01 limited generalization: same core, two synthetic 88m2 housing options and 3 shared + 1 residential method.
  const evAR=evidenceFor(core,{claim:'AR-01 synthetic residential areas are controlled test assumptions only; no resident or site data',domain:'residential',jurisdiction:'TEST_ONLY',applicability:'AR-01 synthetic alpha test only',evidenceGrade:'D',reviewStatus:'ACTIVE'})
  const ar={}; for (const [opt,areas] of Object.entries({A:AR_A,B:AR_B})) {
    const checks={}
    checks.area=await runCheck(core,AREA_METHOD_CONTRACT.id,'residential',`AR-01 ${opt} area sum coverage`,{totalAreaM2:88,ranges:Object.entries(areas).map(([program,area])=>({program,min:area,max:area}))},evAR)
    checks.circulation=await runCheck(core,'dm.alpha.circulation_ratio.v1','residential',`AR-01 ${opt} circulation share`,{areaM2:areas.circulation,totalM2:88,minShare:0.18,maxShare:0.26},evAR)
    checks.storage=await runCheck(core,'dm.residential.storage_per_occupant.v1','residential',`AR-01 ${opt} storage per occupant`,{storageM2:areas.storage,occupants:3,minM2PerOccupant:2.0},evAR)
    ar[opt]={areas,checks}
  }
  ar.divergence=await runCheck(core,'dm.alpha.option_divergence.v1','generic','AR-01 A vs B allocation difference',{areaA:AR_A,areaB:AR_B,threshold:0.05},evAR)
  // Core object/revision trace summary
  const hist=core.getHistory(); const summary={ schema:'maibuild/commercial-alpha-01/alpha-run/1', date:'2026-12-21', scope:'controlled synthetic alpha: AC-01 and AR-01 only; no real project, no professional review', coreRevisionAtEnd:core.currentRevisionId, historyCount:hist.length, ac01:ac, ar01:ar, status:'alpha-pipeline-ran; design quality NOT professionally assessed; assumptions/unknowns retained', limits:['No real user/site/operations/professional data','No external LLM/real Agent; deterministic pipeline invoked programmatically','Methods are controlled numeric screens; no geometry/BIM/structural/fire etc judgement','No final choice or approval; no DecisionRecord auto-approved'] }
  const outPath=fileURLToPath(new URL('../../../交接包/docs/COMMERCIAL_ALPHA_01_2026-12-21/evidence/alpha-run.json',import.meta.url)); writeFileSync(outPath,JSON.stringify(summary,null,2)+'\n'); console.log('wrote',outPath); console.log('history',hist.length,'AC checks',Object.fromEntries(Object.entries(ac).filter(([,v])=>v.outcome).map(([k,v])=>[k,v.outcome.evaluationStatus+'/'+v.outcome.resultStatus])),'AR checks',Object.fromEntries(Object.entries(ar).filter(([,v])=>v.outcome).map(([k,v])=>[k,v.outcome.evaluationStatus+'/'+v.outcome.resultStatus])));
} finally { cleanup() }
