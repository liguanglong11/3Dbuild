import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// 陈设清单导出（BIM 化第一步）：规格 JSON → 房间面积表 / 陈设清单 / 类型汇总（CSV）
// 同构设计：node 下可直接跑 CLI，浏览器侧可被 build.mjs 内联后调用（与 furnish_engine.mjs 同形态）。
// 铁律：只读规格 JSON，不写回、不依赖渲染器、零第三方依赖、零联网。
//
// 用法(node)：
//   node tools/schedule.mjs 维纳乐园_园区规格.json                 # 输出到 导出/
//   node tools/schedule.mjs 维纳乐园_园区规格.json --out /tmp/x    # 指定目录
//   node tools/schedule.mjs 维纳乐园_园区规格.json --stdout        # 打到 stdout（调试/断言）
//
// 字段来源（全部来自规格 JSON，不做推断）：
//   房间：名称/类型/功能/宽_m/深_m/空间材质{地面,墙面,吊顶}（空间材质缺省记为「默认半透明壳」）
//   摆件：名称/类型/颜色/材质覆盖{纹理id,粗糙度}；园区级摆件（园区.摆件）单列
//   面积：宽_m × 深_m（矩形房型；非矩形房型尚无数据支持，出现时按外接矩形记并标 ⚠）

// 单价表由外部注入（node 读 asset_registry.单价表，浏览器同样从内嵌注册表取）
let PRICES = {}
function setPrices(p) { PRICES = p || {} }
const priceOf = (t) => { const v = PRICES[t]; return (v && v[0] >= 0) ? v : [0, 0] }

/** 取「纹理id」或「颜色」的可读标签 */
function surfLabel(def) {
  if (!def) return '默认半透明壳'
  const tex = def['纹理id']
  if (tex) return tex
  return def['颜色'] || '—'
}

/** 规格 JSON → 清单数据结构 */
function buildSchedule(spec) {
  const park = (spec && spec['园区']) || {}
  const buildings = park['建筑'] || {}
  const rooms = []
  const lines = []
  const typeCount = new Map()

  const bidList = Object.keys(buildings)
  for (const bid of bidList) {
    const b = buildings[bid] || {}
    const floors = b['楼层'] || []
    floors.forEach((f, fi) => {
      const fname = f['名称'] || String(fi + 1) + '层'
      for (const r of f['房间'] || []) {
        const w = Number(r['宽_m']) || 0
        const d = Number(r['深_m']) || 0
        const area = Math.round(w * d * 100) / 100
        const surf = r['空间材质'] || null
        const props = r['摆件'] || []
        rooms.push({
          建筑: bid,
          楼层: fname,
          房间: r['名称'] || '',
          类型: r['类型'] || '',
          功能: r['功能'] || '',
          宽_m: w,
          深_m: d,
          面积_m2: area,
          地面: surfLabel(surf && surf['地面']),
          墙面: surfLabel(surf && surf['墙面']),
          吊顶: surfLabel(surf && surf['吊顶']),
          摆件数: props.length,
        })
        // 房间内按「类型」聚合，颜色取首个出现的（同一房间同类型通常同色）
        const byType = new Map()
        for (const p of props) {
          const t = p['类型'] || '未分类'
          const e = byType.get(t) || { n: 0, color: p['颜色'] || '', mat: (p['材质覆盖'] && p['材质覆盖']['纹理id']) || '' }
          e.n++
          if (!e.color && p['颜色']) e.color = p['颜色']
          if (!e.mat && p['材质覆盖'] && p['材质覆盖']['纹理id']) e.mat = p['材质覆盖']['纹理id']
          byType.set(t, e)
          typeCount.set(t, (typeCount.get(t) || 0) + 1)
        }
        for (const [t, e] of byType) {
          const [pl, ph] = priceOf(t)
          lines.push({
            建筑: bid, 楼层: fname, 房间: r['名称'] || '', 类型: t, 数量: e.n, 颜色: e.color || '—', 材质: e.mat || '—',
            单价低: pl, 单价高: ph, 金额低: pl * e.n, 金额高: ph * e.n,
          })
        }
      }
    })
  }

  // 结构构件（规格 建筑.结构，由 新项目/tools/merge_structure.py 从图纸构件清单并入）：
  // 出量口径——柱按根数+体积、梁按根数+体积、墙按面积+体积、楼板按面积+体积。
  const structRows = []
  for (const [bid, bld] of Object.entries((park['建筑'] || {}))) {
    const st = bld && bld['结构']
    if (!st) continue
    const r3 = (n) => Math.round(n * 1000) / 1000
    for (const c of st['柱'] || []) {
      const w = (c['截面_m'] || [0.4, 0.4])[0], d = (c['截面_m'] || [0.4, 0.4])[1]
      const h = (c['顶标高_m'] || 0) - (c['底标高_m'] || 0)
      structRows.push({
        类型: '柱', id: c.id || '', 建筑: bid, 楼层: c['楼层'] ?? '',
        规格: `${w}×${d}`, 长度_m: r3(h), 面积_m2: r3(w * d), 体积_m3: r3(w * d * h),
        承重: c['承重'] ? '是' : '否', 可拆: c['可拆'] ? '是' : '否', 说明: `${c['排'] ? '排 ' + c['排'] : ''}`,
      })
    }
    for (const bm of st['梁'] || []) {
      const L = Math.hypot((bm['x2_m'] || 0) - (bm['x1_m'] || 0), (bm['y2_m'] || 0) - (bm['y1_m'] || 0))
      const w = bm['宽_m'] || 0.3, h = (bm['顶标高_m'] || 0) - (bm['底标高_m'] || 0)
      structRows.push({
        类型: '梁', id: bm.id || '', 建筑: bid, 楼层: bm['楼层'] ?? '',
        规格: `${w}×${h}`, 长度_m: r3(L), 面积_m2: r3(w * h), 体积_m3: r3(L * w * h),
        承重: '是', 可拆: '否', 说明: bm['形式'] || '',
      })
    }
    for (const w2 of st['墙'] || []) {
      const L = Math.hypot((w2['x2_m'] || 0) - (w2['x1_m'] || 0), (w2['y2_m'] || 0) - (w2['y1_m'] || 0))
      const t = w2['厚_m'] || 0.24, h = (w2['顶标高_m'] || 0) - (w2['底标高_m'] || 0)
      structRows.push({
        类型: '墙', id: w2.id || '', 建筑: bid, 楼层: w2['楼层'] ?? '',
        规格: `厚 ${t}`, 长度_m: r3(L), 面积_m2: r3(L * h), 体积_m3: r3(L * t * h),
        承重: w2['承重'] ? '是' : '否', 可拆: w2['可拆'] ? '是' : '否', 说明: w2['立面'] || '',
      })
    }
    for (const sl of st['楼板'] || []) {
      const poly = sl['多边形_m'] || []
      let area = 0
      for (let i = 0; i < poly.length; i++) { const a = poly[i], b2 = poly[(i + 1) % poly.length]; area += a[0] * b2[1] - b2[0] * a[1] }
      area = Math.abs(area) / 2
      const th = sl['厚_m'] || ((sl['顶标高_m'] || 0) - (sl['底标高_m'] || 0))
      structRows.push({
        类型: '楼板', id: sl.id || '', 建筑: bid, 楼层: '',
        规格: `厚 ${r3(th)}`, 长度_m: '', 面积_m2: r3(area), 体积_m3: r3(area * th),
        承重: sl['承重'] ? '是' : '否', 可拆: sl['可拆'] ? '是' : '否', 说明: `标高 ${sl['底标高_m']}–${sl['顶标高_m']}`,
      })
    }
  }

  // 门窗洞口（规格 门窗.记录，含 merge_structure 回填的 过梁/墙编号/跨数/面积）
  const openingRows = (spec['门窗'] && Array.isArray(spec['门窗']['记录']) ? spec['门窗']['记录'] : []).map((r) => ({
    建筑: r['建筑'] || '', 立面: r['立面'] || '', 楼层: r['楼层'] || '',
    洞口编号: r['洞口编号'] || '', 构件: r['构件'] || '', 类型: r['类型'] || '',
    洞口形式: r['洞口形式'] || '', 宽_m: r['洞口宽_m'], 高_m: r['洞口高_m'],
    底标高_m: r['洞口底相对道路标高_m'], 面积_m2: r['面积_m2'] || '',
    过梁: r['过梁'] === true ? '有' : r['过梁'] === false ? '无' : '',
    墙编号: r['墙编号'] || '', 跨数: r['跨数'] ?? '',
  }))

  // 园区级摆件（路灯等）：不属于任何房间，单独统计
  const outdoor = new Map()
  for (const p of park['摆件'] || []) {
    const t = p['类型'] || '未分类'
    outdoor.set(t, (outdoor.get(t) || 0) + 1)
  }

  const sessionCount = rooms.reduce((s, r) => s + r['摆件数'], 0)
  const outdoorCount = (park['摆件'] || []).length
  const totalProps = sessionCount + outdoorCount
  const pct = (n) => (totalProps ? Math.round((n / totalProps) * 1000) / 10 + '%' : '0%')
  const byType = [...typeCount.entries()]
    .map(([类型, 数量]) => { const [pl, ph] = priceOf(类型); return { 类型, 数量, 占比: pct(数量), 金额低: pl * 数量, 金额高: ph * 数量 } })
    .sort((a, b) => b.数量 - a.数量)
  const outdoorRows = [...outdoor.entries()]
    .map(([类型, 数量]) => ({ 类型: 类型 + '（园区级）', 数量, 占比: pct(数量) }))
    .sort((a, b) => b.数量 - a.数量)

  // 造价汇总：按 建筑×楼层 聚合
  const cost = new Map()
  for (const L of lines) {
    const k = L.建筑 + '|' + L.楼层
    const e = cost.get(k) || { 建筑: L.建筑, 楼层: L.楼层, 房间数: 0, 件数: 0, 面积_m2: 0, 金额低: 0, 金额高: 0 }
    e.件数 += L.数量; e.金额低 += L.金额低; e.金额高 += L.金额高
    cost.set(k, e)
  }
  for (const r of rooms) {
    const k = r.建筑 + '|' + r.楼层
    const e = cost.get(k) || { 建筑: r.建筑, 楼层: r.楼层, 房间数: 0, 件数: 0, 面积_m2: 0, 金额低: 0, 金额高: 0 }
    e.房间数 += 1; e.面积_m2 += r.面积_m2
    cost.set(k, e)
  }
  // 园区级摆件（路灯/树/花坛…）不属于任何建筑楼层，单独一行
  if (outdoor.size) {
    let n = 0, low = 0, high = 0
    for (const [t, c] of outdoor) { const [pl, ph] = priceOf(t); n += c; low += pl * c; high += ph * c }
    cost.set('园区|室外', { 建筑: '园区', 楼层: '室外（场地）', 房间数: 1, 件数: n, 面积_m2: 0, 金额低: low, 金额高: high })
  }
  const costRows = [...cost.values()]
    .map((r) => ({ ...r, 面积_m2: Math.round(r.面积_m2 * 100) / 100 }))
    .sort((a, b) => (a.建筑 + a.楼层).localeCompare(b.建筑 + b.楼层))
  const totalLow = costRows.reduce((s, r) => s + r.金额低, 0)
  const totalHigh = costRows.reduce((s, r) => s + r.金额高, 0)

  // 室外构件（砚坪乐）：平台按面积、栏杆按长度、楼梯按踏步数出量（单价占位，可用 --price 覆盖）
  const comp = []
  const yc = (park['园区构件'] || null)
  if (yc) {
    const polyAreaLocal = (poly) => {
      let a = 0
      for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1] }
      return Math.abs(a) / 2
    }
    for (const p2 of (yc['平台'] || [])) {
      const poly = p2['poly'] || []
      const area = poly.length >= 3 ? polyAreaLocal(poly) : 0
      comp.push({
        类型: '平台', id: p2.id || '', 名称: p2['名称'] || '', 单位: 'm2',
        数量: Math.round(area * 100) / 100, 标高_m: p2['标高'], 说明: `支柱 ${p2['支柱'] ? '按间距布' : '无'}`,
      })
    }
    for (const s2 of (yc['楼梯'] || [])) {
      const path = s2['路径'] || []
      let L = 0
      for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
      comp.push({
        类型: '楼梯', id: s2.id || '', 名称: s2['名称'] || '', 单位: '级',
        数量: s2['踏步数'] || 0, 标高_m: s2['起点标高'], 说明: `宽 ${s2['宽_m']}m · 水平长 ${Math.round(L * 100) / 100}m`,
      })
    }
  }

  return {
    房间: rooms,
    陈设: lines,
    构件: comp,
    结构: structRows,
    洞口: openingRows,
    造价: costRows,
    园区陈设: outdoorRows,
    汇总: {
      建筑数: bidList.length,
      房间数: rooms.length,
      总面积_m2: Math.round(rooms.reduce((s, r) => s + r['面积_m2'], 0) * 100) / 100, // = Σ 各房间 2 位小数，表内可加对
      室内摆件数: sessionCount,
      园区摆件数: outdoorCount,
      摆件总数: totalProps,
      类型数: byType.length,
      造价低: totalLow,
      造价高: totalHigh,
      按类型: byType,
    },
  }
}

/** 行数组 + 列顺序 → CSV 文本（RFC4180：含逗号/引号/换行一律加引号） */
function toCSV(rows, columns) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const head = columns.map(esc).join(',')
  const body = rows.map((r) => columns.map((c) => esc(r[c])).join(','))
  return [head, ...body].join('\r\n') + '\r\n'
}

/** 三张表的列定义（导出顺序即 Excel 列顺序） */
const TABLES = {
  '01-房间面积表.csv': {
    rows: (s) => s.房间,
    columns: ['建筑', '楼层', '房间', '类型', '功能', '宽_m', '深_m', '面积_m2', '地面', '墙面', '吊顶', '摆件数'],
  },
  '02-陈设清单.csv': {
    rows: (s) => s.陈设,
    columns: ['建筑', '楼层', '房间', '类型', '数量', '颜色', '材质', '单价低', '单价高', '金额低', '金额高'],
  },
  '03-类型汇总.csv': {
    rows: (s) => [...s.汇总.按类型, ...s.园区陈设],
    columns: ['类型', '数量', '占比', '金额低', '金额高'],
  },
  '06-室外构件.csv': {
    rows: (s) => s.构件 || [],
    columns: ['类型', 'id', '名称', '单位', '数量', '标高_m', '说明'],
  },
  '08-门窗洞口.csv': {
    rows: (s) => s.洞口 || [],
    columns: ['建筑', '立面', '楼层', '洞口编号', '构件', '类型', '洞口形式', '宽_m', '高_m', '底标高_m', '面积_m2', '过梁', '墙编号', '跨数'],
  },
  '07-结构构件.csv': {
    rows: (s) => s.结构 || [],
    columns: ['类型', 'id', '建筑', '楼层', '规格', '长度_m', '面积_m2', '体积_m3', '承重', '可拆', '说明'],
  },
  '05-造价汇总.csv': {
    rows: (s) => s.造价,
    columns: ['建筑', '楼层', '房间数', '面积_m2', '件数', '金额低', '金额高'],
  },
}

/** 一次性生成「文件名 → CSV 文本」表 */
function buildAllCSV(schedule) {
  const out = {}
  for (const [name, def] of Object.entries(TABLES)) out[name] = toCSV(def.rows(schedule), def.columns)
  return out
}

export { buildSchedule, toCSV, TABLES, buildAllCSV, setPrices }

// ---------------- node CLI 守卫（浏览器构建时此块不进） ----------------
const isNodeCli =
  typeof process !== 'undefined' &&
  !!process.versions?.node &&
  typeof window === 'undefined' &&
  !!process.argv?.[1] &&
  process.argv[1].endsWith('schedule.mjs')

if (isNodeCli) {
  const argv = process.argv.slice(2)
  const input = argv.find((a) => !a.startsWith('-'))
  if (!input) {
    console.error('用法: node tools/schedule.mjs <园区规格.json> [--out <目录>] [--stdout]')
    process.exit(2)
  }
  const outIdx = argv.indexOf('--out')
  const outDir = outIdx >= 0 ? argv[outIdx + 1] : '导出'
  const spec = JSON.parse(readFileSync(input, 'utf8'))
  const regIdx = argv.indexOf('--registry')
  const regPath = regIdx >= 0 ? argv[regIdx + 1] : 'asset_registry.json'
  try { setPrices(JSON.parse(readFileSync(regPath, 'utf8'))['单价表']['单价']) } catch (e) { console.warn('[清单] 未读到单价表，造价列按 0 计：', e.message) }
  const sched = buildSchedule(spec)
  const files = buildAllCSV(sched)
  if (argv.includes('--stdout')) {
    for (const [name, text] of Object.entries(files)) {
      console.log('\n===== ' + name + ' =====')
      process.stdout.write(text)
    }
  } else {
    mkdirSync(outDir, { recursive: true })
    for (const [name, text] of Object.entries(files)) {
      // BOM：Excel 打开 UTF-8 CSV 不乱码的前提
      writeFileSync(resolve(outDir, name), '\ufeff' + text, 'utf8')
    }
  }
  const S = sched.汇总
  console.log(
    `[清单] ${S.建筑数} 栋 · ${S.房间数} 间 · ${S.总面积_m2} m² · 摆件 ${S.摆件总数} 件（室内 ${S.室内摆件数} + 园区 ${S.园区摆件数}）· ${S.类型数} 类`
  )
  console.log(`[清单] 造价估算 ${(S.造价低 / 10000).toFixed(1)} 万 ~ ${(S.造价高 / 10000).toFixed(1)} 万元（区间，按 asset_registry.单价表）`)
  if (!argv.includes('--stdout')) console.log('[清单] 已写入 ' + resolve(outDir))
}
