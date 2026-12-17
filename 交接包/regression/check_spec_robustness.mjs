#!/usr/bin/env node
// 规格健壮性冒烟：公版承诺「能打开任意项目 JSON」，但字段缺失曾导致整页构建抛异常、白屏
// （实测：砚坪乐/Martins 的门窗记录没有「构件」字段 → r.构件.includes() 抛错 → 场景一个都没建）。
//
// 做法：依次加载 regression/fixtures/degenerate/*.json 这些「残缺到极端」的规格，断言
//   ① 无 pageerror ② 场景确实建成（__vena 有 spec、渲染器无异常）
//
// 用法：node regression/check_spec_robustness.mjs               # 默认 8937
//       BASE=http://127.0.0.1:8099 node regression/check_spec_robustness.mjs
import { launchBrowser } from './headless/browser.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE || 'http://localhost:8937'
const FIX = join(here, 'fixtures/degenerate')
const files = readdirSync(FIX).filter((f) => f.endsWith('.json')).sort()
if (!files.length) { console.error('没有 fixture：' + FIX); process.exit(2) }

const browser = await launchBrowser({ headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'] })
let failed = 0
for (const f of files) {
  const spec = JSON.parse(readFileSync(join(FIX, f), 'utf8'))
  const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage()
  const errs = []
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)))
  // loadFromFile 用 alert 报告载入失败（异常被吞），必须当失败捕获
  await page.addInitScript(() => { window.__alerts = []; window.alert = (m) => { window.__alerts.push(String(m)) } })
  try {
    await page.goto(BASE + '/MAIBuild.html?v=' + Date.now(), { waitUntil: 'load', timeout: 90000 })
    await page.waitForFunction(() => !!window.__vena, null, { timeout: 40000 })
    await page.evaluate(async (s) => {
      const blob = new Blob([JSON.stringify(s)], { type: 'application/json' })
      await window.__vena.loadFile(new File([blob], 'smoke.json', { type: 'application/json' }))
    }, spec)
    // 等构建真正结束（状态栏出现「构建 … ms」），否则会误判成 0 网格
    await page.waitForFunction(() => /构建\s*\d+\s*ms/.test(document.getElementById('status').textContent), null, { timeout: 30000 }).catch(() => {})
    await page.waitForTimeout(600)
    const r = await page.evaluate(() => {
      const v = window.__vena
      let meshes = 0
      v.scene.traverse((o) => { if (o.isMesh) meshes++ })
      return { meshes, name: ((v.spec() || {}).文件说明 || {}).名称 || '', alerts: (window.__alerts || []).slice(0, 2) }
    })
    if (r.alerts.length) errs.push('alert: ' + r.alerts.join(' | ').slice(0, 120))
    const pass = errs.length === 0 && r.name
    console.log(`${pass ? '✓' : '✗'} ${f}  ${r.name || '(未加载)'} · 网格 ${r.meshes}${errs.length ? ' · 异常：' + errs[0] : ''}`)
    if (!pass) failed++
  } catch (e) {
    console.log(`✗ ${f} 抛错：${String(e).slice(0, 140)}`)
    failed++
  }
  await page.close()
}
await browser.close()
if (failed) { console.log(`\n健壮性冒烟失败 ${failed}/${files.length}`); process.exit(1) }
console.log(`\n健壮性冒烟通过 ${files.length}/${files.length}`)
