// 园区摆件几何归一化（P53 起；P69 改为调用 tools/park_tools.mjs）
// 用法：node tools/park_normalize.mjs <规格.json> [--apply] [--module 0.45]
import { readFileSync, writeFileSync } from 'node:fs'
import { parkNormalize } from './park_tools.mjs'

const argv = process.argv.slice(2)
const input = argv.find((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
const mi = argv.indexOf('--module')
const MOD = mi >= 0 ? Number(argv[mi + 1]) : 0.45
if (!input) { console.error('用法: node tools/park_normalize.mjs <规格.json> [--apply] [--module 0.45]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync('furnish_rules.json', 'utf8'))
const r = parkNormalize(spec, rules, { module: MOD })
console.log(`[园区归一] 模数 ${MOD}m · 改动 ${r.改动} 处`)
for (const c of (r.changes || []).slice(0, 40)) console.log(`  ${c.动作}: ${c.件}(${c.类型})` + (c.位移 != null ? ` 位移 ${c.位移}m ${JSON.stringify(c.前)}→${JSON.stringify(c.后)}` : ` 对 ${c.对}`))
if (APPLY && r.改动) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else if (!APPLY) console.log('  → dry-run（--apply 写入）')
