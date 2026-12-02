// headless 回归驱动：替代「人工粘贴 capture.js / capture_orient.js」的自动化版本
// 用法：node regression/headless/driver.mjs [main|orient|both]
// 前置：8937 静态服务 + 8938 截图接收服务已就绪（由 bash 侧拉起）
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..')
const mode = process.argv[2] || 'both'
// CAP_SIZE=960x540：迭代期低分辨率采集（快 ~1.8×，只能看趋势，不可用于存基线）
const _sz = (process.env.CAP_SIZE || '1280x720').split('x').map(Number)
const CAP_W = _sz[0] || 1280, CAP_H = _sz[1] || 720

const args = [
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--disable-dev-shm-usage',
  '--no-sandbox',
]

const POLL_MS = 2000
const capPath = join(ROOT, 'regression', 'capture.js')
const orientPath = join(ROOT, 'regression', 'orient_matrix', 'capture_orient.js')

const browser = await chromium.launch({ headless: true, args })
const ctx = await browser.newContext({
  viewport: { width: CAP_W, height: CAP_H },
  deviceScaleFactor: 1, // 基线在本机（SwiftShader）生成：DPR 1 = 1280×720，软件光栅下成本降 4 倍
})
const page = await ctx.newPage()
const pageErrors = []
page.on('crash', () => { console.log('!! 页面崩溃（renderer 进程挂了）'); pageErrors.push('CRASH') })
page.on('pageerror', e => pageErrors.push(String(e)))
page.on('console', m => { if (m.type() === 'error') pageErrors.push('[console] ' + m.text().slice(0, 300)) })

async function waitCapDone(label, timeoutMs) {
  const t0 = Date.now()
  for (;;) {
    const st = await page.evaluate(() => ({ done: window.__capDone, err: window.__capErr }))
    if (st.err) throw new Error(`${label} 页面内报错: ${st.err}`)
    if (st.done) {
      if (String(st.done).startsWith('ERR:')) throw new Error(`${label} 采集失败: ${st.done}`)
      return String(st.done)
    }
    if (Date.now() - t0 > timeoutMs) throw new Error(`${label} 超时 ${timeoutMs}ms（__capDone 未置位）`)
    await page.waitForTimeout(POLL_MS)
  }
}

console.log('→ 打开渲染器页面')
await page.goto('http://localhost:8937/%E7%BB%B4%E7%BA%B3%E4%B9%90%E5%9B%AD_%E7%A6%BB%E7%BA%BF%E6%B8%B2%E6%9F%93%E5%99%A8.html', {
  waitUntil: 'load', timeout: 60000,
})
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })
console.log('  __vena 就绪')

// 与 README「采集注意」同款：先载入正式 JSON（渲染器默认不载数据）
async function loadSpec() {
  await page.evaluate(async () => {
    const blob = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
    await window.__vena.loadFile(new File([blob], '维纳乐园_园区规格.json', { type: 'application/json' }))
  })
  console.log('  正式规格 JSON 已载入')
}

const vis = await page.evaluate(() => document.visibilityState)
console.log('  document.visibilityState =', vis)

if (mode === 'main' || mode === 'both') {
  await loadSpec()
  // 记录载入后的摆件计数，防「喂错数据」类假 PASS
  const meta = await page.evaluate(() => {
    const d = window.__vena.data || window.__vena.spec
    return d ? Object.keys(d) : null
  })
  console.log('  规格顶层键:', meta ? meta.join(',') : '(取不到)')

  const filt = process.env.CAP_FILTER ? process.env.CAP_FILTER.split(',').map(x => x.trim()).filter(Boolean) : null
  if (filt) {
    await page.evaluate(f => { window.__CAP_FILTER = f }, filt)
    console.log('→ 局部重采机位:', filt.join(','))
  }
  await page.evaluate(({ w, h, fast }) => { window.__CAP_W = w; window.__CAP_H = h; window.__CAP_FAST = fast },
    { w: CAP_W, h: CAP_H, fast: !!process.env.CAP_FAST })
  if (process.env.CAP_FAST) console.log('  ⚡ 迭代模式：已关后处理 + 关阴影（约 8s/帧，不可用于存基线）')
  console.log(`→ 注入 capture.js（主套件机位，采集尺寸 ${CAP_W}×${CAP_H}${CAP_W !== 1280 ? ' · 迭代模式，不可存基线' : ''}）`)
  const mainSrc = readFileSync(capPath, 'utf8')
  await page.evaluate(src => { (0, eval)(src) }, mainSrc)
  const doneMain = await waitCapDone('主套件', 5400000)
  console.log('  ✓ 主套件完成:', doneMain)
}

if (mode === 'orient' || mode === 'both') {
  console.log('→ 注入 capture_orient.js（108 件朝向矩阵）')
  const orientSrc = readFileSync(orientPath, 'utf8')
  await page.evaluate(src => { (0, eval)(src) }, orientSrc)
  const doneOrient = await waitCapDone('orient', 5400000)
  console.log('  ✓ orient 完成:', doneOrient)
}

if (pageErrors.length) {
  console.log('⚠️ 页面错误（前 5 条）:')
  for (const e of pageErrors.slice(0, 5)) console.log('   ', e)
}

await browser.close()
console.log('→ 浏览器已关闭')
