import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const D=fileURLToPath(new URL('../../交接包/docs/DESIGN_CAPABILITY_TRANSFER_ALPHA_06_2026-12-21/',import.meta.url))
test('Alpha06 capability pack, transfer arms, D-01 schemes, media and honest gate verdicts',()=>{
 const pack=JSON.parse(readFileSync(D+'evidence/transfer/capability-pack/capability-pack.json','utf8'))
 for(const k of ['M1_tiling','M2_program_feasibility','M3_adjacency_and_routes','M4_capacity_and_ergonomics','M5_column_discipline','M6_self_check_loop','M7_boundary_honesty']) assert.ok(pack[k],k)
 assert.ok(pack.not_transferable_by_this_pack.length>=3)
 const cmp=JSON.parse(readFileSync(D+'evidence/transfer/results/transfer-comparison.json','utf8'))
 for(const a of ['arm-A-no-pack','arm-B-with-pack']) { const v=cmp.arms[a].verifier; assert.equal(v.PASS,15); assert.equal(v.FAIL,0) }
 const g=JSON.parse(readFileSync(D+'evidence/gate-output.json','utf8'))
 assert.equal(g.groups.engineeringDrawing.achieved,true)
 for(const k of ['designL2','visualQuality','walkthroughW2','promoP2','crossMediaXM','capabilityTransfer']) assert.equal(g.groups[k].achieved,false,k)
 assert.deepEqual(g.groups.capabilityTransfer.hardGateFails,['CT-04'])
 for(const s of ['S1_counter_spine','S2_chefs_table','S3_compact_boh']) { const v=JSON.parse(readFileSync(D+`evidence/schemes/${s}-verification.json`,'utf8')); assert.equal(v.summary.PASS,16); assert.deepEqual(v.checks.filter(c=>c.status==='FAIL').map(c=>c.id),['V-03']) }
 for(const f of ['generated/walkthrough/alpha06-design-walkthrough.mp4','generated/promo/alpha06-ember-tide-promo-with-sound.mp4']) { assert.ok(statSync(D+f).size>1e6); assert.equal(readFileSync(D+f).subarray(4,8).toString(),'ftyp') }
 const m=JSON.parse(readFileSync(D+'evidence/media-checks.json','utf8')); assert.deepEqual(m.walkthrough.sourceResolution,[1280,720]); assert.equal(m.walkthrough.audio,true)
 const ms=JSON.parse(readFileSync(D+'evidence/model-survey.json','utf8')); assert.equal(ms.candidates.filter(c=>c.available).length,1)
 assert.ok(readFileSync(D+'REPORT.md','utf8').includes('CT-04 FAIL'))
})
