// addons 构建冒烟测试：证明 `node viewer/build.mjs --addons` 产出的单文件里
// window.THREE_ADDONS 真的可用（EffectComposer 后处理链 + PMREM/RoomEnvironment 环境光）。
// 只验「API 能构造、能跑一帧、渲染器自身仍能启动」，不产像素基线（SwiftShader ≠ GPU，不可比）。
// 用法：node regression/headless/addons_smoke.mjs <构建产物 html>
import { launchBrowser } from './browser.mjs'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const file = process.argv[2]
if (!file || !existsSync(file)) {
  console.error('用法: node regression/headless/addons_smoke.mjs <html>')
  process.exit(1)
}

const args = [
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--disable-dev-shm-usage',
  '--no-sandbox',
]

const browser = await launchBrowser({ headless: true, args })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error') errors.push('[console] ' + m.text().slice(0, 300)) })

await page.goto('file://' + resolve(file), { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => !!(window.THREE && window.THREE_ADDONS), null, { timeout: 60000 })

const result = await page.evaluate(() => {
  const A = window.THREE_ADDONS, T = window.THREE
  const need = ['EffectComposer', 'RenderPass', 'ShaderPass', 'OutputPass', 'UnrealBloomPass', 'SMAAPass', 'GTAOPass', 'RoomEnvironment', 'Pass']
  const missing = need.filter(n => typeof A[n] !== 'function')
  const out = { missing, canvas: !!document.querySelector('canvas'), vena: typeof window.__vena }
  if (missing.length) return out

  const host = document.createElement('canvas')
  const renderer = new T.WebGLRenderer({ canvas: host, antialias: true })
  renderer.setSize(320, 240, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  scene.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x888888 })))
  const camera = new T.PerspectiveCamera(45, 4 / 3, 0.1, 100)
  camera.position.set(2, 2, 3)
  camera.lookAt(0, 0, 0)

  try {
    const composer = new A.EffectComposer(renderer)
    composer.addPass(new A.RenderPass(scene, camera))
    composer.addPass(new A.UnrealBloomPass(new T.Vector2(320, 240), 0.4, 0.6, 0.85))
    composer.addPass(new A.GTAOPass(scene, camera, 320, 240))
    composer.addPass(new A.SMAAPass(320, 240))
    composer.addPass(new A.OutputPass())
    composer.render()
    out.composer = 'ok'
  } catch (e) { out.composer = 'ERR ' + e.message }

  try {
    const env = new A.RoomEnvironment()
    const pmrem = new T.PMREMGenerator(renderer)
    const tex = pmrem.fromScene(env, 0.04).texture
    out.pmrem = tex && tex.isTexture ? 'ok' : 'ERR 非纹理'
    if (tex && tex.isTexture) scene.environment = tex
  } catch (e) { out.pmrem = 'ERR ' + e.message }

  renderer.dispose()
  return out
})

await browser.close()

console.log(JSON.stringify(result, null, 2))
if (errors.length) {
  console.log('⚠️ 页面错误（前 5 条）:')
  for (const e of errors.slice(0, 5)) console.log('   ', e)
}
const ok = !result.missing.length && result.composer === 'ok' && result.pmrem === 'ok'
  && result.canvas && result.vena === 'object'
console.log(ok ? '✓ addons 冒烟测试 PASS' : '✗ addons 冒烟测试 FAIL')
process.exit(ok ? 0 : 1)
