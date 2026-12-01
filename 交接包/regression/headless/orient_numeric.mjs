// 只跑 orient 数值闸门（不渲染 14 张像素图）——用于快速验证 FRONT_ROT 未被破坏
// 流程：载入 matrix.json → 遍历 InstancedMesh 实例矩阵 dump theta → 写 <REG_ARTIFACTS>/orient-thetas.b64
// 产物目录 = 环境变量 REG_ARTIFACTS，缺省 regression/tmp（与 shot_server.py / check.py 一致）
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..')
const ART = process.env.REG_ARTIFACTS || join(ROOT, 'regression', 'tmp')
mkdirSync(ART, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
const errs = []
page.on('pageerror', e => errs.push(String(e)))

await page.goto('http://localhost:8937/%E7%BB%B4%E7%BA%B3%E4%B9%90%E5%9B%AD_%E7%A6%BB%E7%BA%BF%E6%B8%B2%E6%9F%93%E5%99%A8.html', { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => !!window.__vena, null, { timeout: 60000 })

const res = await page.evaluate(async () => {
  const v = window.__vena
  const blob = await (await fetch('regression/orient_matrix/matrix.json?ts=' + Date.now())).blob()
  await v.loadFile(new File([blob], 'orient_matrix.json', { type: 'application/json' }))
  v.focusTo({ level: 'park' })
  await new Promise(r => setTimeout(r, 1500))
  const dump = []
  v.scene.traverse(function (o) {
    if (o.isInstancedMesh && o.instanceMatrix) {
      const nm = o.name || ''
      if (nm.indexOf('inst:') !== 0) return
      const a = o.instanceMatrix.array
      for (let i = 0; i < o.count; i++) {
        const b = i * 16
        dump.push([nm.slice(5), i,
          Math.round(a[b + 12] * 10) / 10,
          Math.round(a[b + 14] * 10) / 10,
          Math.round(Math.atan2(-a[b + 2], a[b + 0]) * 180 / Math.PI)].join('@'))
      }
    }
  })
  return { text: dump.join('\n'), n: dump.length }
})

console.log('dump 行数:', res.n)
const thetaPath = join(ART, 'orient-thetas.b64')
writeFileSync(thetaPath, res.text)
if (errs.length) console.log('页面错误:', errs.slice(0, 3))
await browser.close()
console.log('→ 已写', thetaPath)
