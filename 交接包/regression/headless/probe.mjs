// headless WebGL 探针：确认 Chromium(SwiftShader) 能拿到 WebGL2 上下文并读回像素
import { launchBrowser } from './browser.mjs'

const args = [
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--disable-dev-shm-usage',
  '--no-sandbox',
]

const browser = await launchBrowser({ headless: true, args })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.on('console', m => { if (m.type() === 'error') console.log('[page:error]', m.text().slice(0, 200)) })

await page.goto('about:blank')
const info = await page.evaluate(() => {
  const c = document.createElement('canvas')
  c.width = 64; c.height = 64
  const gl = c.getContext('webgl2') || c.getContext('webgl')
  if (!gl) return { ok: false, reason: 'no webgl context' }
  const dbg = gl.getExtension('WEBGL_debug_renderer_info')
  const out = {
    ok: true,
    version: gl.getParameter(gl.VERSION),
    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    dpr: window.devicePixelRatio,
  }
  gl.clearColor(0.2, 0.4, 0.6, 1); gl.clear(gl.COLOR_BUFFER_BIT)
  const px = new Uint8Array(4)
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
  out.pixel = Array.from(px)
  return out
})
console.log(JSON.stringify(info, null, 2))
await browser.close()
process.exit(info.ok ? 0 : 1)
