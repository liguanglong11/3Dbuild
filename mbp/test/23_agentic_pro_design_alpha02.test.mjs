import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const D=fileURLToPath(new URL('../../交接包/docs/AGENTIC_PRO_DESIGN_ALPHA_02_2026-12-21/',import.meta.url))
test('Alpha 02 delivers real Farnsworth concept artifacts: geometry, 3D, video, PDF, provenance', () => {
 const g=JSON.parse(readFileSync(D+'evidence/geometry.json','utf8'))
 assert.equal(g.existing.overallRect[2],23.57); assert.match(g.sources.publishedInteriorAreaM2,/139\.4/)
 for (const k of ['A','B']) { const c=g.options[k].checks; assert.equal(c.allInsideAvailable,true); assert.equal(c.overlaps.length,0); assert.equal(Math.abs(c.zoneSumM2+c.circulationResidualM2-c.availableM2)<0.02,true); assert.ok(c.circulationResidualM2>0) }
 for (const f of ['existing.glb','A.glb','B.glb']) { const p=D+'generated/3d/'+f; assert.ok(statSync(p).size>30000); assert.equal(readFileSync(p).subarray(0,4).toString(),'glTF') }
 assert.ok(statSync(D+'generated/design-book.pdf').size>1000000); assert.equal(readFileSync(D+'generated/design-book.pdf').subarray(0,4).toString(),'%PDF')
 assert.ok(statSync(D+'generated/river-pavilion-concept-teaser.mp4').size>500000); assert.equal(readFileSync(D+'generated/river-pavilion-concept-teaser.mp4').subarray(4,8).toString(),'ftyp')
 assert.ok(existsSync(D+'generated/3d/standalone-A.html')); assert.ok(readFileSync(D+'generated/3d/standalone-A.html','utf8').includes('__MODEL_B64'))
 const m=JSON.parse(readFileSync(D+'evidence/media-checks.json','utf8')); assert.equal(m.pdf.pages,15); assert.ok(m.video.duration>25)
 assert.ok(readFileSync(D+'sources/source_manifest.json','utf8').includes('Public domain'))
 assert.ok(readFileSync(D+'evidence/agent-trace.jsonl','utf8').includes('no claim'))
})
