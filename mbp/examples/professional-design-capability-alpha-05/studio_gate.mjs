#!/usr/bin/env node
import {readFileSync} from 'node:fs'
const [s,r]=process.argv.slice(2); const std=JSON.parse(readFileSync(s,'utf8')), res=JSON.parse(readFileSync(r,'utf8'))
const map=new Map(res.results.map(x=>[x.id,x.status]))
const out={schema:'maibuild/alpha05/studio-gate-output/1.0',date:'2026-12-21',standardId:std.id,selfAssessmentOnly:true,weightsNotUsed:true,groups:{}}
for (const [g,c] of Object.entries(std.assessmentGroups)) {
  const ids=c.criterionIds, pass=ids.filter(i=>map.get(i)==='PASS'), fail=ids.filter(i=>map.get(i)!=='PASS')
  const counts={}; for (const i of ids){const st=map.get(i)??'MISSING'; counts[st]=(counts[st]||0)+1}
  out.groups[g]={criterionCount:ids.length,passCount:pass.length,nonPassCount:fail.length,counts,hardGateFails:c.hardGateIds.filter(i=>map.get(i)!=='PASS'),achieved:ids.length>0&&fail.length===0,nonPass:fail}
}
process.stdout.write(JSON.stringify(out,null,2)+'\n')
