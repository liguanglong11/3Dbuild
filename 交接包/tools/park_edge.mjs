// 边界围合（P55 起；P69 改为调用 tools/park_tools.mjs）
// 用法：node tools/park_edge.mjs <规格.json> <规则.json> --style minimal [--apply]
import { readFileSync, writeFileSync } from 'node:fs'
import { parkEdge } from './park_tools.mjs'

const argv = process.argv.slice(2)
const [input, ruleFile] = argv.filter((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
const si = argv.indexOf('--style')
const styleId = si >= 0 ? argv[si + 1] : 'minimal'
if (!input || !ruleFile) { console.error('用法: node tools/park_edge.mjs <规格.json> <规则.json> --style minimal [--apply]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync(ruleFile, 'utf8'))
const before = (spec['园区']['摆件'] || []).length
const r = parkEdge(spec, rules, { style: styleId })
if (r.跳过) { console.log(`[边界围合] ${r.原因} → 跳过（这是有意的风格差异）`); process.exit(0) }
console.log(`[边界围合] 风格 ${styleId} · 视线高度 ${r.视线高度}m · 段 ${r.生成} 件`)
console.log(`  园区摆件 ${before} → ${r.总数}`)
if (APPLY) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else console.log('  → dry-run（--apply 写入）')
