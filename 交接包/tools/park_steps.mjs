// 入口台阶（P56）：把「入口台阶规则」这段文字变成几何。
// 数据：园区.场地.入口台阶.列表 [{建筑, 侧, 级数}]；墙底标高_m = 级数 × 0.15（B/B1/C 均 0.45 = 3 级）
// 门位：找该建筑首层、门开在指定侧的「房间」，用引擎 doorCenterOf 求门心；宽 = 门宽 + 0.80
//
// 用法：node tools/park_steps.mjs <规格.json> [--apply]
//   幂等：先清园区级 类型=入口台阶 且 id 以 eng- 开头的件。
import { readFileSync, writeFileSync } from 'node:fs'
import { doorCenterOf, rotForFacing, sizeOfProp } from '../furnish_engine.mjs'

const argv = process.argv.slice(2)
const input = argv.find((a) => !a.startsWith('-'))
const APPLY = argv.includes('--apply')
if (!input) { console.error('用法: node tools/park_steps.mjs <规格.json> [--apply]'); process.exit(2) }

const spec = JSON.parse(readFileSync(input, 'utf8'))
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
console.log(`[入口台阶] ${out.length} 处`)
for (const l of log) console.log('  ' + l)
if (APPLY) { writeFileSync(input, JSON.stringify(spec, null, 1), 'utf8'); console.log('  → 已写回') }
else console.log('  → dry-run（--apply 写入）')
