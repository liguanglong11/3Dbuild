// 夜景光比调参沙盘：一次渲染一组 {ceilEmissive, hemi, env, exposure, bloom...}，出图 + 亮度分布统计
// 产物落 <REG_ARTIFACTS>/night/（子目录，diff.py 的 glob 不会误收）
// 用法：node regression/headless/tune_night.mjs
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..')
const ART = process.env.REG_ARTIFACTS || join(ROOT, 'regression', 'tmp')
mkdirSync(join(ART, 'night3'), { recursive: true })

const SHOTS = ['p3bedroom-night', '10-c2wabi-night']
// ceil=吊顶自发光强度（原 0.5），hemi=半球光强度（原 0.15），env=环境贴图强度（原 0.06）
// lampK=灯具真光源强度倍率，emisK=灯罩自发光倍率（保持「光源亮、照明暗」的光比）
const L4 = { ceil: 0.08, hemi: 0.08, env: 0.04, lampK: 0.40, emisK: 1.5 }
const CANDIDATES = [
  { ...L4, tag: 'L4',        bloom: false },
  { ...L4, emisK: 5, tag: 'e5_t25', bloom: true, clamp: 99, thr: 2.5, str: 0.30 },
  { ...L4, emisK: 5, tag: 'e5_t20', bloom: true, clamp: 99, thr: 2.0, str: 0.45 },
  { ...L4, emisK: 8, tag: 'e8_t35', bloom: true, clamp: 99, thr: 3.5, str: 0.30 },
]

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 160)))

await page.goto('http://localhost:8937/%E7%BB%B4%E7%BA%B3%E4%B9%90%E5%9B%AD_%E7%A6%BB%E7%BA%BF%E6%B8%B2%E6%9F%93%E5%99%A8.html', { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })
await page.evaluate(async () => {
  const blob = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
  await window.__vena.loadFile(new File([blob], '维纳乐园_园区规格.json', { type: 'application/json' }))
})
const shots = await page.evaluate(async () => (await (await fetch('regression/shots.json?ts=' + Date.now())).json()).shots)
await page.evaluate(() => {
  const v = window.__vena, r = v.renderer, W = 1280, H = 720
  r.domElement.getBoundingClientRect = () => ({ x: 0, y: 0, width: W, height: H, top: 0, right: W, bottom: H, left: 0 })
  r.setSize(W, H); v.camera.aspect = W / H; v.camera.updateProjectionMatrix()
})
await page.waitForTimeout(3000)

for (const name of SHOTS) {
  const s = shots.find(x => x.name === name)
  await page.evaluate((s) => { window.__vena.setNight(true); window.__vena.focusTo(s.focus) }, s)
  await page.waitForTimeout(1500)
  await page.evaluate((s) => window.__vena.setView(s.cam, s.target || [0, 0, 0]), s)
  await page.waitForTimeout(1500)

  for (const c of CANDIDATES) {
    const fname = `night3/${name}__${c.tag}.1280x720.raw`
    const st = await page.evaluate(async ({ c, fname }) => {
      const v = window.__vena, r = v.renderer
      v.fxTune(c.bloom ? { ceil: c.ceil, hemi: c.hemi, env: c.env, bloom: true, bloomClamp: c.clamp, bloomThreshold: c.thr, bloomStrength: c.str } : { ceil: c.ceil, hemi: c.hemi, env: c.env, bloom: false }, false)
      // 灯光强度倍率：记住首次原始值，之后一律 = 原始 × k（避免逐轮叠加）
      if (!window.__origLamp) window.__origLamp = new Map()
      v.scene.traverse((o) => {
        if (o.isPointLight || o.isSpotLight) {
          if (!window.__origLamp.has(o.uuid)) window.__origLamp.set(o.uuid, o.intensity)
          o.intensity = window.__origLamp.get(o.uuid) * c.lampK
        }
      })
      // 灯罩自发光倍率（灯罩 = emissive ffe9a0 的材质）
      if (!window.__origEmis) window.__origEmis = new Map()
      v.scene.traverse((o) => {
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
        for (const m of ms) {
          if (!m || !m.emissive || m.emissive.getHexString() !== 'ffe9a0') continue
          if (!window.__origEmis.has(m.uuid)) window.__origEmis.set(m.uuid, m.emissiveIntensity)
          m.emissiveIntensity = window.__origEmis.get(m.uuid) * c.emisK
        }
      })
      r.setSize(1280, 720); v.camera.aspect = 1280 / 720; v.camera.updateProjectionMatrix()
      v.renderFrame()
      const gl = r.getContext(), bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight
      const px = new Uint8Array(bw * bh * 4)
      gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, px)
      const lum = new Float32Array(bw * bh)
      let sum = 0, clip = 0
      for (let i = 0, j = 0; i < px.length; i += 4, j++) {
        const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
        lum[j] = y; sum += y; if (y > 250) clip++
      }
      const sorted = Array.from(lum).sort((a, b) => a - b)
      const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
      await fetch('http://localhost:8938/' + fname, { method: 'POST', body: px })
      return { mean: sum / lum.length, p10: q(0.1), p50: q(0.5), p90: q(0.9), clip: 100 * clip / lum.length }
    }, { c, fname })
    console.log(`${name} ${c.tag.padEnd(5)} ceil=${c.ceil} hemi=${c.hemi} env=${c.env} lampK=${c.lampK} emisK=${c.emisK} bloom=${c.bloom?('clamp'+c.clamp+'/thr'+c.thr+'/str'+c.str):'off'} → mean=${st.mean.toFixed(1)} p10=${st.p10.toFixed(0)} p50=${st.p50.toFixed(0)} p90=${st.p90.toFixed(0)} clip=${st.clip.toFixed(2)}%`)
  }
}

await browser.close()
