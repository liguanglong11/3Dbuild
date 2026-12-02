// 量家具真实尺寸：从渲染器的生成器几何实测包围盒（不手写尺寸表，避免与渲染器脱节）
// 原理：摆件几何在「摆件局部坐标系」里构造（pbox/pcyl 的偏移已烘进 geometry），
//       取所有部件的 geometry.boundingBox 并集 = 该类型的固有尺寸（宽/高/深），与摆位旋转无关。
// 用法：node regression/headless/measure_sizes.mjs   → 写 tools/prop_sizes.json
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..')

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
})
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))
await page.goto('http://localhost:8937/%E7%BB%B4%E7%BA%B3%E4%B9%90%E5%9B%AD_%E7%A6%BB%E7%BA%BF%E6%B8%B2%E6%9F%93%E5%99%A8.html', { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })
await page.evaluate(async () => {
  const blob = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
  await window.__vena.loadFile(new File([blob], '维纳乐园_园区规格.json', { type: 'application/json' }))
})
await page.waitForTimeout(2500)

const sizes = await page.evaluate(() => {
  const v = window.__vena
  const spec = window.__venaSpec
  // propId → 类型
  const typeOf = new Map()
  const walk = (o) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) { o.forEach(walk); return }
    if (o['位置'] && o['类型'] && o.id) typeOf.set(o.id, o['类型'])
    for (const k of Object.keys(o)) walk(o[k])
  }
  walk(spec)

  const acc = new Map() // 类型 → {min:Vector3-like, max:...}
  const grow = (t, bb) => {
    if (bb.isEmpty()) return
    const e = acc.get(t)
    if (!e) { acc.set(t, { minx: bb.min.x, miny: bb.min.y, minz: bb.min.z, maxx: bb.max.x, maxy: bb.max.y, maxz: bb.max.z }); return }
    e.minx = Math.min(e.minx, bb.min.x); e.miny = Math.min(e.miny, bb.min.y); e.minz = Math.min(e.minz, bb.min.z)
    e.maxx = Math.max(e.maxx, bb.max.x); e.maxy = Math.max(e.maxy, bb.max.y); e.maxz = Math.max(e.maxz, bb.max.z)
  }

  v.scene.traverse((o) => {
    if (!o.geometry) return
    const g = o.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    const ids = o.userData && o.userData.ids
    if (o.isInstancedMesh && Array.isArray(ids)) {
      // 一个实例组 = 一个部件；类型取该组第一个实例（同组必同类型）
      const t = typeOf.get(ids[0])
      if (t) grow(t, g.boundingBox)
    } else if (o.userData && o.userData.propId) {
      const t = typeOf.get(o.userData.propId)
      if (t) grow(t, g.boundingBox)
    }
  })

  const out = {}
  for (const [t, e] of acc) {
    const w = Math.round((e.maxx - e.minx) * 1000) / 1000
    const h = Math.round((e.maxy - e.miny) * 1000) / 1000
    const d = Math.round((e.maxz - e.minz) * 1000) / 1000
    out[t] = { 宽: w, 高: h, 深: d, 底: Math.round(e.miny * 1000) / 1000 }
  }
  return out
})

await browser.close()
mkdirSync(join(ROOT, 'tools'), { recursive: true })
writeFileSync(join(ROOT, 'tools/prop_sizes.json'), JSON.stringify({ _说明: '由 regression/headless/measure_sizes.mjs 实测生成（摆件局部坐标系包围盒并集），勿手改', 尺寸: sizes }, null, 1), 'utf8')
console.log('实测类型数:', Object.keys(sizes).length)
console.log(JSON.stringify(sizes, null, 0).slice(0, 800))
