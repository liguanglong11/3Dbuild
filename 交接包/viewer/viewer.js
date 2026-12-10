/* 维纳乐园 · 园区规格离线渲染器
 * 纯本地单文件运行：不联网、不依赖任何服务或 AI。
 * 几何规则与 Edit3D 项目（vena-park）一致：
 * 规格坐标 X东/Y北/Z上 → Three X东/Y上/Z=-y（z 南正北负）。
 * 全局依赖：window.THREE（由构建脚本内联注入）。 */
(function () {
'use strict'
const T0 = performance.now()
const $ = (id) => document.getElementById(id)
const WALL_T = 0.24

/* ---------------- 基础几何 ---------------- */
function signedArea(poly) {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length]
    a += x0 * y1 - x1 * y0
  }
  return a / 2
}
function ensureCCW(poly) { return signedArea(poly) >= 0 ? poly.slice() : poly.slice().reverse() }

// 规格多边形竖直挤出成板（顶 y1 底 y0）
function extrudePolygon(polySpec, y0, y1) {
  const shape = new THREE.Shape(ensureCCW(polySpec).map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false })
  g.rotateX(-Math.PI / 2) // (x,y,z) -> (x,z,-y)
  g.translate(0, y0, 0)
  return g
}

// 带洞口墙板：局部 x 沿边，y 绝对标高，z=0 外墙面，厚度向 -z
function wallPanelGeometry(length, y0, topStart, topEnd, holes, thickness = WALL_T) {
  const shape = new THREE.Shape()
  shape.moveTo(0, y0); shape.lineTo(length, y0)
  shape.lineTo(length, topEnd); shape.lineTo(0, topStart); shape.closePath()
  const ymin = Math.min(y0, topStart, topEnd), ymax = Math.max(topStart, topEnd)
  for (const h of holes) {
    const cx0 = Math.max(h.x - h.w / 2, 0), cx1 = Math.min(h.x + h.w / 2, length)
    const cy0 = Math.max(h.y, ymin), cy1 = Math.min(h.y + h.h, ymax)
    if (cx1 - cx0 < 0.01 || cy1 - cy0 < 0.01) continue
    const p = new THREE.Path()
    p.moveTo(cx0, cy0); p.lineTo(cx1, cy0); p.lineTo(cx1, cy1); p.lineTo(cx0, cy1); p.closePath()
    shape.holes.push(p)
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false })
  g.translate(0, 0, -thickness)
  return g
}

// 门窗框环：外环 (w+2f)×(h+2f) 内孔 w×h，厚 0.05，中心原点
function frameRingGeometry(w, h, f, depth = 0.05) {
  const shape = new THREE.Shape()
  const W = w + 2 * f, H = h + 2 * f
  shape.moveTo(-W / 2, -H / 2); shape.lineTo(W / 2, -H / 2)
  shape.lineTo(W / 2, H / 2); shape.lineTo(-W / 2, H / 2); shape.closePath()
  const hole = new THREE.Path()
  hole.moveTo(-w / 2, -h / 2); hole.lineTo(w / 2, -h / 2)
  hole.lineTo(w / 2, h / 2); hole.lineTo(-w / 2, h / 2); hole.closePath()
  shape.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
  g.translate(0, 0, -depth / 2)
  return g
}

// 双坡屋面：两片坡板 + 脊帽封条；axis 'X' 脊沿东西，'Y' 脊沿南北
function gableRoofGeometry({ xmin, ymin, xmax, ymax, eave, ridge, axis, overhang: o, thickness: t }) {
  const parts = []
  const rise = ridge - eave
  if (axis === 'X') {
    const cx = (xmin + xmax) / 2, zmid = -(ymin + ymax) / 2, run = (ymax - ymin) / 2 + o
    const L = Math.hypot(run, rise), alpha = Math.atan2(rise, run)
    for (const s of [1, -1]) {
      const g = new THREE.BoxGeometry((xmax - xmin) + 2 * o, t, L)
      g.rotateX(s * alpha)
      const off = new THREE.Vector3(0, t / 2, 0).applyEuler(new THREE.Euler(s * alpha, 0, 0))
      const mid = new THREE.Vector3(cx, (ridge + eave) / 2, zmid + (s * run) / 2)
      g.translate(mid.x - off.x, mid.y - off.y, mid.z - off.z)
      parts.push(g)
    }
    const cap = new THREE.BoxGeometry((xmax - xmin) + 2 * o + 0.06, 0.09, 0.32)
    cap.translate(cx, ridge + 0.02, zmid)
    parts.push(cap)
  } else {
    const zmid = -(ymin + ymax) / 2, cx = (xmin + xmax) / 2, run = (xmax - xmin) / 2 + o
    const L = Math.hypot(run, rise), alpha = Math.atan2(rise, run)
    for (const s of [1, -1]) {
      const g = new THREE.BoxGeometry(L, t, (ymax - ymin) + 2 * o)
      g.rotateZ(-s * alpha)
      const off = new THREE.Vector3(0, t / 2, 0).applyEuler(new THREE.Euler(0, 0, -s * alpha))
      const mid = new THREE.Vector3(cx + (s * run) / 2, (ridge + eave) / 2, zmid)
      g.translate(mid.x - off.x, mid.y - off.y, mid.z - off.z)
      parts.push(g)
    }
    const cap = new THREE.BoxGeometry(0.32, 0.09, (ymax - ymin) + 2 * o + 0.06)
    cap.translate(cx, ridge + 0.02, zmid)
    parts.push(cap)
  }
  return mergeGeoms(parts)
}

// 山墙三角：axis 'X' 端在东西（end east/west）；axis 'Y' 端在南北（end north/south）
function gableEndGeometry({ xmin, ymin, xmax, ymax, eave, ridge, axis, end }) {
  const shape = new THREE.Shape()
  shape.moveTo(axis === 'X' ? ymin : xmin, eave)
  shape.lineTo(axis === 'X' ? ymax : xmax, eave)
  shape.lineTo((axis === 'X' ? ymin + ymax : xmin + xmax) / 2, ridge)
  shape.closePath()
  const g = new THREE.ExtrudeGeometry(shape, { depth: WALL_T, bevelEnabled: false })
  if (axis === 'X') {
    g.rotateY(Math.PI / 2)
    g.translate(end === 'east' ? xmax - WALL_T : xmin, 0, 0)
  } else {
    g.translate(0, 0, end === 'north' ? -ymax : -(ymin + WALL_T))
  }
  return g
}

// 四坡屋面：非索引 BufferGeometry（两坡面 + 两坡头），屋脊沿长边
function hipRoofGeometry({ xmin, ymin, xmax, ymax, eave, ridge, overhang: o }) {
  const X0 = xmin - o, X1 = xmax + o, Z0 = -(ymax + o), Z1 = -(ymin - o)
  const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2
  const w = X1 - X0, d = Z1 - Z0
  let r0, r1
  if (w >= d) { const rl = Math.max(0.01, ((xmax - xmin) - (ymax - ymin)) / 2); r0 = [cx - rl, cz]; r1 = [cx + rl, cz] }
  else { const rl = Math.max(0.01, ((ymax - ymin) - (xmax - xmin)) / 2); r0 = [cx, cz - rl]; r1 = [cx, cz + rl] }
  const P = (x, y, z) => [x, y, z]
  const quads = [
    [P(X0, eave, Z1), P(X1, eave, Z1), P(r1[0], ridge, r1[1]), P(r0[0], ridge, r0[1])], // 南坡
    [P(X1, eave, Z0), P(X0, eave, Z0), P(r0[0], ridge, r0[1]), P(r1[0], ridge, r1[1])], // 北坡
  ]
  const tris = [
    [P(X1, eave, Z1), P(X1, eave, Z0), P(r1[0], ridge, r1[1])], // 东坡头
    [P(X0, eave, Z0), P(X0, eave, Z1), P(r0[0], ridge, r0[1])], // 西坡头
  ]
  const pos = []
  for (const q of quads) { pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]) }
  for (const t of tris) { pos.push(...t[0], ...t[1], ...t[2]) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

// 单坡屋面（D：东高西低）
function shedRoofGeometry({ xmin, ymin, xmax, ymax, eaveHigh, eaveLow, overhang: o, thickness: t }) {
  const run = (xmax - xmin) + 2 * o, rise = eaveHigh - eaveLow
  const L = Math.hypot(run, rise), alpha = Math.atan2(rise, run)
  const g = new THREE.BoxGeometry(L, t, (ymax - ymin) + 2 * o)
  g.rotateZ(Math.PI + alpha)
  const off = new THREE.Vector3(0, t / 2, 0).applyEuler(new THREE.Euler(0, 0, Math.PI + alpha))
  const mid = new THREE.Vector3((xmin + xmax) / 2, (eaveHigh + eaveLow) / 2, -(ymin + ymax) / 2)
  g.translate(mid.x - off.x, mid.y - off.y, mid.z - off.z)
  return g
}

// 平屋顶 / 集装箱顶
function flatRoofGeometry({ xmin, ymin, xmax, ymax, topY, thickness: t, overhang: o }) {
  const g = new THREE.BoxGeometry((xmax - xmin) + 2 * o, t, (ymax - ymin) + 2 * o)
  g.translate((xmin + xmax) / 2, topY - t / 2, -(ymin + ymax) / 2)
  return g
}

// 手工合并：全部转非索引，补齐 uv，拼接 position/normal/uv
function mergeGeoms(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g))
  let total = 0
  for (const g of parts) total += g.attributes.position.count
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2)
  let o3 = 0, o2 = 0
  for (const g of parts) {
    const n = g.attributes.position.count
    pos.set(g.attributes.position.array, o3)
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o3)
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o2)
    o3 += n * 3; o2 += n * 2
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return out
}
function mergeToMesh(list, material) {
  if (!list.length) return null
  const mesh = new THREE.Mesh(mergeGeoms(list), material)
  mesh.castShadow = true; mesh.receiveShadow = true
  return mesh
}

/* ---------------- 立面定位表 ---------------- */
const FACADES = {
  'A|北': [{ s0: 0, s1: 77.4354, from: [26.8386, -38.4742], to: [-50.5968, -38.4742] }],
  'C|南': [
    { s0: 0, s1: 18.2014, from: [-30.0296, 56.417], to: [-11.8282, 56.417] },
    { s0: 18.2014, s1: 34.4031, from: [-11.8282, 55.0957], to: [4.3735, 55.0957] },
    { s0: 34.4031, s1: 55.3498, from: [4.3735, 56.417], to: [25.3203, 56.417] },
  ],
  'B|东': [{ s0: 0, s1: 31.7767, from: [-33.523, 24.6403], to: [-33.523, 56.417] }],
  'B|南': [{ s0: 0, s1: 14.8, from: [-48.323, 24.6403], to: [-33.523, 24.6403] }],
  'B1|南': [{ s0: 0, s1: 16.4675, from: [-46.4971, 56.417], to: [-30.0296, 56.417] }],
  'B1|东': [{ s0: 0, s1: 9.7978, from: [-30.0296, 56.417], to: [-30.0296, 66.2148] }],
  'C1|南': [{ s0: 0, s1: 3.1045, from: [25.3203, 56.417], to: [28.4248, 56.417] }],
  'D|东': [{ s0: 0, s1: 36.1491, from: [-47.1936, -30.876], to: [-47.1936, 5.2731] }],
  'E1|北': [{ s0: 0, s1: 6.1851, from: [10.9815, -26.8288], to: [17.1666, -26.8288] }],
  'E2|北': [{ s0: 0, s1: 6.1851, from: [19.8299, -26.8288], to: [26.015, -26.8288] }],
  'F|西': [{ s0: 0, s1: 15.1636, from: [22.4323, 24.3666], to: [22.4323, 9.203] }],
}
/* 自动立面表：把建筑轮廓按朝向分到 南/北/东/西，同一朝向的多条墙按投影拼成 s 轴。
 * 砚坪乐这类没有手写立面定位表的建筑（Z06…）靠它定位门窗。 */
const AUTO_FACADE_CACHE = new Map()
function autoFacadeTable(id, poly) {
  const key = id + '|' + poly.length + '|' + poly[0].join(',')
  if (AUTO_FACADE_CACHE.has(key)) return AUTO_FACADE_CACHE.get(key)
  const ccw = ensureCCW(poly)
  const buckets = { '南': [], '北': [], '东': [], '西': [] }
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], b = ccw[(i + 1) % ccw.length]
    const d = [b[0] - a[0], b[1] - a[1]]
    const L = Math.hypot(d[0], d[1])
    if (L < 1.0) continue
    const n = [d[1] / L, -d[0] / L]        // CCW 外法向
    let face
    if (Math.abs(n[1]) >= Math.abs(n[0])) face = n[1] < 0 ? '南' : '北'
    else face = n[0] > 0 ? '东' : '西'
    buckets[face].push({ a, b, L, n })
  }
  const table = {}
  for (const face of Object.keys(buckets)) {
    const segs = buckets[face]
    if (!segs.length) continue
    // 沿该立面的走向排序：南北向按 x，东西向按 y
    const alongX = face === '南' || face === '北'
    segs.sort((p, q) => (alongX ? Math.min(p.a[0], p.b[0]) - Math.min(q.a[0], q.b[0])
                                 : Math.min(p.a[1], p.b[1]) - Math.min(q.a[1], q.b[1])))
    let acc = 0
    table[face] = segs.map((sg) => {
      const from = [...sg.a], to = [...sg.b]
      const o = { s0: acc, s1: acc + sg.L, from, to }
      acc += sg.L
      return o
    })
  }
  AUTO_FACADE_CACHE.set(key, table)
  return table
}
function facadePoint(bid, facade, s) {
  const segs = FACADES[`${bid}|${facade}`]
  if (!segs) return null
  for (const seg of segs) {
    if (s >= seg.s0 - 1e-6 && s <= seg.s1 + 1e-6) {
      const t = Math.min(1, Math.max(0, (s - seg.s0) / (seg.s1 - seg.s0)))
      return [seg.from[0] + (seg.to[0] - seg.from[0]) * t, seg.from[1] + (seg.to[1] - seg.from[1]) * t]
    }
  }
  return null
}

/* ---------------- 单栋建筑 ---------------- */
function buildBuilding(id, spec, M) {
  const b = specB(spec)[id]
  const poly = ensureCCW(b.轮廓多边形_m)
  const bb = b.包围盒_m
  // 外立面构造若写明波纹/铁皮/彩钢，则该栋外墙用波纹铁皮材质（按栋克隆，不影响其它栋）
  const corrSuffix = (() => {
    const t = String(b['外立面构造'] || '')
    return /波纹|铁皮|彩钢/.test(t) ? '@corr' : ''
  })()
  const matKeyFor = (key) => {
    if (!corrSuffix) return key
    const k = key + corrSuffix
    if (!M[k] && M[key]) {
      const m2 = M[key].clone()
      const rep = [1.6, 2.0]
      m2.map = proceduralTexture('tex.corrugated', { 重复: rep })
      m2.normalMap = derivedTexture('tex.corrugated', 'normal', rep)
      m2.roughnessMap = derivedTexture('tex.corrugated', 'rough', rep)
      if (m2.normalMap) m2.normalScale.set(0.6, 0.6)
      m2.color.set(0xffffff); m2.roughness = 1.0
      m2.name = (M[key].name || key) + '·波纹'
      M[k] = m2
    }
    return M[k] ? k : key
  }
  const wallMat = matKeyFor(b.墙身材质)
  // 屋面按栋色差：真实瓦面同一园区里不会完全同色。按栋 id 做确定性微调（±6% 明度、±2% 色相）
  const roofKeyTinted = (() => {
    let h = 0
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xffff
    const k = 1 + ((h % 13) - 6) * 0.01          // 0.94 ~ 1.06
    const key = 'roof@' + id
    if (!M[key] && M['roof']) {
      const m2 = M['roof'].clone()
      const base = new THREE.Color(M['roof'].color.getHex())
      m2.color.copy(base).multiplyScalar(k)
      const hsl = {}; m2.color.getHSL(hsl)
      m2.color.setHSL((hsl.h + ((h % 7) - 3) * 0.004 + 1) % 1, hsl.s, hsl.l)
      m2.name = '屋面·' + id
      M[key] = m2
    }
    return M[key] ? key : 'roof'
  })()
  const yBase = b.墙底标高_m - 0.05
  const split = b.顶部浅色墙带起点标高_m ?? null
  // 建模规则里的数值（读数据；缺省沿用历史硬编码值，保证老规格行为不变）
  const RULES = (spec['全局建模规则']) || {}
  const slabT = Number.isFinite(Number(RULES['楼板厚_m'])) ? Number(RULES['楼板厚_m']) : 0.08
  const glassInset = (() => {
    const v = RULES['玻璃做法']
    const m = typeof v === 'string' ? v.match(/内凹[^0-9]*([\d.]+)/) : null
    return m ? Number(m[1]) : 0.055
  })()
  const eave = b.檐口标高_m
  const shed = b.屋面.形式 === 'shed'
  const topAt = shed
    ? (p) => b.西侧檐口标高_m + (eave - b.西侧檐口标高_m) * (p[0] - bb.xmin) / (bb.xmax - bb.xmin)
    : () => eave
  const buckets = {}
  const put = (key, g) => { (buckets[key] = buckets[key] || []).push(g) }
  // 按楼层分桶：外墙/门窗归到所在层，炸散时每层带着自己的外墙走
  const floorBuckets = new Map()
  const putAt = (fi, key, g) => {
    if (!floorBuckets.has(fi)) floorBuckets.set(fi, {})
    const m2 = floorBuckets.get(fi)
    ;(m2[key] = m2[key] || []).push(g)
  }

  const edges = []
  for (let i = 0; i < poly.length; i++) {
    const p0 = poly[i], p1 = poly[(i + 1) % poly.length]
    const d = [p1[0] - p0[0], p1[1] - p0[1]]
    edges.push({ p0, p1, d, L: Math.hypot(d[0], d[1]), holes: [] })
  }
  const openings = []
  let missed = 0
  const autoTable = autoFacadeTable(id, poly)
  for (const r of (spec.门窗 && spec.门窗.记录) || []) {
    if (r.建筑 !== id) continue
    let pt = facadePoint(id, r.立面, r.水平定位_m)
    if (!pt && autoTable[r.立面]) {   // 无手写立面表 → 用自动分段
      const segs = autoTable[r.立面]
      const s0 = Number(r.水平定位_m)
      for (const sg of segs) {
        if (s0 >= sg.s0 - 1e-6 && s0 <= sg.s1 + 1e-6) {
          const t = Math.min(1, Math.max(0, (s0 - sg.s0) / (sg.s1 - sg.s0)))
          pt = [sg.from[0] + (sg.to[0] - sg.from[0]) * t, sg.from[1] + (sg.to[1] - sg.from[1]) * t]
          break
        }
      }
    }
    if (!pt) { missed++; continue }
    let best = null, bestDist = 0.03
    for (const e of edges) {
      const t = ((pt[0] - e.p0[0]) * e.d[0] + (pt[1] - e.p0[1]) * e.d[1]) / (e.L * e.L)
      if (t < -0.001 || t > 1.001) continue
      const dist = Math.hypot(pt[0] - (e.p0[0] + e.d[0] * t), pt[1] - (e.p0[1] + e.d[1] * t))
      if (dist < bestDist) { bestDist = dist; best = { e, t: Math.min(1, Math.max(0, t)) } }
    }
    if (!best) { missed++; continue }
    const hole = { x: best.t * best.e.L, y: r.洞口底相对道路标高_m, w: r.洞口宽_m, h: r.洞口高_m }
    best.e.holes.push(hole)
    openings.push({ e: best.e, hole, r })
  }
  if (missed) console.warn(`[${id}] ${missed} 条洞口记录未能定位`)

  const shellFloors = floorsOf(b)
  for (const e of edges) {
    const n = { x: e.d[1] / e.L, z: e.d[0] / e.L }
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(n.x, n.z))
    m.setPosition(e.p0[0], 0, -e.p0[1])
    const eaveTop = Math.min(topAt(e.p0), topAt(e.p1))
    for (let fi = 0; fi < shellFloors.length; fi++) {
      const f = shellFloors[fi]
      const yb = Math.max(yBase, f['底标高_m'])
      const yt = Math.min(eaveTop, f['底标高_m'] + f['层高_m'])
      if (yt - yb < 0.05) continue
      const ov = f['外墙'] || {}
      const matLo = matKeyFor(ov['材质'] || wallMat)
      const matHi = matKeyFor(ov['材质'] || (split != null ? 'top' : wallMat))
      const segs = (split != null && split > yb + 0.05 && split < yt - 0.05)
        ? [[yb, split, matLo], [split, yt, matHi]]
        : [[yb, yt, (split != null && yb >= split - 0.05) ? matHi : matLo]]
      for (const [a, b2, mat] of segs) {
        const bandHoles = e.holes.filter((h) => h.y + h.h > a + 0.02 && h.y < b2 - 0.02)
        const g = wallPanelGeometry(e.L, a, b2, b2, bandHoles)
        g.applyMatrix4(m); putAt(fi, mat, g)
      }
    }
  }

  for (const { e, hole, r } of openings) {
    const t = hole.x / e.L
    const px = e.p0[0] + e.d[0] * t, py = e.p0[1] + e.d[1] * t
    const n = { x: e.d[1] / e.L, z: e.d[0] / e.L }
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(n.x, n.z))
    m.setPosition(px, 0, -py)
    const fiOf = shellFloors.findIndex((f) => hole.y >= f['底标高_m'] - 0.01 && hole.y < f['底标高_m'] + f['层高_m'])
    const add = (key, g) => { g.applyMatrix4(m); putAt(fiOf >= 0 ? fiOf : shellFloors.length - 1, key, g) }
    // 构件名可能缺失（不同项目导出的门窗记录字段不同）→ 用 构件|类型|洞口形式 兜底，绝不抛异常
    const compName = String(r['构件'] || r['类型'] || r['洞口形式'] || '')
    const isDoor = compName.includes('门')
    const frameKey = id === 'D' || id === 'E1' || id === 'E2' ? 'dark_frame' : 'frame'
    let leafKey = compName.includes('木') ? 'wood' : compName.includes('玻璃') ? 'glass' : 'door'
    if (!isDoor) { // 窗：确定性决定亮/暗（无随机源，同数据必得同结果）
      let hsh = 0
      const sig = `${id}|${r.立面}|${r.水平定位_m}`
      for (let i = 0; i < sig.length; i++) hsh = (hsh * 31 + sig.charCodeAt(i)) % 100000
      const pick = hsh % 10
      leafKey = pick < 3 ? 'win_dim' : pick < 5 ? 'win_mid' : pick < 9 ? 'win_lit' : 'win_warm'
    }
    const { w, h } = hole, sill = hole.y
    const leaf = new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.03)
    leaf.translate(0, sill + h / 2, -glassInset); add(leafKey, leaf)
    const frW = Number(r['窗框宽_m'] ?? (w >= 3 ? 0.085 : 0.065))
    const fr = frameRingGeometry(w, h, frW)
    fr.translate(0, sill + h / 2, 0); add(frameKey, fr)
    // 窗套/门套：在框外再来一圈 9cm 宽的套线，凸出墙面 4cm —— 让洞口有"厚度"，不再是墙上一个平洞
    const caseW = Number(r['窗套宽_m'] ?? b['窗套宽_m'] ?? 0.09)   // 可按栋/按窗配置（Z06 用细窗套）
    const casing = frameRingGeometry(w + 2 * frW, h + 2 * frW, caseW, 0.075)
    casing.translate(0, sill + h / 2, 0.02)
    add(isDoor ? 'wood' : 'frame', casing)
    // 过梁：门窗表里 过梁=有 时，洞口上方加一道混凝土梁（数据来自 门窗表_修.csv 回填）
    if (r['过梁']) {
      const wallT = Number.isFinite(Number(RULES['墙厚_m'])) ? Number(RULES['墙厚_m']) : 0.24
      const lt = 0.2, ltOver = 0.3
      const lg = new THREE.BoxGeometry(w + ltOver, lt, wallT + 0.02)
      lg.translate(0, sill + h + lt / 2, 0)
      add('concrete', lg)
    }
    if (isDoor && b['门雨棚'] !== false) {
      // 入口雨棚：门洞上方悬挑板（外挑 1.5m）+ 两侧支座 + 檐口小方。
      // 门的定位信息在门窗记录里就有，不需要额外数据字段。
      const cw = w + 1.4, cd = 1.5, ct = 0.12
      const cy = sill + h + 0.35
      const slab = new THREE.BoxGeometry(cw, ct, cd)
      slab.translate(0, cy, cd / 2) // 局部 +z 为室外方向
      add('concrete', slab)
      const lip = new THREE.BoxGeometry(cw + 0.06, 0.16, 0.08)
      lip.translate(0, cy - 0.02, cd - 0.04)
      add('dark_frame', lip)
      for (const sgn of [-1, 1]) { // 两侧斜撑（简化为竖板）
        const br = new THREE.BoxGeometry(0.08, 0.42, 0.9)
        br.translate(sgn * (w / 2 + 0.12), cy - 0.3, 0.45)
        add('dark_frame', br)
      }
    }
    if (!isDoor) {
      const s = new THREE.BoxGeometry(w + 0.12, 0.05, 0.14)
      s.translate(0, sill - 0.025, 0.03); add('concrete', s)
    }
    if (h >= 1.6) {
      const bar = new THREE.BoxGeometry(w, 0.05, 0.04)
      bar.translate(0, sill + h - 0.45, 0); add(frameKey, bar)
    }
    if (isDoor && compName.includes('双扇')) {
      const mu = new THREE.BoxGeometry(0.06, h - 0.02, 0.04)
      mu.translate(0, sill + h / 2, -0.04); add(frameKey, mu)
    }
    if (compName.includes('带护栏')) {
      for (let i = 1; i <= 3; i++) {
        const bar = new THREE.BoxGeometry(w, 0.04, 0.03)
        bar.translate(0, sill + (h * i) / 4, 0.08); add('dark_frame', bar)
      }
    }
  }

  // 楼板改为按「楼层」逐层生成（见下方 group 组装处），此处不再使用 楼板标高_m 批量生成

  const roof = b.屋面
  const o = roof.挑檐_m
  const rt = roof.屋面板厚_m != null ? roof.屋面板厚_m : (roof.板厚_m != null ? roof.板厚_m : 0.16)
  switch (roof.形式) {
    case 'gable': {
      const axis = b.屋脊走向
      put(roofKeyTinted, gableRoofGeometry({ ...bb, eave, ridge: b.屋脊标高_m, axis, overhang: o, thickness: rt }))
      const endMat = matKeyFor(split != null ? 'top' : wallMat)
      for (const end of axis === 'X' ? ['east', 'west'] : ['north', 'south']) {
        put(endMat, gableEndGeometry({ ...bb, eave, ridge: b.屋脊标高_m, axis, end }))
      }
      break
    }
    case 'hip':
      put(roofKeyTinted, hipRoofGeometry({ ...bb, eave, ridge: b.屋脊标高_m, overhang: o }))
      break
    case 'hip_c': {
      // 四坡 + 南凸出（C 专用）：全部从规格推导，不再硬编码坐标。
      // 凸出深度取 建筑.南凸出_m；凸出的 x 范围取轮廓上与 bbox.ymin 同高的那两个点；
      // 凸出顶标高取 南凸出_m.凸出顶标高_m（缺省 = 檐口）。
      const pc = b['南凸出_m'] || {}
      const depth = Number.isFinite(Number(pc['凸出深度'])) ? Number(pc['凸出深度']) : 1.3214
      const pcTop = Number.isFinite(Number(pc['凸出顶标高_m'])) ? Number(pc['凸出顶标高_m']) : eave
      const main = { xmin: bb.xmin, ymin: bb.ymin + depth, xmax: bb.xmax, ymax: bb.ymax }
      put(roofKeyTinted, hipRoofGeometry({ ...main, eave, ridge: b.屋脊标高_m, overhang: o }))
      const lowX = poly.filter(([x, y]) => Math.abs(y - bb.ymin) < 1e-3).map((q) => q[0])
      const px0 = lowX.length ? Math.min(...lowX) : (bb.xmin + bb.xmax) / 2 - 8
      const px1 = lowX.length ? Math.max(...lowX) : (bb.xmin + bb.xmax) / 2 + 8
      const wdt = (px1 - px0) + 2 * o
      const zHigh = -(main.ymin), zLow = -(bb.ymin - o)
      const rise = pcTop - eave, run = Math.abs(zLow - zHigh)
      const Lp = Math.hypot(run, rise), alpha = Math.atan2(rise, run)
      const g = new THREE.BoxGeometry(wdt, rt, Lp)
      g.rotateX(alpha)
      const off = new THREE.Vector3(0, rt / 2, 0).applyEuler(new THREE.Euler(alpha, 0, 0))
      const mid = new THREE.Vector3((px0 + px1) / 2, (pcTop + eave) / 2, (zHigh + zLow) / 2)
      g.translate(mid.x - off.x, mid.y - off.y, mid.z - off.z)
      put(roofKeyTinted, g)
      const fl = new THREE.BoxGeometry(wdt, 0.5, 0.06)
      fl.translate((px0 + px1) / 2, pcTop - 0.25, zHigh)
      put(roofKeyTinted, fl)
      break
    }
    case 'shed':
      put(roofKeyTinted, shedRoofGeometry({ ...bb, eaveHigh: eave, eaveLow: b.西侧檐口标高_m, overhang: o, thickness: rt }))
      break
    case 'flat':
      put('flat', flatRoofGeometry({ ...bb, topY: eave + 0.025, thickness: rt, overhang: o }))
      break
    case 'container':
      put('container_roof', flatRoofGeometry({ ...bb, topY: eave + 0.06, thickness: 0.06, overhang: o }))
      break
  }

  // 勒脚（基座）：建筑底部一圈略外凸的深色带，让体量"落地"，也遮住墙与地面的交接硬边
  // 照片里首层是整面玻璃到地的建筑（Z06）会加 建筑.勒脚=false 关掉
  if (b['勒脚'] !== false) {
    const poly = b.轮廓多边形_m || []
    const pH = 0.9, pT = 0.05
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length]
      const L = Math.hypot(c[0] - a[0], c[1] - a[1])
      if (L < 0.2) continue
      const ang = Math.atan2(c[1] - a[1], c[0] - a[0])
      const g = new THREE.BoxGeometry(L + 2 * pT, pH, pT * 2)
      g.rotateY(-ang)
      g.translate((a[0] + c[0]) / 2, yBase + pH / 2, -(a[1] + c[1]) / 2)
      put('concrete', g)
    }
  }

  // 结构构件（可选）：规格里有 建筑.结构 才建。数据来自图纸提取的构件清单，
  // 已由 新项目/tools/merge_structure.py 转成场地坐标并按楼层切分（柱跨层会拆成多段）。
  // 楼板不在这里画——渲染器的楼层楼板已由 楼层.底标高/层高 生成，重复会 z-fighting。
  const structMeshes = [] // group 还没创建，先收集，稍后统一挂载
  if (b['结构']) {
    const st = b['结构']
    // 分桶键带「承重/可拆」标记：改造视角要能整桶换色（合并网格无法逐件区分）
    const sBuckets = new Map() // `${floorIdx}|${kind}|${flag}` → { geoms, mat, 可拆, 承重 }
    const addS = (fi, kind, item, g) => {
      const 可拆 = !!item['可拆'], 承重 = !!item['承重']
      const flag = 可拆 ? 'td' : 承重 ? 'ld' : 'n'
      const key = `${fi ?? 0}|${kind}|${flag}`
      if (!sBuckets.has(key)) sBuckets.set(key, {
        geoms: [], 可拆, 承重,
        mat: kind === 'column' ? M.structCol : kind === 'beam' ? M.structBeam : M.structWall,
      })
      sBuckets.get(key).geoms.push(g)
    }
    for (const c of st['柱'] || []) {
      const w = (c['截面_m'] || [0.4, 0.4])[0], d = (c['截面_m'] || [0.4, 0.4])[1]
      const h = Math.max(0.05, (c['顶标高_m'] ?? 0) - (c['底标高_m'] ?? 0))
      const g = new THREE.BoxGeometry(w, h, d)
      g.translate(c['x_m'], (c['底标高_m'] + c['顶标高_m']) / 2, -c['y_m'])
      addS(c['楼层'], 'column', c, g)
    }
    for (const bm of st['梁'] || []) {
      const dx = bm['x2_m'] - bm['x1_m'], dy = bm['y2_m'] - bm['y1_m']
      const len = Math.hypot(dx, dy)
      if (len < 0.05) continue
      const h = Math.max(0.05, bm['顶标高_m'] - bm['底标高_m'])
      const g = new THREE.BoxGeometry(len, h, bm['宽_m'] || 0.3)
      g.rotateY(Math.atan2(dy, dx)) // 世界 z = -y，故旋转角与场地角一致
      g.translate((bm['x1_m'] + bm['x2_m']) / 2, (bm['底标高_m'] + bm['顶标高_m']) / 2, -(bm['y1_m'] + bm['y2_m']) / 2)
      addS(bm['楼层'], 'beam', bm, g)
    }
    for (const w of st['墙'] || []) {
      const dx = w['x2_m'] - w['x1_m'], dy = w['y2_m'] - w['y1_m']
      const len = Math.hypot(dx, dy)
      if (len < 0.05) continue
      const h = Math.max(0.05, w['顶标高_m'] - w['底标高_m'])
      const g = new THREE.BoxGeometry(len, h, w['厚_m'] || 0.24)
      g.rotateY(Math.atan2(dy, dx))
      g.translate((w['x1_m'] + w['x2_m']) / 2, (w['底标高_m'] + w['顶标高_m']) / 2, -(w['y1_m'] + w['y2_m']) / 2)
      addS(w['楼层'], 'wall', w, g)
    }
    for (const [key, bk] of sBuckets) {
      const mesh = mergeToMesh(bk.geoms, bk.mat)
      if (!mesh) continue
      const [fi, kind] = key.split('|')
      mesh.name = `${id} · 结构·${kind} · 第${Number(fi) + 1}层`
      mesh.userData = { buildingId: id, part: 'structure', structKind: kind, floorIdx: Number(fi), 可拆: bk.可拆, 承重: bk.承重 }
      mesh.userData.origMat = bk.mat
      structMeshes.push(mesh)
    }
  }

  // 屋檐收口：封檐板（贴墙外侧的竖板）+ 檐沟（挑出的小凹槽），沿屋面轮廓一圈。
  // 这两件是"体量收口"的常规做法——没有它们，屋面与墙面的交接就是一刀切的硬边。
  {
    // 沿**实际轮廓多边形**逐边收口，不再用包围盒矩形：
    // 建筑平面普遍斜 3.5°，bbox 矩形的四角会甩出墙外 0.6~1 m，看起来就是屋檐伸出一截「突出」。
    const eaveY = roof.形式 === 'shed' ? b.西侧檐口标高_m : eave
    const fH = 0.20, fT = 0.05, gW = 0.13, gD = 0.11
    const cxB = (bb.xmin + bb.xmax) / 2, cyB = (bb.ymin + bb.ymax) / 2
    const poly = Array.isArray(b['轮廓多边形_m']) ? b['轮廓多边形_m'] : null
    const segs = []
    if (poly && poly.length >= 3) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length]
        const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy)
        if (L < 0.4) continue
        let nx = dy / L, ny = -dx / L
        if ((a[0] - cxB) * nx + (a[1] - cyB) * ny < 0) { nx = -nx; ny = -ny } // 法向朝外
        segs.push({ a, c, L, ang: Math.atan2(dy, dx), nx, ny })
      }
    }
    if (!segs.length) { // 没有轮廓多边形：退回 bbox 四边（老数据）
      const ex0 = bb.xmin - o, ex1 = bb.xmax + o, ey0 = bb.ymin - o, ey1 = bb.ymax + o
      segs.push(
        { a: [ex0, ey0], c: [ex1, ey0], L: ex1 - ex0, ang: 0, nx: 0, ny: -1 },
        { a: [ex0, ey1], c: [ex1, ey1], L: ex1 - ex0, ang: 0, nx: 0, ny: 1 },
        { a: [ex0, ey0], c: [ex0, ey1], L: ey1 - ey0, ang: Math.PI / 2, nx: -1, ny: 0 },
        { a: [ex1, ey0], c: [ex1, ey1], L: ey1 - ey0, ang: Math.PI / 2, nx: 1, ny: 0 },
      )
    }
    for (const s2 of segs) {
      const mx = (s2.a[0] + s2.c[0]) / 2 + s2.nx * (fT / 2)
      const my = (s2.a[1] + s2.c[1]) / 2 + s2.ny * (fT / 2)
      // 两端各缩 fT/2，转角处两块封檐板正好对接、不互相穿出
      const fascia = new THREE.BoxGeometry(Math.max(0.2, s2.L - fT), fH, fT)
      fascia.rotateY(s2.ang)
      fascia.translate(mx, eaveY - fH / 2, -my)
      put('concrete', fascia)
      // 檐沟略微外挑、低于封檐板
      const gutter = new THREE.BoxGeometry(Math.max(0.2, s2.L - fT), gW, gD)
      gutter.rotateY(s2.ang)
      gutter.translate(mx + s2.nx * (gD / 2), eaveY - fH - gW / 2 + 0.03, -(my + s2.ny * (gD / 2)))
      put('dark_frame', gutter)
    }
  }

  const group = new THREE.Group()
  group.name = id + ' 栋'
  for (const m of structMeshes) group.add(m) // 结构构件（有 建筑.结构 才有内容）
  group.userData.buildingId = id
  group.userData.openingCount = openings.length
  const ROOF_KEYS = { roof: 1, flat: 1, container_roof: 1 }
  for (const key of Object.keys(buckets)) {
    const mesh = mergeToMesh(buckets[key], M[key])
    if (mesh) {
      mesh.name = id + ' · ' + key
      mesh.userData = { buildingId: id, part: ROOF_KEYS[key] ? 'roof' : 'shell' }
      mesh.userData.origMat = mesh.material
      group.add(mesh)
    }
  }
  // 按层外墙/门窗网格（floorIdx → 炸散时随楼层移动）
  for (const [fi, byMat] of floorBuckets) {
    for (const key of Object.keys(byMat)) {
      const mesh = mergeToMesh(byMat[key], M[key])
      if (!mesh) continue
      mesh.name = id + ' · ' + key + ' · ' + (shellFloors[fi] ? shellFloors[fi]['名称'] : fi)
      mesh.userData = { buildingId: id, part: 'shell', floorIdx: fi }
      mesh.userData.origMat = mesh.material
      group.add(mesh)
    }
  }
  // 每层楼一块楼板（含一层地坪），可点选进入楼层
  floorsOf(b).forEach((f, i) => {
    // 楼板顶 = 底标高 - 0.05（结构层，低于室内完成面），房间地坪板顶 = 底标高（与摆件基面 z 语义一致）
    // 楼板轮廓向内收 3cm：楼板外缘原本与墙外表面共面，会在楼层交界处渲染出一条虚线（z-fighting）
    const insetPoly = (() => {
      const poly = b.轮廓多边形_m || []
      if (poly.length < 3) return poly
      const cx0 = poly.reduce((a, q) => a + q[0], 0) / poly.length
      const cy0 = poly.reduce((a, q) => a + q[1], 0) / poly.length
      return poly.map(([x, y]) => {
        const dx = x - cx0, dy = y - cy0
        const L = Math.hypot(dx, dy) || 1
        const k = Math.max(0, L - 0.03) / L
        return [cx0 + dx * k, cy0 + dy * k]
      })
    })()
    const slabTopY = f.底标高_m - 0.05            // 楼板顶（留 5cm 建筑面层）
    const mesh = new THREE.Mesh(extrudePolygon(insetPoly, slabTopY - slabT, slabTopY), M.floor)
    mesh.name = id + ' · 楼板 ' + f.名称
    mesh.userData = { buildingId: id, part: 'slab', floorIdx: i }
    mesh.userData.origMat = mesh.material
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  })
  return group
}

// 生成某建筑全部楼层的房间/走廊网格（每个房间一个网格，便于按楼层/房间控制可见性）
// 带门洞的墙：沿局部 X 轴（墙中心为原点，Y 从 0 到 h），gaps=[{c,w,h}] 为门洞（c 为墙内中心）
// 返回 { wall, frame, leaf }：墙体（含门楣）、门框、门板三类几何
function doorWallGeoms(len, h, t, gaps, opts = {}) {
  const wall = [], frame = [], leaf = []
  const x0 = -len / 2, x1 = len / 2
  const valid = (gaps || []).filter((g) => g && g.w > 0.05 && g.w < len - 0.05).sort((a, b) => a.c - b.c)
  if (!valid.length) {
    const g = new THREE.BoxGeometry(len, h, t)
    g.translate(0, h / 2, 0)
    wall.push(g)
    return { wall, frame, leaf }
  }
  const pieces = []
  let cur = x0
  for (const gp of valid) {
    const gl = Math.max(gp.c - gp.w / 2, cur), gr = Math.min(gp.c + gp.w / 2, x1)
    const gw = gr - gl, gh = Math.min(gp.h, h)
    if (gl > cur + 0.02) pieces.push({ l: cur, r: gl, y0: 0, y1: h })
    if (gr > gl + 0.02) pieces.push({ l: gl, r: gr, y0: gh, y1: h }) // 门楣
    cur = gr
    if (gw > 0.1 && gh > 0.5) {
      // 门框：两侧门垛 + 门套顶
      const jamb = Math.min(0.05, gw / 4)
      for (const s of [-1, 1]) {
        const j = new THREE.BoxGeometry(jamb, gh, t + 0.06)
        j.translate(gl + (s < 0 ? jamb / 2 : gw - jamb / 2), gh / 2, 0)
        frame.push(j)
      }
      const head = new THREE.BoxGeometry(gw, jamb, t + 0.06)
      head.translate(gl + gw / 2, gh - jamb / 2, 0)
      frame.push(head)
      // 门板（可关闭的一扇薄板，带把手小方块）
      if (opts.leaf) {
        const lf = new THREE.BoxGeometry(gw - 2 * jamb - 0.02, gh - jamb - 0.02, 0.045)
        lf.translate(gl + gw / 2, (gh - jamb) / 2, 0)
        leaf.push(lf)
        const knob = new THREE.BoxGeometry(0.05, 0.05, 0.09)
        knob.translate(gl + gw - jamb - 0.12, gh * 0.45, 0)
        leaf.push(knob)
      }
    }
  }
  if (cur < x1 - 0.02) pieces.push({ l: cur, r: x1, y0: 0, y1: h })
  for (const p of pieces) {
    const g = new THREE.BoxGeometry(p.r - p.l, p.y1 - p.y0, t)
    g.translate((p.l + p.r) / 2, (p.y0 + p.y1) / 2, 0)
    wall.push(g)
  }
  return { wall, frame, leaf }
}

// 计算房间门洞：开在朝向走廊的一侧，中心对齐走廊中线（尺寸取自 JSON 门洞字段）
function roomDoorSpec(r, rooms) {
  const corr = (rooms || []).find((x) => x !== r && x.类型 === '走廊')
  const cx = r.定位_x_m + r.宽_m / 2, cy = r.定位_y_m + r.深_m / 2
  const dw = Math.max(0.3, Math.min((r.门洞 && r.门洞.宽_m) || 0.9, r.宽_m - 0.2, r.深_m - 0.2))
  const dh = Math.min((r.门洞 && r.门洞.高_m) || 2.05, 3)
  if (!corr) return { side: 'S', c: cx, w: dw, h: dh }
  const ccx = corr.定位_x_m + corr.宽_m / 2, ccy = corr.定位_y_m + corr.深_m / 2
  const dx = ccx - cx, dy = ccy - cy
  if (Math.abs(dy) >= Math.abs(dx)) {
    const side = dy > 0 ? 'N' : 'S'
    return { side, c: Math.min(Math.max(ccx, r.定位_x_m + dw / 2 + 0.25), r.定位_x_m + r.宽_m - dw / 2 - 0.25), w: dw, h: dh }
  }
  const side = dx > 0 ? 'E' : 'W'
  return { side, c: Math.min(Math.max(ccy, r.定位_y_m + dw / 2 + 0.25), r.定位_y_m + r.深_m - dw / 2 - 0.25), w: dw, h: dh }
}

// 单个房间/走廊的全部几何体（地板 + 带门洞墙体 + 门框/门板），世界坐标；返回 { floor, wall, frame, leaf }
function roomGeoms(f, r, rooms) {
  const t = 0.08
  const wallH = Math.max(f.层高_m - 0.18, 0.6)
  const y = f.底标高_m // 室内完成面 = 底标高（摆件基面 z 语义），墙从完成面起
  const x0 = r.定位_x_m, y0 = r.定位_y_m, w = r.宽_m, d = r.深_m
  const floor = [], wall = [], ceil = [], frame = [], leaf = []
  const plate = new THREE.BoxGeometry(w, 0.05, d)
  plate.translate(x0 + w / 2, y - 0.025, -(y0 + d / 2)) // 板顶 = 底标高
  floor.push(plate)
  // 吊顶薄板：墙顶标高处，板底与墙顶齐平（房间此前无吊顶几何，楼板底当顶）
  const cp = new THREE.BoxGeometry(w, 0.04, d)
  cp.translate(x0 + w / 2, y + wallH + 0.02, -(y0 + d / 2))
  ceil.push(cp)
  const place = (list, sdef) => {
    for (const g of list) {
      if (sdef.rot) g.rotateY(Math.PI / 2)
      g.translate(sdef.cx, y, sdef.cz)
    }
  }
  if (r.类型 === '走廊') {
    const alongX = w >= d
    const roomGaps = (rooms || []).filter((x) => x !== r && x.类型 === '房间').map((x) => ({ door: roomDoorSpec(x, rooms) }))
    if (alongX) {
      for (const s of [-1, 1]) {
        const gaps = roomGaps
          .filter(({ door }) => (door.side === 'S' && s > 0) || (door.side === 'N' && s < 0))
          .map(({ door }) => ({ c: door.c - (x0 + w / 2), w: door.w, h: door.h }))
        const parts = doorWallGeoms(w, wallH, t, gaps, { leaf: false })
        const sdef = { cx: x0 + w / 2, cz: -(y0 + (s < 0 ? t / 2 : d - t / 2)), rot: 0 }
        place(parts.wall, sdef); place(parts.frame, sdef); place(parts.leaf, sdef)
        wall.push(...parts.wall); frame.push(...parts.frame); leaf.push(...parts.leaf)
      }
    } else {
      for (const s of [-1, 1]) {
        const gaps = roomGaps
          .filter(({ door }) => (door.side === 'W' && s > 0) || (door.side === 'E' && s < 0))
          .map(({ door }) => ({ c: door.c - (y0 + d / 2), w: door.w, h: door.h }))
        const parts = doorWallGeoms(d, wallH, t, gaps, { leaf: false })
        const sdef = { cx: x0 + (s < 0 ? t / 2 : w - t / 2), cz: -(y0 + d / 2), rot: 1 }
        place(parts.wall, sdef); place(parts.frame, sdef); place(parts.leaf, sdef)
        wall.push(...parts.wall); frame.push(...parts.frame); leaf.push(...parts.leaf)
      }
    }
    return { floor, wall, ceil, frame, leaf, skirt: [], beams: [] }
  }
  // 房间四面墙，门所在墙开洞（带门框 + 门板）
  const door = roomDoorSpec(r, rooms)
  const sides = [
    { side: 'S', len: w, cx: x0 + w / 2, cz: -(y0 + t / 2), rot: 0, mid: x0 + w / 2 },
    { side: 'N', len: w, cx: x0 + w / 2, cz: -(y0 + d - t / 2), rot: 0, mid: x0 + w / 2 },
    { side: 'W', len: d, cx: x0 + t / 2, cz: -(y0 + d / 2), rot: 1, mid: y0 + d / 2 },
    { side: 'E', len: d, cx: x0 + w - t / 2, cz: -(y0 + d / 2), rot: 1, mid: y0 + d / 2 },
  ]
  for (const sdef of sides) {
    const gaps = door.side === sdef.side ? [{ c: door.c - sdef.mid, w: door.w, h: door.h }] : []
    const parts = doorWallGeoms(sdef.len, wallH, t, gaps, { leaf: true })
    place(parts.wall, sdef); place(parts.frame, sdef); place(parts.leaf, sdef)
    wall.push(...parts.wall); frame.push(...parts.frame); leaf.push(...parts.leaf)
  }
  // 踢脚线（C 档收边）：沿四壁内侧一圈，高 0.12、厚 0.028；门所在墙按住门洞宽度断开。
  // 这是"真实几何细节"——贴图补不了墙角的那道线，它同时提供明暗转折与尺度参照。
  const skirt = []
  const SK_H = 0.12, SK_T = 0.028
  for (const sdef of (RENDER_TRIM.skirt ? sides : [])) {
    const half = sdef.len / 2
    let segs = [[-half, half]]
    if (door.side === sdef.side) {
      const c0 = door.c - sdef.mid
      const g0 = Math.max(-half, c0 - door.w / 2), g1 = Math.min(half, c0 + door.w / 2)
      segs = []
      if (g0 > -half + 0.06) segs.push([-half, g0])
      if (g1 < half - 0.06) segs.push([g1, half])
    }
    for (const [s0, s1] of segs) {
      const L = s1 - s0
      if (L < 0.12) continue
      const mid = (s0 + s1) / 2
      let cx, cz
      if (sdef.side === 'S' || sdef.side === 'N') {
        cx = sdef.cx + mid
        cz = sdef.cz + (sdef.side === 'S' ? -(t / 2 + SK_T / 2) : (t / 2 + SK_T / 2))
      } else {
        cz = sdef.cz - mid // 世界 z 与规格 y 反向
        cx = sdef.cx + (sdef.side === 'W' ? (t / 2 + SK_T / 2) : -(t / 2 + SK_T / 2))
      }
      const g = sdef.rot ? new THREE.BoxGeometry(SK_T, SK_H, L) : new THREE.BoxGeometry(L, SK_H, SK_T)
      g.translate(cx, y + SK_H / 2, cz)
      skirt.push(g)
    }
  }
  // 天花分格梁：双向每 3.6m 一道，梁底比吊顶低 9cm。
  // 单独成数组（不与踢脚线/墙缝合并）：炸散分层时需要单独隐藏它，否则每层顶上顶着一层梁网格。
  const beams = []
  const CJ_GAP = 3.6, CJ_W = 0.15, CJ_D = 0.09
  if (!RENDER_TRIM.beam) { const cyTop0 = 0; void cyTop0 } // 默认不生成：见 园区.渲染选项
  const cyTop = y + wallH - 0.02
  for (let xx = x0 + CJ_GAP; RENDER_TRIM.beam && xx < x0 + w - 0.6; xx += CJ_GAP) {
    const g = new THREE.BoxGeometry(CJ_W, CJ_D, Math.max(0.3, d - 0.16))
    g.translate(xx, cyTop - CJ_D / 2, -(y0 + d / 2))
    beams.push(g)
  }
  for (let yy = y0 + CJ_GAP; RENDER_TRIM.beam && yy < y0 + d - 0.6; yy += CJ_GAP) {
    const g = new THREE.BoxGeometry(Math.max(0.3, w - 0.16), CJ_D, CJ_W)
    g.translate(x0 + w / 2, cyTop - CJ_D / 2, -yy)
    beams.push(g)
  }
  return { floor, wall, ceil, frame, leaf, skirt, beams }
}

/* 空间材质通道：房间记录.空间材质（引擎幂等写入，含走廊）→ 地板/墙体/吊顶三件各自的表面材质。
 * 有 纹理id 的表面按「房间尺寸 × uv重复」平铺（≈1m 基座）；仅 颜色 则单色哑光。无 空间材质 的房间保留默认半透明壳。 */
// 吊顶补偿：半球光地面色照不亮朝下表面（默认 0x6a6a58 暗橄榄），给自发光抬升读出其本色。
// 但夜景下整片天棚自发光会变成最大发光源（Bloom 一整屏雾的根因）——夜里必须压下去。
const CEIL_EMIS_DAY = 0.34, CEIL_EMIS_NIGHT = 0.08
function roomSurfaceMat(def, base, repW, repH, lift) {
  if (!def) return base
  const m = new THREE.MeshStandardMaterial({
    name: '房间表面',
    color: new THREE.Color(def['颜色'] || (base.color ? base.color.getStyle() : '#999999')),
    roughness: def['粗糙度'] != null ? def['粗糙度'] : base.roughness,
    metalness: def['金属度'] != null ? def['金属度'] : 0,
  })
  const texId = def['纹理id']
  if (texId && PROC_TEX_DEFS[texId]) {
    const uv = def['uv重复'] || [1, 1]
    const rep = [repW * uv[0], repH * uv[1]]
    m.map = proceduralTexture(texId, { 重复: rep })
    // B1：同一份贴图定义派生法线/粗糙度——颜色之外还给出「受光」。法线强度可按房间覆盖（缺省 0.45）
    m.normalMap = derivedTexture(texId, 'normal', rep)
    m.roughnessMap = derivedTexture(texId, 'rough', rep)
    const k = def['法线强度'] != null ? Number(def['法线强度']) : 0.16
    if (m.normalMap) m.normalScale.set(k, k)
    if (m.roughnessMap) m.roughness = 1.0 // 让贴图接管粗糙度（否则贴图值再乘一个系数，白做）
    m.color.set(0xffffff) // 同族贴纹接管底色
  }
  if (lift) { m.emissive = m.color.clone(); m.emissiveIntensity = nightMode ? CEIL_EMIS_NIGHT : CEIL_EMIS_DAY }
  return m
}

// 灯具真光源强度倍率（相对注册表基准值）
function applyLampIntensity(k) {
  for (const li of lampLights) {
    const base = li.userData.baseIntensity
    if (base !== undefined) li.intensity = base * k
  }
}
// 夜间亮窗倍率（k=0 白天全暗；k>0 夜里按 k 点亮，亮窗比暗窗强）
function applyWindowGlow(k) {
  const set = (m, v) => { if (m) m.emissiveIntensity = v }
  set(window_mat_lit, 1.65 * k)
  set(window_mat_dim, 0.30 * k)
}
let window_mat_lit = null, window_mat_dim = null
// 灯罩自发光倍率：夜里提亮让灯罩成为唯一亮部（bloom 若启用也只该抓它）
function applyLampGlow(k) {
  scene.traverse((o) => {
    if (!o.isMesh) return
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : [])
    for (const m of ms) {
      if (!m || m.name !== 'lampGlow') continue
      if (m.userData.baseEmissive === undefined) m.userData.baseEmissive = m.emissiveIntensity
      m.emissiveIntensity = m.userData.baseEmissive * k
    }
  })
}

// 昼夜切换时同步已建好的吊顶自发光（重建时按当前 nightMode 初始化，这里处理切换）
function applyCeilEmissive(v) {
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData || o.userData.part !== 'roomCeil') return
    const m = o.material
    if (m && m.emissive && m.emissiveIntensity !== undefined) m.emissiveIntensity = v
  })
}

function buildRooms(id, spec, M) {
  const b = specB(spec)[id]
  const group = new THREE.Group()
  group.name = id + ' · 房间'
  group.userData = { buildingId: id, isRoomGroup: true }
  if (b['生成房间'] === false) return group   // 只做外壳+门窗、不生成室内（Z06 按立面照片重做时用）
  floorsOf(b).forEach((f, fi) => {
    ;(f.房间 || []).forEach((r, ri) => {
      const parts = roomGeoms(f, r, f.房间)
      const baseMat = r.类型 === '走廊' ? M.corridor : M.room
      const surf = r['空间材质']
      const wallH = Math.max(f.层高_m - 0.18, 0.6)
      const defs = [
        [parts.floor, roomSurfaceMat(surf && surf['地面'], baseMat, r.宽_m, r.深_m), '', 'roomFloor'],
        [parts.wall, roomSurfaceMat(surf && surf['墙面'], baseMat, Math.max(r.宽_m, r.深_m), wallH), '', 'roomWall'],
        [parts.ceil, roomSurfaceMat(surf && surf['吊顶'], baseMat, r.宽_m, r.深_m, true), '', 'roomCeil'],
        [parts.skirt || [], M.skirt, '', 'roomSkirt'],
        [parts.beams || [], M.skirt, '', 'roomBeam'],
        [parts.frame, M.frame, 'frame'],
        [parts.leaf, M.wood, 'leaf'],
      ]
      for (const [geoms, mat, furn, part] of defs) {
        if (!geoms.length) continue
        const mesh = mergeToMesh(geoms, mat)
        mesh.name = id + ' · ' + f.名称 + ' · ' + (r.名称 || '房间' + (ri + 1)) + (furn ? ' · ' + furn : '')
        mesh.userData = { buildingId: id, isRoom: true, isFurn: !!furn, floorIdx: fi, roomIdx: ri, part: part || 'room' }
        group.add(mesh)
      }
    })
  })
  return group
}

/* ---------------- 地形（P63）：局部坡面 ---------------- */
// 高度剖面：余弦钟形，边缘收敛到 0，保证与平地无缝衔接
function terrainMounds(spec) {
  const t = (specSite(spec) && specSite(spec)['地形']) || {}
  return Array.isArray(t['土丘']) ? t['土丘'] : []
}
function terrainHeightAt(spec, x, y) {
  let h = 0
  for (const m of terrainMounds(spec)) {
    const [cx, cy] = m['中心_m'] || [0, 0]
    const R = Number(m['半径_m']) || 5, H = Number(m['高_m']) || 1
    const d = Math.hypot(x - cx, y - cy)
    if (d >= R) continue
    h += H * 0.5 * (1 + Math.cos(Math.PI * d / R))
  }
  return h
}
// 圆形坡面网格：按 网格_m 细分，逐点抬升；中心密边缘疏（这里用均匀网格，网格 1m 足够顺滑）
function buildTerrainMesh(spec, mat) {
  const t = (specSite(spec) && specSite(spec)['地形']) || {}
  const grid = Number(t['网格_m']) || 1.0
  const mounds = terrainMounds(spec)
  const pos = [], idx = []
  for (const m of mounds) {
    const [cx, cy] = m['中心_m'] || [0, 0]
    const R = Number(m['半径_m']) || 5
    const n = Math.max(8, Math.ceil((2 * R) / grid))
    const base = pos.length / 3
    const insideAt = (i, j) => {
      const x = cx - R + (2 * R) * (i / n), y = cy - R + (2 * R) * (j / n)
      return Math.hypot(x - cx, y - cy) <= R
    }
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = cx - R + (2 * R) * (i / n)
        const y = cy - R + (2 * R) * (j / n)
        pos.push(x, insideAt(i, j) ? terrainHeightAt(spec, x, y) : 0, -y)
      }
    }
    // 只发射「四个角都在圆内」的四边形：否则补丁的方形边界会与平地共面 → z-fighting 花边
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (!insideAt(i, j) || !insideAt(i + 1, j) || !insideAt(i, j + 1) || !insideAt(i + 1, j + 1)) continue
        const a = base + j * (n + 1) + i, b = a + 1, c = a + (n + 1), d2 = c + 1
        idx.push(a, b, c, b, d2, c) // 逆时针（面朝上），否则法线朝下整座山发暗
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/* ---------------- 场地 ---------------- */
const STEPS = [
  { cx: -29.4138, cz: -40.5303, width: 6.8, dir: [1, 0] },
  { cx: -33.523, cz: -55.0, width: 2.6, dir: [-1, 0] },
  { cx: -20.9296, cz: -48.8686, width: 2.9, dir: [0, 1] },
  { cx: -3.7274, cz: -48.8686, width: 2.6, dir: [0, 1] },
  { cx: 14.8468, cz: -48.8686, width: 2.9, dir: [0, 1] },
]
/* 平面世界 UV（C 档续）：把 uv 按世界坐标 x/z 重算为 (x/tile, z/tile)。
 * 场地是许多不同尺寸的盒子合并成的，若沿用 BoxGeometry 的 0..1 UV，贴图密度会随地块大小乱跳。 */
function planarUV(geom, tile) {
  const pos = geom.attributes.position
  const uv = geom.attributes.uv
  if (!pos || !uv) return
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / tile, pos.getZ(i) / tile)
  }
  uv.needsUpdate = true
}

function buildSite(spec, M) {
  const group = new THREE.Group()
  group.name = '场地'
  const buckets = { grass: [], asphalt: [], concrete: [] }
  const hasTerrain = !!(spec.园区 && spec.园区['园区构件'] && spec.园区['园区构件'].地形)
  for (const lawn of (hasTerrain ? [] : (specSite(spec).草坪基底 || []))) {
    buckets.grass.push(extrudePolygon(lawn.多边形_m, lawn.底标高_m, lawn.顶标高_m))
  }
  if (terrainMounds(spec).length) buckets.grass.push(buildTerrainMesh(spec, M.grass)) // 局部坡面（真几何）
  const areas = specSite(spec).道路及硬质空地 || []
  for (const rd of areas) {
    const [xmin, ymin, xmax, ymax] = rd.矩形_m
    const top = rd.顶标高_m
    const g = new THREE.BoxGeometry(xmax - xmin, top + 0.06, ymax - ymin)
    g.translate((xmin + xmax) / 2, (top - 0.06) / 2, -(ymin + ymax) / 2)
    buckets[rd.材质].push(g)
  }
  // 路缘石：沿每块硬质场地的边缘，遇到相邻场地就断开（否则路口会横一道坎）。
  // 只有草地一侧需要收边——这是"场地与绿地交接"的常规做法。
  {
    const inOther = (x, y, self) => areas.some((a) => {
      if (a === self) return false
      const [a0, b0, a1, b1] = a['矩形_m']
      return x > a0 - 0.2 && x < a1 + 0.2 && y > b0 - 0.2 && y < b1 + 0.2
    })
    const CH = 0.14, CT = 0.16
    for (const rd of areas) {
      const [xmin, ymin, xmax, ymax] = rd['矩形_m']
      const top = rd['顶标高_m']
      const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2
      const edges2 = [
        { along: 'x', len: xmax - xmin, mx: cx, my: ymin, out: [0, -0.3] },
        { along: 'x', len: xmax - xmin, mx: cx, my: ymax, out: [0, 0.3] },
        { along: 'y', len: ymax - ymin, mx: xmin, my: cy, out: [-0.3, 0] },
        { along: 'y', len: ymax - ymin, mx: xmax, my: cy, out: [0.3, 0] },
      ]
      for (const e of edges2) {
        if (inOther(e.mx + e.out[0], e.my + e.out[1], rd)) continue
        const g = e.along === 'x'
          ? new THREE.BoxGeometry(e.len, CH, CT)
          : new THREE.BoxGeometry(CT, CH, e.len)
        g.translate(e.mx + e.out[0] * 0.5, top - CH / 2 + 0.02, -(e.my + e.out[1] * 0.5))
        buckets.concrete.push(g)
      }
    }
  }
  const depths = [0.3, 0.3, 0.9], tops = [0.3, 0.15, 0.05]
  for (const s of STEPS) {
    let off = 0
    for (let i = 0; i < 3; i++) {
      const d = depths[i], top = tops[i]
      const alongX = s.dir[0] !== 0
      const g = new THREE.BoxGeometry(alongX ? d : s.width, top + 0.06, alongX ? s.width : d)
      g.translate(s.cx + s.dir[0] * (off + d / 2), (top - 0.06) / 2, s.cz + s.dir[1] * (off + d / 2))
      buckets.concrete.push(g)
      off += d
    }
  }
  for (const key of Object.keys(buckets)) {
    const mesh = mergeToMesh(buckets[key], M[key])
    if (mesh) {
      planarUV(mesh.geometry, 2.0) // 世界尺度 UV：每 2m 一个贴图周期，避免各块地面砖大小不一
      mesh.name = '场地 · ' + key; mesh.userData.isSite = true; group.add(mesh)
    }
  }
  return group
}

/* ---------------- 材质 ---------------- */
function createMaterials(spec) {
  const T = spec.材质表
  const M = {}
  const std = (key) => {
    const t = T[key]
    if (!t) return
    M[key] = new THREE.MeshStandardMaterial({
      name: t.名称 || key,
      color: new THREE.Color(t.颜色 || '#999999'),
      roughness: t.粗糙度 != null ? t.粗糙度 : 0.85,
      metalness: t.金属度 != null ? t.金属度 : 0,
    })
  }
  for (const key of Object.keys(T)) std(key)
  M.curb = new THREE.MeshStandardMaterial({ name: '路缘', color: 0x8a8a84, roughness: 0.9 })
  // 结构构件（规格里有 建筑.结构 才用得到）：柱/梁/墙三档灰度，便于在剖切里分辨
  // 结构件：加一点自发光，剖切/结构视角下背光面不至于全黑（真实剖面图也常有底灰）
  M.structCol = new THREE.MeshStandardMaterial({ name: '结构柱', color: 0xd8d2c8, roughness: 0.78, emissive: 0x141210, emissiveIntensity: 0.12 })
  M.structBeam = new THREE.MeshStandardMaterial({ name: '结构梁', color: 0xc3c8cf, roughness: 0.74, emissive: 0x121519, emissiveIntensity: 0.12 })
  M.structWall = new THREE.MeshStandardMaterial({ name: '结构墙', color: 0xe2ddd3, roughness: 0.84, emissive: 0x141310, emissiveIntensity: 0.10 })
  // 改造视角：可拆=绿、承重不可拆=红
  M.tdYes = new THREE.MeshStandardMaterial({ name: '可拆', color: 0x2f7d5b, roughness: 0.62, emissive: 0x123a26, emissiveIntensity: 0.25 })
  M.tdNo = new THREE.MeshStandardMaterial({ name: '承重', color: 0xb42318, roughness: 0.62, emissive: 0x3a0d0a, emissiveIntensity: 0.25 })
  STRUCT_MATS = { 可拆: M.tdYes, 承重: M.tdNo }
  MATS = M
  M.skirt = new THREE.MeshStandardMaterial({ name: '线脚/分格', color: 0x9a948a, roughness: 0.58, metalness: 0.02 })
  // 屋面瓦纹理（roof 与集装箱顶）：屋顶在俯视机位占比不小，纯色平面对观感影响很明显
  for (const mk of ['roof', 'container_roof']) {
    const m = M[mk]
    if (!m || !PROC_TEX_DEFS['tex.tile']) continue
    const rep = [2.2, 2.2]
    m.map = proceduralTexture('tex.tile', { 重复: rep })
    m.normalMap = derivedTexture('tex.tile', 'normal', rep)
    m.roughnessMap = derivedTexture('tex.tile', 'rough', rep)
    if (m.normalMap) m.normalScale.set(0.45, 0.45)
    m.roughness = 1.0
    m.color.set(0xffffff)
  }

  // 外墙材质贴图：抹灰（涂料墙）与砌块（砖/砌体墙）。只加材质、不加几何，所有机位受益。
  // 注意：墙面用的是 ExtrudeGeometry 的世界尺度 UV（1 单位 = 1m），所以 repeat 直接按"每米几个周期"给。
  // 统一用抹灰：砌块（tex.brick）在远距离会产生摩尔纹，先只在需要时手动指定
  const wallTex = { light: 'tex.stucco', 'light-satin': 'tex.stucco', gray: 'tex.stucco', 'gray-satin': 'tex.stucco',
    red: 'tex.stucco', green: 'tex.stucco', blue: 'tex.stucco', top: 'tex.stucco' }
  for (const [mk, tid] of Object.entries(wallTex)) {
    const m = M[mk]
    if (!m || !PROC_TEX_DEFS[tid]) continue
    const rep = [1.2, 1.2]
    m.map = proceduralTexture(tid, { 重复: rep })
    m.normalMap = derivedTexture(tid, 'normal', rep)
    m.roughnessMap = derivedTexture(tid, 'rough', rep)
    if (m.normalMap) m.normalScale.set(0.35, 0.35)
    m.roughness = 1.0
    m.color.set(0xffffff)
    m.userData = Object.assign(m.userData || {}, { baseColor: T[mk] && T[mk]['颜色'] })
  }
  // 室外地面贴图（C 档续）：沥青/草地/铺装此前是纯色，是大面积"平板"——户外机位微对比低的主因。
  // UV 由 buildSite 里的 planarUV 按世界坐标生成，所以这里 repeat 固定 [1,1]。
  const groundTex = { asphalt: 'tex.asphalt', grass: 'tex.grass', concrete: 'tex.paving' }
  for (const [mk, tid] of Object.entries(groundTex)) {
    const m = M[mk]
    if (!m || !PROC_TEX_DEFS[tid]) continue
    m.map = proceduralTexture(tid, { 重复: [1, 1] })
    m.normalMap = derivedTexture(tid, 'normal', [1, 1])
    m.roughnessMap = derivedTexture(tid, 'rough', [1, 1])
    if (m.normalMap) m.normalScale.set(0.22, 0.22)
    m.roughness = 1.0
    m.color.set(0xffffff)
  }
  // 楼层/房间相关材质
  M.room = new THREE.MeshStandardMaterial({ name: '房间', color: 0x8fb8dc, roughness: 0.85, transparent: true, opacity: 0.62 })
  M.corridor = new THREE.MeshStandardMaterial({ name: '走廊', color: 0xd8c49a, roughness: 0.85, transparent: true, opacity: 0.58 })
  M.ghost = new THREE.MeshStandardMaterial({ name: '透视壳', color: 0xaec6d8, roughness: 0.9, transparent: true, opacity: 0.13, depthWrite: false })
  // 炸散时的外轮廓（保留外墙用）：比通用 ghost 更实一点，能看清建筑体量，又不挡住里面的楼层
  M.shellGhost = new THREE.MeshStandardMaterial({ name: '外轮廓', color: 0xb9cfe0, roughness: 0.85, transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide })
  // 夜间亮窗（P61）：分「有人/无人」两档，白天 emissiveIntensity=0，夜里按倍率点亮
  // 白天要像玻璃（半透明 + 微弱反光），夜里靠 emissive 发光——两者兼顾
  const winMat = (name, opacity) => new THREE.MeshStandardMaterial({
    name, color: 0x9fb8cc, roughness: 0.06, metalness: 0.0, // 低粗糙度 → 反射天空/云
    envMapIntensity: 3.2,
    transparent: true, opacity, emissive: new THREE.Color(0xffd9a6), emissiveIntensity: 0,
  })
  M.win_lit = winMat('亮窗', 0.74)
  M.win_dim = winMat('暗窗', 0.80)
  // 玻璃四档色调：真实立面上同一栋楼的窗户反射/内透各不相同，整片同色是"渲染感"的来源之一
  M.win_mid = winMat('中窗', 0.78); M.win_mid.color.set(0x8fa6b8)
  M.win_warm = winMat('暖窗', 0.86); M.win_warm.color.set(0xa8b4b0); M.win_warm.emissive.set(0xffe0b4)
  return M
}

/* ---------------- 摆件系统（参数化：JSON 只存参数，几何现场编译） ----------------
 * 摆件条目：{ id, 名称, 类型(生成器名称), 位置:[x,y,z](规格坐标 X东/Y北/Z上), 旋转(绕竖直轴,度,0=朝东,90=朝北), 参数:{...} }
 * 容器与父子层级一一对应：园区.摆件 / 园区.建筑.X.摆件 / 楼层.摆件 / 房间.摆件 */
function createPropMaterials() {
  const std = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  // 色彩通道：可染材质白名单（软包/塑料/织物取风格色替换原色；木器/金属/绿植/玻璃保留质感）
  const RECOLOR = new Set(['fabric', 'kayFabric', 'kayCream', 'white', 'plasticRed', 'plasticBlue', 'plasticGreen', 'plasticYellow', 'plasticBlack'])
  const PM = {
    metalDark: std(0x3a4148, 0.6, 0.6),
    metalGalv: std(0x9aa4ac, 0.45, 0.7),
    lampGlow: new THREE.MeshStandardMaterial({ name: 'lampGlow', color: 0xfff3c0, emissive: 0xffe9a0, emissiveIntensity: 0.9, roughness: 0.4 }),
    trunk: std(0x6b4a2f, 0.95),
    leaf: std(0x4a7c3a, 0.9),
    leafDark: std(0x3a6630, 0.9),
    wood: std(0xa9743c, 0.85),
    woodDark: std(0x7c5228, 0.85),
    fabric: std(0x6a7f99, 0.95),
    kayFabric: std(0xb98a5e, 0.95), // KayKit 暖棕织物（沙发/扶手椅）
    kayCream: std(0xe6d9c2, 0.95), // KayKit 米色软垫
    white: std(0xf2f2ee, 0.7),
    plasticRed: std(0xb03a30, 0.6),
    plasticBlue: std(0x3a6ab0, 0.6),
    plasticGreen: std(0x3a8a4a, 0.6),
    plasticYellow: std(0xd8b23a, 0.6),
    plasticBlack: std(0x232323, 0.55),
    bookA: std(0x8a3b2e, 0.9), bookB: std(0x2e5a8a, 0.9), bookC: std(0x3a6b3f, 0.9), bookD: std(0xc8a03c, 0.9), // 书脊四色（保色，不进 RECOLOR）
    tire: std(0x1c1c1c, 0.95),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfd8e8, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 }),
    soil: std(0x5a4632, 1),
    stone: std(0x9b968c, 0.85), // 石材（入口台阶等）：此前被 P56 的台阶生成器引用但未定义，导致 PM.stone=undefined → 构建整层崩
    water: new THREE.MeshStandardMaterial({ name: '水面', color: 0x2f6b7d, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.86 }), // 池水（低粗糙度=有反光）
    terra: std(0xb56a4a, 0.9), // 陶土花盆
    ceramic: std(0xdfe8e4, 0.25), // 瓷器（P19 模板件默认族）
    flowerRed: std(0xd85a6a, 0.8),
    flowerYellow: std(0xe8c84a, 0.8),
  }
  for (const k of Object.keys(PM)) { PM[k].userData.recolor = RECOLOR.has(k); PM[k].userData.matKey = k }
  return PM
}

/* ---------------- 程序化纹理器（材质通道基建）：Canvas 生成，种子确定性 ----------------
 * 铁律#2 确定性：全部随机走 mulberry32(种子)，零 Math.random；同 id 同参数 → 同像素，可回归 diff。
 * 注册表与 asset_registry.json 的 procedural 条目一一对应。 */
function mulberry32(seed) { let a = seed >>> 0; return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const PROC_TEX_DEFS = {
  'tex.oak':    { 名称: '橡木纹', family: 'wood',  seed: 11, base: '#b07f4a', dark: '#8a5f34' },
  'tex.walnut': { 名称: '胡桃木纹', family: 'wood',  seed: 23, base: '#6f4a2e', dark: '#54351f' },
  'tex.linen':  { 名称: '亚麻布纹', family: 'linen', seed: 37, base: '#cfc4ae', dark: '#b3a78d' },
  'tex.stone':  { 名称: '水磨石', family: 'stone', seed: 51, base: '#9aa0a4', dark: '#6f7478' },
  'tex.water':  { 名称: '水波', family: 'water', seed: 67, base: '#3f7d9c', dark: '#2e5f78' },
  'tex.asphalt':{ 名称: '沥青', family: 'asphalt', seed: 83, base: '#777b7c', dark: '#5d6162' },
  'tex.grass':  { 名称: '草地', family: 'grass',   seed: 97, base: '#70865a', dark: '#5a6e47' },
  'tex.paving': { 名称: '铺装', family: 'paving',  seed: 113, base: '#b7b0a3', dark: '#8f887c' },
  'tex.stucco': { 名称: '抹灰', family: 'stucco',  seed: 131, base: '#e6e2d8', dark: '#cfc9bd' },
  'tex.brick':  { 名称: '砌块', family: 'brick',   seed: 149, base: '#d6d0c4', dark: '#b3ab9c' },
  'tex.tile':   { 名称: '屋面瓦', family: 'tile',  seed: 167, base: '#8a5040', dark: '#6d3c30' },
  'tex.corrugated': { 名称: '波纹铁皮', family: 'corrugated', seed: 181, base: '#d8d5cf', dark: '#a8a49c' },
}
const procTexCache = new Map()
function proceduralTexture(id, opt = {}) { // → THREE.CanvasTexture（缓存键 id+uv重复）
  const def = PROC_TEX_DEFS[id]
  if (!def) return null
  // 重复量化到 0.5 步长：每个房间尺寸都不同，不量化会让纹理实例随房间数爆炸（×3 种贴图更严重）
  const q = (v) => Math.max(0.5, Math.round(v * 2) / 2)
  const rep = (opt.重复 || [1, 1]).map(q)
  const key = id + '|' + rep[0] + ',' + rep[1]
  if (procTexCache.has(key)) return procTexCache.get(key)
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S
  const g = cv.getContext('2d'), R = mulberry32(def.seed * 7919 + 13), TAU = Math.PI * 2
  if (def.family === 'wood') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    const plank = 42
    for (let px = 0; px < S; px += plank) {
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(px, 0, 2, S)
      for (let i = 0; i < 14; i++) {
        const gx = px + 3 + R() * (plank - 6)
        g.strokeStyle = 'rgba(40,22,8,' + (0.08 + R() * 0.14) + ')'; g.lineWidth = 1 + R() * 1.6
        g.beginPath(); g.moveTo(gx, -8)
        for (let y = 0; y <= S + 8; y += 16) g.lineTo(gx + Math.sin(y * 0.045 + R() * 6) * 3.2, y)
        g.stroke()
      }
      if (R() < 0.5) { const kx = px + 6 + R() * (plank - 12), ky = R() * S
        g.strokeStyle = 'rgba(50,28,10,.35)'; g.lineWidth = 2
        g.beginPath(); g.ellipse(kx, ky, 4 + R() * 3, 6 + R() * 4, 0, 0, TAU); g.stroke() }
    }
  } else if (def.family === 'linen') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y += 3) { g.fillStyle = 'rgba(0,0,0,' + (0.05 + (y % 6 === 0 ? 0.06 : 0)) + ')'; g.fillRect(0, y, S, 1) }
    for (let x = 0; x < S; x += 3) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, 0, 1, S) }
    for (let i = 0; i < 500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; g.fillRect(R() * S, R() * S, 2, 1) }
  } else if (def.family === 'stone') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 420; i++) { const r = 1 + R() * 3.2
      g.fillStyle = R() < 0.55 ? 'rgba(255,255,255,' + (0.1 + R() * 0.25) + ')' : 'rgba(30,32,34,' + (0.1 + R() * 0.22) + ')'
      g.beginPath(); g.arc(R() * S, R() * S, r, 0, TAU); g.fill() }
    for (let v = 0; v < 4; v++) { g.strokeStyle = 'rgba(40,42,44,.28)'; g.lineWidth = 1.4; g.beginPath()
      let vx = R() * S; g.moveTo(vx, 0)
      for (let y = 0; y <= S; y += 32) { vx += (R() - 0.5) * 26; g.lineTo(vx, y) }
      g.stroke() }
  } else if (def.family === 'asphalt') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 2600; i++) { // 骨料颗粒
      g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'
      g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2)
    }
    for (let i = 0; i < 5; i++) { // 细裂纹
      g.strokeStyle = 'rgba(30,32,33,.35)'; g.lineWidth = 1
      let x = R() * S, y = R() * S
      g.beginPath(); g.moveTo(x, y)
      for (let k = 0; k < 7; k++) { x += (R() - 0.5) * 40; y += (R() - 0.5) * 40; g.lineTo(x, y) }
      g.stroke()
    }

  } else if (def.family === 'grass') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 900; i++) { // 深浅草簇
      const r = 3 + R() * 9
      g.fillStyle = R() < 0.5 ? 'rgba(140,160,110,.16)' : 'rgba(70,90,55,.18)'
      g.beginPath(); g.arc(R() * S, R() * S, r, 0, TAU); g.fill()
    }
    for (let i = 0; i < 1400; i++) { // 草叶
      g.strokeStyle = R() < 0.5 ? 'rgba(150,170,120,.28)' : 'rgba(60,80,45,.30)'
      g.lineWidth = 1
      const x0 = R() * S, y0 = R() * S
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + (R() - 0.5) * 4, y0 - 2 - R() * 4); g.stroke()
    }
  } else if (def.family === 'paving') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    const slab = 64 // 4×4 板，接缝清晰
    for (let x = 0; x < S; x += slab) {
      for (let y = 0; y < S; y += slab) {
        g.fillStyle = 'rgba(' + (170 + R() * 22 | 0) + ',' + (164 + R() * 22 | 0) + ',' + (150 + R() * 20 | 0) + ',.55)'
        g.fillRect(x + 1, y + 1, slab - 2, slab - 2)
        for (let k = 0; k < 60; k++) {
          g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)'
          g.fillRect(x + 1 + R() * (slab - 2), y + 1 + R() * (slab - 2), 2, 2)
        }
      }
    }
    g.strokeStyle = 'rgba(70,66,60,.45)'; g.lineWidth = 2
    for (let x = 0; x <= S; x += slab) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke() }
    for (let y = 0; y <= S; y += slab) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke() }
  } else if (def.family === 'stucco') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 5000; i++) { // 抹灰细颗粒
      const v = R()
      g.fillStyle = v < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.045)'
      g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2)
    }
    for (let i = 0; i < 6; i++) { // 轻微水痕
      g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 3 + R() * 6
      const x = R() * S
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R() - 0.5) * 20, S); g.stroke()
    }
  } else if (def.family === 'brick') {
    g.fillStyle = def.dark; g.fillRect(0, 0, S, S) // 缝色打底
    const bw = 64, bh = 26
    for (let row = 0, y = 0; y < S; y += bh, row++) {
      const off = (row % 2) * (bw / 2)
      for (let x = -bw; x < S + bw; x += bw) {
        const px = x + off
        g.fillStyle = 'rgba(' + (216 + R() * 18 | 0) + ',' + (208 + R() * 18 | 0) + ',' + (192 + R() * 18 | 0) + ',1)'
        g.fillRect(px + 2, y + 2, bw - 4, bh - 4)
      }
    }
  } else if (def.family === 'corrugated') {
    // 竖向波纹：亮暗交替窄条 + 轻微污渍（间距按纹理周期均分，repeat 决定实际波长）
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    const period = 16
    for (let x = 0; x < S; x += period) {
      const grd = g.createLinearGradient(x, 0, x + period, 0)
      grd.addColorStop(0, 'rgba(0,0,0,.28)')
      grd.addColorStop(0.35, 'rgba(255,255,255,.22)')
      grd.addColorStop(0.7, 'rgba(0,0,0,.10)')
      grd.addColorStop(1, 'rgba(0,0,0,.28)')
      g.fillStyle = grd; g.fillRect(x, 0, period, S)
    }
    for (let i = 0; i < 60; i++) { // 竖向水痕
      g.fillStyle = 'rgba(0,0,0,.05)'
      const x = R() * S; g.fillRect(x, R() * S * 0.5, 1 + R() * 2, S * (0.2 + R() * 0.5))
    }
  } else if (def.family === 'tile') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    const rowH = 32, tileW = 40
    for (let row = 0, y = 0; y < S; y += rowH, row++) {
      const off = (row % 2) * (tileW / 2)
      for (let x = -tileW; x < S + tileW; x += tileW) {
        const v = 0.06 + R() * 0.08
        g.fillStyle = 'rgba(0,0,0,' + v.toFixed(3) + ')'
        g.fillRect(x + off, y, tileW - 2, rowH - 2)
      }
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y + rowH - 2, S, 2) // 瓦口横线
    }
    for (let i = 0; i < 500; i++) { // 轻微污渍
      g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'
      g.fillRect(R() * S, R() * S, 2 + R() * 5, 2 + R() * 5)
    }
  } else if (def.family === 'water') {
    g.fillStyle = def.base; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 22; i++) { const r = 6 + i * 7.2, a = 0.16 - i * 0.006
      g.strokeStyle = 'rgba(255,255,255,' + Math.max(0.02, a) + ')'; g.lineWidth = 2.2
      g.beginPath(); g.arc(S / 2 + Math.sin(i * 1.7) * 9, S / 2 + Math.cos(i * 2.3) * 9, r, 0, TAU); g.stroke() }
    for (let i = 0; i < 12; i++) { const y = R() * S
      g.fillStyle = 'rgba(255,255,255,' + (0.05 + R() * 0.1) + ')'; g.fillRect(R() * S, y, 14 + R() * 30, 1.6) }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.repeat.set(rep[0], rep[1])
  tex.anisotropy = 4
  procTexCache.set(key, tex)
  return tex
}

/* ---------- 高度场 → 法线/粗糙度（B1）----------
 * 颜色贴图只改"颜色"，不改"受光"——所以墙面/地面看起来像印了木纹的纸。
 * 这里从同一份 definition 生成 height 场，再由它派生 normalMap 与 roughnessMap，
 * 让表面在侧光下有起伏、高光有碎裂。
 * ⚠ 两个必须点：
 *   ① normal/rough 贴图必须 NoColorSpace（写成 sRGB 会让光照方向整体错乱）；
 *   ② Sobel 取样必须**环绕**（贴图是 RepeatWrapping，不环绕会在平铺接缝处留下直线）。 */
function heightCanvas(id) {
  const def = PROC_TEX_DEFS[id]
  if (!def) return null
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S
  const g = cv.getContext('2d'), TAU = Math.PI * 2
  const rnd = mulberry32(def.seed * 7919 + 91) // 独立种子：与颜色贴图的序列解耦，改颜色不动高度
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S)
  const fam = def.family
  if (fam === 'wood') {
    const plank = 42
    for (let px = 0; px < S; px += plank) {
      g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(px, 0, 3, S) // 板缝：最深
      for (let i = 0; i < 14; i++) {
        const gx = px + 3 + rnd() * (plank - 6)
        g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1 + rnd() * 1.4
        g.beginPath(); g.moveTo(gx, -8)
        for (let y = 0; y <= S + 8; y += 16) g.lineTo(gx + Math.sin(y * 0.045 + rnd() * 6) * 3.2, y)
        g.stroke()
      }
    }
  } else if (fam === 'stone') {
    for (let i = 0; i < 420; i++) {
      const r = 1 + rnd() * 3.2
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.32)' : 'rgba(0,0,0,.32)'
      g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, TAU); g.fill()
    }
    for (let v = 0; v < 4; v++) {
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2; g.beginPath()
      let vx = rnd() * S; g.moveTo(vx, 0)
      for (let y = 0; y <= S; y += 32) { vx += (rnd() - 0.5) * 26; g.lineTo(vx, y) }
      g.stroke()
    }
  } else if (fam === 'linen') {
    for (let y = 0; y < S; y += 3) { g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(0, y, S, 1) }
    for (let x = 0; x < S; x += 3) { g.fillStyle = 'rgba(255,255,255,.26)'; g.fillRect(x, 0, 1, S) }
  } else if (fam === 'asphalt') {
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)'
      g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2)
    }

  } else if (fam === 'grass') {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)'
      g.beginPath(); g.arc(rnd() * S, rnd() * S, 3 + rnd() * 9, 0, TAU); g.fill()
    }
  } else if (fam === 'paving') {
    const slab = 64
    for (let x = 0; x < S; x += slab) for (let y = 0; y < S; y += slab) {
      g.fillStyle = 'rgba(0,0,0,' + (0.05 + rnd() * 0.05) + ')'
      g.fillRect(x + 1, y + 1, slab - 2, slab - 2)
    }
    g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 3
    for (let x = 0; x <= S; x += slab) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke() }
    for (let y = 0; y <= S; y += slab) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke() }
  } else if (fam === 'stucco') {
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.10)'
      g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2)
    }
  } else if (fam === 'brick') {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S)
    const bw = 64, bh = 26
    for (let row = 0, y = 0; y < S; y += bh, row++) {
      const off = (row % 2) * (bw / 2)
      for (let x = -bw; x < S + bw; x += bw) {
        g.fillStyle = 'rgba(255,255,255,.20)'
        g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4)
      }
    }
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 3
    for (let y = 0; y <= S; y += bh) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke() }
  } else if (fam === 'corrugated') {
    // 高度场：同周期的竖向波纹（正弦近似），供 normalMap 生成竖向棱线
    for (let x = 0; x < S; x++) {
      const v = 128 + Math.round(Math.sin((x / S) * Math.PI * 2 * (S / 16)) * 70)
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, S)
    }
  } else if (fam === 'tile') {
    g.fillStyle = '#909090'; g.fillRect(0, 0, S, S)
    const rowH = 32
    for (let y = 0; y < S; y += rowH) {
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, y, S, rowH - 3)
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y + rowH - 3, S, 3)
    }
  } else if (fam === 'water') {
    for (let i = 0; i < 22; i++) {
      const r = 6 + i * 7.2
      g.strokeStyle = 'rgba(255,255,255,' + Math.max(0.05, 0.30 - i * 0.01) + ')'; g.lineWidth = 2.4
      g.beginPath(); g.arc(S / 2, S / 2, r, 0, TAU); g.stroke()
    }
  }
  // 预模糊 1.2px：高度场里的单像素噪点在高重复平铺下会变成"沙砾"，模糊后只保留沟槽/纹路
  const blur = document.createElement('canvas'); blur.width = blur.height = S
  const bg = blur.getContext('2d')
  bg.filter = 'blur(1.2px)'
  bg.drawImage(cv, 0, 0)
  return blur
}

function normalFromHeight(hcv, strength) {
  const S = hcv.width
  const src = hcv.getContext('2d').getImageData(0, 0, S, S).data
  const out = new Uint8Array(S * S * 4)
  const H = (x, y) => src[(((y % S) + S) % S * S + ((x % S) + S) % S) * 4] / 255 // 环绕取样
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1))
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1))
      let nx = -dx * strength, ny = -dy * strength, nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len; ny /= len; nz /= len
      const i = (y * S + x) * 4
      out[i] = clamp255((nx * 0.5 + 0.5) * 255)
      out[i + 1] = clamp255((ny * 0.5 + 0.5) * 255)
      out[i + 2] = clamp255((nz * 0.5 + 0.5) * 255)
      out[i + 3] = 255
    }
  }
  return out
}

function roughFromHeight(hcv, lo, hi) {
  const S = hcv.width
  const src = hcv.getContext('2d').getImageData(0, 0, S, S).data
  const out = new Uint8Array(S * S * 4)
  for (let i = 0; i < S * S; i++) {
    const h = src[i * 4] / 255                 // 高处（凸起）更光滑
    const r = hi - h * (hi - lo)
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = clamp255(r * 255)
    out[i * 4 + 3] = 255
  }
  return out
}

function derivedTexture(id, kind, repeat) {
  const key = id + '|' + kind + '|' + repeat[0] + ',' + repeat[1]
  if (procTexCache.has(key)) return procTexCache.get(key)
  const hcv = heightCanvas(id)
  if (!hcv) return null
  const S = hcv.width
  const isNormal = kind === 'normal'
  const data = isNormal ? normalFromHeight(hcv, 2.6) : roughFromHeight(hcv, 0.55, 0.95)
  // 保持 DataTexture：CanvasTexture 的采样/缩略行为略有差别，会改动已存基线的画面。
  // GLB 导出时对这类贴图做临时剥离（见 buildGLB），既不影响渲染也不让导出报错。
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.NoColorSpace // 关键：法线/粗糙度是数据不是颜色
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 4
  tex.needsUpdate = true
  procTexCache.set(key, tex)
  return tex
}

// 贴纹按「材质族」生效：木纹只上木构件，布艺/垫褥/塑料永不接木纹（沙发坐垫、床垫被褥永远是布）——
// 风格差异 = 布艺颜色（色彩通道染软包）+ 木框架纹理（材质通道），两通道按件分工互补，不再互斥。
const TEX_FAMILY_MATS = {
  wood:  new Set(['wood', 'woodDark']),
  linen: new Set(['fabric', 'kayFabric', 'kayCream', 'white']),
}
const SOFT_MATS = new Set(['fabric', 'kayFabric', 'kayCream', 'white']) // 布艺/垫褥：粗糙度钳位 ≥0.9 保布艺哑光，金属度不覆盖
const TEX_SKIP_MAP = new Set(['glass', 'lampGlow', 'bookA', 'bookB', 'bookC', 'bookD', 'metalDark', 'metalGalv', 'leaf', 'leafDark', 'trunk', 'soil', 'terra', 'tire', 'flowerRed', 'flowerYellow']) // 点缀/功能材质二次防线（书脊保色、金属保光、绿植保种）
function applyMatOverride(parts, mo) { // 材质通道适配器：摆件级覆盖（纹理/粗糙度/金属度），材质随签名克隆
  if (!mo || typeof mo !== 'object') return parts
  const texId = mo['纹理id']
  const texDef = texId && PROC_TEX_DEFS[texId]
  if (texId && !texDef) console.warn('[材质] 未知纹理 id：' + texId + '（可用：' + Object.keys(PROC_TEX_DEFS).join('/') + '）')
  return parts.map((pt) => {
    const mk = pt.mat.userData && pt.mat.userData.matKey
    if (mk === 'glass' || mk === 'lampGlow') return pt // 玻璃/灯罩保质感
    const m = pt.mat.clone()
    const soft = SOFT_MATS.has(mk)
    if (mo['粗糙度'] != null) m.roughness = soft ? Math.max(mo['粗糙度'], 0.9) : mo['粗糙度']
    if (mo['金属度'] != null && !soft) m.metalness = mo['金属度']
    if (texDef && TEX_FAMILY_MATS[texDef.family] && TEX_FAMILY_MATS[texDef.family].has(mk) && !TEX_SKIP_MAP.has(mk)) { m.map = proceduralTexture(texId, { 重复: mo['uv重复'] || [1, 1] }); m.color.set(0xffffff) } // 同族贴纹接管底色
    return { geom: pt.geom, mat: m }
  })
}

// 局部几何助手：y 向上，原点在摆件底部中心，正面朝 +X（东）
function pbox(w, h, d, x = 0, y = 0, z = 0) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g }
// KayKit 风格倒角盒：三盒交叉并集形成 45° 边倒角（c=倒角宽），厚重卡通边缘
function pkbox(w, h, d, x = 0, y = 0, z = 0, c = 0.02) {
  const cw = Math.min(c, w / 2.5, h / 2.5, d / 2.5)
  if (cw < 0.005) return pbox(w, h, d, x, y, z)
  const a = new THREE.BoxGeometry(w, h - 2 * cw, d - 2 * cw)
  const b = new THREE.BoxGeometry(w - 2 * cw, h, d - 2 * cw)
  const q = new THREE.BoxGeometry(w - 2 * cw, h - 2 * cw, d)
  const g = mergeGeoms([a, b, q])
  g.translate(x, y, z)
  return g
}
function pcyl(rt, rb, h, x = 0, y = 0, z = 0, seg = 12) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); return g }

// 把同材质的多个几何合并成一个（减少 mesh 数 → 减少 draw call）。
// 用 toNonIndexed 统一形态，再拼 position/normal/uv；缺 uv 的几何补零，避免 merge 失败。
function mergeGeoms(list) {
  const arrs = { position: [], normal: [], uv: [] }
  for (const g of list) {
    const ng = g.index ? g.toNonIndexed() : g
    const pos = ng.attributes.position
    if (!pos) continue
    arrs.position.push(pos.array)
    const nor = ng.attributes.normal
    arrs.normal.push(nor ? nor.array : new Float32Array(pos.count * 3))
    const uv = ng.attributes.uv
    arrs.uv.push(uv ? uv.array : new Float32Array(pos.count * 2))
  }
  const concat = (parts) => {
    const total = parts.reduce((n, a) => n + a.length, 0)
    const out = new Float32Array(total)
    let off = 0
    for (const a of parts) { out.set(a, off); off += a.length }
    return out
  }
  if (!arrs.position.length) return null
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(concat(arrs.position), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(concat(arrs.normal), 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(concat(arrs.uv), 2))
  return geo
}
function pcone(r, h, x = 0, y = 0, z = 0, seg = 10) { const g = new THREE.ConeGeometry(r, h, seg); g.translate(x, y, z); return g }
function psph(r, x = 0, y = 0, z = 0) { const g = new THREE.SphereGeometry(r, 12, 8); g.translate(x, y, z); return g }

const PROP_GENS = [
  {
    key: 'boxProp', 名称: '陈设方块', 适用: '园区/露台', aliases: ['方块', '盒子', '陈设', '家具'],
    params: [
      { k: '宽_m', label: '宽 m', def: 1, min: 0.05, max: 8, step: 0.05 },
      { k: '深_m', label: '深 m', def: 1, min: 0.05, max: 8, step: 0.05 },
      { k: '高_m', label: '高 m', def: 0.8, min: 0.02, max: 6, step: 0.02 },
      { k: '色', label: '色 1木2白3绿4红5深灰6米', def: 1, min: 1, max: 6, step: 1 },
    ],
    defSize: 1,
    build(p) {
      const cols = [0xb98a52, 0xf0eee8, 0x5f8a5a, 0xb02a2a, 0x3a3a3c, 0xd6c8b0]
      const col = cols[Math.max(0, Math.min(5, Math.round(p.色) - 1))]
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.86, metalness: 0.02 })
      return [{ geom: pbox(p.宽_m, p.高_m, p.深_m, 0, p.高_m / 2, 0), mat }]
    },
  },
  {
    key: 'streetLamp', 名称: '路灯', 适用: '园区/道路', aliases: ['路灯', '街灯', '灯杆'],
    params: [{ k: '高度_m', label: '高度 m', def: 3.2, min: 2, max: 6, step: 0.1 }, { k: '臂长_m', label: '臂长 m', def: 0.8, min: 0.2, max: 2 }, { k: '双挑臂', label: '双挑臂(1/0)', def: 0, min: 0, max: 1, step: 1 }],
    defSize: 0.6,
    build(p, PM) {
      const h = p.高度_m, arm = p.臂长_m, parts = []
      // 底座 + 锥形杆
      parts.push({ geom: pcyl(0.14, 0.18, 0.1, 0, 0.05, 0), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.045, 0.065, h - 0.1, 0, (h - 0.1) / 2 + 0.1, 0), mat: PM.metalGalv })
      for (const s of p.双挑臂 >= 0.5 ? [1, -1] : [1]) {
        // 弧形灯臂：3 段逐步抬升的短杆近似鹅颈弯（比一根直杆自然）
        const segs = 3
        let px = 0, py = h - 0.12
        for (let i = 0; i < segs; i++) {
          const L = arm / segs
          const ang = 0.55 - (0.55 * i) / (segs - 1) // 由斜向上过渡到水平
          const g = pcyl(0.03, 0.03, L, 0, 0, 0)
          g.translate(0, L / 2, 0)
          g.rotateZ(Math.PI / 2 - ang)
          if (s < 0) g.rotateY(Math.PI)
          const dx = Math.cos(ang) * L * 0.5, dy = Math.sin(ang) * L * 0.5
          g.translate(s * (px + dx) - s * dx * 0, py + dy - dy, 0)
          g.translate(0, 0, 0)
          parts.push({ geom: g, mat: PM.metalGalv })
          px += Math.cos(ang) * L
          py += Math.sin(ang) * L
        }
        // 锥形灯罩 + 灯盘（灯盘进发光材质，夜景可亮）
        const shade = pcyl(0.10, 0.20, 0.16, s * (arm + 0.04), py - 0.02, 0)
        parts.push({ geom: shade, mat: PM.metalDark })
        parts.push({ geom: pcyl(0.11, 0.11, 0.03, s * (arm + 0.04), py - 0.11, 0), mat: PM.lampGlow })
      }
      return parts
    },
  },
  {
    // 树：Lathe 锥度主干 + Tube 曲面分枝 + 带噪声的多簇树冠
    // 造型只由 (高度, 冠幅, 针叶) 决定 —— 同参数可实例化合批
    key: 'tree', 名称: '树', 适用: '园区', aliases: ['树木', '乔木', '松树', '树'],
    params: [{ k: '高度_m', label: '高度 m', def: 4, min: 1.5, max: 10, step: 0.1 }, { k: '冠幅_m', label: '冠幅 m', def: 2.4, min: 0.6, max: 5 }, { k: '针叶', label: '针叶(1/0)', def: 0, min: 0, max: 1, step: 1 }],
    defSize: 1,
    build(p, PM) {
      const h = p.高度_m, c = p.冠幅_m, parts = []
      const rnd = mulberry32(Math.round(h * 1000) * 13 + Math.round(c * 1000) * 7 + 3)
      const conifer = p.针叶 >= 0.5
      const trunkH = h * (conifer ? 0.32 : 0.46)
      // 主干：Lathe 锥度（底粗上细），轻微弯曲靠两段错位实现
      const prof = [[0.0, 0], [0.11, 0], [0.095, trunkH * 0.35], [0.075, trunkH * 0.7], [0.055, trunkH]]
        .map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y))
      const trunk = new THREE.LatheGeometry(prof, 10)
      trunk.translate(0, 0, 0)
      parts.push({ geom: trunk, mat: PM.trunk })
      const canopyY = trunkH + (h - trunkH) * (conifer ? 0.35 : 0.5)
      if (conifer) {
        // 针叶：5 层锥体，逐层收小、顶点略偏
        for (let i = 0; i < 5; i++) {
          const t = i / 4
          const r = c * (0.46 - 0.30 * t)
          const ch = h * (0.34 - 0.10 * t)
          const y = trunkH + (h - trunkH) * (0.06 + 0.66 * t) + ch * 0.28
          parts.push({ geom: pcone(r, ch, (rnd() - 0.5) * c * 0.10, y, 0, 9), mat: i % 2 ? PM.leafDark : PM.leaf })
        }
      } else {
        // 分枝：4 根 Tube（曲面枝干），从主干上部伸出，比"直筒树干"自然
        const branches = 4
        for (let i = 0; i < branches; i++) {
          const ang = (Math.PI * 2 * i) / branches + 0.5
          const len = c * (0.34 + rnd() * 0.10)
          const start = new THREE.Vector3(0, trunkH * (0.72 + rnd() * 0.12), 0)
          const mid = new THREE.Vector3(Math.cos(ang) * len * 0.55, start.y + h * 0.09, Math.sin(ang) * len * 0.55)
          const end = new THREE.Vector3(Math.cos(ang) * len, canopyY + (rnd() - 0.4) * h * 0.06, Math.sin(ang) * len)
          const curve = new THREE.CatmullRomCurve3([start, mid, end])
          parts.push({ geom: new THREE.TubeGeometry(curve, 6, 0.032, 5, false), mat: PM.trunk })
        }
        // 树冠：7 簇压扁球 + 顶点噪声（幅度 3%，破"完美球"）
        for (let i = 0; i < 7; i++) {
          const ang = (Math.PI * 2 * i) / 7 + 0.35
          const rr = c * (i === 0 ? 0.40 : 0.24 + rnd() * 0.10)
          const dist = i === 0 ? 0 : c * (0.20 + rnd() * 0.16)
          const g = new THREE.SphereGeometry(rr, 10, 7)
          const pos = g.attributes.position
          for (let k = 0; k < pos.count; k++) {
            const nx = (rnd() - 0.5) * rr * 0.10, ny = (rnd() - 0.5) * rr * 0.10, nz = (rnd() - 0.5) * rr * 0.10
            pos.setXYZ(k, pos.getX(k) + nx, pos.getY(k) + ny, pos.getZ(k) + nz)
          }
          g.computeVertexNormals()
          g.scale(1, 0.82, 1)
          g.translate(Math.cos(ang) * dist, canopyY + (rnd() - 0.45) * h * 0.10, Math.sin(ang) * dist)
          parts.push({ geom: g, mat: i % 3 === 0 ? PM.leafDark : PM.leaf })
        }
      }
      return parts
    },
  },
  {
    key: 'entranceSteps', 名称: '入口台阶', 适用: '园区/建筑入口', aliases: ['入口台阶', '台阶', '踏步'],
    params: [{ k: '宽_m', label: '宽 m', def: 1.8, min: 1.0, max: 4.0, step: 0.1 }, { k: '级数', label: '级数', def: 3, min: 1, max: 6, step: 1 }, { k: '踏步深_m', label: '踏步深 m', def: 0.30, min: 0.2, max: 0.45, step: 0.05 }, { k: '最下深_m', label: '最下一级深 m', def: 0.90, min: 0.3, max: 1.5, step: 0.1 }],
    defSize: 1.8,
    build(p, PM) { // 实心台阶：由外向内叠高，+Z 为向外的踏步方向（正面轴 +Z）
      const W = p.宽_m, n = Math.round(p.级数), d0 = p.最下深_m, dT = p.踏步深_m, h = 0.15, parts = []
      // 以原点对称建模（-总深/2 ~ +总深/2）：footprintOf 按对称足迹算，非对称会让体检误判穿墙
      const total = d0 + (n - 1) * dT
      let cum = -total / 2
      for (let i = 0; i < n; i++) {
        const d = i === 0 ? d0 : dT
        const H = (i + 1) * h
        parts.push({ geom: pkbox(W, H, d, 0, H / 2, cum + d / 2, 0.012), mat: PM.stone })
        cum += d
      }
      return parts
    },
  },
  {
    key: 'parasol', 名称: '遮阳伞', 适用: '园区/广场', aliases: ['遮阳伞', '阳伞', '太阳伞'],
    params: [{ k: '直径_m', label: '伞面直径 m', def: 2.5, min: 1.6, max: 4.0, step: 0.1 }, { k: '高_m', label: '高 m', def: 2.4, min: 2.0, max: 3.2, step: 0.1 }],
    defSize: 2.5,
    build(p, PM) { // 阳伞：金属伞杆 + 八边形伞面 + 顶珠（轴对称，无正面轴）
      const D = p.直径_m, H = p.高_m, parts = []
      parts.push({ geom: pcyl(0.035, 0.045, H - 0.35, 0, (H - 0.35) / 2, 0, 10), mat: PM.metalGalv })
      parts.push({ geom: pcyl(0.22, 0.26, 0.06, 0, 0.03, 0, 12), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.02, D / 2, 0.42, 0, H - 0.32, 0, 8), mat: PM.kayCream })
      parts.push({ geom: pcyl(0.02, D / 2, 0.20, 0, H - 0.52, 0, 8), mat: PM.terra })
      parts.push({ geom: psph(0.05, 0, H - 0.08, 0), mat: PM.metalDark })
      return parts
    },
  },
  {
    key: 'picnicTable', 名称: '户外桌', 适用: '园区/广场', aliases: ['户外桌', '野餐桌', '条桌'],
    params: [{ k: '长_m', label: '长 m', def: 1.8, min: 1.2, max: 2.6, step: 0.1 }, { k: '宽_m', label: '宽 m', def: 0.8, min: 0.6, max: 1.2, step: 0.1 }, { k: '高_m', label: '高 m', def: 0.75, min: 0.65, max: 0.85, step: 0.05 }],
    defSize: 1.8,
    build(p, PM) { // 户外桌：厚桌面 + 两侧长凳 + 交叉腿（轴对称）
      const L = p.长_m, W = p.宽_m, H = p.高_m, parts = []
      const t = 0.08
      parts.push({ geom: pkbox(L, t, W, 0, H - t / 2, 0, 0.015), mat: PM.wood })
      for (const sz of [1, -1]) {
        parts.push({ geom: pkbox(L, 0.06, 0.28, 0, 0.45, sz * (W / 2 + 0.30), 0.012), mat: PM.wood }) // 长凳
        for (const sx of [1, -1]) parts.push({ geom: pkbox(0.08, 0.45, 0.08, sx * (L / 2 - 0.15), 0.225, sz * (W / 2 + 0.30), 0.01), mat: PM.woodDark })
      }
      for (const sx of [1, -1]) {
        parts.push({ geom: pkbox(0.09, H - t, 0.09, sx * (L / 2 - 0.22), (H - t) / 2, W / 2 - 0.12, 0.01), mat: PM.woodDark })
        parts.push({ geom: pkbox(0.09, H - t, 0.09, sx * (L / 2 - 0.22), (H - t) / 2, -W / 2 + 0.12, 0.01), mat: PM.woodDark })
      }
      return parts
    },
  },
  {
    key: 'planterBox', 名称: '花箱', 适用: '园区/道路', aliases: ['花箱', '种植箱', '花槽'],
    params: [{ k: '长_m', label: '长 m', def: 1.2, min: 0.8, max: 2.0, step: 0.1 }, { k: '宽_m', label: '宽 m', def: 0.5, min: 0.35, max: 0.8, step: 0.05 }, { k: '高_m', label: '高 m', def: 0.6, min: 0.4, max: 0.9, step: 0.05 }],
    defSize: 1.2,
    build(p, PM) { // 花箱：木箱体 + 土面 + 三丛灌木 + 点状花（轴对称）
      const L = p.长_m, W = p.宽_m, H = p.高_m, parts = []
      const t = 0.05
      parts.push({ geom: pkbox(L, H, t, 0, H / 2, W / 2 - t / 2, 0.012), mat: PM.woodDark })
      parts.push({ geom: pkbox(L, H, t, 0, H / 2, -W / 2 + t / 2, 0.012), mat: PM.woodDark })
      for (const sx of [1, -1]) parts.push({ geom: pkbox(t, H, W - 2 * t, sx * (L / 2 - t / 2), H / 2, 0, 0.012), mat: PM.woodDark })
      parts.push({ geom: pkbox(L - 2 * t, 0.06, W - 2 * t, 0, H - 0.1, 0, 0.01), mat: PM.soil })
      for (let i = 0; i < 3; i++) {
        const x = -L / 2 + L * (0.22 + i * 0.28)
        parts.push({ geom: psph(0.16 + (i % 2) * 0.04, x, H + 0.04, 0), mat: PM.leaf })
        parts.push({ geom: psph(0.05, x + 0.06, H + 0.14, 0.03), mat: i % 2 ? PM.flowerRed : PM.flowerYellow })
      }
      return parts
    },
  },
  {
    key: 'pond', 名称: '水池', 适用: '园区', aliases: ['水池', '水景', '池塘', '水塘'],
    params: [{ k: '直径_m', label: '水面直径 m', def: 5.0, min: 2.5, max: 12.0, step: 0.5 }, { k: '深_m', label: '池深 m', def: 0.45, min: 0.2, max: 0.9, step: 0.05 }],
    defSize: 5.0,
    build(p, PM) { // 水池：石砌池壁（分段砌块，别做成实心圆柱，否则会把水面盖住）+ 池底 + 水面
      const D = p.直径_m, H = p.深_m, parts = []
      const rimT = 0.20, N = Math.max(16, Math.round(D * 6))
      parts.push({ geom: pcyl(D / 2, D / 2, 0.10, 0, 0.05, 0, 28), mat: PM.stone })          // 池底
      parts.push({ geom: pcyl(D / 2 - 0.04, D / 2 - 0.04, 0.04, 0, H - 0.06, 0, 28), mat: PM.water }) // 水面
      for (let i = 0; i < N; i++) { // 池壁砌块
        const a = (i / N) * Math.PI * 2
        const segW = (2 * Math.PI * D / 2) / N * 1.03
        const bx = Math.cos(a) * (D / 2 + rimT / 2), bz = Math.sin(a) * (D / 2 + rimT / 2)
        const g = pkbox(segW, H, rimT, 0, H / 2, 0, 0.012)
        g.rotateY(-a)
        g.translate(bx, 0, bz)
        parts.push({ geom: g, mat: PM.stone })
      }
      return parts
    },
  },
  {
    key: 'mound', 名称: '土丘', 适用: '园区', aliases: ['土丘', '土山', '缓坡', '丘'],
    params: [{ k: '直径_m', label: '底径 m', def: 7.0, min: 3.0, max: 16.0, step: 0.5 }, { k: '高_m', label: '高 m', def: 1.6, min: 0.4, max: 3.5, step: 0.1 }],
    defSize: 7.0,
    build(p, PM) { // 土丘：扁球体压在地面上（草面），顶上加几块石与一丛灌木
      const D = p.直径_m, H = p.高_m, parts = []
      const g = new THREE.SphereGeometry(D / 2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
      g.scale(1, H / (D / 2), 1)
      parts.push({ geom: g, mat: PM.leaf })
      parts.push({ geom: psph(0.36, D * 0.16, H * 0.82, D * 0.10), mat: PM.stone })
      parts.push({ geom: psph(0.26, -D * 0.20, H * 0.72, -D * 0.14), mat: PM.stone })
      parts.push({ geom: psph(0.5, -D * 0.10, H * 0.62, D * 0.22), mat: PM.leafDark })
      return parts
    },
  },
  {
    key: 'ramp', 名称: '坡道', 适用: '园区/建筑入口', aliases: ['坡道', '无障碍坡道', '斜坡'],
    params: [{ k: '长_m', label: '长 m', def: 3.6, min: 2.0, max: 8.0, step: 0.2 }, { k: '宽_m', label: '宽 m', def: 1.4, min: 1.0, max: 2.4, step: 0.1 }, { k: '高_m', label: '高差 m', def: 0.45, min: 0.15, max: 1.2, step: 0.05 }],
    defSize: 3.6,
    build(p, PM) { // 无障碍坡道：楔形坡面 + 两侧矮挡边（+Z 为上行方向）
      const L = p.长_m, W = p.宽_m, H = p.高_m, parts = []
      const shape = new THREE.Shape()
      shape.moveTo(-L / 2, 0); shape.lineTo(L / 2, 0); shape.lineTo(L / 2, H); shape.closePath()
      const g = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false })
      g.translate(0, 0, -W / 2); g.rotateY(0)
      parts.push({ geom: g, mat: PM.stone })
      for (const sx of [1, -1]) parts.push({ geom: pkbox(L, 0.12, 0.08, 0, 0.06, sx * (W / 2 - 0.04), 0.01), mat: PM.stone })
      return parts
    },
  },
  {
    key: 'parkingBay', 名称: '停车位', 适用: '园区/道路', aliases: ['停车位', '车位', '车位线'],
    params: [{ k: '长_m', label: '长 m', def: 5.5, min: 4.5, max: 6.5, step: 0.1 }, { k: '宽_m', label: '宽 m', def: 2.5, min: 2.0, max: 3.2, step: 0.1 }],
    defSize: 5.5,
    build(p, PM) { // 车位标线：三面白线（临路一侧留开口），高 0.01 贴合地面
      const L = p.长_m, W = p.宽_m, t = 0.08, h = 0.012, parts = []
      const line = (w, d, x, z) => parts.push({ geom: pkbox(w, h, d, x, h / 2, z, 0.004), mat: PM.white })
      line(t, W, -L / 2 + t / 2, 0)      // 左线
      line(t, W, L / 2 - t / 2, 0)       // 右线
      line(L, t, 0, -W / 2 + t / 2)      // 后线（临路一侧开口）
      return parts
    },
  },
  {
    key: 'signpost', 名称: '指示牌', 适用: '园区/道路', aliases: ['指示牌', '标识牌', '导视牌'],
    params: [{ k: '高_m', label: '高 m', def: 2.2, min: 1.6, max: 3.0, step: 0.1 }, { k: '牌宽_m', label: '牌宽 m', def: 0.9, min: 0.5, max: 1.4, step: 0.1 }],
    defSize: 2.2,
    build(p, PM) { // 指示牌：双立柱 + 横牌面 + 顶部色带（+Z 正面）
      const H = p.高_m, W = p.牌宽_m, parts = []
      for (const sx of [1, -1]) parts.push({ geom: pkbox(0.06, H, 0.06, sx * (W / 2 - 0.04), H / 2, 0, 0.01), mat: PM.metalGalv })
      parts.push({ geom: pkbox(W, 0.55, 0.05, 0, H - 0.42, 0, 0.012), mat: PM.white })
      parts.push({ geom: pkbox(W, 0.12, 0.055, 0, H - 0.16, 0, 0.012), mat: PM.terra })
      parts.push({ geom: pkbox(W * 0.6, 0.06, 0.06, 0, H - 0.52, 0, 0.012), mat: PM.metalDark })
      return parts
    },
  },
  {
    key: 'hedge', 名称: '绿篱', 适用: '园区', aliases: ['绿篱', '围篱', '树篱'],
    params: [{ k: '长_m', label: '段长 m', def: 2.0, min: 1.0, max: 4.0, step: 0.1 }, { k: '高_m', label: '高 m', def: 1.2, min: 0.6, max: 2.0, step: 0.1 }, { k: '深_m', label: '深 m', def: 0.5, min: 0.3, max: 0.9, step: 0.05 }],
    defSize: 2.0,
    build(p, PM) { // 修剪绿篱段：主矩形 + 顶部微起伏 + 底部深色压边（无正面轴，轴对称）
      const L = p.长_m, H = p.高_m, D = p.深_m, parts = []
      parts.push({ geom: pkbox(L, H - 0.10, D, 0, (H - 0.10) / 2 + 0.02, 0, 0.02), mat: PM.leafDark })
      parts.push({ geom: pkbox(L - 0.06, 0.10, D - 0.06, 0, H - 0.03, 0, 0.03), mat: PM.leaf })
      parts.push({ geom: pkbox(L - 0.10, 0.16, D + 0.04, 0, 0.08, 0, 0.02), mat: PM.leafDark })
      for (let i = 0; i < 3; i++) { // 顶部三处起伏（确定性，不用随机）
        const x = -L / 2 + L * (0.25 + i * 0.25)
        parts.push({ geom: psph(0.22 + (i % 2) * 0.06, x, H - 0.04, 0), mat: PM.leaf })
      }
      return parts
    },
  },
  {
    key: 'bush', 名称: '灌木丛', 适用: '园区', aliases: ['灌木丛', '绿篱', '灌木'],
    params: [{ k: '冠幅_m', label: '冠幅 m', def: 0.8, min: 0.3, max: 2 }],
    defSize: 0.8,
    build(p, PM) {
      // 簇状灌木：主球 + 4 个错落副球（形状只由 冠幅_m 决定 → 同参数仍可实例化合批）
      const r = p.冠幅_m / 2, parts = []
      const rnd = mulberry32(Math.round(p.冠幅_m * 1000) * 13 + 7)
      const main = new THREE.SphereGeometry(r, 10, 7)
      main.scale(1, 0.62, 1); main.translate(0, r * 0.62, 0)
      parts.push({ geom: main, mat: PM.leaf })
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4 + 0.6
        const rr = r * (0.52 + rnd() * 0.16)
        const g = new THREE.SphereGeometry(rr, 8, 6)
        g.scale(1, 0.6, 1)
        g.translate(Math.cos(ang) * r * 0.62, rr * 0.55 + r * 0.12, Math.sin(ang) * r * 0.62)
        parts.push({ geom: g, mat: i % 2 ? PM.leafDark : PM.leaf })
      }
      return parts
    },
  },
  {
    key: 'bench', 名称: '长椅', 适用: '园区', aliases: ['长椅'],
    params: [{ k: '长度_m', label: '长度 m', def: 1.6, min: 0.8, max: 3 }],
    defSize: 1.6,
    build(p, PM) {
      const L = p.长度_m, parts = []
      // 座面 3 条板 + 靠背 2 条板（板间留缝）：一整块木板看起来像"水泥台"，条板才对
      const slatT = 0.045, gap = 0.022, seatD = 0.5
      for (let i = 0; i < 3; i++) {
        const d = (seatD - gap * 2) / 3
        const z = -seatD / 2 + d / 2 + i * (d + gap)
        parts.push({ geom: pbox(L, slatT, d, 0, 0.45, z), mat: PM.wood })
      }
      const backH = 0.42, backD = 0.045
      for (let i = 0; i < 2; i++) {
        const h = (backH - gap) / 2
        const y = 0.45 + 0.03 + h / 2 + i * (h + gap)
        parts.push({ geom: pbox(L, h, backD, 0, y, -0.24), mat: PM.wood })
      }
      // 两侧金属支架 + 后腿斜撑（原来只有两片竖板）
      for (const s of [1, -1]) {
        const x = s * (L / 2 - 0.12)
        parts.push({ geom: pbox(0.07, 0.45, 0.46, x, 0.225, 0), mat: PM.metalDark })
        parts.push({ geom: pbox(0.06, backH + 0.06, 0.05, x, 0.45 + (backH + 0.06) / 2, -0.26), mat: PM.metalDark })
      }
      return parts
    },
  },
  {
    // 小汽车：侧面轮廓挤出（机盖→风挡→车顶→后风挡，带倒角）替代长方体车身
    key: 'car', 名称: '小汽车', 适用: '园区', aliases: ['汽车', '轿车', '车辆', '车'],
    params: [{ k: '长度_m', label: '长度 m', def: 4.2, min: 3, max: 6, step: 0.1 }, { k: '颜色', label: '颜色', def: '红', options: ['红', '黄', '蓝', '绿', '白', '黑'] }],
    defSize: 1.9,
    build(p, PM) {
      const L = p.长度_m, w = L * 0.42
      const col = PM['plastic' + (p.颜色 || '红')] || PM.plasticRed
      const parts = []
      const y0 = 0.34, bodyH = 0.46
      // 侧面轮廓：前保险杠 → 机盖 → 前风挡 → 车顶 → 后风挡 → 行李厢 → 后保险杠
      const sh = new THREE.Shape()
      sh.moveTo(-L * 0.47, y0)
      sh.lineTo(L * 0.47, y0)
      sh.lineTo(L * 0.47, y0 + bodyH * 0.62)
      sh.quadraticCurveTo(L * 0.40, y0 + bodyH * 0.95, L * 0.30, y0 + bodyH * 0.95)   // 机盖前缘
      sh.lineTo(L * 0.20, y0 + bodyH * 0.95)
      sh.lineTo(L * 0.11, y0 + bodyH * 1.55)                                          // 前风挡
      sh.lineTo(-L * 0.16, y0 + bodyH * 1.58)                                         // 车顶
      sh.lineTo(-L * 0.30, y0 + bodyH * 1.02)                                         // 后风挡
      sh.lineTo(-L * 0.44, y0 + bodyH * 0.98)
      sh.quadraticCurveTo(-L * 0.47, y0 + bodyH * 0.7, -L * 0.47, y0 + bodyH * 0.4)
      sh.closePath()
      const body = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 4 })
      body.translate(0, 0, -w / 2)
      parts.push({ geom: body, mat: col })
      // 车窗：贴在车顶下方的深色带（比"整块玻璃盒子"更像车）
      const glassBand = new THREE.BoxGeometry(L * 0.30, bodyH * 0.52, w * 0.90)
      glassBand.translate(-L * 0.02, y0 + bodyH * 1.16, 0)
      parts.push({ geom: glassBand, mat: PM.glass })
      // 车轮 + 轮毂
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        const g = pcyl(0.30, 0.30, 0.20, 0, 0, 0, 14); g.rotateX(Math.PI / 2)
        g.translate(sx * L * 0.29, 0.30, sz * (w / 2 - 0.07))
        parts.push({ geom: g, mat: PM.tire })
        const hub = pcyl(0.14, 0.14, 0.215, 0, 0, 0, 10); hub.rotateX(Math.PI / 2)
        hub.translate(sx * L * 0.29, 0.30, sz * (w / 2 - 0.07))
        parts.push({ geom: hub, mat: PM.metalGalv })
      }
      // 灯组 + 保险杠
      for (const sz of [1, -1]) {
        parts.push({ geom: pbox(0.07, 0.12, 0.20, L * 0.455, y0 + 0.20, sz * w * 0.30), mat: PM.white })
        parts.push({ geom: pbox(0.06, 0.10, 0.18, -L * 0.455, y0 + 0.22, sz * w * 0.30), mat: PM.plasticRed })
      }
      parts.push({ geom: pbox(0.10, 0.14, w * 0.96, L * 0.47, y0 - 0.02, 0), mat: PM.metalDark })
      parts.push({ geom: pbox(0.10, 0.14, w * 0.96, -L * 0.47, y0 - 0.02, 0), mat: PM.metalDark })
      return parts
    },
  },
  {
    key: 'trashBin', 名称: '垃圾桶', 适用: '园区', aliases: ['垃圾桶', '垃圾箱'],
    params: [{ k: '高度_m', label: '高度 m', def: 0.85, min: 0.5, max: 1.2, step: 0.05 }],
    defSize: 0.6,
    build(p, PM) {
      const h = p.高度_m, parts = []
      parts.push({ geom: pcyl(0.2, 0.24, 0.06, 0, 0.03, 0), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.26, 0.22, h * 0.82, 0, h * 0.41 + 0.06, 0), mat: PM.plasticGreen })
      parts.push({ geom: pcyl(0.28, 0.28, 0.06, 0, h * 0.82 + 0.09, 0), mat: PM.metalDark })
      return parts
    },
  },
  {
    key: 'flowerBed', 名称: '花坛', 适用: '园区', aliases: ['花坛', '花箱'],
    params: [{ k: '长度_m', label: '长度 m', def: 2, min: 0.6, max: 5 }, { k: '宽度_m', label: '宽度 m', def: 0.8, min: 0.4, max: 1.6 }],
    defSize: 2,
    build(p, PM) {
      const L = p.长度_m, W = p.宽度_m, parts = []
      parts.push({ geom: pbox(L, 0.24, W, 0, 0.14, 0), mat: PM.soil })
      parts.push({ geom: pbox(L, 0.3, 0.06, 0, 0.15, W / 2 - 0.03), mat: PM.wood })
      parts.push({ geom: pbox(L, 0.3, 0.06, 0, 0.15, -(W / 2 - 0.03)), mat: PM.wood })
      parts.push({ geom: pbox(0.06, 0.3, W, L / 2 - 0.03, 0.15, 0), mat: PM.wood })
      parts.push({ geom: pbox(0.06, 0.3, W, -(L / 2 - 0.03), 0.15, 0), mat: PM.wood })
      const n = Math.max(3, Math.round(L / 0.45))
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + 0.3 + (i * (L - 0.6)) / (n - 1)
        parts.push({ geom: psph(0.09, x, 0.32, (i % 2 ? 1 : -1) * W * 0.18), mat: i % 2 ? PM.flowerRed : PM.flowerYellow })
      }
      return parts
    },
  },
  {
    key: 'table', 名称: '桌子', 适用: '房间/楼层', aliases: ['方桌', '桌子', '桌'],
    params: [{ k: '长_m', label: '长 m', def: 1.4, min: 0.5, max: 3 }, { k: '宽_m', label: '宽 m', def: 0.8, min: 0.4, max: 1.6 }, { k: '高_m', label: '高 m', def: 0.75, min: 0.5, max: 1.1 }],
    defSize: 1.4,
    build(p, PM) { // KayKit 桌：厚面板 + 暗色围裙 + 四粗腿，腿内缩
      const L = p.长_m, W = p.宽_m, H = p.高_m, parts = []
      const topT = Math.min(0.09, H * 0.16)
      const aprT = Math.min(0.1, H * 0.18)
      const legW = Math.max(0.055, Math.min(0.09, L * 0.05))
      const inset = legW + 0.035
      const legH = H - topT - aprT
      parts.push({ geom: pkbox(L, topT, W, 0, H - topT / 2, 0, Math.min(0.025, topT / 3)), mat: PM.wood })
      parts.push({ geom: pkbox(L - 2 * inset + legW, aprT, W - 2 * inset + legW, 0, H - topT - aprT / 2, 0, 0.014), mat: PM.woodDark })
      for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geom: pkbox(legW, legH, legW, sx * (L / 2 - inset), legH / 2, sz * (W / 2 - inset), 0.012), mat: PM.woodDark })
      return parts
    },
  },
  {
    key: 'chair', 名称: '椅子', 适用: '房间/楼层', aliases: ['椅子', '座椅', '椅'],
    params: [{ k: '座高_m', label: '座高 m', def: 0.45, min: 0.3, max: 0.6, step: 0.05 }, { k: '靠背高_m', label: '靠背高 m', def: 0.45, min: 0.2, max: 0.7, step: 0.05 }],
    defSize: 0.5,
    build(p, PM) { // KayKit 椅：厚座面 + 四短粗腿 + 双柱靠背带两道横档
      const sh = p.座高_m, bh = p.靠背高_m, W = 0.46, D = 0.46, parts = []
      const seatT = 0.09, legW = 0.07
      const legH = Math.max(0.05, sh - seatT)
      parts.push({ geom: pkbox(W, seatT, D, 0, sh - seatT / 2, 0, 0.02), mat: PM.wood })
      for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geom: pkbox(legW, legH, legW, sx * (W / 2 - 0.1), legH / 2, sz * (D / 2 - 0.1), 0.01), mat: PM.woodDark })
      const pW = 0.08, pT = 0.06, backZ = -(D / 2 - 0.07)
      for (const sx of [1, -1]) parts.push({ geom: pkbox(pW, bh, pT, sx * (W / 2 - 0.09), legH + bh / 2, backZ, 0.012), mat: PM.woodDark })
      for (const f of [0.3, 0.72]) parts.push({ geom: pkbox(W - 0.18, 0.1, 0.045, 0, legH + bh * f, backZ + 0.012, 0.01), mat: PM.wood })
      return parts
    },
  },
  {
    key: 'bed', 名称: '床', 适用: '房间', aliases: ['床'],
    params: [{ k: '长_m', label: '长 m', def: 2.0, min: 1.2, max: 2.4 }, { k: '宽_m', label: '宽 m', def: 1.5, min: 0.8, max: 2.2 }],
    defSize: 2,
    build(p, PM) { // KayKit 床：厚床体 + 床垫 + 床头板（双柱/面板/顶档）+ 床尾矮柱 + 双枕头
      const L = p.长_m, W = p.宽_m, parts = []
      const platT = 0.3, base0 = 0.1
      parts.push({ geom: pkbox(W - 0.02, platT, L - 0.02, 0, base0 + platT / 2, 0, 0.025), mat: PM.woodDark })
      parts.push({ geom: pkbox(W - 0.12, 0.16, L - 0.24, 0, base0 + platT + 0.08, 0, 0.045), mat: PM.white })
      const postW = 0.1, headH = 0.85
      for (const sx of [1, -1]) parts.push({ geom: pkbox(postW, headH, postW, sx * (W / 2 - 0.05), base0 + headH / 2, -(L / 2 - 0.05), 0.015), mat: PM.woodDark })
      parts.push({ geom: pkbox(W - 0.24, 0.42, 0.06, 0, 0.52, -(L / 2 - 0.055), 0.012), mat: PM.wood })
      parts.push({ geom: pkbox(W - 0.2, 0.07, 0.08, 0, base0 + headH + 0.035, -(L / 2 - 0.05), 0.015), mat: PM.woodDark })
      for (const sx of [1, -1]) parts.push({ geom: pkbox(postW, 0.24, postW, sx * (W / 2 - 0.05), base0 + 0.12, L / 2 - 0.05, 0.012), mat: PM.woodDark })
      const pw = Math.min(0.62, W / 2 - 0.12)
      if (pw > 0.2) for (const sx of [1, -1]) parts.push({ geom: pkbox(pw, 0.13, 0.36, sx * (W / 4), base0 + platT + 0.16 + 0.065, -(L / 2 - 0.5), 0.05), mat: PM.kayCream })
      return parts
    },
  },
  {
    // 展示柜：门框分格 + 层板牙条 + 底座踢脚，比"整块玻璃"更像家具
    key: 'displayCase', 名称: '展示柜', 适用: '房间/楼层', aliases: ['展示柜', '陈列柜', '博古架'],
    params: [{ k: '长_m', label: '长 m', def: 1.4, min: 0.8, max: 2.4, step: 0.1 }, { k: '高_m', label: '高 m', def: 2.0, min: 1.4, max: 2.4, step: 0.1 }, { k: '层数', label: '层数', def: 3, min: 2, max: 5, step: 1 }],
    defSize: 1.4,
    build(p, PM) {
      const L = p.长_m, H = p.高_m, D = 0.42, n = Math.round(p.层数), t = 0.045, parts = []
      const inner = H - 0.10 - t
      // 侧板 + 顶板 + 底座（大倒角）
      for (const sx of [1, -1]) parts.push({ geom: pkbox(t, H, D, sx * (L / 2 - t / 2), H / 2, 0, 0.016), mat: PM.woodDark })
      parts.push({ geom: pkbox(L, t, D, 0, H - t / 2, 0, 0.016), mat: PM.wood })
      parts.push({ geom: pkbox(L - 0.02, 0.10, D + 0.02, 0, 0.05, 0, 0.014), mat: PM.woodDark })
      // 背板
      parts.push({ geom: pkbox(L - 2 * t, inner, 0.018, 0, 0.10 + inner / 2, -D / 2 + 0.012, 0.006), mat: PM.woodDark })
      // 层板 + 牙条（前沿一道细条，柜子有"厚度"）
      for (let i = 1; i < n; i++) {
        const y = 0.10 + (inner / n) * i
        parts.push({ geom: pkbox(L - 2 * t - 0.02, 0.032, D - 0.05, 0, y, 0, 0.01), mat: PM.wood })
        parts.push({ geom: pkbox(L - 2 * t - 0.02, 0.018, 0.02, 0, y - 0.024, D / 2 - 0.035, 0.004), mat: PM.woodDark })
      }
      // 玻璃门：双开，各分 2 格（十字分格条）
      for (const sx of [1, -1]) {
        const doorW = (L - 2 * t) / 2 - 0.008
        const cxDoor = sx * (L / 4)
        parts.push({ geom: pbox(doorW - 0.02, inner - 0.03, 0.014, cxDoor, 0.10 + inner / 2, D / 2 - 0.028), mat: PM.glass })
        // 分格条：竖 1 + 横 1
        parts.push({ geom: pkbox(0.016, inner - 0.03, 0.02, cxDoor, 0.10 + inner / 2, D / 2 - 0.02, 0.004), mat: PM.woodDark })
        parts.push({ geom: pkbox(doorW - 0.02, 0.016, 0.02, cxDoor, 0.10 + inner * 0.55, D / 2 - 0.02, 0.004), mat: PM.woodDark })
        // 门框：四边
        parts.push({ geom: pkbox(doorW, 0.03, 0.022, cxDoor, 0.10 + 0.015, D / 2 - 0.022, 0.006), mat: PM.woodDark })
        parts.push({ geom: pkbox(doorW, 0.03, 0.022, cxDoor, 0.10 + inner - 0.015, D / 2 - 0.022, 0.006), mat: PM.woodDark })
        for (const ex of [-1, 1]) parts.push({ geom: pkbox(0.03, inner, 0.022, cxDoor + ex * (doorW / 2 - 0.015), 0.10 + inner / 2, D / 2 - 0.022, 0.006), mat: PM.woodDark })
        // 拉手
        parts.push({ geom: pcyl(0.008, 0.008, 0.14, cxDoor - sx * (doorW / 2 - 0.05), 0.10 + inner / 2, D / 2 - 0.005, 8), mat: PM.metalGalv })
      }
      return parts
    },
  },
  {
    key: 'sofa', 名称: '沙发', 适用: '房间/楼层', aliases: ['沙发'],
    params: [{ k: '长度_m', label: '长度 m', def: 1.8, min: 1, max: 3 }],
    defSize: 1.8,
    build(p, PM) { // KayKit 沙发：座体 + 双扶手 + 靠背 + 分坐垫 + 靠枕 + 四脚
      const L = p.长度_m, D = 0.8, parts = []
      parts.push({ geom: pkbox(L, 0.42, D, 0, 0.25, 0, 0.025), mat: PM.kayFabric })
      // 四脚（离地 4cm，近景不再"贴地一块"）
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        parts.push({ geom: pkbox(0.06, 0.06, 0.06, sx * (L / 2 - 0.12), 0.03, sz * (D / 2 - 0.12), 0.006), mat: PM.woodDark })
      }
      const armW = Math.min(0.18, L * 0.12)
      for (const sx of [1, -1]) parts.push({ geom: pkbox(armW, 0.3, D, sx * (L / 2 - armW / 2), 0.6, 0, 0.02), mat: PM.kayFabric })
      parts.push({ geom: pkbox(L, 0.55, 0.16, 0, 0.73, -(D / 2 - 0.08), 0.02), mat: PM.kayFabric })
      const cw = Math.max(0.2, L - 2 * armW)
      // 坐垫分段：长沙发 3 段、短沙发 2 段（每段之间留 3cm 缝，有"坐垫"感）
      const n = Math.max(2, Math.round(cw / 0.85))
      const gap = 0.03, seatW = (cw - gap * (n - 1)) / n
      for (let i = 0; i < n; i++) {
        const x = -cw / 2 + seatW / 2 + i * (seatW + gap)
        parts.push({ geom: pkbox(seatW, 0.16, D * 0.62, x, 0.54, 0.06, 0.04), mat: PM.kayCream })
        parts.push({ geom: pkbox(seatW * 0.94, 0.32, 0.11, x, 0.8, -(D / 2 - 0.17), 0.035), mat: PM.kayCream })
      }
      // 一个靠枕（确定性放在一侧）
      parts.push({ geom: pkbox(0.3, 0.26, 0.1, cw / 2 - 0.2, 0.62, -(D / 2 - 0.26), 0.05), mat: PM.kayFabric })
      return parts
    },
  },
  {
    // 精修版沙发（A/B 用）：车削木腿 + 大倒角座体/扶手/靠背 + 顶点噪声坐垫与靠枕
    // 目的：验证「不用 3D 生成模型，只靠更强参数化几何」能把 CG 感降多少
    key: 'sofaHQ', 名称: '沙发·精', 适用: '房间/楼层', aliases: ['精修沙发'],
    params: [{ k: '长度_m', label: '长度 m', def: 1.8, min: 1, max: 3 }],
    defSize: 1.8,
    build(p, PM) {
      const L = p.长度_m, D = 0.82, parts = []
      const rnd = mulberry32(Math.round(L * 1000) * 17 + 5)
      const legH = 0.14, bodyH = 0.30
      const armW = Math.min(0.19, L * 0.12)
      const bodyY = legH + bodyH / 2
      // 车削木腿：10 点轮廓旋转体（替代直方腿）
      const profile = [[0.0, 0], [0.028, 0], [0.034, 0.010], [0.024, 0.026], [0.022, 0.048],
        [0.030, 0.072], [0.024, 0.096], [0.019, 0.116], [0.026, 0.132], [0.030, legH]]
        .map(([r, h]) => new THREE.Vector2(Math.max(r, 0.001), h))
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        const g = new THREE.LatheGeometry(profile.map((v) => v.clone()), 12)
        g.translate(sx * (L / 2 - 0.15), 0, sz * (D / 2 - 0.15))
        parts.push({ geom: g, mat: PM.woodDark })
      }
      // 座体 / 扶手 / 靠背：倒角 3–4.5cm（比原来的 2–2.5cm 更圆润）
      parts.push({ geom: pkbox(L, bodyH, D, 0, bodyY, 0, 0.03), mat: PM.kayFabric })
      for (const sx of [1, -1]) {
        parts.push({ geom: pkbox(armW, 0.32, D, sx * (L / 2 - armW / 2), legH + bodyH + 0.10, 0, 0.045), mat: PM.kayFabric })
      }
      parts.push({ geom: pkbox(L, 0.48, 0.16, 0, legH + bodyH + 0.16, -(D / 2 - 0.08), 0.035), mat: PM.kayFabric })
      // 坐垫 2 段 + 靠垫 2 段：顶点噪声（≈2%）压出织物起伏
      const cw = Math.max(0.2, L - 2 * armW)
      const n = 2, gap = 0.03, seatW = (cw - gap * (n - 1)) / n
      const noisy = (g) => {
        const pos = g.attributes.position
        for (let i = 0; i < pos.count; i++) {
          pos.setXYZ(i, pos.getX(i) + (rnd() - 0.5) * 0.016, pos.getY(i) + (rnd() - 0.5) * 0.012, pos.getZ(i) + (rnd() - 0.5) * 0.016)
        }
        g.computeVertexNormals(); return g
      }
      for (let i = 0; i < n; i++) {
        const x = -cw / 2 + seatW / 2 + i * (seatW + gap)
        const seatGeom = noisy(new THREE.BoxGeometry(seatW, 0.16, D * 0.62, 6, 2, 4))
        seatGeom.translate(x, legH + bodyH + 0.10, 0.05)
        parts.push({ geom: seatGeom, mat: PM.kayCream })
        const backGeom = noisy(new THREE.BoxGeometry(seatW * 0.94, 0.32, 0.11, 5, 3, 2))
        backGeom.translate(x, legH + bodyH + 0.30, -(D / 2 - 0.17))
        parts.push({ geom: backGeom, mat: PM.kayCream })
      }
      // 靠枕：斜置
      const pil = noisy(new THREE.BoxGeometry(0.30, 0.26, 0.10, 4, 3, 2))
      pil.rotateZ(0.18)
      pil.translate(cw / 2 - 0.22, legH + bodyH + 0.24, -(D / 2 - 0.26))
      parts.push({ geom: pil, mat: PM.kayFabric })
      return parts
    },
  },
  {
    key: 'chandelier', 名称: '吊灯', 适用: '楼层/房间', aliases: ['吊灯'],
    params: [{ k: '直径_m', label: '直径 m', def: 0.6, min: 0.3, max: 1.5, step: 0.05 }, { k: '悬挂点高_m', label: '悬挂点高 m(绝对)', def: 2.7, min: 2, max: 6, step: 0.05 }],
    defSize: 0.6,
    build(p, PM) {
      const d = p.直径_m, hang = p.悬挂点高_m, parts = []
      parts.push({ geom: pbox(0.12, 0.03, 0.12, 0, hang, 0), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.015, 0.015, 0.35, 0, hang - 0.175, 0), mat: PM.metalDark })
      parts.push({ geom: pcyl(d / 2, d / 5, d * 0.4, 0, hang - 0.35 - d * 0.2, 0), mat: PM.white })
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2
        parts.push({ geom: psph(d * 0.08, Math.cos(a) * d * 0.22, hang - 0.35 - d * 0.42, Math.sin(a) * d * 0.22), mat: PM.lampGlow })
      }
      return parts
    },
  },
  {
    key: 'receptionDesk', 名称: '接待台', 适用: '楼层/房间', aliases: ['接待台', '前台'],
    params: [{ k: '长度_m', label: '长度 m', def: 2.4, min: 1.2, max: 4 }, { k: '高度_m', label: '高度 m', def: 1.05, min: 0.8, max: 1.3, step: 0.05 }],
    defSize: 2.4,
    build(p, PM) {
      const L = p.长度_m, H = p.高度_m, parts = []
      parts.push({ geom: pbox(L, H - 0.06, 0.55, 0, (H - 0.06) / 2, 0), mat: PM.woodDark })
      parts.push({ geom: pbox(L + 0.12, 0.05, 0.68, 0, H - 0.025, 0), mat: PM.white })
      return parts
    },
  },
  {
    key: 'cabinet', 名称: '橱柜', 适用: '房间/楼层', aliases: ['橱柜', '柜子', '边柜', '柜'],
    params: [{ k: '长_m', label: '长 m', def: 1.6, min: 0.8, max: 3 }, { k: '宽_m', label: '宽 m(深)', def: 0.5, min: 0.3, max: 0.8 }, { k: '高_m', label: '高 m', def: 0.9, min: 0.6, max: 1.6, step: 0.05 }],
    defSize: 1.6,
    build(p, PM) { // KayKit 橱柜：四矮脚 + 柜体 + 挑出顶板 + 双门 + 圆钮
      const L = p.长_m, W = p.宽_m, H = p.高_m, parts = []
      const footH = 0.12, topT = 0.14
      for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geom: pkbox(0.12, footH, 0.12, sx * (L / 2 - 0.12), footH / 2, sz * (W / 2 - 0.12), 0.015), mat: PM.woodDark })
      const bodyB = footH, bodyT = H - topT
      parts.push({ geom: pkbox(L - 0.06, bodyT - bodyB, W - 0.06, 0, (bodyT + bodyB) / 2, 0, 0.02), mat: PM.wood })
      parts.push({ geom: pkbox(L, topT, W + 0.04, 0, H - topT / 2, 0, 0.02), mat: PM.wood })
      const doorW = (L - 0.2) / 2
      for (const sx of [1, -1]) {
        parts.push({ geom: pkbox(doorW - 0.04, bodyT - bodyB - 0.1, 0.05, sx * (doorW / 2 + 0.05), (bodyT + bodyB) / 2, W / 2 - 0.05, 0.012), mat: PM.woodDark })
        parts.push({ geom: pkbox(0.05, 0.05, 0.06, sx * 0.1, (bodyT + bodyB) / 2, W / 2 - 0.02, 0.012), mat: PM.woodDark })
      }
      return parts
    },
  },
  {
    key: 'floorLamp', 名称: '落地灯', 适用: '房间/楼层', aliases: ['落地灯', '立灯'],
    params: [{ k: '高_m', label: '高 m', def: 1.6, min: 1, max: 2.2, step: 0.05 }],
    defSize: 0.5,
    build(p, PM) { // KayKit 落地灯：重底座 + 细杆 + 大喇叭灯罩
      const H = p.高_m, parts = []
      parts.push({ geom: pcyl(0.14, 0.17, 0.06, 0, 0.03, 0, 16), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.018, 0.028, H - 0.42, 0, 0.06 + (H - 0.42) / 2, 0, 10), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.3, 0.19, 0.3, 0, H - 0.21, 0, 18), mat: PM.kayCream })
      parts.push({ geom: pcyl(0.26, 0.26, 0.04, 0, H - 0.38, 0, 18), mat: PM.lampGlow })
      return parts
    },
  },
  {
    key: 'tableLamp', 名称: '台灯', 适用: '房间/楼层', aliases: ['台灯'],
    params: [{ k: '高_m', label: '高 m', def: 0.45, min: 0.25, max: 0.8, step: 0.05 }],
    defSize: 0.4,
    build(p, PM) { // KayKit 台灯：厚圆底座 + 细颈 + 小灯罩
      const H = p.高_m, parts = []
      parts.push({ geom: pcyl(0.13, 0.15, 0.07, 0, 0.035, 0, 16), mat: PM.woodDark })
      parts.push({ geom: pcyl(0.018, 0.024, H - 0.2, 0, 0.07 + (H - 0.2) / 2, 0, 10), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.17, 0.11, 0.15, 0, H - 0.1, 0, 18), mat: PM.kayCream })
      parts.push({ geom: pcyl(0.15, 0.15, 0.03, 0, H - 0.19, 0, 18), mat: PM.lampGlow })
      return parts
    },
  },
  {
    key: 'stool', 名称: '凳子', 适用: '房间/楼层', aliases: ['凳子', '方凳', '板凳'],
    params: [{ k: '座高_m', label: '座高 m', def: 0.45, min: 0.3, max: 0.6, step: 0.05 }],
    defSize: 0.4,
    build(p, PM) { // KayKit 凳：厚座面 + 四粗腿（椅子的无靠背版）
      const sh = p.座高_m, parts = []
      parts.push({ geom: pkbox(0.4, 0.09, 0.4, 0, sh - 0.045, 0, 0.018), mat: PM.wood })
      for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geom: pkbox(0.07, sh - 0.09, 0.07, sx * 0.13, (sh - 0.09) / 2, sz * 0.13, 0.01), mat: PM.woodDark })
      return parts
    },
  },
  {
    key: 'coffeeTable', 名称: '茶几', 适用: '房间/楼层', aliases: ['茶几', '矮桌'],
    params: [{ k: '长_m', label: '长 m', def: 1.2, min: 0.6, max: 2.2 }, { k: '宽_m', label: '宽 m', def: 0.6, min: 0.35, max: 1 }],
    defSize: 1.2,
    build(p, PM) { // KayKit 矮桌：厚面板 + 两侧板腿
      const L = p.长_m, W = p.宽_m, H = 0.42, parts = []
      parts.push({ geom: pkbox(L, 0.09, W, 0, H - 0.045, 0, 0.02), mat: PM.wood })
      for (const sx of [1, -1]) parts.push({ geom: pkbox(0.08, H - 0.09, W - 0.06, sx * (L / 2 - 0.08), (H - 0.09) / 2, 0, 0.014), mat: PM.woodDark })
      // 下层板：茶几不再是"一块板两条腿"，近景有层次
      parts.push({ geom: pkbox(L - 0.22, 0.05, W - 0.12, 0, 0.14, 0, 0.012), mat: PM.woodDark })
      // 底部四脚垫
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        parts.push({ geom: pkbox(0.07, 0.04, 0.07, sx * (L / 2 - 0.09), 0.02, sz * (W / 2 - 0.06), 0.008), mat: PM.woodDark })
      }
      return parts
    },
  },
  {
    key: 'rug', 名称: '地毯', 适用: '房间/楼层', aliases: ['地毯', '毯子'],
    params: [{ k: '长_m', label: '长 m', def: 2, min: 0.8, max: 5 }, { k: '宽_m', label: '宽 m', def: 1.4, min: 0.5, max: 3 }],
    defSize: 2,
    build(p, PM) { // KayKit 地毯：薄毯体 + 四边撞色包边
      const L = p.长_m, W = p.宽_m, parts = []
      parts.push({ geom: pkbox(L, 0.025, W, 0, 0.013, 0, 0.006), mat: PM.kayCream })
      const b = 0.12, bt = 0.012
      parts.push({ geom: pbox(L, bt, b, 0, 0.03, W / 2 - b / 2), mat: PM.kayFabric })
      parts.push({ geom: pbox(L, bt, b, 0, 0.03, -(W / 2 - b / 2)), mat: PM.kayFabric })
      parts.push({ geom: pbox(b, bt, W - 2 * b, L / 2 - b / 2, 0.03, 0), mat: PM.kayFabric })
      parts.push({ geom: pbox(b, bt, W - 2 * b, -(L / 2 - b / 2), 0.03, 0), mat: PM.kayFabric })
      // 内圈色块：让毯面不是一整片平色（比包边略暗一档）
      const ib = b * 1.9
      if (L > ib * 2.6 && W > ib * 2.6) {
        parts.push({ geom: pbox(L - ib * 2, 0.006, W - ib * 2, 0, 0.028, 0), mat: PM.kayFabric })
      }
      // 两端流苏：细密小条，只在毯宽方向两端
      const n = Math.max(6, Math.min(18, Math.round(W / 0.11)))
      for (const sx of [1, -1]) {
        for (let i = 0; i < n; i++) {
          const z = -W / 2 + (W / n) * (i + 0.5)
          parts.push({ geom: pbox(0.06, 0.012, 0.035, sx * (L / 2 + 0.03), 0.012, z), mat: PM.kayCream })
        }
      }
      return parts
    },
  },
  {
    key: 'photoFrame', 名称: '相框', 适用: '房间/楼层', aliases: ['相框', '相架', '摆台'],
    params: [{ k: '宽_m', label: '宽 m', def: 0.4, min: 0.15, max: 0.8, step: 0.05 }, { k: '高_m', label: '高 m', def: 0.5, min: 0.15, max: 1, step: 0.05 }],
    defSize: 0.4,
    build(p, PM) { // KayKit 立式相框：木框 + 画面 + 后撑脚
      const W = p.宽_m, H = p.高_m, parts = []
      const t = Math.max(0.03, W * 0.09)
      parts.push({ geom: pkbox(W, t, 0.04, 0, H - t / 2, 0, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(W, t, 0.04, 0, t / 2, 0, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(t, H - 2 * t, 0.04, W / 2 - t / 2, H / 2, 0, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(t, H - 2 * t, 0.04, -(W / 2 - t / 2), H / 2, 0, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(W - 2 * t, H - 2 * t, 0.02, 0, H / 2, 0.012, 0.004), mat: PM.fabric })
      const leg = pbox(0.035, H * 0.62, 0.035, 0, H * 0.31, 0)
      leg.rotateX(0.32)
      leg.translate(0, 0, -0.09)
      parts.push({ geom: leg, mat: PM.woodDark })
      return parts
    },
  },
  {
    key: 'wallPicture', 名称: '挂画', 适用: '房间/楼层', aliases: ['挂画', '画框', '壁画', '装饰画'],
    params: [{ k: '宽_m', label: '宽 m', def: 0.9, min: 0.3, max: 2.5, step: 0.05 }, { k: '高_m', label: '高 m', def: 0.6, min: 0.2, max: 1.8, step: 0.05 }],
    defSize: 0.9,
    build(p, PM) { // 墙面挂画：薄木框 + 画面（沿墙放置，旋转朝向墙外）
      const W = p.宽_m, H = p.高_m, parts = []
      const t = Math.max(0.04, W * 0.07), d = 0.04
      parts.push({ geom: pkbox(d, t, W, 0, H - t / 2, 0, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(d, t, W, 0, t / 2, 0, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(d, H - 2 * t, t, 0, H / 2, W / 2 - t / 2, 0.008), mat: PM.woodDark })
      parts.push({ geom: pkbox(d, H - 2 * t, t, 0, H / 2, -(W / 2 - t / 2), 0.008), mat: PM.woodDark })
      // 白色卡纸（mat）+ 内幅画面；画面在三种既有色料间按尺寸轮换，避免 85 张全一样
      parts.push({ geom: pkbox(d - 0.02, H - 2 * t, W - 2 * t, 0.004, H / 2, 0, 0.004), mat: PM.white })
      const art = [PM.bookA, PM.bookB, PM.bookC][Math.abs(Math.round(W * 100) + Math.round(H * 100)) % 3]
      const m2 = Math.max(0.03, Math.min(W, H) * 0.12)
      parts.push({ geom: pkbox(d - 0.03, H - 2 * t - 2 * m2, W - 2 * t - 2 * m2, 0.008, H / 2, 0, 0.003), mat: art })
      return parts
    },
  },
  {
    key: 'cactusPot', 名称: '仙人掌盆栽', 适用: '房间/园区', aliases: ['仙人掌', '盆栽', '仙人球'],
    params: [{ k: '高_m', label: '高 m', def: 0.6, min: 0.3, max: 1.2, step: 0.05 }, { k: '盆径_m', label: '盆径 m', def: 0.36, min: 0.2, max: 0.6, step: 0.02 }],
    defSize: 0.5,
    build(p, PM) { // KayKit 仙人掌：陶盆 + 主球 + 侧球簇
      const H = p.高_m, D = p.盆径_m, parts = []
      const potH = H * 0.34
      parts.push({ geom: pcyl(D / 2, D * 0.38, potH, 0, potH / 2, 0, 14), mat: PM.terra })
      parts.push({ geom: pcyl(D / 2 - 0.02, D / 2 - 0.02, 0.05, 0, potH - 0.025, 0, 14), mat: PM.terra })
      const r0 = H * 0.24
      const blob = (r, x, y, z) => { const s = new THREE.SphereGeometry(r, 10, 8); s.scale(1, 1.12, 1); s.translate(x, y, z); return s }
      const top = potH + r0 * 0.9
      parts.push({ geom: blob(r0, 0, top, 0), mat: PM.leaf })
      parts.push({ geom: blob(r0 * 0.62, D * 0.28, top + r0 * 0.28, D * 0.12), mat: PM.leafDark })
      parts.push({ geom: blob(r0 * 0.55, -D * 0.3, top + r0 * 0.14, -D * 0.08), mat: PM.leafDark })
      if (H >= 0.45) parts.push({ geom: blob(r0 * 0.4, D * 0.05, top + r0 * 0.75, -D * 0.2), mat: PM.leaf })
      return parts
    },
  },
  {
    // 书架：顶线 + 书立 + 底座踢脚 + 书脊错落；书本按材质合并（24 个 mesh，不是 90）
    key: 'bookshelf', 名称: '书架', 适用: '房间/楼层', aliases: ['书架', '书柜', '书橱'],
    params: [{ k: '宽_m', label: '宽 m', def: 1.2, min: 0.6, max: 2.4, step: 0.1 }, { k: '高_m', label: '高 m', def: 1.8, min: 1.2, max: 2.2, step: 0.1 }, { k: '层数', label: '层数', def: 4, min: 3, max: 6, step: 1 }],
    defSize: 1.2,
    build(p, PM) {
      const W = p.宽_m, H = p.高_m, D = 0.32, n = Math.round(p.层数), t = 0.038, parts = []
      const innerW = W - 2 * t, span = H - 0.10 - t, gap = span / n
      // 侧板 / 顶板 / 顶线（出挑 3cm，柜子有"收头"）
      for (const sx of [1, -1]) parts.push({ geom: pkbox(t, H, D, sx * (W / 2 - t / 2), H / 2, 0, 0.014), mat: PM.woodDark })
      parts.push({ geom: pkbox(W, t, D, 0, H - t / 2, 0, 0.014), mat: PM.wood })
      parts.push({ geom: pkbox(W + 0.06, 0.035, D + 0.05, 0, H + 0.008, 0, 0.01), mat: PM.woodDark })
      // 底座 + 踢脚内凹
      parts.push({ geom: pkbox(W, 0.10, D, 0, 0.05, 0, 0.014), mat: PM.wood })
      parts.push({ geom: pkbox(W - 0.05, 0.06, D - 0.03, 0, 0.03, 0, 0.008), mat: PM.woodDark })
      const bookMats = [PM.bookA, PM.bookB, PM.bookC]   // 3 色（总色数控制在 6 以内）
      for (let i = 1; i < n; i++) {
        const y = 0.10 + gap * i
        parts.push({ geom: pkbox(innerW, t, D - 0.04, 0, y, 0, 0.012), mat: PM.wood })
        // 书立：每层两端各一块 L 形挡板
        for (const ex of [-1, 1]) parts.push({ geom: pkbox(0.012, gap * 0.55, D - 0.10, ex * (innerW / 2 - 0.006), y + t / 2 + gap * 0.27, 0, 0.004), mat: PM.metalDark })
        // 书脊：高度错落 + 少量侧倾；按材质分组后合并成 4 个几何（否则每本书一个 mesh）
        const maxH = Math.min(gap - t - 0.05, 0.28)
        const byMat = new Map()
        let x = -innerW / 2 + 0.03, bi = (i * 7) % 3
        while (x < innerW / 2 - 0.09) {
          const bw = 0.028 + ((i * 13 + Math.round(x * 100)) % 3) * 0.009
          const hi = ((i * 5 + Math.round(x * 50)) % 5)
          const bh = maxH * (0.72 + hi * 0.065)
          const g = pbox(bw, bh, 0.19, x + bw / 2, y + t / 2 + bh / 2, 0.02)
          if (hi === 4) g.rotateZ(0.10)
          if (!byMat.has(bi)) byMat.set(bi, [])
          byMat.get(bi).push(g)
          x += bw + 0.005; bi = (bi + 1) % 3
        }
        for (const [k, geoms] of byMat) {
          const merged = mergeGeoms(geoms)
          if (merged) parts.push({ geom: merged, mat: bookMats[k] })
        }
      }
      return parts
    },
  },
  {
    key: 'armchair', 名称: '扶手椅', 适用: '房间/楼层', aliases: ['扶手椅', '单人沙发', '圈椅'],
    params: [{ k: '长_m', label: '长 m', def: 0.85, min: 0.65, max: 1.1, step: 0.05 }, { k: '宽_m', label: '宽 m(深)', def: 0.85, min: 0.65, max: 1.1, step: 0.05 }, { k: '高_m', label: '高 m', def: 0.95, min: 0.7, max: 1.2, step: 0.05 }],
    defSize: 0.85,
    build(p, PM) { // KayKit 扶手椅：厚座体 + 靠背体 + 双扶手 + 四短腿（+Z 靠背）
      const L = p.长_m, W = p.宽_m, H = p.高_m, parts = []
      const footH = 0.09, seatT = 0.22, armW = 0.13
      for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geom: pkbox(0.08, footH, 0.08, sx * (L / 2 - 0.08), footH / 2, sz * (W / 2 - 0.08), 0.012), mat: PM.woodDark })
      parts.push({ geom: pkbox(L, seatT, W, 0, footH + seatT / 2, 0, 0.035), mat: PM.kayFabric })
      for (const sx of [1, -1]) parts.push({ geom: pkbox(armW, H * 0.42, W, sx * (L / 2 - armW / 2), footH + seatT + H * 0.21, 0, 0.03), mat: PM.kayFabric })
      parts.push({ geom: pkbox(L, H * 0.55, 0.16, 0, footH + seatT + H * 0.30, -W / 2 + 0.08, 0.03), mat: PM.kayFabric })
      parts.push({ geom: pkbox(L - 2 * armW, 0.10, W - 0.1, 0, footH + seatT + 0.05, 0.02, 0.02), mat: PM.kayCream })
      return parts
    },
  },
  {
    key: 'screen', 名称: '屏风', 适用: '房间/楼层', aliases: ['屏风', '隔断', '折屏'],
    params: [{ k: '宽_m', label: '总宽 m', def: 1.8, min: 1.2, max: 3.0, step: 0.1 }, { k: '高_m', label: '高 m', def: 1.8, min: 1.4, max: 2.2, step: 0.1 }, { k: '折数', label: '折数', def: 3, min: 2, max: 5, step: 1 }],
    defSize: 1.8,
    build(p, PM) { // 三折屏：每折一块薄板 + 上下横档 + 细边框（轴对称，无正面）
      const W = p.宽_m, H = p.高_m, n = Math.round(p.折数), parts = []
      const panelW = W / n, th = 0.025, ang = 0.22 // 折角（弧度）
      for (let i = 0; i < n; i++) {
        const t = (i - (n - 1) / 2) * panelW
        const zoff = Math.abs(i - (n - 1) / 2) * panelW * Math.sin(ang)
        const rot = (i - (n - 1) / 2) * ang
        parts.push({ geom: pkbox(panelW - 0.03, H - 0.1, th, t, H / 2, zoff, 0.008), mat: PM.wood })
        parts.push({ geom: pkbox(panelW - 0.02, 0.06, th + 0.02, t, H - 0.06, zoff, 0.006), mat: PM.woodDark })
        parts.push({ geom: pkbox(panelW - 0.02, 0.06, th + 0.02, t, 0.05, zoff, 0.006), mat: PM.woodDark })
        if (Math.abs(rot) > 0.01) parts[parts.length - 1].geom = parts[parts.length - 1].geom // 折角用位置近似，不做旋转（保持几何简单）
      }
      return parts
    },
  },
  {
    key: 'tvStand', 名称: '电视柜', 适用: '房间/楼层', aliases: ['电视柜', '影音柜'],
    params: [{ k: '长_m', label: '长 m', def: 1.5, min: 0.9, max: 2.4, step: 0.1 }, { k: '高_m', label: '高 m', def: 0.45, min: 0.35, max: 0.6, step: 0.05 }],
    defSize: 1.5,
    build(p, PM) { // KayKit 电视柜：四脚 + 长柜体 + 挑出顶板 + 双门（+Z 正面）
      const L = p.长_m, H = p.高_m, W = 0.42, parts = []
      const footH = 0.08
      for (const sx of [1, -1]) for (const sz of [1, -1]) parts.push({ geom: pkbox(0.07, footH, 0.07, sx * (L / 2 - 0.1), footH / 2, sz * (W / 2 - 0.08), 0.012), mat: PM.woodDark })
      const bodyB = footH, bodyT = H - 0.07
      parts.push({ geom: pkbox(L - 0.05, bodyT - bodyB, W - 0.05, 0, (bodyT + bodyB) / 2, 0, 0.018), mat: PM.wood })
      parts.push({ geom: pkbox(L, 0.07, W + 0.05, 0, H - 0.035, 0, 0.018), mat: PM.woodDark })
      const doorW = (L - 0.2) / 2
      for (const sx of [1, -1]) {
        parts.push({ geom: pkbox(doorW, bodyT - bodyB - 0.06, 0.04, sx * (L / 4), (bodyT + bodyB) / 2, W / 2 - 0.045, 0.01), mat: PM.woodDark })
        parts.push({ geom: pkbox(0.14, 0.025, 0.03, sx * (L / 4), (bodyT + bodyB) / 2, W / 2 - 0.02, 0.008), mat: PM.metalDark })
      }
      return parts
    },
  },
  {
    key: 'sideTable', 名称: '边几', 适用: '房间/楼层', aliases: ['边几', '角几', '小圆桌'],
    params: [{ k: '面径_m', label: '面径 m', def: 0.5, min: 0.35, max: 0.7, step: 0.05 }, { k: '高_m', label: '高 m', def: 0.55, min: 0.45, max: 0.7, step: 0.05 }],
    defSize: 0.5,
    build(p, PM) { // KayKit 边几：厚圆面 + 中柱 + 圆盘底座（轴对称无正面）
      const D = p.面径_m, H = p.高_m, parts = []
      parts.push({ geom: pcyl(D / 2, D / 2, 0.05, 0, H - 0.025, 0, 20), mat: PM.wood })
      parts.push({ geom: pcyl(0.04, 0.05, H - 0.1, 0, (H - 0.1) / 2 + 0.05, 0, 12), mat: PM.woodDark })
      parts.push({ geom: pcyl(D * 0.32, D * 0.36, 0.05, 0, 0.025, 0, 20), mat: PM.woodDark })
      return parts
    },
  },
  {
    // 吧椅：车削金属柱 + 脚踏环 + 圆角座盘 + 弧形靠背
    key: 'barStool', 名称: '吧椅', 适用: '房间/楼层', aliases: ['吧椅', '吧台椅', '高脚凳'],
    params: [{ k: '座高_m', label: '座高 m', def: 0.75, min: 0.6, max: 0.9, step: 0.05 }],
    defSize: 0.4,
    build(p, PM) {
      const sh = p.座高_m, parts = []
      // 底盘：双层圆盘（有层次，不是一块铁片）
      parts.push({ geom: pcyl(0.17, 0.20, 0.035, 0, 0.018, 0, 20), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.15, 0.16, 0.02, 0, 0.046, 0, 20), mat: PM.metalGalv })
      // 立柱：Lathe 车削（中间收腰），比直圆柱更像金属凳腿
      const prof = [[0.030, 0], [0.034, 0.05], [0.026, 0.12], [0.022, sh * 0.45], [0.026, sh * 0.72], [0.030, sh - 0.10]]
        .map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y + 0.05))
      parts.push({ geom: new THREE.LatheGeometry(prof, 14), mat: PM.metalGalv })
      // 脚踏环：Torus 横放（真实吧椅都有）
      const ring = new THREE.TorusGeometry(0.155, 0.011, 6, 20)
      ring.rotateX(Math.PI / 2)
      ring.translate(0, sh * 0.42, 0)
      parts.push({ geom: ring, mat: PM.metalDark })
      // 座盘：圆角圆柱 + 布面
      parts.push({ geom: pcyl(0.195, 0.175, 0.055, 0, sh - 0.028, 0, 22), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.19, 0.185, 0.055, 0, sh + 0.025, 0, 22), mat: PM.kayFabric })
      // 靠背：弧形薄板（弯一点，不是直板）
      const backShape = new THREE.Shape()
      backShape.moveTo(-0.13, 0); backShape.quadraticCurveTo(0, 0.03, 0.13, 0)
      backShape.lineTo(0.13, 0.20); backShape.quadraticCurveTo(0, 0.24, -0.13, 0.20)
      backShape.closePath()
      const back = new THREE.ExtrudeGeometry(backShape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 4 })
      back.rotateX(-Math.PI / 2)
      back.translate(0, sh + 0.10, -0.185)
      parts.push({ geom: back, mat: PM.kayFabric })
      // 靠背支柱
      for (const sx of [1, -1]) {
        parts.push({ geom: pbox(0.014, 0.12, 0.014, sx * 0.10, sh + 0.06, -0.175), mat: PM.metalDark })
      }
      return parts
    },
  },
  {
    key: 'wallLamp', 名称: '壁灯', 适用: '房间/楼层', aliases: ['壁灯', '墙灯', '壁装灯'],
    params: [{ k: '高_m', label: '高 m(绝对)', def: 2.2, min: 1.6, max: 3, step: 0.05 }, { k: '臂长_m', label: '臂长 m', def: 0.35, min: 0.2, max: 0.6, step: 0.05 }],
    defSize: 0.4,
    build(p, PM) { // KayKit 壁灯：贴墙底板 + 挑臂 + 下开口灯罩 + 发光盘（上墙件，正面 +X；位置[2]=安装标高，局部原点=安装点，几何不叠加标高）
      const arm = p.臂长_m, parts = []
      parts.push({ geom: pkbox(0.04, 0.22, 0.13, 0.02, 0, 0, 0.012), mat: PM.metalDark })
      parts.push({ geom: pkbox(arm, 0.035, 0.05, 0.04 + arm / 2, 0.06, 0, 0.01), mat: PM.metalDark })
      parts.push({ geom: pcyl(0.09, 0.13, 0.16, 0.04 + arm, -0.02, 0, 16), mat: PM.kayCream })
      parts.push({ geom: pcyl(0.085, 0.085, 0.03, 0.04 + arm, -0.11, 0, 16), mat: PM.lampGlow })
      return parts
    },
  },
  { // 复杂异形摆件通道：几何来自内嵌 base64 的 GLB（JSON 存引用+变换，随文件自包含）
    key: 'glb', 名称: 'GLB模型', 适用: '全层级（导入 .glb）', aliases: [], manualOnly: true,
    params: [{ k: '目标尺寸_m', label: '目标尺寸 m(最长边)', def: 1.5, min: 0.1, max: 20, step: 0.1 }, { k: '缩放', label: '缩放', def: 1, min: 0.05, max: 10, step: 0.05 }, { k: '正面轴', label: '正面轴(模型正面所在局部轴)', def: '+Z', options: ['+X', '-X', '+Z', '-Z'] }],
    defSize: 1.5,
    build() { return [] }, // 几何由 buildProps 的 GLB 特判分支提供
  },
]
const PROP_COLORS = ['红', '黄', '蓝', '绿', '白', '黑']
const CAR_MAT_OF = { 红: 'plasticRed', 黄: 'plasticYellow', 蓝: 'plasticBlue', 绿: 'plasticGreen', 白: 'white', 黑: 'plasticBlack' }
function genByName(name) {
  const t = (window.__venaSpec && window.__venaSpec['摆件模板库'] || {})[name]
  const g = PROP_GENS.find((g) => g.key === name || g.名称 === name)
  // 模板件优先：显式 覆盖:true 时压过同名生成器（让 AI 造的树/车/沙发替换程序化版，
  // 不用改所有实例的 类型）；未标 覆盖 或没有同名生成器时按模板用。
  if (t && (t['覆盖'] === true || !g)) return tplGen(t)
  if (g) return g
  return t ? tplGen(t) : null
}
// 摆件模板库（JSON 模板件，P19 二期）：数据驱动生成器——GLB→tools/glb2tpl.py 转换的旋转体/盒体部件表
function tplGen(t) {
  return {
    key: 'tpl:' + t.名称, 名称: t.名称, 适用: t.适用 || '房间', aliases: [],
    defSize: t.defSize || 1,
    params: [{ k: '目标尺寸_m', label: '目标尺寸 m', def: t.defSize || 1, min: 0.05, max: Math.max(1, (t.defSize || 1) * 4), step: 0.05 }],
    build(p, PM) {
      const s = (p.目标尺寸_m ?? t.defSize ?? 1) / (t.defSize || 1)
      return t.部件.map((pt) => {
        let mat = PM[pt.材质] || PM.ceramic
        if (pt.颜色) { mat = mat.clone(); mat.color.set(pt.颜色) }
        let g
        if (pt.形 === 'cyl') g = pcyl(pt.r1 * s, pt.r2 * s, pt.h * s, 0, 0, 0)
        else if (pt.形 === 'box') g = pbox(pt.w * s, pt.h * s, pt.d * s, 0, 0, 0)
        else if (pt.形 === 'sph') g = psph(pt.r * s, 0, 0, 0)
        else g = pcone(pt.r * s, pt.h * s, 0, 0, 0)
        g.translate(pt.x * s, pt.y * s, pt.z * s)
        return { geom: g, mat }
      })
    },
  }
}

/* 正面轴注册表：道具自身正面所在的局部轴（null=轴对称无正面，旋转不影响朝向观感）
 * 渲染器旋转语义：mesh.rotation.y = 旋转·π/180（世界系），规格 y北 → world −z；
 * 「面朝罗盘方向 face(E东/S南/W西/N北)」→ 旋转字段值 的统一换算见 FRONT_ROT。
 * 注意与 furnish_engine.mjs 的 rotFrontX/rotFrontZ 保持一致（引擎独立可跑 node，约定相同）。 */
const GEN_FRONT = {
  streetLamp: '+X', wallPicture: '+X', wallLamp: '+X', // 灯臂 / 画面 / 壁灯挑臂朝 +X
  bench: '+Z', chair: '+Z', bed: '+Z', sofa: '+Z', cabinet: '+Z', photoFrame: '+Z', bookshelf: '+Z', tvStand: '+Z', barStool: '+Z', displayCase: '+Z', armchair: '+Z', entranceSteps: '+Z', signpost: '+Z', ramp: '+Z', // 靠背/床头/柜门/书脊/椅背朝 +Z（背在 −Z）
}
const GEN_WALL_MOUNT = new Set(['wallPicture', 'wallLamp']) // 上墙件：贴墙吸附时正面朝外；其余落地件正面朝内（背靠墙、面朝室内）
const FRONT_ROT = { // 正面轴 × 面朝方向 → rotation.y（世界 +X东/+Z南；+X 正面件 rot=罗盘角，±Z 正面件 rot=90+罗盘角——2026-11-28 修正：±Z 行 E/W 原值写反致 E/W 朝向镜像两天，勿回退）
  '+X': { E: 0, S: -90, W: 180, N: 90 },
  '-X': { E: 180, S: 90, W: 0, N: -90 },
  '+Z': { E: 90, S: 0, W: -90, N: 180 },
  '-Z': { E: -90, S: 180, W: 90, N: 0 },
}
function rotForFacing(front, face) { const m = FRONT_ROT[front]; return (m && m[face]) || 0 }
function genFront(rec) { // 摆件记录 → 正面轴；GLB 导入件取「正面轴」参数（glTF 惯例正面 +Z，可校准）
  if (genByName(rec.类型)?.key === 'glb') return (rec.参数 && rec.参数['正面轴']) || '+Z'
  return GEN_FRONT[genByName(rec.类型)?.key] || null
}
function genDefaults(gen) { const o = {}; for (const pd of gen.params) o[pd.k] = pd.def; return o }

let propSeq = 1
function newPropId() { return 'p' + propSeq++ + '-' + Math.random().toString(36).slice(2, 6) }

// 摆件容器（与父子层级一致）：loc = {level:'park'|'building'|'floor'|'room', bid?, fidx?, ridx?}
function propContainer(spec, loc) {
  if (loc.level === 'park') return spec.园区 || null
  const b = specB(spec)[loc.bid]
  if (!b) return null
  if (loc.level === 'building') return b
  const f = floorsOf(b)[loc.fidx]
  if (!f) return null
  if (loc.level === 'floor') return f
  return ((f.房间 || [])[loc.ridx]) || null
}
function propsOf(spec, loc) { const c = propContainer(spec, loc); if (!c) return []; c.摆件 = c.摆件 || []; return c.摆件 }
function findProp(spec, loc, pid) { const arr = propsOf(spec, loc); const i = arr.findIndex((r) => r.id === pid); return i < 0 ? null : { rec: arr[i], idx: i, arr } }
function locKey(loc) { // 容器标识：实例化分组粒度（同容器同签名才合并，聚焦虚化状态一致）
  if (loc.level === 'park') return 'park'
  if (loc.level === 'building') return 'b:' + loc.bid
  if (loc.level === 'floor') return 'f:' + loc.bid + '/' + loc.fidx
  return 'r:' + loc.bid + '/' + loc.fidx + '/' + loc.ridx
}
function hashStr(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36) }
function containerRect(spec, loc) { // 容器平面范围（规格坐标），用于默认落点与拖拽限位
  if (loc.level === 'park') return { xmin: -60, ymin: -70, xmax: 40, ymax: 72 }
  const b = specB(spec)[loc.bid]
  if (!b) return { xmin: -10, ymin: -10, xmax: 10, ymax: 10 }
  if (loc.level === 'building') return b.包围盒_m
  const f = floorsOf(b)[loc.fidx]
  if (loc.level === 'floor' || !f) return b.包围盒_m
  const r = (f.房间 || [])[loc.ridx]
  return r ? { xmin: r.定位_x_m, ymin: r.定位_y_m, xmax: r.定位_x_m + r.宽_m, ymax: r.定位_y_m + r.深_m } : b.包围盒_m
}
function containerFloorZ(spec, loc) { // 容器地坪标高（规格 z）
  if (loc.level === 'park') return 0.025
  const b = specB(spec)[loc.bid]
  if (!b) return 0
  if (loc.level === 'building') return b.墙底标高_m || 0
  const f = floorsOf(b)[loc.fidx]
  return f ? f.底标高_m : (b.墙底标高_m || 0)
}
function currentLoc() {
  if (focus.level === 'park') return { level: 'park' }
  if (focus.level === 'building') return { level: 'building', bid: focus.bid }
  if (focus.level === 'floor') return { level: 'floor', bid: focus.bid, fidx: focus.fidx }
  return { level: 'room', bid: focus.bid, fidx: focus.fidx, ridx: focus.ridx }
}

// 遍历全部摆件容器：fn(loc, container)
function forEachPropArr(spec, fn) {
  fn({ level: 'park' }, spec.园区)
  for (const bid of Object.keys(specB(spec))) {
    const b = specB(spec)[bid]
    fn({ level: 'building', bid }, b)
    floorsOf(b).forEach((f, fidx) => {
      fn({ level: 'floor', bid, fidx }, f)
      ;(f.房间 || []).forEach((r, ridx) => fn({ level: 'room', bid, fidx, ridx }, r))
    })
  }
}

// 解析全部 GLB 类型摆件（每次重建前重新解析：几何/材质随场景统一销毁，避免跨重建缓存与 dispose 冲突；40 KB GLB 解析约 2–5 ms）
async function collectPropGLBs(spec) {
  const map = new Map()
  const jobs = []
  forEachPropArr(spec, (loc, c) => {
    for (const rec of c.摆件 || []) {
      if ((genByName(rec.类型) || {}).key !== 'glb') continue
      const b64 = rec.数据 && rec.数据.base64
      if (!b64) continue
      jobs.push((async () => {
        try {
          const buf = new Uint8Array(atob(b64).length)
          const bin = atob(b64)
          for (let i = 0; i < buf.length; i++) buf[i] = bin.charCodeAt(i)
          const g = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer, '', res, rej))
          const geoms = []
          g.scene.updateMatrixWorld(true)
          g.scene.traverse((o) => {
            if (o.isMesh) {
              const cl = o.geometry.clone()
              cl.applyMatrix4(o.matrixWorld)
              const mats = Array.isArray(o.material) ? o.material : [o.material]
              geoms.push({ geom: cl, mat: mats[0] }) // 多材质取首组（一期简化）
            }
          })
          const box = new THREE.Box3()
          for (const p of geoms) { p.geom.computeBoundingBox(); box.union(p.geom.boundingBox) }
          map.set(rec.id, { geoms, box })
        } catch (e) { map.set(rec.id, { error: String((e && e.message) || e) }) }
      })())
    }
  })
  await Promise.all(jobs)
  return map
}

// ArrayBuffer → base64（分块防栈溢出）
function bufToBase64(buf) {
  const u8 = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
  return btoa(s)
}

// 把外部 .glb 导入为当前层级的摆件（base64 内嵌进 JSON，文件自包含、可保存/另存/导出 GLB 还原）
async function importGLBProp(buf, name) {
  const spec = window.__venaSpec
  if (!spec) { toast('请先加载园区 JSON，再导入 GLB 摆件'); return }
  pushHistory() // 导入前快照
  if (buf.byteLength > 2 * 1024 * 1024) toast('GLB 较大（' + Math.round(buf.byteLength / 1024) + ' KB），内嵌进 JSON 会明显增加体积')
  const loc = currentLoc()
  const arr = propsOf(spec, loc)
  const rect = containerRect(spec, loc), z0 = containerFloorZ(spec, loc)
  arr.push({
    id: newPropId(), 名称: String(name || 'GLB摆件').replace(/\.glb$/i, ''), 类型: 'GLB模型',
    位置: [fmt((rect.xmin + rect.xmax) / 2), fmt((rect.ymin + rect.ymax) / 2), fmt(z0)],
    旋转: 0, 参数: { 目标尺寸_m: 1.5, 缩放: 1 },
    数据: { 来源: '内嵌base64', base64: bufToBase64(buf) },
  })
  markDirty()
  await rebuild(spec, currentSource)
  applyFocus(false)
  toast('已导入 GLB 摆件：' + name)
}

// 渲染全部层级容器中的摆件 → { group, meshes }（meshes 为扁平拾取列表，含定位 userData）
function buildProps(spec, glbMap) {
  const PM = createPropMaterials()
  const group = new THREE.Group()
  group.name = '摆件'
  const meshes = []
  propInst.clear(); instGroups.clear()
  const collect = [] // {rec, loc, sig, parts}
  const unknownTypes = new Set() // 素材注册表缺口提示：JSON 里未登记的摆件类型
  const tplCache = new Map() // 造型签名 → 模板部件 [{geom, mat}]（同签名共享几何/材质）
  const addLoc = (loc) => {
    for (const rec of propsOf(spec, loc)) {
      const gen = genByName(rec.类型)
      if (!gen) { unknownTypes.add(rec.类型 || '(空类型)'); continue }
      const p = Object.assign({}, genDefaults(gen), rec.参数 || {})
      // 签名：参数化 = 生成器+参数；GLB = 生成器+内容哈希+参数（不同文件即使参数同也不能共享模板）
      const mo = rec.材质覆盖 && typeof rec.材质覆盖 === 'object' ? rec.材质覆盖 : null
      const sig = gen.key === 'glb'
        ? 'glb|' + (rec.数据 && rec.数据.base64 ? hashStr(rec.数据.base64) : 'x') + '|' + JSON.stringify(p) + (mo ? '|mo' + JSON.stringify(mo) : '')
        : gen.key + '|' + JSON.stringify(p) + (mo ? '|mo' + JSON.stringify(mo) : '')
      let parts = tplCache.get(sig)
      if (!parts) {
        if (gen.key === 'glb') { // GLB 特判：归一化到底部中心原点，最长边缩放到 目标尺寸 × 缩放
          const cached = glbMap && glbMap.get(rec.id)
          if (!cached || cached.error || !cached.geoms.length) continue
          const size = cached.box.getSize(new THREE.Vector3())
          const s = (p.目标尺寸_m / Math.max(size.x, size.y, size.z, 1e-6)) * p.缩放
          const ctr = cached.box.getCenter(new THREE.Vector3())
          parts = cached.geoms.map(({ geom, mat }) => {
            const g = geom.clone()
            g.scale(s, s, s)
            g.translate(-ctr.x * s, -cached.box.min.y * s, -ctr.z * s)
            return { geom: g, mat: mat.clone() }
          })
        } else parts = gen.build(p, PM)
        if (mo) parts = applyMatOverride(parts, mo)
        tplCache.set(sig, parts)
      }
      collect.push({ rec, loc, sig, parts })
    }
  }
  addLoc({ level: 'park' })
  for (const bid of Object.keys(specB(spec))) {
    const b = specB(spec)[bid]
    addLoc({ level: 'building', bid })
    floorsOf(b).forEach((f, fidx) => {
      addLoc({ level: 'floor', bid, fidx })
      ;(f.房间 || []).forEach((r, ridx) => addLoc({ level: 'room', bid, fidx, ridx }))
    })
  }
  if (unknownTypes.size) toast('已跳过未知素材类型：' + [...unknownTypes].slice(0, 3).join('、') + (unknownTypes.size > 3 ? ' 等共 ' + unknownTypes.size + ' 种' : '') + '（素材登记见 asset_registry.json）')
  // 按「容器 + 签名」分组：组内多个实例 → 每部件一个 InstancedMesh（一排路灯/一片树只花一次绘制）
  const byKey = new Map()
  for (const it of collect) {
    const key = locKey(it.loc) + '|' + it.sig
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(it)
  }
  for (const [key, items] of byKey) {
    const loc = items[0].loc
    if (items.length === 1) { // 单例：普通网格
      const { rec, parts } = items[0]
      const [x, y, z] = rec.位置 || [0, 0, 0]
      const rot = ((rec.旋转 || 0) * Math.PI) / 180
      const pm = []
      for (const part of parts) {
        const mesh = new THREE.Mesh(part.geom, part.mat)
        if (rec.颜色 && part.mat.userData.recolor) { mesh.material = part.mat.clone(); mesh.material.color.set(rec.颜色) } // 色彩通道：可染部件替换为风格色
        mesh.position.set(x, z, -y)
        mesh.rotation.y = rot
        mesh.castShadow = true
        mesh.receiveShadow = true
        if (part.mat.name === 'lampGlow') mesh.layers.enable(BLOOM_LAYER) // 只让灯罩进辉光层
        mesh.userData = { isProp: true, propId: rec.id, genKey: genByName(rec.类型).key, loc: Object.assign({}, loc) }
        group.add(mesh); meshes.push(mesh); pm.push(mesh)
      }
      propInst.set(rec.id, { inst: false, meshes: pm })
      continue
    }
    const ids = items.map((it) => it.rec.id)
    const ims = []
    for (const part of items[0].parts) {
      const im = new THREE.InstancedMesh(part.geom, part.mat, items.length)
      im.name = 'inst:' + (genByName(items[0].rec.类型).key)
      im.castShadow = true; im.receiveShadow = true
      if (part.mat.name === 'lampGlow') im.layers.enable(BLOOM_LAYER) // 灯罩实例组进辉光层
      im.frustumCulled = false // 实例可整体被拖出几何包围球，禁用整体视锥剔除
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      im.userData = { isProp: true, isInstanced: true, loc: Object.assign({}, loc), ids }
      ims.push(im); group.add(im); meshes.push(im)
    }
    items.forEach((it, i) => {
      const [x, y, z] = it.rec.位置 || [0, 0, 0]
      const rot = ((it.rec.旋转 || 0) * Math.PI) / 180
      _pwM.compose(_pwV.set(x, z, -y), _pwQ.setFromEuler(_pwE.set(0, rot, 0)), _pwS)
      for (const im of ims) im.setMatrixAt(i, _pwM)
      propInst.set(it.rec.id, { inst: true, key, idx: i })
    })
    for (const im of ims) im.instanceMatrix.needsUpdate = true
    // 色彩通道：可染部件（软包/塑料）逐实例替换为风格色——material 置白 + instanceColor=色值（未染色实例回退原色）
    const tints = items.map((it) => it.rec.颜色 || null)
    if (tints.some(Boolean)) {
      const tc = new THREE.Color(); const oc = new THREE.Color()
      ims.forEach((im, pi) => {
        const part = items[0].parts[pi]
        if (!part.mat.userData.recolor) return // 木器/金属/绿植保留质感
        im.material = part.mat.clone(); im.material.color.set(0xffffff)
        const origHex = part.mat.color.getHex()
        for (let i = 0; i < items.length; i++) im.setColorAt(i, tints[i] ? tc.set(tints[i]) : oc.setHex(origHex))
        im.instanceColor.needsUpdate = true
      })
    }
    instGroups.set(key, { ids, ims, tpl: items[0].parts })
  }
  window.__venaPM = PM
  return { group, meshes }
}

/* ---------------- 光线通道：灯具真光源 + 日光预设 + 夜景模式 ----------------
 * 灯类摆件按 furnish_rules.json「灯具光源」注册表生成 Point/SpotLight；
 * 可见性按聚焦层级（园区→本栋园区灯/楼栋下钻→本容器灯具），夜景模式点亮当前容器全部灯具。 */
let lampLights = [] // [{ light, loc }]
let nightMode = false
let activeLightPreset = null // 风格包.通道取值.光线（一键陈设时激活）
let curSun = null, curHemi = null

function kelvinToColor(k) { // 色温→RGB（Tanner Helland 近似）
  const t = Math.max(1000, Math.min(40000, k)) / 100
  let r, g, b
  r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592)
  g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492)
  b = t >= 66 ? 255 : (t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307)
  const c = (v) => Math.max(0, Math.min(255, v)) / 255
  return new THREE.Color(c(r), c(g), c(b))
}

function buildLampLights(spec, rules) {
  lampLights = []
  const reg = (rules && rules['灯具光源']) || {}
  const addLoc = (loc) => {
    for (const rec of propsOf(spec, loc)) {
      const conf = reg[rec.类型]
      if (!conf) continue
      const h = (rec.参数 && (rec.参数['高度_m'] || rec.参数['高_m'])) || 1.8
      const [x, y, z] = rec.位置 || [0, 0, 0]
      const off = conf['高度偏移'] ?? 0.9
      const color = kelvinToColor(conf['色温_K'] || 3000)
      let light
      if (conf['光源'] === 'spot') {
        light = new THREE.SpotLight(color, conf['强度'] ?? 40, (conf['范围_m'] ?? 12) * 1.6, Math.PI / 3.2, 0.55, 1.4)
        light.position.set(x, z + h * off, -y)
        light.target.position.set(x, z, -y)
        scene.add(light.target)
      } else {
        light = new THREE.PointLight(color, conf['强度'] ?? 20, conf['范围_m'] ?? 8, 1.7)
        light.position.set(x, z + h * off, -y)
      }
      light.visible = false
      light.userData.baseIntensity = light.intensity // 夜景光比按倍率缩放，需要基准值
      light.userData.baseY = light.position.y // 炸散时按楼层偏移还原用
      if (light.target) light.userData.targetBaseY = light.target.position.y
      light.userData.loc = Object.assign({}, loc)
      scene.add(light)
      lampLights.push(light)
    }
  }
  addLoc({ level: 'park' })
  for (const bid of Object.keys(specB(spec))) {
    const b = specB(spec)[bid]
    addLoc({ level: 'building', bid })
    floorsOf(b).forEach((f, fidx) => {
      addLoc({ level: 'floor', bid, fidx })
      ;(f.房间 || []).forEach((r, ridx) => addLoc({ level: 'room', bid, fidx, ridx }))
    })
  }
}

function lampShouldShow(loc) { // 真光源可见性：白天全熄；夜景按聚焦层级点亮当前容器（园区灯常伴）
  if (!nightMode) return false
  const L = focus.level
  if (loc.level === 'park') return true
  if (L === 'park') return false
  if (loc.bid !== focus.bid) return false
  if (loc.level === 'building') return L === 'building'
  if (loc.fidx !== focus.fidx) return false
  if (loc.level === 'floor') return L === 'floor' || L === 'room'
  return L === 'room' && loc.ridx === focus.ridx
}

function syncLampVisibility() {
  for (const li of lampLights) li.visible = lampShouldShow(li.userData.loc)
}

function applyLightPreset(preset) { // 日光预设：色温→太阳色；夜景态优先
  activeLightPreset = preset || activeLightPreset
  if (!curSun) return
  if (nightMode) {
    curSun.intensity = 0.22; curSun.color.set(0x8fa8d8) // 月光
    curHemi.intensity = NIGHT_HEMI // 夜景光比：半球光再压（原 0.28 → 0.15 → 0.08）
    scene.background = (skyTex && skyTex.night) || SKY_FALLBACK_NIGHT; scene.fog.color.set(0x131b29)
    if (envRT && scene.environment) scene.environment = envRT.night // 换成夜空版环境贴图
    if (scene.environment) scene.environmentIntensity = fxEnabled ? ENV_NIGHT : 0 // 夜里环境光压到很低，否则窗洞像白天
    // 辉光默认仍关：实测本场景夜景大面积天棚/墙面本来就在阈值之上，UnrealBloomPass 的低频 mip
    // 会把它们抹成整屏雾（strength 0.02 即均值 +9；radius 0.0 与 0.3 结果完全相同）。参数解不掉，
    // 需先重做夜间光比。机制保留：__vena.fxTune({bloom:true, bloomClamp:1, bloomThreshold:0.8, bloomStrength:0.3})
    applyCeilEmissive(CEIL_EMIS_NIGHT) // 夜色：天棚不再自发光，只吃灯具直射
    applyWindowGlow(1) // 窗户点亮
    applyLampIntensity(NIGHT_LAMP_K) // 灯具照明降下来
    applyLampGlow(NIGHT_LAMP_EMIS_K) // 灯罩自发光提上去
    if (bloomClampPass) bloomClampPass.enabled = false
    if (bloomPass) bloomPass.enabled = fxEnabled && heavyReady // 选择性辉光：只有灯罩进 bloom
  } else {
    const k = (preset && preset['日光色温_K']) || 5500
    curSun.color.copy(kelvinToColor(k)); curSun.intensity = 4.2
    curHemi.intensity = 0.40 // 1.15→0.85→0.40：环境光压下来，明暗对比才立得住（实测室内动态范围 161→180）
    scene.background = skyPhotoTex || (skyTex && skyTex.day) || SKY_FALLBACK_DAY; scene.fog.color.set(0xc7d8e8)
    if (envRT && scene.environment) scene.environment = envRT.photoDay || envRT.day
    if (scene.environment) scene.environmentIntensity = fxEnabled ? ENV_DAY : 0
    applyCeilEmissive(CEIL_EMIS_DAY)
    applyLampIntensity(1)
    applyLampGlow(1)
    applyWindowGlow(0) // 必须复位：否则先跑夜景再跑白天机位时窗户还亮着（机位顺序依赖的脏状态）
    if (bloomClampPass) bloomClampPass.enabled = false
    if (bloomPass) bloomPass.enabled = false
  }
  syncLampVisibility()
}

function setNightMode(on) {
  nightMode = !!on
  applyLightPreset(activeLightPreset)
}

/* ---------------- 自然语言 → 摆件参数（本地规则解析，不联网不用 AI） ----------------
 * 支持：[数量]＋类型＋[高/长/宽/冠幅/直径/颜色]＋[沿道路|某栋四周|两栋之间|随机|默认容器内一排] */
const PROP_PARAM_RX = {
  '高度_m': /高(?:度)?\s*[:：]?\s*([\d.]+)\s*米?/,
  '高_m': /高(?:度)?\s*[:：]?\s*([\d.]+)\s*米?/,
  '长_m': /长(?:度)?\s*[:：]?\s*([\d.]+)\s*米?/,
  '长度_m': /长(?:度)?\s*[:：]?\s*([\d.]+)\s*米?/,
  '宽_m': /宽(?:度)?\s*[:：]?\s*([\d.]+)\s*米?/,
  '臂长_m': /臂长\s*[:：]?\s*([\d.]+)\s*米?/,
  '冠幅_m': /冠幅\s*[:：]?\s*([\d.]+)\s*米?/,
  '直径_m': /直径\s*[:：]?\s*([\d.]+)\s*米?/,
  '悬挂点高_m': /悬挂(?:点)?高?\s*[:：]?\s*([\d.]+)\s*米?/,
  '座高_m': /座高\s*[:：]?\s*([\d.]+)\s*米?/,
  '盆径_m': /盆径\s*[:：]?\s*([\d.]+)\s*米?/,
  '靠背高_m': /靠背高\s*[:：]?\s*([\d.]+)\s*米?/,
}
function runPropCommand(text, loc) {
  const spec = window.__venaSpec
  if (!spec || !text) return 0
  const t = String(text).trim()
  if (!t) return 0
  // 1. 类型（按别名长度降序，避免「长椅」被「椅」抢先；仅命令可生成的参数化类型）
  const gens = PROP_GENS.filter((g) => !g.manualOnly).slice().sort((a, b) => Math.max(...b.aliases.map((x) => x.length)) - Math.max(...a.aliases.map((x) => x.length)))
  let gen = null
  for (const g of gens) { if (g.aliases.some((al) => t.includes(al))) { gen = g; break } }
  if (!gen) { toast('未能识别摆件类型，可用：' + PROP_GENS.map((g) => g.名称).join('/')); return 0 }
  // 各分支的 rot 语义 = 罗盘朝向角（0东 90北，+X 正面件直接用）；有正面轴的件按 FRONT_ROT 换算
  const front = GEN_FRONT[gen.key] || null
  const compass2rot = (compassRot) => {
    if (!front) return compassRot
    const norm = ((compassRot % 360) + 360) % 360
    const face = norm === 0 ? 'E' : norm === 90 ? 'N' : norm === 180 ? 'W' : norm === 270 ? 'S' : null
    if (face) return rotForFacing(front, face)
    const e0 = FRONT_ROT[front].E // 任意角线性式：±X 轴 rot=e0+θ，±Z 轴 rot=e0−θ（表的四点拟合）
    return e0 + (front[1] === 'Z' ? -compassRot : compassRot)
  }
  // 2. 参数（尺寸/颜色/开关）
  const params = {}
  for (const pd of gen.params) {
    if (pd.k === '颜色') { const cm = t.match(/红|黄|蓝|绿|白|黑/); if (cm && PROP_COLORS.includes(cm[0])) params[pd.k] = cm[0] }
    else if (pd.k === '双挑臂') { if (t.includes('双挑') || t.includes('双臂')) params[pd.k] = 1 }
    else if (pd.k === '针叶') { if (t.includes('松树') || t.includes('针叶')) params[pd.k] = 1 }
    else { const rx = PROP_PARAM_RX[pd.k]; if (rx) { const mm = t.match(rx); if (mm) params[pd.k] = fmt(parseFloat(mm[1])) } }
  }
  // 3. 数量与间距
  let count = null, spacing = null
  let m = t.match(/(\d+)\s*[盏棵把张个辆组株排间套]/); if (m) count = parseInt(m[1], 10)
  m = t.match(/每隔\s*([\d.]+)\s*米/); if (m) spacing = parseFloat(m[1])
  // 4. 落位
  const B = specB(spec)
  const z0 = containerFloorZ(spec, loc)
  const rect = containerRect(spec, loc)
  const out = []
  const mk = (x, y, rot, z) => out.push({
    id: newPropId(), 名称: gen.名称 + (out.length + 1), 类型: gen.名称,
    位置: [fmt(x), fmt(y), fmt(z != null ? z : z0)], 旋转: fmt(compass2rot(rot)), 参数: Object.assign({}, params),
  })
  const ring = (bb, n, inset, zBase) => {
    const per = 2 * ((bb.xmax - bb.xmin) + (bb.ymax - bb.ymin))
    const step = spacing || Math.max(per / Math.max(n, 1), 1.2)
    const edges = [
      { x0: bb.xmin, y0: bb.ymin - inset, dx: 1, dy: 0, len: bb.xmax - bb.xmin, rot: -90 },
      { x0: bb.xmax + inset, y0: bb.ymin, dx: 0, dy: 1, len: bb.ymax - bb.ymin, rot: 0 },
      { x0: bb.xmax, y0: bb.ymax + inset, dx: -1, dy: 0, len: bb.xmax - bb.xmin, rot: 90 },
      { x0: bb.xmin - inset, y0: bb.ymax, dx: 0, dy: -1, len: bb.ymax - bb.ymin, rot: 180 },
    ]
    let pts = []
    for (const e of edges) {
      const k = Math.max(1, Math.floor(e.len / step))
      for (let i = 0; i <= k; i++) pts.push({ x: e.x0 + e.dx * Math.min(i * step, e.len), y: e.y0 + e.dy * Math.min(i * step, e.len), rot: e.rot })
    }
    if (pts.length > n) { const sel = []; for (let i = 0; i < n; i++) sel.push(pts[Math.floor((i * pts.length) / n)]); pts = sel }
    pts.forEach((p) => mk(p.x, p.y, p.rot, zBase))
  }
  const bIds = [...t.matchAll(/([A-Za-z]\d?)\s*栋/g)].map((mm) => mm[1].toUpperCase()).filter((id) => B[id])
  const hasRing = /四周|周边|周围|一圈/.test(t)
  const hasRoad = /沿|路边|路旁|道路|两侧|两边|一排/.test(t) && loc.level === 'park'
  const hasRand = /随机|散布|散置/.test(t)
  if (t.includes('之间') && bIds.length >= 2) { // 两栋之间排一列
    const b0 = B[bIds[0]].包围盒_m, b1 = B[bIds[1]].包围盒_m
    const c0 = [(b0.xmin + b0.xmax) / 2, (b0.ymin + b0.ymax) / 2], c1 = [(b1.xmin + b1.xmax) / 2, (b1.ymin + b1.ymax) / 2]
    const dist = Math.hypot(c1[0] - c0[0], c1[1] - c0[1])
    const n = count || Math.max(2, Math.floor(dist / (spacing || 6)))
    const rot = (Math.atan2(c1[1] - c0[1], c1[0] - c0[0]) * 180) / Math.PI
    for (let i = 0; i < n; i++) { const s = n === 1 ? 0.5 : i / (n - 1); mk(c0[0] + (c1[0] - c0[0]) * s, c0[1] + (c1[1] - c0[1]) * s, rot) }
  } else if (hasRing && bIds.length) { // 某栋四周
    ring(B[bIds[0]].包围盒_m, count || Math.max(6, Math.round((B[bIds[0]].包围盒_m.xmax - B[bIds[0]].包围盒_m.xmin) / (spacing || 4))), 1.5, B[bIds[0]].墙底标高_m || 0)
  } else if (hasRing && loc.level !== 'park') { // 当前容器四周
    ring(rect, count || 6, 0.6, z0)
  } else if (hasRoad) { // 沿道路（取沥青路的两个长边，间距/数量控制）
    const roads = (specSite(spec).道路及硬质空地 || []).filter((r) => r.材质 === 'asphalt')
    let pts = []
    for (const rd of roads) {
      const [x0, y0, x1, y1] = rd.矩形_m
      const alongX = x1 - x0 >= y1 - y0
      const edges = alongX
        ? [{ x0, y0: y0 - 0.8, dx: 1, dy: 0, len: x1 - x0, rot: -90 }, { x0, y0: y1 + 0.8, dx: 1, dy: 0, len: x1 - x0, rot: 90 }]
        : [{ x0: x0 - 0.8, y0, dx: 0, dy: 1, len: y1 - y0, rot: 180 }, { x0: x1 + 0.8, y0, dx: 0, dy: 1, len: y1 - y0, rot: 0 }]
      for (const e of edges) {
        const step = spacing || 8
        for (let d = 1; d < e.len - 0.5; d += step) pts.push({ x: e.x0 + e.dx * d, y: e.y0 + e.dy * d, rot: e.rot })
      }
    }
    if (count != null) pts = pts.slice(0, count)
    if (!pts.length) pts = [{ x: (rect.xmin + rect.xmax) / 2, y: rect.ymin + 1, rot: -90 }]
    pts.forEach((p) => mk(p.x, p.y, p.rot))
  } else if (hasRand) { // 容器内随机散布
    const n = count || 5
    for (let i = 0; i < n; i++) mk(rect.xmin + 1 + Math.random() * (rect.xmax - rect.xmin - 2), rect.ymin + 1 + Math.random() * (rect.ymax - rect.ymin - 2), Math.floor(Math.random() * 4) * 90)
  } else { // 默认：容器长轴方向居中一排
    const n = count || 1
    const alongX = rect.xmax - rect.xmin >= rect.ymax - rect.ymin
    const len = alongX ? rect.xmax - rect.xmin : rect.ymax - rect.ymin
    const step = spacing || Math.max(gen.defSize + 0.6, 1.2)
    const total = step * (n - 1)
    const mid = [(rect.xmin + rect.xmax) / 2, (rect.ymin + rect.ymax) / 2]
    for (let i = 0; i < n; i++) {
      const s = -total / 2 + i * step
      mk(alongX ? mid[0] + s : mid[0], alongX ? mid[1] : mid[1] + s, alongX ? 0 : 90)
    }
  }
  if (!out.length) return 0
  if (out.length > 100) out.length = 100
  const arr = propsOf(spec, loc)
  for (const rec of out) arr.push(rec)
  return out.length
}

/* ---------------- 父子层级（园区 → 建筑 → 楼层 → 房间/走廊） ---------------- */
function specB(spec) { return spec.园区 ? spec.园区.建筑 : spec.建筑 } // 兼容新旧格式
function specSite(spec) { return spec.园区 ? spec.园区.场地 : spec.场地 }
function floorsOf(b) { return b.楼层 || [] }


/* 摆件地面约束：拖到平台/屋面外时吸附回承载面内 */
function ypNearestOnPoly(x, y, poly) {
  let best = null, bd = 1e18
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const L2 = dx * dx + dy * dy || 1e-9
    let t = ((x - a[0]) * dx + (y - a[1]) * dy) / L2
    t = Math.max(0, Math.min(1, t))
    const px = a[0] + dx * t, py = a[1] + dy * t
    const d = (px - x) * (px - x) + (py - y) * (py - y)
    if (d < bd) { bd = d; best = [px, py] }
  }
  return best
}
function ypConstrainToSurface(spec, x, y, z) {
  const C = spec.园区 && spec.园区['园区构件']
  const cands = []
  if (C && C.平台) for (const pp of C.平台) if (pp.poly && Math.abs((pp['标高'] || 0) - z) <= 0.75) cands.push(pp.poly)
  const B = spec.园区 && spec.园区.建筑
  if (B) for (const id in B) {
    const b = B[id]
    if (b['轮廓多边形_m'] && Math.abs((b['檐口标高_m'] || 0) - z) <= 0.75) cands.push(b['轮廓多边形_m'])
  }
  if (!cands.length) return [x, y]
  for (const poly of cands) if (pointInPoly(x, y, poly)) return [x, y]
  let best = null, bd = 1e18, bp = null
  for (const poly of cands) {
    const q = ypNearestOnPoly(x, y, poly)
    if (!q) continue
    const d = (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y)
    if (d < bd) { bd = d; best = q; bp = poly }
  }
  if (!best) return [x, y]
  let cx = 0, cy = 0
  for (const q of bp) { cx += q[0]; cy += q[1] }
  cx /= bp.length; cy /= bp.length
  const vx = cx - best[0], vy = cy - best[1], L = Math.hypot(vx, vy) || 1
  const inset = Math.min(0.5, L * 0.5)
  return [best[0] + (vx / L) * inset, best[1] + (vy / L) * inset]
}

function pointInPoly(x, y, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function rectOk(poly, x0, y0, x1, y1, inset = 0.06) {
  const pts = [[x0 + inset, y0 + inset], [x1 - inset, y0 + inset], [x0 + inset, y1 - inset], [x1 - inset, y1 - inset],
    [(x0 + x1) / 2, (y0 + y1) / 2], [x0 + inset, (y0 + y1) / 2], [x1 - inset, (y0 + y1) / 2]]
  return pts.every(([px, py]) => pointInPoly(px, py, poly))
}
// 与 migrate_hierarchy.py 同算法：每层楼随意生成 2 房间 + 1 走廊（走廊沿长边居中，矩形自动收缩到轮廓内）
function defaultFloorRooms(poly) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1])
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys)
  const m = 0.3, cw = 1.8
  const alongX = (xmax - xmin) >= (ymax - ymin)
  const fit = (rect, axis, dir) => {
    let [x0, y0, x1, y1] = rect
    if (rectOk(poly, x0, y0, x1, y1)) return rect
    if (axis === 'y') {
      const full = y1 - y0
      for (let k = 1; k <= 24; k++) {
        const d = full * 0.02 * k
        const ny0 = dir === 'up' ? y0 + d : y0, ny1 = dir === 'up' ? y1 : y1 - d
        if (rectOk(poly, x0, ny0, x1, ny1)) return [x0, ny0, x1, ny1]
      }
      for (let k = 1; k <= 39; k++) {
        const d = (x1 - x0) * 0.02 * k
        if (rectOk(poly, x0 + d, y0, x1 - d, y1)) return [x0 + d, y0, x1 - d, y1]
      }
    } else {
      const full = x1 - x0
      for (let k = 1; k <= 24; k++) {
        const d = full * 0.02 * k
        const nx0 = dir === 'right' ? x0 + d : x0, nx1 = dir === 'right' ? x1 : x1 - d
        if (rectOk(poly, nx0, y0, nx1, y1)) return [nx0, y0, nx1, y1]
      }
      for (let k = 1; k <= 39; k++) {
        const d = (y1 - y0) * 0.02 * k
        if (rectOk(poly, x0, y0 + d, x1, y1 - d)) return [x0, y0 + d, x1, y1 - d]
      }
    }
    return rect
  }
  let cor, r1, r2
  if (alongX) {
    const cy = (ymin + ymax) / 2
    cor = [xmin + m, cy - cw / 2, xmax - m, cy + cw / 2]
    r1 = fit([xmin + m, ymin + m, xmax - m, cy - cw / 2], 'y', 'up')
    r2 = fit([xmin + m, cy + cw / 2, xmax - m, ymax - m], 'y', 'down')
  } else {
    const cx = (xmin + xmax) / 2
    cor = [cx - cw / 2, ymin + m, cx + cw / 2, ymax - m]
    r1 = fit([xmin + m, ymin + m, cx - cw / 2, ymax - m], 'x', 'right')
    r2 = fit([cx + cw / 2, ymin + m, xmax - m, ymax - m], 'x', 'left')
  }
  const mk = (name, type, [x0, y0, x1, y1]) => ({
    名称: name, 类型: type, 定位_x_m: fmt(x0), 定位_y_m: fmt(y0),
    宽_m: fmt(Math.max(x1 - x0, 0.4)), 深_m: fmt(Math.max(y1 - y0, 0.4)),
    门洞: { 宽_m: 0.9, 高_m: 2.05 },
  })
  return [mk('房间1', '房间', r1), mk('走廊', '走廊', cor), mk('房间2', '房间', r2)]
}
const CN_NUM = '零一二三四五六七八九十'
function defaultFloors(b) {
  const base = b.墙底标高_m, tops = b.楼板标高_m || [], n = b.层数
  const arr = []
  let prev = base
  for (let i = 0; i < n; i++) {
    let top = i < tops.length ? tops[i] : b.檐口标高_m
    if (i === n - 1) top = b.檐口标高_m
    arr.push({
      名称: (i + 1 < 11 ? CN_NUM[i + 1] : String(i + 1)) + '层',
      底标高_m: fmt(prev), 层高_m: fmt(top - prev),
      房间: defaultFloorRooms(b.轮廓多边形_m),
    })
    prev = top
  }
  return arr
}
// 加载时确保父子层级存在（旧格式文件自动迁移到内存中）
function ensureHierarchy(spec) {
  if (!spec.园区) {
    const park = { 名称: '维纳乐园' }
    park.建筑 = spec.建筑 || {}
    if (spec.场地) park.场地 = spec.场地
    delete spec.建筑; delete spec.场地
    spec.园区 = park
  }
  const B = specB(spec)
  for (const id of Object.keys(B)) {
    const b = B[id]
    if (!b.楼层 || !b.楼层.length) b.楼层 = defaultFloors(b)
  }
  return spec
}

/* ---------------- 标注 ---------------- */
function makeLabel(text, x, y, z) {
  const cv = document.createElement('canvas')
  cv.width = 256; cv.height = 160
  const ctx = cv.getContext('2d')
  ctx.fillStyle = 'rgba(20,26,34,0.72)'
  ctx.beginPath(); ctx.roundRect(28, 20, 200, 120, 26); ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 84px system-ui, sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(text, 128, 84)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }))
  sp.scale.set(4.2, 2.6, 1)
  sp.position.set(x, y, z)
  return sp
}
/* 小号编号标签：比 makeLabel 小一半，用于围栏/构件编号（R01…） */
function makeNumLabel(text, x, y, z, w = 1.9, h = 1.2) {
  const cv = document.createElement('canvas')
  cv.width = 256; cv.height = 160
  const ctx = cv.getContext('2d')
  const fs = text.length > 4 ? 56 : 72
  ctx.font = 'bold ' + fs + 'px system-ui, sans-serif'
  const tw = Math.min(232, ctx.measureText(text).width + 28)
  ctx.fillStyle = 'rgba(18,24,32,0.86)'
  ctx.beginPath(); ctx.roundRect(128 - tw / 2, 30, tw, 100, 20); ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(text, 128, 82)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }))
  sp.scale.set(w, h, 1)
  sp.position.set(x, y, z)
  sp.userData.isLabel = true
  return sp
}
const LABEL_POS = {
  A: [-11.879, 10.2, 51.682], B: [-40.923, 16.9, -40.529], B1: [-38.263, 15.7, -61.316],
  C: [-2.355, 10.7, -61.21], C1: [26.873, 5.7, -61.2], D: [-50.56, 6.7, 12.8],
  E1: [14.074, 5.2, 28.457], E2: [22.922, 5.2, 28.457], F: [25.996, 5.6, -16.785],
}

/* ---------------- 轨道控制（自实现，无依赖） ---------------- */
function createOrbit(camera, dom) {
  const target = new THREE.Vector3(-8, 2, -5)
  const HOME = { pos: camera.position.clone(), tgt: target.clone() }
  let theta = Math.atan2(camera.position.x - target.x, camera.position.z - target.z)
  let phi = Math.acos((camera.position.y - target.y) / camera.position.distanceTo(target))
  let dist = camera.position.distanceTo(target)
  const MIN_PHI = 0.06, MAX_PHI = Math.PI / 2 - 0.02
  let dragging = false, panning = false, lx = 0, ly = 0
  const pointers = new Map()
  let pinchDist = 0
  function apply() {
    phi = Math.min(MAX_PHI, Math.max(MIN_PHI, phi))
    dist = Math.max(3, Math.min(600, dist))
    camera.position.set(
      target.x + dist * Math.sin(phi) * Math.sin(theta),
      target.y + dist * Math.cos(phi),
      target.z + dist * Math.sin(phi) * Math.cos(theta),
    )
    camera.lookAt(target)
  }
  dom.addEventListener('pointerdown', (e) => {
    dom.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1])
    }
    dragging = true; panning = e.button === 2 || e.shiftKey
    lx = e.clientX; ly = e.clientY
  })
  dom.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      const d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (pinchDist > 0) dist *= pinchDist / d
      pinchDist = d
      apply()
      return
    }
    const dx = e.clientX - lx, dy = e.clientY - ly
    lx = e.clientX; ly = e.clientY
    if (panning) {
      const s = dist / dom.clientHeight * 1.4
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd)
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize()
      target.addScaledVector(right, -dx * s)
      target.y += dy * s
      const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize()
      target.addScaledVector(flat, dy * s)
    } else {
      theta -= dx * 0.005
      phi -= dy * 0.005
    }
    apply()
  })
  const up = (e) => { pointers.delete(e.pointerId); if (!pointers.size) { dragging = false; panning = false } }
  dom.addEventListener('pointerup', up)
  dom.addEventListener('pointercancel', up)
  dom.addEventListener('wheel', (e) => { e.preventDefault(); dist *= Math.pow(1.0011, e.deltaY); apply() }, { passive: false })
  dom.addEventListener('contextmenu', (e) => e.preventDefault())
  apply()
  return {
    apply, target,
    home() { camera.position.copy(HOME.pos); target.copy(HOME.tgt); theta = Math.atan2(HOME.pos.x - target.x, HOME.pos.z - target.z); phi = Math.acos((HOME.pos.y - target.y) / HOME.pos.distanceTo(target)); dist = HOME.pos.distanceTo(target); apply() },
    flyTo(pos, tgt) { camera.position.set(...pos); if (tgt) target.set(...tgt); theta = Math.atan2(camera.position.x - target.x, camera.position.z - target.z); phi = Math.acos(Math.min(1, (camera.position.y - target.y) / camera.position.distanceTo(target))); dist = camera.position.distanceTo(target); apply() },
  }
}

/* ---------------- 主程序 ---------------- */
let renderer, scene, camera, orbit, raycaster, currentSource = ''
let fileHandle = null // 通过系统选择器/拖入获得的文件句柄（可直接覆盖保存）
let ypBaseHash = '' // 内嵌规格指纹（构建期注入 data-hash）——服务端据此判断修改基于哪一版模型
let ypSpecOrigin = 'none' // 'embedded' | 'server' | 'file'：当前规格从哪来（file 不回写服务器）
let ypSavedAt = '' // 服务端上次保存时间（ISO）
let buildings = [], hoverHelper = null, selectHelper = null
let propMeshes = [] // 摆件渲染对象扁平列表（拾取用；元素为 Mesh 或 InstancedMesh）
const instGroups = new Map() // 实例化组：key(locKey|sig) → { ids:[pid], ims:[InstancedMesh], tpl:[{geom,mat}] }
const propInst = new Map() // 摆件 → 渲染绑定：pid → { inst:false, meshes:[Mesh] } | { inst:true, key, idx }
const _pwM = new THREE.Matrix4(), _pwV = new THREE.Vector3(), _pwQ = new THREE.Quaternion(), _pwE = new THREE.Euler(), _pwS = new THREE.Vector3(1, 1, 1)
let selectedProp = null // 选中的摆件 { pid, loc }
// 父子层级导航状态：park → building → floor → room
let focus = { level: 'park' }

function toast(msg) {
  const el = $('toast')
  el.textContent = msg
  el.style.opacity = '1'
  clearTimeout(toast._t)
  toast._t = setTimeout(() => { el.style.opacity = '0' }, 2500)
}

function loadSpecFromEmbedded() {
  const el = document.getElementById('spec-data')
  if (!el) return null
  const txt = (el.textContent || '').trim()
  if (!txt || txt === '{}') return null   // 项目产物不内嵌演示园区，靠 yp-spec
  try { return JSON.parse(txt) } catch { return null }
}

// furnish 规则（build.mjs 内嵌 furnish_rules.json）；一键陈设用
let FURNISH_RULES = null
function loadFurnishRules() {
  const el = document.getElementById('furnish-rules')
  if (!el) return
  try { FURNISH_RULES = JSON.parse(el.textContent) } catch (e) { console.warn('[furnish] 规则解析失败', e) }
}

// 素材注册表（build.mjs 内嵌 asset_registry.json）；素材登记与缺口提示
let ASSET_REG = null
function loadAssetRegistry() {
  const el = document.getElementById('asset-registry')
  if (!el) return
  try { ASSET_REG = JSON.parse(el.textContent) } catch (e) { console.warn('[asset] 素材注册表解析失败', e) }
}

// 一键陈设：内嵌 furnish 引擎按房间功能模板摆放（幂等，重跑先清本层 eng- 旧件）
function runFurnish(style) {
  const spec = window.__venaSpec
  if (!spec) return Promise.resolve(0)
  if (!window.FurnishEngine || !FURNISH_RULES) { toast('陈设引擎未内嵌（需重新构建渲染器）'); return Promise.resolve(0) }
  if (focus.level !== 'floor' || focus.fidx == null || !focus.bid) { toast('请先进入某个楼层'); return Promise.resolve(0) }
  pushHistory()
  let res
  try {
    res = window.FurnishEngine.planFloor(spec, FURNISH_RULES, { building: focus.bid, floor: focus.fidx, style: style || 'minimal', apply: true })
  } catch (e) { toast('陈设失败：' + e.message); return Promise.resolve(0) }
  markDirty()
  return rebuild(window.__venaSpec, currentSource).then(() => {
    applyFocus(false)
    const lp = style && style['通道取值'] && style['通道取值']['光线']
    if (lp) applyLightPreset(lp) // 光线通道：风格包日光预设（色温→太阳色）
    const st = res.style && !res.style.skipped ? ` · 染色 ${res.style.colored}` + (res.style.cleared ? `/恢复 ${res.style.cleared}` : '') : ''
    const w = res.warnings && res.warnings.length ? ` · ⚠ ${res.warnings.length} 条警告` : ''
    toast(`✨ 已陈设 ${res.placed} 件（${focus.bid} 栋 · 风格 ${style || 'minimal'}）${st}${w}`)
    console.log('[furnish]\n' + (res.report || []).join('\n'))
    for (const ww of (res.warnings || [])) console.warn('[furnish] ⚠ ' + ww)
    return res.placed
  })
}
// 操控台分区折叠（P71）：渲染后把每个 .sec 与它到下一个 .sec 之间的内容包成 .sec-body，
// 点标题折叠/展开；状态按「分区标题」记在 localStorage，默认折叠（先看目录，再展开需要的那节）。
function applySectionCollapse() {
  const body = $('info-body')
  if (!body) return
  // 幂等：先把上次的包装还原（内容节点原样搬回）
  for (const w of [...body.querySelectorAll('.sec-body')]) {
    while (w.firstChild) w.parentNode.insertBefore(w.firstChild, w)
    w.remove()
  }
  const secs = [...body.children].filter((el) => el.classList.contains('sec'))
  for (const [si, sec] of secs.entries()) {
    const wrap = document.createElement('div')
    wrap.className = 'sec-body'
    let n = sec.nextElementSibling
    while (n && !n.classList.contains('sec')) { const nx = n.nextElementSibling; wrap.appendChild(n); n = nx }
    if (!wrap.firstChild) continue // 空分区不处理
    body.insertBefore(wrap, sec.nextElementSibling)
    const key = 'vena.sec.' + sec.textContent.trim().slice(0, 20)
    const saved = localStorage.getItem(key)
    // 默认：第一节展开（面板不至于空），其余折叠；用户手动设过就按用户的来
    const collapsed = saved != null ? saved !== '0' : si > 0
    sec.classList.toggle('collapsed', collapsed)
    wrap.classList.toggle('hide', collapsed)
    sec.addEventListener('click', () => {
      const now = !sec.classList.contains('collapsed')
      sec.classList.toggle('collapsed', now)
      wrap.classList.toggle('hide', now)
      localStorage.setItem(key, now ? '1' : '0')
    })
  }
}

// 园区工具（P69）：总平面 / 边界围合 / 入口台阶 / 几何归一化
// 与 node CLI 共用 tools/park_tools.mjs（构建时内联为 window.ParkTools），保证 UI 与命令行结果一致
function runParkTool(kind) {
  const spec = window.__venaSpec
  if (!spec) { toast('请先载入园区数据'); return Promise.resolve() }
  const T = window.ParkTools
  if (!T) { toast('园区工具未内嵌：请用 node viewer/build.mjs 重新构建'); return Promise.resolve() }
  const rules = FURNISH_RULES
  pushHistory()
  let label = ''
  try {
    if (kind === 'parkall') {
      // 顺序有依赖：台阶先生成（总平面靠它避让门口）→ 总平面 → 绿篱 →（可选）归一化
      const st = ($('park-style') || {}).value || 'minimal'
      const doNorm = !!($('park-all-norm') || {}).checked
      const parts = []
      const r1 = T.parkSteps(spec, rules); parts.push(`台阶 +${r1.生成}`)
      const r2 = T.parkPlan(spec, rules); parts.push(`总平面 +${r2.生成}`)
      const r3 = T.parkEdge(spec, rules, { style: st }); parts.push(r3.跳过 ? '绿篱跳过（该风格无边界围合）' : `绿篱 +${r3.生成}`)
      if (doNorm) { const r4 = T.parkNormalize(spec, rules); parts.push(`归一化 ${r4.改动} 处`) }
      label = `全园生成：${parts.join(' · ')}（园区共 ${(spec['园区']['摆件'] || []).length} 件）`
    } else if (kind === 'parkplan') {
      const r = T.parkPlan(spec, rules, {})
      label = `总平面 +${r.生成} 件（园区共 ${r.总数}）`
    } else if (kind === 'parkedge') {
      const st = ($('park-style') || {}).value || 'minimal'
      const r = T.parkEdge(spec, rules, { style: st })
      label = r.跳过 ? `边界围合跳过：${r.原因}` : `绿篱 +${r.生成} 段（${st}，视线高 ${r.视线高度}m）`
    } else if (kind === 'parksteps') {
      const r = T.parkSteps(spec, rules)
      label = `入口台阶 +${r.生成} 处`
    } else if (kind === 'parknorm') {
      // 归一化会改动「已有件」的位置，先确认再跑（其余三项只增不改）
      if (!window.confirm('几何归一化会把园区摆件对齐模数、收进场地边界并消解重叠——\n会移动已有摆件（可用撤销回退）。继续？')) { return Promise.resolve() }
      const r = T.parkNormalize(spec, rules, {})
      label = `几何归一化：${r.改动} 处调整`
    }
  } catch (e) { toast('园区工具失败：' + e.message); return Promise.resolve() }
  markDirty()
  return rebuild(window.__venaSpec, currentSource).then(() => {
    applyFocus(false)
    toast('🏞 ' + label)
  })
}

// 全园一键陈设（P69）：遍历所有建筑/楼层执行 planFloor，等价于命令行跑 14 层
function runFurnishAll(style) {
  const spec = window.__venaSpec
  if (!spec) { toast('请先载入园区数据'); return Promise.resolve() }
  if (!window.FurnishEngine || !FURNISH_RULES) { toast('陈设引擎未内嵌（需重新构建渲染器）'); return Promise.resolve() }
  pushHistory()
  // 每栋按「风格分配」取风格（未列出的建筑不陈设，如 C1/E1/E2 设备夹道）；
  // 显式传 style 时则全园统一覆盖
  const assign = (FURNISH_RULES && FURNISH_RULES['风格分配'] && FURNISH_RULES['风格分配']['建筑风格']) || {}
  let total = 0, layers = 0, failed = 0, skipped = 0
  for (const bid of Object.keys(specB(spec) || {})) {
    const st = style || assign[bid]
    if (!st) { skipped++; continue }
    const b = specB(spec)[bid]
    ;(floorsOf(b) || []).forEach((f, fidx) => {
      try {
        const r = window.FurnishEngine.planFloor(spec, FURNISH_RULES, { building: bid, floor: fidx, style: st, apply: true })
        total += r.placed || 0
        layers++
      } catch (e) { failed++; console.warn('[furnish-all] 跳过', bid, fidx, e.message) }
    })
  }
  markDirty()
  return rebuild(window.__venaSpec, currentSource).then(() => {
    applyFocus(false)
    toast(`✨ 全园 ${layers} 层已陈设 ${total} 件（${style ? '统一风格 ' + style : '按建筑风格分配'}${skipped ? ` · ${skipped} 栋未陈设` : ''}${failed ? ` · ${failed} 层跳过` : ''}）`)
  })
}

// 数据自检（P69）：朝向表一致性 + 尺寸覆盖 + 托管构成，全部只读
function runSelfCheck() {
  const spec = window.__venaSpec
  if (!spec) { toast('请先载入园区数据'); return }
  const F = (window.FurnishEngine && window.FurnishEngine.FRONT) || {}
  const reg = window.__vena.assetReg || {}
  const norm = (v) => String(v || '').replace(/[（(][^)）]*[)）]/g, '').trim()
  const sizes = (FURNISH_RULES && FURNISH_RULES['家具尺寸'] && FURNISH_RULES['家具尺寸']['尺寸']) || {}
  let 不一致 = 0, 未登记 = 0
  for (const x of reg['素材'] || []) {
    const f = norm(x['正面轴'])
    if (!f) continue
    if (!sizes[x['名称']]) continue // 只比对真实摆件类型（跳过「GLB 导入通道」这类说明项）
    if (!F[x['名称']]) 未登记++
    else if (F[x['名称']] !== f) 不一致++
  }
  const types = new Set(); let manual = 0, eng = 0, total = 0
  const walk = (arr) => { for (const p of arr || []) { total++; types.add(p['类型']); String(p.id || '').startsWith('eng-') ? eng++ : manual++ } }
  walk(spec['园区']['摆件'])
  for (const b of Object.values(spec['园区']['建筑'] || {})) for (const f of b['楼层'] || []) for (const r of f['房间'] || []) walk(r['摆件'])
  const 缺尺寸 = [...types].filter((t) => !sizes[t])
  // 砚坪乐室外构件：数量 / 三角面 / 合并后网格数（每类一个网格）
  const yp = ypState ? {
    平台: ypState.objects.filter((o) => o.kind === '平台').length,
    楼梯: ypState.objects.filter((o) => o.kind === '楼梯').length,
    支柱: ypState.objects.reduce((a, o) => a + (o.posts || 0), 0),
    栏杆长度_m: Math.round(ypState.objects.reduce((a, o) => a + (o.railLen || 0), 0)),
    三角面: Math.round(Object.values(ypState.meshes).reduce((a, m) => a + ((m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3), 0)),
    网格数: Object.keys(ypState.meshes).length,
  } : null
  const ok = 不一致 === 0 && 未登记 === 0 && 缺尺寸.length === 0
  const ypTxt = yp ? ` · 构件 平台 ${yp.平台} / 楼梯 ${yp.楼梯} / 支柱 ${yp.支柱} / 栏杆 ${yp.栏杆长度_m}m / ${yp.三角面} 面·${yp.网格数} 网格` : ''
  toast(`${ok ? '✅ 自检通过' : '⚠ 自检有问题'}：朝向不一致 ${不一致} · FRONT 未登记 ${未登记} · 缺尺寸 ${缺尺寸.length} 类 · 摆件 ${total}（引擎 ${eng} / 手工 ${manual}）${ypTxt}`)
  console.log('[自检]', { 朝向不一致: 不一致, FRONT未登记: 未登记, 缺尺寸, 摆件: { 总: total, 引擎: eng, 手工: manual }, 构件: yp })
}

// 读取 + 解析（JSON 文本 或 GLB 二进制：取 JSON chunk 里 extras.维纳乐园参数），分段计时（用于状态栏展示读取速度）
function loadSpecFromFile(file) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now()
    const rd = new FileReader()
    rd.onload = () => {
      const readMs = performance.now() - t0
      const t1 = performance.now()
      try {
        const buf = rd.result
        const head = new Uint8Array(buf, 0, 4)
        let spec
        if (head[0] === 0x67 && head[1] === 0x6c && head[2] === 0x54 && head[3] === 0x46) { // 'glTF'
          const dv = new DataView(buf)
          const jsonLen = dv.getUint32(12, true)
          const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)))
          spec = gltf.extras && gltf.extras.维纳乐园参数
          if (!spec) { resolve({ glbProp: { buf, name: file.name } }); return } // 非本渲染器导出 → 走摆件导入
        } else {
          spec = JSON.parse(new TextDecoder().decode(buf))
        }
        resolve({ spec, readMs, parseMs: performance.now() - t1 })
      } catch (e) { reject(e instanceof Error ? e : new Error('解析失败：' + ((e && e.message) || e))) }
    }
    rd.onerror = () => reject(new Error('文件读取失败'))
    rd.readAsArrayBuffer(file)
  })
}

function disposeScene() {
  scene.traverse((o) => {
    if (o.isInstancedMesh) o.dispose() // 释放实例矩阵 GPU 缓冲
    o.geometry && o.geometry.dispose()
    const mats = [].concat(o.material || [])
    for (const m of mats) { m.map && m.map.dispose(); m.dispose() }
  })
  scene.clear()
  buildings = []
  propMeshes = []
  if (hoverHelper) { scene.remove(hoverHelper); hoverHelper = null }
  if (selectHelper) { scene.remove(selectHelper); selectHelper = null }
  $('info').style.display = 'none'
}

/* ================= 砚坪乐构件（平台/楼梯/地形） ================= */
/* 砚坪乐室外构件（地形 / 平台 / 楼梯）：**按类别合并**成少量网格。
 * 原型是每根柱、每段栏杆各一个 Mesh（砚坪乐规格 2300+ 个 → 4683 draw call），
 * 这里改成：每个类别收集 geometry → 合并成 1 个 Mesh（约 5 个 draw call），
 * 同时保留一份「逻辑对象表」（ypObjects），供点选、信息面板、清单造价使用。
 * 点选不依赖网格身份：射线命中后用命中点反查对象（平台 = 点在多边形内；楼梯 = 距路径最近）。 */
// 直接写盒子顶点（不创建 BufferGeometry 对象）：砚坪乐有约 3650 根柱/栏杆件，
// 逐件 new BoxGeometry + merge 要 8 秒，直接写 typed array 后一次成型只需几十毫秒。
function ypAcc() { return { pos: [], nor: [], uv: [] } }
function ypBox(acc, cx, cy, cz, sx, sy, sz, ang) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2
  const t = (ang || 0), c = Math.cos(t), s = Math.sin(t)   // 平面 +Y 映射到世界 -Z，故用 +ang
  const rot = (x, y, z) => [x * c + z * s, y, -x * s + z * c]
  const faces = [
    [0, 0, 1, [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]],
    [0, 0, -1, [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]],
    [1, 0, 0, [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]],
    [-1, 0, 0, [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]],
    [0, 1, 0, [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]],
    [0, -1, 0, [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]],
  ]
  for (const [nx0, ny0, nz0, quad] of faces) {
    const n = rot(nx0, ny0, nz0)
    const v = quad.map((q) => rot(q[0], q[1], q[2]))
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const q = v[k]
      acc.pos.push(cx + q[0], cy + q[1], cz + q[2])
      acc.nor.push(n[0], n[1], n[2])
      acc.uv.push(0, 0)
    }
  }
}

function ypBeam(acc, cx, cy, cz, dir, w, h, len) {
  const g = new THREE.BoxGeometry(w, h, len).toNonIndexed()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize())
  g.applyQuaternion(q)
  g.translate(cx, cy, cz)
  const pa = g.attributes.position.array, na = g.attributes.normal.array, ua = g.attributes.uv.array
  for (let i = 0; i < pa.length; i++) acc.pos.push(pa[i])
  for (let i = 0; i < na.length; i++) acc.nor.push(na[i])
  for (let i = 0; i < ua.length; i++) acc.uv.push(ua[i])
}
/* 竖直薄板：两端各给底/顶标高，沿 a→b 挤出厚度 t（玻璃栏板、白墙、石材侧板都用它）。
 * 与 ypBeam 的区别：板是**竖直**的，顶/底随坡度走，不会随梯段倾斜。 */
function ypPanel(acc, a, b, zB0, zT0, zB1, zT1, t) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const L = Math.hypot(dx, dy) || 1e-6
  const ox = -(dy / L) * (t / 2), oy = (dx / L) * (t / 2)
  const P = [
    [a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy], [b[0] - ox, b[1] - oy], [a[0] - ox, a[1] - oy],
  ]
  const zb = [zB0, zB1, zB1, zB0], zt = [zT0, zT1, zT1, zT0]
  const C = P.map((q, i) => [[q[0], zb[i], -q[1]], [q[0], zt[i], -q[1]]])
  const faces = [
    [C[0][0], C[1][0], C[1][1], C[0][1]], [ox, 0, -oy],          // +法向
    [C[1][0], C[2][0], C[2][1], C[1][1]], [dx / L, 0, -dy / L],  // b 端
    [C[2][0], C[3][0], C[3][1], C[2][1]], [-ox, 0, oy],          // -法向
    [C[3][0], C[0][0], C[0][1], C[3][1]], [-dx / L, 0, dy / L],  // a 端
    [C[0][1], C[1][1], C[2][1], C[3][1]], [0, 1, 0],             // 顶
    [C[3][0], C[2][0], C[1][0], C[0][0]], [0, -1, 0],            // 底
  ]
  for (let f = 0; f < faces.length; f += 2) {
    const q = faces[f], want = faces[f + 1]
    const u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]]
    const v = [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const nl = Math.hypot(n[0], n[1], n[2]) || 1
    n = [n[0] / nl, n[1] / nl, n[2] / nl]
    const flip = (n[0] * want[0] + n[1] * want[1] + n[2] * want[2]) < 0
    const tri = flip ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3]
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
    for (const i of tri) {
      acc.pos.push(q[i][0], q[i][1], q[i][2])
      acc.nor.push(flip ? -n[0] : n[0], flip ? -n[1] : n[1], flip ? -n[2] : n[2])
      acc.uv.push(uv[i][0] * L, uv[i][1])
    }
  }
}
/* 把现成的 BufferGeometry（平台板等）灌进顶点累加器，便于与别的构件同材质合并 */
function accFromGeom(acc, g) {
  const pos = g.attributes.position.array
  const nor = g.attributes.normal ? g.attributes.normal.array : null
  const uva = g.attributes.uv ? g.attributes.uv.array : null
  const idx = g.index ? g.index.array : null
  const push = (i) => {
    acc.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
    acc.nor.push(nor ? nor[i * 3] : 0, nor ? nor[i * 3 + 1] : 1, nor ? nor[i * 3 + 2] : 0)
    acc.uv.push(uva ? uva[i * 2] : 0, uva ? uva[i * 2 + 1] : 0)
  }
  if (idx) for (let k = 0; k < idx.length; k++) push(idx[k])
  else for (let k = 0; k < pos.length / 3; k++) push(k)
}
function ypMesh(acc, material, name) {
  if (!acc.pos.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2))
  const m = new THREE.Mesh(g, material)
  m.name = name; m.castShadow = true; m.receiveShadow = true
  return m
}

let ypState = null // { group, meshes:{terrain,slab,post,rail,stair}, objects:[], box }
let ypRailRanges = []   // 模块级：合并网格里每组围栏的三角面区间
let ypRailingGroups = [] // 模块级：围栏组（编号/宿主/边长），供平台面板列出
function buildYanpingComponents(spec, M) {
  const Y = spec.园区 || {}
  const C = Y['园区构件']
  if (!C) return null
  const g = new THREE.Group(); g.name = '砚坪乐构件'
  const wood = new THREE.MeshStandardMaterial({ color: 0x9c6b3c, roughness: 0.84 })   // 木楼梯：深棕防腐木（照片 Z32）
  const railM = new THREE.MeshStandardMaterial({ color: 0x96673c, roughness: 0.85 })
  const grass = (M && M.grass) || new THREE.MeshStandardMaterial({ color: 0x7a9a5a, roughness: 0.95 })
  // 木平台板缝贴图（程序化：每 0.15 m 一道缝）
  function makeDeckTex() {
    const cv = document.createElement('canvas')
    cv.width = 64; cv.height = 64
    const g2 = cv.getContext('2d')
    g2.fillStyle = '#c08a52'; g2.fillRect(0, 0, 64, 64)
    g2.strokeStyle = 'rgba(86,56,28,0.55)'; g2.lineWidth = 2
    for (let i = 0; i < 64; i += 16) {
      g2.beginPath(); g2.moveTo(0, i + 0.5); g2.lineTo(64, i + 0.5); g2.stroke()
    }
    const t = new THREE.CanvasTexture(cv)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / 0.6, 1 / 0.6)
    t.anisotropy = 4
    return t
  }
  const deckM = new THREE.MeshStandardMaterial({ map: makeDeckTex(), roughness: 0.84, metalness: 0.0 })

  const G = { terrain: [], slab: [] }
  const railingGroups = ypRailingGroups
  railingGroups.length = 0   // 围栏编号用：一个立杆 + 一段扶手 = 一组
  // 用户删掉的围栏组：编号清单里打 已删除 标记，这里按 (宿主|边|段) 反查
  const railRows = (C['围栏编号'] || [])
  const railRemoved = new Set(C['围栏删除'] || [])
  const railRanges = ypRailRanges
  railRanges.length = 0
  const railWood = new Set(C['围栏木质'] || [])   // 这些组强制做木质（区域内原玻璃栏板）
  const railKeyToId = new Map()
  const extraRemoved = new Set()
  for (const r of railRows) {
    if (r['边'] !== undefined && r['边'] !== '-' && r['段'] !== '-') railKeyToId.set(r['宿主'] + '|' + r['边'] + '|' + r['段'], r['编号'])
    if (r['已删除'] && r['附加索引'] !== undefined) extraRemoved.add(r['附加索引'])
  }
  const railKeyRemoved = (host, edge, seg) => {
    const id = railKeyToId.get(host + '|' + edge + '|' + seg)
    return !!id && railRemoved.has(id)
  }
  const A = { post: ypAcc(), rail: ypAcc(), stair: ypAcc(), stone: ypAcc(), metal: ypAcc(), glass: ypAcc(), wall: ypAcc(), warn: ypAcc() } // 柱/栏杆/踏步/石材/玻璃/墙：顶点直写
  const objects = []

  // —— 地形高度场 ——
  const T = C.地形
  function groundAt(x, y) {
    if (!T) return -1e9
    const i = Math.round((x - T.x0) / T.step), j = Math.round((y - T.y0) / T.step)
    if (i < 0 || j < 0 || i >= T.nx || j >= T.ny) return -1e9
    return T.h[j * T.nx + i]
  }
  if (T) {
    const pos = [], idx = []
    for (let j = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++) {
      pos.push(T.x0 + i * T.step, T.h[j * T.nx + i], -(T.y0 + j * T.step))
    }
    for (let j = 0; j < T.ny - 1; j++) for (let i = 0; i < T.nx - 1; i++) {
      const a = j * T.nx + i, b = a + 1, c = a + T.nx, d = c + 1
      idx.push(a, b, c, b, d, c)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx); geo.computeVertexNormals()
    G.terrain.push(geo)
  }

  // 楼梯接口点（栏杆开口）
  const stairEnds = []
  for (const s of (C.楼梯 || [])) {
    const p = s['路径'] || []
    const rr = Math.max(0.35, (s['宽_m'] || 1.2) / 2 - 0.05)
    if (p.length) { stairEnds.push({ q: p[0], r: rr }, { q: p[p.length - 1], r: rr }) }
  }
  const nearStair = (x, y) => stairEnds.some(({ q, r }) => Math.hypot(q[0] - x, q[1] - y) < r)

  // —— 平台 ——
  for (const p of (C.平台 || [])) {
    const poly = p.poly || []
    if (poly.length < 3) continue
    const top = p['标高']
    const th = p['板厚_m'] || 0.10
    const pavingCol = p['面层颜色']
    const stoneDeck = p['面层材质'] === '花岗岩'
    if (stoneDeck) accFromGeom(A.stone, extrudePolygon(poly, top - th, top))
    else {
      if (pavingCol) G.paving = G.paving || []
      ;(pavingCol ? G.paving : G.slab).push(extrudePolygon(poly, top - th, top))
    }
    let posts = 0, railLen = 0
    const isWall = p['支撑'] === '墙'
    if (isWall) {
      const tw = p['墙厚_m'] || 0.35
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (L < 0.2) continue
        const midx = (a[0] + b[0]) / 2, midy = (a[1] + b[1]) / 2
        const gnd = groundAt(midx, midy)
        const zb = (gnd < -1e8 ? top - 3.0 : gnd - 0.35)
        const hh = (top - th) - zb
        if (hh > 0.15) ypBox(A.wall, midx, zb + hh / 2, -midy, L + tw, hh, tw, Math.atan2(b[1] - a[1], b[0] - a[0]))
      }
    }
    const st = p['支柱'] || {}
    const sp = st['间距_m'] || 1.5, sw = st['截面_m'] || 0.15
    const xs = poly.map(q => q[0]), ys = poly.map(q => q[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    if (!isWall) for (let x = x0 + sp / 2; x < x1; x += sp) for (let y = y0 + sp / 2; y < y1; y += sp) {
      if (!pointInPoly(x, y, poly)) continue
      const gr = groundAt(x, y)
      if (gr < -1e8) continue
      const h = (top - th) - gr
      if (h < 0.2 || h > 12) continue
      ypBox(A.post, x, gr + h / 2, -y, sw, h, sw, 0); posts++
    }
    // 栏杆
    const r = p['栏杆'] || {}
    const rh = r['高_m'] || 1.05, rp = r['间距_m'] || 1.4
    const fw = (r['扶手'] || [0.09, 0.05])[0], mw = (r['中横档'] || [0.04, 0.04])[0]
    const mh = r['中横档高_m'] != null ? r['中横档高_m'] : 0.48
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1])
      // 封边板（板下 0.18 m 深木）
      if (L > 0.1) {
        ypBox(stoneDeck ? A.stone : A.rail, (a[0] + b[0]) / 2, top - th - 0.09, -(a[1] + b[1]) / 2,
              L + 0.04, 0.18, 0.05, Math.atan2(b[1] - a[1], b[0] - a[0]))
      }
      const n = Math.max(1, Math.round(L / rp))
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n
        const xa = a[0] + (b[0] - a[0]) * t0, ya = a[1] + (b[1] - a[1]) * t0
        const xb = a[0] + (b[0] - a[0]) * t1, yb = a[1] + (b[1] - a[1]) * t1
        if (railKeyRemoved(p.id, i + 1, k + 1)) continue
        railingGroups.push({
          id: 'R' + String(railingGroups.length + 1).padStart(2, '0'),
          平台: p.id, 边: i + 1, 段: k + 1,
          长_m: +Math.hypot(xb - xa, yb - ya).toFixed(2),
          标高: +top.toFixed(2),
          _at: [(xa + xb) / 2, (ya + yb) / 2, top + rh + 0.30],
          _p0: [xa, ya], _p1: [xb, yb], _top: top,
        })
        const pw = r['立柱_m'] || 0.09
        const gid = railKeyToId.get(p.id + '|' + (i + 1) + '|' + (k + 1))
        const isGlass = (r['材质'] === 'glass') && !(gid && railWood.has(gid))
        if (isGlass) {
          // 玻璃整段跳过楼梯口：按 0.20 m 采样，任一点落在洞口内就整段不画
          // （只查两个端点会漏掉"跨过洞口"的段，留下一截黑色金属扶手）
          {
            const gL0 = Math.hypot(xb - xa, yb - ya)
            const gN = Math.max(1, Math.round(gL0 / 0.20))
            let hitStair = false
            for (let gk = 0; gk <= gN; gk++) {
              const gt = gk / gN
              if (nearStair(xa + (xb - xa) * gt, ya + (yb - ya) * gt)) { hitStair = true; break }
            }
            if (hitStair) continue
          }
          // 玻璃栏板：金属立柱 + 玻璃板 + 金属扶手
          ypBox(A.metal, xa, top + (rh + 0.05) / 2, -ya, 0.05, rh + 0.05, 0.05, 0)
          const gmx = (xa + xb) / 2, gmy = (ya + yb) / 2
          const gL = Math.hypot(xb - xa, yb - ya)
          ypBox(A.glass, gmx, top + 0.55, -gmy, gL - 0.08, 1.0, 0.02, Math.atan2(yb - ya, xb - xa))
          ypBox(A.metal, gmx, top + rh, -gmy, gL, 0.05, 0.06, Math.atan2(yb - ya, xb - xa))
          railLen += gL
          continue
        }
        // 与楼梯同规格：立柱通高 1.13（柱头高出扶手）、上扶手 + 下横档 + 竖向方木。
        // 楼梯口不再整段跳过，而是按 0.10 m 采样后只跳过洞口、把两侧余段画满，才能和楼梯扶手接上。
        const segL0 = Math.hypot(xb - xa, yb - ya)
        const angS = Math.atan2(yb - ya, xb - xa)
        const nSub = Math.max(1, Math.round(segL0 / 0.10))
        const okT = []
        for (let k2 = 0; k2 <= nSub; k2++) {
          const t = k2 / nSub
          okT.push(!nearStair(xa + (xb - xa) * t, ya + (yb - ya) * t))
        }
        const runs = []
        let s0 = null
        for (let k2 = 0; k2 < okT.length; k2++) {
          if (okT[k2] && s0 === null) s0 = k2
          if ((!okT[k2] || k2 === okT.length - 1) && s0 !== null) {
            const e0 = okT[k2] ? k2 : k2 - 1
            if (e0 >= s0) runs.push([s0 / nSub, e0 / nSub])
            s0 = null
          }
        }
        const _vStart = A.rail.pos.length / 3
        for (const [ta, tb2] of runs) {
          const rax = xa + (xb - xa) * ta, ray = ya + (yb - ya) * ta
          const rbx = xa + (xb - xa) * tb2, rby = ya + (yb - ya) * tb2
          const runL = Math.hypot(rbx - rax, rby - ray)
          if (runL < 0.20) continue
          const rmx = (rax + rbx) / 2, rmy = (ray + rby) / 2
          ypBox(A.rail, rax, top + 0.565, -ray, pw, 1.13, pw, 0)              // 立柱（柱头高出扶手）
          ypBox(A.rail, rmx, top + rh - 0.025, -rmy, runL, 0.055, 0.075, angS) // 上扶手
          ypBox(A.rail, rmx, top + 0.16, -rmy, runL, 0.045, 0.05, angS)        // 下横档
          const nbp = Math.max(2, Math.round(runL / 0.15))
          for (let ip = 0; ip <= nbp; ip++) {                                  // 竖向方木
            const tp = ip / nbp
            ypBox(A.rail, rax + (rbx - rax) * tp, top + 0.60, -(ray + (rby - ray) * tp), 0.032, 0.90, 0.032, 0)
          }
          railLen += runL
        }
        if (gid && A.rail.pos.length / 3 > _vStart) {
          railRanges.push({ id: gid, start: _vStart, end: A.rail.pos.length / 3 })
        }
      }
    }
    objects.push({ kind: '平台', id: p.id, 名称: p['名称'], 标高: top, poly, area: polyArea(poly), posts, railLen, x0, x1, y0, y1 })
  }

  // —— 附加构件（Z07 立面细节：窗/招牌/屋面） ——
  if (C.附加构件 && C.附加构件.length) {
    const groups = new Map()
    const push = (col, g) => {
      const k = col.join(',')
      if (!groups.has(k)) groups.set(k, { col, geos: [] })
      groups.get(k).geos.push(g)
    }
    for (let feIdx = 0; feIdx < C.附加构件.length; feIdx++) {
      const it = C.附加构件[feIdx]
      if (extraRemoved.has(feIdx)) continue
      const col = (it['颜色'] || [200, 200, 200, 255]).slice(0, 4)
      if (it['类型'] === 'box') {
        const [su, sn, sh] = it['尺寸']
        const g = new THREE.BoxGeometry(su, sh, sn)
        g.rotateY(it['偏航'] || 0)   // 平面 +Y -> 世界 -Z，偏航按 +yaw 旋转
        g.translate(it['中心'][0], it['中心'][2], -it['中心'][1])
        push(col, g.toNonIndexed())
      } else if (it['类型'] === 'prism') {
        const vs = it['顶点'], fs = it['面']
        const pos = []
        for (const f of fs) for (const idx of f) pos.push(vs[idx][0], vs[idx][2], -vs[idx][1])
        const pgeo = new THREE.BufferGeometry()
        pgeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        pgeo.computeVertexNormals()
        const nv = pgeo.attributes.position.count
        pgeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(nv * 2), 2))
        const pm = new THREE.Mesh(pgeo, new THREE.MeshStandardMaterial({
          color: new THREE.Color(col[0] / 255 * 0.7, col[1] / 255 * 0.7, col[2] / 255 * 0.7),
          roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
        }))
        pm.castShadow = true; pm.receiveShadow = false
        pm.name = 'yp-prism'
        g.add(pm)
      }
    }
    for (const { col, geos } of groups.values()) {
      const merged = mergeToMesh ? mergeToMesh(geos, null) : null
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(col[0] / 255, col[1] / 255, col[2] / 255),
        roughness: 0.8, metalness: 0.02,
        transparent: col[3] < 255, opacity: col[3] < 255 ? col[3] / 255 : 1,
        side: THREE.DoubleSide,
      })
      if (merged && merged.geometry) { merged.material = mat; merged.castShadow = true; g.add(merged) }
      else { for (const gg of geos) { const mm = new THREE.Mesh(gg, mat); mm.castShadow = true; g.add(mm) } }
    }
  }

  // —— 楼梯 ——
  for (const s of (C.楼梯 || [])) {
    const path = s['路径'] || []
    if (path.length < 2) continue
    const n = Math.max(2, s['踏步数'] || 2)
    const w = s['宽_m'] || 1.2, za = s['起点标高'], zb = s['终点标高']
    const th = s['踏步厚_m'] || 0.10
    const cum = [0]
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const total = cum[cum.length - 1] || 1
    const at = (t) => {
      const L = total * t
      for (let i = 0; i < cum.length - 1; i++) {
        if (L <= cum[i + 1]) {
          const f = (L - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i])
          return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f]
        }
      }
      return path[path.length - 1]
    }
    // 两端各加一块 0.35 m 搭接板，压住楼梯与平台的接缝
    const dirE = total > 0.01
      ? [(path[1][0] - path[0][0]) / total, (path[1][1] - path[0][1]) / total]
      : [1, 0]
    const dirE2 = total > 0.01
      ? [(path[path.length - 1][0] - path[path.length - 2][0]) / total,
         (path[path.length - 1][1] - path[path.length - 2][1]) / total]
      : [1, 0]
    const padL = 0.35
    const padAcc = s['面层'] === '花岗岩' ? A.stone : A.stair
    ypBox(padAcc, path[0][0] - dirE[0] * padL / 2, za - th / 2, -(path[0][1] - dirE[1] * padL / 2),
          padL, th, w, Math.atan2(dirE[1], dirE[0]))
    ypBox(padAcc, path[path.length - 1][0] + dirE2[0] * padL / 2, zb - th / 2,
          -(path[path.length - 1][1] + dirE2[1] * padL / 2), padL, th, w, Math.atan2(dirE2[1], dirE2[0]))

    // 样式（照片核对用）：面层=花岗岩 → 石材踏步 + 实心侧腹；栏板=玻璃 → 玻璃板 + 黑色压顶；侧墙 → 竖直墙板
    const stone = s['面层'] === '花岗岩'
    const glassRail = s['栏板'] === '玻璃'
    const sideWalls = s['侧墙'] || null
    const stairAcc = stone ? A.stone : A.stair
    const thT = stone ? 0.06 : th
    const baseZ = s['底部标高'] != null ? Number(s['底部标高']) : Math.min(za, zb)
    const stairRailH = Number(s['扶手高_m']) > 0 ? Number(s['扶手高_m']) : 1.05   // 数据字段，缺省 1.05
    let prevZ = za
    for (let i = 0; i < n; i++) {
      const p0 = at(i / n), p1 = at((i + 1) / n)
      const z = za + (zb - za) * (i + 1) / n
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0])
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
      ypBox(stairAcc, (p0[0] + p1[0]) / 2, z - thT / 2, -(p0[1] + p1[1]) / 2, L + 0.06, thT, w, ang)
      const rise = z - prevZ
      if (rise > 0.02 && s['踢面'] !== false) {   // 踢面=数据字段；缺省按有踢面处理
        ypBox(stairAcc, p0[0], z - rise / 2, -p0[1], 0.05, rise + 0.02, w, ang)
      }
      if (!stone) {   // 木梯：踏面前沿一条黄色防滑条（照片 Z32 每级都有，石材梯不加）
        const ddx = p1[0] - p0[0], ddy = p1[1] - p0[1]
        const dl = Math.hypot(ddx, ddy) || 1
        ypBox(A.warn, p0[0] + (ddx / dl) * 0.05, z + 0.006, -(p0[1] + (ddy / dl) * 0.05),
              0.05, 0.012, Math.max(0.3, w - 0.10), ang)
      }
      if (stone) { // 实心侧腹：从底部标高填到该级顶面，读起来是整块石梯而不是悬空踏板
        const hh = z - thT - baseZ
        if (hh > 0.05) ypBox(stairAcc, (p0[0] + p1[0]) / 2, baseZ + hh / 2, -(p0[1] + p1[1]) / 2, L + 0.02, hh, w - 0.02, ang)
      }
      prevZ = z
    }

    // 侧墙（竖直板，顶标高恒定）：照片里楼梯北侧是齐屋面的大白墙
    if (sideWalls) {
      const p0 = at(0), p1 = at(1)
      const dxq = p1[0] - p0[0], dyq = p1[1] - p0[1]
      const Lq = Math.hypot(dxq, dyq) || 1
      for (const [name, sgn] of [['左', 1], ['右', -1]]) {
        const cfg = sideWalls[name]
        if (!cfg) continue
        const tw = Number(cfg['厚_m'] || 0.30)
        const off = w / 2 + tw / 2 - 0.01
        const px = (-dyq / Lq) * sgn * off, py = (dxq / Lq) * sgn * off
        const top = cfg['顶标高'] != null ? Number(cfg['顶标高']) : zb + 1.0
        // 延长_m=[起端,端端]：让相邻两跑的墙连成一道（中间平台处不留断口）
        const ext = Array.isArray(cfg['延长_m']) ? cfg['延长_m'] : [0, 0]
        const ux = dxq / Lq, uy = dyq / Lq
        const pa = [p0[0] + px - ux * Number(ext[0] || 0), p0[1] + py - uy * Number(ext[0] || 0)]
        const pb = [p1[0] + px + ux * Number(ext[1] || 0), p1[1] + py + uy * Number(ext[1] || 0)]
        ypPanel(A.wall, pa, pb, baseZ - 0.30, top, baseZ - 0.30, top, tw)
      }
    }

    // 梯帮梁（两侧 0.05×0.26 斜梁）+ 两侧扶手（立柱 + 上下横档）
    const sideOff = w / 2 - 0.07
    const segN = Math.max(2, Math.round(total / 1.4))
    const perp = path.length > 1
      ? (() => { const dx = path[1][0] - path[0][0], dy = path[1][1] - path[0][1], L0 = Math.hypot(dx, dy) || 1; return [-dy / L0, dx / L0] })()
      : [0, 1]
    for (const sgn of [-1, 1]) {
      // 有侧墙的一侧不再画栏杆（照片：北侧是整面白墙）
      const sideName = sgn > 0 ? '左' : '右'
      if (sideWalls && sideWalls[sideName]) continue
      const pts = []
      for (let k = 0; k <= segN; k++) {
        const t = k / segN
        const q = at(t)
        const t2 = Math.min(1, t + 0.02)
        const q2 = at(t2)
        let dx = q2[0] - q[0], dy = q2[1] - q[1]
        let Ld = Math.hypot(dx, dy)
        if (Ld < 1e-6) { dx = perp[1]; dy = -perp[0]; Ld = 1 }
        const px = -dy / Ld, py = dx / Ld       // 逐点法向，弧形梯不会偏
        pts.push([q[0] + sgn * sideOff * px, q[1] + sgn * sideOff * py, za + (zb - za) * t])
      }
      // 两端各延伸 1.1 m（水平段），与平台栏杆在开口处搭接成合围
      {
        const q0 = at(0), q1 = at(1)
        const e0 = at(0.02)
        let dx0 = q0[0] - e0[0], dy0 = q0[1] - e0[1]
        let l0 = Math.hypot(dx0, dy0) || 1
        const n0 = [-dy0 / l0, dx0 / l0]
        const p0e = at(0.98)
        let dx1 = q1[0] - p0e[0], dy1 = q1[1] - p0e[1]
        let l1 = Math.hypot(dx1, dy1) || 1
        const n1 = [-dy1 / l1, dx1 / l1]
        const ux0 = -n0[1], uy0 = n0[0]
        const ux1 = -n1[1], uy1 = n1[0]
        // 两端都只出 0.10 m：楼梯扶手在平台边缘齐平收头，不往平台面上伸
        const ext = 0.10
        pts.unshift([pts[0][0] - ux0 * ext, pts[0][1] - uy0 * ext, za])
        pts.push([pts[pts.length - 1][0] + ux1 * ext, pts[pts.length - 1][1] + uy1 * ext, zb])
      }
      for (let k = 0; k < segN; k++) {
        if (railKeyRemoved(s.id, sideName, k + 1)) continue
        const a = pts[k], b = pts[k + 1]
        const dir = new THREE.Vector3(b[0] - a[0], b[2] - a[2], -(b[1] - a[1]))
        const len = dir.length()
        if (len < 0.05) continue
        if (glassRail) {
          // 玻璃栏板：竖直玻璃板（上沿随坡度）+ 黑色金属压顶；石材梯不画梯帮梁（实心侧腹已占位）
          if (!stone) ypBeam(A.rail, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2 - 0.16, -(a[1] + b[1]) / 2, dir, 0.05, 0.26, len)
          ypPanel(A.glass, [a[0], a[1]], [b[0], b[1]], a[2] + 0.03, a[2] + 1.02, b[2] + 0.03, b[2] + 1.02, 0.02)
          ypBeam(A.metal, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2 + stairRailH, -(a[1] + b[1]) / 2, dir, 0.06, 0.05, len + 0.02)
          continue
        }
        ypBeam(A.rail, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2 - 0.16, -(a[1] + b[1]) / 2, dir, 0.05, 0.26, len)
        ypBeam(A.rail, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2 + stairRailH, -(a[1] + b[1]) / 2, dir, 0.075, 0.055, len + 0.02)
        ypBeam(A.rail, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2 + 0.16, -(a[1] + b[1]) / 2, dir, 0.05, 0.045, len)
        // 竖向栏杆：照片里约 0.15 m 一根细方木，竖直（不随坡倾斜）
        const nbal = Math.max(2, Math.round(len / 0.15))
        for (let ib = 0; ib <= nbal; ib++) {
          const tb = ib / nbal
          const bx = a[0] + (b[0] - a[0]) * tb
          const by = a[1] + (b[1] - a[1]) * tb
          const bz = a[2] + (b[2] - a[2]) * tb
          ypBox(A.rail, bx, bz + 0.60, -by, 0.032, 0.90, 0.032, 0)
        }
      }
      for (let k = 0; k <= segN; k++) {
        if (railKeyRemoved(s.id, sideName, k + 1) && railKeyRemoved(s.id, sideName, k)) continue
        const a = pts[k]
        // 木梯立柱通高 1.13（柱头高出扶手 1.05 约 8 cm，照片做法）
        ypBox(glassRail ? A.metal : A.rail, a[0], a[2] + 0.56, -a[1], glassRail ? 0.05 : 0.09, glassRail ? 1.05 : 1.13, glassRail ? 0.05 : 0.09, 0)
      }
    }
    // 与平台栏杆搭接：每条梯段扶手顶端向同侧的平台扶手端头补一小段水平栏杆。
    // 只连左右两侧，不跨洞口（上一版横跨楼梯口把楼梯堵死了）。
    {
      const topIsStart = za >= zb
      const pTop = topIsStart ? at(0) : at(1)
      const pNear = topIsStart ? at(0.15) : at(0.85)
      let dxT = pTop[0] - pNear[0], dyT = pTop[1] - pNear[1]
      const dT = Math.hypot(dxT, dyT) || 1
      dxT /= dT; dyT /= dT
      const nxT = -dyT, nyT = dxT
      const topZ = Math.max(za, zb)
      for (const sgn of [-1, 1]) {
        // 该侧楼梯扶手顶端（梯宽边缘）
        const ex = pTop[0] + nxT * (w / 2) * sgn, ey = pTop[1] + nyT * (w / 2) * sgn
        let bestJ = null
        for (const rg of railingGroups) {
          if (rg._top == null || Math.abs(rg._top - topZ) > 0.8) continue
          for (const pp of [rg._p0, rg._p1]) {
            const side = (pp[0] - pTop[0]) * nxT + (pp[1] - pTop[1]) * nyT
            if (side * sgn <= 0.02) continue                 // 必须在同一侧
            const d = Math.hypot(pp[0] - ex, pp[1] - ey)
            if (d > 1.6) continue
            if (!bestJ || d < bestJ.d) bestJ = { d, pp }
          }
        }
        if (!bestJ || bestJ.d < 0.05) continue
        const a2x = ex, a2y = ey, b2x = bestJ.pp[0], b2y = bestJ.pp[1]
        const L2 = bestJ.d, ang2 = Math.atan2(b2y - a2y, b2x - a2x)
        const m2x = (a2x + b2x) / 2, m2y = (a2y + b2y) / 2
        ypBox(A.rail, m2x, topZ + stairRailH - 0.025, -m2y, L2, 0.055, 0.075, ang2)
        ypBox(A.rail, m2x, topZ + 0.16, -m2y, L2, 0.045, 0.05, ang2)
        for (let i2 = 1; i2 <= Math.max(1, Math.round(L2 / 0.15)) - 1; i2++) {
          const t2 = i2 / Math.max(1, Math.round(L2 / 0.15))
          ypBox(A.rail, a2x + (b2x - a2x) * t2, topZ + 0.60, -(a2y + (b2y - a2y) * t2), 0.032, 0.90, 0.032, 0)
        }
      }
    }
    objects.push({ kind: '楼梯', id: s.id, 名称: s['名称'], 踏步数: n, 宽_m: w, 起点标高: za, 终点标高: zb, 路径: path, length: total })
  }

  // —— 合并：每类 1 个 Mesh ——
  const meshes = {}
  const pavingM = new THREE.MeshStandardMaterial({ color: 0xD6C8B0, roughness: 0.95, metalness: 0 })
  const glassM = new THREE.MeshStandardMaterial({ color: 0xC9DDE4, roughness: 0.08, metalness: 0.15,
    transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
  const wallM = new THREE.MeshStandardMaterial({ color: 0xDCD8CE, roughness: 0.92, metalness: 0.0 })
  // 花岗岩（照片：深灰麻点石材，踏步 + 实心侧腹 + 侧板都是它）
  const stoneM = new THREE.MeshStandardMaterial({ color: 0x4E4E4C, roughness: 0.78, metalness: 0.04 })
  const metalM = new THREE.MeshStandardMaterial({ color: 0x22232A, roughness: 0.45, metalness: 0.55 })
  const warnM = new THREE.MeshStandardMaterial({ color: 0xE8B21C, roughness: 0.5, metalness: 0.05 })
  const matOf = { terrain: grass, slab: deckM, post: railM, rail: railM, stair: wood, stone: stoneM, metal: metalM, warn: warnM, paving: pavingM, glass: glassM, wall: wallM }
  for (const key of Object.keys(G)) {
    if (!G[key].length) continue
    if (key === 'slab') {
      for (const gg of G[key]) planarUV(gg, 0.6)   // 世界尺度 UV，板缝 0.15 m 一道
    }
    const mesh = mergeToMesh(G[key], matOf[key])
    if (!mesh) continue
    mesh.name = '砚坪乐 · ' + key
    mesh.userData.ypCat = key
    mesh.userData.isYanping = true
    if (key === 'terrain') mesh.castShadow = false
    meshes[key] = mesh
    g.add(mesh)
  }
  for (const key of Object.keys(A)) {
    const mesh = ypMesh(A[key], matOf[key], '砚坪乐 · ' + key)
    if (!mesh) continue
    mesh.userData.ypCat = key
    mesh.userData.isYanping = true
    meshes[key] = mesh
    g.add(mesh)
  }
  ypState = { group: g, meshes, objects }
  return g
}

function polyArea(poly) {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length]
    a += p[0] * q[1] - q[0] * p[1]
  }
  return Math.abs(a) / 2
}


// 装饰性线脚开关（默认全关）：踢脚线/天花分格梁不是规格数据里的东西，是临时加的装饰几何。
// 需要时在规格里显式打开：园区.渲染选项 = { 踢脚线: true, 天花分格梁: true }
let RENDER_TRIM = { skirt: false, beam: false, trees: false }

// 剖切：用 three 的全局裁剪平面（renderer.clippingPlanes），不克隆材质、不改几何，
// 因此对"管线/合并网格/实例化摆件"一律生效，且关闭时零残留。
const SECTION = { on: false, axis: 'x', pos: 0, flip: false, min: -100, max: 100, init: false }

// 结构视图：只看柱梁墙 / 只显可拆墙。不改几何，只切 visible 与材质。
const STRUCT_VIEW = { on: true, teardown: false }
let STRUCT_MATS = null // createMaterials 里赋值（M 是局部变量，模块级拿不到）
let MATS = null // 同上：createMaterials 里赋 M，模块级的调试探针/HD 贴图升级要用
let LIGHTS = null      // { hemi, sun, hemiBase }：剖切模式提亮用
function applyStructView() {
  const seen = typeof scene !== 'undefined' && scene
  if (!seen) return
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData || o.userData.part !== 'structure') return
    o.visible = STRUCT_VIEW.on
    const mat = o.userData.origMat
    if (!mat) return
    if (STRUCT_VIEW.teardown && STRUCT_MATS) o.material = o.userData['可拆'] ? STRUCT_MATS['可拆'] : o.userData['承重'] ? STRUCT_MATS['承重'] : mat
    else o.material = mat
  })
}
// 剖切模式：提亮环境光 + 隐藏屋盖，否则切开的室内是黑的、屋顶挡在上面看不见楼层
function applySectionMode() {
  if (!LIGHTS) return
  // 剖切时默认把结构件放出来（切面没有柱梁可读性差）；关闭时恢复用户原来的选择
  if (SECTION.on && !STRUCT_VIEW.on && !SECTION.__structForced) { STRUCT_VIEW.on = true; SECTION.__structForced = true }
  else if (!SECTION.on && SECTION.__structForced) { STRUCT_VIEW.on = false; SECTION.__structForced = false }
  LIGHTS.hemi.intensity = SECTION.on ? LIGHTS.hemiBase * 1.5 + 0.2 : LIGHTS.hemiBase
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData) return
    const isRoof = ['roof', 'flat', 'container_roof'].includes(o.userData.part)
    if (SECTION.on && isRoof && o.visible) { o.userData.__hidBySection = true; o.visible = false }
    else if (!SECTION.on && o.userData.__hidBySection) { o.visible = true; delete o.userData.__hidBySection }
  })
  // 场地（草地/铺装/道路）在剖切里会被切成一大块空洞，直接整体隐藏，只留建筑剖面。
  // 同理隐藏园区级摆件（树/路灯等），否则它们会悬空。
  const hideIf = (o) => {
    if (!o || !o.userData) return
    if (SECTION.on && o.visible) { o.userData.__hidBySection = true; o.visible = false }
    else if (!SECTION.on && o.userData.__hidBySection) { o.visible = true; delete o.userData.__hidBySection }
  }
  hideIf(scene.getObjectByName('场地'))
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData) return
    const lvl = o.userData.loc && o.userData.loc.level
    if (lvl === 'park') hideIf(o)
  })
}
function applySection() {
  applySectionMode()
  if (!SECTION.on) { renderer.clippingPlanes = []; return }
  // three 的裁剪语义：保留 n·p + c >= 0 的一侧。
  // 站点坐标 y 对应世界 z = -y，所以「沿 Z 切在 y=pos」= 世界 z 平面 z = -pos。
  //   x 正切：保留 x >= pos      → n=(1,0,0),  c=-pos
  //   x 反切：保留 x <= pos      → n=(-1,0,0), c= pos
  //   z 正切：保留 y >= pos      → 世界 z <= -pos → n=(0,0,-1), c=-pos
  //   z 反切：保留 y <= pos      → 世界 z >= -pos → n=(0,0,1),  c= pos
  const n = SECTION.axis === 'x'
    ? new THREE.Vector3(SECTION.flip ? -1 : 1, 0, 0)
    : new THREE.Vector3(0, 0, SECTION.flip ? 1 : -1)
  const c = SECTION.flip ? SECTION.pos : -SECTION.pos
  renderer.clippingPlanes = [new THREE.Plane(n, c)]
}
function sectionBounds() {
  // 用场景包围盒给滑块一个合理范围（首次开启时算一次）
  try {
    const box = sceneContentBox()
    if (!box || box.isEmpty()) return
    if (SECTION.axis === 'x') { SECTION.min = Math.floor(box.min.x); SECTION.max = Math.ceil(box.max.x) }
    else { SECTION.min = Math.floor(-box.max.z); SECTION.max = Math.ceil(-box.min.z) }
    if (!SECTION.init) { SECTION.pos = Math.round((SECTION.min + SECTION.max) / 2); SECTION.init = true }
  } catch (e) { /* 无场景 */ }
}
function openSectionPanel() {
  sectionBounds()
  const body = $('info-body')
  $('info').style.display = 'block'
  body.innerHTML = `<div class="sec">
    <div style="font-weight:600;margin-bottom:8px">✂ 剖切</div>
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <button data-sec="axis-x" class="${SECTION.axis === 'x' ? 'on' : ''}">沿 X</button>
      <button data-sec="axis-z" class="${SECTION.axis === 'z' ? 'on' : ''}">沿 Z</button>
      <button data-sec="flip">${SECTION.flip ? '◀ 已翻转' : '▶ 翻转'}</button>
    </div>
    <div style="margin-bottom:6px;color:#8fa3bd;font-size:12px">切面位置 ${SECTION.pos} m</div>
    <input id="sec-pos" type="range" min="${SECTION.min}" max="${SECTION.max}" step="0.5" value="${SECTION.pos}" style="width:100%">
    <div style="display:flex;gap:8px;margin-top:10px">
      <button data-sec="off">关闭剖切</button>
    </div>
  </div>`
  const range = $('sec-pos')
  range.addEventListener('input', () => { SECTION.pos = Number(range.value); applySection(); openSectionPanel() })
  body.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sec
    if (k === 'axis-x') { SECTION.axis = 'x'; SECTION.init = false; sectionBounds() }
    else if (k === 'axis-z') { SECTION.axis = 'z'; SECTION.init = false; sectionBounds() }
    else if (k === 'flip') SECTION.flip = !SECTION.flip
    else if (k === 'off') { SECTION.on = false; applySection(); $('info').style.display = 'none'; return }
    SECTION.on = true; applySection(); openSectionPanel()
  }))
}

/* 远景树林：场地外一圈背景树（纯渲染氛围，不是规格数据里的东西）。
 * 默认开；规格里 园区.渲染选项.远景树林 = false 可关。
 * 确定性：固定种子 + 规则网格抖动，同数据必得同结果（符合铁律）。
 * 不参与取景（userData.noFit），否则 fitScene 会为了这群背景树把相机拉得很远。 */
function buildDistantTrees(spec) {
  const site = specSite(spec) || {}
  const lawns = (site['草坪基底'] || []).map((l) => l['多边形_m']).filter((p) => Array.isArray(p) && p.length >= 3)
  if (!lawns.length) return null
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity
  for (const poly of lawns) for (const [x, y] of poly) {
    xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y)
  }
  const inside = (x, y, poly) => pointInPoly(x, y, poly)
  // 场地外扩 30m 作为"必须排除"的区域，树只种在 30~75m 的环带里
  const inAnySite = (x, y) => lawns.some((poly) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const [px, py] of poly) { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py) }
    if (x < minX - 30 || x > maxX + 30 || y < minY - 30 || y > maxY + 30) return false
    return inside(x, y, poly) || (x > minX - 30 && x < maxX + 30 && y > minY - 30 && y < maxY + 30)
  })
  const rnd = mulberry32(20261207)
  const trunks = [], canopies = []
  const stepX = 9
  for (let x = xmin - 78; x < xmax + 78; x += stepX) {
    for (let y = ymin - 78; y < ymax + 78; y += stepX) {
      const jx = x + (rnd() - 0.5) * 6, jy = y + (rnd() - 0.5) * 6
      if (inAnySite(jx, jy)) continue
      if (rnd() > 0.55) continue // 稀疏一些，别糊成墙
      const h = 5.5 + rnd() * 4.5
      const r = 1.6 + rnd() * 1.1
      const trunk = new THREE.CylinderGeometry(0.16, 0.22, h * 0.35, 5)
      trunk.translate(jx, h * 0.175, -jy)
      trunks.push(trunk)
      const cone = new THREE.ConeGeometry(r, h, 7)
      cone.translate(jx, h * 0.5 + h * 0.1, -jy)
      canopies.push(cone)
    }
  }
  if (!trunks.length) return null
  const g = new THREE.Group(); g.name = '远景树林'
  g.userData = { noFit: true }
  const mt = new THREE.MeshStandardMaterial({ name: '远景树干', color: 0x4a3a2a, roughness: 0.9 })
  const mc = new THREE.MeshStandardMaterial({ name: '远景树冠', color: 0x4e6b42, roughness: 0.92 })
  const m1 = mergeToMesh(trunks, mt); if (m1) { m1.userData.noFit = true; m1.castShadow = false; g.add(m1) }
  const m2 = mergeToMesh(canopies, mc); if (m2) { m2.userData.noFit = true; m2.castShadow = false; g.add(m2) }
  return g
}

function buildScene(spec, glbMap) {
  { // 读规格里的渲染选项（缺省两个装饰件都关）
    const opt = (spec.园区 && spec.园区['渲染选项']) || {}
    RENDER_TRIM = { skirt: !!opt['踢脚线'], beam: !!opt['天花分格梁'], trees: opt['远景树林'] === true }
  }
  const t0 = performance.now()
  scene.background = new THREE.Color(0xc7d8e8)
  scene.fog = new THREE.Fog(0xc9d6e2, 160, 620) // 空气透视：近端 160m 起，与天空地平色对齐

  const hemi = new THREE.HemisphereLight(0xeaf2ff, 0x6a6a58, 0.40)
  const sun = new THREE.DirectionalLight(0xfff2dd, 4.2)
  sun.position.set(90, 130, 60)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.camera.left = -160; sun.shadow.camera.right = 160
  sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 500
  sun.shadow.camera.updateProjectionMatrix()
  LIGHTS = { hemi, sun, hemiBase: hemi.intensity }
  sun.shadow.normalBias = 0.35 // 0.05 时楼层交界处会出现一条虚线状阴影 acne（楼板边缘在墙面上的自阴影）
  scene.add(hemi, sun, sun.target)
  curSun = sun; curHemi = hemi // 光线通道：日光预设/夜景模式需要句柄

  const M = createMaterials(spec)
  window_mat_lit = M.win_lit || null; window_mat_dim = M.win_dim || null
  scene.add(buildSite(spec, M))
  ypState = null // 先清空：切回不带构件的规格（如维纳乐园）时不能留着上一份的失效句柄
  const yp = (spec.园区 && spec.园区['园区构件']) ? buildYanpingComponents(spec, M) : null
  if (yp) scene.add(yp)
  { // 远景树林（默认开，规格里可关）：纯渲染氛围，不参与取景
    const trees = RENDER_TRIM.trees ? buildDistantTrees(spec) : null
    if (trees) scene.add(trees)
  }

  const total = { n: 0, expected: (spec.门窗 && spec.门窗.记录.length) || 0 }
  const ids = Object.keys(specB(spec))
  const bgroup = new THREE.Group()
  bgroup.name = '建筑群'
  for (const id of ids) {
    const g = buildBuilding(id, spec, M)
    const rg = buildRooms(id, spec, M)
    g.add(rg)
    g.userData.roomGroup = rg
    total.n += g.userData.openingCount
    bgroup.add(g)
    buildings.push(g)
  }
  scene.add(bgroup)
  window.__venaM = M
  const pr = buildProps(spec, glbMap) // 摆件：JSON 参数 → 现场编译几何，全层级渲染（GLB 类型走内嵌二进制）
  scene.add(pr.group)
  propMeshes = pr.meshes

  const labels = new THREE.Group()
  labels.name = '楼栋标注'
  for (const id of ids) {
    const p = LABEL_POS[id]
    if (p) labels.add(makeLabel(id, p[0], p[1], p[2]))
  }
  labels.visible = $('chk-labels').checked
  scene.add(labels)
  window.__venaLabels = labels

  buildLampLights(spec, FURNISH_RULES) // 光线通道：灯具真光源（可见性由聚焦层级+夜景模式控制）
  applyLightPreset(activeLightPreset) // 重建后恢复日光预设/夜景态

  const ms = Math.round(performance.now() - t0)
  $('status').textContent = `${ids.length} 栋建筑 · 洞口 ${total.n}/${total.expected} · 构建 ${ms} ms`
  // 场景已经出图了，再让浏览器空闲时去拉 HD 素材（不阻塞首屏）
  if (!hdScheduled) { hdScheduled = true; setTimeout(() => { tryApplyHD(); applyHDPack() }, 2500) }
  return ms
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
  if (composer) composer.setSize(w, h) // 后处理链自己的 RT 尺寸必须同步，否则拉伸/黑边
  if (bloomComposer) bloomComposer.setSize(w / 2, h / 2) // 辉光链半分辨率
}

// 砚坪乐构件反查：给定规格坐标 (x,y)，返回平台/楼梯在 ypState.objects 里的下标（优先级：平台 > 楼梯）
function pickYanpingAt(x, y) {
  if (!ypState) return -1
  const objs = ypState.objects
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i]
    if (o.kind !== '平台') continue
    if (o.x0 - 0.3 <= x && x <= o.x1 + 0.3 && o.y0 - 0.3 <= y && y <= o.y1 + 0.3 && pointInPoly(x, y, o.poly)) return i
  }
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i]
    if (o.kind !== '楼梯') continue
    const path = o['路径'] || []
    for (let k = 0; k < path.length - 1; k++) {
      const d = distToSeg(x, y, path[k], path[k + 1])
      if (d < (o['宽_m'] || 1.2) / 2 + 0.35) return i
    }
  }
  return -1
}
function distToSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const L2 = dx * dx + dy * dy || 1e-6
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2))
  return Math.hypot(px - (a[0] + dx * t), py - (a[1] + dy * t))
}

// 按当前层级拾取：园区→建筑；建筑→楼板；楼层→房间/走廊
function pickSel(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect()
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  )
  raycaster.setFromCamera(ndc, camera)
  const meshes = []
  scene.traverse((o) => {
    if (!o.isMesh || !o.visible || meshState(o) !== 'on') return
    if (o.userData.isProp) { meshes.push(o); return } // 摆件优先拾取（层级内任意位置）
    if (focus.level === 'park' && !o.userData.isRoom) meshes.push(o)
    else if (focus.level === 'building' && o.userData.part === 'slab') meshes.push(o)
    else if ((focus.level === 'floor' || focus.level === 'room') && o.userData.isRoom) meshes.push(o)
  })
  const hits = raycaster.intersectObjects(meshes, false)
  if (!hits.length) return null
  const ud = hits[0].object.userData
  if (ud.isProp) return { kind: 'prop', pid: ud.propId, loc: ud.loc }
  if (ud.isYanping) { // 砚坪乐构件：合并网格无身份，用命中点反查逻辑对象
    const pt = hits[0].point
    const idx = pickYanpingAt(pt.x, -pt.z)
    if (idx >= 0) return { kind: 'comp', idx }
    return null
  }
  if (focus.level === 'park') return ud.buildingId ? { kind: 'building', id: ud.buildingId } : null
  if (focus.level === 'building') return ud.part === 'slab' ? { kind: 'floor', fidx: ud.floorIdx } : null
  if (ud.isRoom) return { kind: 'room', fidx: ud.floorIdx, ridx: ud.roomIdx }
  return null
}

function focusTarget() {
  if (focus.level === 'park') return null
  if (focus.level === 'comp') return null // 构件高亮用 compBox() 精确包围盒
  const g = buildings.find((b) => b.userData.buildingId === focus.bid)
  if (!g) return null
  if (focus.level === 'building') return g
  if (focus.level === 'floor') {
    let slab = null
    g.traverse((o) => { if (!slab && o.isMesh && o.userData.part === 'slab' && o.userData.floorIdx === focus.fidx) slab = o })
    return slab || g
  }
  const rg = g.userData.roomGroup
  return (rg && rg.children.find((m) => m.userData.floorIdx === focus.fidx && m.userData.roomIdx === focus.ridx)) || g
}

// 聚焦状态分类：on 保留实体 / ghost 高强度虚化 / off 隐藏（仅园区级隐藏房间）
function meshState(o) {
  const ud = o.userData || {}
  const L = focus.level
  if (ud.isSite) return L === 'park' ? 'on' : 'ghost'
  if (ud.isProp) return propState(ud.loc)
  if (L === 'park') return ud.isRoom ? 'off' : 'on'
  if (ud.buildingId !== focus.bid) return 'ghost'
  if (ud.isRoom) {
    if (L === 'floor') return ud.floorIdx === focus.fidx ? 'on' : 'ghost'
    if (L === 'room') return (ud.floorIdx === focus.fidx && ud.roomIdx === focus.ridx) ? 'on' : 'ghost'
    return 'off' // 建筑级：房间隐藏，由楼板表达
  }
  if (ud.part === 'slab') {
    if (L === 'building') return 'on'
    if (L === 'floor') return ud.floorIdx === focus.fidx ? 'on' : 'ghost'
    return 'ghost' // 房间级：楼板作为背景
  }
  return L === 'building' ? 'on' : 'ghost' // 外壳/屋面
}

// 摆件聚焦状态：只保留「当前层级容器内」的摆件为实体，其余按父子规则虚化/隐藏
function propState(loc) {
  const L = focus.level
  if (loc.level === 'park') return L === 'park' ? 'on' : 'ghost' // 园区摆件下钻后作为环境虚化
  if (loc.bid !== focus.bid) return L === 'park' ? 'off' : 'ghost' // 其他建筑的摆件
  if (loc.level === 'building') return L === 'building' ? 'on' : (L === 'park' ? 'on' : 'ghost') // 外立面/屋顶装饰：园区可见，本栋内虚化
  if (L === 'building') return 'off' // 建筑级：楼层/房间摆件随房间隐藏
  if (loc.level === 'floor') return L === 'floor' && loc.fidx === focus.fidx ? 'on' : (L === 'room' ? 'ghost' : 'off')
  // loc.level === 'room'
  if (L === 'floor') return loc.fidx === focus.fidx ? 'ghost' : 'off' // 楼层级：本层房间摆件作环境虚化
  if (L === 'room') return loc.fidx === focus.fidx && loc.ridx === focus.ridx ? 'on' : 'ghost'
  return 'off'
}
function propPartsMesh(pid) { // 单例摆件的网格（实例化摆件请用 setPropWorld/propBox）
  const pi = propInst.get(pid)
  return pi && !pi.inst ? pi.meshes : []
}
// 把摆件记录的位置/旋转写到渲染（单例网格 or 实例矩阵）
// 摆件坐坡（P63）：落在局部地形坡面上的件，z 加地形高度（道路/广场上的不加）
function propGroundZ(spec, x, y, z) {
  if (!spec || !terrainMounds(spec).length) return z
  const h = terrainHeightAt(spec, x, y)
  if (h <= 0.001) return z
  // 落在硬质铺装上时不抬（路面/广场是平的，且已在自己的标高上）
  const areas = (specSite(spec)['道路及硬质空地'] || []).filter((a) => Array.isArray(a['矩形_m']))
  for (const a of areas) {
    const [x0, y0, x1, y1] = a['矩形_m']
    if (x >= x0 - 0.2 && x <= x1 + 0.2 && y >= y0 - 0.2 && y <= y1 + 0.2) return z
  }
  return z + h
}
function setPropWorld(rec, extraY = 0) {
  const pi = propInst.get(rec.id)
  if (!pi) return
  const [x, y, z0] = rec.位置 || [0, 0, 0]
  const z = propGroundZ(window.__venaSpec, x, y, z0) + extraY
  const rot = ((rec.旋转 || 0) * Math.PI) / 180
  if (pi.inst) {
    const g = instGroups.get(pi.key)
    if (!g) return
    _pwM.compose(_pwV.set(x, z, -y), _pwQ.setFromEuler(_pwE.set(0, rot, 0)), _pwS)
    for (const im of g.ims) { im.setMatrixAt(pi.idx, _pwM); im.instanceMatrix.needsUpdate = true }
  } else {
    for (const m of pi.meshes) { m.position.set(x, z, -y); m.rotation.y = rot }
  }
}
function propBox(pid) {
  const pi = propInst.get(pid)
  if (!pi) return null
  if (pi.inst) { // 模板几何包围盒 × 实例矩阵
    const g = instGroups.get(pi.key)
    if (!g || !g.ims.length) return null
    const m = new THREE.Matrix4()
    g.ims[0].getMatrixAt(pi.idx, m)
    const b = new THREE.Box3()
    for (const t of g.tpl) {
      t.geom.boundingBox || t.geom.computeBoundingBox()
      b.union(t.geom.boundingBox.clone().applyMatrix4(m))
    }
    return b
  }
  const parts = pi.meshes
  if (!parts.length) return null
  const b = new THREE.Box3()
  for (const m of parts) b.expandByObject(m)
  return b
}
function clearPropSelection() { selectedProp = null }

/* ---------------- 室内漫游（默认关闭，房间面板按钮进入） ---------------- */
const walk = { active: false, yaw: 0, pitch: 0, rect: null, floorY: 0, keys: {}, dragging: false, lx: 0, ly: 0 }
const HELP_ORBIT = '左键旋转 · 滚轮缩放 · 右键/Shift 平移 · 点击建筑→楼层→房间下钻 · 点击摆件选中可拖拽 · Esc 回园区'
const HELP_ROOM = '左键旋转 · 滚轮缩放 · 右键/Shift 平移 · 点击摆件选中可拖拽 · 点面板「室内漫游」进第一人称 · Esc 退出漫游/回园区'
const HELP_WALK = '室内漫游：拖拽环视 · WASD/方向键移动 · 滚轮前进/后退 · Esc 退出'
function applyWalkRot() { camera.quaternion.setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ')) }
function walkEnable() {
  const spec = window.__venaSpec
  if (!spec || focus.level !== 'room') return
  const b = specB(spec)[focus.bid]
  const f = b && floorsOf(b)[focus.fidx]
  const r = f && (f.房间 || [])[focus.ridx]
  if (!r) return
  const was = walk.active
  walk.active = true
  walk.rect = { xmin: r.定位_x_m, xmax: r.定位_x_m + r.宽_m, ymin: r.定位_y_m, ymax: r.定位_y_m + r.深_m }
  walk.floorY = f.底标高_m
  const help = $('help')
  if (help) help.textContent = HELP_WALK
  if (!was) {
    walk.keys = {}
    const cx = (walk.rect.xmin + walk.rect.xmax) / 2, cy = (walk.rect.ymin + walk.rect.ymax) / 2
    camera.position.set(cx, walk.floorY + 1.6, -cy)
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir)
    walk.yaw = Math.atan2(-dir.x, -dir.z)
    walk.pitch = 0
    applyWalkRot()
  }
}
function walkDisable() {
  if (!walk.active) return
  walk.active = false
  walk.dragging = false
  const help = $('help')
  if (help) help.textContent = focus.level === 'room' ? HELP_ROOM : HELP_ORBIT
}
function walkClamp() {
  const m = 0.25
  camera.position.x = Math.min(Math.max(camera.position.x, walk.rect.xmin + m), walk.rect.xmax - m)
  camera.position.z = Math.min(Math.max(camera.position.z, -(walk.rect.ymax - m)), -(walk.rect.ymin + m))
  camera.position.y = walk.floorY + 1.6
}
function walkForward(d) {
  const f = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw))
  camera.position.addScaledVector(f, d)
  walkClamp()
}
function walkUpdate(dt) {
  const sp = 5 * dt
  const f = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw))
  const rgt = new THREE.Vector3(-f.z, 0, f.x)
  const mv = new THREE.Vector3()
  if (walk.keys.KeyW || walk.keys.ArrowUp) mv.add(f)
  if (walk.keys.KeyS || walk.keys.ArrowDown) mv.sub(f)
  if (walk.keys.KeyA || walk.keys.ArrowLeft) mv.sub(rgt)
  if (walk.keys.KeyD || walk.keys.ArrowRight) mv.add(rgt)
  if (mv.lengthSq() > 0) { camera.position.addScaledVector(mv.normalize(), sp); walkClamp() }
}

// 应用聚焦状态：保留目标实体，其余高强度虚化，同步高亮框、相机、面板
/* 窗光（B1 的配套）：只给**当前聚焦的房间**补一组"从窗侧射进来"的日光。
 * 为什么需要：实测室内完全没有日光（只留日光时 p50=46），室内全靠半球光=纯环境光，
 * 而法线贴图在纯环境光下几乎不产生明暗 → 材质再细也看不出来。给一点方向光，
 * 法线、纹理、接触阴影才都能读出来。
 * 只对聚焦房间生效：灯数可控（≤8 盏），离开房间即移除，不影响园区全景性能。 */
let roomDaylights = []
function clearRoomDaylights() {
  for (const l of roomDaylights) { scene.remove(l); if (l.dispose) l.dispose() }
  roomDaylights = []
}
function syncRoomDaylights() {
  clearRoomDaylights()
  if (nightMode || !fxEnabled || focus.level !== 'room') return
  const spec = window.__venaSpec
  if (!spec) return
  const b = specB(spec)[focus.bid]
  const fl = b && (b['楼层'] || [])[focus.fidx]
  const r = fl && (fl['房间'] || [])[focus.ridx]
  if (!r) return
  const x0 = Number(r['定位_x_m']), y0 = Number(r['定位_y_m'])
  const w = Number(r['宽_m']), d = Number(r['深_m'])
  if (![x0, y0, w, d].every(Number.isFinite) || w < 1.2 || d < 1.2) return
  const z = Number(fl['底标高_m']) || 0
  const H = 1.75, INSET = 0.9
  // 沿两条长边等距布灯（每 ~9m 一盏），总数封顶 8 盏
  const longX = w >= d
  const span = longX ? w : d
  const n = Math.min(6, Math.max(2, Math.round(span / 11)))
  const pts = []
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    if (longX) {
      const x = x0 + w * t
      pts.push([x, y0 + INSET]); pts.push([x, y0 + d - INSET])
    } else {
      const y = y0 + d * t
      pts.push([x0 + INSET, y]); pts.push([x0 + w - INSET, y])
    }
  }
  for (const [px, py] of pts.slice(0, 6)) {
    const L = new THREE.PointLight(0xfff2e2, 6.5, Math.max(8, Math.min(w, d) * 2.2), 1.8)
    L.position.set(px, z + H, -py) // 世界坐标 = (x, z, -y)
    L.castShadow = false
    scene.add(L)
    roomDaylights.push(L)
  }
}

/* 阴影分区（A3）：太阳阴影贴图固定 4096² 铺满 ±160m 时，室内 texel 约 8cm，接触阴影糊成一片。
 * 下钻到楼栋/房间后把阴影相机收缩到 ±24~60m，texel 降到 1~3cm；**同时必须把光源平移到聚焦目标附近**
 * （只缩不放位置，焦点会掉出阴影相机范围，表现为"阴影突然消失"）。
 * 方向保持不变：position = target + SUN_DIR·220，光源朝向不变 → 明暗关系不变，只提精度。 */
const SUN_DIR = new THREE.Vector3(90, 130, 60).normalize()
function syncSunShadow(center) {
  if (!curSun) return
  const size = focus.level === 'park' ? 160 : focus.level === 'building' ? 60 : 24
  const c = curSun.shadow.camera
  if (Math.abs(c.right - size) > 0.01) {
    c.left = -size; c.right = size; c.top = size; c.bottom = -size
    c.updateProjectionMatrix()
  }
  const t = center || new THREE.Vector3(0, 0, 0)
  if (focus.level === 'park') {
    curSun.target.position.set(0, 0, 0)
    curSun.position.copy(SUN_DIR).multiplyScalar(220)
  } else {
    curSun.target.position.copy(t)
    curSun.position.copy(t).addScaledVector(SUN_DIR, 220)
  }
  curSun.target.updateMatrixWorld()
  curSun.shadow.needsUpdate = true
}

function applyFocus(moveCam) {
  const M = window.__venaM
  scene.traverse((o) => {
    if (!o.isMesh) return
    const st = meshState(o)
    o.visible = st !== 'off'
    if (!o.visible) return
    if (!o.userData.origMat) o.userData.origMat = o.material
    if (st === 'ghost' && M) { o.material = M.ghost; o.castShadow = false }
    else { o.material = o.userData.origMat; o.castShadow = true }
  })
  if (selectHelper) { scene.remove(selectHelper); selectHelper = null }
  if (selectedProp) { // 选中摆件：高亮框优先于聚焦目标
    const fb = propBox(selectedProp.pid)
    if (fb) { selectHelper = new THREE.Box3Helper(fb, 0xff7043); scene.add(selectHelper) }
    else selectedProp = null // 摆件已被删除
  }
  if (!selectHelper) {
    if (focus.level === 'comp') {
      const cb = compBox(ypState && ypState.objects[focus.compIdx])
      if (cb) { selectHelper = new THREE.Box3Helper(cb, 0xff7043); scene.add(selectHelper) }
    } else {
      const t = focusTarget()
      if (t && focus.level !== 'park') {
        selectHelper = new THREE.Box3Helper(new THREE.Box3().setFromObject(t), 0xff7043)
        scene.add(selectHelper)
      }
    }
  }
  if (window.__venaLabels) window.__venaLabels.visible = focus.level === 'park' && $('chk-labels').checked
  syncLampVisibility() // 光线通道：下钻后点亮当前容器灯具（夜景模式）
  syncRoomDaylights() // 窗光：只给当前聚焦房间补方向光（法线贴图与接触阴影才能读出来）
  { // 阴影分区：把阴影相机收缩并跟到焦点
    let ctr = null
    const ft = focusTarget()
    if (ft && focus.level !== 'park') {
      const bb = new THREE.Box3().setFromObject(ft)
      if (!bb.isEmpty()) ctr = bb.getCenter(new THREE.Vector3())
    }
    syncSunShadow(ctr)
  }
  walkDisable() // 室内漫游默认关闭，仅通过房间面板按钮进入
  const helpEl = $('help')
  if (helpEl) helpEl.textContent = focus.level === 'room' ? HELP_ROOM : HELP_ORBIT
  if (moveCam) frameFocus()
  renderPanel()
}

// 按「场景内容包围盒」取景（砚坪乐这类内容跨度大的规格用；维纳乐园仍走 orbit.home 保持原样）
// 砚坪乐构件图层开关：地形 / 平台 / 楼梯 / 栏杆 / 支柱（合并后每类就是一个网格，直接切 visible）
const YP_LAYERS = [['terrain', 'chk-yp-terrain'], ['slab', 'chk-yp-slab'], ['stair', 'chk-yp-stair'], ['stone', 'chk-yp-stair'], ['rail', 'chk-yp-rail'], ['post', 'chk-yp-post']]
let lastFitSource = ''
function syncYpLayers() {
  if (!ypState) return
  for (const [cat, id] of YP_LAYERS) {
    const cb = $(id)
    const m = ypState.meshes[cat]
    if (cb && m) m.visible = cb.checked
  }
}

function sceneContentBox() {
  const box = new THREE.Box3()
  const tmp = new THREE.Box3()
  scene.traverse((o) => {
    if (!o.isMesh || o.visible === false) return
    if (o.userData && (o.userData.isLabel || o.userData.noFit)) return
    if (!o.geometry) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    if (!o.geometry.boundingBox) return
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
    box.union(tmp)
  })
  return box
}
function fitScene() {
  const box = sceneContentBox()
  if (box.isEmpty()) { orbit.home(); return }
  const c = box.getCenter(new THREE.Vector3())
  const sz = box.getSize(new THREE.Vector3())
  const r = Math.max(sz.x, sz.z, sz.y * 1.5, 8)
  const dist = r * 1.05 + 8
  const dir = new THREE.Vector3(0.55, 0.62, 0.55).normalize()
  orbit.flyTo([c.x + dir.x * dist, c.y + dir.y * dist, c.z + dir.z * dist], [c.x, c.y, c.z])
}

function frameFocus() {
  if (focus.level === 'park') { orbit.home(); return }
  const t = focusTarget()
  if (!t) return
  const box = new THREE.Box3().setFromObject(t)
  const c = box.getCenter(new THREE.Vector3())
  const s = box.getSize(new THREE.Vector3())
  const r = Math.max(s.x, s.y, s.z, 2)
  const dir = camera.position.clone().sub(c)
  if (dir.lengthSq() < 1e-6) dir.set(0.6, 0.65, 0.6)
  dir.normalize()
  let dist
  if (focus.level === 'building') dist = r * 1.15 + 6
  else if (focus.level === 'room') dist = Math.max(Math.max(s.x, s.z) * 0.9 + 2, 6) // 房间级：近距离斜俯看内部（墙体单面朝内，外部视角呈开顶盒透视）
  else dist = r * 1.5 + 3
  orbit.flyTo([c.x + dir.x * dist, c.y + dir.y * dist, c.z + dir.z * dist], [c.x, c.y, c.z])
}

/* ---------------- 楼层炸散（exploded view） ----------------
 * 点建筑 → 各层沿 Y 分开，点某层楼板即进入该层（同时合拢）。
 * 为什么外壳要淡出：外墙/屋顶是**整栋一个合并网格**（按材质合并），无法逐层拆开；
 * 炸散时把 shell/roof 隐藏，露出每层的楼板 + 房间隔墙 + 摆件，读起来是建筑剖面模型。
 * 摆件是实例化批量渲染的，必须按各自楼层补 Y 偏移（setPropWorld 的 extraY）。 */
const EXPLODE_GAP = 5.2
let explodeState = { bid: null, k: 0, target: 0, raf: 0, floors: [], shell: [], props: [] }
// 点建筑是否自动炸散。回归采集会关掉它（建筑级机位不该摊开），GUI 默认开
let autoExplode = true

function explodeDy(bid, fidx) {
  const st = explodeState
  if (!st.bid || st.bid !== bid || fidx == null) return 0
  return EXPLODE_GAP * fidx * st.k
}

function explodeCollect(bid) {
  const g = buildings.find((b) => b.userData.buildingId === bid)
  const floors = [], shell = []
  if (g) {
    g.traverse((o) => {
      if (!o.isMesh) return
      if (o.userData.floorIdx != null) floors.push(o)
      else if (o.userData.part === 'roof' || o.userData.part === 'shell') shell.push(o)
    })
  }
  // 该栋所有摆件（园区级 + 房间内），炸散时逐帧按楼层偏移
  const props = []
  const spec = window.__venaSpec || {}
  const walk = (arr) => { for (const r of arr || []) if (r && r.id) props.push(r) }
  const b = (spec.园区 && spec.园区.建筑 || {})[bid]
  if (b) for (const f of b['楼层'] || []) for (const r of f['房间'] || []) walk(r['摆件'])
  return { floors, shell, props }
}

function applyExplodeFrame(onlyProps) {
  const st = explodeState
  if (!st.bid) return
  if (!onlyProps) {
    const on = st.k > 0.02
    const ghost = window.__venaM && (window.__venaM.shellGhost || window.__venaM.ghost)
    for (const m of st.floors) {
      m.position.y = EXPLODE_GAP * m.userData.floorIdx * st.k
      // 炸散时逐层摊开：显示该层房间（含隔墙、门窗、家具），隐藏吊顶、楼板与天花梁——
      // 楼板顶面法线朝下（背面剔除后只看到内部，呈黑色）；吊顶与梁会完全挡住向下看的视线
      const ud = m.userData
      if (on) {
        if (ud.part === 'roomCeil' || ud.part === 'slab' || ud.part === 'roomBeam') { m.visible = false }
        else { m.visible = true; m.castShadow = false } // 摊开后各层不再互相遮挡阳光（否则下层全黑）
      } else {
        m.castShadow = true
      }
    }
    // 整栋网格（山墙端墙 + 屋顶）炸散时隐藏；外墙本体由下面的裁剪墙负责
    for (const m of st.shell) {
      if (!m.userData.origMat) m.userData.origMat = m.material
      m.visible = !on
      m.material = m.userData.origMat
      m.castShadow = !on
    }
    // 房间家具（摆件）：建筑层默认是隐藏的，炸散摊开时放出来
    if (on) {
      scene.traverse((o) => {
        const ud = o.userData
        if (!o.isMesh || !ud || !ud.isProp || !ud.loc) return
        if (ud.loc.bid !== st.bid || ud.loc.level === 'park') return
        o.visible = true
        if (ud.origMat) o.material = ud.origMat
      })
    }
  }
  const byFloor = new Map()
  for (const r of st.props) {
    const loc = r.__loc || null
    const fidx = loc && loc.fidx != null ? loc.fidx : null
    setPropWorld(r, fidx == null ? 0 : EXPLODE_GAP * fidx * st.k)
  }
  for (const L of lampLights) {
    const loc = L.userData.loc
    if (!loc || loc.bid !== st.bid) continue
    const dy = loc.fidx == null ? 0 : EXPLODE_GAP * loc.fidx * st.k
    if (L.userData.baseY != null) L.position.y = L.userData.baseY + dy
    if (L.target && L.userData.targetBaseY != null) L.target.position.y = L.userData.targetBaseY + dy
  }
}

function explodeTick() {
  const st = explodeState
  const dir = Math.sign(st.target - st.k)
  st.k = Math.max(0, Math.min(1, st.k + dir * 0.12))
  applyExplodeFrame()
  if (st.k !== st.target) st.raf = requestAnimationFrame(explodeTick)
  else {
    st.raf = 0
    if (st.k > 0) { applyExplodeFrame(); frameExploded() } // 炸开后按展开后的包围盒重新取景
    else { st.bid = null; st.floors = []; st.shell = []; st.props = []; applyFocus(false) }
  }
}

// 炸散后的取景：固定 3/4 俯视，保证看得到每层顶面（沿用建筑视角时相机可能低于顶层，会看到楼层底面发黑）
function frameExploded() {
  const st = explodeState
  if (!st.bid || !st.floors.length) return
  const box = new THREE.Box3()
  const tmp = new THREE.Box3()
  for (const m of st.floors) {
    if (!m.visible || !m.geometry) continue
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    if (!m.geometry.boundingBox) continue
    tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)
    box.union(tmp)
  }
  if (box.isEmpty()) { frameFocus(); return }
  const c = box.getCenter(new THREE.Vector3())
  const sz = box.getSize(new THREE.Vector3())
  // 按包围球 + 相机 FOV 算距离，保证整摞刚好入画（长条楼栋用包围盒对角更长、更稳）
  const radius = 0.5 * Math.hypot(sz.x, sz.y, sz.z)
  const fov = (camera.fov || 45) * Math.PI / 180
  const dist = (radius / Math.tan(fov / 2)) * 0.82
  const dir = new THREE.Vector3(0.55, 0.85, 0.55).normalize() // 高一点，避免看到楼层底面
  orbit.flyTo([c.x + dir.x * dist, c.y + dir.y * dist, c.z + dir.z * dist], [c.x, c.y, c.z])
}

function setExplode(bid, on) {
  const st = explodeState
  if (on) {
    if (st.bid !== bid) {
      const c = explodeCollect(bid)
      st.bid = bid; st.k = 0; st.floors = c.floors; st.shell = c.shell; st.props = c.props
      // 摆件的位置记录里带楼层（loc.fidx），供逐帧取偏移
      const spec = window.__venaSpec || {}
      const b = (spec.园区 && spec.园区.建筑 || {})[bid]
      if (b) for (const [fi, f] of (b['楼层'] || []).entries()) for (const r of f['房间'] || []) for (const p of r['摆件'] || []) p.__loc = { bid, fidx: fi }
    }
    st.target = 1
  } else {
    if (!st.bid) return
    st.target = 0
  }
  if (!st.raf) st.raf = requestAnimationFrame(explodeTick)
}

function enterFocus(sel) {
  if (!sel) return
  if (sel.kind === 'prop') { selectedProp = { pid: sel.pid, loc: sel.loc }; applyFocus(false); return }
  clearPropSelection()
  if (sel.kind === 'comp') { setExplode(null, false); focus = { level: 'comp', compIdx: sel.idx } }
  else if (sel.kind === 'building') { focus = { level: 'building', bid: sel.id }; if (autoExplode) setExplode(sel.id, true) }
  else if (sel.kind === 'floor') { setExplode(null, false); focus = { level: 'floor', bid: focus.bid, fidx: sel.fidx } }
  else if (sel.kind === 'room') { setExplode(null, false); focus = { level: 'room', bid: focus.bid, fidx: focus.fidx, ridx: sel.ridx } }
  applyFocus(true)
}
function exitFocus(level) {
  clearPropSelection()
  setExplode(null, false) // 任何返回动作都合拢
  if (level === 'park') focus = { level: 'park' }
  else if (level === 'comp') focus = { level: 'park' } // 构件是园区级对象，返回即回园区
  else if (level === 'building') focus = { level: 'building', bid: focus.bid }
  else if (level === 'floor') focus = { level: 'floor', bid: focus.bid, fidx: focus.fidx }
  applyFocus(true)
}

function setHover(sel) {
  if (hoverHelper) { scene.remove(hoverHelper); hoverHelper = null }
  renderer.domElement.style.cursor = sel ? 'pointer' : ''
  if (!sel) return
  if (sel.kind === 'prop') {
    const hb = propBox(sel.pid)
    if (hb) { hoverHelper = new THREE.Box3Helper(hb, 0xffd54a); scene.add(hoverHelper) }
    return
  }
  if (sel.kind === 'comp') {
    const cb = compBox(ypState && ypState.objects[sel.idx])
    if (cb) { hoverHelper = new THREE.Box3Helper(cb, 0xffd54a); scene.add(hoverHelper) }
    return
  }
  let obj = null
  if (sel.kind === 'building') obj = buildings.find((b) => b.userData.buildingId === sel.id)
  else if (sel.kind === 'floor' && focus.bid) {
    const g = buildings.find((b) => b.userData.buildingId === focus.bid)
    if (g) g.traverse((o) => { if (!obj && o.isMesh && o.userData.part === 'slab' && o.userData.floorIdx === sel.fidx) obj = o })
  } else if (sel.kind === 'room' && focus.bid) {
    const g = buildings.find((b) => b.userData.buildingId === focus.bid)
    const rg = g && g.userData.roomGroup
    obj = rg && rg.children.find((m) => m.userData.floorIdx === sel.fidx && m.userData.roomIdx === sel.ridx)
  }
  if (obj) hoverHelper = new THREE.Box3Helper(new THREE.Box3().setFromObject(obj), 0xffd54a)
  if (hoverHelper) scene.add(hoverHelper)
}

/* ---------------- 导出 GLB（几何 BIN + 参数 JSON 内嵌 extras） ---------------- */
async function buildGLB() {
  const spec = window.__venaSpec
  if (!spec) throw new Error('尚未加载 JSON')
  const exporter = new GLTFExporter()
  // 全量导出：所有网格恢复可见 + 原始材质；隐藏标注/选择框；剥离 userData 里的 three 对象引用（origMat）
  const vis = [], matBack = [], udBack = [], expGroups = [], texBack = []
  scene.traverse((o) => {
    if (!o.isMesh) return
    vis.push([o, o.visible]); o.visible = true
    // 程序化法线/粗糙度是 DataTexture，GLTFExporter 编码时会调 drawImage 抛异常 →
    // 导出期间临时剥离（只影响导出，不影响渲染与后续显示）
    const mm2 = [].concat(o.material || [])
    for (const mt of mm2) {
      if (!mt) continue
      if (mt.normalMap && mt.normalMap.isDataTexture) { texBack.push([mt, 'normalMap', mt.normalMap]); mt.normalMap = null }
      if (mt.roughnessMap && mt.roughnessMap.isDataTexture) { texBack.push([mt, 'roughnessMap', mt.roughnessMap]); mt.roughnessMap = null }
    }
    const om = o.userData.origMat
    if (om) {
      delete o.userData.origMat
      udBack.push([o, om])
      if (o.material !== om) { matBack.push([o, o.material]); o.material = om }
    }
    if (o.isInstancedMesh) { // GLTFExporter 不保留实例化 → 导出前展开为普通网格
      const g = new THREE.Group()
      g.name = o.name + ':expanded'
      const wm = o.matrixWorld.clone(), im = new THREE.Matrix4()
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, im)
        const mm = new THREE.Mesh(o.geometry, o.material)
        mm.castShadow = true; mm.receiveShadow = true
        mm.matrixAutoUpdate = false
        mm.matrix.multiplyMatrices(wm, im)
        mm.matrixWorld.copy(mm.matrix)
        g.add(mm)
      }
      scene.add(g); expGroups.push(g)
      o.visible = false
    }
  })
  const labels = window.__venaLabels
  const labelsVis = labels ? labels.visible : false
  if (labels) labels.visible = false
  const sel = selectHelper, hov = hoverHelper
  if (sel) scene.remove(sel)
  if (hov) { scene.remove(hov); hoverHelper = null }
  const specCopy = JSON.parse(JSON.stringify(spec)) // 深拷贝随 GLB 携带，外部工具可显示，拖回本渲染器可还原
  try {
    const glb = await new Promise((resolve, reject) => exporter.parse(scene, resolve, reject, { binary: true }))
    return injectGLBExtras(glb, specCopy) // glTF 根不保留 scene.userData，直接改写 JSON chunk 写入 extras
  } finally {
    for (const [mt, key, tex] of texBack) mt[key] = tex // 还原导出期剥离的 DataTexture
    for (const g of expGroups) scene.remove(g) // 移除实例展开网格
    for (const [o, v] of vis) o.visible = v
    for (const [o, m] of matBack) o.material = m
    for (const [o, m] of udBack) o.userData.origMat = m
    if (labels) labels.visible = labelsVis
    if (sel) scene.add(sel)
    applyFocus(false) // 恢复当前聚焦层级的虚化/高亮（不动相机）
  }
}

// 把参数 JSON 注入 GLB 的 JSON chunk（glTF 根 extras），外部工具可显示模型，拖回本渲染器可还原参数
function injectGLBExtras(glb, spec) {
  const dv = new DataView(glb)
  const jsonLen = dv.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen)))
  json.extras = Object.assign({}, json.extras, { 维纳乐园参数: spec })
  const enc = new TextEncoder()
  const bytes = enc.encode(JSON.stringify(json))
  const pad = (4 - (bytes.length % 4)) % 4
  const jsonChunk = new Uint8Array(bytes.length + pad)
  jsonChunk.set(bytes)
  for (let i = 0; i < pad; i++) jsonChunk[bytes.length + i] = 0x20
  const rest = new Uint8Array(glb, 20 + jsonLen) // BIN chunk 头 + 数据（原样保留）
  const out = new ArrayBuffer(20 + jsonChunk.length + rest.byteLength)
  const odv = new DataView(out)
  const ou8 = new Uint8Array(out)
  ou8.set(new Uint8Array(glb, 0, 12), 0) // 头：magic + version
  odv.setUint32(8, out.byteLength, true) // 总长度
  odv.setUint32(12, jsonChunk.length, true)
  ou8.set(enc.encode('JSON'), 16)
  ou8.set(jsonChunk, 20)
  ou8.set(rest, 20 + jsonChunk.length)
  return out
}

async function exportGLB(download = true) {
  if (!window.__venaSpec) { toast('请先加载 JSON 再导出 GLB'); return null }
  toast('正在导出 GLB…')
  try {
    const glb = await buildGLB()
    if (download) {
      const blob = new Blob([glb], { type: 'model/gltf-binary' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = '维纳乐园_园区规格.glb'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      toast('已导出 GLB（几何 BIN + 参数 JSON 内嵌）')
    }
    return glb
  } catch (err) {
    alert('导出 GLB 失败：' + ((err && err.message) || err))
    return null
  }
}

/* ---------------- 参数操控台 ---------------- */
const WALL_MATS = ['light', 'red', 'green', 'blue', 'gray', 'top'] // 可选墙身材质
const ROOF_FORMS = [
  ['gable', '双坡屋面'], ['hip', '四坡屋面'], ['hip_c', '四坡屋面＋南凸出（C 专用）'],
  ['shed', '单坡屋面（东高西低）'], ['flat', '平屋顶'], ['container', '集装箱平箱顶'],
]
let dirty = false
function markDirty() { dirty = true; $('btn-export')?.classList.add('dirty') }
function clearDirty() { dirty = false; $('btn-export')?.classList.remove('dirty') }
function fmt(v) { return Math.round(v * 100) / 100 }

/* ---------------- 撤销 / 重做（JSON 快照栈，内存态，不落盘） ---------------- */
const HIST_MAX = 50
const histUndo = [], histRedo = []
function pushHistory() { // 在任何「会改 JSON」的操作前调用
  if (!window.__venaSpec) return
  histUndo.push(JSON.stringify(window.__venaSpec))
  if (histUndo.length > HIST_MAX) histUndo.shift()
  histRedo.length = 0
  updateHistButtons()
}
function updateHistButtons() {
  const u = $('btn-undo'), r = $('btn-redo')
  if (u) u.disabled = !histUndo.length
  if (r) r.disabled = !histRedo.length
}
function restoreSpec(json) { // 用快照整体替换当前规格并重建场景（不动磁盘文件）
  window.__venaSpec = JSON.parse(json)
  rebuild(window.__venaSpec, currentSource).then(() => applyFocus(false))
  markDirty()
}
function undoHist() {
  if (!histUndo.length) { toast('没有可撤销的操作'); return }
  histRedo.push(JSON.stringify(window.__venaSpec))
  restoreSpec(histUndo.pop())
  updateHistButtons()
  toast('已撤销（' + histUndo.length + ' 步可退）')
}
function redoHist() {
  if (!histRedo.length) { toast('没有可重做的操作'); return }
  histUndo.push(JSON.stringify(window.__venaSpec))
  restoreSpec(histRedo.pop())
  updateHistButtons()
  toast('已重做（' + histRedo.length + ' 步可进）')
}

function setPath(obj, path, value) {
  const keys = path.split('.')
  let o = obj
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]]
  o[keys[keys.length - 1]] = value
}

// 切换屋面形式时补齐依赖字段（默认值）
function switchRoof(b, form) {
  b.屋面 = b.屋面 || {}
  b.屋面.形式 = form
  const name = ROOF_FORMS.find(([f]) => f === form)
  b.屋面.类型 = name ? name[1] : form
  if (b.屋面.挑檐_m == null) b.屋面.挑檐_m = 0.3
  if ((form === 'gable' || form === 'hip' || form === 'hip_c') && b.屋脊标高_m == null) b.屋脊标高_m = fmt(b.檐口标高_m + 1.5)
  if (form === 'gable' && !b.屋脊走向) b.屋脊走向 = 'X'
  if (form === 'shed' && b.西侧檐口标高_m == null) b.西侧檐口标高_m = fmt(b.檐口标高_m - 0.6)
  if ((form === 'flat' || form === 'container') && b.屋面.板厚_m == null) b.屋面.板厚_m = 0.185
}

function numInput(label, path, value, opts = {}) {
  if (value == null) return ''
  return `<div class="row edit"><span>${label}</span><input type="number" step="${opts.step || 0.05}" data-kind="num" data-path="${path}" value="${fmt(value)}"></div>`
}

/* ---------------- 摆件面板（各级层级通用 + 选中编辑器） ---------------- */
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
function pnum(label, field, val, step, min, max) {
  if (val == null) return ''
  const mn = min != null ? ` min="${min}"` : '', mx = max != null ? ` max="${max}"` : ''
  return `<div class="row edit"><span>${label}</span><input type="number" step="${step || 0.05}"${mn}${mx} data-kind="propnum" data-field="${field}" value="${fmt(val)}"></div>`
}
function propSectionHTML(loc) {
  const spec = window.__venaSpec
  const list = propsOf(spec, loc)
  const genOpts = PROP_GENS.filter((g) => !g.manualOnly).map((g) => `<option value="${g.key}">${g.名称}（${g.适用}）</option>`).join('')
    + `<optgroup label="摆件模板库（GLB→JSON 模板件）">` + Object.values(spec['摆件模板库'] || {}).map((t) => `<option value="${esc(t.名称)}">${esc(t.名称)}${t.来源 && t.来源.通道 ? '·AI' : ''}（${esc(t.适用 || '房间')}）</option>`).join('') + `</optgroup>`
  let h = `<div class="sec">摆件（${list.length} 个 · 点击选中，3D 中可拖拽）</div>`
  if (!list.length) h += `<div class="hint">暂无 —— 下方选择类型添加，或用自然语言批量生成</div>`
  for (const rec of list) {
    const g = genByName(rec.类型)
    const selMark = selectedProp && selectedProp.pid === rec.id ? ' ✅' : ''
    h += `<div class="row nav" data-kind="propnav" data-pid="${rec.id}" title="点击选中该摆件">`
    h += `<span>${esc(rec.名称 || (g ? g.名称 : rec.类型))}${selMark}</span><b>${g ? g.名称 : esc(rec.类型)}</b>`
    h += `<button class="mini" data-kind="propdel" data-pid="${rec.id}" title="删除该摆件">✕</button></div>`
  }
  h += `<div class="row edit"><span>新增类型</span><select data-kind="propaddsel">${genOpts}</select></div>`
  h += `<button class="op-add" data-kind="propadd">＋ 添加摆件（落在当前层级中心）</button>`
  h += `<button class="op-add" data-kind="propimp" style="margin-top:4px">📦 导入 GLB 摆件…（base64 内嵌进 JSON）</button>`
  h += `<div class="sec">自然语言批量生成（本地规则解析 · 不联网）</div>`
  h += `<input class="cmdin" id="prop-cmd" data-kind="propcmdin" placeholder="如：沿道路每隔8米放10盏路灯 / C栋四周放8棵树 / 随机5棵树高5米 / 放1张长1.8米的桌子">`
  h += `<button class="op-add" data-kind="propcmd">生成</button>`
  h += `<div class="hint">识别：数量＋类型＋高/长/宽/颜色；落位：沿道路、某栋四周、两栋之间、随机、居中一排</div>`
  return h
}
function propEditorHTML(rec) {
  const gen = genByName(rec.类型) || PROP_GENS[0]
  const p = Object.assign({}, genDefaults(gen), rec.参数 || {})
  const genOpts = PROP_GENS.map((g) => `<option value="${g.key}" ${g.key === gen.key ? 'selected' : ''}>${g.名称}</option>`).join('')
    + Object.values((window.__venaSpec && window.__venaSpec['摆件模板库']) || {}).map((t) => `<option value="${esc(t.名称)}" ${gen.key === 'tpl:' + t.名称 ? 'selected' : ''}>${esc(t.名称)}</option>`).join('')
  let h = `<div class="sec">选中摆件 · ${esc(rec.名称 || gen.名称)}</div>`
  h += `<div class="row edit"><span>类型</span><select data-kind="propgen">${genOpts}</select></div>`
  h += `<div class="row edit"><span>名称</span><input type="text" data-kind="proptext" value="${esc(rec.名称 || '')}"></div>`
  const pos = rec.位置 || [0, 0, 0]
  h += pnum('位置 X m', 'x', pos[0])
  h += pnum('位置 Y m', 'y', pos[1])
  h += pnum('位置 Z m', 'z', pos[2])
  h += pnum('旋转 °(0 东 90 北)', 'rot', rec.旋转 || 0, 15)
  if (rec.吸附) h += `<div class="row"><span>吸附</span><b>${esc(rec.吸附)}</b></div>`
  for (const pd of gen.params) {
    if (pd.options) {
      const o = pd.options.map((op) => `<option value="${op}" ${op === p[pd.k] ? 'selected' : ''}>${op}</option>`).join('')
      h += `<div class="row edit"><span>${pd.label}</span><select data-kind="propcolor" data-pk="${pd.k}">${o}</select></div>`
    } else h += pnum(pd.label, '参数.' + pd.k, p[pd.k], pd.step, pd.min, pd.max)
  }
  if (gen.key === 'glb') {
    const kb = rec.数据 && rec.数据.base64 ? Math.round(rec.数据.base64.length * 0.75 / 1024) : 0
    h += `<div class="note">GLB 数据 ${kb} KB（base64 内嵌于 JSON，文件自包含）；换模型 = 删除本条后重新导入</div>`
  }
  h += `<button class="op-del wide" data-kind="propdel">删除该摆件</button>`
  return h
}

// 砚坪乐构件包围盒（平台用多边形范围，楼梯用路径范围），供选中高亮与相机聚焦
function compBox(o) {
  if (!o) return null
  const b = new THREE.Box3()
  if (o.kind === '平台') {
    const ys = [o['标高'], o['标高'] - 0.12]
    b.set(new THREE.Vector3(o.x0, Math.min(...ys), -o.y1), new THREE.Vector3(o.x1, Math.max(...ys), -o.y0))
  } else {
    const xs = (o['路径'] || []).map(q => q[0]), ys = (o['路径'] || []).map(q => q[1])
    if (!xs.length) return null
    const z0 = Math.min(o['起点标高'], o['终点标高']), z1 = Math.max(o['起点标高'], o['终点标高'])
    b.set(new THREE.Vector3(Math.min(...xs) - o['宽_m'] / 2, z0, -Math.max(...ys) - o['宽_m'] / 2),
          new THREE.Vector3(Math.max(...xs) + o['宽_m'] / 2, z1, -Math.min(...ys) + o['宽_m'] / 2))
  }
  return b.isEmpty() ? null : b
}

// 平台/楼梯详情里的「围栏」子构件列表：数据取 园区构件.围栏编号（含已删组，可恢复）
function railSectionHTML(hostId) {
  const live = (window.__venaSpec && window.__venaSpec.园区 && window.__venaSpec.园区['园区构件']) || {}
  const removed = new Set(live['围栏删除'] || [])
  const groups = (live['围栏编号'] || []).filter((g) => g['宿主'] === hostId)
  if (!groups.length) return ''
  let h = `<div class="sec">围栏（${groups.filter((g) => !removed.has(g['编号'])).length} 组）</div>`
  h += `<div class="hint">按边分组；点“删”去掉单组，“删整边”去掉整边。改完按右上角“存回服务器”落盘</div>`
  const byEdge = new Map()
  for (const g of groups) {
    const k = g['边'] != null ? g['边'] : 1
    if (!byEdge.has(k)) byEdge.set(k, [])
    byEdge.get(k).push(g)
  }
  for (const [edgeNo, list] of [...byEdge.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'zh'))) {
    const alive = list.filter((g) => !removed.has(g['编号']))
    h += `<div class="row"><span><b>${esc(String(edgeNo))} 边</b> · ${list.length} 组${alive.length !== list.length ? `（剩 ${alive.length}）` : ''}</span>`
    h += alive.length ? `<button class="op-rail-edge" data-edge="${esc(String(edgeNo))}" data-pid="${esc(hostId)}">删整边</button></div>` : '</div></div>'
    for (const g of list) {
      const gone = removed.has(g['编号'])
      h += `<div class="row" style="padding-left:14px"><span>${esc(g['编号'])} · ${fmt(g['长_m'])} m${gone ? ' · 已删除' : ''}</span>`
      h += gone ? `<button class="op-rail-undo" data-railid="${esc(g['编号'])}">恢复</button></div>`
                : `<button class="op-rail-del" data-railid="${esc(g['编号'])}">删</button></div>`
    }
  }
  return h
}
function renderPanel() {
  const spec = window.__venaSpec
  const info = $('info')
  if (!spec) { info.style.display = 'none'; return }
  if (focus.level === 'comp') {
    const o = ypState && ypState.objects[focus.compIdx]
    if (!o) { focus = { level: 'park' }; return renderPanel() }
    $('info-title').textContent = `${o.kind} · ${o['名称'] || o.id || ''}`
    let html = `<div class="crumbs"><span class="crumb" data-kind="crumb" data-level="park">园区</span><span class="sep">›</span><span>${esc(o['名称'] || '')}</span></div>`
    html += `<div class="hint">Esc 返回园区 · 这是砚坪乐室外构件（与建筑下钻互不干扰）</div>`
    html += `<div class="sec">属性</div>`
    html += `<div class="row"><span>类型</span><b>${o.kind}</b></div>`
    html += `<div class="row"><span>ID</span><b>${esc(o.id || '-')}</b></div>`
    if (o.kind === '平台') {
      html += `<div class="row"><span>标高</span><b>${fmt(o['标高'])} m</b></div>`
      html += `<div class="row"><span>面积</span><b>${fmt(o.area)} m²</b></div>`
      html += `<div class="row"><span>支柱</span><b>${o.posts} 根</b></div>`
      html += `<div class="row"><span>栏杆长度</span><b>${fmt(o.railLen)} m</b></div>`
      // 围栏是平台的子构件：在这里逐组列出、可删（删除写进 园区构件.围栏删除，存回服务器后落盘）
      html += railSectionHTML(o.id)
    } else {
      html += `<div class="row"><span>踏步数</span><b>${o['踏步数']}</b></div>`
      html += `<div class="row"><span>宽度</span><b>${fmt(o['宽_m'])} m</b></div>`
      html += `<div class="row"><span>起点 / 终点标高</span><b>${fmt(o['起点标高'])} → ${fmt(o['终点标高'])} m</b></div>`
      html += `<div class="row"><span>水平长度</span><b>${fmt(o['length'])} m</b></div>`
      html += railSectionHTML(o.id)
    }
    $('info-body').innerHTML = html
    applySectionCollapse()
    info.style.display = 'block'
    return
  }
  if (focus.level === 'park') {
    $('info-title').textContent = '园区 · 总览'
    let html = `<div class="crumbs"><span>园区</span></div>`
    html += `<div class="hint">点击建筑下钻 · 点击摆件选中（3D 中可拖拽） · Esc 回园区</div>`
    html += `<div class="row"><span>建筑</span><b>${Object.keys(specB(spec)).length} 栋</b></div>`
    html += `<div class="row"><span>道路/硬质场地</span><b>${(specSite(spec).道路及硬质空地 || []).length} 块</b></div>`
    // 砚坪乐室外构件图层（勾选即时生效；隐蔽后也不参与拾取）
    if (ypState) {
      html += `<div class="sec">构件图层</div>`
      html += `<div class="hint">每类构件合并成 1 个网格；取消勾选即隐藏（性能排查与出图用）</div>`
      const lay = [['chk-yp-terrain', '地形'], ['chk-yp-slab', '平台'], ['chk-yp-stair', '楼梯'], ['chk-yp-rail', '栏杆'], ['chk-yp-post', '支柱']]
      html += `<div class="row">` + lay.map(([id, label]) => `<label class="chk"><input id="${id}" type="checkbox" checked>${label}</label>`).join('') + `</div>`
      html += `<div class="row"><span>构件</span><b>平台 ${ypState.objects.filter(o => o.kind === '平台').length} · 楼梯 ${ypState.objects.filter(o => o.kind === '楼梯').length}</b></div>`
    }
    // 园区工具（P69）：与命令行 tools/park_* 共用同一份实现（window.ParkTools）
    html += `<div class="sec">园区工具</div>`
    html += `<div class="hint">与命令行 ` + '`tools/park_*`' + ` 同一套代码；生成物一律 ` + '`eng-park-`' + ` 前缀，可反复重跑</div>`
    const parkStyles = (FURNISH_RULES && FURNISH_RULES['风格包'] || []).map((x) => x.id)
    html += `<div class="row edit"><span>绿篱风格</span><select data-kind="parkstyle" id="park-style">${parkStyles.map((x) => `<option value="${x}">${x}</option>`).join('')}</select></div>`
    html += `<button class="op-add" data-kind="parkplan" title="沿园路布灯与行道树、广场布坐凳/桌伞/花箱/指示牌、车位标线、山顶树、景观构件">🏞 生成总平面</button>`
    html += `<button class="op-add" data-kind="parkedge" title="按风格「边界围合.视线高度」沿场地四边布绿篱（建筑与路口自动断开）">🌿 生成边界围合</button>`
    html += `<button class="op-add" data-kind="parksteps" title="按「场地.入口台阶」规则在建筑入口生成台阶">🪜 生成入口台阶</button>`
    html += `<button class="op-add" data-kind="parknorm" title="园区摆件对齐模数 + 收进场地边界 + 两两重叠消解">📐 几何归一化</button>`
    html += `<button class="op-add" data-kind="parkall" title="按 台阶 → 总平面 → 绿篱（→ 归一化）的顺序一次跑完，与逐项点击结果一致">🏞 一键全园生成</button>`
    html += `<label class="chk" style="margin:6px 0"><input id="park-all-norm" type="checkbox"> 同时做几何归一化（会移动已有摆件）</label>`
    html += `<div class="sec">全园陈设</div>`
    html += `<div class="row edit"><span>风格</span><select data-kind="furnishallstyle" id="furnish-all-style"><option value="">按建筑风格分配</option>${parkStyles.map((x) => `<option value="${x}">${x}</option>`).join('')}</select></div>`
    html += `<button class="op-add" data-kind="furnishall" title="对全部建筑的全部楼层依次执行「一键陈设」（幂等，可撤销）">🏢 全园一键陈设</button>`
    if (selectedProp) { const fp = findProp(spec, selectedProp.loc, selectedProp.pid); if (fp) html += propEditorHTML(fp.rec); else selectedProp = null }
    html += propSectionHTML({ level: 'park' })
    $('info-body').innerHTML = html
    applySectionCollapse()
    info.style.display = 'block'
    return
  }
  const b = specB(spec)[focus.bid]
  if (!b) { info.style.display = 'none'; return }
  const boomBtn = focus.level === 'building'
    ? `<button class="op-add" data-kind="boom" title="把各层摊开，点某层楼板即进入该层">🧨 ${(explodeState.bid === focus.bid && explodeState.target === 1) ? '合拢' : '分层炸散'}</button>`
    : ''
  const fls = floorsOf(b)
  const f = focus.fidx != null ? fls[focus.fidx] : null
  const r = focus.ridx != null && f ? (f.房间 || [])[focus.ridx] : null

  // 面包屑导航
  const crumbs = [`<span class="crumb" data-kind="crumb" data-level="park">园区</span>`]
  crumbs.push(`<span class="crumb" data-kind="crumb" data-level="building">${focus.bid} 栋</span>`)
  if (focus.level === 'floor' || focus.level === 'room') crumbs.push(`<span class="crumb" data-kind="crumb" data-level="floor">${f ? f.名称 : ''}</span>`)
  if (focus.level === 'room') crumbs.push(`<span>${r ? r.名称 : ''}</span>`)
  let html = `<div class="crumbs">${crumbs.join('<span class="sep">›</span>')}</div>`
  html += `<div class="hint">点击下钻 · 面包屑返回 · 点击摆件选中（3D 中可拖拽） · Esc 回园区</div>`
  if (selectedProp) { const fp = findProp(spec, selectedProp.loc, selectedProp.pid); if (fp) html += propEditorHTML(fp.rec); else selectedProp = null }

  if (focus.level === 'building') {
    const id = focus.bid
    const recs = ((spec.门窗 && spec.门窗.记录) || []).filter((rr) => rr.建筑 === id)
    const roof = b.屋面.形式
    const matOpts = WALL_MATS.map((k) => `<option value="${k}" ${k === b.墙身材质 ? 'selected' : ''}>${(spec.材质表[k] || {}).名称 || k}</option>`).join('')
    const roofOpts = ROOF_FORMS.map(([ff, n]) => `<option value="${ff}" ${ff === roof ? 'selected' : ''}>${n}</option>`).join('')
    html += `<div class="sec">分层展示</div>`
    html += boomBtn
    html += `<div class="row"><span>轮廓（规格坐标）</span><b>${b.平面尺寸_m[0]} × ${b.平面尺寸_m[1]} m</b></div>`
    html += `<div class="row"><span>层数 / 门窗洞口</span><b>${fls.length} 层 · ${recs.length} 条</b></div>`
    if (b.依据与置信度) html += `<div class="note">依据：${b.依据与置信度.依据}（置信度：${b.依据与置信度.置信度}）</div>`
    html += `<div class="sec">参数调节（即时生效并同步 JSON）</div>`
    html += numInput('墙底标高 m', '墙底标高_m', b.墙底标高_m)
    html += numInput('檐口标高 m', '檐口标高_m', b.檐口标高_m)
    if (roof === 'gable' || roof === 'hip' || roof === 'hip_c') html += numInput('屋脊标高 m', '屋脊标高_m', b.屋脊标高_m)
    if (roof === 'gable') html += `<div class="row edit"><span>屋脊走向</span><select data-kind="axis"><option value="X" ${b.屋脊走向 === 'X' ? 'selected' : ''}>东西向（X）</option><option value="Y" ${b.屋脊走向 === 'Y' ? 'selected' : ''}>南北向（Y）</option></select></div>`
    if (roof === 'shed') html += numInput('西檐口标高 m', '西侧檐口标高_m', b.西侧檐口标高_m)
    if (roof === 'flat' || roof === 'container') html += numInput('屋面板厚 m', '屋面.板厚_m', b.屋面.板厚_m ?? b.屋面.屋面板厚_m, { step: 0.01 })
    if (b.顶部浅色墙带起点标高_m != null) html += numInput('顶部墙带起点 m', '顶部浅色墙带起点标高_m', b.顶部浅色墙带起点标高_m)
    html += numInput('挑檐 m', '屋面.挑檐_m', b.屋面.挑檐_m, { step: 0.01 })
    html += numInput('屋面板厚 m', '屋面.屋面板厚_m', b.屋面.屋面板厚_m, { step: 0.01 })
    html += `<div class="row edit"><span>墙身材质</span><select data-kind="matsel">${matOpts}</select></div>`
    html += `<div class="row edit"><span>屋面形式</span><select data-kind="roofsel">${roofOpts}</select></div>`

    // 楼层列表（点击进入楼层独立呈现）
    html += `<div class="sec">楼层（${fls.length} 个 · 点击进入）</div>`
    fls.forEach((fl, i) => {
      const nr = (fl.房间 || []).length
      html += `<div class="row nav" data-kind="floornav" data-idx="${i}" title="点击独立呈现该楼层">`
      html += `<span>▸ ${fl.名称} <i class="mut">· ${nr} 间</i></span><b>底 ${fmt(fl.底标高_m)} · 高 ${fmt(fl.层高_m)} m</b>`
      html += `<button class="mini" data-kind="fldel" data-idx="${i}" title="删除该楼层">✕</button></div>`
    })
    html += `<button class="op-add" data-kind="fladd">＋ 新增楼层</button>`

    // 门窗洞口编辑
    const fkeys = Object.keys(FACADES).filter((k) => k.startsWith(id + '|')).map((k) => k.slice(id.length + 1))
    html += `<div class="sec">门窗洞口（${recs.length} 条 · 改动即时同步 JSON）</div>`
    for (const rr of recs) {
      const idx = spec.门窗.记录.indexOf(rr)
      const fopts = fkeys.map((fk) => `<option value="${fk}" ${fk === rr.立面 ? 'selected' : ''}>${fk}</option>`).join('')
      html += `<div class="op" data-idx="${idx}">`
      html += `<div class="op-head"><input type="text" data-kind="op" data-idx="${idx}" data-field="构件" value="${rr.构件 || ''}" title="构件名">`
      html += `<button class="op-del" data-kind="opdel" data-idx="${idx}" title="删除该洞口">✕</button></div>`
      html += `<div class="op-grid">`
      html += `<label>宽 m<input type="number" step="0.05" data-kind="op" data-idx="${idx}" data-field="洞口宽_m" value="${fmt(rr.洞口宽_m)}"></label>`
      html += `<label>高 m<input type="number" step="0.05" data-kind="op" data-idx="${idx}" data-field="洞口高_m" value="${fmt(rr.洞口高_m)}"></label>`
      html += `<label>水平定位 m<input type="number" step="0.05" data-kind="op" data-idx="${idx}" data-field="水平定位_m" value="${fmt(rr.水平定位_m)}"></label>`
      html += `<label>底相对道路 m<input type="number" step="0.05" data-kind="op" data-idx="${idx}" data-field="洞口底相对道路标高_m" value="${fmt(rr.洞口底相对道路标高_m)}"></label>`
      html += `<label>立面<select data-kind="op" data-idx="${idx}" data-field="立面">${fopts}</select></label>`
      html += `<label>楼层<input type="text" data-kind="op" data-idx="${idx}" data-field="楼层" value="${rr.楼层 || ''}"></label>`
      html += `</div></div>`
    }
    html += `<button class="op-add" data-kind="opadd">＋ 新增洞口</button>`
    $('info-title').textContent = focus.bid + ' 栋 · 建筑级'
  } else if (focus.level === 'floor') {
    html += `<div class="sec">楼层参数（即时生效并同步 JSON）</div>`
    html += `<div class="row edit"><span>名称</span><input type="text" data-kind="fltext" data-field="名称" value="${f.名称 || ''}"></div>`
    html += `<div class="row edit"><span>底标高 m</span><input type="number" step="0.05" data-kind="flnum" data-field="底标高_m" value="${fmt(f.底标高_m)}"></div>`
    html += `<div class="row edit"><span>层高 m</span><input type="number" step="0.05" data-kind="flnum" data-field="层高_m" value="${fmt(f.层高_m)}"></div>`
    // 一键陈设：风格选择 + 执行（引擎幂等，重跑先清本层 eng- 旧件再按模板摆放）
    const fstyles = (FURNISH_RULES && FURNISH_RULES.风格包) || []
    const styleOpts = fstyles.map((s) => `<option value="${s.id}" ${s.id === 'minimal' ? 'selected' : ''}>${s.名称 || s.id}</option>`).join('')
    html += `<div class="sec">一键陈设（按房间功能模板自动摆放）</div>`
    html += `<div class="row edit"><span>风格</span><select data-kind="furnishstyle" id="furnish-style">${styleOpts}</select></div>`
    html += `<button class="op-add" data-kind="furnishrun" title="按各房间「功能」字段匹配模板自动摆放家具，重复执行会先清除本层旧陈设">✨ 一键陈设本层</button>`
    const rooms = f.房间 || []
    html += `<div class="hint">提示：在 3D 视图中<b>按住某个房间可拖拽</b>调整位置（自动限制在建筑轮廓内）</div>`
    html += `<div class="sec">房间 / 走廊（${rooms.length} 个 · 点击进入）</div>`
    rooms.forEach((rm, i) => {
      html += `<div class="row nav" data-kind="rmnav" data-idx="${i}" title="点击独立呈现该空间">`
      html += `<span>${rm.类型 === '走廊' ? '⇄' : '▦'} ${rm.名称 || '房间' + (i + 1)}</span><b>${fmt(rm.宽_m)} × ${fmt(rm.深_m)} m</b>`
      html += `<button class="mini" data-kind="rmdel" data-idx="${i}" title="删除">✕</button></div>`
    })
    html += `<button class="op-add" data-kind="rmadd" data-type="房间">＋ 新增房间</button>`
    html += `<button class="op-add" data-kind="rmadd" data-type="走廊" style="margin-top:4px">＋ 新增走廊</button>`
    $('info-title').textContent = focus.bid + ' 栋 · ' + (f.名称 || '')
  } else if (focus.level === 'room') {
    const typeOpts = ['房间', '走廊'].map((t) => `<option value="${t}" ${t === r.类型 ? 'selected' : ''}>${t}</option>`).join('')
    html += `<button class="op-add walkbtn" data-kind="walkbtn" style="font-weight:600">${walk.active ? '⏹ 退出室内漫游' : '🚶 进入室内漫游（第一人称）'}</button>`
    html += `<div class="sec">房间/走廊参数（即时生效并同步 JSON）</div>`
    html += `<div class="row edit"><span>名称</span><input type="text" data-kind="rmtext" data-field="名称" value="${r.名称 || ''}"></div>`
    html += `<div class="row edit"><span>类型</span><select data-kind="rmsel">${typeOpts}</select></div>`
    html += `<div class="row edit"><span>定位 X m</span><input type="number" step="0.05" data-kind="rmnum" data-field="定位_x_m" value="${fmt(r.定位_x_m)}"></div>`
    html += `<div class="row edit"><span>定位 Y m</span><input type="number" step="0.05" data-kind="rmnum" data-field="定位_y_m" value="${fmt(r.定位_y_m)}"></div>`
    html += `<div class="row edit"><span>宽 m</span><input type="number" step="0.05" data-kind="rmnum" data-field="宽_m" value="${fmt(r.宽_m)}"></div>`
    html += `<div class="row edit"><span>深 m</span><input type="number" step="0.05" data-kind="rmnum" data-field="深_m" value="${fmt(r.深_m)}"></div>`
    html += `<div class="sec">门洞（开在朝向走廊的一侧）</div>`
    html += `<div class="row edit"><span>门洞宽 m</span><input type="number" step="0.05" min="0.3" data-kind="rmnum" data-field="门洞.宽_m" value="${fmt((r.门洞 && r.门洞.宽_m) || 0.9)}"></div>`
    html += `<div class="row edit"><span>门洞高 m</span><input type="number" step="0.05" min="1" data-kind="rmnum" data-field="门洞.高_m" value="${fmt((r.门洞 && r.门洞.高_m) || 2.05)}"></div>`
    html += `<div class="note">坐标为园区规格坐标（世界坐标），Y 朝北。</div>`
    $('info-title').textContent = (r.类型 === '走廊' ? '走廊' : '房间') + ' · ' + (r.名称 || '')
  }
  html += propSectionHTML(currentLoc())
  $('info-body').innerHTML = html
  applySectionCollapse()
  info.style.display = 'block'
}

// 楼层变化后同步 楼板标高_m 与 层数，保持数据一致
function syncBuildingFloors(b) {
  const fls = floorsOf(b)
  b.层数 = fls.length
  b.楼板标高_m = fls.slice(0, -1).map((fl) => fmt(fl.底标高_m + fl.层高_m))
}

// 面板编辑 → 写回 JSON → 重建场景 → 恢复聚焦状态
function applyPanelEdit(target) {
  const spec = window.__venaSpec
  if (!spec) return
  const kind = target.dataset.kind
  // 摆件操作：所有层级通用（含园区级）
  if (['parkplan', 'parkedge', 'parksteps', 'parknorm', 'parkall'].includes(kind)) { runParkTool(kind); return }
  if (kind === 'furnishall') { runFurnishAll(($('furnish-all-style') || {}).value || ''); return }
  if (['propnav', 'propdel', 'propadd', 'propimp', 'propcmd', 'propgen', 'proptext', 'propnum', 'propcolor'].includes(kind)) { handlePropEdit(target, kind); return }
  if (kind === 'propaddsel' || kind === 'propcmdin' || kind === 'furnishstyle') return // 选择器/输入框自身不触发
  if (focus.level === 'park') return
  const id = focus.bid
  const b = specB(spec)[id]
  if (!b) return
  const fls = floorsOf(b)
  const f = focus.fidx != null ? fls[focus.fidx] : null
  const r = focus.ridx != null && f ? (f.房间 || [])[focus.ridx] : null
  let structural = false
  if (kind === 'crumb') { exitFocus(target.dataset.level); return }
  if (kind === 'floornav') { enterFocus({ kind: 'floor', fidx: Number(target.dataset.idx) }); return }
  if (kind === 'rmnav') { enterFocus({ kind: 'room', fidx: focus.fidx, ridx: Number(target.dataset.idx) }); return }
  if (kind === 'walkbtn') {
    if (walk.active) { walkDisable(); frameFocus() } else walkEnable()
    renderPanel()
    return
  }
  if (kind === 'boom') { // 分层炸散/合拢（不修改数据，直接操作）
    if (focus.level === 'building' && focus.bid) {
      const st = explodeState
      setExplode(focus.bid, !(st.bid === focus.bid && st.target === 1))
      applyFocus(false)
      setTimeout(() => renderPanel(), 260)
    }
    return
  }
  if (kind === 'furnishrun') { // 一键陈设（自行 pushHistory，见 runFurnish）
    runFurnish(($('furnish-style') || { value: 'minimal' }).value)
    return
  }
  pushHistory() // 以下分支（num/matsel/roofsel/axis/op/fl*/rm*/…）均会修改 JSON
  if (kind === 'num') {
    const v = parseFloat(target.value)
    if (!Number.isFinite(v)) return
    setPath(b, target.dataset.path, v)
  } else if (kind === 'matsel') b.墙身材质 = target.value
  else if (kind === 'roofsel') switchRoof(b, target.value)
  else if (kind === 'axis') b.屋脊走向 = target.value
  else if (kind === 'op') {
    const rr = spec.门窗.记录[Number(target.dataset.idx)]
    if (!rr) return
    const field = target.dataset.field
    if (field === '构件' || field === '楼层' || field === '立面') rr[field] = target.value
    else {
      const v = parseFloat(target.value)
      if (!Number.isFinite(v)) return
      rr[field] = v
    }
  } else if (kind === 'opdel') {
    const idx = Number(target.dataset.idx)
    if (!spec.门窗.记录[idx]) return
    spec.门窗.记录.splice(idx, 1)
  } else if (kind === 'opadd') {
    const fkeys = Object.keys(FACADES).filter((k) => k.startsWith(id + '|')).map((k) => k.slice(id.length + 1))
    if (!fkeys.length) { toast('该建筑没有立面定位表，无法新增洞口'); return }
    const segs = FACADES[id + '|' + fkeys[0]]
    const seg = segs[0]
    spec.门窗.记录.push({
      建筑: id, 立面: fkeys[0], 楼层: '一层', 构件: '标准窗',
      洞口宽_m: 1.5, 洞口高_m: 1.8,
      水平定位_m: fmt((seg.s0 + seg.s1) / 2), 定位规则: '洞口中心到本立面起点的距离',
      洞口底相对道路标高_m: 1.0, 依据: '渲染器手动新增', 置信度: '低',
    })
  } else if (kind === 'fladd') {
    const last = fls[fls.length - 1]
    const base = last ? fmt(last.底标高_m + last.层高_m) : b.墙底标高_m
    const h = last ? last.层高_m : fmt(b.檐口标高_m - b.墙底标高_m)
    fls.push({
      名称: (fls.length + 1 < 11 ? CN_NUM[fls.length + 1] : String(fls.length + 1)) + '层',
      底标高_m: base, 层高_m: h,
      房间: defaultFloorRooms(b.轮廓多边形_m),
    })
    syncBuildingFloors(b)
    structural = true
  } else if (kind === 'fldel') {
    const idx = Number(target.dataset.idx)
    if (!fls[idx]) return
    fls.splice(idx, 1)
    syncBuildingFloors(b)
    focus = { level: 'building', bid: id }
    structural = true
  } else if (kind === 'fltext') {
    if (!f) return
    f[target.dataset.field] = target.value
  } else if (kind === 'flnum') {
    if (!f) return
    const v = parseFloat(target.value)
    if (!Number.isFinite(v)) return
    f[target.dataset.field] = v
    syncBuildingFloors(b)
  } else if (kind === 'rmadd') {
    if (!f) return
    const bb2 = b.包围盒_m
    const cx = (bb2.xmin + bb2.xmax) / 2, cy = (bb2.ymin + bb2.ymax) / 2
    const isCorr = target.dataset.type === '走廊'
    const w = isCorr ? 5 : 3, d = isCorr ? 1.8 : 3
    f.房间 = f.房间 || []
    f.房间.push({
      名称: (isCorr ? '走廊' : '房间') + (f.房间.filter((x) => x.类型 === (isCorr ? '走廊' : '房间')).length + 1),
      类型: isCorr ? '走廊' : '房间',
      定位_x_m: fmt(cx - w / 2), 定位_y_m: fmt(cy - d / 2), 宽_m: w, 深_m: d,
      门洞: { 宽_m: 0.9, 高_m: 2.05 },
    })
    structural = true
  } else if (kind === 'rmdel') {
    if (!f || !f.房间) return
    const idx = Number(target.dataset.idx)
    if (!f.房间[idx]) return
    f.房间.splice(idx, 1)
    focus = { level: 'floor', bid: id, fidx: focus.fidx }
    structural = true
  } else if (kind === 'rmtext') { if (!r) return; r[target.dataset.field] = target.value }
  else if (kind === 'rmsel') { if (!r) return; r.类型 = target.value }
  else if (kind === 'rmnum') {
    if (!r) return
    const v = parseFloat(target.value)
    if (!Number.isFinite(v)) return
    const field = target.dataset.field
    if (field.indexOf('.') >= 0) { r.门洞 = r.门洞 || {}; setPath(r, field, v) }
    else r[field] = v
  } else return
  markDirty()
  void structural
  rebuild(window.__venaSpec, currentSource).then(() => applyFocus(false))
}

// 摆件面板操作：选中/删除/添加/自然语言生成/改类型/改参数（即时同步 JSON）
function handlePropEdit(target, kind) {
  const spec = window.__venaSpec
  const loc = currentLoc()
  const arr = propsOf(spec, loc)
  if (kind === 'propnav') { selectedProp = { pid: target.dataset.pid, loc }; applyFocus(false); return }
  if (kind === 'propimp') { // 导入外部 .glb 为当前层级摆件（仅弹对话框，真正快照在 importGLBProp 内）
    const inp = document.createElement('input')
    inp.type = 'file'
    inp.accept = '.glb,model/gltf-binary'
    inp.onchange = async () => {
      const f = inp.files[0]
      if (!f) return
      try { await importGLBProp(await f.arrayBuffer(), f.name) } catch (e) { alert('导入 GLB 失败：' + ((e && e.message) || e)) }
    }
    inp.click()
    return
  }
  pushHistory() // 以下分支均会修改 JSON
  if (kind === 'propdel') {
    const pid = target.dataset.pid || (selectedProp && selectedProp.pid)
    const i = arr.findIndex((r) => r.id === pid)
    if (i < 0) return
    arr.splice(i, 1)
    if (selectedProp && selectedProp.pid === pid) selectedProp = null
    markDirty(); rebuild(spec, currentSource).then(() => applyFocus(false)); return
  }
  if (kind === 'propadd') {
    const sel = document.querySelector('#info-body [data-kind="propaddsel"]')
    const gen = genByName(sel ? sel.value : '') || PROP_GENS[0]
    const rect = containerRect(spec, loc), z0 = containerFloorZ(spec, loc)
    arr.push({
      id: newPropId(), 名称: gen.名称 + (arr.length + 1), 类型: gen.名称,
      位置: [fmt((rect.xmin + rect.xmax) / 2), fmt((rect.ymin + rect.ymax) / 2), fmt(z0)],
      旋转: 0, 参数: genDefaults(gen),
    })
    markDirty(); rebuild(spec, currentSource).then(() => applyFocus(false)); return
  }
  if (kind === 'propcmd') {
    const input = $('prop-cmd')
    const n = runPropCommand(input ? input.value : '', loc)
    if (n > 0) markDirty()
    rebuild(spec, currentSource).then(() => { applyFocus(false); if (n > 0) toast('已生成 ' + n + ' 个摆件（已同步 JSON）') })
    return
  }
  const fp = selectedProp && findProp(spec, selectedProp.loc, selectedProp.pid)
  if (!fp) return
  const rec = fp.rec
  if (kind === 'propgen') {
    const gen = genByName(target.value)
    if (!gen) return
    rec.类型 = gen.名称; rec.参数 = genDefaults(gen)
    if (gen.key !== 'glb') delete rec.数据 // 离开 GLB 类型时清理内嵌数据
  } else if (kind === 'proptext') rec.名称 = target.value
  else if (kind === 'propcolor') { rec.参数 = rec.参数 || {}; rec.参数[target.dataset.pk] = target.value }
  else if (kind === 'propnum') {
    const v = parseFloat(target.value)
    if (!Number.isFinite(v)) return
    const fld = target.dataset.field
    if (fld === 'x' || fld === 'y' || fld === 'z') { rec.位置 = rec.位置 || [0, 0, 0]; rec.位置['xyz'.indexOf(fld)] = v }
    else if (fld === 'rot') rec.旋转 = v
    else if (fld.startsWith('参数.')) { rec.参数 = rec.参数 || {}; rec.参数[fld.slice(3)] = v }
  }
  markDirty(); rebuild(spec, currentSource).then(() => applyFocus(false))
}

function setSelected(id) { // 兼容旧调用/测试钩子：等同点击该建筑
  if (!id) { clearPropSelection(); focus = { level: 'park' }; applyFocus(true); return }
  enterFocus({ kind: 'building', id })
}

async function rebuild(spec, sourceLabel, timing = {}) {
  const tTotal = performance.now()
  ensureHierarchy(spec) // 旧格式文件自动迁移出 园区→建筑→楼层 结构
  window.__venaSpec = spec
  disposeScene()
  const glbMap = await collectPropGLBs(spec) // GLB 摆件异步解析（并行，全部层级）
  const ms = buildScene(spec, glbMap)
  const tR = performance.now()
  // 首帧只跑轻量链（RenderPass→OutputPass）：GTAO 要给整个场景再渲一遍深度+法线，
  // 在 500+ 件实例的场景上首帧会多出 2s+（Mac 实测 2.58s）。先让用户看到画面，
  // 下一帧再解锁重 pass，代价摊到"已经看见内容之后"。
  // 首帧直渲（不走 composer）：走 RT 管线时每个材质要再编译一套 linear/no-tonemap 变体，
  // 实测 Mac 首帧 2.58s、本机 2.2s，而直渲只要 0.73s。先把画面给用户，下一帧再升级到画质链。
  const hotFirst = !heavyReady
  const envSaved = scene.environment
  if (hotFirst) {
    fastFrame = true
    if (gtaoPass) gtaoPass.enabled = false
    if (bloomClampPass) bloomClampPass.enabled = false
    if (bloomPass) bloomPass.enabled = false
    scene.environment = null
  }
  renderFrame() // 强制一帧，计时首帧（走后处理链，和用户所见一致）
  const firstMs = performance.now() - tR
  if (hotFirst) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      heavyReady = true
      fastFrame = false
      scene.environment = envSaved || (envRT ? (nightMode ? envRT.night : envRT.day) : null)
      if (gtaoPass) gtaoPass.enabled = fxEnabled
      if (bloomClampPass) bloomClampPass.enabled = false
      if (bloomPass) bloomPass.enabled = fxEnabled && nightMode // 重建后按当前昼夜态恢复（原来写死 false 会把辉光弄丢）
      renderFrame()
    }))
  }
  $('src').textContent = sourceLabel
  currentSource = sourceLabel
  ypSpecOrigin = /^内嵌规格/.test(sourceLabel) ? 'embedded' : (/^用户修改/.test(sourceLabel) ? 'server' : 'file')
  $('welcome').style.display = 'none'
  const parts = []
  if (timing.readMs != null) parts.push('读取 ' + Math.round(timing.readMs) + ' ms')
  if (timing.parseMs != null) parts.push('解析 ' + Math.round(timing.parseMs) + ' ms')
  parts.push('构建 ' + ms + ' ms', '首帧 ' + Math.round(firstMs) + ' ms')
  parts.push('共 ' + Math.round(performance.now() - tTotal) + ' ms')
  $('status').textContent = parts.join(' · ')
  console.log('[渲染器] 构建完成：', parts.join(' · '), '来源：' + sourceLabel)
  // 重建会重建材质/灯光，夜景光比与吊顶自发光必须按当前昼夜态重新施加（否则机位间状态不一致）
  if (nightMode) {
    applyCeilEmissive(CEIL_EMIS_NIGHT); applyLampIntensity(NIGHT_LAMP_K); applyLampGlow(NIGHT_LAMP_EMIS_K); applyWindowGlow(1)
  } else {
    applyCeilEmissive(CEIL_EMIS_DAY); applyLampIntensity(1); applyLampGlow(1); applyWindowGlow(0)
  }
  applyFocus(false) // 重建后恢复当前聚焦层级的可见性与面板
  // 砚坪乐这类规格内容跨度大，默认机位会让场地只占画面一角 → 首次加载时按内容包围盒取景
  if (ypState && lastFitSource !== sourceLabel) {
    lastFitSource = sourceLabel
    requestAnimationFrame(() => requestAnimationFrame(() => { if (ypState) fitScene() }))
  }
  syncYpLayers()
  applyStructView() // 重建后按当前结构视图状态重新应用（隐藏/高亮不丢）
}

/* ---------------- 画质管线（S1 环境光 / S2 后处理） ----------------
 * 两大件都在这里开关：环境光走 PMREM + RoomEnvironment 程序化环境（零外部文件、零联网）；
 * 后处理走 EffectComposer（RenderPass → GTAO 接触阴影 → Bloom 夜景辉光 → OutputPass）。
 * 设计约束：①任一环节不可用（老浏览器/加载失败）必须静默降级为直渲，不能白屏；
 * ②OutputPass 必须在链尾，否则色彩空间/ACES 会在多 pass 之间丢一次（画面发灰发暗）；
 * ③回归采集脚本必须走 renderFrame()，否则拍到的是没接后处理的直渲，与用户所见不一致。 */
let composer = null, gtaoPass = null, bloomPass = null, bloomClampPass = null
let bloomComposer = null, combinePass = null // 选择性辉光：独立 bloom composer + 主链叠加 pass
let fxEnabled = true, envRT = null, skyTex = null, heavyReady = false, fastFrame = false // heavyReady：GTAO/Bloom 是否已解锁（首帧先跑轻量链，之后补齐）
const ENV_DAY = 0.08, ENV_NIGHT = 0.04
const SKY_FALLBACK_DAY = new THREE.Color(0xc7d8e8), SKY_FALLBACK_NIGHT = new THREE.Color(0x131b29)
// 夜景光比（P34）：夜里「光源亮、照明暗」——灯具真光源降强度、灯罩自发光提亮，
// 让灯成为画面里唯一的亮部，而不是把整个房间刷白（原 170 均值 / 7.6% 过曝）。
const NIGHT_LAMP_K = 0.4, NIGHT_LAMP_EMIS_K = 1.5, NIGHT_HEMI = 0.08
// 选择性辉光（P35）：灯罩网格标记在 BLOOM_LAYER 上，用一个「只渲染该层」的独立 composer 生成辉光图，
// 再由主链 combinePass 叠加。Bloom 的输入里只有灯罩 → 墙/天棚不可能被抹成雾。
// （P32/P34 已证：全屏 Bloom 无论阈值/强度/半径/钳位都分不开「灯罩」与「被照亮的墙」。）
const BLOOM_LAYER = 2
const BLOOM_STRENGTH = 0.8, BLOOM_RADIUS = 0.4, BLOOM_THRESHOLD = 0.3
let BLOOM_COMBINE = 3.0 // 主链叠加强度（fxTune 可运行时改）
// 遗留：全屏钳位 pass（选择性辉光已不需要），保留但恒关，避免动到历史参数
const BLOOM_CLAMP = 1.0

// 程序化天光环境贴图（equirect 64×32）：天顶→地平→地面三段渐变，零外部文件、可随昼夜换色。
// 比 RoomEnvironment（影棚盒子）更贴合「室外园区」：上方天空亮、下方地面暗，家具顶面/立面才有自然的天光层次。
// 天空贴图（A2）：equirect 256×128，天顶→地平→天底三段渐变 + 太阳盘与光晕。
// ⚠ 行序：three.js 的 equirect 约定是 v = asin(dir.y)/π + 0.5（v=0 天底、v=1 天顶），
//   而 DataTexture 第 0 行对应 v=0——所以第 0 行必须画「天底」。旧版从第 0 行画天顶，
//   等于整张环境贴图上下颠倒（PMREM 反射里天空从下面来），这次一并修正。
const clamp255 = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : v | 0)
const SKY_SUN_DIR = new THREE.Vector3(90, 130, 60).normalize() // 与 buildScene 的平行光同向
function makeSkyTexture(night) {
  const W = 1024, H = 512
  const data = new Uint8Array(W * H * 4)
  // stops 的 t：0=天顶、0.5=地平、1=天底（沿用旧语义，内部换算行序）
  const dayStops = [
    [0.00, [72, 122, 188]], [0.34, [128, 172, 220]], [0.46, [206, 224, 240]],
    [0.50, [238, 244, 248]], [0.56, [150, 144, 132]], [1.00, [96, 92, 84]],
  ]
  const nightStops = [
    [0.00, [8, 11, 22]], [0.34, [18, 24, 40]], [0.46, [30, 38, 54]],
    [0.50, [36, 44, 60]], [0.56, [16, 18, 24]], [1.00, [6, 7, 10]],
  ]
  const stops = night ? nightStops : dayStops
  const sample = (t) => {
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i], [t1, c1] = stops[i + 1]
      if (t <= t1) {
        const k = (t - t0) / (t1 - t0 || 1)
        return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k]
      }
    }
    return stops[stops.length - 1][1]
  }
  const sunU = Math.atan2(SKY_SUN_DIR.z, SKY_SUN_DIR.x) / (Math.PI * 2) + 0.5
  const sunV = Math.asin(SKY_SUN_DIR.y) / Math.PI + 0.5
  // 云层（仅白天）：三档值噪声（8/16/32 网格、经度环绕）× 高度带遮罩。
  // 固定的 mulberry32 种子 → 每次构建的云完全一致（符合"确定性、无随机"铁律）。
  let cloudAt = null
  if (!night) {
    const rnd = mulberry32(20261205)
    const grid = (N) => { const g = new Float32Array(N * N); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g }
    const OCT = [16, 32, 64, 128, 256].map((N) => ({ N, g: grid(N) }))
    const vn = (g, N, u, v) => {
      const x = u * N, y = v * N
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
      const at = (i, j) => g[(((j % N) + N) % N) * N + (((i % N) + N) % N)]
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const a = at(x0, y0), b2 = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1)
      return (a * (1 - sx) + b2 * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy
    }
    cloudAt = (u, v) => {
      if (v < 0.5 || v > 0.98) return 0 // 只在地平线以上、天顶以下
      const band = Math.min(1, (v - 0.50) / 0.07) * Math.min(1, (0.98 - v) / 0.14)
      let a = 0.5, sum = 0, norm = 0
      for (const { N, g } of OCT) { sum += a * vn(g, N, u, v); norm += a; a *= 0.55 }
      const f = sum / norm
      return Math.max(0, Math.min(1, (f - 0.545) / 0.115)) * band // 稀疏：约 30% 覆盖
    }
  }
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1)
    const base = sample(1 - v) // 行 0 = 天底
    for (let x = 0; x < W; x++) {
      let r = base[0], g = base[1], b = base[2]
      if (cloudAt) {
        const c = cloudAt(x / (W - 1), v)
        if (c > 0) { // 云：偏白的软块，带一点下半阴影
          const k = c * 0.96, tone = c > 0.55 ? 252 : 238 // 浓处白、边缘灰（云底感）
          r = r * (1 - k) + tone * k; g = g * (1 - k) + (tone + 2) * k; b = b * (1 - k) + (tone + 5) * k
        }
      }
      if (!night) {
        const u = x / (W - 1)
        let du = Math.abs(u - sunU); if (du > 0.5) du = 1 - du // 经度环绕
        const d = Math.hypot(du * 2, v - sunV) // 2:1 经纬比 → d 以「半程」为单位（1 = 180°）
        if (d < 0.075) { // ≈13.5° 光晕
          const halo = Math.pow(1 - d / 0.075, 2.4) * 78
          const disk = d < 0.0075 ? 120 : 0 // ≈1.35° 太阳盘
          const add = halo + disk
          r = Math.min(255, r + add); g = Math.min(255, g + add * 0.93); b = Math.min(255, b + add * 0.70)
        }
      }
      const i = (y * W + x) * 4
      // ⚠ 必须钳到 0..255：云的白值叠加后可能到 256，写进 Uint8Array 会回绕成 0（曾拍出纯黄斑点）
      data[i] = clamp255(r); data[i + 1] = clamp255(g); data[i + 2] = clamp255(b); data[i + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// HDR 天空（仅用于环境反射/间接光，不直接当背景）：
// 背景图是 8bit，太阳最亮也只有 1.0，反射到玻璃/金属上就是一片平亮。
// 这里生成浮点 equirect：天穹线性辐亮度 + 云 + 太阳圆盘（强度 ~40），
// 交给 PMREM 后，窗玻璃/金属/水面才能出现真实的高光点。
function makeSkyHDRTexture(night) {
  const W = 512, H = 256
  const data = new Float32Array(W * H * 4)
  const srgb2lin = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
  // 与背景一致的天穹渐变（sRGB 值），底向天顶
  const dayStops = [[0.00, [72, 122, 188]], [0.34, [128, 172, 220]], [0.46, [206, 224, 240]],
    [0.50, [238, 244, 248]], [0.56, [150, 144, 132]], [1.00, [96, 92, 84]]]
  const nightStops = [[0.00, [8, 11, 22]], [0.34, [18, 24, 40]], [0.46, [30, 38, 54]],
    [0.50, [36, 44, 60]], [0.56, [16, 18, 24]], [1.00, [6, 7, 10]]]
  const stops = night ? nightStops : dayStops
  const sample = (t) => {
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i], [t1, c1] = stops[i + 1]
      if (t <= t1) {
        const k = (t - t0) / (t1 - t0 || 1)
        return [0, 1, 2].map((j) => srgb2lin(c0[j] + (c1[j] - c0[j]) * k))
      }
    }
    const c = stops[stops.length - 1][1]
    return [0, 1, 2].map((j) => srgb2lin(c[j]))
  }
  // 太阳方向（与背景同一套 SKY_SUN_DIR）
  const sx = SKY_SUN_DIR.x, sy = SKY_SUN_DIR.y, sz = SKY_SUN_DIR.z
  const sl = Math.hypot(sx, sy, sz) || 1
  const sun = [sx / sl, sy / sl, sz / sl]
  const sunPower = night ? 0 : 42          // 白昼太阳辐亮度（相对天穹）
  const sunR = Math.cos(0.9 * Math.PI / 180) // 圆盘半径 ~0.9°（含一点大气晕）
  const haloSigma = 0.10                    // 大晕（散射）
  for (let y = 0; y < H; y++) {
    // v=0 为天底，v=1 为天顶（与 three 的 equirect 采样一致）
    const v = (y + 0.5) / H
    const t = 1 - v
    const base = sample(t)
    const phi = (1 - v) * Math.PI            // 0=天顶 → π=天底
    const cosPhi = Math.cos(phi), sinPhi = Math.sin(phi)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W
      const theta = (u - 0.5) * Math.PI * 2
      const dir = [sinPhi * Math.cos(theta), cosPhi, sinPhi * Math.sin(theta)]
      // 太阳圆盘 + 光晕
      const d = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2]
      let add = 0
      if (sunPower > 0 && d > 0) {
        const ang = Math.acos(Math.min(1, d))
        if (ang < 0.9 * Math.PI / 180) add += sunPower
        add += sunPower * 0.35 * Math.exp(-((ang / haloSigma) ** 2)) * 0.5
      }
      // 云层不在这里复刻（背景纹理已有）：环境反射里天穹 + 太阳圆盘已经足够
      const i = (y * W + x) * 4
      data[i] = base[0] + add
      data[i + 1] = base[1] + add
      data[i + 2] = base[2] + add
      data[i + 3] = 1
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.LinearSRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// 真实天空照片（内联 data URI）→ 背景 + 环境反射。
// 照片是 8bit，太阳被压到 1.0；这里把它转成浮点并补回太阳圆盘，
// 这样"看见的天"是真实云层，"反射里的天"仍带真实强度的太阳。
let skyPhotoTex = null
function makeSkyHDRFromImage(img, night) {
  const W = 512, H = 256
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const g = cv.getContext('2d')
  g.drawImage(img, 0, 0, W, H)
  const src = g.getImageData(0, 0, W, H).data
  const data = new Float32Array(W * H * 4)
  const srgb2lin = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
  const sx = SKY_SUN_DIR.x, sy = SKY_SUN_DIR.y, sz = SKY_SUN_DIR.z
  const sl = Math.hypot(sx, sy, sz) || 1
  const sun = [sx / sl, sy / sl, sz / sl]
  const sunPower = night ? 0 : 38
  const sunR = 0.9 * Math.PI / 180
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H            // v=1 天顶
    const phi = (1 - v) * Math.PI
    const cosPhi = Math.cos(phi), sinPhi = Math.sin(phi)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W
      const theta = (u - 0.5) * Math.PI * 2
      const dir = [sinPhi * Math.cos(theta), cosPhi, sinPhi * Math.sin(theta)]
      const d = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2]
      let add = 0
      if (sunPower > 0 && d > 0) {
        const ang = Math.acos(Math.min(1, d))
        if (ang < sunR) add += sunPower
        add += sunPower * 0.18 * Math.exp(-((ang / 0.10) ** 2))
      }
      const i4 = (y * W + x) * 4
      const j = i4
      data[i4] = srgb2lin(src[j]) + add
      data[i4 + 1] = srgb2lin(src[j + 1]) + add
      data[i4 + 2] = srgb2lin(src[j + 2]) + add
      data[i4 + 3] = 1
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.LinearSRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function applyPhotoSky() {
  const uri = window.__SKY_PHOTO
  if (!uri || typeof Image === 'undefined') return
  const img = new Image()
  img.onload = () => {
    try {
      const tex = new THREE.Texture(img)
      tex.mapping = THREE.EquirectangularReflectionMapping
      tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
      skyPhotoTex = tex
      if (!nightMode) scene.background = tex
      if (envRT) {
        const pmrem = new THREE.PMREMGenerator(renderer)
        const hdr = makeSkyHDRFromImage(img, false)
        envRT.photoDay = pmrem.fromEquirectangular(hdr).texture
        hdr.dispose(); pmrem.dispose()
        if (!nightMode) scene.environment = envRT.photoDay
      }
      if (typeof requestRender === 'function') requestRender()
    } catch (e) { console.warn('[画质] 天空照片接入失败：', e && e.message) }
  }
  img.onerror = () => console.warn('[画质] 天空照片加载失败，回退程序化天空')
  img.src = uri
}

// 分步展示（HD 素材包）：首屏只用内嵌 2K 天空，页面先出来；
// 之后浏览器空闲时再拉 hd/sky_4k.jpg（约 300KB，服务端单独文件，不计入单文件体积），
// 换上更高分辨率的天空并重建环境反射 —— 体积不涨，展示上限变高。
// 采集（回归）时跳过：window.__CAP_W 由 driver 注入，保证出图确定性。
let hdApplied = false, hdScheduled = false
// HD 贴图包：首屏用程序化贴图，构建完成后拉 hd/manifest.json，按条目替换为真实 PBR 贴图。
// 只在 HTTP 下、非采集模式启用；缺文件/失败一律静默回退，不影响可用性。
const HD_TEX_CACHE = new Map()
function hdLoadTexture(url, repeat, isColor) {
  const key = url + '|' + repeat.join(',')
  if (HD_TEX_CACHE.has(key)) return Promise.resolve(HD_TEX_CACHE.get(key))
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const t = new THREE.Texture(img)
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(repeat[0], repeat[1])
      t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1)
      t.needsUpdate = true
      HD_TEX_CACHE.set(key, t)
      resolve(t)
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

async function applyHDPack() {
  if (window.__CAP_W || location.protocol === 'file:') return   // 采集/本地文件：保持确定性
  let man
  try {
    const r = await fetch('hd/manifest.json', { cache: 'no-store' })
    if (!r.ok) return
    man = await r.json()
  } catch { return }
  const list = (man && man['贴图']) || []
  let applied = 0
  for (const it of list) {
    const keys = Array.isArray(it['材质']) ? it['材质'] : [it['材质']]
    const rep = Array.isArray(it['重复']) ? it['重复'] : [1, 1]
    const [alb, nor, rou] = await Promise.all([
      hdLoadTexture(it.albedo, rep, true),
      it.normal ? hdLoadTexture(it.normal, rep, false) : Promise.resolve(null),
      it.rough ? hdLoadTexture(it.rough, rep, false) : Promise.resolve(null),
    ])
    if (!alb) continue
    for (const k of keys) {
      const m = MATS && MATS[k]
      if (!m) continue
      m.map = alb
      if (nor) { m.normalMap = nor; m.normalScale.set(it['法线强度'] ?? 0.5, it['法线强度'] ?? 0.5) }
      if (rou) m.roughnessMap = rou
      // 提亮系数：真实贴图比原程序化底色深时，用 >1 的颜色倍乘拉回来（THREE 允许超过 1）
      const k = Number(it['提亮'] || 1)
      m.color.setRGB(k, k, k)
      m.needsUpdate = true
      applied++
    }
  }
  if (applied && typeof toast === 'function') toast(`高清材质已载入（${applied} 组）`)
}
function tryApplyHD() {
  if (hdApplied || window.__CAP_W || location.protocol === 'file:') return
  hdApplied = true
  const img = new Image()
  img.onload = () => {
    try {
      const tex = new THREE.Texture(img)
      tex.mapping = THREE.EquirectangularReflectionMapping
      tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
      if (skyPhotoTex) skyPhotoTex.dispose?.()
      skyPhotoTex = tex
      if (!nightMode) {
        scene.background = tex
        if (envRT) {
          const pmrem = new THREE.PMREMGenerator(renderer)
          const hdr = makeSkyHDRFromImage(img, false)
          const rt = pmrem.fromEquirectangular(hdr)
          if (envRT.photoDay) envRT.photoDay.dispose?.()
          envRT.photoDay = rt.texture
          hdr.dispose(); pmrem.dispose()
          scene.environment = envRT.photoDay
        }
      }
      if (typeof toast === 'function') toast('高清天空已载入（hd/）')
    } catch (e) { console.warn('[HD] 应用失败：', e && e.message) }
  }
  img.onerror = () => { /* 没有 HD 包就静默用内嵌 2K */ }
  img.src = 'hd/sky_4k.jpg'
}

function setupEnvironment() {
  const A = window.THREE_ADDONS
  if (!A || !A.EffectComposer) { console.warn('[画质] 无 THREE_ADDONS（用 node viewer/build.mjs --addons 构建可启用画质链）'); return false }
  try {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const daySky = makeSkyTexture(false), nightSky = makeSkyTexture(true)
    skyTex = { day: daySky, night: nightSky } // A2：天空同时用作背景（PMREM 之前/之后都可直接当 background 用）
    const hdrDay = makeSkyHDRTexture(false), hdrNight = makeSkyHDRTexture(true)
    envRT = {
      day: pmrem.fromEquirectangular(hdrDay).texture,
      night: pmrem.fromEquirectangular(hdrNight).texture,
    }
    hdrDay.dispose(); hdrNight.dispose()
    scene.environment = nightMode ? envRT.night : envRT.day
    scene.environmentIntensity = nightMode ? ENV_NIGHT : ENV_DAY
    scene.background = nightMode ? nightSky : daySky
    pmrem.dispose()
    applyPhotoSky()
    return true
  } catch (e) {
    console.warn('[画质] 环境光初始化失败，已跳过：', e && e.message)
    return false
  }
}

function setupComposer() {
  const A = window.THREE_ADDONS
  if (!A || !A.EffectComposer) return false
  try {
    const size = renderer.getSize(new THREE.Vector2())
    const pr = renderer.getPixelRatio()
    const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(size.x * pr)), Math.max(1, Math.round(size.y * pr)), {
      type: THREE.HalfFloatType, samples: 4, // MSAA 留在 RT 上：走 composer 后默认帧缓冲的抗锯齿不再生效
    })
    composer = new A.EffectComposer(renderer, rt)
    const rp = new A.RenderPass(scene, camera); rp.name = 'render'
    composer.addPass(rp)
    if (A.GTAOPass) {
      gtaoPass = new A.GTAOPass(scene, camera, size.x, size.y)
      // 场景尺度=米：半径 0.5m 抓家具/墙角接触阴影；过大会把整面墙压暗
      gtaoPass.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.8, thickness: 1.0, scale: 1.0, samples: 8 })
      gtaoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 8 })
      gtaoPass.blendIntensity = 0.85
      // AO 半分辨率：G-buffer + 8 采样 + 降噪在半分辨率下做，混合时双线性放大——
      // 视觉几乎无差（AO 本就是低频），软件光栅/集显上成本降到 1/4
      const gtaoSetSize = gtaoPass.setSize.bind(gtaoPass)
      gtaoPass.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)))
      composer.addPass(gtaoPass)
    }
    if (A.UnrealBloomPass && A.ShaderPass) {
      // 选择性辉光：独立 composer 只渲染 BLOOM_LAYER（灯罩），半分辨率省算力
      const w2 = Math.max(1, Math.round(size.x * pr / 2)), h2 = Math.max(1, Math.round(size.y * pr / 2))
      const brt = new THREE.WebGLRenderTarget(w2, h2, { type: THREE.HalfFloatType })
      bloomComposer = new A.EffectComposer(renderer, brt)
      bloomComposer.addPass(new A.RenderPass(scene, camera, null, 0x000000, 0)) // 清成纯黑：背景色不能进辉光
      bloomPass = new A.UnrealBloomPass(new THREE.Vector2(w2, h2), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)
      bloomPass.renderToScreen = false // 结果是纹理，交给主链 combinePass
      bloomComposer.addPass(bloomPass)
      // 主链叠加：base + bloom*strength（放在 GTAO 之后、OutputPass 之前，色调映射仍只做一次）
      combinePass = new A.ShaderPass({
        uniforms: { tDiffuse: { value: null }, bloomTexture: { value: null }, strength: { value: BLOOM_COMBINE } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; uniform sampler2D bloomTexture; uniform float strength; varying vec2 vUv;' +
          'void main() { vec4 base = texture2D(tDiffuse, vUv); vec4 bl = texture2D(bloomTexture, vUv); gl_FragColor = vec4(base.rgb + bl.rgb * strength, base.a); }',
      })
      combinePass.enabled = true
      combinePass.name = 'combine'
      composer.addPass(combinePass)
      bloomPass.enabled = false // 只在夜景 + 画质开时启用（见 applyLightPreset）
    }
    const op = new A.OutputPass(); op.name = 'output'
    composer.addPass(op)
    return true
  } catch (e) {
    console.warn('[画质] 后处理链初始化失败，降级为直渲：', e && e.message)
    composer = null; gtaoPass = null; bloomPass = null
    return false
  }
}

// 启动期预编译：后处理 pass 的着色器编译很贵（Mac 实测 GTAO 一项 ~1.8s），
// 若留到"加载数据后的首帧"就变成用户可感知的卡顿；这里在空场景上先跑一帧把它吃掉。
function prewarmPipeline() {
  if (!composer || !fxEnabled) return 0
  const t0 = performance.now()
  const mainPass = composer.passes[0] // RenderPass
  const savedScene = mainPass.scene, savedCamera = mainPass.camera
  const savedGtao = gtaoPass && gtaoPass.scene, savedGtaoC = gtaoPass && gtaoPass.camera
  try {
    const tmp = new THREE.Scene()
    tmp.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x808080 })))
    const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 20)
    cam.position.set(2, 2, 3); cam.lookAt(0, 0, 0)
    mainPass.scene = tmp; mainPass.camera = cam
    if (gtaoPass) { gtaoPass.scene = tmp; gtaoPass.camera = cam }
    composer.render()
  } catch (e) {
    console.warn('[画质] 预编译失败（不影响功能）：', e && e.message)
  } finally {
    mainPass.scene = savedScene; mainPass.camera = savedCamera
    if (gtaoPass) { gtaoPass.scene = savedGtao; gtaoPass.camera = savedGtaoC }
  }
  return Math.round(performance.now() - t0)
}

// 唯一出图入口：动画循环 / 首帧 / 回归采集都必须走这里
function renderFrame() {
  if (composer && fxEnabled && !fastFrame) {
    const s = renderer.getSize(new THREE.Vector2())
    const c = composer.renderTarget1 ? composer.renderTarget1 : null
    if (c && (c.width !== Math.round(s.x * renderer.getPixelRatio()) || c.height !== Math.round(s.y * renderer.getPixelRatio()))) {
      composer.setSize(s.x, s.y)
      if (bloomComposer) bloomComposer.setSize(s.x / 2, s.y / 2)
    }
    if (bloomPass && bloomPass.enabled && bloomComposer && combinePass) {
      // 只渲灯罩层 → 得到纯灯罩 + 辉光；再恢复相机层位
      const mask = camera.layers.mask
      const bg = scene.background
      scene.background = null // 否则夜空背景铺满辉光层，整屏泛蓝
      camera.layers.set(BLOOM_LAYER)
      bloomComposer.render()
      scene.background = bg
      camera.layers.mask = mask
      combinePass.uniforms.bloomTexture.value = bloomComposer.readBuffer.texture
      combinePass.uniforms.strength.value = BLOOM_COMBINE
    } else if (combinePass) {
      // 白天/画质关：必须把叠加强度归零，否则 combinePass 会继续采样上一次夜景的辉光纹理（残留泄漏）
      combinePass.uniforms.strength.value = 0
    }
    composer.render()
  } else {
    renderer.render(scene, camera)
  }
}

function setFxEnabled(on) {
  fxEnabled = !!on
  if (gtaoPass) gtaoPass.enabled = fxEnabled && heavyReady
  if (bloomClampPass) bloomClampPass.enabled = false // 遗留：选择性辉光已不用全屏钳位
  if (bloomPass) bloomPass.enabled = fxEnabled && heavyReady && nightMode // 画质开关按夜景态恢复
  const b = $('btn-fx')
  if (b) { b.classList.toggle('on', fxEnabled); b.textContent = fxEnabled ? '✨ 画质' : '✨ 画质（关）' }
  if (scene.environment) scene.environmentIntensity = fxEnabled ? (nightMode ? ENV_NIGHT : ENV_DAY) : 0
  renderFrame()
}

function boot() {
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.localClippingEnabled = true // 炸散时用裁剪平面把整块外墙切成每层
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  document.body.appendChild(renderer.domElement)

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(45, 1, 0.5, 2000)
  camera.position.set(85, 42, 55)
  raycaster = new THREE.Raycaster()
  orbit = createOrbit(camera, renderer.domElement)
  setupEnvironment()
  setupComposer()
  window.addEventListener('resize', onResize)
  onResize()

  // 默认空状态：不自动加载，等待用户打开/拖入 JSON
  let spec = null
  try { spec = loadSpecFromEmbedded() } catch (e) { /* 无内嵌数据 */ }
  window.__venaEmbedded = spec
  // 构建时注入的园区规格（--spec=…）：直接加载；
  // 若服务器上存着「基于本构建」的用户修改（/api/yp-spec），优先用用户那版，保证刷新后改动还在
  {
    const el = document.getElementById('yp-spec')
    if (el) {
      try {
        const j = JSON.parse(el.textContent)
        ypBaseHash = el.dataset.hash || ''
        ypSpecOrigin = 'embedded'
        if (j && j.园区) setTimeout(() => loadEmbeddedOrUser(j), 80)
      } catch (e) { console.error('[内嵌规格] 解析失败', e.message) }
    }
  }
  // 欢迎页「载入示例园区」：按需拉 park-data.json（公版不再内嵌 3.5MB 演示数据）
  {
    const demoBtn = document.getElementById('load-demo')
    if (demoBtn) {
      const isFile = location.protocol === 'file:'
      if (isFile) demoBtn.style.display = 'none'   // 本地打开没有服务器，示例按钮无意义
      demoBtn.addEventListener('click', async () => {
        demoBtn.textContent = '载入中…'
        try {
          const r = await fetch('park-data.json', { cache: 'no-store' })
          if (!r.ok) throw new Error('HTTP ' + r.status)
          const s = await r.json()
          await rebuild(s, 'park-data.json', {})
          demoBtn.textContent = '已载入示例'
        } catch (e) {
          demoBtn.textContent = '载入失败（可手动拖入 JSON）'
          console.warn('[示例] 载入失败：', e && e.message)
        }
      })
    }
  }
  loadFurnishRules()
  loadAssetRegistry()
  $('status').textContent = '未加载 JSON · 请打开文件或拖入 .json'
  $('welcome').style.display = 'flex'

  // 交互：点击下钻（园区→建筑→楼层→房间），Esc 回园区
  let downX = 0, downY = 0, moved = false, suppressDrill = false
  renderer.domElement.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; moved = false; suppressDrill = false; roomClickCand = false })
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (walk.active) return
    if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 5) moved = true
    if (!moved) setHover(pickSel(e.clientX, e.clientY))
  })
  renderer.domElement.addEventListener('pointerup', (e) => {
    const cand = roomClickCand, dragged = suppressDrill
    roomClickCand = false; suppressDrill = false
    if (walk.active || dragged) return
    if (moved && !cand) return // 空白处旋转/平移手势后不下钻；点在房间上的小位移仍视为点击
    if (e.button === 0) enterFocus(pickSel(e.clientX, e.clientY))
  })
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (walk.active) { walkDisable(); frameFocus(); renderPanel() } // 漫游中先退出漫游（留在房间），再按一次回园区
      else exitFocus('park')
      return
    }
    if (walk.active && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) {
      walk.keys[e.code] = true
      if (e.code.startsWith('Arrow') || e.code.startsWith('Key')) e.preventDefault()
    }
  })
  window.addEventListener('keyup', (e) => { walk.keys[e.code] = false })
  window.addEventListener('blur', () => { walk.keys = {} })

  // 室内漫游视角控制（capture 优先于轨道控制器）
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!walk.active || e.button !== 0) return
    walk.dragging = true; walk.lx = e.clientX; walk.ly = e.clientY
    e.stopImmediatePropagation(); e.preventDefault()
  }, true)
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!walk.active || !walk.dragging) return
    walk.yaw -= (e.clientX - walk.lx) * 0.0045
    walk.pitch = Math.min(1.35, Math.max(-1.35, walk.pitch - (e.clientY - walk.ly) * 0.0045))
    walk.lx = e.clientX; walk.ly = e.clientY
    applyWalkRot()
    e.stopImmediatePropagation()
  }, true)
  const walkUp = () => { walk.dragging = false }
  renderer.domElement.addEventListener('pointerup', walkUp, true)
  renderer.domElement.addEventListener('pointercancel', walkUp, true)
  window.addEventListener('pointerup', walkUp) // 在控制面板等区域松开同样结束拖拽，避免视角继续跟随鼠标
  window.addEventListener('pointercancel', walkUp)
  window.addEventListener('blur', walkUp)
  renderer.domElement.addEventListener('wheel', (e) => {
    if (!walk.active) return
    e.preventDefault()
    walkForward(-e.deltaY * 0.008)
    e.stopImmediatePropagation()
  }, { passive: false, capture: true })

  // 摆件拖拽（capture 优先于房间拖拽/轨道控制）：按住「当前层级 on 的摆件」在水平面内移动
  let dragProp = null, dragPropCand = null
  const PROP_DRAG_PX = 10
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || walk.active) return
    const cands = propMeshes.filter((m) => m.visible && meshState(m) === 'on')
    if (!cands.length) return
    const rect = renderer.domElement.getBoundingClientRect()
    dragNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(dragNdc, camera)
    const hits = raycaster.intersectObjects(cands, false)
    if (!hits.length) return
    const h0 = hits[0], ud = h0.object.userData
    const pid = ud.isInstanced ? ud.ids[h0.instanceId] : ud.propId // 实例化命中 → instanceId 反查摆件
    if (!pid) return
    const found = findProp(window.__venaSpec, ud.loc, pid)
    if (!found) return
    selectedProp = { pid, loc: ud.loc }
    dragPropCand = { rec: found.rec, loc: ud.loc }
    downX = e.clientX; downY = e.clientY; moved = false; suppressDrill = false
    renderPanel() // 立刻在面板显示该摆件的编辑器
    e.stopImmediatePropagation()
    e.preventDefault()
  }, true)
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (walk.active) return
    if (dragPropCand && !dragProp) {
      if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) <= PROP_DRAG_PX) return
      pushHistory() // 拖拽开始前快照，撤销一步回到拖前位置
      dragProp = dragPropCand; dragPropCand = null
      renderer.domElement.style.cursor = 'grabbing'
    }
    if (!dragProp) return
    const spec2 = window.__venaSpec
    const bld = dragProp.loc.level === 'building' ? specB(spec2)[dragProp.loc.bid] : null
    let x, y, z, snapTag = null, newRot = null
    if (bld) {
      // 建筑级：吸附式拖动 —— 屋面（网格命中，法线朝上）/ 立面（包围盒墙面解析求交：单面朝内墙体外侧无法网格命中）/ 地面（墙底标高）
      const rect = renderer.domElement.getBoundingClientRect()
      dragNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(dragNdc, camera)
      const bb = bld.包围盒_m
      const zb = bld.墙底标高_m || 0, zt = bld.檐口标高_m
      let best = null // { d, x, y, z, kind, nx, ny }（规格坐标，n 为外法线）
      const bg = buildings.find((g) => g.userData.buildingId === dragProp.loc.bid)
      const targets = []
      if (bg) bg.traverse((o) => { if (o.isMesh && o.visible && o.userData.part !== 'slab' && !o.userData.isRoom && !o.userData.isProp) targets.push(o) })
      const hits = raycaster.intersectObjects(targets, false)
      if (hits[0] && hits[0].face) {
        const h = hits[0]
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld)
        if (Math.abs(n.y) > 0.6) best = { d: h.distance, x: h.point.x, y: -h.point.z, z: h.point.y, kind: 'roof', nx: 0, ny: 0 }
        else best = { d: h.distance, x: h.point.x, y: -h.point.z, z: null, kind: 'wall', nx: n.x, ny: -n.z }
      }
      const O = raycaster.ray.origin, D = raycaster.ray.direction // 规格坐标求交：y规格 = -zThree
      for (const [nx, ny, c] of [[1, 0, bb.xmax], [-1, 0, -bb.xmin], [0, 1, bb.ymax], [0, -1, -bb.ymin]]) { // 平面方程 nx·x + ny·y = c（外法线）
        const denom = nx * D.x - ny * D.z
        if (Math.abs(denom) < 1e-8) continue
        const t = (c - (nx * O.x - ny * O.z)) / denom
        if (t <= 0 || (best && t >= best.d)) continue
        const pxw = O.x + D.x * t, pyw = -(O.z + D.z * t), pzw = O.y + D.y * t
        if (pxw < bb.xmin - 0.01 || pxw > bb.xmax + 0.01 || pyw < bb.ymin - 0.01 || pyw > bb.ymax + 0.01) continue
        if (pzw < zb - 0.05 || pzw > zt + 0.35) continue // 仅墙高范围内有效
        best = { d: t, x: pxw, y: pyw, z: null, kind: 'wall', nx, ny }
      }
      if (best && best.kind === 'roof') {
        x = best.x; y = best.y; z = best.z; snapTag = '屋面'
      } else if (best && best.kind === 'wall') { // 立面：贴墙滑动，首次给默认高度，旋转自动朝外
        x = best.x; y = best.y
        z = dragProp.rec.位置[2]
        snapTag = '立面:' + (best.nx > 0 ? '东' : best.nx < 0 ? '西' : best.ny > 0 ? '北' : '南')
        { // 旋转按正面轴换算：上墙件正面朝外，落地件正面朝室内（背靠墙）；无正面轴维持原罗盘角
          const faceOut = best.nx > 0 ? 'E' : best.nx < 0 ? 'W' : best.ny > 0 ? 'N' : 'S'
          const front = genFront(dragProp.rec)
          const mount = front && GEN_WALL_MOUNT.has(genByName(dragProp.rec.类型)?.key)
          const face = mount ? faceOut : { E: 'W', W: 'E', N: 'S', S: 'N' }[faceOut]
          newRot = front ? rotForFacing(front, face) : Math.round((Math.atan2(best.ny, best.nx) * 180) / Math.PI)
        }
        if (dragProp.rec.吸附 !== snapTag) z = fmt(zb + (zt - zb) * 0.55)
      } else { // 地面：水平面 at 墙底标高，限制在建筑周边 3 m 内
        const p = rayOnFloorPlane(e, zb)
        if (!p) return
        x = Math.min(Math.max(p.x, bb.xmin - 3), bb.xmax + 3)
        y = Math.min(Math.max(-p.z, bb.ymin - 3), bb.ymax + 3)
        z = zb
        snapTag = '地面'
      }
    } else {
      const p = rayOnFloorPlane(e, dragProp.rec.位置[2])
      if (!p) return
      const rrect = containerRect(spec2, dragProp.loc)
      const inset = dragProp.loc.level === 'park' ? 0.5 : 0.08
      x = Math.min(Math.max(p.x, rrect.xmin + inset), rrect.xmax - inset)
      y = Math.min(Math.max(-p.z, rrect.ymin + inset), rrect.ymax - inset)
      z = dragProp.rec.位置[2]
      {
        const cc = ypConstrainToSurface(spec2, x, y, z)
        x = cc[0]; y = cc[1]
      }
    }
    dragProp.rec.位置[0] = fmt(x)
    dragProp.rec.位置[1] = fmt(y)
    dragProp.rec.位置[2] = fmt(z)
    if (newRot != null) dragProp.rec.旋转 = fmt(newRot)
    if (snapTag) dragProp.rec.吸附 = snapTag
    setPropWorld(dragProp.rec)
    if (selectHelper && selectedProp && selectedProp.pid === dragProp.rec.id) {
      const fb = propBox(dragProp.rec.id)
      if (fb) { selectHelper.box.copy(fb); selectHelper.updateMatrixWorld(true) }
    }
    markDirty()
    e.stopImmediatePropagation()
  }, true)
  const endPropDrag = () => {
    const was = !!dragProp
    const snapTag = was && dragProp ? dragProp.rec.吸附 : null
    const wasBuilding = was && dragProp && dragProp.loc.level === 'building'
    dragProp = null; dragPropCand = null
    if (!was) return
    renderer.domElement.style.cursor = ''
    suppressDrill = true
    renderPanel()
    toast(wasBuilding && snapTag ? '已吸附到「' + snapTag + '」（已同步 JSON）' : '摆件位置已更新（已同步 JSON）')
  }
  renderer.domElement.addEventListener('pointerup', endPropDrag, true)
  renderer.domElement.addEventListener('pointercancel', endPropDrag, true)

  // 楼层面：按住房间/走廊拖拽移动位置（capture 阶段优先于轨道控制器）
  let dragRoom = null, dragCand = null, roomClickCand = false, dragMoved = false
  const DRAG_PX = 10 // 位移超过该阈值才算拖拽，否则视为点击下钻
  const dragNdc = new THREE.Vector2(), dragPlane = new THREE.Plane(), dragHit = new THREE.Vector3()
  const rayOnFloorPlane = (e, planeY) => {
    const rect = renderer.domElement.getBoundingClientRect()
    dragNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(dragNdc, camera)
    dragPlane.set(new THREE.Vector3(0, 1, 0), -planeY)
    return raycaster.ray.intersectPlane(dragPlane, dragHit) ? dragHit : null
  }
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || focus.level !== 'floor') return
    const sel = pickSel(e.clientX, e.clientY)
    if (!sel || sel.kind !== 'room') return
    const b = specB(window.__venaSpec)[focus.bid]
    const f = floorsOf(b)[focus.fidx]
    const r = f.房间[sel.ridx]
    const g = buildings.find((x) => x.userData.buildingId === focus.bid)
    const roomMeshes = g ? g.userData.roomGroup.children.filter((m) => m.userData.floorIdx === focus.fidx && m.userData.roomIdx === sel.ridx) : []
    const mesh = roomMeshes.find((m) => !m.userData.isFurn)
    if (!mesh) return
    const p = rayOnFloorPlane(e, f.底标高_m + 0.6)
    dragCand = { mesh, roomMeshes, r, f, rooms: f.房间, bb: b.包围盒_m,
      offX: p ? p.x - (r.定位_x_m + r.宽_m / 2) : 0,
      offZ: p ? p.z + (r.定位_y_m + r.深_m / 2) : 0 }
    downX = e.clientX; downY = e.clientY; moved = false; suppressDrill = false
    roomClickCand = true
    e.stopImmediatePropagation()
    e.preventDefault()
  }, true)
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (dragCand && !dragRoom) {
      if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) <= DRAG_PX) return
      pushHistory() // 房间拖拽前快照
      dragRoom = dragCand; dragCand = null; roomClickCand = false
      renderer.domElement.style.cursor = 'grabbing'
    }
    if (!dragRoom) return
    const p = rayOnFloorPlane(e, dragRoom.f.底标高_m + 0.6)
    if (!p) return
    const { r, bb } = dragRoom
    const cx = Math.min(Math.max(p.x - dragRoom.offX, bb.xmin + r.宽_m / 2 + 0.1), bb.xmax - r.宽_m / 2 - 0.1)
    const cy = Math.min(Math.max(-(p.z - dragRoom.offZ), bb.ymin + r.深_m / 2 + 0.1), bb.ymax - r.深_m / 2 - 0.1)
    r.定位_x_m = fmt(cx - r.宽_m / 2)
    r.定位_y_m = fmt(cy - r.深_m / 2)
    dragMoved = true
    const parts = roomGeoms(dragRoom.f, r, dragRoom.rooms)
    for (const m of dragRoom.roomMeshes) {
      const src = m.userData.part === 'roomFloor' ? parts.floor : m.userData.part === 'roomWall' ? parts.wall : m.userData.part === 'roomCeil' ? parts.ceil : m.userData.isFurn === 'frame' ? parts.frame : parts.leaf
      m.geometry.dispose()
      m.geometry = mergeGeoms(src)
    }
    if (selectHelper) { selectHelper.box.setFromObject(dragRoom.mesh); selectHelper.updateMatrixWorld(true) }
    markDirty()
    e.stopImmediatePropagation()
  }, true)
  const endRoomDrag = () => {
    const wasDrag = !!dragRoom
    dragRoom = null; dragCand = null
    if (!wasDrag) return
    renderer.domElement.style.cursor = ''
    suppressDrill = true
    if (dragMoved) toast('房间位置已更新（已同步 JSON）')
    dragMoved = false
  }
  renderer.domElement.addEventListener('pointerup', endRoomDrag, true)
  renderer.domElement.addEventListener('pointercancel', endRoomDrag, true)

  // 工具栏
  const acceptSpec = { types: [{ description: '园区规格 JSON / GLB', accept: { 'application/json': ['.json'], 'model/gltf-binary': ['.glb'] } }] }
  const loadFromFile = async (f) => {
    if (!f) return
    try {
      const r = await loadSpecFromFile(f)
      if (r.glbProp) { await importGLBProp(r.glbProp.buf, r.glbProp.name); return } // 外部 GLB → 导入为当前层级摆件
      await rebuild(r.spec, f.name, r); clearDirty()
    } catch (err) { alert(err.message) }
  }
  // 打开：优先系统文件选择器（拿到句柄，后续可直接覆盖保存）
  async function openViaPicker() {
    if (!window.showOpenFilePicker) { $('file').click(); return }
    try {
      const [h] = await window.showOpenFilePicker(acceptSpec)
      const f = await h.getFile()
      const r = await loadSpecFromFile(f)
      if (r.glbProp) { await importGLBProp(r.glbProp.buf, r.glbProp.name); return } // 外部 GLB → 导入为摆件（不覆盖保存句柄）
      await rebuild(r.spec, f.name, r)
      fileHandle = h
      clearDirty()
      toast('已打开（可直接保存覆盖）：' + f.name)
    } catch (e) {
      if (e && e.name === 'AbortError') return
      // 系统选择器在当前环境不可用（嵌入页面/权限限制等），自动回退普通文件输入框，保证总能打开
      console.warn('[渲染器] 系统选择器打开失败，回退普通方式：', e && e.name, e && e.message)
      window.__lastOpenError = (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e))
      toast('系统选择器不可用（' + (e && e.name || 'Error') + '），已改用普通打开方式')
      $('file').click()
    }
  }
  // ---- 服务端回写（/api/yp-spec）：浏览器里改完 → 存成 JSON，代理下一版直接读它 ----
  function fmtSavedAt(iso) {
    const d = iso ? new Date(iso) : new Date()
    const p = (n) => String(n).padStart(2, '0')
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
  }
  // 这份用户修改能不能盖在当前构建上：没绑构建 / 当前没有构建指纹 / 指纹一致
  function userSpecUsable(u) { return !!u && (!u.baseHash || !ypBaseHash || u.baseHash === ypBaseHash) }
  async function fetchUserSpec() {
    if (!/^https?:/.test(location.protocol)) return null // file:// 双击打开时没有服务端
    try {
      const r = await fetch('/api/yp-spec', { cache: 'no-store' })
      if (r.status === 204 || !r.ok) return null // 204 = 还没存过
      const j = await r.json()
      return j && j.spec && j.spec.园区 ? j : null
    } catch (e) { console.warn('[用户修改] 读取失败：', e && e.message); return null }
  }
  async function loadEmbeddedOrUser(embedded) {
    const u = await fetchUserSpec()
    if (userSpecUsable(u)) {
      ypSpecOrigin = 'server'; ypSavedAt = u.savedAt
      await rebuild(u.spec, '用户修改 @ ' + fmtSavedAt(u.savedAt))
      toast('已载入服务器上的用户修改（' + fmtSavedAt(u.savedAt) + '）')
      return
    }
    await rebuild(embedded, '内嵌规格')
    if (u) {
      console.warn('[用户修改] 基于旧构建（' + (u.baseHash || '无') + ' ≠ ' + (ypBaseHash || '无') + '），已忽略')
      toast('服务器上有一份基于旧构建的修改（' + fmtSavedAt(u.savedAt) + '），已忽略；要合并请告诉代理')
    }
  }
  async function saveToServer() {
    if (!window.__venaSpec) { toast('请先加载模型'); return }
    if (!/^https?:/.test(location.protocol)) { toast('本地打开（file://）连不上服务器，请用「另存为…」'); return }
    const btn = $('btn-sync')
    if (btn) btn.classList.add('busy')
    try {
      const baseHash = ypSpecOrigin === 'file' ? '' : ypBaseHash
      const r = await fetch('/api/yp-spec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseHash, spec: window.__venaSpec }),
      })
      if (!r.ok) throw new Error('HTTP ' + r.status + '：' + (await r.text()).slice(0, 160))
      const j = await r.json()
      ypSavedAt = j.savedAt
      clearDirty()
      $('src').textContent = '用户修改 @ ' + fmtSavedAt(j.savedAt) + '（已存服务器）'
      toast('☁ 已存回服务器（' + (j.savedAtLocal || fmtSavedAt(j.savedAt)) + '）· ' + (j.bytes / 1024).toFixed(0) + ' KB · 代理可直接读取')
    } catch (e) {
      alert('存回服务器失败：' + ((e && e.message) || e) + '\n可先用「另存为…」把 JSON 存到本地再发给代理。')
    } finally { if (btn) btn.classList.remove('busy') }
  }
  // 保存：直接覆盖原文件（需要经选择器/拖入获得的句柄与写权限）
  async function saveToOriginal() {
    if (!window.__venaSpec) return
    if (!fileHandle) { toast('当前文件未经系统选择器打开，无法直接覆盖——请用「另存为…」'); return }
    try {
      if (await fileHandle.queryPermission({ mode: 'readwrite' }) !== 'granted'
          && await fileHandle.requestPermission({ mode: 'readwrite' }) !== 'granted') {
        toast('没有该文件的写入权限'); return
      }
      const w = await fileHandle.createWritable()
      await w.write(JSON.stringify(window.__venaSpec, null, 1))
      await w.close()
      clearDirty()
      toast('已保存（覆盖原文件）：' + currentSource)
    } catch (e) { alert('保存失败：' + (e && e.message ? e.message : e)) }
  }
  // 另存为：系统保存对话框；不支持则回退为下载
  async function saveAs() {
    if (!window.__venaSpec) return
    const json = JSON.stringify(window.__venaSpec, null, 1)
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: '维纳乐园_园区规格_修改.json', ...acceptSpec })
        const w = await h.createWritable()
        await w.write(json)
        await w.close()
        clearDirty()
        toast('已另存到所选位置')
        return
      } catch (e) { if (e && e.name === 'AbortError') return }
    }
    const blob = new Blob([json], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = '维纳乐园_园区规格_修改.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    clearDirty()
  }
  // 陈设清单导出（BIM 化）：复用 tools/schedule.mjs 的同构逻辑，纯读规格 JSON
  function exportSchedule() {
    const SE = window.ScheduleExport
    if (!SE) { toast('清单模块未内嵌：请用 node viewer/build.mjs 重新构建'); return }
    const spec = window.__venaSpec
    if (!spec) { toast('请先载入园区规格 JSON'); return }
    // 单价表来自素材注册表（asset_registry.单价表.单价），与 CLI 同源
    if (SE.setPrices && ASSET_REG && ASSET_REG['单价表']) SE.setPrices(ASSET_REG['单价表']['单价'])
    const sched = SE.buildSchedule(spec)
    const files = SE.buildAllCSV(sched)
    Object.entries(files).forEach(([name, text], i) => {
      setTimeout(() => {
        const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }) // BOM：Excel 不乱码
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      }, i * 350) // 错开，避免浏览器把连续下载当弹窗拦截
    })
    const S = sched.汇总
    toast(`清单已导出：${S.房间数} 间 · ${S.摆件总数} 件 · 造价 ${(S.造价低 / 10000).toFixed(1)}~${(S.造价高 / 10000).toFixed(1)} 万元`)
  }
  if ($('btn-sheet')) $('btn-sheet').addEventListener('click', exportSchedule)
  // 陈设体检：复用 tools/audit.mjs 的同构逻辑（尺寸取自规则库，朝向表取自引擎）
  function runAuditExport() {
    const AT = window.AuditTool
    if (!AT) { toast('体检模块未内嵌：请用 node viewer/build.mjs 重新构建'); return }
    const spec = window.__venaSpec
    if (!spec) { toast('请先载入园区规格 JSON'); return }
    const sizes = FURNISH_RULES && FURNISH_RULES['家具尺寸'] ? FURNISH_RULES['家具尺寸']['尺寸'] : {}
    AT.setSizes(sizes)
    const res = AT.auditSpec(spec)
    const rows = res.issues.slice().sort((a, b) => ({ 高: 3, 中: 2, 低: 1 }[b.严重度] - { 高: 3, 中: 2, 低: 1 }[a.严重度]))
    const csv = '\ufeff' + AT.toCSV(rows, AT.AUDIT_COLUMNS) // BOM：Excel 不乱码
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = '04-陈设体检.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    const hi = rows.filter(r => r.严重度 === '高').length, mid = rows.filter(r => r.严重度 === '中').length
    toast(`体检完成：${rows.length} 条（高 ${hi} · 中 ${mid}）· ${res.stat.房间} 间 / ${res.stat.摆件} 件`)
  }
  if ($('btn-check')) $('btn-check').addEventListener('click', runSelfCheck)
  if ($('btn-audit')) $('btn-audit').addEventListener('click', runAuditExport)


  $('btn-open').addEventListener('click', openViaPicker)
  $('btn-glb').addEventListener('click', () => exportGLB(true))
  $('file').addEventListener('change', async (e) => {
    fileHandle = null // 经普通 input 打开，无句柄
    await loadFromFile(e.target.files[0]); e.target.value = ''
  })
  const dz = $('dropzone')
  window.addEventListener('dragover', (e) => { e.preventDefault(); dz.style.display = 'flex' })
  window.addEventListener('dragleave', (e) => { if (e.relatedTarget == null) dz.style.display = 'none' })
  window.addEventListener('drop', async (e) => {
    e.preventDefault(); dz.style.display = 'none'
    // 优先取文件系统句柄（可覆盖保存），失败回退普通 File
    try {
      const item = e.dataTransfer.items && e.dataTransfer.items[0]
      if (item && item.getAsFileSystemHandle) {
        const h = await item.getAsFileSystemHandle()
        if (h && h.kind === 'file') {
          const f = await h.getFile()
          const r = await loadSpecFromFile(f)
          if (r.glbProp) { await importGLBProp(r.glbProp.buf, r.glbProp.name); return }
          await rebuild(r.spec, f.name, r)
          fileHandle = h
          clearDirty()
          toast('已打开（可直接保存覆盖）：' + f.name)
          return
        }
      }
    } catch (err) { /* 回退 */ }
    fileHandle = null
    await loadFromFile(e.dataTransfer.files[0])
  })
  $('btn-demo').addEventListener('click', async () => {
    if (!window.__venaEmbedded) return
    fileHandle = null
    await rebuild(window.__venaEmbedded, '内嵌示例 JSON'); clearDirty()
  })
  $('btn-save').addEventListener('click', saveToOriginal)
  $('btn-export').addEventListener('click', saveAs)
  $('btn-sync').addEventListener('click', saveToServer)
  // 面板委托：任意参数控件 change → 写回 JSON 并重建；导航/增删走 click
  $('info-body').addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.kind) applyPanelEdit(e.target) })
  $('info-body').addEventListener('click', (e) => {
    const k = e.target.dataset && e.target.dataset.kind
    if (k && k !== 'num' && k !== 'op' && !['fltext', 'flnum', 'rmtext', 'rmnum', 'rmsel', 'matsel', 'roofsel', 'axis', 'floors', 'proptext', 'propnum', 'propcolor', 'propgen', 'propaddsel', 'propcmdin'].includes(k)) applyPanelEdit(e.target)
  })
  $('info-body').addEventListener('keydown', (e) => { // 自然语言控制台回车即生成
    if (e.target && e.target.id === 'prop-cmd' && e.key === 'Enter') { e.preventDefault(); applyPanelEdit({ dataset: { kind: 'propcmd' } }) }
  })
  $('chk-labels').addEventListener('change', () => { if (window.__venaLabels) window.__venaLabels.visible = focus.level === 'park' && $('chk-labels').checked })
  $('btn-reset').addEventListener('click', () => { if (ypState) fitScene(); else orbit.home() })
  // 炸散开关：只在建筑级可用；点楼层/返回会自动合拢
  $('btn-struct').addEventListener('click', () => {
    STRUCT_VIEW.on = !STRUCT_VIEW.on
    applyStructView()
    toast(STRUCT_VIEW.on ? '结构件已显示' : '结构件已隐藏')
  })
  $('btn-teardown').addEventListener('click', () => {
    STRUCT_VIEW.teardown = !STRUCT_VIEW.teardown
    if (STRUCT_VIEW.teardown && !STRUCT_VIEW.on) { STRUCT_VIEW.on = true }
    applyStructView()
    toast(STRUCT_VIEW.teardown ? '改造视角：绿=可拆 · 红=承重' : '恢复正常材质')
  })
  $('btn-section').addEventListener('click', () => {
    if (SECTION.on) { SECTION.on = false; applySection(); $('info').style.display = 'none' }
    else { SECTION.on = true; sectionBounds(); applySection(); openSectionPanel() }
    toast(SECTION.on ? '✂ 剖切已开启：拖滑块移动切面' : '剖切已关闭')
  })
  $('btn-explode').addEventListener('click', () => {
    if (focus.level !== 'building' || !focus.bid) { toast('请先进入某个楼栋，再用「炸散」'); return }
    const st = explodeState
    setExplode(focus.bid, !(st.bid === focus.bid && st.target === 1))
    toast(st.bid === focus.bid && st.target === 1 ? '🧨 已炸散：点某层楼板进入该层' : '已合拢')
  })
  // 图层面板是动态渲染的 → 用事件委托
  document.addEventListener('change', (e) => {
    const id = e.target && e.target.id
    if (id && YP_LAYERS.some(([, lid]) => lid === id)) syncYpLayers()
  })
  if ($('btn-fx')) $('btn-fx').addEventListener('click', () => {
    setFxEnabled(!fxEnabled)
    toast(fxEnabled ? '✨ 画质开启：环境光 + 接触阴影' + (nightMode ? ' + 辉光' : '') : '✨ 画质关闭：退回直渲（老机器/对比用）')
  })
  $('btn-night').addEventListener('click', () => { // 夜景模式：熄日光、点灯具真光源
    setNightMode(!nightMode)
    const btn = $('btn-night')
    btn.textContent = nightMode ? '☀ 日间' : '🌙 夜景'
    btn.classList.toggle('on', nightMode)
    toast(nightMode ? '🌙 夜景模式：灯具真光源已点亮（下钻楼栋/楼层点亮对应灯具）' : '☀ 已切回日间模式')
  })
  $('btn-undo').addEventListener('click', undoHist)
  $('btn-redo').addEventListener('click', redoHist)
  window.addEventListener('keydown', (e) => { // Ctrl/⌘+Z 撤销，+Shift 或 Ctrl+Y 重做（输入框内不拦截）
    const t = e.target
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    const k = (e.key || '').toLowerCase()
    if (k === 'z' && e.shiftKey) { e.preventDefault(); redoHist() }
    else if (k === 'z') { e.preventDefault(); undoHist() }
    else if (k === 'y') { e.preventDefault(); redoHist() }
  })
  updateHistButtons()

  // 渲染循环
  renderer.setAnimationLoop(() => { if (walk.active) walkUpdate(1 / 60); renderFrame() })

  const prewarmMs = prewarmPipeline()
  const bootMs = Math.round(performance.now() - T0)
  console.log(`[渲染器] 启动完成 ${bootMs} ms（含库初始化；后处理预编译 ${prewarmMs} ms）`)
  window.__venaRailRanges = ypRailRanges
  window.__venaRailingGroups = ypRailingGroups
  window.__vena = {
    get scene() { return scene }, get camera() { return camera }, get renderer() { return renderer },
    spec: () => window.__venaSpec,
    // HD 素材包调试探针：看一眼各材质是否已换上高清贴图（不依赖场景是否载入）
    hd: () => applyHDPack(),
    hdState: () => Object.fromEntries(['light', 'roof', 'asphalt', 'grass'].map((k) => {
      const m = MATS && MATS[k]
      const img = m && m.map && m.map.image
      return [k, { map: !!(m && m.map), w: img ? (img.naturalWidth || img.width) : 0 }]
    })),
    setView: (pos, tgt) => orbit.flyTo(pos, tgt),
    home: () => orbit.home(),
    pickAt: (x, y) => pickSel(x, y), // 测试钩子：拾取判别（不改焦点）
    ypState: () => ypState, // 测试钩子：砚坪乐构件对象表（合并后的网格 + 逻辑对象）
    exportGLB: (dl) => exportGLB(!!dl), // 测试钩子：导出 GLB（可在自动化里断言内容）
    setAutoExplode: (v) => { autoExplode = !!v }, // 测试钩子：回归采集关闭自动炸散
    explodeState: () => ({ bid: explodeState.bid, k: explodeState.k, target: explodeState.target, floors: explodeState.floors.length, shell: explodeState.shell.length, props: explodeState.props.length }),
    fitScene: () => fitScene(),
    section: (v) => { Object.assign(SECTION, v); if (v && v.pos != null) SECTION.init = true; if (SECTION.on) { sectionBounds(); applySection() } return { ...SECTION } }, // 测试钩子：剖切（显式给 pos 时不自动居中）
    enterFocus: (sel) => enterFocus(sel), // 测试钩子：直接按拾取结果进焦点
    clickAt: (x, y) => { const sel = pickSel(x, y); if (sel) enterFocus(sel); return sel }, // 测试钩子：拾取并下钻
    focusTo: (sel) => { // 测试钩子：确定性导航（回归截图用）{level:'park'|'building'|'floor'|'room', bid?, fidx?, ridx?}
      if (!sel || sel.level === 'park') { exitFocus('park'); return }
      if (sel.level === 'building') { enterFocus({ kind: 'building', id: sel.bid }); return }
      enterFocus({ kind: 'building', id: sel.bid })
      enterFocus({ kind: 'floor', fidx: sel.fidx || 0 })
      if (sel.level === 'floor') return
      enterFocus({ kind: 'room', fidx: sel.fidx || 0, ridx: sel.ridx ?? 0 })
    },
    select: (id) => setSelected(id),
    loadFile: (f) => loadFromFile(f), // 测试钩子：模拟手动上传
    get walk() { return walk }, // 调试钩子：室内漫游状态
    walkUpdate, // 调试钩子：手动驱动漫游步进
    get dbg() { return { focus, downX, downY, moved, dragRoom: !!dragRoom, dragCand: !!dragCand, roomClickCand, dragProp: !!dragProp } }, // 调试钩子：点击/拖拽判别状态
    exportGLB, // 测试钩子：传 false 返回 ArrayBuffer 不触发下载
    undo: undoHist, redo: redoHist, pushHistory, // 测试钩子：撤销重做
    instInfo: () => ({ groups: instGroups.size, instancedProps: [...propInst.values()].filter((v) => v.inst).length, meshes: propMeshes.length }), // 实例化诊断
    runPropCommand: (text, loc) => { // 测试钩子：完整流程（含重建），返回 Promise<number>
      const n = runPropCommand(text, loc || currentLoc())
      if (n > 0) { markDirty(); return rebuild(window.__venaSpec, currentSource).then(() => { applyFocus(false); return n }) }
      return Promise.resolve(n)
    },
    propLoc: () => currentLoc(),
    rotForFacing, genFront, GEN_FRONT, // 测试钩子：正面轴换算
    get selectedProp() { return selectedProp },
    propCount: (loc) => propsOf(window.__venaSpec, loc || currentLoc()).length,
    furnish: (style) => runFurnish(style || 'minimal'), // 测试钩子：一键陈设，返回 Promise<件数>
    get furnishRules() { return FURNISH_RULES }, // 调试钩子：内嵌规则
    setNight: (on) => setNightMode(on), // 测试钩子：夜景模式
    renderFrame, // 测试钩子：唯一出图入口（回归采集必须用，否则拍不到后处理）
    setFX: (on) => setFxEnabled(on), // 测试钩子：画质链路开关
    fxTune: (o, redraw) => { // 调试钩子：分项调参（env/hemi/sun/exposure/gtao/bloom），供目检对比，不改代码
      if (!o) return
      if (o.env !== undefined && scene.environment) scene.environmentIntensity = o.env
      if (o.hemi !== undefined && curHemi) curHemi.intensity = o.hemi
      if (o.sun !== undefined && curSun) curSun.intensity = o.sun
      if (o.exposure !== undefined) renderer.toneMappingExposure = o.exposure
      if (o.ceil !== undefined) applyCeilEmissive(o.ceil) // 吊顶自发光（夜景光比主旋钮之一）
      if (o.gtao !== undefined && gtaoPass) gtaoPass.enabled = !!o.gtao
      if (o.gtaoIntensity !== undefined && gtaoPass) gtaoPass.blendIntensity = o.gtaoIntensity
      if (o.bloom !== undefined && bloomPass) {
        bloomPass.enabled = !!o.bloom
        if (!o.bloom && o.bloomClamp === undefined && bloomClampPass) bloomClampPass.enabled = false // 关 bloom 时别留着裸钳位改画面
      }
      if (o.bloomStrength !== undefined && bloomPass) bloomPass.strength = o.bloomStrength
      if (o.bloomThreshold !== undefined && bloomPass) bloomPass.threshold = o.bloomThreshold
      if (o.bloomRadius !== undefined && bloomPass) bloomPass.radius = o.bloomRadius
      if (o.bloomCombine !== undefined && combinePass) BLOOM_COMBINE = o.bloomCombine
      if (o.bloomClamp !== undefined && bloomClampPass) {
        bloomClampPass.uniforms.maxV.value = o.bloomClamp
        bloomClampPass.enabled = true // 手动调钳位时确保 pass 在链上
      }
      if (redraw !== false) renderFrame()
    },
    fxDebug: () => ({ passes: composer ? composer.passes.map(p => ({ n: p.name || p.constructor.name, e: p.enabled })) : [],
      bloomComposer: !!bloomComposer, combine: !!combinePass,
      strength: combinePass ? combinePass.uniforms.strength.value : null,
      hasTex: !!(combinePass && combinePass.uniforms.bloomTexture.value),
      texSize: (bloomComposer && bloomComposer.readBuffer) ? [bloomComposer.readBuffer.width, bloomComposer.readBuffer.height] : null }),
    fxInfo: () => ({ composer: !!composer, gtao: !!(gtaoPass && gtaoPass.enabled), bloom: !!(bloomPass && bloomPass.enabled), clamp: bloomClampPass ? bloomClampPass.uniforms.maxV.value : null, env: !!scene.environment, intensity: scene.environmentIntensity, enabled: fxEnabled }), // 调试钩子：画质诊断
    get night() { return nightMode },
    lampInfo: () => ({ total: lampLights.length, visible: lampLights.filter((l) => l.visible).length }), // 灯具真光源诊断
    get assetReg() { return ASSET_REG }, // 调试钩子：素材注册表
    proceduralTexture, texCacheSize: () => procTexCache.size, // 测试钩子：程序化纹理器
    applyLightPreset, // 测试钩子：日光预设（色温→太阳色）
    bootMs,
  }
}

/* ---------------- 围栏删除（平台面板里的子构件） ----------------
 * 逻辑：围栏是平台/楼梯的子构件，点在 3D 里选中平台 → 面板列出该平台的围栏组 → 逐组删除。
 * 删除只改内存里的 spec 并重建；要让代理那边也生效，按“存回服务器”。
 */
function ypRailDelete(id, silent) {
  const spec = window.__venaSpec
  if (!spec || !id) return false
  const C = spec.园区 && spec.园区['园区构件']
  if (!C) return false
  const set = new Set(C['围栏删除'] || [])
  if (set.has(id)) return false
  set.add(id)
  C['围栏删除'] = [...set].sort()
  if (!silent && typeof rebuild === 'function') rebuild(spec, '删除围栏 ' + id)
  return true
}
function ypRailTrackPicks() {
  const el = window.__vena && window.__vena.renderer && window.__vena.renderer.domElement
  if (!el || el.__railPickTracked) return
  el.__railPickTracked = true
  el.addEventListener('pointerdown', (ev) => {
    window.__ypLastCompPick = { x: ev.clientX, y: ev.clientY, t: Date.now() }
  }, true)
}
function ypRailBindPanel() {
  const body = document.getElementById('info-body')
  if (!body || body.__railBound) return
  body.__railBound = true
  body.addEventListener('click', (ev) => {
    const undoBtn = ev.target && ev.target.closest && ev.target.closest('.op-rail-undo')
    if (undoBtn) {
      const uid = undoBtn.getAttribute('data-railid')
      const spec = window.__venaSpec
      const C = spec.园区 && spec.园区['园区构件']
      if (C && uid) {
        C['围栏删除'] = (C['围栏删除'] || []).filter((x) => x !== uid)
        const objs = (window.__vena.ypState() || {}).objects || []
        const idx = objs.findIndex((o) => o.kind === '平台' && o.id === (window.__venaRailingGroups || []).find((g) => g.id === uid)?.平台)
        if (typeof rebuild === 'function') rebuild(spec, '恢复围栏 ' + uid)
        reopenForUndo(uid)
      }
      ev.preventDefault(); ev.stopPropagation()
      return
    }
    const btn = ev.target && ev.target.closest && ev.target.closest('.op-rail-del, .op-rail-edge')
    if (!btn) return
    ev.preventDefault(); ev.stopPropagation()
    const id = btn.getAttribute('data-railid')
    const edge = btn.getAttribute('data-edge')
    const pid = btn.getAttribute('data-pid')
    const reopenForUndo = (uid2) => {
      const rows = ((window.__venaSpec.园区['园区构件'] || {})['围栏编号']) || []
      const host = (rows.find((r) => r['编号'] === uid2) || {})['宿主']
      reopen(host)
    }
    // 重建是异步的：用最近一次点选平台的屏幕坐标再点一次（等效于用户重新点平台）
    const reopenByCoords = () => {
      let tries = 0
      const tick = () => {
        const last = window.__ypLastCompPick
        if (last) {
          try { window.__vena.clickAt(last.x, last.y) } catch (e) {}
          return
        }
        if (++tries > 20) return
        setTimeout(tick, 200)
      }
      setTimeout(tick, 350)
    }
    // 重建是异步的：等 ypState 里出现该平台后，直接把 focus 指回它并重绘面板
    const reopen = (pid2) => {
      if (!pid2) return
      let tries = 0
      const tick = () => {
        try {
          const st = (window.__vena && window.__vena.ypState && window.__vena.ypState()) || {}
          const objs = st.objects || []
          const idx = objs.findIndex((x) => x.kind === '平台' && x.id === pid2)
          if (idx >= 0) {
            // 先重算一次面板（删除后的列表），再补一次坐标点选兜底
            try {
              focus = { level: 'comp', compIdx: idx }
              renderPanel()
            } catch (e1) { /* 面板重绘失败时再靠点选 */ }
            try {
              const last = window.__ypLastCompPick
              if (last) window.__vena.clickAt(last.x, last.y)
            } catch (e2) {}
            return
          }
        } catch (e) { /* 重建中，稍后再试 */ }
        if (++tries > 25) return
        setTimeout(tick, 200)
      }
      setTimeout(tick, 250)
    }
    if (id) {
      // 宿主要在删除前取：删除后 railingGroups 会重建，被删的组就不在里面了
      const g = (window.__venaRailingGroups || []).find((x) => x.id === id)
      const hostPid = g ? g['平台'] : null
      if (ypRailDelete(id)) reopen(hostPid)
    } else if (edge && pid) {
      const list = (window.__venaRailingGroups || []).filter((g) => g['平台'] === pid && String(g['边']) === String(edge))
      let n = 0
      for (const g of list) if (ypRailDelete(g.id, true)) n++
      if (typeof rebuild === 'function') rebuild(window.__venaSpec, '删除第 ' + edge + ' 边围栏 ' + n + ' 组')
      reopen(pid)
    }
  }, true)
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { boot(); setTimeout(() => { ypRailTrackPicks(); ypRailBindPanel() }, 1200) })
} else {
  boot()
  setTimeout(() => { ypRailTrackPicks(); ypRailBindPanel() }, 1200)
}
})()
