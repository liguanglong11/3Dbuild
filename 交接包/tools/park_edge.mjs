// 边界围合（P55）：按风格包的「边界围合.视线高度_m」沿场地边界生成绿篱。
// 数据里三个风格包都定义了这条参数，但此前没有任何代码读取——本工具把它接上。
//
// 用法：node tools/park_edge.mjs <规格.json> <规则.json> --style minimal [--apply]
//   幂等：每次先清掉园区级 类型=绿篱 且 id 以 eng- 开头的件，再重新生成。
import { readFileSync, writeFileSync } from 'node:fs'

const argv = process.argv.slice(2)
const [input, ruleFile] = argv.filter((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
const si = argv.indexOf('--style')
const styleId = si >= 0 ? argv[si + 1] : 'minimal'
if (!input || !ruleFile) { console.error('用法: node tools/park_edge.mjs <规格.json> <规则.json> --style minimal [--apply]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync(ruleFile, 'utf8'))
const style = (rules['风格包'] || []).find((s) => s.id === styleId)
const vh = style?.['通道取值']?.['边界围合']?.['视线高度_m']
if (!vh) { console.log(`[边界围合] 风格 ${styleId} 未定义「边界围合.视线高度_m」→ 跳过（这是有意的风格差异）`); process.exit(0) }

const park = spec['园区']
const site = park['场地'] || {}
// 场地范围
const pts = []
for (const g of site['草坪基底'] || []) for (const p of g['多边形_m'] || []) pts.push(p)
for (const a of site['道路及硬质空地'] || []) if (Array.isArray(a['矩形_m'])) pts.push([a['矩形_m'][0], a['矩形_m'][1]], [a['矩形_m'][2], a['矩形_m'][3]])
if (!pts.length) { console.error('无场地范围'); process.exit(2) }
const B = { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) }
const boxes = Object.entries(park['建筑'] || {}).map(([bid, b]) => ({ bid, box: b['包围盒_m'] })).filter(x => x.box)

const SEG = 2.0, GAP = 0.1, DEEP = 0.5
const step = SEG + GAP
const out = []
const log = []
const nearBuilding = (x, y, pad = 1.6) => boxes.some(({ box }) => x > box.xmin - pad && x < box.xmax + pad && y > box.ymin - pad && y < box.ymax + pad)
// 路口要让开：落在道路/硬质空地矩形内的段不生成（否则把出入口堵死）
const areas = (site['道路及硬质空地'] || []).filter((a) => Array.isArray(a['矩形_m'])).map((a) => a['矩形_m'])
const onPaving = (x, y, pad = 0.8) => areas.some(([x0, y0, x1, y1]) => x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad)

// 四条边：外沿内退「深/2 + 0.15」，段中心均布
const edges = [
  { 名: '南', from: [B.x0, B.y0 + DEEP / 2 + 0.15], to: [B.x1, B.y0 + DEEP / 2 + 0.15], axis: 'x' },
  { 名: '北', from: [B.x0, B.y1 - DEEP / 2 - 0.15], to: [B.x1, B.y1 - DEEP / 2 - 0.15], axis: 'x' },
  { 名: '西', from: [B.x0 + DEEP / 2 + 0.15, B.y0], to: [B.x0 + DEEP / 2 + 0.15, B.y1], axis: 'y' },
  { 名: '东', from: [B.x1 - DEEP / 2 - 0.15, B.y0], to: [B.x1 - DEEP / 2 - 0.15, B.y1], axis: 'y' },
]
for (const e of edges) {
  const len = e.axis === 'x' ? e.to[0] - e.from[0] : e.to[1] - e.from[1]
  const n = Math.max(1, Math.floor(len / step))
  let placed = 0
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = e.axis === 'x' ? e.from[0] + (e.to[0] - e.from[0]) * t : e.from[0]
    const y = e.axis === 'x' ? e.from[1] : e.from[1] + (e.to[1] - e.from[1]) * t
    if (nearBuilding(x, y)) continue // 建筑占位处断开
    if (onPaving(x, y)) continue // 道路/广场处断开（保留出入口）
    out.push({
      id: `eng-park-hedge-${e.名}-${i + 1}`, 名称: `绿篱${e.名}${String(i + 1).padStart(3, '0')}`, 类型: '绿篱',
      位置: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, 0.03], 旋转: e.axis === 'x' ? 0 : 90,
      参数: { 长_m: SEG, 高_m: vh, 深_m: DEEP }, 托管: '引擎',
    })
    placed++
  }
  log.push(`${e.名} ${placed}/${n} 段`)
}

const before = (park['摆件'] || []).length
park['摆件'] = (park['摆件'] || []).filter((p) => !(p['类型'] === '绿篱' && String(p.id).startsWith('eng-')))
park['摆件'].push(...out)
console.log(`[边界围合] 风格 ${styleId} · 视线高度 ${vh}m · 段 ${SEG}m×${out.length} 件（${log.join(' / ')}）`)
console.log(`  园区摆件 ${before} → ${park['摆件'].length}`)
if (APPLY) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else console.log('  → dry-run（--apply 写入）')
