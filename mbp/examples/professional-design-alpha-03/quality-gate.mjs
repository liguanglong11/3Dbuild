#!/usr/bin/env node
// Executable MAIBuild Professional Design Standard v1.0 gate evaluator.
// Usage: node quality-gate.mjs standard.json results.json
import {readFileSync} from 'node:fs'
const [stdPath,resPath]=process.argv.slice(2)
const std=JSON.parse(readFileSync(stdPath,'utf8')); const res=JSON.parse(readFileSync(resPath,'utf8'))
const results=new Map((res.results||[]).map(x=>[x.id,x.status])); const passSet=new Set(['PASS'])
const req=(std.requiredAtL2||[]); const hard=std.hardGateIds||[]
const fails=[], missing=[]
for (const id of req){ const s=results.get(id); if(s===undefined)missing.push(id); else if(!passSet.has(s))fails.push({id,status:s,hardGate:hard.includes(id)}) }
const overall={targetLevel:'L2', achieved: req.length>0 && fails.length===0 && missing.length===0, requiredCount:req.length, passCount:req.filter(id=>passSet.has(results.get(id))).length, missing, failsCount:fails.length, hardGateFails:fails.filter(x=>x.hardGate).map(x=>x.id), anyHardGateFail:fails.some(x=>x.hardGate)}
const counts={}; for(const s of results.values())counts[s]=(counts[s]||0)+1
const out={schema:'maibuild/pds-quality-gate-result/1.0',date:'2026-12-21',standardId:std.id,selfAssessmentOnly:true,professionalSignoff:'NOT_OBTAINED',weightsNotUsed:true,counts,overall,details:(res.results||[]).map(x=>({...x,requiredAtL2:req.includes(x.id),hardGate:hard.includes(x.id)}))}
process.stdout.write(JSON.stringify(out,null,2)+'\n')
