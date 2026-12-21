import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const D=fileURLToPath(new URL('../../交接包/docs/PROFESSIONAL_DESIGN_CAPABILITY_ALPHA_05_2026-12-21/',import.meta.url))
test('Alpha05 design, verifier, 13 sheets, model, videos and honest gate verdicts',()=>{
 const d=JSON.parse(readFileSync(D+'evidence/design.json','utf8'))
 const tot=Object.values(d.zones).reduce((s,z)=>s+(z.rect[2]-z.rect[0])*(z.rect[3]-z.rect[1]),0)
 assert.ok(Math.abs(tot-420)<0.01); assert.equal(Object.keys(d.zones).length,18); assert.equal(d.openings.length,20)
 const v=JSON.parse(readFileSync(D+'evidence/verification.json','utf8'))
 assert.equal(v.summary.PASS,16); assert.equal(v.summary.FAIL,1); assert.ok(v.checks.find(c=>c.id==='V-03').status==='FAIL')
 const g=JSON.parse(readFileSync(D+'evidence/studio-gate-output.json','utf8'))
 assert.equal(g.groups.engineeringDrawing.achieved,true)
 for (const k of ['designL2','visualQuality','walkthroughW2','promoP2','crossMediaXM']) assert.equal(g.groups[k].achieved,false,k)
 const av=JSON.parse(readFileSync(D+'evidence/model-availability.json','utf8'))
 assert.equal(av.requested[0].available,false); assert.ok(av.consequence.includes('BLOCKED'))
 const it=JSON.parse(readFileSync(D+'evidence/iteration-log.json','utf8')); assert.equal(it.iterations.length,2)
 for (const f of ['generated/blender/ember-tide.blend','generated/blender/ember-tide.glb']) assert.ok(statSync(D+f).size>100000)
 for (const s of ['A-00','A-02','A-03','A-04','A-05','A-06','A-07','A-08','A-09','A-10','A-11','A-12']) assert.ok(existsSync(D+`generated/drawings/${s}.svg`))
 for (const f of ['generated/walkthrough/alpha05-design-walkthrough.mp4','generated/promo/alpha05-ember-tide-promo-with-sound.mp4']) { assert.ok(statSync(D+f).size>500000); assert.equal(readFileSync(D+f).subarray(4,8).toString(),'ftyp') }
 assert.ok(statSync(D+'generated/promo-audio/promo-music-original.wav').size>500000)
 assert.ok(readFileSync(D+'REPORT.md','utf8').includes('Design L2：FAIL'))
})
