// 本机目检用：按 regression/shots.json 的固定机位截图（不比对基线，只为看图/对比画质改动）
// 用法：PLAYWRIGHT_BROWSERS_PATH=../.pw-browsers node regression/headless/preview.mjs <outdir> [机位名...]
//       （preview.sh 会自动设好该变量；项目已迁到 /host/dsh/apps/3D建模，勿写死 /root 绝对路径）
// 前置：8937 静态服务已起（python3 -m http.server 8937）
import { launchBrowser } from './browser.mjs'
import { readFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outdir = process.argv[2] || '/tmp/shots'
mkdirSync(outdir, { recursive: true })
const want = process.argv.slice(3)
const shots = JSON.parse(readFileSync(join(ROOT, 'regression/shots.json'), 'utf8')).shots
  .filter(s => !want.length || want.includes(s.name))

const browser = await launchBrowser({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[' + m.type() + ']', m.text().slice(0, 240)) })

await page.goto('http://localhost:8937/MAIBuild.html', { waitUntil: 'load', timeout: 120000 })
await page.waitForFunction(() => !!window.__vena, null, { timeout: 120000 })
await page.evaluate(async () => {
  const blob = await (await fetch('维纳乐园_园区规格.json?ts=' + Date.now())).blob()
  await window.__vena.loadFile(new File([blob], 'spec.json', { type: 'application/json' }))
})
console.log('spec loaded')
if (process.env.FX_TUNE) {
  const tune = JSON.parse(process.env.FX_TUNE)
  await page.evaluate(t => window.__vena.fxTune(t), tune)
  console.log('fxTune', JSON.stringify(tune))
}

for (const s of shots) {
  await page.evaluate(({ s }) => { window.__vena.setNight(!!s.night); window.__vena.focusTo(s.focus) }, { s })
  await page.waitForTimeout(1800)
  await page.evaluate(({ s }) => { if (s.cam) window.__vena.setView(s.cam, s.target || [0, 0, 0]) }, { s })
  await page.waitForTimeout(1500)
  const t0 = Date.now()
  await page.locator('canvas').screenshot({ path: join(outdir, s.name + '.png'), timeout: 180000 })
  console.log('  ', s.name, (Date.now() - t0) + 'ms')
}
await browser.close()
console.log('→', outdir)
