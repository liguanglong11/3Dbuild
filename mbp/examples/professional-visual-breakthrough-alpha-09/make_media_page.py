#!/usr/bin/env python3
"""Build a single relative-path media landing page for Alpha 09."""
import json, html, hashlib
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[2]
D = ROOT / "交接包/docs/PROFESSIONAL_VISUAL_BREAKTHROUGH_ALPHA_09_2026-12-21"
E = D / "evidence"; G = D / "generated"
B = json.loads((E / "benchmark.json").read_text()); M = json.loads((E / "final-metrics.json").read_text())
views = ["hero", "studio", "gallery", "tea"]
labels = {"hero": "入口 + 核心展廊", "studio": "制陶教学区", "gallery": "展廊 + 作品陈列", "tea": "茶吧 + 连接"}

def h(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()[:12]

rows = []
for v in views:
    s = B["views"][v]
    rows.append(f"<tr><td><b>{v}</b><br><span class=cn>{labels[v]}</span></td><td>{s['loc']} → {s['target']}</td><td>{s['lens_mm']}mm</td><td><a href='generated/route_d/d-{v}.png'>D′</a> · <a href='generated/route_b/b-{v}.png'>B</a> · <a href='generated/route_a/a-{v}.png'>A</a> · <a href='generated/control/control-{v}.png'>control</a> · <a href='generated/baseline_original/k-{v}.png'>Alpha08</a></td></tr>")

def cards():
    out = []
    for v in views:
        out.append(f"""<figure><a href='generated/route_d/d-{v}.png'><img src='generated/route_d/d-{v}.png' alt='D′ {v}'></a><figcaption><b>D′ · {v}</b><br><span>{labels[v]} · frozen camera {B['views'][v]['lens_mm']}mm<br>sha256 {h(G/'route_d'/f'd-{v}.png')}…</span></figcaption></figure>""")
    return "\n".join(out)

video_block = """<p class="note">Motion study 尚未生成 / not generated yet.</p>"""
if (G / "video/alpha09-motion-study.mp4").exists():
    video_block = """<video controls preload="metadata" poster="generated/video/cover.png" src="generated/video/alpha09-motion-study.mp4"></video>
<p class="small">非叙事 motion study：4 个视图的轻推镜，1280×720 / 6 spp，共约 6 秒；它是 Route B 的 3D 可播放预览，<b>不是</b> walkthrough、<b>不是</b> promo、不是 AI 视频。完整 walkthrough/promo 的质量门本轮未评。</p>"""

route_cards = []
for rid, title, sub, paths in [
    ("alpha08", "Alpha08 原图", "只有作为只读历史基线", [f"generated/baseline_original/k-{v}.png" for v in views]),
    ("control", "control · 旧外观同机位", "只用来隔离取景变化", [f"generated/control/control-{v}.png" for v in views]),
    ("a", "A · PBR + HDRI + light", "几何不变；材料/曝光改善", [f"generated/route_a/a-{v}.png" for v in views]),
    ("b", "B · 真实资产 + 内容", "69 件设计家具锚点保留", [f"generated/route_b/b-{v}.png" for v in views]),
    ("c2", "C2 · 纯 2D 后期", "拒绝作为独立路径；保留对照", [f"generated/route_c2/c2-{v}.png" for v in views]),
    ("d", "D′ · B + photo finish", "非 AI 混合；最佳可执行臂", [f"generated/route_d/d-{v}.png" for v in views]),
]:
    route_cards.append(f"<details><summary><b>{html.escape(title)}</b> <span class=cn>{html.escape(sub)}</span></summary><div class=mini>" + "".join(f"<a href='{p}'><img src='{p}' alt='{rid} {v}' loading='lazy'></a>" for v, p in zip(views, paths)) + "</div></details>")

page = f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Alpha 09 · KILN & CO · Visual Breakthrough</title>
<style>
:root{{--bg:#101615;--panel:#17201e;--line:#33413d;--ink:#f0e9da;--muted:#aeb8ad;--gold:#c8975a;--teal:#81a79a}}
*{{box-sizing:border-box}} body{{margin:0;background:var(--bg);color:var(--ink);font-family:"Helvetica Neue",Arial,"PingFang SC",sans-serif;line-height:1.55}}
main{{max-width:1180px;margin:0 auto;padding:38px 24px 90px}} h1{{font-family:Georgia,serif;font-weight:500;font-size:clamp(32px,5vw,66px);line-height:1.02;margin:.1em 0 .2em;letter-spacing:-.02em}}
h2{{font-family:Georgia,serif;font-weight:500;font-size:28px;margin:56px 0 10px;border-top:1px solid var(--line);padding-top:20px}} h3{{color:var(--gold);font-weight:600;font-size:15px;letter-spacing:.12em;text-transform:uppercase;margin-top:30px}}
.kicker{{color:var(--gold);letter-spacing:.16em;font-size:12px;font-weight:700;text-transform:uppercase}} .lead{{font-size:19px;color:#d8d8c8;max-width:900px}} .small,.cn,figcaption span,td span{{color:var(--muted);font-size:13px}} .cn{{font-size:12px}}
.note{{background:#1d2a26;border-left:4px solid var(--gold);padding:12px 16px;max-width:910px}} .red{{border-left-color:#d07256}} .good{{border-left-color:var(--teal)}}
.hero{{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:22px 0}} .hero img{{width:100%;display:block}} .cap{{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:18px}}
ul{{margin:10px 0 20px;padding-left:20px}} li{{margin:5px 0}} a{{color:var(--teal)}} code{{background:#22302c;padding:1px 5px;border-radius:3px;font-size:85%}}
table{{border-collapse:collapse;width:100%;font-size:13px}} th,td{{border-bottom:1px solid var(--line);text-align:left;padding:10px 8px;vertical-align:top}} th{{color:var(--gold);font-weight:600}}
.cards{{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}} figure{{margin:0;background:var(--panel);border:1px solid var(--line)}} figure img{{display:block;width:100%}} figcaption{{padding:10px 13px;font-size:14px}}
.mini{{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:10px 0 16px}} .mini img{{width:100%;display:block}} details{{border-bottom:1px solid var(--line);padding:11px 0}} summary{{cursor:pointer;font-size:15px}}
.split{{display:grid;grid-template-columns:1fr 1fr;gap:18px}} .tag{{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 9px;font-size:11px;color:var(--muted);margin:0 4px 4px 0}}
video{{width:100%;max-height:640px;background:#000;display:block}} pre{{background:#0a100f;border:1px solid var(--line);padding:14px;overflow:auto;font-size:12px;color:#c0cabb}}
@media(max-width:800px){{.hero,.split,.cards{{grid-template-columns:1fr}} .mini{{grid-template-columns:1fr 1fr}}}}
</style>
<main>
<div class="kicker">MAIBuild · Alpha 09 · 2026-12-21 · KILN &amp; CO</div>
<h1>Professional<br>Visual Breakthrough</h1>
<p class="lead">同一个 KILN &amp; CO 设计，同一固定机位：把“简化 3D 体块 + 程序化纯色 + 强光过曝”换成真实 PBR 贴图、HDRI、陶瓷/茶具/工具/植物与摄影后制。视觉自评 8 维均分 <b>2.38 → 7.30 / 10</b>，高光裁剪像素 <b>19.9% → 0.64%</b>。但这是自评/工具辅助的<b>相对突破</b>，不是客户级照片或独立验收。</p>
<p class="note red"><b>不能这么说：</b>“全部质量门通过” · “AI 增强已执行” · “付费视频已做” · “独立专业评审通过” · “可施工/合规”。<br><b>可以说：</b>“4 个已执行路线有真实新图 + 对照；设计布局经源场景校验；Alpha08 过曝/遮挡缺陷被修正；AI 图像路线外部阻塞；仍为高质量 CG、缺人物和独立评审。”</p>

<h2>D′ · 最佳可执行臂 · 四个冻结视图</h2>
<p class="small">D′ = B（真实 CC0 资产 + 精细几何 + 新灯光）64 spp 1400×900 + 确定性非生成式 2D 摄影后制。路线 D 本来指 3D+AI；AI 不可用，所以这条是 <b>非生成式</b>混合，不是 AI 混合。</p>
<div class="cards">{cards()}</div>

<h2>原图 vs D′ · 同机位 control vs D′</h2>
<img src="generated/compare/all-views-original-vs-best.jpg" alt="all views original vs D′" style="width:100%">
<p class="small">gallery/tea 的 Alpha08 原图用旧相机（被近景植物遮挡）；所以另外提供同机位比较。A/B/D′/control 的机位全部相同，见下方参数。</p>
<div class="hero">
<figure><a href="generated/compare/hero-same-camera-control-vs-best.jpg"><img src="generated/compare/hero-same-camera-control-vs-best.jpg" alt="hero control vs best"></a></figure>
<figure><a href="generated/compare/gallery-same-camera-control-vs-best.jpg"><img src="generated/compare/gallery-same-camera-control-vs-best.jpg" alt="gallery control vs best"></a></figure>
</div>
<p class="small">同机位对照把“改机位去掉绿植遮挡”与“材质/内容/灯光升级”分开。6 格全路线矩阵：{" · ".join(f"<a href='generated/compare/{v}-all-routes.jpg'>{v}</a>" for v in views)}。</p>

<h2>可播放 · motion study（不是 walkthrough/promo）</h2>
{video_block}

<h2>每张图的相机 / 场景 / 路线 / 版本</h2>
<table><thead><tr><th>视图</th><th>固定相机 loc → target</th><th>焦段</th><th>可检查输出（同版本 2026-12-21）</th></tr></thead><tbody>{''.join(rows)}</tbody></table>
<p class="small">相机参数逐字来自 <code>evidence/benchmark.json</code>。hero/studio 与 Alpha08 相同；gallery/tea 是明确的重新取景（为避免绿植距镜头 0.2m/0.4m 的遮挡），所有 A/B/D′/control 用同一套。所有图的 route、文件、sha256、mean luma/clip 见 <code>evidence/final-metrics.json</code>；每臂输入/参数/输出/耗时见 <code>evidence/routes.json</code>；构建 blend 与脚本 sha 同文件。</p>

<h2>四路线矩阵（控制变量与失败都保留）</h2>
{''.join(route_cards)}
<p class="small">C（AI inpainting）已实际尝试并被外部依赖阻塞：<code>edit_image requires the Google Gemini API key</code>。没有 AI 图产出，没用付费 API。C2 是对 Alpha08 原图的“纯 2D 滤镜”反例。A/B/C2/D′ 都有 4 个视图真实输出。</p>

<h2>设计保真 · 技术复现 · 诚实限制</h2>
<div class="split">
<div><h3>源场景验证</h3><ul><li>45/45 建筑 mesh bounds + 几何哈希与原始相同</li><li>69/69 家具 x/y 锚点通过，最大 0.01m</li><li>主水平面尺寸 ±0.021m 内</li><li>design.json sha 与 Alpha08 相同</li><li>无新墙/洞口/柱；新陈设只在桌面/架上/台面/墙标</li></ul>
<p class="small"><a href="evidence/design-fidelity.json">design-fidelity.json</a> · <a href="evidence/architecture-invariance.json">architecture-invariance.json</a> · <a href="evidence/furniture-invariance.json">furniture-invariance.json</a></p></div>
<div><h3>已记录的缺陷</h3><ul><li>Alpha08 delivered hero 不能用它保存的 blend 原样复现：MAE 26.56/255</li><li>D′ 仍读作高质量 CG（photorealism 5.8 自评；盲审 6/10），非照片</li><li>无人/真实运营；小字 1400px 下仍有可读性问题</li><li>无独立人类/外部专业评审；同模型 fresh-context 盲审仅辅助</li><li>新渲染未做第二次全尺寸像素复现</li></ul>
<p class="small"><a href="evidence/reproducibility.json">reproducibility.json</a> · <a href="evidence/visual-evaluation.json">visual-evaluation.json</a> · <a href="evidence/gate-results.json">gate-results.json</a></p></div>
</div>

<h2>读下去</h2>
<p><a href="ALPHA09_REPORT.md">主报告</a> · <a href="ALPHA09_VISUAL_AUDIT.md">Alpha08 实际媒体审计</a> · <a href="ALPHA09_ROUTE_MATRIX.md">路线实验矩阵</a> · <a href="evidence/iterations.json">失败/中间迭代</a> · <a href="evidence/asset-provenance.json">CC0 资产清单</a> · <a href="../PROFESSIONAL_DESIGN_EXECUTION_ALPHA_08_2026-12-21/REPORT.md">Alpha08 报告</a></p>
<p class="small">合成研究项目 · 非真实客户 · 非施工/法规/成本依据 · 所有视觉评分是模型自评/工具辅助，不是独立专业认证。Workbench/Task 状态详见 state 与 handoff。</p>
</main></html>"""
(D / "media.html").write_text(page, encoding="utf-8")
print("wrote", D / "media.html", len(page))
