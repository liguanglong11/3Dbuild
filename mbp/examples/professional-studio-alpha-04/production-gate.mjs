#!/usr/bin/env node
import {readFileSync} from 'node:fs'
const [stdPath,resPath]=process.argv.slice(2);const std=JSON.parse(readFileSync(stdPath,'utf8')), res=JSON.parse(readFileSync(resPath,'utf8')); const map=new Map(res.results.map(x=>[x.id,x.status]));
const out={schema:'maibuild/alpha04/production-gate-result/1.0',date:'2026-12-21',standardId:std.id,selfAssessmentOnly:true,weightsNotUsed:true,groups:{}}
for(const [g,conf] of Object.entries(std.assessmentGroups)){const ids=conf.criterionIds;const passes=ids.filter(id=>map.get(id)==='PASS');const fail=ids.filter(id=>map.get(id)!=='PASS');const hardFails=conf.hardGateIds.filter(id=>map.get(id)!=='PASS');const counts={};for(const id of ids){const s=map.get(id)??'MISSING';counts[s]=(counts[s]||0)+1}
 out.groups[g]={criterionCount:ids.length,passCount:passes.length,nonPassCount:fail.length,hardGateFails:hardFails,counts,achieved:ids.length>0&&fail.length===0,passes,nonPass:fail}}
process.stdout.write(JSON.stringify(out,null,2)+'\n')
