// 朝向表一致性闸门（P54）：引擎 FRONT（唯一真相） ↔ 素材注册表 asset_registry.正面轴
// 不一致 → 直接修（默认）；--check 只检查并返回退出码。
//
// 三类问题与处置：
//   ① 两表都有但不同  → 以 FRONT 为准，改写注册表
//   ② 注册表声明了正面轴、FRONT 漏登记 → **补进 FRONT**（这是最危险的：rotOf 会静默返回 0，家具面朝墙）
//   ③ FRONT 有、注册表没写 → 给注册表补上（信息补全）
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FRONT } from '../furnish_engine.mjs'

const CHECK_ONLY = process.argv.includes('--check')
// 用 fileURLToPath 而不是 URL.pathname：后者对中文路径做百分号编码，会读不到文件
const p = (rel) => fileURLToPath(new URL(rel, import.meta.url))
const ENGINE = p('../furnish_engine.mjs')
const REG = p('../asset_registry.json')
const RULES = p('../furnish_rules.json')
const norm = (v) => String(v || '').replace(/[（(][^)）]*[)）]/g, '').trim() // '+Z(可校准)' → '+Z'

const reg = JSON.parse(readFileSync(REG, 'utf8'))
const types = new Set(Object.keys(JSON.parse(readFileSync(RULES, 'utf8'))['家具尺寸']['尺寸'] || {}))
const fixes = []

// 按类型名索引注册表条目（只处理真实摆件类型；'GLB 导入通道' 这类说明项跳过）
const byName = new Map()
for (const x of reg['素材'] || []) if (types.has(x['名称'])) byName.set(x['名称'], x)

const writeRegistry = () => writeFileSync(REG, JSON.stringify(reg, null, 1), 'utf8')

// ①②
for (const t of types) {
  const e = byName.get(t)
  const regFront = e ? norm(e['正面轴']) : ''
  const engFront = FRONT[t] || ''
  if (engFront && regFront && engFront !== regFront) {
    fixes.push({ 类型: t, 动作: '改写注册表', 从: regFront, 到: engFront })
    e['正面轴'] = engFront
  } else if (regFront && !engFront) {
    fixes.push({ 类型: t, 动作: '补进 FRONT', 从: '(无)', 到: regFront })
  } else if (engFront && e && !regFront) {
    fixes.push({ 类型: t, 动作: '补注册表', 从: '(空)', 到: engFront })
    e['正面轴'] = engFront
  }
}
// ③ 反向补全：FRONT 里有、类型在域内但注册表条目缺 正面轴
for (const [t, f] of Object.entries(FRONT)) {
  if (!types.has(t)) continue
  const e = byName.get(t)
  if (e && !norm(e['正面轴'])) { if (!fixes.some((x) => x.类型 === t)) { fixes.push({ 类型: t, 动作: '补注册表', 从: '(空)', 到: f }); e['正面轴'] = f } }
}

// ② 的 FRONT 侧写入（标记区间内重写，幂等）
const toAdd = fixes.filter((f) => f.动作 === '补进 FRONT').map((f) => f.类型)
if (toAdd.length && !CHECK_ONLY) {
  let src = readFileSync(ENGINE, 'utf8')
  const m = src.match(/\/\/ AUTO-SYNC-START[^\n]*\n([\s\S]*?)[ \t]*\/\/ AUTO-SYNC-END/)
  if (!m) { console.error('[朝向] FRONT 缺少 AUTO-SYNC 标记，无法自动写入'); process.exit(2) }
  const existing = new Set([...m[1].matchAll(/'([^']+)':\s*'([-+]?[XZ])'/g)].map((x) => x[1]))
  const lines = []
  for (const t of toAdd) if (!existing.has(t)) lines.push(`  '${t}': '${norm((byName.get(t) || {})['正面轴'] || '')}', // 由注册表同步`)
  const block = lines.length ? '\n' + lines.join('\n') + '\n  ' : '\n  '
  src = src.slice(0, m.index) + '// AUTO-SYNC-START（由 tools/check_orientation.mjs 维护：素材注册表声明了正面轴、但这里漏登记的类型会写在这）' + block + '// AUTO-SYNC-END' + src.slice(m.index + m[0].length)
  writeFileSync(ENGINE, src, 'utf8')
}

if (!CHECK_ONLY && fixes.some((f) => f.动作 !== '补进 FRONT')) writeRegistry()

console.log(`[朝向闸门] 类型域 ${types.size} 类 · 问题 ${fixes.length} 处`)
for (const f of fixes) console.log(`  ${f.动作}: ${f.类型} ${f.从} → ${f.到}`)
if (!fixes.length) console.log('  FRONT 与素材注册表一致')
if (CHECK_ONLY) {
  console.log(fixes.length ? '  → --check FAIL（请运行 node tools/check_orientation.mjs 自动修复）' : '  → --check PASS')
  process.exit(fixes.length ? 1 : 0)
}
console.log(fixes.length ? '  → 已自动修复' : '  → 无需修复')
