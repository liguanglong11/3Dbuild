// 缺陷取证：把体检报出的问题渲染成图，并把缺陷点投影到屏幕上返回像素坐标（供外部打标）
// 世界坐标换算：world.x = spec.x，world.y = spec.z(标高)，world.z = -spec.y
// 用法：node regression/headless/shoot_defects.mjs
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..')
const ART = process.env.REG_ARTIFACTS || join(ROOT, 'regression', 'tmp')
const OUT = join(ART, 'defects')
mkdirSync(OUT, { recursive: true })

// 每例：房间聚焦 + 相机位/目标 + 需要标出的两个物体（世界坐标）
const CASES = [
  {
    id: 'A1-bookshelf-desk', 标题: '书架压在接待台上',
    建筑: 'A', fidx: 0, ridx: 0,
    cam: [-46.4, 1.75, 55.2], target: [-49.9, 0.85, 57.6],
    marks: [{ p: [-49.95, 0.6, 57.5], label: '书架03 南端 × 吧台01 北端' }],
  },
  {
    id: 'A1-corridor-bin', 标题: '垃圾桶嵌进走廊墙里',
    建筑: 'A', fidx: 0, ridx: 1,
    cam: [-17.0, 1.15, 51.55], target: [-19.2, 0.35, 50.80],
    marks: [{ p: [-18.45, 0.35, 50.89], label: '垃圾桶01 顶出北墙 0.17m' }],
  },
  {
    id: 'B1-floarlamp-desk', 标题: '落地灯插进接待台',
    建筑: 'B1', fidx: 0, ridx: 0,
    cam: [-43.3, 1.55, -56.95], target: [-45.95, 0.75, -57.9],
    marks: [{ p: [-45.9, 0.5, -57.8], label: '落地灯01 × 吧台01 重叠 0.24m²' }],
  },
  {
    id: 'B2-bed-nightstand', 标题: '床头柜压住床沿',
    建筑: 'B', fidx: 1, ridx: 0,
    cam: [-45.0, 3.2, -31.2], target: [-47.5, 0.35, -34.6],
    marks: [{ p: [-47.5, 0.45, -34.9], label: '床头柜02 × 床02 重叠 0.15m²' }],
  },
]

const ONLY = process.env.CASE_FILTER ? process.env.CASE_FILTER.split(',').map(x => x.trim()) : null
const CHOsen = ONLY ? CASES.filter(c => ONLY.includes(c.id)) : CASES

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))
await page.goto('http://localhost:8937/%E7%BB%B4%E7%BA%B3%E4%B9%90%E5%9B%AD_%E7%A6%BB%E7%BA%BF%E6%B8%B2%E6%9F%93%E5%99%A8.html', { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })
await page.evaluate(async () => {
  const blob = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
  await window.__vena.loadFile(new File([blob], '维纳乐园_园区规格.json', { type: 'application/json' }))
})
await page.evaluate(() => {
  const v = window.__vena, r = v.renderer, W = 1280, H = 720
  r.domElement.getBoundingClientRect = () => ({ x: 0, y: 0, width: W, height: H, top: 0, right: W, bottom: H, left: 0 })
  r.setSize(W, H); v.camera.aspect = W / H; v.camera.updateProjectionMatrix()
})
await page.waitForTimeout(2500)

const results = []
for (const c of CHOsen) {
  await page.evaluate((c) => {
    const v = window.__vena
    v.setNight(false)
    v.focusTo({ level: 'room', bid: c.建筑, fidx: c.fidx, ridx: c.ridx })
  }, c)
  await page.waitForTimeout(1600)
  const info = await page.evaluate(async (c) => {
    const v = window.__vena, r = v.renderer
    v.setView(c.cam, c.target)
    await new Promise(res => setTimeout(res, 1200))
    r.setSize(1280, 720); v.camera.aspect = 1280 / 720; v.camera.updateProjectionMatrix()
    v.renderFrame()
    const gl = r.getContext(), bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight
    const px = new Uint8Array(bw * bh * 4)
    gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, px)
    // 缺陷点投影到屏幕（NDC → 像素，y 翻转）
    const pts = c.marks.map((mk) => {
      const p = new window.THREE.Vector3(mk.p[0], mk.p[1], mk.p[2]).project(v.camera)
      return { x: (p.x * 0.5 + 0.5) * bw, y: (1 - (p.y * 0.5 + 0.5)) * bh, z: p.z, label: mk.label }
    })
    await fetch('http://localhost:8938/defects/' + c.id + '.' + bw + 'x' + bh + '.raw', { method: 'POST', body: px })
    return { bw, bh, pts }
  }, c)
  console.log(c.id, '→', JSON.stringify(info.pts.map(p => [Math.round(p.x), Math.round(p.y), p.z.toFixed(2)])))
  results.push({ id: c.id, 标题: c.标题, ...info })
}

await browser.close()
console.log(JSON.stringify(results))
