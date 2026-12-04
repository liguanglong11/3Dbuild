// 陈设体检（BIM 化第二步 / 三期方向①「计算设计」的诊断端）
// 只读规格 JSON，输出「问题清单」——不改陈设、不动引擎落位逻辑，因此零回归风险。
// 尺寸来源：tools/prop_sizes.json（由 regression/headless/measure_sizes.mjs 从渲染器生成器实测）
// 朝向来源：furnish_engine.mjs 的 FRONT / FRONT_ROT（与渲染器/引擎同一张表，不另立一套）
//
// 用法：node tools/audit.mjs 维纳乐园_园区规格.json [--out 目录] [--min 严重度]
//   严重度：高 > 中 > 低；--min 中 只输出「高+中」
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname as dn } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FRONT, FRONT_ROT, doorCenterOf, footprintOf, overlapAreaOf, overlapsOf, TOLERANCE, DESIGN_ADJACENT } from '../furnish_engine.mjs'

// 尺寸表由外部注入：node 侧读 tools/prop_sizes.json，浏览器侧传 furnish_rules.家具尺寸.尺寸
let SIZES = {}
function setSizes(s) { SIZES = s || {} }

// ---------- 基础几何 ----------
const TOL = 0.06          // 出界容差（米）
// 挂墙件离墙容差：壁灯的锚点在灯罩中心（离墙 0.06 + 悬臂半长 ≈0.26），挂画锚点在板中心，
// 所以不能用「贴墙 0.06」去判；只抓明显悬空的（目检确认 0.32 属正常安装，见 P37）
// 阈值统一取自引擎 TOLERANCE（唯一真相），体检不再自带一套
const WALL_TOL = TOLERANCE['贴墙_m']
const CAB_WALL = TOLERANCE['柜面朝墙_m']
const WIN_BAND = TOLERANCE['窗前带_m']
const OVERLAP_MIN = TOLERANCE['重叠最小_m2']
const TALL = TOLERANCE['高家具_m']
const WALL_MOUNTED = new Set(['挂画', '壁灯']) // 安装面在墙面上的件：几何本就跨墙面，不算出界
// 刻意相邻的组合直接用引擎的 DESIGN_ADJACENT（两侧顺序都登记过），体检不再自带一份
const pairKey = (a, b) => ([a, b].sort().join('|'))

function sizeOf(type, params) {
  // 尺寸优先级：① 目标尺寸_m（GLB 归一化）→ ② 长_m+宽_m 同时存在（生成器口径：长=局部X，宽=局部Z）
  //              → ③ 实测表 tools/prop_sizes.json（生成器默认值）
  // 只用宽_m 单独出现的记录不可信（历史数据里「宽_m」有时当长度用），一律回落实测表。
  const t = SIZES[type]
  const p = params || {}
  const target = Number(p['目标尺寸_m'])
  if (target > 0 && t) {
    const k = target / Math.max(t.宽, t.深, t.高 || target)
    return { w: t.宽 * k, d: t.深 * k, h: t.高 * k }
  }
  const L = Number(p['长_m']), Wd = Number(p['宽_m'])
  if (L > 0 && Wd > 0) return { w: L, d: Wd, h: Number(p['高_m']) || (t && t.高) || 0.5 }
  if (!t) return null
  return { w: t.宽, d: t.深, h: t.高 }
}

/** 摆件在平面上的轴对齐外接矩形（任意角用外接正方形保守估计） */
function footprint(rec) {
  const s = sizeOf(rec['类型'], rec['参数'])
  if (!s) return null
  const [x, y] = rec['位置'] || []
  const rot = Number(rec['旋转'] || 0)
  const right = ((rot % 360) + 360) % 360
  let w = s.w, d = s.d
  if (right % 90 !== 0) { const m = Math.max(w, d); w = d = m } // 斜放：保守外接
  else if (right === 90 || right === 270) { const t = w; w = d; d = t }
  return { x0: x - w / 2, x1: x + w / 2, y0: y - d / 2, y1: y + d / 2, w, d, h: s.h, cx: x, cy: y }
}

function roomRect(r) {
  const x0 = Number(r['定位_x_m']), y0 = Number(r['定位_y_m'])
  return { x0, y0, x1: x0 + Number(r['宽_m']), y1: y0 + Number(r['深_m']), cx: x0 + Number(r['宽_m']) / 2, cy: y0 + Number(r['深_m']) / 2 }
}

/** 罗盘方位 → 该墙到点 (x,y) 的距离 */
function wallDist(rect, face, x, y) {
  if (face === 'S') return y - rect.y0
  if (face === 'N') return rect.y1 - y
  if (face === 'W') return x - rect.x0
  if (face === 'E') return rect.x1 - x
  return Infinity
}
function nearestWall(rect, x, y) {
  const d = [['S', y - rect.y0], ['N', rect.y1 - y], ['W', x - rect.x0], ['E', rect.x1 - x]]
  d.sort((a, b) => a[1] - b[1])
  return { face: d[0][0], dist: d[0][1] }
}
/** 由 类型+旋转 反查正面朝向（表来自引擎 FRONT_ROT；查不到=斜放，跳过朝向类规则） */
function frontFace(type, rot) {
  const f = FRONT[type]
  if (!f) return null
  const m = FRONT_ROT[f]
  if (!m) return null
  const r = ((Math.round(Number(rot) || 0) % 360) + 360) % 360
  for (const [face, v] of Object.entries(m)) if (((v % 360) + 360) % 360 === r) return face
  return null
}
// 门心：直接用引擎的规范实现（曾经引擎/渲染器/体检三处各写一套 → 必然漂移）
const doorOf = (room, rooms) => doorCenterOf(room, rooms)

/** 动线带：从门到对面墙的通行走廊（宽度 max(1.0, 门宽+0.3)），贯穿整个房间 */
function circulationBand(rect, door) {
  const w = Math.max(1.0, door.w + 0.3)
  if (door.side === 'N' || door.side === 'S') return { x0: door.c - w / 2, x1: door.c + w / 2, y0: rect.y0, y1: rect.y1, w }
  return { x0: rect.x0, x1: rect.x1, y0: door.c - w / 2, y1: door.c + w / 2, w }
}

const overlapArea = overlapAreaOf // 委托引擎（面积制）

// ---------- 采光：把门窗记录投影到「哪面墙的哪间房」 ----------
// 立面坐标：南/北立面沿 x 量，水平定位 = 目标点 − 建筑包围盒 xmin；东/西同理沿 y。
function mapWindowsToRooms(spec) {
  const out = new Map() // roomKey → [{face, center, width}]
  const park = spec['园区'] || {}
  const buildings = park['建筑'] || {}
  const recs = ((spec['门窗'] || {})['记录']) || []
  for (const w of recs) {
    const b = buildings[w['建筑']]
    if (!b) continue
    const bb = b['包围盒_m'] || {}
    const face = String(w['立面'] || '').trim()
    const floorName = String(w['楼层'] || '').trim()
    const hpos = Number(w['水平定位_m']) || 0
    const ww = Number(w['洞口宽_m']) || 1.2
    const isNS = face === '南' || face === '北'
    const coord = (isNS ? Number(bb.xmin) : Number(bb.ymin)) + hpos
    const fl = (b['楼层'] || []).find((f) => String(f['名称'] || '').trim() === floorName)
    if (!fl) continue
    // 选同层、跨该坐标、且贴该侧最近的房间
    let best = null
    for (const r of fl['房间'] || []) {
      const rect = roomRect(r)
      const along = isNS ? { lo: rect.x0, hi: rect.x1 } : { lo: rect.y0, hi: rect.y1 }
      if (coord < along.lo - 0.5 || coord > along.hi + 0.5) continue
      const f2 = face === '南' ? 'S' : face === '北' ? 'N' : face === '东' ? 'E' : face === '西' ? 'W' : null
      if (!f2) continue
      const gap = Math.abs(wallDist(rect, f2, coord, coord) - 0) // 仅取该侧边距
      const edge = f2 === 'S' ? Math.abs(rect.y0 - Number(bb.ymin)) : f2 === 'N' ? Math.abs(rect.y1 - Number(bb.ymax)) : f2 === 'W' ? Math.abs(rect.x0 - Number(bb.xmin)) : Math.abs(rect.x1 - Number(bb.xmax))
      if (!best || edge < best.edge) best = { room: r, edge, face: f2 }
    }
    if (!best) continue
    const key = w['建筑'] + '|' + floorName + '|' + (best.room['名称'] || '')
    if (!out.has(key)) out.set(key, [])
    out.get(key).push({ face: best.face, center: coord, width: ww, height: Number(w['洞口高_m']) || 1.5 })
  }
  return out
}

// ---------- 主分析 ----------
// ---------------- 户外（园区级）规则 ----------------
// 数据来源：场地.道路及硬质空地（按名称区分「路」与「广场」）、场地.草坪基底（多边形）、建筑.包围盒_m
// 判定口径与室内同源：footprintOf + overlapAreaOf/TOLERANCE
function pointInPoly(x, y, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi)) inside = !inside
  }
  return inside
}
// 允许出现在草坪/广场上的「街道家具与景观件」；其余落在草坪算压草、落在广场算侵占
const STREET_OK = new Set(['树', '灌木丛', '绿篱', '花坛', '石灯笼', '石灯笼·极简', '长椅', '垃圾桶', '仙人掌盆栽', '路灯', '异形雕塑', 'GLB模型', '入口台阶', '户外桌', '遮阳伞', '花箱', '指示牌', '水池', '土丘', '坡道'])
const VEHICLE = new Set(['小汽车'])

function auditPark(spec, add, sizes) {
  const park = spec['园区'] || {}
  const site = park['场地'] || {}
  const props = park['摆件'] || []
  if (!props.length) return { 件数: 0 }
  const areas = (site['道路及硬质空地'] || [])
    .filter((r) => Array.isArray(r['矩形_m']) && r['矩形_m'].length === 4)
    .map((r) => ({ 名称: r['名称'] || '', rect: r['矩形_m'], 是路: /路/.test(r['名称'] || '') }))
  const roads = areas.filter((a) => a.是路)
  const plazas = areas.filter((a) => !a.是路)
  const lawns = (site['草坪基底'] || []).map((g) => g['多边形_m'] || []).filter((p) => p.length >= 3)
  const boxes = Object.entries(park['建筑'] || {}).map(([bid, b]) => ({ bid, box: b['包围盒_m'] })).filter((x) => x.box)
  const allPts = [...lawns.flat(), ...areas.flatMap((a) => [[a.rect[0], a.rect[1]], [a.rect[2], a.rect[3]]])]
  const bounds = allPts.length
    ? { x0: Math.min(...allPts.map((p) => p[0])), x1: Math.max(...allPts.map((p) => p[0])), y0: Math.min(...allPts.map((p) => p[1])), y1: Math.max(...allPts.map((p) => p[1])) }
    : null
  const inRect = (a, x, y) => x >= a.rect[0] && x <= a.rect[2] && y >= a.rect[1] && y <= a.rect[3]
  // 停车位：中心 ± 半长/半宽（朝向 0 时长边沿 x、90 时沿 y）
  const bays = (site['停车位'] && site['停车位']['列表'] || []).map((b) => {
    const [cx, cy] = b['中心_m'] || [0, 0]
    const L = Number(b['长_m']) || 5.5, W = Number(b['宽_m']) || 2.5
    const alongX = Math.abs(((Number(b['朝向']) || 0) % 180)) < 45
    const hx = (alongX ? L : W) / 2, hy = (alongX ? W : L) / 2
    return { 名称: b['名称'] || '车位', rect: [cx - hx, cy - hy, cx + hx, cy + hy] }
  })
  const inBay = (x, y) => bays.find((b) => inRect(b, x, y))

  for (const p of props) {
    const fp = footprintOf(p, sizes)
    if (!fp) continue
    const cx = (fp.x0 + fp.x1) / 2, cy = (fp.y0 + fp.y1) / 2
    const t = p['类型']
    // 1 占路：中心落在「道路」（名称含「路」）内。车辆另判（需确认是否为停车位）
    const road = roads.find((a) => inRect(a, cx, cy))
    const bay = VEHICLE.has(t) ? inBay(cx, cy) : null
    if (road && !bay && t !== '停车位') { // 车位标线本就画在路面上
      if (VEHICLE.has(t)) add('中', '园区', '室外', road.名称, t, p['名称'], '未入位', `中心 (${cx.toFixed(1)}, ${cy.toFixed(1)}) 在「${road.名称}」上，不在任何车位框内`, '停进车位，或补/调整 场地.停车位')
      else add('高', '园区', '室外', road.名称, t, p['名称'], '占路', `中心 (${cx.toFixed(1)}, ${cy.toFixed(1)}) 落在「${road.名称}」内`, '移到路侧')
    }
    // 2 广场侵占：非街道家具/车辆落在硬质空地上
    if (!road && !STREET_OK.has(t)) {
      const plaza = plazas.find((a) => inRect(a, cx, cy))
      if (plaza) add('中', '园区', '室外', plaza.名称, t, p['名称'], '广场侵占', `中心 (${cx.toFixed(1)}, ${cy.toFixed(1)}) 在「${plaza.名称}」上，该件不属于街道家具`, '移到专用场地或改为街道家具')
    }
    // 3 压草：非景观件落在草坪内 —— 注意「路面/广场画在草坪之上」是数据层叠方式，
    //    中心落在任何硬质面上就不算压草（否则整个东区都会被判压草）
    const onHard = areas.some((a) => inRect(a, cx, cy))
    if (!STREET_OK.has(t) && !onHard && lawns.some((poly) => pointInPoly(cx, cy, poly))) {
      add('中', '园区', '室外', '草坪', t, p['名称'], '压草', `中心 (${cx.toFixed(1)}, ${cy.toFixed(1)}) 在草坪内`, '移到硬质铺装，或改为景观件')
    }
    // 4 穿建筑
    for (const { bid, box } of boxes) {
      const ox = Math.min(fp.x1, box.xmax) - Math.max(fp.x0, box.xmin)
      const oy = Math.min(fp.y1, box.ymax) - Math.max(fp.y0, box.ymin)
      if (ox > 0 && oy > 0) add('高', '园区', '室外', bid, t, p['名称'], '穿建筑', `与 ${bid} 轮廓重叠 ${(ox * oy).toFixed(2)} m²`, '让开建筑轮廓（含挑檐）')
    }
    // 5 出场地
    if (bounds && (fp.x0 < bounds.x0 - 0.01 || fp.x1 > bounds.x1 + 0.01 || fp.y0 < bounds.y0 - 0.01 || fp.y1 > bounds.y1 + 0.01)) {
      add('中', '园区', '室外', '场地边界', t, p['名称'], '出场地', `足迹 x[${fp.x0.toFixed(1)},${fp.x1.toFixed(1)}] y[${fp.y0.toFixed(1)},${fp.y1.toFixed(1)}]`, '收回场地范围内')
    }
  }
  return { 件数: props.length }
}

function auditSpec(spec) {
  const issues = []
  const add = (sev, 建筑, 楼层, 房间, 类型, 名称, 规则, 详情, 建议) =>
    issues.push({ 严重度: sev, 建筑, 楼层, 房间, 类型, 名称, 规则, 详情, 建议 })

  const winMap = mapWindowsToRooms(spec)
  const park = spec['园区'] || {}
  let stat = { 房间: 0, 摆件: 0, 无尺寸类型: new Set() }

  for (const [bid, b] of Object.entries(park['建筑'] || {})) {
    for (const f of b['楼层'] || []) {
      const fname = f['名称'] || ''
      for (const r of f['房间'] || []) {
        stat.房间++
        const rect = roomRect(r)
        const props = r['摆件'] || []
        const fps = []
        for (const p of props) {
          stat.摆件++
          const fp = footprint(p)
          if (!fp) { stat.无尺寸类型.add(p['类型']); continue }
          fps.push({ p, fp })
        }
        const rname = r['名称'] || ''

        // 规则 1：出界（家具超出房间范围）；挂墙件豁免（其安装面就在墙面，几何必然跨墙）
        for (const { p, fp } of fps) {
          if (WALL_MOUNTED.has(p['类型'])) continue
          const over = Math.max(rect.x0 - fp.x0, fp.x1 - rect.x1, rect.y0 - fp.y0, fp.y1 - rect.y1)
          if (over <= TOL) continue
          // 地毯压边/铺满是常态，降级；其余按高
          add(p['类型'] === '地毯' ? '低' : '高', bid, fname, rname, p['类型'], p['名称'], '出界', `超出房间边界 ${over.toFixed(2)} m`, '挪回房内或缩小尺寸')
        }

        // 规则 2：挂墙件未贴墙
        for (const { p, fp } of fps) {
          if (!['挂画', '壁灯'].includes(p['类型'])) continue
          const nw = nearestWall(rect, fp.cx, fp.cy)
          if (nw.dist > WALL_TOL) add('中', bid, fname, rname, p['类型'], p['名称'], '未贴墙', `离最近墙(${nw.face}) ${nw.dist.toFixed(2)} m`, '挂画/壁灯应贴墙安装')
        }

        // 规则 3：柜类正面朝墙（开门/取物受阻）
        for (const { p, fp } of fps) {
          // 展示柜/扶手椅同样有正面语义（P53 补 FRONT 后才真正生效）：面朝墙就是错的
          if (!['书架', '电视柜', '橱柜', '接待台', '展示柜', '扶手椅'].includes(p['类型'])) continue
          const face = frontFace(p['类型'], p['旋转'])
          if (!face) continue
          const d = wallDist(rect, face, fp.cx, fp.cy)
          if (d < CAB_WALL) add('高', bid, fname, rname, p['类型'], p['名称'], '正面朝墙', `正面(${face})距墙仅 ${d.toFixed(2)} m`, '翻转 180° 或离墙重摆')
        }

        // 规则 4：窗前遮挡（采光）
        const wins = winMap.get(bid + '|' + fname + '|' + rname) || []
        for (const w of wins) {
          let band
          if (w.face === 'S') band = { x0: w.center - w.width / 2 - 0.3, x1: w.center + w.width / 2 + 0.3, y0: rect.y0, y1: rect.y0 + WIN_BAND }
          else if (w.face === 'N') band = { x0: w.center - w.width / 2 - 0.3, x1: w.center + w.width / 2 + 0.3, y0: rect.y1 - WIN_BAND, y1: rect.y1 }
          else if (w.face === 'W') band = { x0: rect.x0, x1: rect.x0 + WIN_BAND, y0: w.center - w.width / 2 - 0.3, y1: w.center + w.width / 2 + 0.3 }
          else band = { x0: rect.x1 - WIN_BAND, x1: rect.x1, y0: w.center - w.width / 2 - 0.3, y1: w.center + w.width / 2 + 0.3 }
          for (const { p, fp } of fps) {
            if (fp.h < TALL) continue
            if (p['类型'] === '地毯') continue
            // 只有「体量大」的件才真挡光：落地灯/台灯细高但基本不挡，别当缺陷报
            if (Math.max(fp.w, fp.d) < 0.8) continue
            const ov = overlapArea(fp, band)
            if (ov > 0.05) add('中', bid, fname, rname, p['类型'], p['名称'], '窗前遮挡', `${w.face} 立面窗前 ${WIN_BAND}m 带内（高 ${fp.h.toFixed(2)} m）`, '移到窗侧或换矮家具，保住采光')
          }
        }

        // 规则 6：动线受阻（门→对面墙的通行带被家具占用）
        const door = doorOf(r, f['房间'] || [])
        const band = circulationBand(rect, door)
        {
          let worst = null
          for (const { p, fp } of fps) {
            if (p['类型'] === '地毯') continue
            if (WALL_MOUNTED.has(p['类型'])) continue // 上墙件（挂画/壁灯）在头顶高度，不挡通行
            // 靠墙摆放的家具不算挡道（人从中间走）；只有落在房间中部的实体才计
            const toWall = Math.min(fp.x0 - rect.x0, rect.x1 - fp.x1, fp.y0 - rect.y0, rect.y1 - fp.y1)
            // 通行带的「终点」是对面墙：贴在那面墙上的件是目的地（书架/柜），不是路障
            const farWall = { S: 'N', N: 'S', W: 'E', E: 'W' }[door.side]
            const toFar = farWall === 'S' ? fp.y0 - rect.y0 : farWall === 'N' ? rect.y1 - fp.y1
              : farWall === 'W' ? fp.x0 - rect.x0 : rect.x1 - fp.x1
            if (toWall < 0.35 || toFar < 0.35) continue
            const ov = overlapArea(fp, band)
            if (ov <= 0.02) continue
            // 通行带内被占的横向净宽：按带宽减去占用段
            const laneLo = (door.side === 'N' || door.side === 'S') ? band.x0 : band.y0
            const laneHi = (door.side === 'N' || door.side === 'S') ? band.x1 : band.y1
            const lo = (door.side === 'N' || door.side === 'S') ? fp.x0 : fp.y0
            const hi = (door.side === 'N' || door.side === 'S') ? fp.x1 : fp.y1
            const free = Math.max(lo - laneLo, laneHi - hi, 0)
            if (!worst || free < worst.free) worst = { p, free, h: fp.h }
          }
          if (worst && worst.free < 0.9) {
            // 高度分级：矮件（茶几/地毯级）可绕行，只记信息；高家具才算真挡道
            const h = worst.h || 0
            const sev = h < 0.7 ? '低' : (worst.free < 0.6 ? '高' : '中')
            add(sev, bid, fname, rname, worst.p['类型'], worst.p['名称'], '动线受阻',
              `门(${door.side})→对面墙通行带宽 ${band.w.toFixed(2)}m，${worst.p['名称']} 占用后仅剩 ${worst.free.toFixed(2)}m`,
              '移到门轴线两侧，或把通道净宽留到 ≥0.9m')
          }
        }

        // 规则 7：窗墙比（信息项，只报异常）
        {
          const wins = winMap.get(bid + '|' + fname + '|' + rname) || []
          if (wins.length) {
            const floorH = Number(f['层高_m']) || 3
            const byFace = new Map()
            for (const w of wins) byFace.set(w.face, (byFace.get(w.face) || 0) + w.width * w.height)
            for (const [face, area] of byFace) {
              const len = (face === 'N' || face === 'S') ? (rect.x1 - rect.x0) : (rect.y1 - rect.y0)
              const wwr = area / (len * floorH)
              if (wwr < 0.10 || wwr > 0.60) {
                add('低', bid, fname, rname, '窗墙比', `${face} 立面`, '窗墙比',
                  `${(wwr * 100).toFixed(0)}%（洞口 ${area.toFixed(1)}m² / 立面 ${(len * floorH).toFixed(1)}m²）`,
                  wwr < 0.10 ? '采光偏弱，可考虑加窗或浅色化' : '采光强，注意家具与屏幕反光')
              }
            }
          }
        }

        // 规则 5：重叠（地毯/挂画作底或贴墙，豁免）
        for (let i = 0; i < fps.length; i++) {
          for (let j = i + 1; j < fps.length; j++) {
            const A = fps[i], B = fps[j]
            if (A.p['类型'] === '地毯' || B.p['类型'] === '地毯') continue
            if (['挂画', '壁灯'].includes(A.p['类型']) || ['挂画', '壁灯'].includes(B.p['类型'])) continue
            // 不同基面（台灯在桌面、挂画在 1.4m）不是平面冲突
            if (Math.abs((Number(A.p['位置'][2]) || 0) - (Number(B.p['位置'][2]) || 0)) > 0.3) continue
            const ov = overlapArea(A.fp, B.fp)
            if (ov <= OVERLAP_MIN) continue
            const designed = DESIGN_ADJACENT.has(pairKey(A.p['类型'], B.p['类型']))
            add(designed ? '低' : '高', bid, fname, rname, A.p['类型'] + '×' + B.p['类型'], A.p['名称'] + ' / ' + B.p['名称'],
              designed ? '相邻(设计)' : '重叠', `重叠 ${ov.toFixed(2)} m²`,
              designed ? '设计邻接件，确认无穿插即可' : '拉开间距或换小件')
          }
        }
      }
    }
  }
  // 户外规则（园区级摆件）——与室内同一套判定口径
  const parkStat = auditPark(spec, add, SIZES)
  return { issues, stat: { 房间: stat.房间, 摆件: stat.摆件, 园区摆件: parkStat.件数 || 0, 无尺寸类型: [...stat.无尺寸类型] } }
}

const AUDIT_COLUMNS = ['严重度', '建筑', '楼层', '房间', '类型', '名称', '规则', '详情', '建议']

function toCSV(rows, columns) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  return [columns.map(esc).join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))].join('\r\n') + '\r\n'
}

export { auditSpec, toCSV, AUDIT_COLUMNS, setSizes }

// ---------------- node CLI ----------------
const isNodeCli =
  typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined' &&
  !!process.argv?.[1] && process.argv[1].endsWith('audit.mjs')

if (isNodeCli) {
  const argv = process.argv.slice(2)
  const input = argv.find((a) => !a.startsWith('-'))
  if (!input) { console.error('用法: node tools/audit.mjs <园区规格.json> [--out 目录] [--min 高|中|低]'); process.exit(2) }
  const outIdx = argv.indexOf('--out')
  const outDir = outIdx >= 0 ? argv[outIdx + 1] : '导出'
  const minIdx = argv.indexOf('--min')
  const minSev = minIdx >= 0 ? argv[minIdx + 1] : '低'
  const rank = { 高: 3, 中: 2, 低: 1 }
  const HERE = dn(fileURLToPath(import.meta.url))
  const spec = JSON.parse(readFileSync(input, 'utf8'))
  setSizes(JSON.parse(readFileSync(resolve(HERE, 'prop_sizes.json'), 'utf8')).尺寸)
  const { issues, stat } = auditSpec(spec)
  const rows = issues
    .filter((i) => rank[i.严重度] >= rank[minSev])
    .sort((a, b) => rank[b.严重度] - rank[a.严重度])
  mkdirSync(outDir, { recursive: true })
  writeFileSync(resolve(outDir, '04-陈设体检.csv'), '\ufeff' + toCSV(rows, AUDIT_COLUMNS), 'utf8')
  // 人读摘要：按规则分组 + 严重度分布 + 例证（供「先看报告再决定修不修」）
  {
    const groups = new Map()
    for (const i of rows) { if (!groups.has(i.规则)) groups.set(i.规则, []); groups.get(i.规则).push(i) }
    const lines = ['# 陈设体检摘要', '', `房间 ${stat.房间} 间 · 摆件 ${stat.摆件} 件 · 问题 **${rows.length}** 条`, '']
    for (const [rule, list] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const sev = { 高: 0, 中: 0, 低: 0 }; for (const i of list) sev[i.严重度]++
      lines.push(`## ${rule}（${list.length} 条：高 ${sev.高} / 中 ${sev.中} / 低 ${sev.低}）`, '')
      lines.push('| 位置 | 类型 | 详情 |', '|---|---|---|')
      for (const i of list.slice(0, 8)) lines.push(`| ${i.建筑} ${i.楼层} ${i.房间} | ${i.类型} | ${i.详情} |`)
      if (list.length > 8) lines.push(`| … | | 其余 ${list.length - 8} 条见 CSV |`)
      lines.push('')
    }
    writeFileSync(resolve(outDir, '体检摘要.md'), lines.join('\n'), 'utf8')
  }

  const byRule = new Map()
  for (const i of rows) byRule.set(i.规则, (byRule.get(i.规则) || 0) + 1)
  const bySev = { 高: 0, 中: 0, 低: 0 }
  for (const i of rows) bySev[i.严重度]++
  console.log(`[体检] ${stat.房间} 间 / ${stat.摆件} 件 → 问题 ${rows.length} 条（高 ${bySev.高} · 中 ${bySev.中} · 低 ${bySev.低}）`)
  console.log('[体检] 按规则:', [...byRule.entries()].map(([k, v]) => `${k} ${v}`).join(' · ') || '无')
  if (stat.无尺寸类型.length) console.log('[体检] ⚠ 无尺寸数据、已跳过的类型:', stat.无尺寸类型.join('、'))
  console.log('[体检] 已写入 ' + resolve(outDir, '04-陈设体检.csv'))
}
