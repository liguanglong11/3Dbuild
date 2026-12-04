#!/usr/bin/env node
/**
 * furnish 引擎 v0.2（一期：布局通道 + 五套功能模板 + 语义朝向）
 * - 同构：node CLI 与浏览器单文件渲染器共用同一核心（零依赖、不碰 fs/process/DOM）
 * - 浏览器：build.mjs 把本文件包成 IIFE → window.FurnishEngine = { planFloor, FRONT, rotForFacing, faceOfOrient }
 * 用法(node): node furnish_engine.mjs <园区.json> <规则.json> --building C --floor 1 --style minimal [--apply]
 *   无 --apply 时仅打印规划结果（dry-run）；--apply 幂等写回（eng- 前缀 id，重跑先清旧）
 * 通道：「布局」+「密度留白」+「色彩」+「材质」涂饰 +「空间材质」（风格差异从家具延伸到空间本体：地板/墙面/吊顶）；光线通道由渲染器底座承载（日光预设/灯具真光源）。
 */
import fs from 'node:fs' // CLI 专用；浏览器 IIFE 构建时此行被剥除，核心不依赖它

// ==================== 核心（同构起点：以下不引用 fs/process/DOM） ====================

// ---------- 微型公式求值器（数量公式：数字/标识符/floor/ceil/min/max/round/四则/括号） ----------
function compileFormula(src) {
  const tokens = String(src).match(/\d+\.?\d*|[A-Za-z_一-鿿]+|[()+\-*/,]/g) || []
  return (ctx) => {
    let p = 0
    const tk = tokens
    const pe = () => tk[p]
    const ea = () => tk[p++]
    function ex() { let v = tm(); while (pe() === '+' || pe() === '-') { const op = ea(); const r = tm(); v = op === '+' ? v + r : v - r } return v }
    function tm() { let v = fc(); while (pe() === '*' || pe() === '/') { const op = ea(); const r = fc(); v = op === '*' ? v * r : v / r } return v }
    function fc() {
      const t = ea()
      if (t === '(') { const v = ex(); ea(); return v }
      if (t === '-') return -fc()
      if (t && /^\d/.test(t)) return parseFloat(t)
      if (t === 'floor') { ea(); const v = ex(); ea(); return Math.floor(v) }
      if (t === 'ceil') { ea(); const v = ex(); ea(); return Math.ceil(v) }
      if (t === 'round') { ea(); const v = ex(); ea(); return Math.round(v) }
      if (t === 'min' || t === 'max') { ea(); const args = [ex()]; while (pe() === ',') { ea(); args.push(ex()) } ea(); return Math[t](...args) }
      if (t in ctx) return ctx[t]
      throw new Error('公式未知标识符: ' + t)
    }
    return ex()
  }
}

// ---------- 空间解析 ----------
function rectOf(room) {
  const x0 = room['定位_x_m'], x1 = x0 + room['宽_m']
  const y0 = room['定位_y_m'], y1 = y0 + room['深_m']
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: room['宽_m'], d: room['深_m'], 面积: room['宽_m'] * room['深_m'], 墙长: Math.max(room['宽_m'], room['深_m']), 深: Math.min(room['宽_m'], room['深_m']) }
}
// 门假设：位于面向走廊一侧长墙的中点（规格未给房间内门定位，MVP 假设）
// 门心推导（规范实现，与 viewer.js roomDoorSpec 逐行同规则）：朝走廊中心、钳在洞口半宽内。
// 曾经"引擎与渲染器各写一套"导致静默漂移（P18 教训），这里收成唯一实现，audit 也从这里 import。
function doorCenterOf(room, rooms) {
  const corr = (rooms || []).find((x) => x !== room && x['类型'] === '走廊')
  const cx = Number(room['定位_x_m']) + Number(room['宽_m']) / 2
  const cy = Number(room['定位_y_m']) + Number(room['深_m']) / 2
  const dw = Math.max(0.3, Math.min((room['门洞'] && room['门洞']['宽_m']) || 0.9, Number(room['宽_m']) - 0.2, Number(room['深_m']) - 0.2))
  if (!corr) return { side: 'S', c: cx, w: dw }
  const ccx = Number(corr['定位_x_m']) + Number(corr['宽_m']) / 2
  const ccy = Number(corr['定位_y_m']) + Number(corr['深_m']) / 2
  const dx = ccx - cx, dy = ccy - cy
  if (Math.abs(dy) >= Math.abs(dx)) {
    const side = dy > 0 ? 'N' : 'S'
    return { side, c: Math.min(Math.max(ccx, Number(room['定位_x_m']) + dw / 2 + 0.25), Number(room['定位_x_m']) + Number(room['宽_m']) - dw / 2 - 0.25), w: dw }
  }
  const side = dx > 0 ? 'E' : 'W'
  return { side, c: Math.min(Math.max(ccy, Number(room['定位_y_m']) + dw / 2 + 0.25), Number(room['定位_y_m']) + Number(room['深_m']) - dw / 2 - 0.25), w: dw }
}

/** 动线带：门 → 对面墙的通行走廊，宽度 max(1.0, 门宽+0.3)，贯穿房间 */
function circulationBandOf(room, rooms, rect) {
  const d = doorCenterOf(room, rooms)
  const w = Math.max(1.0, d.w + 0.3)
  if (d.side === 'N' || d.side === 'S') return { x0: d.c - w / 2, x1: d.c + w / 2, y0: rect.y0, y1: rect.y1, w, side: d.side }
  return { x0: rect.x0, x1: rect.x1, y0: d.c - w / 2, y1: d.c + w / 2, w, side: d.side }
}

// ---------- 朝向体系（与 viewer.js GEN_FRONT / FRONT_ROT 严格同约定） ----------
// 渲染器旋转语义：mesh.rotation.y = rot·π/180（世界系，x东/z南，因 spec y北→world −z）
const FRONT = { // 类型 → 正面轴（未登记者=轴对称/180°对称，rot 恒 0）
  '沙发': '+Z', '床': '+Z', '长椅': '+Z', '椅子': '+Z', '橱柜': '+Z', '相框': '+Z',
  '书架': '+Z', '电视柜': '+Z', '吧椅': '+Z', '接待台': '+Z',
  '挂画': '+X', '路灯': '+X', '壁灯': '+X',
  '小汽车': '+X', // 车头朝 +X（与 asset_registry.正面轴 一致；两表曾不一致，见 P53）
  '展示柜': '+Z', '扶手椅': '+Z', // P48 新增类型，补齐朝向语义（此前缺失 → rot 恒 0，转不动）
  '入口台阶': '+Z', // 踏步朝外（+Z 为向外的踏步方向）
  '指示牌': '+Z', // 牌面朝向
  '坡道': '+Z', // 上行方向
  // AUTO-SYNC-START（由 tools/check_orientation.mjs 维护：素材注册表声明了正面轴、但这里漏登记的类型会写在这）
  // AUTO-SYNC-END
}
const FRONT_ROT = {
  '+X': { E: 0, S: -90, W: 180, N: 90 },
  '-X': { E: 180, S: 90, W: 0, N: -90 },
  '+Z': { E: 90, S: 0, W: -90, N: 180 },
  '-Z': { E: -90, S: 180, W: 90, N: 0 },
}
const FACE_OPP = { S: 'N', N: 'S', E: 'W', W: 'E' }
function rotForFacing(front, face) { const m = FRONT_ROT[front]; return (m && m[face]) || 0 }
// 朝向语义（furnish_rules.json「朝向语义」词表）→ 面朝罗盘方向；null=任意（rot 0）
function faceOfOrient(o, wall, door) {
  if (o === '朝门') return door || null
  if (o === '任意' || !o) return null
  // 面朝室内 / 面朝走廊 / 垂直墙朝外 / 顺墙 / 朝焦点(无焦点登记时回退)：均 = 背离所贴墙
  return wall ? FACE_OPP[wall] : null
}
function rotOf(类型, face) { const f = FRONT[类型]; return f && face ? rotForFacing(f, face) : 0 }
function compassOf(dx, dy) { // 方向向量 → 最近罗盘方向（焦点朝向用）
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'E' : 'W'
  return dy >= 0 ? 'N' : 'S'
}
const DEFAULT_ORIENT = { '沙发': '面朝室内', '茶几': '面朝室内', '地毯': '顺墙', '床': '面朝室内', '橱柜': '面朝室内', '挂画': '垂直墙朝外', '长椅': '面朝室内', '椅子': '朝焦点', '书架': '面朝室内', '电视柜': '面朝室内', '接待台': '面朝室内', '边几': '任意', '吧椅': '朝焦点', '壁灯': '垂直墙朝外' }

// ---------- 落位算子（纯函数：返回 [{x,y,z,rot}] 或点位，rot 由 furnishRoom 按朝向体系统一结算） ----------
const OP = {
  // 沿远离门的长墙均分（条带房间主模式）；wall = 所贴墙罗盘方向（'S'=规格 y0 侧）
  '靠墙均分'(rect, door, n, size = 1) {
    const wall = door ? (door.side === 'N' ? 'S' : 'N') : 'S'
    const xs = []
    for (let i = 0; i < n; i++) xs.push(rect.x0 + rect.w * (i + 0.5) / n)
    return { wall, pts: xs.map(x => ({ x })) }
  },
  // 贴墙 y：背部 ≥ 墙内脸(±0.08) + eps（净距硬约束优先于模数）
  '贴墙Y'(rect, wall, half, eps = 0.02) {
    return wall === 'S' ? rect.y0 + 0.08 + half + eps : rect.y1 - 0.08 - half - eps
  },
  '前偏移'(pt, wall, off) {
    return { x: pt.x, y: wall === 'S' ? pt.y + off : pt.y - off }
  },
  '角部'(rect, n) {
    const cs = [{ x: rect.x0 + 0.4, y: rect.y0 + 0.4 }, { x: rect.x1 - 0.4, y: rect.y0 + 0.4 }, { x: rect.x0 + 0.4, y: rect.y1 - 0.4 }, { x: rect.x1 - 0.4, y: rect.y1 - 0.4 }]
    return n >= 4 ? cs : [cs[0], cs[3]].slice(0, n)
  },
  '两侧墙交错'(rect, n) {
    const pts = []
    const step = rect.w / n
    for (let i = 0; i < n; i++) {
      const south = i % 2 === 0
      pts.push({ x: rect.x0 + step * (i + 0.5), y: south ? rect.y0 + 0.11 : rect.y1 - 0.11, south })
    }
    return pts
  },
  '端头'(rect, n) {
    return [{ x: rect.x1 - 0.6, y: rect.cy }, { x: rect.x0 + 0.6, y: rect.cy }].slice(0, n)
  },
  '墙边均分'(rect, n, phase = 0.5) {
    const pts = []
    for (let i = 0; i < n; i++) pts.push({ x: rect.x0 + rect.w * (i + phase) / n, y: rect.y1 - 0.28 })
    return pts
  },
}

// ---------- 布局卡片解释器（二期：风格包「布局.引用卡片 − 禁用卡片」→ 确定性落位修正） ----------
// 管线顺序固定：贴墙服务 → 门洞净区 → 中央留白 → 对称校核 → 走廊对景 → 模数取整（取整永远最后）
const CARD_PIPELINE = ['svc-wall-01', 'flow-01', 'void-01', 'axis-sym-01', 'vista-seq-01', 'frame-view-01', 'kahn-servant-01', 'scarpa-joint-01', 'andon-light-01', 'mies-flow-01', 'wright-hearth-01', 'masuno-stones-01', 'modular-01']
function nearestWallOf(rect, x, y) {
  const d = { S: y - rect.y0, N: rect.y1 - y, W: x - rect.x0, E: rect.x1 - x }
  let best = 'S', bv = d.S
  for (const k of ['N', 'W', 'E']) if (d[k] < bv - 1e-9) { bv = d[k]; best = k }
  return best
}
const HALF_SIZE = { '沙发': 0.45, '茶几': 0.3, '地毯': 0.7, '书架': 0.16, '电视柜': 0.21, '接待台': 0.28, '边几': 0.25, '吧椅': 0.2 } // 与 furnishRoom 大开间分支同表
const CARD_OP = {
  // 路易斯·康 服务/被服务：服务件（橱柜/垃圾桶等）钳位到最近墙（离墙参数+半深），面朝室内
  'svc-wall-01'(out, rect, card) {
    const 物 = new Set(card['物'] || [])
    const off = card['参数']?.['离墙_m'] ?? 0.06
    let n = 0
    for (const p of out) {
      if (!物.has(p['类型'])) continue
      const half = ((p['参数']?.['深_m'] ?? p['参数']?.['宽_m']) || 0.5) / 2
      const w = nearestWallOf(rect, p['位置'][0], p['位置'][1])
      const dist = 0.08 + half + off // 墙内脸 0.08 + 半深 + 离墙
      if (w === 'S') p['位置'][1] = rect.y0 + dist
      else if (w === 'N') p['位置'][1] = rect.y1 - dist
      else if (w === 'W') p['位置'][0] = rect.x0 + dist
      else p['位置'][0] = rect.x1 - dist
      p['旋转'] = rotOf(p['类型'], FACE_OPP[w])
      n++
    }
    return `服务件贴墙 ×${n}`
  },
  // 赖特 流动空间：门洞净区（门心在门墙中点），净区内非地毯/挂画件沿墙滑出
  'flow-01'(out, rect, door, env) {
    if (!door || !door.side) return '非房间（无门）跳过'
    const R = env.globals?.['门洞前禁放半径_m'] ?? 1.0
    const exempt = new Set(['地毯', '挂画'])
    let n = 0
    for (const p of out) {
      if (exempt.has(p['类型'])) continue
      const [x, y] = p['位置']
      let ai = -1, center = 0, lo = 0, hi = 0
      if (door.side === 'N' || door.side === 'S') {
        const wallY = door.side === 'S' ? rect.y0 : rect.y1
        const depthIn = (y - wallY) * (door.side === 'S' ? 1 : -1)
        if (Math.abs(x - rect.cx) < R && depthIn > 0 && depthIn < R + 0.4) { ai = 0; center = rect.cx; lo = rect.x0 + 0.3; hi = rect.x1 - 0.3 }
      } else {
        const wallX = door.side === 'W' ? rect.x0 : rect.x1
        const depthIn = (x - wallX) * (door.side === 'W' ? 1 : -1)
        if (Math.abs(y - rect.cy) < R && depthIn > 0 && depthIn < R + 0.4) { ai = 1; center = rect.cy; lo = rect.y0 + 0.3; hi = rect.y1 - 0.3 }
      }
      if (ai < 0) continue
      const target = p['位置'][ai] < center ? center - R - 0.05 : center + R + 0.05
      p['位置'][ai] = Math.min(Math.max(target, lo), hi)
      n++
    }
    return `门洞净区滑出 ×${n}`
  },
  // 密斯/日式 留白：中央留白圆（直径参数），圆内非豁免件按「类型+最近墙」分组，整组沿墙自由轴在留白带外两段均分
  'void-01'(out, rect, card, floorZ) {
    const r = (card['参数']?.['中央留白直径_m'] ?? 2.0) / 2
    // 豁免：地毯/挂画 + 明显离地的（如挂画 z=地坪+1.4）；必须相对本层地坪判，否则二层以上整层被豁免
    const exempt = (p) => ['地毯', '挂画'].includes(p['类型']) || (p['位置'][2] - floorZ) > 1
    const inside = (p) => Math.hypot(p['位置'][0] - rect.cx, p['位置'][1] - rect.cy) < r
    const groups = new Map() // 类型|墙 → {wall, props}
    for (const p of out) {
      if (exempt(p)) continue
      const w = nearestWallOf(rect, p['位置'][0], p['位置'][1])
      const key = p['类型'] + '|' + w
      if (!groups.has(key)) groups.set(key, { wall: w, props: [] })
      groups.get(key).props.push(p)
    }
    let moved = 0
    for (const { wall, props } of groups.values()) {
      if (!props.some(inside)) continue // 无受害者不动组
      const horiz = wall === 'S' || wall === 'N' // 自由轴平行于 x？
      const ai = horiz ? 0 : 1
      const c = horiz ? rect.cx : rect.cy
      const half = HALF_SIZE[props[0]['类型']] ?? 0.45
      const lo = (horiz ? rect.x0 : rect.y0) + half
      const hi = (horiz ? rect.x1 : rect.y1) - half
      const sorted = [...props].sort((a, b) => a['位置'][ai] - b['位置'][ai])
      const m = sorted.length
      const k1 = Math.ceil(m / 2), k2 = m - k1
      const s1 = c - r, s2 = c + r // 留白带 [s1, s2]
      const fit1 = k1 > 0 && s1 - lo >= 0.2 * (k1 - 1)
      const fit2 = k2 > 0 && hi - s2 >= 0.2 * (k2 - 1)
      let idx = 0
      if (fit1) { for (let i = 0; i < k1; i++) { sorted[idx]['位置'][ai] = lo + (s1 - lo) * (i + 0.5) / k1; idx++ } }
      if (fit2) { for (let i = 0; i < k2; i++) { sorted[idx]['位置'][ai] = s2 + (hi - s2) * (i + 0.5) / k2; idx++ } }
      if (!fit1 && fit2) { for (let i = idx; i < m; i++) { sorted[i]['位置'][ai] = s2 + (hi - s2) * (i - idx + 0.5) / (m - k1); moved++ } }
      moved += idx
      if (!fit1 && !fit2) return `留白圆 r=${r} 两段均不可用，跳过`
    }
    return `中央留白 r=${r} 重排 ×${moved}`
  },
  // 布扎 对称轴线：成对类型奇数件→中件 snap 中轴、其余镜像；偶数件→镜像校核；主家具均分天然对称只校核
  // 深度启用（P17）：参数「成对补齐物」——单件墙饰类（挂画/相框/壁灯）补镜像成对，对称从「校核」升级为「生成」
  'axis-sym-01'(out, room, rect, card) {
    const PAIR = ['挂画', '相框', '落地灯', '台灯', '仙人掌盆栽']
    const tol = card['参数']?.['对称容差_m'] ?? 0.1
    const xAxis = rect.w >= rect.d
    const axis = xAxis ? rect.cx : rect.cy
    const ai = xAxis ? 0 : 1
    let adjusted = 0
    for (const t of PAIR) {
      const ps = out.filter(p => p['类型'] === t).sort((a, b) => a['位置'][ai] - b['位置'][ai])
      const m = ps.length
      if (m < 2) continue
      const mirrorCheck = (a, b) => { const mir = 2 * axis - a['位置'][ai]; if (Math.abs(b['位置'][ai] - mir) > tol) { b['位置'][ai] = mir; adjusted++ } }
      if (m % 2 === 1) {
        const mid = ps[(m - 1) / 2]
        if (Math.abs(mid['位置'][ai] - axis) > tol) { mid['位置'][ai] = axis; adjusted++ }
        for (let j = 1; j <= (m - 1) / 2; j++) mirrorCheck(ps[(m - 1) / 2 - j], ps[(m - 1) / 2 + j])
      } else {
        for (let j = 0; j < m / 2; j++) mirrorCheck(ps[j], ps[m - 1 - j])
      }
    }
    let added = 0
    const fill = card['参数']?.['成对补齐物'] || []
    for (const t of fill) {
      const ps = out.filter(p => p['类型'] === t)
      if (ps.length !== 1) continue // 只给「恰好单件」的墙饰补对，多件/零件不动
      const src = ps[0]
      const mk = (pos) => ({ id: `eng-${room['名称']}-sym-${t}-${++added}`, 名称: `对称补件${t}`, 类型: t, 参数: src['参数'] ? JSON.parse(JSON.stringify(src['参数'])) : undefined, 位置: pos, 旋转: src['旋转'] })
      let mir = 2 * axis - src['位置'][ai]
      if (Math.abs(mir - src['位置'][ai]) < 0.6) {
        // 单件压在轴线本身（如窄间长墙正中挂画）：镜像会与原件重合，改为「对分」——原件与补件分居轴线 ±0.6m
        src['位置'][ai] = axis - 0.6
        const pos = [...src['位置']]; pos[ai] = axis + 0.6
        out.push(mk(pos))
      } else {
        const pos = [...src['位置']]
        pos[ai] = mir
        out.push(mk(pos))
      }
    }
    const fillLine = added ? `；成对补齐 +${added}` : ''
    return (adjusted ? `对称校核修正 ×${adjusted}` : '对称校核通过（主家具均分天然对称）') + fillLine
  },
  // 中式园林 移步换景：长走廊（长宽比>6）两端各加 1 件对景（卡片物[1]），端头 0.6m 朝内
  'vista-seq-01'(out, room, rect, card, floorZ) {
    const ratio = Math.max(rect.w, rect.d) / Math.min(rect.w, rect.d)
    if (!(ratio > 6)) return `长宽比 ${ratio.toFixed(1)} ≤ 6，不触发`
    const t = (card['物'] || [])[1] || '仙人掌盆栽'
    const horiz = rect.w >= rect.d
    const ends = horiz
      ? [{ x: rect.x0 + 0.6, y: rect.cy, face: 'E' }, { x: rect.x1 - 0.6, y: rect.cy, face: 'W' }]
      : [{ x: rect.cx, y: rect.y0 + 0.6, face: 'N' }, { x: rect.cx, y: rect.y1 - 0.6, face: 'S' }]
    let added = 0
    ends.forEach((e, i) => {
      if (out.some(p => Math.hypot(p['位置'][0] - e.x, p['位置'][1] - e.y) < 1.0)) return // 端头已有件则跳过（确定性）
      out.push({ id: `eng-${room['名称']}-vista-${i + 1}`, 名称: `对景${t}${i + 1}`, 类型: t, 位置: [e.x, e.y, floorZ], 旋转: rotOf(t, e.face) })
      added++
    })
    return `走廊对景 +${added}（${t}，端头 0.6m 朝内）`
  },
  // 中式园林 框景/借景：房间内「开门见景」——从门心向对面墙引视线，焦点件贴对面墙、正面朝门（端点 1m 内已有件则跳过）
  'frame-view-01'(out, room, rect, door, card, floorZ) {
    if (!door || !door.side) return '非房间（无门）跳过'
    const t = (card['物'] || [])[1] || '仙人掌盆栽'
    const off = (card['参数']?.['离墙_m'] ?? 0.5) + 0.08
    // 门心坐标：引擎 door 只有 side（渲染器 roomDoorSpec 才有 c）——按渲染器同规则推导：门心钳向走廊中点
    const dw = Math.max(0.3, Math.min((room['门洞']?.['宽_m']) || 0.9, rect.w - 0.2, rect.d - 0.2))
    const corr = room.__corr
    const clampD = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
    let c
    if (door.side === 'S' || door.side === 'N') c = corr ? clampD(corr.cx, rect.x0 + dw / 2 + 0.25, rect.x1 - dw / 2 - 0.25) : rect.cx
    else c = corr ? clampD(corr.cy, rect.y0 + dw / 2 + 0.25, rect.y1 - dw / 2 - 0.25) : rect.cy
    let pos, face
    if (door.side === 'S') { pos = [c, rect.y1 - off]; face = 'S' }
    else if (door.side === 'N') { pos = [c, rect.y0 + off]; face = 'N' }
    else if (door.side === 'W') { pos = [rect.x1 - off, c]; face = 'W' }
    else { pos = [rect.x0 + off, c]; face = 'E' }
    if (out.some(p => Math.hypot(p['位置'][0] - pos[0], p['位置'][1] - pos[1]) < 1.0)) return '对景端点已有件，跳过'
    out.push({ id: `eng-${room['名称']}-frame-1`, 名称: `框景${t}`, 类型: t, 位置: [pos[0], pos[1], floorZ], 旋转: rotOf(t, face) })
    return `开门见景 +1（${t}，对位门轴朝门）`
  },
  // 路易·康 服务/被服务：服务件聚到「离门最远的那面墙」成带（与 svc-wall-01 各贴最近墙互补）
  'kahn-servant-01'(out, rect, door, card, env) {
    if (!door || !door.side) return '非房间（无门）跳过'
    const 物 = new Set(card['物'] || [])
    const wall = FACE_OPP[door.side]
    // 只重排「本来就在服务墙那一侧」的件：跨房间搬家会撞上主家具（A 大厅书架被搬到沙发墙的教训）
    const list = out.filter((p) => 物.has(p['类型']) && nearestWallOf(rect, p['位置'][0], p['位置'][1]) === wall)
    if (!list.length) return `服务墙 ${wall} 侧无服务件，跳过`
    const off = card['参数']?.['离墙_m'] ?? 0.06
    const along = (wall === 'S' || wall === 'N') ? rect.w : rect.d
    const n = list.length
    let moved = 0
    list.forEach((p, i) => {
      const half = ((p['参数']?.['深_m'] ?? p['参数']?.['宽_m']) || 0.5) / 2
      const dist = 0.08 + half + off
      const keep = [p['位置'][0], p['位置'][1]]
      if (wall === 'S') p['位置'][1] = rect.y0 + dist
      else if (wall === 'N') p['位置'][1] = rect.y1 - dist
      else if (wall === 'W') p['位置'][0] = rect.x0 + dist
      else p['位置'][0] = rect.x1 - dist
      const t = n === 1 ? 0.5 : (i + 0.5) / n
      if (wall === 'S' || wall === 'N') p['位置'][0] = Math.round((rect.x0 + along * t) * 100) / 100
      else p['位置'][1] = Math.round((rect.y0 + along * t) * 100) / 100
      // 目标位被别人占了就不动它——否则会被后续消解推到房间中部、反而堵门轴
      const fp = footprintOf(p, env.sizes)
      const hit = fp && out.some((o) => o !== p && (() => {
        const fo = footprintOf(o, env.sizes)
        if (!fo) return false
        return overlapsOf(fp, fo)
      })())
      if (hit) { p['位置'][0] = keep[0]; p['位置'][1] = keep[1]; return }
      p['旋转'] = rotOf(p['类型'], FACE_OPP[wall])
      moved++
    })
    return `服务带聚至 ${wall} 墙 ×${moved}/${n}`
  },

  // 卡洛·斯卡帕 节点缝：贴墙件统一退到「缝宽」，形成连续阴影缝
  'scarpa-joint-01'(out, rect, card) {
    const gap = card['参数']?.['缝宽_m'] ?? 0.10
    const trig = card['参数']?.['触发距离_m'] ?? 0.30
    let n = 0
    for (const p of out) {
      if (p['类型'] === '地毯') continue
      if (p['类型'] === '挂画' || p['类型'] === '壁灯') continue // 上墙件的安装面就是墙面，没有落地缝
      // 只对「柜类/小件」做节点缝：床/沙发/长椅这类软家具本来就该flush贴墙，退开反而堵通道
      if (!['橱柜', '书架', '电视柜', '边几', '垃圾桶', '接待台'].includes(p['类型'])) continue
      const half = ((p['参数']?.['深_m'] ?? p['参数']?.['宽_m']) || 0.5) / 2
      const w = nearestWallOf(rect, p['位置'][0], p['位置'][1])
      const cur = p['位置'][w === 'W' || w === 'E' ? 0 : 1]
      const dist = w === 'S' ? cur - rect.y0 : w === 'N' ? rect.y1 - cur : w === 'W' ? cur - rect.x0 : rect.x1 - cur
      if (dist - half > trig) continue
      const target = 0.08 + half + gap
      if (w === 'S') p['位置'][1] = rect.y0 + target
      else if (w === 'N') p['位置'][1] = rect.y1 - target
      else if (w === 'W') p['位置'][0] = rect.x0 + target
      else p['位置'][0] = rect.x1 - target
      n++
    }
    return `节点缝 ${gap}m ×${n}`
  },

  // 安藤 留白承光：正对门的墙面留出净区（不放挂画/高柜），只留光
  'andon-light-01'(out, rect, door, card) {
    if (!door || !door.side) return '非房间（无门）跳过'
    const W = FACE_OPP[door.side]
    const bw = card['参数']?.['净宽_m'] ?? 1.8
    const bd = card['参数']?.['净深_m'] ?? 0.9
    const half = bw / 2
    let zone
    if (W === 'S') zone = { x0: door.c - half, x1: door.c + half, y0: rect.y0, y1: rect.y0 + bd }
    else if (W === 'N') zone = { x0: door.c - half, x1: door.c + half, y0: rect.y1 - bd, y1: rect.y1 }
    else if (W === 'W') zone = { x0: rect.x0, x1: rect.x0 + bd, y0: door.c - half, y1: door.c + half }
    else zone = { x0: rect.x1 - bd, x1: rect.x1, y0: door.c - half, y1: door.c + half }
    const 物 = new Set(card['物'] || [])
    let n = 0
    for (const p of out) {
      if (!物.has(p['类型'])) continue
      const [x, y] = p['位置']
      if (x < zone.x0 || x > zone.x1 || y < zone.y0 || y > zone.y1) continue
      const shift = half + 0.6
      if (W === 'S' || W === 'N') p['位置'][0] = Math.round((x + (x >= door.c ? shift : -shift)) * 100) / 100
      else p['位置'][1] = Math.round((y + (y >= door.c ? shift : -shift)) * 100) / 100
      n++
    }
    return `对景墙留白 ${bw}×${bd}m，移开 ${n} 件`
  },

  // 密斯 流动空间：房间长轴中线留出「流动带」，非边缘家具让开（让视线与动线穿过）
  'mies-flow-01'(out, rect, card, env) {
    const ratio = card['参数']?.['中线宽比'] ?? 0.35
    const long = rect.w >= rect.d ? 'x' : 'y'
    const band = Math.min(rect.w, rect.d) * ratio
    const c = long === 'x' ? (rect.y0 + rect.y1) / 2 : (rect.x0 + rect.x1) / 2
    let n = 0
    for (const p of out) {
      if (!(card['物'] || []).includes(p['类型'])) continue
      const fp = footprintOf(p, env.sizes)
      if (!fp) continue
      const lo = long === 'x' ? fp.y0 : fp.x0, hi = long === 'x' ? fp.y1 : fp.x1
      if (hi < c - band / 2 || lo > c + band / 2) continue // 不在中线带
      const keep = [p['位置'][0], p['位置'][1]]
      const shift = band / 2 + (hi - lo) / 2 + 0.05
      p['位置'][long === 'x' ? 1 : 0] = Math.round(((lo + hi) / 2 >= c ? c + shift : c - shift) * 100) / 100
      if (!insideRoom(p, rect, env.sizes) || conflictsWith(p, out, env.sizes)) { p['位置'][0] = keep[0]; p['位置'][1] = keep[1]; continue }
      n++
    }
    return `中线流动带让开 ×${n}`
  },

  // 赖特 向心围合：以最大柜类为核心，座具转向它（只改朝向）
  'wright-hearth-01'(out, rect, card, env) {
    const 核心物 = new Set(card['核心物'] || [])
    let core = null, best = 0
    for (const p of out) {
      if (!核心物.has(p['类型'])) continue
      const fp = footprintOf(p, env.sizes)
      if (fp && fp.w * fp.d > best) { best = fp.w * fp.d; core = p }
    }
    if (!core) return '无核心件（柜类）跳过'
    let n = 0
    for (const p of out) {
      if (p === core || !(card['物'] || []).includes(p['类型'])) continue
      const dx = core['位置'][0] - p['位置'][0], dy = core['位置'][1] - p['位置'][1]
      if (Math.hypot(dx, dy) < 0.6) continue
      const face = compassOf(dx, dy)
      p['旋转'] = rotOf(p['类型'], face)
      n++
    }
    return `向心围合朝 ${core['名称']} ×${n}`
  },

  // 枡野俊明 石组三数：石/盆栽按 3 件一组沿对角线布置、间距递增
  'masuno-stones-01'(out, rect, card, env) {
    const list = out.filter((p) => (card['物'] || []).includes(p['类型']))
    if (!list.length) return '无石/盆栽件跳过'
    const gap = card['参数']?.['间距_m'] ?? 0.7
    const grow = card['参数']?.['递增'] ?? 1.4
    const cx = rect.x0 + 1.2, cy = rect.y1 - 1.2 // 从「左上角」向内铺
    let n = 0, d = 0
    for (let i = 0; i < list.length; i++) {
      const p = list[i]
      if (i % 3 === 0) d = 0 // 每 3 件起一组
      const step = gap * Math.pow(grow, d)
      const nx = cx + step, ny = cy - step
      const keep = [p['位置'][0], p['位置'][1]]
      p['位置'][0] = Math.round(nx * 100) / 100
      p['位置'][1] = Math.round(ny * 100) / 100
      if (!insideRoom(p, rect, env.sizes) || conflictsWith(p, out, env.sizes)) { p['位置'][0] = keep[0]; p['位置'][1] = keep[1]; continue }
      n++; d++
    }
    return `石组三数 ×${n}`
  },

  // 柯布西耶 模度：全部件 x/y 与尺寸参数向 env.mod 取整（管线末位，最终落格）
  'modular-01'(out, env) {
    const rm = env.roundMod
    let n = 0
    for (const p of out) {
      p['位置'][0] = env.round2(rm(p['位置'][0]))
      p['位置'][1] = env.round2(rm(p['位置'][1]))
      if (p['参数']) for (const k of Object.keys(p['参数'])) {
        if (/^(长|宽|高|直径|盆径|目标尺寸)_m$/.test(k)) { p['参数'][k] = env.round2(rm(p['参数'][k])); n++ }
      }
      n++
    }
    return `模数 ${env.mod}m 取整 ×${n}`
  },
}
// 在 furnishRoom 末尾调用：按管线应用激活卡片，全部修正写回 out（幂等、无随机数）
// 风格级参数 override（P17）：风格包「通道取值.布局.卡片参数[id]」并集覆盖卡片默认参数——同一张卡按风格差异化调参
function applyLayoutCards(out, room, rect, door, env, isCorr, floorZ) {
  if (!env.cards || env.cards.size === 0) return
  for (const id of CARD_PIPELINE) {
    if (!env.cards.has(id)) continue
    const def = env.cardDefs.get(id)
    const over = env.styleVal?.['布局']?.['卡片参数']?.[id] || {}
    const card = { ...def, 参数: { ...(def?.['参数'] || {}), ...over } }
    let line
    if (id === 'vista-seq-01') line = isCorr ? CARD_OP[id](out, room, rect, card, floorZ) : '非走廊跳过'
    else if (isCorr) line = '走廊跳过'
    else if (id === 'flow-01') line = CARD_OP[id](out, rect, door, env)
    else if (id === 'modular-01') line = CARD_OP[id](out, env)
    else if (id === 'void-01') line = CARD_OP[id](out, rect, card, floorZ)
    else if (id === 'axis-sym-01') line = CARD_OP[id](out, room, rect, card)
    else if (id === 'frame-view-01') line = CARD_OP[id](out, room, rect, door, card, floorZ)
    else if (id === 'kahn-servant-01') line = CARD_OP[id](out, rect, door, card, env)
    else if (id === 'scarpa-joint-01') line = CARD_OP[id](out, rect, card)
    else if (id === 'andon-light-01') line = CARD_OP[id](out, rect, door, card)
    else if (id === 'mies-flow-01') line = CARD_OP[id](out, rect, card, env)
    else if (id === 'wright-hearth-01') line = CARD_OP[id](out, rect, card, env)
    else if (id === 'masuno-stones-01') line = CARD_OP[id](out, rect, card, env)
    else line = CARD_OP[id](out, rect, card)
    env.cardLog.push(`  [布局卡片 ${id}] ${line}`)
  }
  // 终态钳位：任何修正不得把件推出房间
  for (const p of out) {
    p['位置'][0] = Math.min(Math.max(p['位置'][0], rect.x0 + 0.11), rect.x1 - 0.11)
    p['位置'][1] = Math.min(Math.max(p['位置'][1], rect.y0 + 0.11), rect.y1 - 0.11)
  }
}

// ---------- 模板匹配 ----------
function matchTemplate(room, lib) {
  const r = rectOf(room)
  if (room['类型'] === '走廊') return { tpl: lib['走廊'], rect: r, name: '走廊' }
  for (const [name, t] of Object.entries(lib)) {
    if (name.startsWith('_') || !t['条件']) continue
    const c = t['条件']
    if (c['功能'] && room['功能'] === c['功能']) return { tpl: t, rect: r, name }
  }
  const area = r.面积
  if (area >= 30) return { tpl: lib['大开间'], rect: r, name: '大开间' }
  return { tpl: lib['办公室'], rect: r, name: '办公室' }
}

// ---------- 单房间生成 ----------
// ---------- 窗前带（P38）：门窗记录 → 房间墙内 1.5m 带，供「别把高柜挡在窗前」用 ----------
// 映射口径与 tools/audit.mjs 一致：南/北立面沿 x 量、东/西沿 y 量，水平定位从建筑包围盒起算
function windowBandsOf(spec, bid, floorObj) {
  const out = new Map()
  const b = spec['园区'] && spec['园区']['建筑'] && spec['园区']['建筑'][bid]
  if (!b) return out
  const bb = b['包围盒_m'] || {}
  const recs = (spec['门窗'] && spec['门窗']['记录']) || []
  const BAND = 1.5
  for (const w of recs) {
    if (w['建筑'] !== bid) continue
    if (String(w['楼层'] || '').trim() !== String(floorObj['名称'] || '').trim()) continue
    const face = String(w['立面'] || '').trim()
    const f2 = face === '南' ? 'S' : face === '北' ? 'N' : face === '东' ? 'E' : face === '西' ? 'W' : null
    if (!f2) continue
    const isNS = f2 === 'S' || f2 === 'N'
    const c = (isNS ? Number(bb.xmin) : Number(bb.ymin)) + (Number(w['水平定位_m']) || 0)
    const ww = Number(w['洞口宽_m']) || 1.2
    let best = null
    for (const r of floorObj['房间'] || []) {
      const rect = rectOf(r)
      const lo = isNS ? rect.x0 : rect.y0, hi = isNS ? rect.x1 : rect.y1
      if (c < lo - 0.5 || c > hi + 0.5) continue
      const edge = f2 === 'S' ? Math.abs(rect.y0 - Number(bb.ymin)) : f2 === 'N' ? Math.abs(rect.y1 - Number(bb.ymax))
        : f2 === 'W' ? Math.abs(rect.x0 - Number(bb.xmin)) : Math.abs(rect.x1 - Number(bb.xmax))
      if (!best || edge < best.edge) best = { rect, edge, face: f2, name: r['名称'] || '' }
    }
    if (!best) continue
    const rect = best.rect, m = ww / 2 + 0.3
    let band
    if (f2 === 'S') band = { x0: c - m, x1: c + m, y0: rect.y0, y1: rect.y0 + BAND }
    else if (f2 === 'N') band = { x0: c - m, x1: c + m, y0: rect.y1 - BAND, y1: rect.y1 }
    else if (f2 === 'W') band = { x0: rect.x0, x1: rect.x0 + BAND, y0: c - m, y1: c + m }
    else band = { x0: rect.x1 - BAND, x1: rect.x1, y0: c - m, y1: c + m }
    if (!out.has(best.name)) out.set(best.name, [])
    out.get(best.name).push(band)
  }
  return out
}

// ---------- 几何后处理（P38）：实测尺寸 → 收进房间 + 重叠消解 ----------
// 动机：模板落位按「未旋转的半尺寸」留偏移，家具转 90° 后深度变大就顶出墙；
//       不同模板各管各的，也会互相插入（落地灯×接待台、书架×接待台、床头柜×床）。
// 这里用统一的「旋转后外接矩形」做一次收尾：先夹进房间，再按重叠面积成对推开。
// 刻意相邻（重叠属设计）：座具塞进桌台、边几贴身沙发、床头柜贴床、台灯放桌面。
// 注意 pairKey 会先排序（中文按码位），所以这里两种顺序都登记，避免"写了却匹配不上"的坑。
const DESIGN_ADJACENT = new Set([
  '桌子|椅子', '椅子|桌子',
  '接待台|吧椅', '吧椅|接待台',
  '吧台|吧椅', '吧椅|吧台',
  '书桌|椅子', '椅子|书桌',
  '沙发|边几', '边几|沙发',
  '沙发|电视柜', '电视柜|沙发',
  '床|床头柜', '床头柜|床',
  '台灯|床头柜', '床头柜|台灯',
  '台灯|桌子', '桌子|台灯',
  '户外桌|遮阳伞', '遮阳伞|户外桌', // 伞在桌上方（伞杆穿桌面），平面足迹必然重叠属设计
  // 地毯是地面层：压在茶几/沙发/扶手椅/边几下面属正常，不该判重叠（否则地毯永远放不下）
  '地毯|茶几', '茶几|地毯', '地毯|沙发', '沙发|地毯',
  '地毯|扶手椅', '扶手椅|地毯', '地毯|边几', '边几|地毯',
])
function pairKey(a, b) { return [a, b].sort().join('|') }

function sizeOfProp(rec, sizes) {
  const t = sizes && sizes[rec['类型']]
  const p = rec['参数'] || {}
  const target = Number(p['目标尺寸_m'])
  if (target > 0 && t) { // GLB 件按目标尺寸把最长边归一化
    const k = target / Math.max(t['宽'], t['深'], t['高'] || target)
    return { 宽: t['宽'] * k, 深: t['深'] * k, 高: t['高'] * k }
  }
  const L = Number(p['长_m']), W = Number(p['宽_m'])
  if (L > 0 && W > 0) return { 宽: L, 深: W, 高: Number(p['高_m']) || (t && t['高']) || 0.5 }
  return t ? { 宽: t['宽'], 深: t['深'], 高: t['高'] } : null
}

function footprintOf(rec, sizes) {
  const s = sizeOfProp(rec, sizes)
  if (!s) return null
  const rot = ((Math.round(Number(rec['旋转'] || 0)) % 360) + 360) % 360
  let w = s['宽'], d = s['深']
  if (rot % 90 === 0) { if (rot === 90 || rot === 270) { const t = w; w = d; d = t } }
  else { const m = Math.max(w, d); w = d = m } // 斜放：保守外接
  const [x, y] = rec['位置'] || [0, 0]
  return { x0: x - w / 2, x1: x + w / 2, y0: y - d / 2, y1: y + d / 2, w, d, h: s['高'] }
}

const GAP = 0.03, EDGE = 0.005
// ---- 几何判定口径（唯一真相；体检 audit.mjs 也从这里 import，避免两套规则打架）----
const TOLERANCE = { 接触_m: 0.02, 重叠最小_m2: 0.02, 贴墙_m: 0.45, 柜面朝墙_m: 0.35, 窗前带_m: 1.5, 高家具_m: 1.2 }
function overlapAreaOf(a, b) {
  if (!a || !b) return 0
  return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
}
function overlapsOf(a, b, min = TOLERANCE['重叠最小_m2']) { return overlapAreaOf(a, b) >= min }

// ---- 托管（ownership）契约：一条判据，不再到处 startsWith('eng-') ----
// 引擎只生成/回收 托管=引擎 的件；手工件是「地形」，求解期间不可动、且必须被避让。
const OWNED_PREFIX = 'eng-'
// 判据优先级：显式「托管」字段 > id 前缀（历史数据兼容）。写回断言以此为准。
function isManaged(p) {
  if (p && p['托管'] != null) return p['托管'] === '引擎'
  return String(p && p.id || '').startsWith(OWNED_PREFIX)
}
function stampManaged(list) { for (const p of list) if (p['托管'] == null) p['托管'] = '引擎'; return list }
// 手工件「指纹」：位置 / 旋转 / 参数 / 类型，任一变化都算被篡改
function fingerprintOf(p) {
  return JSON.stringify({ 类型: p['类型'], 位置: p['位置'], 旋转: p['旋转'] ?? 0, 参数: p['参数'] ?? null })
}
function snapshotManual(room) {
  const m = new Map()
  for (const p of manualPropsOf(room)) m.set(p.id, fingerprintOf(p))
  return m
}
function assertManualIntact(room, snap) {
  const now = new Map(manualPropsOf(room).map((p) => [p.id, fingerprintOf(p)]))
  const bad = []
  for (const [id, sig] of snap) {
    if (!now.has(id)) bad.push(`✗ 手工件被删除: ${id}`)
    else if (now.get(id) !== sig) bad.push(`✗ 手工件被改动: ${id}`)
  }
  if (bad.length) {
    throw new Error(`手工件完整性校验失败（托管=手工 的件不允许被引擎改动，共 ${bad.length} 处）：\n  ` + bad.join('\n  '))
  }
}
function manualPropsOf(room) { return (room && room['摆件'] || []).filter((x) => !isManaged(x)) }

// 当前房间求解期间的障碍集（手工件）。引擎同步执行，用模块级变量而不是层层传参。
let FIXED_OBSTACLES = []
function obstaclePool(list) { return FIXED_OBSTACLES.length ? list.concat(FIXED_OBSTACLES) : list }
function clampInto(rec, fp, rect) {
  let dx = 0, dy = 0
  if (fp.x0 < rect.x0 + EDGE) dx = rect.x0 + EDGE - fp.x0
  else if (fp.x1 > rect.x1 - EDGE) dx = rect.x1 - EDGE - fp.x1
  if (fp.y0 < rect.y0 + EDGE) dy = rect.y0 + EDGE - fp.y0
  else if (fp.y1 > rect.y1 - EDGE) dy = rect.y1 - EDGE - fp.y1
  if (!dx && !dy) return 0
  rec['位置'][0] = Math.round((rec['位置'][0] + dx) * 100) / 100
  rec['位置'][1] = Math.round((rec['位置'][1] + dy) * 100) / 100
  return Math.hypot(dx, dy)
}

function conflictOf(A, fa, B, fb, sizes) {
  if (!fa || !fb) return null
  if (A['类型'] === '地毯' || B['类型'] === '地毯') return null
  if (DESIGN_ADJACENT.has(pairKey(A['类型'], B['类型']))) return null
  if (Math.abs((A['位置'][2] || 0) - (B['位置'][2] || 0)) > 0.3) return null
  const ox = Math.min(fa.x1, fb.x1) - Math.max(fa.x0, fb.x0)
  const oy = Math.min(fa.y1, fb.y1) - Math.max(fa.y0, fb.y0)
  return (ox > 0.01 && oy > 0.01) ? { ox, oy } : null
}

// 卡片写入前的安全校验（避免"改了又撞上"的连锁）
function insideRoom(p, rect, sizes) {
  const fp = footprintOf(p, sizes)
  if (!fp) return false
  return fp.x0 >= rect.x0 + 0.02 && fp.x1 <= rect.x1 - 0.02 && fp.y0 >= rect.y0 + 0.02 && fp.y1 <= rect.y1 - 0.02
}
function conflictsWith(p, out, sizes) {
  const fp = footprintOf(p, sizes)
  if (!fp) return false
  return obstaclePool(out).some((o) => {
    if (o === p) return false
    // 设计邻接（地毯压桌下、椅子塞桌里、伞罩桌上）不算冲突——此前只有消解器查这张表，
    // 导致卡片落位时「地毯永远放不下」这类静默丢件
    if (DESIGN_ADJACENT.has([p['类型'], o['类型']].sort().join('|'))) return false
    if (Math.abs((o['位置'][2] || 0) - (p['位置'][2] || 0)) > 0.3) return false
    const fo = footprintOf(o, sizes)
    if (!fo) return false
    return overlapsOf(fp, fo)
  })
}

function resolveGeometry(list, rect, sizes, bands, circ) {
  const log = []
  const fpOf = new Map()
  const refresh = (rec) => { const fp = footprintOf(rec, sizes); if (fp) fpOf.set(rec, fp); return fp }
  for (const rec of list) refresh(rec)
  const movable = (rec) => rec['类型'] !== '挂画' && rec['类型'] !== '壁灯'
  const inside = (fp) => fp.x0 >= rect.x0 + EDGE - 1e-6 && fp.x1 <= rect.x1 - EDGE + 1e-6 &&
                          fp.y0 >= rect.y0 + EDGE - 1e-6 && fp.y1 <= rect.y1 - EDGE + 1e-6
  const r2 = (v) => Math.round(v * 100) / 100

  // 兜底找位：先前只试「四角 + 0.9m 环带」，位置太粗（1.8m 书架在短墙上就找不到位）。
  // 改成按 0.45m 模数网格铺满房间，按「离原位置近」优先试。
  const spotGrid = () => {
    const pts = []
    for (let x = rect.x0 + 0.45; x <= rect.x1 - 0.45 + 1e-6; x += 0.45)
      for (let y = rect.y0 + 0.45; y <= rect.y1 - 0.45 + 1e-6; y += 0.45) pts.push({ x, y })
    return pts
  }


  const freeSpot = (mv) => {
    const cs = [{ x: rect.x0 + 0.45, y: rect.y0 + 0.45 }, { x: rect.x1 - 0.45, y: rect.y0 + 0.45 },
                { x: rect.x0 + 0.45, y: rect.y1 - 0.45 }, { x: rect.x1 - 0.45, y: rect.y1 - 0.45 }]
    const all = cs.concat(spotGrid()).sort((a, b) =>
      Math.hypot(a.x - mv['位置'][0], a.y - mv['位置'][1]) - Math.hypot(b.x - mv['位置'][0], b.y - mv['位置'][1]))
    for (const c of all) {
      const keep = [mv['位置'][0], mv['位置'][1]]
      mv['位置'][0] = r2(c.x); mv['位置'][1] = r2(c.y)
      const fp = footprintOf(mv, sizes)
      const inBand = bands && bands.some((bd) => fp && Math.min(fp.x1, bd.x1) - Math.max(fp.x0, bd.x0) > 0.05 && Math.min(fp.y1, bd.y1) - Math.max(fp.y0, bd.y0) > 0.05)
      // 也要避开动线带：否则会把挡道的件挪到轴线上的另一个点，等于没挪
      const inCirc = circ && fp && Math.min(fp.x1, circ.x1) - Math.max(fp.x0, circ.x0) > 0.05 && Math.min(fp.y1, circ.y1) - Math.max(fp.y0, circ.y0) > 0.05
      const ok = fp && inside(fp) && !inBand && !inCirc && !obstaclePool(list).some((o) => o !== mv && conflictOf(mv, fp, o, fpOf.get(o) || footprintOf(o, sizes)))
      if (ok) { fpOf.set(mv, fp); return true }
      mv['位置'][0] = keep[0]; mv['位置'][1] = keep[1]
    }
    return false
  }

  // ① 收进房间
  for (const rec of list) {
    const fp = fpOf.get(rec)
    if (!fp || !movable(rec)) continue
    const moved = clampInto(rec, fp, rect)
    if (moved > 0.005) { refresh(rec); log.push(`收进房间 ${rec['名称']}(+${moved.toFixed(2)}m)`) }
  }

  // ② 重叠消解：四方向候选位 + 净空校验（撞墙/撞别的件就换方向）
  for (let iter = 0; iter < 6; iter++) {
    let fixed = 0
    for (let i = 0; i < list.length; i++) {
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue
        const A = list[i], B = list[j]
        const c = conflictOf(A, fpOf.get(A), B, fpOf.get(B))
        if (!c) continue
        // 只处理「i 比 j 小或同等」的一次，避免来回推
        if (i > j) continue
        if (!movable(A) && !movable(B)) continue
        // 软家具（床/沙发/长椅）优先「不动」——它们贴墙/成组，被推开就会堵通道或破组
        const SOFT = new Set(['床', '沙发', '长椅'])
        let mv, ref
        if (SOFT.has(A['类型']) && !SOFT.has(B['类型'])) { mv = B; ref = A }
        else if (SOFT.has(B['类型']) && !SOFT.has(A['类型'])) { mv = A; ref = B }
        else { mv = movable(A) ? A : B; ref = mv === A ? B : A }
        if (!movable(mv)) continue
        const fmv = fpOf.get(mv), fref = fpOf.get(ref)
        const others = list.filter((x) => x !== mv && x !== ref)
        // 贴住参考件边缘的四个候选位（不是「移一个重叠量」——整体落在对方内部时那样移不够）
        const xR = fref.x1 + GAP + fmv.w / 2, xL = fref.x0 - GAP - fmv.w / 2
        const yT = fref.y1 + GAP + fmv.d / 2, yB = fref.y0 - GAP - fmv.d / 2
        const cands = [
          [xR, mv['位置'][1]], [xL, mv['位置'][1]], [mv['位置'][0], yT], [mv['位置'][0], yB],
        ].sort((p, q) => Math.hypot(p[0] - mv['位置'][0], p[1] - mv['位置'][1]) - Math.hypot(q[0] - mv['位置'][0], q[1] - mv['位置'][1]))
        let done = false
        for (const [nx, ny] of cands) {
          const keep = [mv['位置'][0], mv['位置'][1]]
          mv['位置'][0] = r2(nx); mv['位置'][1] = r2(ny)
          const fp = footprintOf(mv, sizes)
          const hits = fp && inside(fp) && others.some((o) => conflictOf(mv, fp, o, fpOf.get(o)))
          if (fp && inside(fp) && !hits) { fpOf.set(mv, fp); log.push(`消解 ${mv['名称']} × ${ref['名称']}`); done = true; fixed++; break }
          mv['位置'][0] = keep[0]; mv['位置'][1] = keep[1]
        }
        if (!done) { /* 留给残留告警 */ }
      }
    }
    if (!fixed) break
  }

  // ②.4 动线避让：门 → 对面墙的通行带内不要放「会绊人的实体」（矮件/靠墙件/上墙件不算）
  if (circ) {
    for (const rec of list) {
      const fp = footprintOf(rec, sizes)
      if (!fp) continue
      if (rec['类型'] === '地毯' || rec['类型'] === '挂画' || rec['类型'] === '壁灯') continue
      if (fp.h < 0.7) continue // 矮件（茶几级）可绕行
      const toWall = Math.min(fp.x0 - rect.x0, rect.x1 - fp.x1, fp.y0 - rect.y0, rect.y1 - fp.y1)
      // 靠墙件不挡路——除非它正贴在「门所在的那面墙」上（挡的是门口，不是通道）
      const onDoorWall = nearestWallOf(rect, fp.x0 + fp.w / 2, fp.y0 + fp.d / 2) === circ.side
      if (toWall < 0.35 && !onDoorWall) continue
      const ox = Math.min(fp.x1, circ.x1) - Math.max(fp.x0, circ.x0)
      const oy = Math.min(fp.y1, circ.y1) - Math.max(fp.y0, circ.y0)
      if (ox <= 0.05 || oy <= 0.05) continue
      if (freeSpot(rec)) log.push(`避让动线 ${rec['名称']}`)
      else log.push(`⚠动线未解 ${rec['名称']}`)
    }
  }

  // ②.5 窗前带避让：高且体量大的柜类不要挡在窗前（采光）
  if (bands && bands.length) {
    for (const rec of list) {
      const fp = footprintOf(rec, sizes)
      if (!fp) continue
      if (fp.h < 1.2 || Math.max(fp.w, fp.d) < 0.8) continue
      const cover = bands.filter((bd) => Math.min(fp.x1, bd.x1) - Math.max(fp.x0, bd.x0) > 0.05 && Math.min(fp.y1, bd.y1) - Math.max(fp.y0, bd.y0) > 0.05)
      if (!cover.length) continue
      if (freeSpot(rec)) log.push(`避窗移开 ${rec['名称']}`)
      else log.push(`⚠挡窗未解 ${rec['名称']}`)
    }
  }

  // ③ 仍冲突的「装饰件」：先按兜底落位找空位（四角 + 沿墙环带 0.9m），实在没有才跳过
  const DECOR = new Set(['落地灯', '边几', '仙人掌盆栽', '青瓷梅瓶', '仙鹤铜塑', '石灯笼', '原木边几', '垃圾桶', '台灯', '展示柜'])
  for (let i = list.length - 1; i >= 0; i--) {
    const mv = list[i]
    if (!DECOR.has(mv['类型'])) continue
    const fmv = fpOf.get(mv)
    if (!fmv) continue
    if (!list.some((o) => o !== mv && conflictOf(mv, fmv, o, fpOf.get(o)))) continue
    if (freeSpot(mv)) { log.push(`移到空位 ${mv['名称']}`); continue }
    list.splice(i, 1)
    fpOf.delete(mv)
    log.push(`跳过 ${mv['名称']}（无净空）`)
  }
  return log
}

function furnishRoom(room, floorZ, env) {
  const { tpl, rect, name: tplName } = matchTemplate(room, env.lib)
  if (!tpl) return []
  const isCorr = room['类型'] === '走廊'
  let doorSide = null
  if (!isCorr && room.__corr) { // 哪面墙贴走廊 → 门开在哪侧（x 长条：N/S；y 长条：E/W）
    const c = room.__corr
    if (rect.x1 <= c.x0 + 1e-6) doorSide = 'E'
    else if (rect.x0 >= c.x1 - 1e-6) doorSide = 'W'
    else if (rect.y1 <= c.y0 + 1e-6) doorSide = 'N'
    else if (rect.y0 >= c.y1 - 1e-6) doorSide = 'S'
  }
  if (!doorSide) doorSide = rect.cy < (room.__layerCy ?? 0) ? 'N' : 'S' // 无走廊信息时按层均值回退（旧行为）
  FIXED_OBSTACLES = manualPropsOf(room) // L1：手工件是本房间的硬障碍（引擎看不见它们才会反复撞）
  const door = { side: isCorr ? null : doorSide }
  const out = []
  const ctx = { 面积: rect.面积, 墙长: rect.墙长, 深: rect.深, 宽: rect.w, 长度: rect.w, 房间宽: rect.w, 房间深: rect.d, 密度: env.densityCoef } // P22：密度系数入公式上下文（增补家具「密度>x?1:0」过滤用）
  const { densityCoef, mod, roundMod, round2 } = env
  let sofaN = 0, bedN = 0, deskPos = null, bedWall = null, sofaWall = null // 编组记忆：沙发数→茶几/地毯数；床数→床头柜；桌位→椅/台灯；床墙→床尾沙发；沙发墙→对坐
  const focusOf = {} // L3 焦点登记：类型 → [{x,y}]（按放置顺序，焦点朝向按同序号对位）
  const focusAt = (type, i) => { const a = focusOf[type]; return a ? a[Math.min(i, a.length - 1)] : null }
  // P20 风格级增补家具：风格包 通道取值.布局.增补家具（AI 模板件等）临时并入模板表，走既有放置逻辑
  // P27 增补家具按功能过滤：条目可带「仅功能」数组（模板名：卧室/大开间/办公室/会议室），房间命中的模板不在表内则跳过
  const add = (env.styleVal?.['布局']?.['增补家具'] || []).filter((it) => !isCorr && (!it['仅功能'] || it['仅功能'].includes(tplName)))
  if (add.length) tpl['家具'].push(...add)
  for (const item of tpl['家具']) {
    const f = compileFormula(item['数量'])
    const deskLRaw = tpl['家具'].find(x => x['类型'] === '桌子')?.['参数']?.['长_m'] // 可能是公式串
    const ctx2 = { ...ctx, 沙发数: sofaN, 床数: bedN, 桌长: (typeof deskLRaw === 'string' ? compileFormula(deskLRaw)(ctx) : deskLRaw) || 1.4 }
    // 密度下限：功能必需品（原始数量≤1.5，如办公桌/会议桌/单椅）不受密度系数削减，保证房间基本可用
    const raw = f(ctx2)
    // 密度豁免：随主件配平的附属件（如每床一柜）不按密度系数削减，round 保整
    const n = Math.max(0, (raw <= 1.5 || item['密度豁免']) ? Math.round(raw) : Math.floor(raw * densityCoef))
    if (item['类型'] === '沙发') sofaN = n
    if (item['类型'] === '床') bedN = n
    const ori = item['朝向'] ?? DEFAULT_ORIENT[item['类型']] ?? '任意'
    const P = {} // 参数：字符串值按数量公式求值（规则里允许公式参数，如 长_m:"min(房间宽*0.5,4)"）
    for (const [k, v] of Object.entries(item['参数'] || {})) P[k] = typeof v === 'string' ? compileFormula(v)(ctx2) : v
    for (let i = 0; i < n; i++) {
      let x, y, z = floorZ, rot = null
      // 分段成组（P47）：长廊按 longEdge/9 切「开间」，家具在开间内交替南北侧成组，中轴留通廊
      if (!isCorr && item['落位'] === '分段成组') {
        const longX = rect.w >= rect.d
        const longLen = longX ? rect.w : rect.d
        const N = Math.max(2, Math.floor(longLen / 9))
        const bayLen = longLen / N
        // 沙发/扶手椅：每开间各 2 件对坐（i%2 决定南北侧）；其余件每开间 1 件
        const isSofa = item['类型'] === '沙发'
        const isArm = item['类型'] === '扶手椅'
        const twoPerBay = isSofa || isArm || item['类型'] === '边几' || item['类型'] === '仙人掌盆栽'
        const gi = twoPerBay ? Math.floor(i / 2) % N : i % N
        const bayC = (longX ? rect.x0 : rect.y0) + bayLen * (gi + 0.5)
        const sideN = isSofa ? (i % 2 === 0) : (gi % 2 === 0)
        const depth = longX ? rect.d : rect.w
        const t = item['类型']
        let along = bayC, across
        const near = sideN ? (longX ? rect.y1 : rect.x1) : (longX ? rect.y0 : rect.x0)
        const sign = sideN ? -1 : 1
        // 座组整体**偏离房间中线**（给密斯的流动带留轴线），组内紧凑：沙发/扶手椅距茶几 ~1.9m
        const axisC = longX ? rect.cy : rect.cx
        const halfDepth = (longX ? rect.d : rect.w) / 2
        const gC = axisC + Math.min(2.2, halfDepth * 0.20)
        if (t === '沙发' || t === '扶手椅' || t === '边几') across = gC + (sideN ? -1.9 : 1.9)
        else if (t === '茶几' || t === '地毯') across = gC
        else if (t === '落地灯') across = gC + (sideN ? -2.7 : 2.7)
        else if (t === '花箱') across = near + sign * 0.85            // 贴墙
        else across = near + sign * 0.85                              // 盆栽贴墙
        if (t === '扶手椅') along = bayC + (i % 2 === 0 ? -2.55 : 2.55) // 沙发两侧
        if (t === '边几') along = bayC + (i % 2 === 0 ? -3.95 : 3.95)   // 再外侧
        if (t === '仙人掌盆栽') along = bayC + (i % 2 === 0 ? -2.0 : 2.0) // 靠墙线，与花箱错开
        if (t === '花箱') along = bayC
        if (t === '落地灯') along = bayC + 1.9
        if (t === '沙发') rot = rotOf('沙发', sideN ? 'S' : 'N')
        else if (t === '扶手椅') rot = rotOf('扶手椅', sideN ? 'S' : 'N')
        else rot = 0
        const px = longX ? along : across
        const py = longX ? across : along
        const rec = { 类型: t, 位置: [px, py, floorZ], 参数: P }
        if (!insideRoom(rec, rect, env.sizes) || conflictsWith(rec, out, env.sizes)) continue
        out.push({ id: `eng-${room['名称'] || '房间'}-${t}-${i + 1}`, 名称: `${t}${String(i + 1).padStart(2, '0')}`, 类型: t, 位置: [round2(px), round2(py), z], 旋转: rot })
        continue
      }

      // 中部岛式（P46）：沙发/茶几/地毯围绕「偏离中线」的岛心成组——给密斯的流动卡留出长轴
      if (!isCorr && (item['落位'] === '中部岛式' || item['落位'] === '中部岛心')) {
        const groups = Math.max(1, Math.min(3, Math.round(rect.面积 / 200)))
        const gi = Math.min(Math.floor(i / Math.max(1, n / groups)), groups - 1)
        const long = rect.w >= rect.d ? 'x' : 'y'
        const off = (long === 'x' ? rect.d : rect.w) * 0.18 // 偏离中线
        const gx = long === 'x' ? rect.x0 + rect.w * (gi + 0.5) / groups : rect.cx + off
        const gy = long === 'x' ? rect.cy + off : rect.y0 + rect.d * (gi + 0.5) / groups
        const per = Math.max(1, Math.round(n / groups))
        const k = i % per
        const R = Math.min(rect.w, rect.d) * 0.16
        if (item['落位'] === '中部岛心') { x = gx; y = gy }
        else {
          const ang = (k / per) * Math.PI * 2 + Math.PI / 2
          x = gx + Math.cos(ang) * R
          y = gy + Math.sin(ang) * R
        }
        const keep = { x, y }
        const rec = { 类型: item['类型'], 位置: [x, y, floorZ], 参数: P }
        if (!insideRoom(rec, rect, env.sizes) || conflictsWith(rec, out, env.sizes)) {
          // 组内放大半径再试一次，仍不行就跳过这件
          const R2 = R * 1.5
          const ang2 = (k / per) * Math.PI * 2 + Math.PI / 2
          const x2 = item['落位'] === '中部岛心' ? keep.x : gx + Math.cos(ang2) * R2
          const y2 = item['落位'] === '中部岛心' ? keep.y : gy + Math.sin(ang2) * R2
          rec.位置 = [x2, y2, floorZ]
          if (!insideRoom(rec, rect, env.sizes) || conflictsWith(rec, out, env.sizes)) continue
          x = x2; y = y2
        }
        if (item['落位'] === '中部岛式') rot = rotOf(item['类型'], compassOf(gx - x, gy - y))
        else rot = 0
        const p2 = { id: `eng-${room['名称'] || '房间'}-${item['类型']}-${i + 1}`, 名称: `${item['类型']}${String(i + 1).padStart(2, '0')}`, 类型: item['类型'], 位置: [round2(x), round2(y), z], 旋转: rot }
        if (P && Object.keys(P).length) p2['参数'] = P
        out.push(p2)
        continue
      }
      if (isCorr) {
        if (item['类型'] === '挂画') {
          const p = OP['两侧墙交错'](rect, n)[i]
          x = p.x; y = p.y; z = floorZ + 1.4
          rot = rotOf('挂画', faceOfOrient(ori, p.south ? 'S' : 'N'))
        } else if (item['类型'] === '壁灯') {
          const p = OP['两侧墙交错'](rect, n)[i]
          x = p.x; y = p.y; z = floorZ + 2.1
          rot = rotOf('壁灯', faceOfOrient(ori, p.south ? 'S' : 'N'))
        } else if (item['落位'] === '端头或门侧') {
          const p = OP['端头'](rect, n)[i]
          x = p.x; y = p.y; rot = rotOf(item['类型'], faceOfOrient(ori, p.x > rect.cx ? 'E' : 'W'))
        } else {
          const p = OP['墙边均分'](rect, n, 0.83)[i]
          x = p.x; y = p.y; rot = rotOf(item['类型'], faceOfOrient(ori, 'N')) // 贴走廊北墙(y1 侧)
        }
      } else if (tpl === env.lib['大开间']) {
        const halfD = { '沙发': 0.45, '茶几': 0.3, '地毯': 0.7 }[item['类型']] ?? 0.45
        const yLong = rect.d > rect.w // y 向长条（B/D 栋房型）：布局转 90°，沙发贴 E/W 长墙、沿 y 均分
        if (yLong) {
          const wall = door.side === 'E' ? 'W' : 'E' // 远离门的长墙
          const opp = FACE_OPP[wall]
          const narrow = rect.w < 2.6 // 窄间（如 D 栋 2.17m 排房）：沙发+茶几占满宽度，长椅对坐放不下，仙人掌挪对面墙端头
          const tN = (nn) => rect.y0 + rect.d * (i + 0.5) / nn // 沿长轴均分
          const stickX = (wl, half) => wl === 'W' ? rect.x0 + 0.08 + half + 0.02 : rect.x1 - 0.08 - half - 0.02
          if (item['类型'] === '沙发') { x = stickX(wall, halfD); y = tN(n); rot = rotOf('沙发', FACE_OPP[wall]); sofaWall = wall }
          else if (item['类型'] === '茶几') { x = stickX(wall, 0.45) + 1.1 * (wall === 'W' ? 1 : -1); y = tN(n); rot = rotOf('茶几', FACE_OPP[wall]) }
          else if (item['类型'] === '地毯') { x = stickX(wall, 0.45) + 0.45 * (wall === 'W' ? 1 : -1); y = tN(n); rot = 0 }
          else if (item['类型'] === '长椅') { // 焦点对坐：贴对面长墙，y 与沙发同点对位
            if (narrow) continue // 窄间放不下对坐长椅，整组跳过（x 未赋值 → NaN → 末尾过滤）
            const sf = focusOf['沙发']
            x = stickX(opp, 0.3); y = sf ? sf[Math.min(i, sf.length - 1)].y : tN(n)
          }
          else if (item['类型'] === '书架' || item['类型'] === '展示柜') { // 端墙（短墙 E/W）交错均分，面朝室内；n 按进深封顶防端头相碰；窄间跳过（无沿墙容身带）
            const nCap = Math.min(n, Math.max(1, Math.floor(rect.d / 2.7)))
            if (i >= nCap || narrow) continue
            const west = i % 2 === 0
            x = west ? rect.x0 + 0.25 : rect.x1 - 0.25
            y = tN(nCap); rot = rotOf(item['类型'] === '展示柜' ? '展示柜' : '书架', west ? 'E' : 'W')
          }
          else if (item['类型'] === '边几') { // 沙发旁 +0.8（同序位、贴沙发同墙）；窄间跳过
            if (narrow) continue
            const sf = focusOf['沙发']
            x = stickX(wall, 0.25); y = sf ? sf[Math.min(i, sf.length - 1)].y + 0.8 : tN(n)
          }
          else if (item['类型'] === '接待台') { // 吧台：贴 y0 端墙居中（窄间跳过），面朝 N
            if (narrow) continue
            x = rect.cx; y = rect.y0 + 0.38; rot = rotOf('接待台', 'N')
          }
          else if (item['类型'] === '吧椅') { // 吧台前 0.75 一字排开，朝焦点（接待台，全局结算）；窄间无吧台跳过
            if (narrow) continue
            x = rect.cx + (i - (n - 1) / 2) * 0.9; y = rect.y0 + 0.38 + 0.75
          }
          else if (item['类型'] === '落地灯') { const p = OP['角部'](rect, n)[i]; x = p.x; y = p.y }
          else if (item['类型'] === '挂画') { x = wall === 'W' ? rect.x0 + 0.115 : rect.x1 - 0.115; y = tN(n); z = floorZ + 1.4; rot = rotOf('挂画', FACE_OPP[wall]) }
          else if (item['类型'] === '仙人掌盆栽') { if (narrow) { x = stickX(opp, 0.25); y = rect.y1 - 0.6 } else { x = rect.cx; y = n > 1 ? (i % 2 ? rect.y0 + 0.6 : rect.y1 - 0.6) : rect.cy } }
        } else {
        const grp = OP['靠墙均分'](rect, door, n, halfD * 2)
        const face = faceOfOrient(ori, grp.wall, door.side)
        if (item['类型'] === '沙发') { const p = grp.pts[i]; x = p.x; y = OP['贴墙Y'](rect, grp.wall, halfD); rot = rotOf('沙发', face); sofaWall = grp.wall }
        else if (item['类型'] === '茶几' || item['类型'] === '地毯') {
          const sofaY = OP['贴墙Y'](rect, grp.wall, 0.45)
          x = grp.pts[i].x
          y = sofaY + (item['类型'] === '地毯' ? 0.45 : 1.1) * (grp.wall === 'S' ? 1 : -1)
          rot = rotOf(item['类型'], face)
        }
        else if (item['类型'] === '长椅') { // L3 焦点对坐：贴沙发对面墙围合，x 与沙发同点对位（焦点同序号→正对面定向）
          const opp = FACE_OPP[sofaWall || grp.wall]
          const sf = focusOf['沙发']
          x = sf ? sf[Math.min(i, sf.length - 1)].x : OP['靠墙均分'](rect, { side: sofaWall || grp.wall }, n, 0.6).pts[i].x
          y = OP['贴墙Y'](rect, opp, 0.3)
        }
        else if (item['类型'] === '扶手椅') {
          // 沙发旁 0.95m、与沙发同朝向，构成「主沙发 + 单椅」的围合组
          const sf = focusOf['沙发']
          if (!sf || !sf.length) continue
          const s0 = sf[i % sf.length]
          const w = sofaWall || grp.wall
          const into = { S: [0, 1], N: [0, -1], W: [1, 0], E: [-1, 0] }[w] || [0, 1]
          const along = [-into[1], into[0]]
          // 偏移 = 沙发半长 + 扶手椅半宽 + 缝；按实测尺寸算，写死 0.95 会压进沙发（A 大厅实测 0.34m²）
          const sS = sizeOfProp({ 类型: '沙发', 参数: {} }, env.sizes) || { 宽: 1.9, 深: 0.9 }
          const aS = sizeOfProp({ 类型: '扶手椅', 参数: {} }, env.sizes) || { 宽: 0.85, 深: 0.85 }
          const dOff = sS['宽'] / 2 + aS['宽'] / 2 + 0.08
          x = s0.x + along[0] * dOff + into[0] * 0.10
          y = s0.y + along[1] * dOff + into[1] * 0.10
          if (x < rect.x0 + 0.5 || x > rect.x1 - 0.5 || y < rect.y0 + 0.5 || y > rect.y1 - 0.5) continue
          rot = rotOf('扶手椅', FACE_OPP[w])
        }
        else if (item['类型'] === '屏风') {
          // 隔断：靠长墙、垂直于墙面向内伸出；只在大空间（<250㎡ 会挤，且挡镜头）
          if (rect.面积 < 250) continue
          const g = OP['靠墙均分'](rect, { side: 'N' }, n, 0.08)
          const p = g.pts[i]
          x = p.x; y = rect.y1 - 0.20 - 0.09
          rot = 90 // 垂直于长墙（+X 面），形成「一道」而非「一面」
        }
        else if (item['类型'] === '落地灯') { const p = OP['角部'](rect, n)[i]; x = p.x; y = p.y }
        else if (item['类型'] === '挂画') {
          const g = OP['靠墙均分'](rect, door, n, 0.04)
          const p = g.pts[i]; x = p.x; y = g.wall === 'S' ? rect.y0 + 0.115 : rect.y1 - 0.115; z = floorZ + 1.4
          rot = rotOf('挂画', faceOfOrient(ori, g.wall))
        }
        else if (item['类型'] === '展示柜' && item['落位'] === '两侧墙交错') {
          // 只在大空间做「长墙节奏」：小房间里展示柜会怼到镜头前、挡住整个房间（B1 48㎡ 实测）
          if (rect.面积 < 200) continue
          // 沿两道长墙（S/N）交错成排、面朝室内——把 76m 长墙「撑起来」的关键
          const pair = OP['两侧墙交错'](rect, n)
          const p2 = pair[i % pair.length]
          const halfD = 0.42 / 2
          if (p2.south) { y = rect.y0 + 0.08 + halfD + 0.06; rot = rotOf('展示柜', 'N') }
          else { y = rect.y1 - 0.08 - halfD - 0.06; rot = rotOf('展示柜', 'S') }
          x = p2.x
          // 落位前校验：与既有家具相撞就跳过（长墙上常有机柜/桌，硬塞会重叠）
          const probe = { 类型: '展示柜', 位置: [x, y, floorZ], 参数: {} }
          if (conflictsWith(probe, out, env.sizes)) continue
        }

        else if (item['类型'] === '书架' || item['类型'] === '展示柜') { // 两端墙（E/W）交错均分，面朝室内；n 按进深封顶防端头相碰；西端吧台区让位挪东端
          const nCap = Math.min(n, Math.max(1, Math.floor(rect.d / 2.7)))
          if (i >= nCap) continue
          let west = i % 2 === 0
          let yy = rect.y0 + rect.d * (i + 0.5) / nCap
          if (west && Math.abs(yy - rect.cy) < 1.1) { west = false; yy = Math.min(rect.y1 - 0.9, rect.cy + 1.35) } // 西端让吧台，挪东端近北角、避开端头仙人掌
          x = west ? rect.x0 + 0.25 : rect.x1 - 0.25
          y = yy
          rot = rotOf(item['类型'] === '展示柜' ? '展示柜' : '书架', west ? 'E' : 'W')
        }
        else if (item['类型'] === '边几') { // 沙发旁 +0.8，深度与沙发齐平、向室内 0.15
          const sf = focusOf['沙发']
          const sw = sofaWall || grp.wall
          x = sf ? sf[Math.min(i, sf.length - 1)].x + 0.8 : grp.pts[i].x
          y = OP['贴墙Y'](rect, sw, 0.45) + 0.15 * (sw === 'S' ? 1 : -1)
        }
        else if (item['类型'] === '接待台') { // 吧台：贴 x0 端墙居中，面朝 E
          x = rect.x0 + 0.38; y = rect.cy; rot = rotOf('接待台', 'E')
        }
        else if (item['类型'] === '吧椅') { // 吧台前 0.75 一字排开，朝向由「朝焦点·接待台」全局结算
          x = rect.x0 + 0.38 + 0.75; y = rect.cy + (i - (n - 1) / 2) * 0.9
        }
        else if (item['类型'] === '仙人掌盆栽') { const p = OP['端头'](rect, 1)[0]; x = p.x; y = p.y }
      }
      } else if (tpl === env.lib['会议室']) {
        if (item['类型'] === '桌子') { x = rect.cx; y = rect.cy; rot = rotOf('桌子', faceOfOrient(ori, null)); deskPos = { x, y, L: P['长_m'] || 1.4, W: P['宽_m'] || 0.8 } }
        else if (item['类型'] === '椅子') { // 桌两侧交错、间距 0.8，朝焦点（桌中心）
          const side = i % 2 === 0 ? 1 : -1 // +1 北侧 / −1 南侧
          const per = Math.ceil(n / 2)
          const k = Math.floor(i / 2)
          x = deskPos ? deskPos.x - deskPos.L / 2 + deskPos.L * (k + 0.5) / per : rect.cx
          y = deskPos ? deskPos.y + side * (deskPos.W / 2 + 0.8) : rect.cy
          rot = rotOf('椅子', compassOf(deskPos.x - x, deskPos.y - y))
        }
        else if (item['类型'] === '橱柜') { const g = OP['靠墙均分'](rect, door, n); x = g.pts[i].x; y = OP['贴墙Y'](rect, g.wall, 0.25); rot = rotOf('橱柜', faceOfOrient(ori, g.wall)) }
        else if (item['类型'] === '落地灯') { const p = OP['角部'](rect, n)[i]; x = p.x; y = p.y }
        else if (item['类型'] === '仙人掌盆栽') { x = rect.cx - rect.w / 4; y = door.side === 'N' ? rect.y1 - 0.35 : rect.y0 + 0.35 }
      } else if (tpl === env.lib['办公室']) {
        if (item['类型'] === '桌子') { const g = OP['靠墙均分'](rect, door, 1); x = g.pts[0].x; y = OP['贴墙Y'](rect, g.wall, 0.4); rot = rotOf('桌子', faceOfOrient(ori, g.wall)); deskPos = { x, y, L: P['长_m'] || 1.4, W: P['宽_m'] || 0.8, wall: g.wall } }
        else if (item['类型'] === '椅子') { // 桌后 0.6（房间侧，人坐面墙），面朝桌（焦点）
          const dir = deskPos.wall === 'S' ? 1 : -1 // dir = 由墙指向室内
          x = deskPos.x; y = deskPos.y + dir * 0.6
          rot = rotOf('椅子', compassOf(deskPos.x - x, deskPos.y - y) || FACE_OPP[deskPos.wall])
        }
        else if (item['类型'] === '台灯') { x = deskPos.x + deskPos.L / 2 - 0.25; y = deskPos.y; z = floorZ + 0.75 }
        else if (item['类型'] === '橱柜') { const p = OP['端头'](rect, 1)[0]; x = p.x; y = p.y; rot = rotOf('橱柜', faceOfOrient(ori, p.x > rect.cx ? 'E' : 'W')) }
        else if (item['类型'] === '书架' || item['类型'] === '展示柜') { if (Math.min(rect.w, rect.d) < 1.5) continue; const p = OP['端头'](rect, 2)[1]; x = p.x; y = p.y; rot = rotOf(item['类型'] === '展示柜' ? '展示柜' : '书架', 'E') } // 端头[1]=西端，与东端橱柜对置；过窄间（如0.4m设备夹道）跳过
        else if (item['类型'] === '落地灯') { const p = OP['角部'](rect, n)[i]; x = p.x; y = p.y }
      } else if (tpl === env.lib['卧室']) {
        const yLong = rect.d > rect.w
        if (yLong) { // y 向长条 dorm 通铺（B/D 栋房型）：床头贴远离门的长墙（E/W）沿长轴均分；窄间（宽<2.6）只铺床组
          const wall = door.side === 'E' ? 'W' : 'E'
          const opp = FACE_OPP[wall]
          const narrow = rect.w < 2.6
          const stickX = (wl, half) => wl === 'W' ? rect.x0 + 0.08 + half + 0.02 : rect.x1 - 0.08 - half - 0.02
          const tAt = (k, nn) => rect.y0 + rect.d * (k + 0.5) / nn
          const gN = bedN || 1
          if (item['类型'] === '床') { x = stickX(wall, 0.75); y = tAt(i, n); rot = rotOf('床', FACE_OPP[wall]); bedWall = wall }
          else if (item['类型'] === '桌子') { const bi = Math.min(i, gN - 1); x = stickX(wall, 0.2); y = tAt(bi, gN) + 1.05; rot = 0 } // 床头柜：床沿长轴 +1.05
          else if (item['类型'] === '台灯') { const bi = Math.min(i, gN - 1); x = stickX(wall, 0.2); y = tAt(bi, gN) + 1.05; z = floorZ + 0.75 }
          else if (item['类型'] === '沙发') { if (narrow) continue; x = stickX(opp, 0.45); y = rect.cy; rot = rotOf('沙发', FACE_OPP[opp]) } // 床尾对墙 = 门侧长墙
          else if (item['类型'] === '地毯') { if (narrow) continue; x = stickX(opp, 0.45) + 0.45 * (opp === 'W' ? 1 : -1); y = rect.cy; rot = 0 }
          else if (item['类型'] === '电视柜') { // 沙发与床之间（柜背距沙发前沿 0.15），面朝床
            if (narrow) continue
            const sf = (focusOf['沙发'] || [])[0]
            x = (sf ? sf.x : stickX(opp, 0.45)) + (opp === 'W' ? 1 : -1) * (0.45 + 0.15 + 0.21)
            y = sf ? sf.y : rect.cy
            rot = rotOf('电视柜', FACE_OPP[opp])
          }
          else if (item['类型'] === '壁灯') { const bi = Math.min(Math.floor(i / 2), gN - 1); x = stickX(wall, 0.06); y = tAt(bi, gN) + (i % 2 === 0 ? -1.0 : 1.0); z = floorZ + 2.2; rot = rotOf('壁灯', FACE_OPP[wall]) }
        } else {
        if (item['类型'] === '床') { const g = OP['靠墙均分'](rect, door, n); x = g.pts[i].x; y = OP['贴墙Y'](rect, g.wall, 0.75); rot = rotOf('床', faceOfOrient(ori, g.wall)); bedWall = g.wall }
        else if (item['类型'] === '桌子') { // 床头柜：贴床侧（沿墙方向隔 1.05m），参数在规则里收窄尺寸
          const g = OP['靠墙均分'](rect, door, bedN || 1)
          const bi = Math.min(i, (g.pts.length || 1) - 1)
          x = g.pts[bi].x + 1.05; y = OP['贴墙Y'](rect, bedWall || 'S', 0.2)
          rot = 0
        }
        else if (item['类型'] === '台灯') { // 床头柜面
          const g = OP['靠墙均分'](rect, door, bedN || 1)
          const bi = Math.min(i, (g.pts.length || 1) - 1)
          x = g.pts[bi].x + 1.05; y = OP['贴墙Y'](rect, bedWall || 'S', 0.2); z = floorZ + 0.75
        }
        else if (item['类型'] === '沙发') { const g = OP['靠墙均分'](rect, { side: bedWall || 'S' }, 1); x = g.pts[0].x; y = OP['贴墙Y'](rect, g.wall, 0.45); rot = rotOf('沙发', faceOfOrient(ori, g.wall)) } // 床尾对墙 = 床墙对面
        else if (item['类型'] === '地毯') { const g = OP['靠墙均分'](rect, { side: bedWall || 'S' }, 1); x = g.pts[0].x; y = OP['贴墙Y'](rect, g.wall, 0.45) + 0.45 * (g.wall === 'S' ? 1 : -1); rot = 0 }
        else if (item['类型'] === '电视柜') { // 床尾：沙发放脚墙贴墙，柜置于沙发与床之间（柜背距沙发前沿 0.15），面朝床
          const opp = FACE_OPP[bedWall || 'S']
          const sf = (focusOf['沙发'] || [])[0]
          x = sf ? sf.x : rect.cx
          if (sf && (bedWall === 'S' || bedWall === 'N')) y = sf.y + (opp === 'S' ? 1 : -1) * (0.45 + 0.15 + 0.21)
          else y = OP['贴墙Y'](rect, opp, 0.21) + 0.9 * (opp === 'S' ? 1 : -1)
          rot = rotOf('电视柜', FACE_OPP[opp])
        }
        else if (item['类型'] === '壁灯') { // 床头墙每床 ±1.0（bi=floor(i/2)），安装标高 地坪+2.2
          const g = OP['靠墙均分'](rect, door, bedN || 1)
          const bi = Math.min(Math.floor(i / 2), (g.pts.length || 1) - 1)
          x = g.pts[bi].x + (i % 2 === 0 ? -1.0 : 1.0)
          y = OP['贴墙Y'](rect, bedWall || 'S', 0.06)
          z = floorZ + 2.2
          rot = rotOf('壁灯', faceOfOrient(ori, bedWall || 'S'))
        }
        }
      }
      // P20 兜底落位：未匹配任何分支的类型（AI 模板件等）→ 四角优先选空角（≥0.8m 净空），不改变既有类型的任何行为
      if (x == null) {
        // P22：候选池=四角优先+沿墙环带（0.9m 间距、离墙 0.4），全部做 0.8m 净空判定；极端满载才认命轮取
        const cs = [{ x: rect.x0 + 0.4, y: rect.y0 + 0.4 }, { x: rect.x1 - 0.4, y: rect.y0 + 0.4 }, { x: rect.x0 + 0.4, y: rect.y1 - 0.4 }, { x: rect.x1 - 0.4, y: rect.y1 - 0.4 }]
        const ring = []
        for (let t = rect.x0 + 1.3; t <= rect.x1 - 1.3 + 1e-6; t += 0.9) { ring.push({ x: t, y: rect.y0 + 0.4 }); ring.push({ x: t, y: rect.y1 - 0.4 }) }
        for (let t = rect.y0 + 1.3; t <= rect.y1 - 1.3 + 1e-6; t += 0.9) { ring.push({ x: rect.x0 + 0.4, y: t }); ring.push({ x: rect.x1 - 0.4, y: t }) }
        const cand = cs.concat(ring)
        let pool = cand.filter(p => !out.some(q => Math.hypot(q['位置'][0] - p.x, q['位置'][1] - p.y) < 0.8))
        if (!pool.length) pool = cand // 极端满载（环带全占）：认命轮取，由重叠粗检兜底告警
        const p = pool[i % pool.length]
        if (p) { x = p.x; y = p.y }
      }
      if (x == null) continue
      if (rot == null) rot = 0 // 无朝向件（落地灯/仙人掌/台灯等）：默认 rot 0
      const exactY = ['沙发', '茶几', '地毯', '挂画', '床', '橱柜'].includes(item['类型'])
      let px = round2(roundMod(x)), py = exactY ? round2(y) : round2(roundMod(y))
      py = Math.min(Math.max(py, rect.y0 + 0.11), rect.y1 - 0.11)
      // L3 朝焦点：按「焦点」字段登记的同序号焦点家具定向（无焦点登记时保留分支已算的 rot）
      if (ori === '朝焦点') {
        const fp = (item['焦点'] && focusAt(item['焦点'], i)) || null
        if (fp) rot = rotOf(item['类型'], compassOf(fp.x - px, fp.y - py))
      }
      out.push({
        id: `eng-${room['名称']}-${item['类型']}-${i + 1}`, 名称: `${item['名称'] || item['类型']}${String(i + 1).padStart(2, '0')}`,
        类型: item['类型'], 位置: [px, py, round2(z)], 旋转: rot, ...(Object.keys(P).length ? { 参数: { ...P } } : {}),
      })
      ;(focusOf[item['类型']] = focusOf[item['类型']] || []).push({ x: px, y: py }) // L3 焦点登记
    }
  }
  if (add.length) tpl['家具'].splice(tpl['家具'].length - add.length, add.length) // 增补是临时并表，用完即还原（env.lib 跨房间共享）
  applyLayoutCards(out, room, rect, door, env, isCorr, floorZ) // 二期：风格包布局卡片（在重叠粗检前应用）
  const circBand = isCorr ? null : circulationBandOf(room, env.rooms || [], rect)
  const geoLog = resolveGeometry(out, rect, env.sizes, env.windowBands ? env.windowBands.get(room['名称'] || '') : null, circBand) // P38：统一几何后处理（收进房间 + 重叠消解）
  if (geoLog.length && env.cardLog) {
    env.cardLog.push(`[几何] ${geoLog.length} 次修正`)
    env.geoDetail.push(...geoLog.slice(0, 12))
  }
  const clean = out.filter(p => p.位置.every(Number.isFinite))
  // 消解后仍冲突的，进告警（用真实尺寸，不再用「点位间距<0.5」的粗检）
  for (let i = 0; i < clean.length; i++) for (let j = i + 1; j < clean.length; j++) {
    const A = clean[i], B = clean[j]
    if (A['类型'] === '地毯' || B['类型'] === '地毯') continue
    if (DESIGN_ADJACENT.has(pairKey(A['类型'], B['类型']))) continue
    if (Math.abs((A['位置'][2] || 0) - (B['位置'][2] || 0)) > 0.3) continue
    const fa = footprintOf(A, env.sizes), fb = footprintOf(B, env.sizes)
    if (!fa || !fb) continue
    const ox = Math.min(fa.x1, fb.x1) - Math.max(fa.x0, fb.x0)
    const oy = Math.min(fa.y1, fb.y1) - Math.max(fa.y0, fb.y0)
    if (ox > 0.02 && oy > 0.02) env.clash.push(`残留重叠: ${A['名称']} × ${B['名称']} ${(ox * oy).toFixed(2)}m² @${room['名称']}`)
  }
  // 兜底：与任何同基面家具仍重叠的展示柜直接移除（含房间里的手工 seed 件——引擎看不见它们，
  // 但用户看得见，所以必须一起算）
  const manual = manualPropsOf(room)
  const obst = clean.concat(manual)
  for (let i = clean.length - 1; i >= 0; i--) {
    const it = clean[i]
    if (it['类型'] !== '展示柜') continue
    const fp = footprintOf(it, env.sizes)
    if (!fp) continue
    const hit = obst.some((o) => {
      if (o === it) return false
      if (Math.abs((o['位置'][2] || 0) - (it['位置'][2] || 0)) > 0.3) return false
      const fo = footprintOf(o, env.sizes)
      if (!fo) return false
      return overlapsOf(fp, fo)
    })
    if (hit) clean.splice(i, 1)
  }
  FIXED_OBSTACLES = [] // 房间结束即清空，避免跨房间串味
  return clean
}

// ---------- 楼层规划（幂等：先清目标容器内旧 eng-） ----------
function planFloor(spec, rules, opt) {
  const b = spec['园区']['建筑'][opt.building]
  if (!b) throw new Error('无此建筑: ' + opt.building)
  const fl = b['楼层'][opt.floor]
  if (!fl) throw new Error('无此楼层: ' + opt.floor)
  const style = rules['风格包'].find(s => s.id === opt.style)
  if (!style) throw new Error('未找到风格包: ' + opt.style)
  const env = {
    lib: rules['常识规则库'],
    densityCoef: (style['通道取值']?.['密度留白']?.['密度系数']) ?? 1,
    mod: (style['通道取值']?.['比例尺度']?.['模数_m']) ?? rules['全局约束']['模数_m'],
    roundMod: (v) => Math.round(v / ((style['通道取值']?.['比例尺度']?.['模数_m']) ?? rules['全局约束']['模数_m'])) * ((style['通道取值']?.['比例尺度']?.['模数_m']) ?? rules['全局约束']['模数_m']),
    round2: (v) => Math.round(v * 100) / 100,
    // 二期：布局卡片激活集 = 风格包「布局.引用卡片」−「禁用卡片」（按 CARD_PIPELINE 固定顺序应用）
    cards: new Set((style['通道取值']?.['布局']?.['引用卡片'] || []).filter(id => !((style['通道取值']?.['布局']?.['禁用卡片']) || []).includes(id))),
    cardDefs: new Map((rules['设计模式卡片'] || []).map(c => [c.id, c])),
    styleVal: style['通道取值'] || {},
    globals: rules['全局约束'] || {},
    sizes: rules['家具尺寸'] ? rules['家具尺寸']['尺寸'] : null, // P38：实测家具尺寸（规则数据）
    windowBands: null, // P38：每层「房间名 → 窗前带」，planFloor 里按层计算
    clash: [],
    geoDetail: [],
    cardLog: [],
  }
  const floorZ = fl['底标高_m']
  env.windowBands = windowBandsOf(spec, opt.building, fl) // P38：窗前带（采光避让用）
  env.rooms = fl['房间'] || [] // P38/P42：门心与动线带需要同层房间（找走廊）
  const ys = (fl['房间'] || []).map(r => rectOf(r).cy)
  const layerCy = ys.length ? ys.reduce((a, c2) => a + c2, 0) / ys.length : 0
  const corr = (fl['房间'] || []).find(r => r['类型'] === '走廊') // 走廊矩形：门侧按「哪面墙贴走廊」推断（x 长条与 y 长条通用）
  const corrRect = corr ? rectOf(corr) : null
  ;(fl['房间'] || []).forEach(r => { r.__layerCy = layerCy; r.__corr = corrRect })
  let placed = 0
  const report = [], warnings = []
  for (const room of fl['房间'] || []) {
    const manualSnap = snapshotManual(room) // L3：写回前给手工件拍指纹
    const props = stampManaged(furnishRoom(room, floorZ, env))
    room['摆件'] = (room['摆件'] || []).filter(p => !isManaged(p))
    if (opt.apply) room['摆件'].push(...props)
    if (opt.apply) assertManualIntact(room, manualSnap) // L3：手工件被改/被删 → 直接抛错，不静默覆盖
    placed += props.length
    report.push(`  ${room['名称']}(${room['类型']}) ${props.length} 件: ` + props.map(p => `${p.名称}@[${p.位置.join(',')}]r${p.旋转}`).join(' '))
    // 重叠粗检（同房间 2D AABB 近似：点位间距 < 0.5m 告警；地毯豁免）
    for (let i = 0; i < props.length; i++) for (let j = i + 1; j < props.length; j++) {
      if (props[i].类型 === '地毯' || props[j].类型 === '地毯') continue
      if ((props[i].类型 === '桌子' && props[j].类型 === '椅子') || (props[i].类型 === '椅子' && props[j].类型 === '桌子')) continue // 桌椅设计相邻
      if ((props[i].类型 === '接待台' && props[j].类型 === '吧椅') || (props[i].类型 === '吧椅' && props[j].类型 === '接待台')) continue // 吧椅嵌在吧台前，设计相邻
      if ((props[i].类型 === '沙发' && props[j].类型 === '电视柜') || (props[i].类型 === '电视柜' && props[j].类型 === '沙发')) continue // 电视柜嵌于沙发前沿前（设计栈：墙|沙发|柜|床），柜背距沙发前沿 0.15
      const [x1, y1] = props[i].位置, [x2, y2] = props[j].位置
      if (props[i].位置[2] !== props[j].位置[2]) continue // 不同基面（挂画 z=地坪+1.4 与家具天然错层）
      if (Math.abs(x1 - x2) < 0.5 && Math.abs(y1 - y2) < 0.5)
        warnings.push(`疑似重叠: ${props[i].名称} × ${props[j].名称} @${room['名称']}`)
    }
  }
  const styleRes = opt.apply ? applyFloorStyle(spec, rules, opt) : { colored: 0, cleared: 0, skipped: true }
  const matRes = opt.apply ? applyFloorMaterial(spec, rules, opt) : { coated: 0, cleared: 0, skipped: true }
  const surfRes = opt.apply ? applyRoomSurface(spec, rules, opt) : { set: 0, cleared: 0, skipped: true }
  return { placed, report, warnings, clash: env.clash, geoDetail: env.geoDetail, 密度系数: env.densityCoef, 模数: env.mod, style: styleRes, material: matRes, surface: surfRes, cardLog: env.cardLog }
}

// ---------- 色彩通道：风格包色彩板 → 摆件「颜色」字段（幂等；渲染器乘性染色） ----------
function applyFloorStyle(spec, rules, opt) {
  const b = spec['园区']['建筑'][opt.building]
  if (!b) throw new Error('无此建筑: ' + opt.building)
  const fl = b['楼层'][opt.floor]
  if (!fl) throw new Error('无此楼层: ' + opt.floor)
  const style = rules['风格包'].find(s => s.id === opt.style)
  const palette = style && style['通道取值'] && style['通道取值']['色彩']
  const catmap = rules['色彩映射'] || {}
  if (!palette || !palette['映射']) return { colored: 0, cleared: 0, skipped: true }
  const cats = Object.keys(catmap).filter(k => !k.startsWith('_'))
  const catOf = (type) => cats.find(c => (catmap[c] || []).includes(type))
  let colored = 0, cleared = 0
  for (const room of fl['房间'] || []) {
    for (const rec of room['摆件'] || []) {
      const cat = catOf(rec['类型'])
      const target = cat ? palette['映射'][cat] : null
      if (target && target !== '保绿') {
        const hex = palette[target]
        if (hex) { if (rec['颜色'] !== hex) { rec['颜色'] = hex; colored++ } else colored++ }
      } else if (rec['颜色']) { delete rec['颜色']; cleared++ }
    }
  }
  return { colored, cleared, skipped: false }
}

// ---------- 材质通道：风格包材质触感 → 摆件「材质覆盖」字段（幂等；渲染器按件克隆应用 粗糙度/金属度/纹理id） ----------
function applyFloorMaterial(spec, rules, opt) {
  const b = spec['园区']['建筑'][opt.building]
  if (!b) throw new Error('无此建筑: ' + opt.building)
  const fl = b['楼层'][opt.floor]
  if (!fl) throw new Error('无此楼层: ' + opt.floor)
  const style = rules['风格包'].find(s => s.id === opt.style)
  const furn = style && style['材质触感'] && style['材质触感']['家具']
  const catmap = rules['色彩映射'] || {}
  const cats = Object.keys(catmap).filter(k => !k.startsWith('_'))
  const catOf = (type) => cats.find(c => (catmap[c] || []).includes(type))
  const skipped = !furn
  let coated = 0, cleared = 0
  for (const room of fl['房间'] || []) {
    for (const rec of room['摆件'] || []) {
      const cat = catOf(rec['类型'])
      if (!skipped && cat === '家具') {
        const mo = {}
        if (furn['粗糙度'] != null) mo['粗糙度'] = furn['粗糙度']
        if (furn['金属度'] != null) mo['金属度'] = furn['金属度']
        if (furn['纹理id']) { mo['纹理id'] = furn['纹理id']; if (furn['uv重复']) mo['uv重复'] = furn['uv重复'] }
        rec['材质覆盖'] = mo; coated++
      } else if (rec['材质覆盖']) { delete rec['材质覆盖']; cleared++ }
    }
  }
  return { coated, cleared, skipped }
}

// ---------- 空间材质通道：风格包空间材质 → 房间记录「空间材质」字段（幂等；渲染器拆地板/墙体/吊顶三件应用，uv 按房间尺寸平铺） ----------
function applyRoomSurface(spec, rules, opt) {
  const b = spec['园区']['建筑'][opt.building]
  if (!b) throw new Error('无此建筑: ' + opt.building)
  const fl = b['楼层'][opt.floor]
  if (!fl) throw new Error('无此楼层: ' + opt.floor)
  const style = rules['风格包'].find(s => s.id === opt.style)
  const block = style && style['空间材质']
  let set = 0, cleared = 0
  for (const room of fl['房间'] || []) {
    if (block) { room['空间材质'] = JSON.parse(JSON.stringify(block)); set++ }
    else if (room['空间材质']) { delete room['空间材质']; cleared++ }
  }
  return { set, cleared, skipped: !block }
}

// 浏览器构建时 export 块被 IIFE 化为 return；node 下为正常 ESM 导出
export { planFloor, applyFloorStyle, applyFloorMaterial, applyRoomSurface, FRONT, FRONT_ROT, rotForFacing, faceOfOrient, compileFormula, windowBandsOf, doorCenterOf, circulationBandOf, footprintOf, overlapAreaOf, overlapsOf, TOLERANCE, nearestWallOf, sizeOfProp, DESIGN_ADJACENT, assertManualIntact, snapshotManual, isManaged, manualPropsOf }

// ==================== CLI（node 专用；浏览器 IIFE 构建时以上行为全部本体，此块被剥除） ====================
const __isNodeCli = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined' && !!process.argv?.[1] && process.argv[1].endsWith('furnish_engine.mjs')
if (__isNodeCli) {
  const argv = process.argv.slice(2)
  const [specPath, rulesPath] = argv.filter(a => !a.startsWith('--'))
  const opt = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--building') opt.building = argv[++i]
    else if (argv[i] === '--floor') opt.floor = parseInt(argv[++i], 10) // 0 起
    else if (argv[i] === '--style') opt.style = argv[++i]
    else if (argv[i] === '--apply') opt.apply = true
  }
  const usage = '用法: node furnish_engine.mjs <园区.json> <规则.json> --building C --floor 1 --style minimal [--apply]'
  if (!specPath || !rulesPath || !opt.building || opt.floor == null || !opt.style) {
    console.error(usage); process.exit(1)
  }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
  const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'))
  let res
  try { res = planFloor(spec, rules, opt) } catch (e) { console.error(e.message); process.exit(1) }
  console.log(`[${opt.apply ? 'APPLY' : 'DRY-RUN'}] ${opt.building} ${spec['园区']['建筑'][opt.building]['楼层'][opt.floor]['名称']} · 风格 ${opt.style} · 密度系数 ${res.密度系数} · 模数 ${res.模数}`)
  console.log(res.report.join('\n'))
  if (res.cardLog && res.cardLog.length) console.log('布局卡片效果：\n' + res.cardLog.join('\n'))
  for (const w of res.warnings) console.warn('  ⚠ ' + w)
  if (res.clash && res.clash.length) for (const c of res.clash) console.warn('  ⚠ ' + c)
  if (res.geoDetail && res.geoDetail.length) console.log('几何修正明细：\n  ' + res.geoDetail.join('\n  '))
  if (res.style && !res.style.skipped) console.log(`色彩通道：染色 ${res.style.colored} 件 · 恢复 ${res.style.cleared} 件`)
  if (res.material && !res.material.skipped) console.log(`材质通道：涂饰 ${res.material.coated} 件 · 恢复 ${res.material.cleared} 件`)
  if (res.surface && !res.surface.skipped) console.log(`空间材质通道：写入 ${res.surface.set} 间 · 恢复 ${res.surface.cleared} 间`)
  if (opt.apply) {
    fs.writeFileSync(specPath, JSON.stringify(spec, null, 1))
    console.log(`已写回 ${specPath}（${res.placed} 件，幂等可重跑）`)
  } else {
    console.log(`dry-run 完成，共规划 ${res.placed} 件；加 --apply 写回`)
  }
}
