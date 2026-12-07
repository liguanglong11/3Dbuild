#!/usr/bin/env node
// 版本对比：两份项目规格 JSON 的差异报告（增 / 删 / 移动 / 参数变更）。
// 用法：node tools/spec_diff.mjs <旧.json> <新.json> [--json] [--tol=0.05]
// 匹配策略：
//   建筑 按 id；楼层按 名称（缺省用 底标高）；房间按 名称（缺省用 定位坐标）；
//   摆件在同一容器内按「类型 + 出现序号」配对 —— 这样"挪了位置"能被识别为移动，而不是"删一个加一个"。
// 退出码：0 有差异但正常；2 参数错误；3 两份完全相同。
import { readFileSync, existsSync } from 'node:fs'

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')))
const tolArg = process.argv.slice(2).find((a) => a.startsWith('--tol='))
const TOL = tolArg ? Number(tolArg.slice(6)) : 0.05
const asJson = flags.has('--json')
const htmlArg = process.argv.slice(2).find((a) => a.startsWith('--html='))
const htmlOut = htmlArg ? htmlArg.slice('--html='.length) : null

if (args.length < 2) { console.error('用法: node tools/spec_diff.mjs <旧.json> <新.json> [--json] [--tol=0.05]'); process.exit(2) }
for (const f of args) if (!existsSync(f)) { console.error('文件不存在: ' + f); process.exit(2) }

const load = (f) => JSON.parse(readFileSync(f, 'utf8'))
const oldSpec = load(args[0]), newSpec = load(args[1])
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const near = (a, b) => Math.abs((a || 0) - (b || 0)) <= TOL

const diffs = []
const add = (kind, path, detail) => diffs.push({ kind, path, detail })

// ---- 通用：对象容器的增删（建筑 / 摆件模板等以 id 为键的字典）----
function cmpDict(oldDict, newDict, path, label) {
  const ok = new Set(Object.keys(oldDict || {})), nk = new Set(Object.keys(newDict || {}))
  for (const k of nk) if (!ok.has(k)) add('added', `${path}/${k}`, `${label} 新增`)
  for (const k of ok) if (!nk.has(k)) add('removed', `${path}/${k}`, `${label} 删除`)
}

// ---- 摆件：同容器内按 类型+序号 配对 ----
function cmpProps(oldProps, newProps, path) {
  const byType = (arr) => {
    const m = new Map()
    for (const p of arr || []) {
      const k = p['类型']
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(p)
    }
    return m
  }
  const o = byType(oldProps), n = byType(newProps)
  const types = new Set([...o.keys(), ...n.keys()])
  for (const t of types) {
    const os = (o.get(t) || []).slice(), ns = (n.get(t) || []).slice()
    // 先按位置就近配对（贪心），剩下的按顺序配对 → 尽量把"移动"识别出来
    const pairs = [], oUsed = new Set(), nUsed = new Set()
    for (let i = 0; i < os.length; i++) {
      let best = -1, bestD = Infinity
      for (let j = 0; j < ns.length; j++) {
        if (nUsed.has(j)) continue
        const d = Math.hypot((os[i].位置?.[0] || 0) - (ns[j].位置?.[0] || 0), (os[i].位置?.[1] || 0) - (ns[j].位置?.[1] || 0))
        if (d < bestD) { bestD = d; best = j }
      }
      if (best >= 0) { pairs.push([os[i], ns[best]]); oUsed.add(i); nUsed.add(best) }
    }
    for (const [a, b] of pairs) {
      const d = Math.hypot((a.位置?.[0] || 0) - (b.位置?.[0] || 0), (a.位置?.[1] || 0) - (b.位置?.[1] || 0))
      if (d > TOL) {
        add('moved', `${path}/${t}`, `移动 ${a.名称 || t}：(${r2(a.位置?.[0])}, ${r2(a.位置?.[1])}) → (${r2(b.位置?.[0])}, ${r2(b.位置?.[1])}) · Δ ${d.toFixed(2)}m`)
      }
      // 参数变更
      const pa = a['参数'] || {}, pb = b['参数'] || {}
      for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
        const va = pa[k], vb = pb[k]
        if (typeof va === 'number' || typeof vb === 'number') {
          if (!near(va, vb)) add('changed', `${path}/${t}/${k}`, `参数 ${a.名称 || t} · ${k}: ${va} → ${vb}`)
        } else if (String(va) !== String(vb)) {
          add('changed', `${path}/${t}/${k}`, `参数 ${a.名称 || t} · ${k}: ${va} → ${vb}`)
        }
      }
    }
    for (let i = 0; i < os.length; i++) if (!oUsed.has(i)) add('removed', `${path}/${t}`, `删除 ${os[i].名称 || t} @(${r2(os[i].位置?.[0])}, ${r2(os[i].位置?.[1])})`)
    for (let j = 0; j < ns.length; j++) if (!nUsed.has(j)) add('added', `${path}/${t}`, `新增 ${ns[j].名称 || t} @(${r2(ns[j].位置?.[0])}, ${r2(ns[j].位置?.[1])})`)
  }
}

// ---- 规格顶层 ----
const op = oldSpec['园区'] || {}, np = newSpec['园区'] || {}
cmpDict(op['建筑'], np['建筑'], '园区/建筑', '建筑')

for (const bid of Object.keys(np['建筑'] || {})) {
  const ob = (op['建筑'] || {})[bid]
  if (!ob) continue
  const of_ = (arr) => Object.fromEntries((arr || []).map((f, i) => [f['名称'] || i, f]))
  const ofl = of_(ob['楼层']), nfl = of_(np['建筑'][bid]['楼层'])
  for (const fname of Object.keys(nfl)) {
    const ofm = ofl[fname]
    if (!ofm) { add('added', `建筑 ${bid}/楼层 ${fname}`, '楼层新增'); continue }
    for (const k of ['底标高_m', '层高_m']) {
      if (!near(ofm[k], nfl[fname][k])) add('changed', `建筑 ${bid}/楼层 ${fname}/${k}`, `${k}: ${ofm[k]} → ${nfl[fname][k]}`)
    }
    const orr = Object.fromEntries((ofm['房间'] || []).map((r) => [r['名称'], r]))
    const nrr = Object.fromEntries((nfl[fname]['房间'] || []).map((r) => [r['名称'], r]))
    for (const rname of Object.keys(nrr)) {
      const orm = orr[rname]
      if (!orm) { add('added', `建筑 ${bid}/${fname}/${rname}`, '房间新增'); continue }
      for (const k of ['定位_x_m', '定位_y_m', '宽_m', '深_m']) {
        if (!near(orm[k], nrr[rname][k])) add('changed', `建筑 ${bid}/${fname}/${rname}/${k}`, `${k}: ${r2(orm[k])} → ${r2(nrr[rname][k])}`)
      }
      cmpProps(orm['摆件'], nrr[rname]['摆件'], `建筑 ${bid}/${fname}/${rname}`)
    }
    for (const rname of Object.keys(orr)) if (!nrr[rname]) add('removed', `建筑 ${bid}/${fname}/${rname}`, '房间删除')
  }
  for (const fname of Object.keys(ofl)) if (!nfl[fname]) add('removed', `建筑 ${bid}/楼层 ${fname}`, '楼层删除')
}

// 园区摆件 / 场地 / 材质
cmpProps(op['摆件'], np['摆件'], '园区/摆件')
cmpDict(op['材质表'], np['材质表'], '园区/材质表', '材质')
if (JSON.stringify(op['场地']) !== JSON.stringify(np['场地'])) add('changed', '园区/场地', '场地定义有变化')
if (JSON.stringify(oldSpec['门窗']) !== JSON.stringify(newSpec['门窗'])) {
  const oc = (oldSpec['门窗']?.记录 || []).length, nc = (newSpec['门窗']?.记录 || []).length
  add('changed', '门窗/记录', `门窗记录 ${oc} → ${nc} 条`)
}

// ---- 输出 ----
const count = (k) => diffs.filter((d) => d.kind === k).length
const summary = { 路径: { 旧: args[0], 新: args[1] }, 合计: diffs.length, 新增: count('added'), 删除: count('removed'), 移动: count('moved'), 参数变更: count('changed') }

if (htmlOut) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const cls = { added: 'add', removed: 'del', moved: 'mov', changed: 'chg' }
  const label = { added: '新增', removed: '删除', moved: '移动', changed: '参数变更' }
  const rows = diffs.map((d) => `    <tr class="${cls[d.kind]}"><td class="k">${label[d.kind]}</td><td class="p">${esc(d.path)}</td><td>${esc(d.detail)}</td></tr>`).join('\n')
  const html = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>规格对比报告</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 14px/1.6 system-ui, -apple-system, "PingFang SC", sans-serif; margin: 32px auto; max-width: 1100px; padding: 0 20px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #6b7280; font-size: 12px; margin-bottom: 20px; word-break: break-all; }
  .sum { display: flex; gap: 10px; flex-wrap: wrap; margin: 0 0 20px; }
  .chip { padding: 6px 12px; border-radius: 999px; border: 1px solid #d1d5db; font-size: 13px; cursor: pointer; user-select: none; }
  .chip.on { background: #111827; color: #fff; border-color: #111827; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
  th { font-size: 12px; color: #6b7280; font-weight: 600; }
  td.k { white-space: nowrap; font-weight: 600; }
  td.p { color: #6b7280; font-size: 12.5px; }
  tr.add td.k { color: #147a3d; } tr.del td.k { color: #b42318; }
  tr.mov td.k { color: #a15c00; } tr.chg td.k { color: #1d4ed8; }
  tr.hide { display: none; }
</style>
<h1>规格对比报告</h1>
<div class="meta">旧：${esc(args[0])}<br>新：${esc(args[1])}<br>容差 ${TOL}m · 生成 ${new Date().toISOString()}</div>
<div class="sum">
  <span class="chip on" data-k="all">全部 ${diffs.length}</span>
  <span class="chip on" data-k="added">新增 ${summary.新增}</span>
  <span class="chip on" data-k="removed">删除 ${summary.删除}</span>
  <span class="chip on" data-k="moved">移动 ${summary.移动}</span>
  <span class="chip on" data-k="changed">参数变更 ${summary.参数变更}</span>
</div>
<table id="t">
  <thead><tr><th style="width:88px">类型</th><th style="width:34%">位置</th><th>变化</th></tr></thead>
  <tbody>
${rows}
  </tbody>
</table>
<script>
  const trs = [...document.querySelectorAll('#t tbody tr')]
  const clsOf = { added: 'add', removed: 'del', moved: 'mov', changed: 'chg' }
  const state = new Set(['added', 'removed', 'moved', 'changed'])
  document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => {
    const k = c.dataset.k
    if (k === 'all') { const on = state.size === 4; state.clear(); if (!on) Object.keys(clsOf).forEach((x) => state.add(x)) }
    else { state.has(k) ? state.delete(k) : state.add(k) }
    document.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x.dataset.k === 'all' ? state.size === 4 : state.has(x.dataset.k)))
    trs.forEach((tr) => { const kind = Object.keys(clsOf).find((x) => tr.classList.contains(clsOf[x])); tr.classList.toggle('hide', !state.has(kind)) })
  }))
</script>
`
  const { writeFileSync } = await import('node:fs')
  writeFileSync(htmlOut, html, 'utf8')
  console.error(`报告已生成：${htmlOut}（${diffs.length} 处差异）`)
}

if (asJson) {
  console.log(JSON.stringify({ summary, diffs }, null, 2))
} else {
  const icon = { added: '+', removed: '-', moved: '→', changed: '~' }
  if (!diffs.length) {
    console.log('两份规格无差异（容差 ' + TOL + 'm）')
  } else {
    for (const d of diffs) console.log(`${icon[d.kind]} ${d.path}\n    ${d.detail}`)
    console.log(`\n合计 ${diffs.length} 处：新增 ${summary.新增} · 删除 ${summary.删除} · 移动 ${summary.移动} · 参数变更 ${summary.参数变更}`)
  }
}
process.exit(diffs.length ? 0 : 3)
