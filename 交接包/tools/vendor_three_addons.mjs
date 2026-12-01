#!/usr/bin/env node
// 把 three 官方 examples/jsm 里的指定 addon 连同依赖闭包，vendored 进 vena-park/vendor/three-addons/。
// 为什么需要：node_modules/three 是裁剪包（只剩 exporters/loaders/utils），且项目要「离线可构建、产物单文件」，
// 所以 postprocessing/shaders/environments 这类 addon 必须随仓库走，再由 viewer/build.mjs 用自研 IIFE 打包器内联。
//
// 用法：node tools/vendor_three_addons.mjs <three-tarball-解压目录前的 examples/jsm 路径>
//   例：npm pack three@0.186.0 && tar xzf three-0.186.0.tgz -C /tmp/three186
//       node tools/vendor_three_addons.mjs /tmp/three186/package/examples/jsm
// 版本必须与 vena-park/node_modules/three/package.json 的 version 一致，脚本会校验。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..')
const DEST = join(ROOT, 'vena-park/vendor/three-addons')

// 入口清单：三期 S1（环境光/IBL）+ S2（后处理）需要的全套
const ENTRIES = [
  'environments/RoomEnvironment.js',
  'postprocessing/EffectComposer.js',
  'postprocessing/RenderPass.js',
  'postprocessing/ShaderPass.js',
  'postprocessing/MaskPass.js',
  'postprocessing/OutputPass.js',
  'postprocessing/UnrealBloomPass.js',
  'postprocessing/SMAAPass.js',
  'postprocessing/GTAOPass.js',
]

const srcRoot = process.argv[2]
if (!srcRoot) {
  console.error('用法: node tools/vendor_three_addons.mjs <path-to-示例 jsm 目录>')
  process.exit(1)
}

const wantVer = JSON.parse(readFileSync(join(ROOT, 'vena-park/node_modules/three/package.json'), 'utf8')).version
// 源目录版本校验（examples/jsm 根旁没有 package.json，退一层取）
const srcPkg = join(srcRoot, '..', '..', 'package.json')
if (existsSync(srcPkg)) {
  const gotVer = JSON.parse(readFileSync(srcPkg, 'utf8')).version
  if (gotVer !== wantVer) {
    console.error(`✗ 版本不匹配：vendored 目标 ${wantVer}，源 ${gotVer}`)
    process.exit(1)
  }
  console.log(`源版本 ${gotVer} ✓`)
}

// 去注释：three 的 addon 文件头部 JSDoc 里有自引用示例（'three/addons/...'），会干扰依赖扫描
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const seen = new Map() // relPath -> 依赖的 relPath[]
function resolveImports(file) {
  const s = stripComments(readFileSync(file, 'utf8'))
  const deps = []
  for (const m of s.matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) {
    deps.push(relative(srcRoot, resolve(dirname(file), m[1])).split('\\').join('/'))
  }
  return deps
}
function walk(rel) {
  if (seen.has(rel)) return
  const abs = join(srcRoot, rel)
  if (!existsSync(abs)) throw new Error('缺失依赖文件: ' + rel)
  const deps = resolveImports(abs)
  seen.set(rel, deps)
  for (const d of deps) walk(d)
}
for (const e of ENTRIES) walk(e)

// 只接受 'three' 或闭包内相对路径的 import——出现第三方包就报错（防悄悄引入依赖）
for (const [rel, deps] of seen) {
  const s = stripComments(readFileSync(join(srcRoot, rel), 'utf8'))
  for (const m of s.matchAll(/from\s+'([^']+)'/g)) {
    const spec = m[1]
    if (spec === 'three' || spec.startsWith('.')) continue
    throw new Error(`${rel} 依赖了非 three 的包: ${spec}`)
  }
}

mkdirSync(DEST, { recursive: true })
const files = [...seen.keys()].sort()
for (const rel of files) {
  const out = join(DEST, rel)
  mkdirSync(dirname(out), { recursive: true })
  copyFileSync(join(srcRoot, rel), out)
}
copyFileSync(join(srcRoot, '..', '..', 'LICENSE'), join(DEST, 'LICENSE'))

const manifest = {
  version: wantVer,
  source: `https://registry.npmjs.org/three/-/three-${wantVer}.tgz → examples/jsm`,
  entries: ENTRIES,
  files,
}
writeFileSync(join(DEST, 'MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`✓ vendored ${files.length} 个文件 → ${relative(ROOT, DEST)}`)
for (const f of files) console.log('   ', f)
