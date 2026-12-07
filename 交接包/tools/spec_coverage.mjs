#!/usr/bin/env node
// 规格落地检查：找出「JSON 里有、渲染器不消费」的字段。
// 动机：分析层（图纸提取 / 构件校正）常常已经产出数据，但表现层（schema + 渲染器）没接；
//       这类缺口不影响回归像素、也不报错，只能靠静态对照发现（柱/梁/墙 就是这么漏的）。
// 用法：node tools/spec_coverage.mjs <spec.json> [--strict] [--json]
//   --strict：存在「非元数据」的未消费字段时退出码 1（可进快闸门）
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const strict = process.argv.includes('--strict')
const asJson = process.argv.includes('--json')
if (!args.length) { console.error('用法: node tools/spec_coverage.mjs <spec.json> [--strict] [--json]'); process.exit(2) }

const specFile = args[0]
if (!existsSync(specFile)) { console.error('文件不存在: ' + specFile); process.exit(2) }
const spec = JSON.parse(readFileSync(specFile, 'utf8'))
const viewer = readFileSync(join(root, 'viewer/viewer.js'), 'utf8')

// 分类规则：决定"未消费"到底该怎么算
//  META   —— 元数据/说明，本就不该进渲染器
//  BAKED  —— 源数据已烘焙进别的字段（如 门窗定位规则 → 门窗记录.水平定位），不是缺口
//  其余   —— 真缺口：数据该被渲染或清单消费，但渲染器/清单里没有
const META = /^(文件说明|坐标系|数据来源与置信度|不包含|用途|版本|生成方式|修正说明|_说明|说明|名称|依据|置信度|总尺寸|总宽|总深|宽|深|东西总宽|西区宽|西区深|东区宽|东区深)$/
const META_PATH = /\/(文件说明|坐标系|数据来源与置信度|全局建模规则\/不包含|_说明|说明|摆件模板库)/
const BAKED_PATH = /\/(门窗\/定位规则|门窗\/立面长度闭合校验|门窗\/各建筑数量)|立面$/
// 容器键：渲染器是「遍历字典」消费的（建筑按 id、摆件模板按名、材质表按键），
// 名字不出现在源码里不等于没用；只有"声明了却从未被赋予几何"的材质才算缺口（单独标注）。
const CONTAINER_PATH = /^\/(园区\/建筑|摆件模板库)\/[^/]+$/

const leaves = new Map() // key -> Set(path)
function walk(o, path, depth = 0) {
  if (depth > 6) return
  if (Array.isArray(o)) { if (o.length) walk(o[0], path + '[]', depth + 1); return }
  if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      const p = path + '/' + k
      if (!leaves.has(k)) leaves.set(k, new Set())
      leaves.get(k).add(p)
      walk(v, p, depth + 1)
    }
  }
}
walk(spec, '')

const missing = []
for (const [k, paths] of leaves) {
  if (k.startsWith('__')) continue
  if (viewer.includes(k)) continue            // 渲染器源码里出现过 → 视为已消费（近似判定）
  const sample = [...paths][0]
  const meta = META.test(k) || META_PATH.test(sample)
  const baked = !meta && (BAKED_PATH.test(sample) || CONTAINER_PATH.test(sample))
  missing.push({ key: k, path: sample, meta, baked })
}

const real = missing.filter((m) => !m.meta && !m.baked)
if (asJson) console.log(JSON.stringify({ spec: specFile, 未消费总数: missing.length, 其中非元数据: real.length, items: missing }, null, 2))
else {
  console.log(`规格：${specFile}`)
  const bakedN = missing.filter((m) => m.baked).length
  console.log(`字段（叶子名）：${leaves.size} · 渲染器未消费：${missing.length}（元数据 ${missing.filter((m) => m.meta).length} · 已烘焙源数据 ${bakedN} · **真缺口 ${real.length}**）`)
  if (real.length) {
    console.log('\n需关注的未消费字段：')
    const byTop = new Map()
    for (const m of real) {
      const top = m.path.split('/')[1] || '(根)'
      if (!byTop.has(top)) byTop.set(top, [])
      byTop.get(top).push(m)
    }
    for (const [top, list] of byTop) {
      console.log(`  [${top}]`)
      for (const m of list) console.log(`    ${m.key}    ← ${m.path}`)
    }
  }
  console.log('\n判定方式：字段名是否在 viewer/viewer.js 中出现过（近似）。出现但语义不同会漏报，需人工复核。')
}
process.exit(strict && real.length ? 1 : 0)
