// 跨平台 Chromium 启动：
// - Linux：保持原有 SwiftShader 参数（容器/CI 无 GPU）
// - macOS：chrome-headless-shell 在 macOS 上拿不到 WebGL（Playwright 1.49+ 默认用它），
//   改用完整 Chromium 的新 headless 模式 + ANGLE Metal，并去掉 SwiftShader 参数。
import { chromium } from 'playwright'

export async function launchBrowser(options = {}) {
  if (process.platform !== 'darwin') return chromium.launch(options)
  const { args = [], ...rest } = options
  const filtered = args.filter((a) => !/swiftshader|^--use-gl=|^--use-angle=/.test(a))
  return chromium.launch({
    ...rest,
    channel: 'chromium',
    args: ['--enable-gpu', '--use-gl=angle', '--use-angle=metal', '--no-sandbox', ...filtered],
  })
}
