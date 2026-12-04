// 园区总平面生成（P57 起；P69 改为调用 tools/park_tools.mjs 的共用实现）
// 用法：node tools/park_plan.mjs <规格.json> [--apply] [--lamp 12] [--tree 12] [--bench 14]
import { readFileSync, writeFileSync } from 'node:fs'
import { parkPlan } from './park_tools.mjs'

const argv = process.argv.slice(2)
const input = argv.find((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
const num = (k, def) => { const i = argv.indexOf(k); return i >= 0 ? Number(argv[i + 1]) : def }
if (!input) { console.error('用法: node tools/park_plan.mjs <规格.json> [--apply]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync('furnish_rules.json', 'utf8'))
const before = (spec['园区']['摆件'] || []).length
const r = parkPlan(spec, rules, { lampGap: num('--lamp', 12), treeGap: num('--tree', 12), benchGap: num('--bench', 14) })
console.log(`[园区总平面] 生成 ${r.生成} 件`, JSON.stringify(r.byType), `（间距 灯${num('--lamp', 12)}/树${num('--tree', 12)}/凳${num('--bench', 14)} m）`)
console.log(`  园区摆件 ${before} → ${r.总数}`)
if (APPLY) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else console.log('  → dry-run（--apply 写入）')
