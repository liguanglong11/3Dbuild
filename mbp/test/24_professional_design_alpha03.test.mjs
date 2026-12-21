import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const D=fileURLToPath(new URL('../../交接包/docs/PROFESSIONAL_DESIGN_ALPHA_03_2026-12-21/',import.meta.url))
test('Alpha03 PDS v1.0, gate FAIL, Blender artifacts, walkthrough and PDF exist and are honest',()=>{
 const s=JSON.parse(readFileSync(D+'PROFESSIONAL_DESIGN_STANDARD_v1.0.json','utf8'))
 assert.equal(s.criteria.length,33); assert.equal(s.hardGateIds.length,22); assert.equal(new Set(s.criteria.map(c=>c.id)).size,33)
 const go=JSON.parse(readFileSync(D+'evidence/quality-gate-output.json','utf8'))
 assert.equal(go.overall.achieved,false); assert.equal(go.overall.hardGateFails.length>0,true); assert.equal(go.counts.PASS,7)
 const result=JSON.parse(readFileSync(D+'evidence/quality-gate-results.json','utf8')); assert.equal(result.results.length,33)
 for(const f of ['A.blend','B.blend']){const p=D+'generated/blender/'+f; assert.ok(statSync(p).size>4_000_000); assert.equal(readFileSync(p).subarray(0,7).toString(),'BLENDER')}
 for(const f of ['A.glb','B.glb']){const p=D+'generated/blender/'+f; assert.ok(statSync(p).size>4_000_000); assert.equal(readFileSync(p).subarray(0,4).toString(),'glTF')}
 for(const opt of ['A','B']) for(const view of ['exterior','interior','detail']) {const b=readFileSync(D+`generated/blender/${opt}-final-${view}.png`); assert.equal(b.subarray(1,4).toString(),'PNG'); assert.equal(b.readUInt32BE(16),1400); assert.equal(b.readUInt32BE(20),900)}
 assert.equal(readFileSync(D+'generated/alpha03-proposal.pdf').subarray(0,4).toString(),'%PDF'); assert.ok(statSync(D+'generated/alpha03-proposal.pdf').size>5_000_000)
 assert.ok(statSync(D+'generated/walkthrough/alpha03-walkthrough.mp4').size>1_000_000); assert.equal(readFileSync(D+'generated/walkthrough/alpha03-walkthrough.mp4').subarray(4,8).toString(),'ftyp')
 const media=JSON.parse(readFileSync(D+'evidence/media-checks.json','utf8')); assert.equal(media.pdf.pages,12); assert.equal(media.video.frames_from_blender_camera_path,120); assert.ok(media.video.duration>10)
 assert.ok(readFileSync(D+'REPORT.md','utf8').includes('L2 客户提案级未通过'))
 assert.ok(existsSync(D+'evidence/render-comparison.json'))
})
