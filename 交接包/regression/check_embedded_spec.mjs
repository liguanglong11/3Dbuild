// 防退化断言：区分「公版渲染器」与「项目交付产物」两种角色。
//   公版 MAIBuild.html      → 不得内嵌任何项目规格（打开是欢迎页，可拖入任意项目 JSON）
//   项目产物 项目产物/*.html → 必须内嵌该项目规格，指纹与内容一致
// 背景：build.mjs 支持内嵌规格后，误用一个带 --spec 的构建当公版，或反之，
//      都不会被 26 机位像素比对抓到（采集是显式 loadFile 的）。所以用本断言守。
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const RE = /<script id="yp-spec"[^>]*data-hash="([^"]*)"[^>]*>([\s\S]*?)<\/script>/
let bad = 0

// ① 公版：不得内嵌项目规格
const pub = join(root, 'MAIBuild.html')
if (!existsSync(pub)) { console.error('✗ 公版产物不存在：MAIBuild.html'); process.exit(1) }
const pubHtml = readFileSync(pub, 'utf8')
const pubM = pubHtml.match(RE)
if (pubM) {
  let nm = '(解析失败)'
  try { nm = ((JSON.parse(pubM[2].replace(/^\n/, '').replace(/\n$/, '')).文件说明 || {}).名称) || '(无名)' } catch {}
  console.error(`✗ 公版 MAIBuild.html 内嵌了项目规格「${nm}」——公版应打开欢迎页，项目交付走 项目产物/`)
  console.error('  修复：bash tools/publish.sh')
  bad++
} else {
  console.log('✓ 公版 MAIBuild.html：未内嵌项目规格')
}

// ② 项目产物：每个都必须内嵌规格，且指纹正确
const dir = join(root, '项目产物')
if (existsSync(dir)) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.html'))
  if (!files.length) console.log('· 项目产物/ 为空（尚无项目交付）')
  for (const f of files) {
    const html = readFileSync(join(dir, f), 'utf8')
    const m = html.match(RE)
    if (!m) { console.error(`✗ ${f}：没有内嵌规格——项目交付必须内嵌该项目 JSON`); bad++; continue }
    const body = m[2]
    let spec = null
    try { spec = JSON.parse(body.replace(/^\n/, '').replace(/\n$/, '')) } catch (e) { console.error(`✗ ${f}：内嵌规格不是合法 JSON`); bad++; continue }
    const name = (spec.文件说明 || {}).名称 || ''
    const buildings = Object.keys((spec.园区 && spec.园区.建筑) || {})
    if (!buildings.length) { console.error(`✗ ${f}：内嵌规格里没有建筑`); bad++; continue }
    const baked = m[1]
    const want = [body, body.replace(/^\n/, '').replace(/\n$/, '')]
      .map((v) => createHash('sha256').update(v).digest('hex').slice(0, 16))
    if (baked && !want.includes(baked)) {
      console.error(`✗ ${f}：指纹不符（产物 ${baked} ≠ 实算 ${want.join(' / ')}）`)
      bad++
      continue
    }
    console.log(`✓ ${f}：${name} · 建筑 ${buildings.length} 栋 · 指纹 ${baked || '(无)'}`)
  }
} else {
  console.log('· 项目产物/ 目录不存在（尚无项目交付）')
}

if (bad) process.exit(1)
