// headless 回归驱动：替代「人工粘贴 capture.js / capture_orient.js」的自动化版本
// 用法：node regression/headless/driver.mjs [main|orient|both]
// 前置：8937 静态服务 + 8938 截图接收服务已就绪（由 bash 侧拉起）
import { launchBrowser } from './browser.mjs'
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

const browser = await launchBrowser({ headless: true, args })
const ctx = await browser.newContext({
  viewport: { width: CAP_W, height: CAP_H },
  // HD 素材包会随机化画面：必须在页面任何脚本执行前就告诉渲染器"这是采集"，
  // 否则构建完成后的 setTimeout 可能先跑，HD 天空/贴图会把像素带偏（实测 34% 差异）。

  deviceScaleFactor: 1, // 基线在本机（SwiftShader）生成：DPR 1 = 1280×720，软件光栅下成本降 4 倍
})// 采集标志：页面脚本执行前就置位，HD 素材（天空/贴图）一律不加载，保证出图确定性。
// 教训（2026-12-10）：只在 capture.js 里设 __CAP_W 太晚，构建完成后的 HD 定时器会先跑，
// 同一份代码拍出 34% 的像素差异。
await ctx.addInitScript(() => { window.__CAP_W = 1; window.__NO_HD = true })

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

// 服务自检：8937（静态）/ 8938（截图接收）没起就自动拉起。
// 教训（2026-12-10）：手动跑 driver 绕过 run_all 的③自检，端口没起时只抛 ERR_CONNECTION_REFUSED，
// 白跑一轮才发现。这里直接兜住：先 ensure_services.sh，失败再给明确指引。
async function ensureServices() {
  const up = async (port) => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD' }).catch(() => null)
      return !!r
    } catch { return false }
  }
  if (await up(8937) && await up(8938)) return
  console.log('  本地服务缺失，尝试启动（regression/ensure_services.sh）…')
  try {
    const { execSync } = await import('node:child_process')
    const here = dirname(fileURLToPath(import.meta.url))
    execSync('bash ' + join(here, '../ensure_services.sh'), { stdio: 'inherit' })
  } catch (e) {
    console.error('  ✗ 自动启动失败：请先跑 bash regression/ensure_services.sh')
  }
}
await ensureServices()

console.log('→ 打开渲染器页面')
await page.goto('http://localhost:8937/MAIBuild.html', {
  waitUntil: 'load', timeout: 60000,
})
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })
console.log('  __vena 就绪')
// 护栏（P56）：渲染器把构建异常吞进 alert()，headless 下完全不可见——
// 曾经因为一个未定义材质（PM.stone）导致整层摆件不渲染，却照样拍出"空房间"并通过 diff。
// 这里接管 alert + 收集 pageerror，一旦有错就让本轮失败，避免产出假基线。
await page.evaluate(() => {
  window.__capAlerts = []
  const orig = window.alert
  window.alert = (m) => { window.__capAlerts.push(String(m)); if (orig) try { orig.call(window, m) } catch (e) {} }
})

// 与 README「采集注意」同款：先载入正式 JSON（渲染器默认不载数据）
async function loadSpec() {
  await page.evaluate(async () => {
    const blob = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
    await window.__vena.loadFile(new File([blob], '维纳乐园_园区规格.json', { type: 'application/json' }))
  })
  const alerts = await page.evaluate(() => window.__capAlerts || [])
  if (alerts.length) throw new Error('规格载入时抛出异常（渲染器 alert 捕获）：' + alerts.join(' | ').slice(0, 300))
  console.log('  正式规格 JSON 已载入')
}

const vis = await page.evaluate(() => document.visibilityState)
console.log('  document.visibilityState =', vis)

if (mode === 'main' || mode === 'both') {
  await loadSpec()
  // 防「喂错数据」类假 PASS：只用 window.__venaSpec（渲染器真正持有的规格），
  // 并断言摆件数不为 0——曾经页面构建失败却照样拍出空房间、diff 也"通过"过。
  const meta = await page.evaluate(() => {
    const d = window.__venaSpec
    if (!d) return null
    let props = 0
    for (const b of Object.values(d['园区']?.['建筑'] || {}))
      for (const f of b['楼层'] || []) for (const r of f['房间'] || []) props += (r['摆件'] || []).length
    props += (d['园区']?.['摆件'] || []).length
    return { keys: Object.keys(d), props }
  })
  if (!meta) throw new Error('规格未进入渲染器（window.__venaSpec 为空）')
  console.log(`  规格顶层键: ${meta.keys.join(',')} · 摆件 ${meta.props} 件`)
  if (meta.props < 100) throw new Error(`摆件数异常偏少（${meta.props} 件），疑似数据未正确载入——拒绝出图`)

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
