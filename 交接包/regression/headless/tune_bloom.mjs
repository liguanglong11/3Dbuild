// Bloom 阈值调参沙盘：对指定夜景机位按多组 (threshold,strength,radius) 出图 + 统计
// 产物落在 <REG_ARTIFACTS>/bloom/（子目录，diff.py 的 glob 不会误收）
// 用法：node regression/headless/tune_bloom.mjs
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..')
const ART = process.env.REG_ARTIFACTS || join(ROOT, 'regression', 'tmp')
const OUT = join(ART, 'bloom')
mkdirSync(OUT, { recursive: true })

// 机位：用 shots.json 里的真实夜景机位（与回归完全一致的导航路径）
const SHOTS = ['p3bedroom-night', '10-c2wabi-night']
// 候选参数：threshold 是 UnrealBloomPass 的高光阈值（HDR 空间），strength 是叠加强度
const CANDIDATES = [
  { on: false, exp: 1.0, tag: 'e10' },
  { on: false, exp: 0.6, tag: 'e06' },
  { on: false, exp: 0.4, tag: 'e04' },
]

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))

await page.goto('http://localhost:8937/%E7%BB%B4%E7%BA%B3%E4%B9%90%E5%9B%AD_%E7%A6%BB%E7%BA%BF%E6%B8%B2%E6%9F%93%E5%99%A8.html', { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })

const shots = await page.evaluate(async () => (await (await fetch('regression/shots.json?ts=' + Date.now())).json()).shots)

// 载入正式规格
await page.evaluate(async () => {
  const blob = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
  await window.__vena.loadFile(new File([blob], '维纳乐园_园区规格.json', { type: 'application/json' }))
})

// 画布补丁 + 等画质链升级到 heavy（首帧先轻量链）
await page.evaluate(() => {
  const v = window.__vena, r = v.renderer, W = 1280, H = 720
  r.domElement.getBoundingClientRect = () => ({ x: 0, y: 0, width: W, height: H, top: 0, right: W, bottom: H, left: 0 })
  r.setSize(W, H); v.camera.aspect = W / H; v.camera.updateProjectionMatrix()
})
await page.waitForTimeout(3000)
console.log('fxInfo:', JSON.stringify(await page.evaluate(() => window.__vena.fxInfo())))

for (const name of SHOTS) {
  const s = shots.find(x => x.name === name)
  if (!s) { console.log('缺机位', name); continue }
  // 导航只做一次，之后每组参数只改 pass 参数重渲
  await page.evaluate(async (s) => {
    const v = window.__vena
    v.setNight(true)
    v.focusTo(s.focus)
  }, s)
  await page.waitForTimeout(1500)
  await page.evaluate((s) => window.__vena.setView(s.cam, s.target || [0, 0, 0]), s)
  await page.waitForTimeout(1500)

  for (const c of CANDIDATES) {
    const fname = `bloom/${name}__${c.tag}.1280x720.raw`
    const stat = await page.evaluate(async ({ c, fname }) => {
      const v = window.__vena, r = v.renderer
      v.fxTune({ bloom: !!c.on, exposure: c.exp })
      r.setSize(1280, 720); v.camera.aspect = 1280 / 720; v.camera.updateProjectionMatrix()
      v.renderFrame()
      const gl = r.getContext()
      const bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight
      const px = new Uint8Array(bw * bh * 4)
      gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, px)
      let sum = 0, clip = 0
      for (let i = 0; i < px.length; i += 4) {
        const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
        sum += y
        if (y > 250) clip++
      }
      await fetch('http://localhost:8938/' + fname, { method: 'POST', body: px })
      return { mean: sum / (bw * bh), clip: 100 * clip / (bw * bh), bw, bh }
    }, { c, fname })
    console.log(`${name} ${c.tag} thr=${c.threshold ?? '-'} str=${c.strength ?? '-'} exp=${c.exp ?? '-'} → mean=${stat.mean.toFixed(1)} clip>250=${stat.clip.toFixed(2)}%`)
  }
}

await browser.close()
