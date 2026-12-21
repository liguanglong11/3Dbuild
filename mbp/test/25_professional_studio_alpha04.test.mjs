import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const D=fileURLToPath(new URL('../../交接包/docs/PROFESSIONAL_STUDIO_ALPHA_04_2026-12-21/',import.meta.url))
test('Alpha04 v2.0 gate + dual independent videos + audio + honest FAIL states',()=>{
 const s=JSON.parse(readFileSync(D+'PROFESSIONAL_STUDIO_PRODUCTION_STANDARD_v2.0.json','utf8')); assert.equal(s.criteria.length,54); assert.equal(s.hardGateCount,40); assert.equal(s.criteria.filter(c=>c.hardGate).length,40)
 const go=JSON.parse(readFileSync(D+'evidence/production-gate-output.json','utf8')); assert.equal(go.groups.designPDSv1.achieved,false); assert.equal(go.groups.walkthrough.achieved,false); assert.equal(go.groups.promo.achieved,false); assert.equal(go.groups.crossMedia.achieved,false); assert.deepEqual(go.groups.walkthrough.hardGateFails,['WV-04','WV-08']); assert.deepEqual(go.groups.promo.hardGateFails,['PV-03','PV-05'])
 const st=JSON.parse(readFileSync(D+'promo-storyboard.json','utf8')); assert.equal(st.shots.length,13); assert.ok(st.voice.cues.length>=10); assert.ok(st.title.includes('RIVER PAVILION'))
 for (const [p,min] of [['generated/walkthrough/alpha04-design-walkthrough.mp4',5e6],['generated/promo/alpha04-river-pavilion-promo-with-sound.mp4',4e6],['generated/promo/alpha04-river-pavilion-promo.mp4',1e6]]) { assert.ok(statSync(D+p).size>min); assert.equal(readFileSync(D+p).subarray(4,8).toString(),'ftyp') }
 assert.ok(statSync(D+'generated/promo-audio/promo-music-original.wav').size>1e6); assert.ok(statSync(D+'generated/promo-audio/promo-voice.wav').size>1e6)
 const m=JSON.parse(readFileSync(D+'evidence/media-checks.json','utf8')); assert.equal(m.walkthrough.ffprobe.format.duration,'23.600000'); assert.equal(m.promo.ffprobe.format.duration,'36.000000'); assert.equal(m.promo.frames,864); assert.equal(m.promo.hasAudio,true)
 const ai=JSON.parse(readFileSync(D+'evidence/ai-image-experiment.json','utf8')); assert.equal(ai.usedInDeliverables,false); assert.equal(ai.attempt.status,'BLOCKED_BY_EXTERNAL_DEPENDENCY')
 assert.ok(readFileSync(D+'REPORT.md','utf8').includes('W2 design walkthrough: FAIL')); assert.ok(readFileSync(D+'REPORT.md','utf8').includes('P2 commercial promo: FAIL'))
})
