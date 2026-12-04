// 园区工具（P69）：总平面 / 边界围合 / 入口台阶 / 几何归一化——**node CLI 与浏览器共用同一份实现**。
// 每个函数接收 (spec, rules?, opt?)，**就地修改 spec.园区**，返回 { log, ...统计 }；不做文件 IO（IO 留在 CLI 外壳）。
// 这样渲染器里点按钮和命令行跑的是同一套代码，不会出现"UI 与 CLI 结果不一致"。
import { footprintOf, overlapsOf, sizeOfProp, doorCenterOf, rotForFacing, TOLERANCE, DESIGN_ADJACENT } from '../furnish_engine.mjs'

/** 总平面：沿路布灯/树、广场布凳/桌伞/花箱/指示牌、车位标线、山顶树、景观构件 */
export function parkPlan(spec, rules, opt = {}) {
  const LAMP_GAP = Number(opt.lampGap) || 12, TREE_GAP = Number(opt.treeGap) || 12, BENCH_GAP = Number(opt.benchGap) || 14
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


  park['摆件'] = (park['摆件'] || []).filter((p) => !(String(p.id).startsWith('eng-park-') && ['路灯', '树', '长椅', '户外桌', '遮阳伞', '花箱', '指示牌', '停车位', '水池', '土丘', '坡道'].includes(p['类型'])))
  park['摆件'].push(...out)
  const byType = out.reduce((m, p) => (m[p['类型']] = (m[p['类型']] || 0) + 1, m), {})
  return { 生成: out.length, byType, 总数: park['摆件'].length }
}

/** 边界围合：按风格「边界围合.视线高度_m」沿场地四边布绿篱（建筑与路口断开） */
export function parkEdge(spec, rules, opt = {}) {
  const styleId = opt.style || 'minimal'
  const style = (rules['风格包'] || []).find((s) => s.id === styleId)
  const vh = style?.['通道取值']?.['边界围合']?.['视线高度_m']
  if (!vh) return { 生成: 0, 跳过: true, 原因: `风格 ${styleId} 未定义「边界围合.视线高度_m」` } // 有意的风格差异，不算错误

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
  return { 生成: out.length, 总数: park['摆件'].length, 视线高度: vh }
}

/** 入口台阶：按「场地.入口台阶.列表」在建筑入口生成台阶（门外被别的楼挡住则跳过） */
export function parkSteps(spec, rules, opt = {}) {
  const SIZES = rules && rules['家具尺寸'] ? rules['家具尺寸']['尺寸'] : {}

const park = spec['园区']
const site = park['场地'] || {}
const list = (site['入口台阶'] && site['入口台阶']['列表']) || []
if (!list.length) { console.log('[入口台阶] 无数据（场地.入口台阶.列表），跳过'); process.exit(0) }

const STEP_H = 0.15, TREAD = 0.30, BOTTOM = 0.90, WIDTH_PAD = 0.80
const out = [], log = []

for (const ent of list) {
  const b = park['建筑'][ent['建筑']]
  if (!b) { log.push(`${ent['建筑']}: 无此建筑`); continue }
  const box = b['包围盒_m']
  const fl = (b['楼层'] || [])[0]
  const rooms = fl ? fl['房间'] || [] : []
  // 找门开在指定侧的底层房间（走廊不算）
  const box0 = b['包围盒_m']
  const others = Object.entries(park['建筑']).filter(([k]) => k !== ent['建筑']).map(([, v]) => v['包围盒_m']).filter(Boolean)
  // 门外落脚点是否被另一栋楼占住（B1 南门正对 B 栋那种情况）
  const outwardOf = (side) => ({ E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] }[side])
  const blocked = (side, c) => {
    const [dx, dy] = outwardOf(side)
    const px = (side === 'E' || side === 'W') ? { E: box0.xmax, W: box0.xmin }[side] + dx * 2.0 : c
    const py = (side === 'N' || side === 'S') ? { N: box0.ymax, S: box0.ymin }[side] + dy * 2.0 : c
    return others.some((o) => px > o.xmin && px < o.xmax && py > o.ymin && py < o.ymax)
  }
  let door = null, room = null
  for (const r of rooms) {
    if (r['类型'] === '走廊') continue
    const d = doorCenterOf(r, rooms)
    if (!d || d.side !== ent['侧']) continue
    if (blocked(d.side, d.c)) continue // 门外是别的楼，跳过
    door = d; room = r; break
  }
  if (!door) { log.push(`${ent['建筑']}: 首层无朝 ${ent['侧']} 且门外无遮挡的门，跳过`); continue }
  const n = ent['级数'] || Math.round((b['墙底标高_m'] || 0.45) / STEP_H)
  const wide = Math.max(1.2, (door.w || 0.9) + WIDTH_PAD)
  const depth = BOTTOM + Math.max(0, n - 1) * TREAD
  // 墙面世界坐标 + 向外方向
  const side = ent['侧']
  const face = { E: box.xmax, W: box.xmin, N: box.ymax, S: box.ymin }[side]
  const [dx, dy] = outwardOf(side)
  const halfD = depth / 2 + 0.02 // 对称几何 → 外移半深；+2cm 缝，避免与建筑轮廓边界相切被判定穿墙
  const [x, y] = (side === 'E' || side === 'W')
    ? [face + dx * halfD, door.c]
    : [door.c, face + dy * halfD]
  out.push({
    id: `eng-park-steps-${ent['建筑']}-${side}`, 名称: `入口台阶${ent['建筑']}${side}`, 类型: '入口台阶',
    位置: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, 0],
    旋转: rotForFacing('+Z', side), // 踏步朝外
    参数: { 宽_m: Math.round(wide * 10) / 10, 级数: n, 踏步深_m: TREAD, 最下深_m: BOTTOM },
    托管: '引擎',
  })
  log.push(`${ent['建筑']} ${side} → 门心 ${door.c.toFixed(2)} · 宽 ${wide.toFixed(2)}m · ${n} 级 · 出挑 ${depth.toFixed(2)}m`)
}


  park['摆件'] = (park['摆件'] || []).filter((p) => !(p['类型'] === '入口台阶' && String(p.id).startsWith('eng-')))
  park['摆件'].push(...out)
  return { 生成: out.length, 总数: park['摆件'].length, log }
}

/** 几何归一化：园区摆件对齐模数 + 收进场地边界 + 两两重叠消解（判定与室内同源） */
export function parkNormalize(spec, rules, opt = {}) {
  const MOD = Number(opt.module) || 0.45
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


  return { 改动: changes.length, changes }
}
