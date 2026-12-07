// 由 projects.json + 已构建产物生成：发布/index.html（落地页）与 发布/manifest.json（版本清单）。
// 单一事实来源是 projects.json —— 新增项目只改那一处，落地页和部署清单自动跟上。
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cfg = JSON.parse(readFileSync(join(root, 'projects.json'), 'utf8'))
const md5 = (p) => createHash('md5').update(readFileSync(p)).digest('hex')
const out = join(root, '发布')
mkdirSync(out, { recursive: true })

const items = []
const pubFile = join(root, cfg.公版.产物)
if (existsSync(pubFile)) {
  items.push({ kind: 'public', file: cfg.公版.产物, name: 'MAIBuild 公版渲染器', desc: '打开欢迎页，可拖入任意项目 JSON · 渲染能力更新都落在这一份', size: statSync(pubFile).size, md5: md5(pubFile), specHash: '' })
}
for (const p of cfg.项目) {
  const rel = `项目产物/MAIBuild-${p.键}.html`
  const f = join(root, rel)
  if (!existsSync(f)) { console.warn(`· 跳过（未构建）：${rel}`); continue }
  const html = readFileSync(f, 'utf8')
  const m = html.match(/<script id="yp-spec"[^>]*data-hash="([^"]*)"[^>]*>/)
  const spec = resolve(root, p.规格)
  items.push({
    kind: 'project', file: rel, name: p.名称, desc: `内嵌 ${p.规格}`, size: statSync(f).size,
    md5: md5(f), specHash: m ? m[1] : '', specMd5: existsSync(spec) ? md5(spec) : '',
  })
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const cards = items.map((it) => `  <a class="card" href="${esc(it.file.split('/').pop())}"><b>${esc(it.name)}</b><span>${esc(it.desc)} · ${(it.size / 1048576).toFixed(1)} MB${it.specHash ? ` · 规格 ${esc(it.specHash.slice(0, 8))}` : ''}</span></a>`).join('\n')

writeFileSync(join(out, 'index.html'), `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MAIBuild · 交付</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 16px/1.7 system-ui, -apple-system, "Segoe UI", "PingFang SC", sans-serif;
         max-width: 720px; margin: 12vh auto; padding: 0 24px; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  p.sub { color: #6b7280; margin: 0 0 28px; }
  a.card { display: block; padding: 16px 18px; margin: 12px 0; border-radius: 12px;
           border: 1px solid #e5e7eb; text-decoration: none; color: inherit; transition: .15s; }
  a.card:hover { border-color: #9ca3af; transform: translateY(-1px); }
  a.card b { display: block; font-size: 17px; }
  a.card span { color: #6b7280; font-size: 13px; }
</style>
<h1>MAIBuild · 交付</h1>
<p class="sub">单文件离线渲染器。公版不内嵌项目数据；项目版内嵌该项目 JSON，双击即开、无需联网。</p>
${cards}
`, 'utf8')

writeFileSync(join(out, 'manifest.json'), JSON.stringify({
  生成时间: new Date().toISOString(),
  产物: items.map(({ kind, file, name, size, md5: m5, specHash }) => ({ kind, file, name, size, md5: m5, specHash })),
}, null, 2) + '\n', 'utf8')

console.log(`落地页与清单已生成：${items.length} 项`)
for (const it of items) console.log(`  ${it.kind === 'public' ? '[公版]' : '[项目]'} ${it.name} · ${(it.size / 1048576).toFixed(1)} MB · ${it.md5.slice(0, 8)}`)
