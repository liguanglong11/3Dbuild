// 入口台阶（P56 起；P69 改为调用 tools/park_tools.mjs）
// 用法：node tools/park_steps.mjs <规格.json> [--apply]
import { readFileSync, writeFileSync } from 'node:fs'
import { parkSteps } from './park_tools.mjs'

const argv = process.argv.slice(2)
const input = argv.find((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
if (!input) { console.error('用法: node tools/park_steps.mjs <规格.json> [--apply]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync('furnish_rules.json', 'utf8'))
const before = (spec['园区']['摆件'] || []).length
const r = parkSteps(spec, rules)
console.log(`[入口台阶] ${r.生成} 处`)
for (const l of r.log || []) console.log('  ' + l)
console.log(`  园区摆件 ${before} → ${r.总数}`)
if (APPLY) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else console.log('  → dry-run（--apply 写入）')
