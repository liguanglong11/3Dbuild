// 托管契约自测（L3）：证明写回断言真的会拦下"引擎改动手工件"。
// 用法：node tools/test_ownership.mjs    → 全过退出码 0，有失败退出码 1
import { snapshotManual, assertManualIntact, isManaged, manualPropsOf } from '../furnish_engine.mjs'

let fail = 0
const ok = (cond, msg) => { console.log((cond ? '  ✅ ' : '  ❌ ') + msg); if (!cond) fail++ }
const throws = (fn, label) => {
  try { fn(); ok(false, label + '（应抛错却没抛）') }
  catch (e) { ok(true, label + ' → ' + e.message.split('\n')[1].trim()) }
}

console.log('[托管契约自测]')
// 判据优先级：显式字段 > id 前缀
ok(isManaged({ id: 'eng-1' }) === true, 'eng- 前缀 → 引擎件')
ok(isManaged({ id: 'seed-a', 托管: '手工' }) === false, '托管=手工 → 手工件（即便 id 不像）')
ok(isManaged({ id: 'x', 托管: '引擎' }) === true, '托管=引擎 → 引擎件（即便无 eng- 前缀）')

const makeRoom = () => ({ 摆件: [
  { id: 'seed-a', 类型: '桌子', 位置: [1, 2, 0], 旋转: 0, 托管: '手工' },
  { id: 'eng-1', 类型: '沙发', 位置: [3, 4, 0], 旋转: 0, 托管: '引擎' },
] })

ok(manualPropsOf(makeRoom()).length === 1, '手工件筛选 = 1 件')

// 正例
ok((() => { const r = makeRoom(); assertManualIntact(r, snapshotManual(r)); return true })(), '未改动 → 不报错')

// 反例：移动 / 删除 / 改参数 / 改旋转
throws(() => { const r = makeRoom(); const s = snapshotManual(r); r.摆件[0].位置 = [9, 9, 0]; assertManualIntact(r, s) }, '移动手工件')
throws(() => { const r = makeRoom(); const s = snapshotManual(r); r.摆件.splice(0, 1); assertManualIntact(r, s) }, '删除手工件')
throws(() => { const r = makeRoom(); const s = snapshotManual(r); r.摆件[0].参数 = { 长_m: 2 }; assertManualIntact(r, s) }, '改手工件参数')
throws(() => { const r = makeRoom(); const s = snapshotManual(r); r.摆件[0].旋转 = 90; assertManualIntact(r, s) }, '改手工件朝向')

// 引擎件可自由改动
ok((() => { const r = makeRoom(); const s = snapshotManual(r); r.摆件[1].位置 = [7, 7, 0]; assertManualIntact(r, s); return true })(), '引擎件移动 → 不报错（正确）')

console.log(fail === 0 ? '  → 托管契约自测 PASS' : `  → 托管契约自测 FAIL（${fail} 项）`)
process.exit(fail === 0 ? 0 : 1)
