// 园区总平面生成（P57）：沿园路布置路灯/行道树、广场布置坐凳——把「手放」变成「确定性生成」。
// 规则要点：
//   ① 沿「道路」（名称含「路」）两侧交错布灯与树，间距取自参数；
//   ② 广场（硬质空地）沿朝建筑一侧布坐凳，成对朝向建筑；
//   ③ **避让**：与已有手工件（同类型 6m 内）、建筑包围盒、场地边界冲突的位不生成——只填空隙，不覆盖人工布置；
//   ④ 幂等：先清 园区级 且 id 以 eng-park- 开头 的同类件，再重新生成。
//
// 用法：node tools/park_plan.mjs <规格.json> [--apply] [--lamp 12] [--tree 12] [--bench 14]
import { readFileSync, writeFileSync } from 'node:fs'
import { footprintOf, overlapsOf, DESIGN_ADJACENT } from '../furnish_engine.mjs'

const argv = process.argv.slice(2)
const input = argv.find((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
const num = (k, def) => { const i = argv.indexOf(k); return i >= 0 ? Number(argv[i + 1]) : def }
const LAMP_GAP = num('--lamp', 12), TREE_GAP = num('--tree', 12), BENCH_GAP = num('--bench', 14)
if (!input) { console.error('用法: node tools/park_plan.mjs <规格.json> [--apply]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
const rules = JSON.parse(readFileSync('furnish_rules.json', 'utf8'))
const SIZES = rules['家具尺寸']['尺寸']
const park = spec['园区']
const site = park['场地'] || {}
const props = park['摆件'] || []
const areas = (site['道路及硬质空地'] || []).filter((a) => Array.isArray(a['矩形_m']))
const roads = areas.filter((a) => /路/.test(a['名称'] || ''))
const plazas = areas.filter((a) => !/路/.test(a['名称'] || ''))
const boxes = Object.entries(park['建筑'] || {}).map(([, b]) => b['包围盒_m']).filter(Boolean)

const manual = props.filter((p) => !String(p.id).startsWith('eng-park-'))
const near = (x, y, types, d) => {
  for (const p of manual) {
    if (types && !types.includes(p['类型'])) continue
    const [px, py] = p['位置']
    if (Math.hypot(px - x, py - y) < d) return true
  }
  return false
}
const inBuilding = (x, y, pad = 2.5) => boxes.some((b) => x > b.xmin - pad && x < b.xmax + pad && y > b.ymin - pad && y < b.ymax + pad)
const fits = (type, x, y, rot, others) => {
  const rec = { 类型: type, 位置: [x, y, 0.03], 参数: {}, 旋转: rot }
  const fp = footprintOf(rec, SIZES)
  if (!fp) return false
  return !others.some((o) => {
    const pair = [type, o['类型']].sort().join('|')
    if (DESIGN_ADJACENT.has(pair)) return false // 设计邻接（桌+伞）不算冲突
    const fo = footprintOf(o, SIZES)
    return fo && overlapsOf(fp, fo)
  })
}

const out = []
// 入口台阶/门洞 3m 内不放休憩家具（否则会挡住进门动线——C 南门实测被长椅挡死）
const steps = (props || []).filter((p) => p['类型'] === '入口台阶')
const nearEntrance = (x, y, d = 3.0) => steps.some((p) => Math.hypot(p['位置'][0] - x, p['位置'][1] - y) < d)
const onRoad = (x, y, pad = 0.5) => roads.some((r) => { const [x0, y0, x1, y1] = r['矩形_m']; return x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad })
const put = (type, x, y, rot, extra = {}) => {
  if (inBuilding(x, y)) return false
  if (onRoad(x, y)) return false // 路口/路面上一律不放（交叉处最容易漏）
  if (!fits(type, x, y, rot, out)) return false
  out.push({ id: `eng-park-${type}-${out.length + 1}`, 名称: `${type}${String(out.length + 1).padStart(2, '0')}`, 类型: type,
    位置: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, 0.03], 旋转: rot, 参数: extra, 托管: '引擎' })
  return true
}

// ① 沿路布灯（北侧，向外 2.0m）与树（南侧，向外 3.0m）——两侧交错，形成街道断面
for (const r of roads) {
  const [x0, y0, x1, y1] = r['矩形_m']
  const longX = (x1 - x0) >= (y1 - y0)
  const L = longX ? x1 - x0 : y1 - y0
  const nl = Math.max(1, Math.floor(L / LAMP_GAP))
  // 垂直道路走向向外偏移：东西走向 → 灯在北、树在南；南北走向 → 灯在东、树在西
  for (let i = 0; i < nl; i++) {
    const t = (i + 0.5) / nl
    const x = longX ? x0 + L * t : x1 + 2.0
    const y = longX ? y1 + 2.0 : y0 + (y1 - y0) * t
    if (near(x, y, ['路灯'], 6)) continue // 已有手工灯 6m 内不重复
    put('路灯', x, y, longX ? 180 : 90)
  }
  const nt = Math.max(0, Math.floor(L / TREE_GAP) - 1)
  for (let i = 0; i < nt; i++) {
    const t = (i + 1) / (nt + 1)
    const x = longX ? x0 + L * t : x0 - 3.0
    const y = longX ? y0 - 3.0 : y0 + (y1 - y0) * t
    if (near(x, y, ['树'], 6)) continue
    put('树', x, y, 0, { 高_m: 4.2 })
  }
}

// ② 广场布坐凳：沿朝建筑（北）一侧，成排朝向建筑
for (const pl of plazas) {
  const [x0, y0, x1, y1] = pl['矩形_m']
  if (y1 - y0 < 8) continue // 窄平台（如 C 南侧平台 7.5m）不放休憩家具，避免堵门
  const L = x1 - x0
  const nb = Math.max(1, Math.floor(L / BENCH_GAP))
  for (let i = 0; i < nb; i++) {
    const x = x0 + L * (i + 0.5) / nb
    const y = y0 + 1.6
    if (nearEntrance(x, y) || near(x, y, ['长椅'], 5)) continue
    put('长椅', x, y, 180) // 面朝北（建筑方向）
  }
}

// ③ 广场休憩组：户外桌 + 遮阳伞（桌伞成组，间距 16m，布在广场中带）
for (const pl of plazas) {
  const [x0, y0, x1, y1] = pl['矩形_m']
  if (y1 - y0 < 8) continue
  const L = x1 - x0
  const ng = Math.max(1, Math.floor(L / 16))
  for (let i = 0; i < ng; i++) {
    const x = x0 + L * (i + 0.5) / ng
    const y = y0 + Math.min(12, (y1 - y0) * 0.45) // 广场中带（靠边会贴相机出画）
    if (nearEntrance(x, y) || near(x, y, ['户外桌', '遮阳伞'], 6)) continue
    put('户外桌', x, y, 0)
    put('遮阳伞', x, y, 0) // 伞立在桌心（不与桌冲突：桌足迹在伞杆下方可重叠→fits 会拦，故先放伞再放桌）
  }
}

// ④ 花箱：沿广场前沿与东西向园路北侧，间距 8m
for (const pl of plazas) {
  const [x0, y0, x1, y1] = pl['矩形_m']
  const L = x1 - x0
  const n = Math.max(1, Math.floor(L / 8))
  for (let i = 0; i < n; i++) {
    const x = x0 + L * (i + 0.5) / n
    if (near(x, y0 + 0.9, ['花箱'], 4)) continue
    put('花箱', x, y0 + 0.9, 0)
  }
}

// ⑤ 指示牌：园路与建筑入口附近各一处（面朝道路）
for (const r of roads) {
  const [x0, y0, x1, y1] = r['矩形_m']
  const longX = (x1 - x0) >= (y1 - y0)
  const n = longX ? 2 : 1
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / (n + 1)
    const x = longX ? x0 + (x1 - x0) * t : x0 - 2.2
    const y = longX ? y0 - 2.2 : y0 + (y1 - y0) * t
    if (near(x, y, ['指示牌'], 20)) continue
    put('指示牌', x, y, longX ? 180 : 90)
  }
}

// ⑥ 停车位标线：按 场地.停车位.列表 铺（与体检的车位判定同源数据）
for (const b of (site['停车位'] && site['停车位']['列表']) || []) {
  const [cx, cy] = b['中心_m'] || [0, 0]
  const rot = Number(b['朝向']) || 0
  out.push({ id: `eng-park-停车位-${b['名称'] || out.length}`, 名称: b['名称'] || `停车位${out.length + 1}`, 类型: '停车位',
    位置: [Math.round(cx * 100) / 100, Math.round(cy * 100) / 100, 0.02], 旋转: rot,
    参数: { 长_m: Number(b['长_m']) || 5.5, 宽_m: Number(b['宽_m']) || 2.5 }, 托管: '引擎' })
}

// ⑥.5 山顶树：在每个地形土丘中心放一棵（同时验证「摆件坐坡」是否生效）
for (const m of (site['地形'] && site['地形']['土丘']) || []) {
  const [cx, cy] = m['中心_m'] || [0, 0]
  const rec = { 类型: '树', 位置: [cx, cy, 0.03], 参数: { 高_m: 5.0 }, 旋转: 0 }
  if (inBuilding(cx, cy, 1.0) || onRoad(cx, cy)) continue
  const fp = footprintOf(rec, SIZES)
  if (!fp || out.some((o) => { const fo = footprintOf(o, SIZES); return fo && overlapsOf(fp, fo) })) continue
  out.push({ id: `eng-park-山顶树-${out.length + 1}`, 名称: `山顶树${String(out.length + 1).padStart(2, '0')}`, 类型: '树',
    位置: [cx, cy, 0.03], 旋转: 0, 参数: { 高_m: 5.0 }, 托管: '引擎' })
}

// ⑦ 景观构件：水池 / 土丘 / 坡道（位置为本版写死的意向点，后续可挪到场地数据里）
const LANDMARKS = [
  { 类型: '水池', x: -20, y: 15, rot: 0, 参数: { 直径_m: 6.0, 深_m: 0.45 } },
  // 土丘已改由「场地.地形」的真几何坡面承担（P63），此处不再放构件，避免叠两层
  // B 东门台阶旁的无障碍坡道：建筑在西，坡道向东延伸并「向西升高」→ rot 270
  { 类型: '坡道', x: -31.9, y: 37.4, rot: 270, 参数: { 长_m: 3.6, 宽_m: 1.4, 高_m: 0.45 } },
]
for (const L of LANDMARKS) {
  // 景观构件允许贴建筑（坡道本就该接门口、水池土丘可做建筑前景观），故只挡 0.3m
  if (inBuilding(L.x, L.y, 0.3) || onRoad(L.x, L.y)) continue
  const rec = { 类型: L.类型, 位置: [L.x, L.y, 0.03], 参数: L.参数, 旋转: L.rot }
  const fp = footprintOf(rec, SIZES)
  if (!fp || out.some((o) => { const fo = footprintOf(o, SIZES); return fo && overlapsOf(fp, fo) })) continue
  out.push({ id: `eng-park-${L.类型}-${out.length + 1}`, 名称: `${L.类型}${String(out.length + 1).padStart(2, '0')}`, 类型: L.类型,
    位置: [L.x, L.y, 0.03], 旋转: L.rot, 参数: L.参数, 托管: '引擎' })
}

park['摆件'] = props.filter((p) => !(String(p.id).startsWith('eng-park-') && ['路灯', '树', '长椅', '户外桌', '遮阳伞', '花箱', '指示牌', '停车位', '水池', '土丘', '坡道'].includes(p['类型'])))
park['摆件'].push(...out)
const byType = out.reduce((m, p) => (m[p['类型']] = (m[p['类型']] || 0) + 1, m), {})
console.log(`[园区总平面] 生成 ${out.length} 件`, JSON.stringify(byType), `（间距 灯${LAMP_GAP}/树${TREE_GAP}/凳${BENCH_GAP} m）`)
console.log(`  园区摆件 ${props.length} → ${park['摆件'].length}`)
if (APPLY) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else console.log('  → dry-run（--apply 写入）')
