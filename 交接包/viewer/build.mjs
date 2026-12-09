// 构建单文件离线渲染器：内联 three.js（core+module 拼接去 ESM 壳）+ 园区 JSON + 渲染器源码。
// 产物：工作区根目录 MAIBuild.html（双击即开，无需联网/服务/AI）。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname, join, posix } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const threeDir = join(root, 'vena-park/node_modules/three/build')
const outArg = process.argv.find(a => a.startsWith('--out='))
const out = outArg ? outArg.slice('--out='.length) : join(root, 'MAIBuild.html')

// ---- three.core.js：末尾 export 改 return，包一层 IIFE ----
let core = readFileSync(join(threeDir, 'three.core.js'), 'utf8')
let coreExport = core.match(/export\s*\{([\s\S]*?)\}\s*;\s*$/)
if (!coreExport) throw new Error('three.core.js 末尾 export 未找到')
core = core.slice(0, coreExport.index) + 'return {' + coreExport[1] + '};'

// ---- three.module.js：import 行改为从 __core 解构 / re-export 行删除 / 末尾 export 改 return ----
const modLines = readFileSync(join(threeDir, 'three.module.js'), 'utf8').split('\n')
let body = []
let importDone = false
for (const line of modLines) {
  if (!importDone && /^import\s*\{/.test(line)) {
    body.push(line.replace(/^import\s*\{/, 'const { ').replace(/\}\s*from\s*'\.\/three\.core\.js';?$/, '} = __core;'))
    importDone = true
    continue
  }
  if (/^export\s*\{[^}]*\}\s*from\s*'\.\/three\.core\.js';?$/.test(line)) continue
  body.push(line)
}
if (!importDone) throw new Error('three.module.js import 行未找到')
let mod = body.join('\n')
const modExport = mod.match(/export\s*\{([\s\S]*?)\}\s*;\s*$/)
if (!modExport) throw new Error('three.module.js 末尾 export 未找到')
mod = mod.slice(0, modExport.index) + 'return {' + modExport[1] + '};'

const threeIife = 'window.THREE = (function () {\n'
  + 'const __core = (function () {\n' + core + '\n})();\n'
  + 'const __mod = (function () {\n' + mod + '\n})();\n'
  + 'return Object.assign({}, __core, __mod);\n})();'

// ---- GLTFExporter：import 改为从全局 THREE 解构，包 IIFE 注入 window.GLTFExporter ----
let exp = readFileSync(join(threeDir, '../examples/jsm/exporters/GLTFExporter.js'), 'utf8')
const expExport = exp.match(/export\s*\{\s*GLTFExporter\s*\}\s*;\s*$/)
if (!expExport) throw new Error('GLTFExporter 的 export 未找到')
exp = exp.slice(0, expExport.index)
const expImport = exp.match(/import\s*\{([\s\S]*?)\}\s*from\s*'three';/)
if (!expImport) throw new Error('GLTFExporter 的 import 未找到')
const expNames = expImport[1]
exp = exp.slice(0, expImport.index) + exp.slice(expImport.index + expImport[0].length)
const exporterIife = 'window.GLTFExporter = (function () {\n'
  + 'const {' + expNames + '} = THREE;\n'
  + exp + '\nreturn GLTFExporter;\n})();'

// ---- 通用 ESM 模块 → IIFE 本体（import 块替换为 const 解构，末尾 export 块改 return）----
function moduleToIifeBody(src, label) {
  let m
  while ((m = src.match(/^import\s*\{([\s\S]*?)\}\s*from\s*'([^']+)';?\s*$/m))) {
    const from = m[2]
    const repl = from === 'three' ? 'const {' + m[1] + '} = THREE;'
      : from.endsWith('BufferGeometryUtils.js') ? 'const {' + m[1] + '} = __BGU;'
      : '' // 文档注释里的自引用示例，删除
    src = src.slice(0, m.index) + repl + src.slice(m.index + m[0].length)
  }
  const ex = src.match(/export\s*\{([\s\S]*?)\}\s*;\s*$/)
  if (!ex) throw new Error(label + ' 的 export 未找到')
  return src.slice(0, ex.index) + 'return {' + ex[1] + '};'
}

// ---- GLTFLoader（含 BufferGeometryUtils 依赖）：包 IIFE 注入 window.GLTFLoader ----
const bguSrc = readFileSync(join(threeDir, '../examples/jsm/utils/BufferGeometryUtils.js'), 'utf8')
const loaderSrc = readFileSync(join(threeDir, '../examples/jsm/loaders/GLTFLoader.js'), 'utf8')
const loaderIife = 'window.GLTFLoader = (function () {\n'
  + 'const __BGU = (function () {\n' + moduleToIifeBody(bguSrc, 'BufferGeometryUtils') + '\n})();\n'
  + 'const __loader = (function () {\n' + moduleToIifeBody(loaderSrc, 'GLTFLoader') + '\n})();\n'
  + 'return __loader.GLTFLoader;\n})();'

// ---- vendored three addons（三期 S1 环境光 / S2 后处理）：默认内联为 window.THREE_ADDONS（--no-addons 可关，调试用） ----
// 源码在 vena-park/vendor/three-addons/（由 tools/vendor_three_addons.mjs 从官方 r186 tarball vendored），
// 与 node_modules/three 的裁剪版解耦：升级 three 时重新 vendor 一次即可。
const WITH_ADDONS = !process.argv.includes('--no-addons')

function buildAddonsIife() {
  const dir = join(root, 'vena-park/vendor/three-addons')
  const manifestPath = join(dir, 'MANIFEST.json')
  if (!existsSync(manifestPath)) throw new Error('缺 vendor/three-addons/MANIFEST.json，先跑 node tools/vendor_three_addons.mjs')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const known = new Set(manifest.files)
  const impRe = /^import\s*\{([\s\S]*?)\}\s*from\s*'([^']+)';?\s*$/gm
  const body = new Map()
  const order = []
  const visiting = new Set()

  function visit(rel) {
    if (body.has(rel)) return
    if (!known.has(rel)) throw new Error(`MANIFEST 未声明 ${rel}（重新 vendor）`)
    if (visiting.has(rel)) throw new Error(`addon 循环依赖: ${rel}`)
    visiting.add(rel)
    let src = readFileSync(join(dir, rel), 'utf8')
    const deps = []
    src = src.replace(impRe, (_m, names, spec) => {
      if (spec === 'three') return `const {${names}} = THREE;`
      if (!spec.startsWith('.')) throw new Error(`${rel} 依赖了非 three 的包: ${spec}（vendored addon 必须自包含）`)
      const target = posix.normalize(posix.join(posix.dirname(rel), spec))
      deps.push(target)
      return `const {${names}} = __mod[${JSON.stringify(target)}];`
    })
    const ex = src.match(/export\s*\{([\s\S]*?)\}\s*;\s*$/)
    if (!ex) throw new Error(`${rel} 的 export 未找到`)
    src = src.slice(0, ex.index) + 'return {' + ex[1] + '};'
    for (const d of deps) visit(d) // 先保证依赖排在前面
    body.set(rel, src)
    order.push(rel)
    visiting.delete(rel)
  }
  for (const e of manifest.entries) visit(e)

  let code = '// three r' + manifest.version + ' addons（vendored，按依赖拓扑序内联）\n'
    + 'window.THREE_ADDONS = (function () {\nconst __mod = Object.create(null);\n'
  for (const rel of order) {
    code += '\n// ---- ' + rel + ' ----\n'
      + `__mod[${JSON.stringify(rel)}] = (function () {\n${body.get(rel)}\n})();\n`
  }
  code += '\nconst __exports = {};\n'
    + order.map(r => `Object.assign(__exports, __mod[${JSON.stringify(r)}]);`).join('\n')
    + '\nreturn __exports;\n})();'
  return code
}

const addonsIife = WITH_ADDONS ? buildAddonsIife() : ''
const addonsScript = WITH_ADDONS ? '<script>\n' + addonsIife + '\n</script>\n' : ''

// ---- furnish 规则 JSON（内嵌为 script 标签，viewer 启动时解析）----
const furnishRules = readFileSync(join(root, 'furnish_rules.json'), 'utf8')
const assetReg = readFileSync(join(root, 'asset_registry.json'), 'utf8')

// ---- furnish 引擎（剥 shebang 与 node:fs 导入；export 改 return；包 IIFE 注入 window.FurnishEngine）----
// CLI 守卫（__isNodeCli）在浏览器下自动为 false，不会触碰 fs/process。
let engineSrc = readFileSync(join(root, 'furnish_engine.mjs'), 'utf8')
engineSrc = engineSrc.replace(/^#!\/usr\/bin\/env node\n/, '')
if (!/^import fs from 'node:fs'[^\n]*\n/m.test(engineSrc)) throw new Error('furnish_engine 的 import fs 行未找到')
engineSrc = engineSrc.replace(/^import fs from 'node:fs'[^\n]*\n/m, '')
// export 块在文件中段（其后是 node CLI 守卫块，浏览器下守卫为 false 不会执行）：
// 把 export 改 return 后，return 之后的 CLI 代码在浏览器 IIFE 内成为不可达代码，合法且安全。
const engExport = engineSrc.match(/export\s*\{([\s\S]*?)\}\s*;?/)
if (!engExport) throw new Error('furnish_engine 的 export 未找到')
engineSrc = engineSrc.slice(0, engExport.index) + 'return {' + engExport[1] + '};' + engineSrc.slice(engExport.index + engExport[0].length)
const engineIife = 'window.FurnishEngine = (function () {\n' + engineSrc + '\n})();'

// ---- 陈设清单导出（同构模块：node CLI 与浏览器共用一份逻辑）----
// 剥掉 node:fs / node:path 两行静态导入；export 改 return 后包 IIFE 注入 window.ScheduleExport
let schedSrc = readFileSync(join(root, 'tools/schedule.mjs'), 'utf8')
schedSrc = schedSrc.replace(/^import \{[^}]*\} from 'node:(fs|path)';?\n/gm, '')
schedSrc = schedSrc.replace(/import\.meta\.url/g, "'file:///browser'")
const schedExport = schedSrc.match(/export\s*\{([\s\S]*?)\}\s*;?/)
if (!schedExport) throw new Error('tools/schedule.mjs 的 export 未找到')
schedSrc = schedSrc.slice(0, schedExport.index) + 'return {' + schedExport[1] + '};' + schedSrc.slice(schedExport.index + schedExport[0].length)
const scheduleIife = 'window.ScheduleExport = (function () {\n' + schedSrc + '\n})();'

// ---- 陈设体检（浏览器侧）：剥 node 依赖，朝向表从已内联的 FurnishEngine 取，尺寸从规则库取 ----
const auditRaw = readFileSync(join(root, 'tools/audit.mjs'), 'utf8') // 原文：剥 import 前先留一份，用来生成注入表
let auditSrc = auditRaw
auditSrc = auditSrc.replace(/^import \{[^}]*\} from 'node:(fs|path|url)';?\n/gm, '')
auditSrc = auditSrc.replace(/^import \{[^}]*\} from '\.\.\/furnish_engine\.mjs';?\n/gm, '')
auditSrc = auditSrc.replace(/import\.meta\.url/g, "'file:///browser'") // CLI 块在浏览器不可达，但 import.meta 是语法错误
const audExport = auditSrc.match(/export\s*\{([\s\S]*?)\}\s*;?/)
if (!audExport) throw new Error('tools/audit.mjs 的 export 未找到')
auditSrc = auditSrc.slice(0, audExport.index) + 'return {' + audExport[1] + '};' + auditSrc.slice(audExport.index + audExport[0].length)
// 注入的引擎符号：直接从引擎的 export 表生成，避免「引擎加了导出、这里忘了补」导致浏览器端 ReferenceError
const engineExports = (() => {
  // 注意：engineSrc 此时已把 export 改成了 return，所以要从磁盘重读原始文件取导出表
  const engineRaw = readFileSync(join(root, 'furnish_engine.mjs'), 'utf8')
  const m = engineRaw.match(/export\s*\{([\s\S]*?)\}/)
  if (!m) throw new Error('furnish_engine.mjs 的 export 未找到')
  return m[1].split(',').map((x) => x.trim()).filter(Boolean)
})()
const auditEngineImports = (auditRaw.match(/import \{([^}]*)\} from '\.\.\/furnish_engine\.mjs'/) || [, ''])[1]
  .split(',').map((x) => x.trim()).filter(Boolean)
const missing = auditEngineImports.filter((n) => !engineExports.includes(n))
if (missing.length) throw new Error('audit.mjs 引用了引擎未导出的符号: ' + missing.join(', '))
const auditIife = 'window.AuditTool = (function () {\n'
  + `const { ${auditEngineImports.join(', ')} } = window.FurnishEngine;\n`
  + auditSrc + '\n})();'


// ---- 园区工具（浏览器侧）：与 CLI 共用 tools/park_tools.mjs（多具名导出 → 末尾返回对象）----
const parkRaw = readFileSync(join(root, 'tools/park_tools.mjs'), 'utf8')
let parkSrc = parkRaw
parkSrc = parkSrc.replace(/^import [^\n]*from 'node:[^']*';?\n/gm, '')
parkSrc = parkSrc.replace(/^import \{[^}]*\} from '\.\.\/furnish_engine\.mjs';?\n/gm, '')
parkSrc = parkSrc.replace(/(^|\n)export function /g, '$1function ')
const parkExports = [...parkRaw.matchAll(/export function (\w+)/g)].map((m) => m[1])
const parkEngineImports = (parkRaw.match(/import \{([^}]*)\} from '\.\.\/furnish_engine\.mjs'/) || [, ''])[1]
  .split(',').map((x) => x.trim()).filter(Boolean)
const parkMissing = parkEngineImports.filter((n) => !engineExports.includes(n))
if (parkMissing.length) throw new Error('park_tools.mjs 引用了引擎未导出的符号: ' + parkMissing.join(', '))
const parkIife = 'window.ParkTools = (function () {\n'
  + `const { ${parkEngineImports.join(', ')} } = window.FurnishEngine;\n`
  + parkSrc + `\nreturn { ${parkExports.join(', ')} };\n})();`

// ---- 数据与渲染器源码 ----
// 内嵌规格（部署契约 2026-12-07）：
//   公版 MAIBuild.html          = 不内嵌任何项目规格（默认行为）
//   项目交付 MAIBuild-<key>.html = 显式 --spec=<JSON> --out=项目产物/MAIBuild-<key>.html
// 所以默认不内嵌；带 --spec 却没给 --out 时直接报错，避免把项目构建写进公版产物的位置。
const specArg = process.argv.find((a) => a.startsWith('--spec='))
const specPath = specArg && specArg.slice('--spec='.length) !== 'none' ? resolve(specArg.slice('--spec='.length)) : null
if (specPath && out === join(root, 'MAIBuild.html')) {
  throw new Error('拒绝构建：带 --spec 但 --out 指向公版 MAIBuild.html。\n'
    + '  项目产物请用：node viewer/build.mjs --spec=' + specArg.slice('--spec='.length)
    + ' --out=项目产物/MAIBuild-<key>.html\n'
    + '  公版请用：bash tools/publish.sh')
}
const inlineSpec = specPath ? readFileSync(specPath, 'utf8') : null
// 演示园区（3.58MB）：默认**不内嵌**。
// 公版按契约是欢迎页（打开即用、拖 JSON），内嵌演示会让每次打开多传 3.5MB；
// 需要示例时由欢迎页按钮按需 fetch /park-data.json（部署目录有该文件）。
// 项目产物的默认场景来自 yp-spec，也不需要演示数据。
const json = '{}'
// 内嵌规格指纹：页面保存回写时带上，服务端/下次构建据此判断修改是基于哪一版模型
const specHash = inlineSpec ? createHash('sha256').update(inlineSpec).digest('hex').slice(0, 16) : ''
// 真实天空照片（CC0，Poly Haven · kloppenheim_06_puresky，2048×1024 JPEG q84 ≈110KB）
// 内联成 data URI：gzip 后体积基本不变（约 +110KB），换来真实云层与天光
const skyAssetPath = join(root, 'viewer/assets/sky_day.jpg')
const skyDataUri = existsSync(skyAssetPath)
  ? 'data:image/jpeg;base64,' + readFileSync(skyAssetPath).toString('base64')
  : ''
const viewer = readFileSync(join(root, 'viewer/viewer.js'), 'utf8')

for (const [name, src] of [['three', threeIife], ['exporter', exporterIife], ['json', json], ['viewer', viewer], ['furnish-rules', furnishRules], ['asset-registry', assetReg], ['furnish-engine', engineIife], ['schedule', scheduleIife], ['audit', auditIife], ['park-tools', parkIife], ['addons', addonsIife]]) {
  if (src.includes('</script')) throw new Error(name + ' 含 </script，需改用 base64 内联')
}

const skyBoot = skyDataUri ? '<script>window.__SKY_PHOTO=' + JSON.stringify(skyDataUri) + '</scr' + 'ipt>' : ''
const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">\n${skyBoot}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MAIBuild · 园区规格渲染器</title>
<style>
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #c7d8e8;
    font: 13px -apple-system, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; }
  canvas { display: block; }
  #toolbar { position: fixed; top: 10px; left: 10px; z-index: 10; display: flex; gap: 8px; align-items: center;
    background: rgba(22,28,38,.82); color: #eee; padding: 8px 12px; border-radius: 10px;
    backdrop-filter: blur(6px); box-shadow: 0 2px 10px rgba(0,0,0,.25); }
  #toolbar button, #toolbar label.btn { background: #3b6ea5; border: 0; color: #fff; padding: 5px 12px;
    border-radius: 6px; cursor: pointer; font-size: 13px; }
  #toolbar button:hover, #toolbar label.btn:hover { background: #4a80bd; }
  #toolbar button:disabled { background: #4a5568; color: #8fa3bd; cursor: default; }
  #toolbar .chk { display: flex; gap: 4px; align-items: center; cursor: pointer; user-select: none; }
  #toolbar #status { color: #9fd08a; font-size: 12px; }
  #toolbar .grp { display: flex; gap: 6px; align-items: center; padding-left: 8px; margin-left: 2px;
    border-left: 1px solid rgba(255,255,255,.22); }
  #toolbar .grp:first-child { border-left: 0; padding-left: 0; }
  #toolbar #src { color: #8fa3bd; font-size: 12px; }
  #toolbar button.sync { background: #2f7d5b; }
  #toolbar button.sync:hover { background: #3a9a70; }
  #toolbar button.sync.busy { background: #4a5568; cursor: progress; }
  #info { position: fixed; top: 64px; right: 10px; z-index: 10; width: 280px; display: none;
    max-height: calc(100vh - 90px); overflow-y: auto;
    background: rgba(22,28,38,.88); color: #eee; border-radius: 10px; padding: 12px 14px;
    backdrop-filter: blur(6px); box-shadow: 0 2px 10px rgba(0,0,0,.25); }
  #info-title { font-weight: 700; font-size: 15px; margin-bottom: 8px; }
  #info .sec { margin: 10px 0 4px; font-weight: 700; font-size: 12px; color: #7fb0e0;
    border-bottom: 1px solid rgba(127,176,224,.35); padding-bottom: 3px;
    cursor: pointer; user-select: none; display: flex; justify-content: space-between; align-items: center; }
  #info .sec:hover { color: #a8d0f5; }
  #info .sec::after { content: '▾'; font-size: 10px; opacity: .65; transition: transform .15s; }
  #info .sec.collapsed::after { transform: rotate(-90deg); }
  #info .sec-body { padding-top: 2px; }
  #info .sec-body.hide { display: none; }
  #info .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 3px 0;
    border-bottom: 1px dashed rgba(255,255,255,.12); }
  #info .row span { color: #a9b8cc; flex-shrink: 0; }
  #info .row b { text-align: right; }
  #info .row.edit input, #info .row.edit select { width: 120px; background: #10151d; color: #eee;
    border: 1px solid #3a4a5e; border-radius: 5px; padding: 3px 6px; font-size: 12px; }
  #info .row.edit input:focus, #info .row.edit select:focus { outline: none; border-color: #7fb0e0; }
  #info .note { margin-top: 8px; color: #c9b37e; font-size: 12px; line-height: 1.5; }
  #btn-export.dirty { background: #b57a3b; box-shadow: 0 0 0 2px rgba(255,190,90,.5); }
  #btn-save { background: #2e7d4f; color: #fff; }
  #btn-night.on { background: #7a5cb0; box-shadow: 0 0 0 2px rgba(160,130,255,.5); }
  #toast { position: fixed; bottom: 44px; left: 50%; transform: translateX(-50%);
    background: rgba(22,28,38,.92); color: #fff; padding: 8px 18px; border-radius: 8px;
    opacity: 0; transition: opacity .3s; z-index: 30; pointer-events: none; font-size: 13px; }
  .op { border: 1px solid rgba(255,255,255,.14); border-radius: 8px; padding: 6px; margin: 6px 0; }
  .op-head { display: flex; gap: 6px; }
  .op-head input { flex: 1; }
  .op-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 4px; }
  .op-grid label { font-size: 11px; color: #a9b8cc; }
  .op-grid input, .op-grid select, .op-head input { width: 100%; background: #10151d; color: #eee;
    border: 1px solid #3a4a5e; border-radius: 5px; padding: 2px 5px; font-size: 12px; box-sizing: border-box; }
  .op-grid input:focus, .op-grid select:focus, .op-head input:focus { outline: none; border-color: #7fb0e0; }
  .op-del { background: #8a3b3b; color: #fff; border: 0; border-radius: 5px; padding: 2px 8px; cursor: pointer; }
  .op-add { width: 100%; background: #2c4a66; color: #fff; border: 0; border-radius: 6px;
    padding: 6px; margin-top: 4px; cursor: pointer; }
  .crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 13px;
    padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,.14); margin-bottom: 6px; }
  .crumb { color: #7fb0e0; cursor: pointer; }
  .crumb:hover { text-decoration: underline; }
  .crumbs .sep { color: #5a6a7e; }
  .hint { color: #8a99ad; font-size: 11px; margin-bottom: 4px; }
  #info .row.nav { cursor: pointer; border-radius: 6px; padding: 4px 6px; }
  #info .row.nav:hover { background: rgba(127,176,224,.12); }
  #info .row .mut { color: #7d8ca0; font-style: normal; font-size: 11px; }
  .mini { background: #8a3b3b; color: #fff; border: 0; border-radius: 5px;
    padding: 1px 7px; cursor: pointer; flex-shrink: 0; }
  .op-del.wide { width: 100%; padding: 6px; margin-top: 8px; }
  .cmdin { width: 100%; box-sizing: border-box; background: #10151d; color: #eee;
    border: 1px solid #3a4a5e; border-radius: 5px; padding: 5px 6px; font-size: 12px; margin-top: 4px; }
  .cmdin:focus { outline: none; border-color: #7fb0e0; }
  #dropzone { position: fixed; inset: 0; z-index: 20; display: none; align-items: center; justify-content: center;
    background: rgba(30,60,100,.35); color: #fff; font-size: 22px; font-weight: 700;
    border: 4px dashed rgba(255,255,255,.7); pointer-events: none; }
  #welcome { position: fixed; inset: 0; z-index: 5; display: none; align-items: center; justify-content: center;
    pointer-events: none; }
  #welcome .card { background: rgba(22,28,38,.78); color: #eee; border-radius: 14px; padding: 28px 40px;
    text-align: center; backdrop-filter: blur(6px); box-shadow: 0 4px 24px rgba(0,0,0,.3); }
  #welcome h1 { margin: 0 0 6px; font-size: 22px; }
  #welcome p { margin: 4px 0; color: #a9b8cc; }
  #file { display: none; }
  #help { position: fixed; bottom: 10px; left: 10px; z-index: 10; color: rgba(255,255,255,.75);
    background: rgba(22,28,38,.6); padding: 5px 10px; border-radius: 8px; font-size: 12px; }
</style>
</head>
<body>
${inlineSpec ? '<script id="yp-spec" type="application/json" data-hash="' + specHash + '">\n' + inlineSpec.replace(/<\/script>/gi, '<\\/script>') + '\n</script>' : ''}
<div id="toolbar">
  <span class="grp">
    <button id="btn-open">打开 JSON…</button>
    <input id="file" type="file" accept=".json,.glb,application/json,model/gltf-binary">
    <button id="btn-demo">示例</button>
    <button id="btn-save">保存</button>
    <button id="btn-export">另存为…</button>
    <button id="btn-sync" class="sync" title="把当前规格存回服务器（/api/yp-spec），代理可直接读取并作为下一版调整的基础">☁ 存回服务器</button>
  </span>
  <span class="grp">
    <button id="btn-fx" title="画质链路：环境光 + 接触阴影（夜景加辉光）；关掉=直渲对比">✨ 画质</button>
    <button id="btn-night" title="切换夜间光照：熄日光、点亮灯具真光源、点亮建筑窗">🌙 夜景</button>
    <button id="btn-section" title="剖切：沿 X/Z 方向切一刀看内部（再点关闭）">✂ 剖切</button>
    <button id="btn-struct" title="结构件显示/隐藏（规格里有 建筑.结构 时生效）">⬚ 结构</button>
    <button id="btn-teardown" title="改造视角：绿=可拆 · 红=承重（依据构件清单的 承重/可拆 标记）">🧱 可拆</button>
    <button id="btn-reset" title="回到初始视角">复位视角</button>
    <label class="chk"><input id="chk-labels" type="checkbox" checked>标注</label>
  </span>
  <span class="grp">
    <button id="btn-explode" title="楼栋分层炸散：把当前楼栋的各层摊开，点某层楼板即可进入该层">🧨 炸散</button>
    <button id="btn-check" title="只读自检：朝向表一致性 / 尺寸覆盖 / 引擎件与手工件构成">✅ 自检</button>
    <button id="btn-audit" title="陈设体检（室内 7 条 + 户外 5 条），导出问题清单 CSV">🔍 体检</button>
    <button id="btn-sheet" title="房间面积 / 陈设清单 / 类型汇总 / 造价汇总，4 份 CSV">📊 清单造价</button>
    <button id="btn-glb">导出 GLB</button>
  </span>
  <span class="grp">
    <button id="btn-undo" title="Ctrl+Z">↶</button>
    <button id="btn-redo" title="Ctrl+Shift+Z / Ctrl+Y">↷</button>
  </span>
  <span id="status">初始化…</span>
  <span id="src"></span>
</div>
<div id="toast"></div>
<div id="welcome">
  <div class="card">
    <h1>MAIBuild · 园区渲染器</h1>
    <p>尚未加载 —— 点击左上角「打开 JSON…」选择规格文件（.json / 本渲染器导出的 .glb）</p>
    <p>或直接把 <b>维纳乐园_园区规格.json / .glb</b> 拖入窗口</p>
    <p style="margin-top:14px"><button id="load-demo" style="background:#3b6ea5;border:0;color:#fff;padding:8px 18px;border-radius:8px;cursor:pointer;font-size:14px">载入示例园区（在线）</button></p>
  </div>
</div>
<div id="info"><div id="info-title"></div><div id="info-body"></div></div>
<div id="dropzone">松开以加载园区规格 JSON / GLB</div>
<div id="help">左键旋转 · 滚轮缩放 · 右键/Shift 平移 · 点击建筑→楼层→房间逐层下钻 · Esc 回园区 · Ctrl+Z 撤销 / Ctrl+Shift+Z 重做</div>
<script id="spec-data" type="application/json">
${json.trim()}
</script>
<script id="furnish-rules" type="application/json">
${furnishRules.trim()}
</script>
<script id="asset-registry" type="application/json">
${assetReg.trim()}
</script>
<script>
${engineIife}
${scheduleIife}
${auditIife}
${parkIife}
</script>
<script>
${threeIife}
</script>
<script>
${exporterIife}
</script>
<script>
${loaderIife}
</script>
${addonsScript}<script>
${viewer}
</script>
</body>
</html>
`
writeFileSync(out, html)
console.log('已生成', out, (html.length / 1024 / 1024).toFixed(2) + ' MB' + (specHash ? ` · 内嵌规格 ${specPath} ${(inlineSpec.length / 1024).toFixed(0)} KB · hash ${specHash}` : ' · 无内嵌规格'))
