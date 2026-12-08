#!/usr/bin/env node
// 摆件质量度量：给一个摆件类型打分（三角面 / 网格数 / 包围盒 / 颜色数 / 过薄部件）。
// 用途：造件前后对比，把"看起来更好"变成可比较的数字；也可当回归门禁（超阈值报警）。
//
// 用法：
//   node tools/prop_quality.mjs --类型 沙发 --类型 树
//   node tools/prop_quality.mjs --类型 沙边table --基线 spec.json --json
//
// 环境：需要渲染器静态服务。BASE 默认 http://localhost:8937（run_all 会起）；也可 BASE=http://127.0.0.1:8099
import { chromium } from 'playwright'
import { readFileSync, existsSync } from 'node:fs'

const BASE = process.env.BASE || 'http://localhost:8937'
const argv = process.argv.slice(2)
const types = []
for (let i = 0; i < argv.length; i++) if (argv[i] === '--类型') types.push(argv[++i])
const asJson = argv.includes('--json')
const baseline = (() => { const i = argv.indexOf('--基线'); return i >= 0 ? argv[i + 1] : null })()
if (!types.length) { console.error('用法: node tools/prop_quality.mjs --类型 沙发 [--类型 树] [--json]'); process.exit(2) }

// 阈值（与 skill 3d-prop-forge 的硬指标一致）
const LIMIT = { tris: 4000, meshes: 40, colorsMax: 6, colorsMin: 2, thinMin: 0.01, bboxDev: 0.15 }

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'] })
const rows = []
for (const t of types) {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 480 } })).newPage()
  const errs = []
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)))
  try {
    await page.goto(BASE + '/MAIBuild.html?v=' + Date.now(), { waitUntil: 'load', timeout: 90000 })
    await page.waitForFunction(() => !!window.__vena, null, { timeout: 40000 })
    // 现造一份最小规格：只放一个该类型摆件，其余清空，便于隔离统计
    // 基础规格取同源的 park-data.json（公版页面本身不带数据）
    const spec = await page.evaluate(async (type) => {
      const res = await fetch('/park-data.json?ts=' + Date.now())
      const base = await res.json()
      base['园区'] = base['园区'] || {}
      base['园区']['摆件'] = [{ 类型: type, 名称: 'QA-' + type, 位置: [0, 0, 0], 参数: {}, 朝向: 0 }]
      base['园区']['建筑'] = {}
      return base
    }, t)
    await page.evaluate(async (s) => {
      const blob = new Blob([JSON.stringify(s)], { type: 'application/json' })
      await window.__vena.loadFile(new File([blob], 'qa.json', { type: 'application/json' }))
    }, spec)
    await page.waitForFunction(() => /构建\s*\d+\s*ms/.test(document.getElementById('status').textContent), null, { timeout: 30000 }).catch(() => {})
    await page.waitForTimeout(800)

    // 规格里只剩这一个摆件，所以按 isProp 收集即可（prop 的 loc 不带名称，只有 level）
    const m = await page.evaluate(() => {
      const v = window.__vena
      const hit = []
      v.scene.traverse((o) => { if (o.isMesh && o.userData && o.userData.isProp) hit.push(o) })
      let tris = 0, meshes = 0, thin = 0
      const colors = new Set()
      const box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
      for (const o of hit) {
        meshes++
        const g = o.geometry
        if (!g) continue
        tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0)
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        for (const mm of mats) {
          if (mm && mm.color) colors.add(mm.color.getHexString())
          if (mm && mm.name === '可拆') colors.add('tdYes')
        }
        g.computeBoundingBox()
        const bb = g.boundingBox
        for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], bb.min.getComponent(k)); box.max[k] = Math.max(box.max[k], bb.max.getComponent(k)) }
        const dims = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z].filter((d) => d > 1e-6)
        if (dims.length && Math.min(...dims) < 0.01) thin++
      }
      const size = [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]].map((n) => Math.round(n * 1000) / 1000)
      return { tris: Math.round(tris), meshes, thin, colors: colors.size, size, genKey: hit.length ? hit[0].userData.genKey : null }
    })

    const issues = []
    if (m.tris > LIMIT.tris) issues.push(`三角面 ${m.tris} > ${LIMIT.tris}`)
    if (m.meshes > LIMIT.meshes) issues.push(`网格 ${m.meshes} > ${LIMIT.meshes}`)
    if (m.colors > LIMIT.colorsMax) issues.push(`颜色 ${m.colors} > ${LIMIT.colorsMax}`)
    if (m.colors && m.colors < LIMIT.colorsMin) issues.push(`颜色 ${m.colors} < ${LIMIT.colorsMin}（像塑料）`)
    if (m.thin) issues.push(`过薄部件 ${m.thin} 个（<1cm）`)
    if (!m.meshes) issues.push('未生成（类型名可能不存在于生成器/模板库）')
    if (errs.length) issues.push('异常: ' + errs[0])
    rows.push({ 类型: t, 三角面: m.tris, 网格: m.meshes, 颜色: m.colors, 薄件: m.thin, 尺寸_m: m.size.join('×'), 问题: issues.join('；') || '—' })
  } catch (e) {
    rows.push({ 类型: t, 三角面: 0, 网格: 0, 颜色: 0, 薄件: 0, 尺寸_m: '—', 问题: '加载失败: ' + String(e).slice(0, 80) })
  }
  await page.close()
}
await browser.close()

if (asJson) { console.log(JSON.stringify(rows, null, 2)); process.exit(0) }
const keys = ['类型', '三角面', '网格', '颜色', '薄件', '尺寸_m', '问题']
const w = keys.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k]).length)))
const line = (cells) => cells.map((c, i) => String(c).padEnd(w[i])).join('  ')
console.log(line(keys))
for (const r of rows) console.log(line(keys.map((k) => r[k])))
