// 园区摆件几何归一化（P53）：把室内那套「几何后处理」用到室外——
//   ① 模数取整（全局约束.模数_m）② 收进场地边界 ③ 两两重叠消解
// 与室内共用同一份判定：footprintOf / overlapsOf / TOLERANCE（引擎导出，不另立一套）。
//
// 用法：node tools/park_normalize.mjs <规格.json> [--apply] [--module 0.45]
//   无 --apply 只打印计划（dry-run）；--apply 写回，并把改动逐条列出。
// 注意：户外件目前均为 托管=手工，本工具是一次**显式数据迁移**（用户主动运行），
//       不违反 L3 契约（引擎 --apply 仍然不得改手工件）。
import { readFileSync, writeFileSync } from 'node:fs'
import { footprintOf, overlapsOf, sizeOfProp, TOLERANCE } from '../furnish_engine.mjs'

const argv = process.argv.slice(2)
const input = argv.find((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
const mi = argv.indexOf('--module')
const MOD = mi >= 0 ? Number(argv[mi + 1]) : 0.45
if (!input) { console.error('用法: node tools/park_normalize.mjs <规格.json> [--apply] [--module 0.45]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync('furnish_rules.json', 'utf8'))
const SIZES = rules['家具尺寸']['尺寸']
const site = spec['园区']['场地'] || {}
const props = spec['园区']['摆件'] || []

// 场地范围：草坪 + 道路 的外接矩形（数据里最可靠的范围来源）
const pts = []
for (const g of site['草坪基底'] || []) for (const p of g['多边形_m'] || []) pts.push(p)
for (const a of site['道路及硬质空地'] || []) if (Array.isArray(a['矩形_m'])) pts.push([a['矩形_m'][0], a['矩形_m'][1]], [a['矩形_m'][2], a['矩形_m'][3]])
if (!pts.length) { console.error('无场地范围数据'); process.exit(2) }
const B = { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) }

const snap = (v) => Math.round(v / MOD) * MOD
// 可动优先级：车辆/垃圾桶/可移动小品可挪；树/路灯/建筑附属不动
const MOVABLE = new Set(['小汽车', '垃圾桶', '长凳', '凳子', 'GLB模型', '异形雕塑'])
const changes = []

for (const p of props) {
  const before = [p['位置'][0], p['位置'][1]]
  const fp0 = footprintOf(p, SIZES)
  if (!fp0) continue
  // ① 模数取整
  let x = snap(p['位置'][0]), y = snap(p['位置'][1])
  // ② 收进场地（按足迹半宽夹住）
  const hw = (fp0.x1 - fp0.x0) / 2, hd = (fp0.y1 - fp0.y0) / 2
  x = Math.min(Math.max(x, B.x0 + hw), B.x1 - hw)
  y = Math.min(Math.max(y, B.y0 + hd), B.y1 - hd)
  // ③ 重叠消解（只挪可动件；不可动件原地保持，改为提示）
  p['位置'] = [Math.round(x * 100) / 100, Math.round(y * 100) / 100, p['位置'][2] ?? 0]
  const fp = footprintOf(p, SIZES)
  let moved = false
  for (const o of props) {
    if (o === p) continue
    const fo = footprintOf(o, SIZES)
    if (!fo || !overlapsOf(fp, fo)) continue
    if (!MOVABLE.has(p['类型'])) { changes.push({ 件: p['名称'], 类型: p['类型'], 动作: '重叠待人工处理（非可动件）', 对: o['名称'] }); break }
    // 沿最短分离轴推开
    const dx = (fp.x1 + fp.x0) / 2 - (fo.x1 + fo.x0) / 2
    const dy = (fp.y1 + fp.y0) / 2 - (fo.y1 + fo.y0) / 2
    const needX = (fp.x1 - fp.x0) / 2 + (fo.x1 - fo.x0) / 2 + TOLERANCE['家具间距_m'] ?? 0.06
    const needY = (fp.y1 - fp.y0) / 2 + (fo.y1 - fo.y0) / 2 + 0.06
    if (Math.abs(dx) / needX >= Math.abs(dy) / needY) p['位置'][0] = Math.round((o['位置'][0] + Math.sign(dx || 1) * needX) * 100) / 100
    else p['位置'][1] = Math.round((o['位置'][1] + Math.sign(dy || 1) * needY) * 100) / 100
    moved = true
  }
  const after = [p['位置'][0], p['位置'][1]]
  if (moved || Math.abs(after[0] - before[0]) > 1e-6 || Math.abs(after[1] - before[1]) > 1e-6) {
    const d = Math.hypot(after[0] - before[0], after[1] - before[1])
    changes.push({ 件: p['名称'], 类型: p['类型'], 动作: moved ? '重叠消解' : '模数/边界', 位移: +d.toFixed(2), 前: before.map(v => +v.toFixed(2)), 后: after.map(v => +v.toFixed(2)) })
  }
}

console.log(`[园区归一] 模数 ${MOD}m · 场地 x[${B.x0.toFixed(1)},${B.x1.toFixed(1)}] y[${B.y0.toFixed(1)},${B.y1.toFixed(1)}] · 摆件 ${props.length} 件`)
if (!changes.length) console.log('  无需改动')
for (const c of changes) console.log(`  ${c.动作}: ${c.件}(${c.类型})` + (c.位移 != null ? ` 位移 ${c.位移}m ${JSON.stringify(c.前)}→${JSON.stringify(c.后)}` : ` 对 ${c.对}`))
if (APPLY && changes.length) {
  writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8')
  console.log(`  → 已写回 ${input}（${changes.length} 处改动）`)
} else if (!APPLY) {
  console.log('  → dry-run：加 --apply 才会写回')
}
