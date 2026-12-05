#!/usr/bin/env python3
"""给每个区块出单独一张图（全图定位 + 局部放大），外加 index.html 便于逐块判读。

用法:
    .venv/bin/python 砚坪乐/tools/render_zones.py

读 out/site_zones.json，出 out/zones/Z01_xxx.png … 和 out/zones/index.html。
每张图两栏：左=全场缩略（目标块高亮），右=目标块外扩 8 m 放大。
"""
import html
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import ezdxf
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_site_json import segments_from, COLOR  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
ZOOM_DIR = OUT / "zones"

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["font.size"] = 8


def load_texts(doc, ox, oy):
    out = []
    for ent in doc.modelspace().query("TEXT"):
        p = ent.dxf.insert
        out.append((ent.dxf.text, (p.x - ox) / 1000, (p.y - oy) / 1000))
    return out


def load_segs(dxf):
    doc = ezdxf.readfile(dxf)
    segs = []
    for ent in doc.modelspace():
        segs.extend(segments_from(ent))
    ox = min(min(a[0], b[0]) for a, b in segs)
    oy = min(min(a[1], b[1]) for a, b in segs)
    ex = max(max(a[0], b[0]) for a, b in segs)
    ey = max(max(a[1], b[1]) for a, b in segs)
    segs_m = [(((a[0] - ox) / 1000, (a[1] - oy) / 1000),
               ((b[0] - ox) / 1000, (b[1] - oy) / 1000)) for a, b in segs]
    return segs_m, ((ex - ox) / 1000, (ey - oy) / 1000), load_texts(doc, ox, oy)


def draw(ax, segs, w_ctx, h_ctx):
    for a, b in segs:
        ax.plot([a[0], b[0]], [a[1], b[1]], color="#888", lw=0.3, zorder=1)


def main():
    data = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))
    dxf = PROJ / "图纸" / data["源文件"].replace(".dxf", ".dxf")
    if not dxf.exists():
        dxf = next((PROJ / "图纸").glob("*.dxf"))
    segs, (W, H), texts = load_segs(dxf)
    zones = data["区块"]
    ZOOM_DIR.mkdir(parents=True, exist_ok=True)

    cards = []
    for z in zones:
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        poly = Polygon(v)
        color = COLOR.get(z["类别"], "#999")
        x0, y0, x1, y1 = poly.bounds
        pad = 8
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 7), dpi=115,
                                       gridspec_kw={"width_ratios": [1.25, 1]})
        for ax in (ax1, ax2):
            draw(ax, segs, W, H)
            ax.set_aspect("equal")
        for txt, tx, ty in texts:
            if x0 - pad < tx < x1 + pad and y0 - pad < ty < y1 + pad:
                ax2.annotate(txt, (tx, ty), fontsize=6.5, color="#c00", ha="center",
                             zorder=7, bbox=dict(fc="white", alpha=0.75, lw=0, pad=0.5))
            ax1.annotate(txt, (tx, ty), fontsize=4, color="#c00", ha="center", zorder=7)
        # 左：全场
        ax1.fill([p[0] for p in v], [p[1] for p in v], color=color, alpha=0.55, zorder=3)
        ax1.plot([p[0] for p in v], [p[1] for p in v], color="k", lw=0.8, zorder=4)
        ax1.set_xlim(-1, W + 1)
        ax1.set_ylim(-1, H + 1)
        ax1.set_title("全场定位")
        # 右：放大
        ax2.fill([p[0] for p in v], [p[1] for p in v], color=color, alpha=0.45, zorder=3)
        ax2.plot([p[0] for p in v], [p[1] for p in v], color="k", lw=0.9, zorder=4)
        # 邻块轮廓（灰虚线）帮助判断关系
        for o in zones:
            if o is z or len(o["多边形_m"]) < 3:
                continue
            ov = o["多边形_m"]
            oi = Polygon(ov)
            if oi.distance(poly) > 6:
                continue
            ax2.plot([p[0] for p in ov] + [ov[0][0]], [p[1] for p in ov] + [ov[0][1]],
                     color="#ccc", lw=0.6, ls="--", zorder=2)
            cx, cy = oi.centroid.x, oi.centroid.y
            if x0 - pad < cx < x1 + pad and y0 - pad < cy < y1 + pad:
                ax2.text(cx, cy, o["id"], fontsize=5, color="#777", ha="center", zorder=5)
        ax2.set_xlim(x0 - pad, x1 + pad)
        ax2.set_ylim(y0 - pad, y1 + pad)
        ax2.set_title(f'{z["id"]} 放大（外扩 {pad} m）')
        # 原图文字标注（红）
        for t in data.get("文字", []) if "文字" in data else []:
            pass
        head = z["标签"] if z["标签"] and z["标签"] != z["类别"] else z["类别"]
        if not z["标签"]:
            head = "未命名块"
        fig.suptitle(f'{z["id"]} · {head} · {z["面积_㎡"]:.1f} ㎡ · 置信度 {z["置信度"]}',
                     fontsize=13, y=0.98)
        fig.tight_layout(rect=(0, 0, 1, 0.95))
        name = f'{z["id"]}_{z["标签"] or "未命名"}.png'
        fig.savefig(ZOOM_DIR / name)
        plt.close(fig)
        cards.append((z, name))

    # index.html
    rows = []
    for z, name in cards:
        rows.append(f'''<div class="card">
  <a href="{html.escape(name)}"><img src="{html.escape(name)}" loading="lazy"></a>
  <div class="cap"><b>{z["id"]}</b> · {html.escape(z["标签"] or "未命名")} · {html.escape(z["类别"])}
   · {z["面积_㎡"]:.1f} ㎡ · 置信度 {z["置信度"]}<br>
   <span class="sub">命中文字：{html.escape("、".join(z["命中文字"]) or "无")}　
   质心(m)：({z["多边形_m"] and round(sum(p[0] for p in z["多边形_m"])/len(z["多边形_m"]),1)},
   {round(sum(p[1] for p in z["多边形_m"])/len(z["多边形_m"]),1)})</span></div>
</div>''')
    page = f'''<!doctype html><html lang="zh"><head><meta charset="utf-8">
<title>砚坪乐室外 · 区块判读（{len(cards)} 块）</title>
<style>
body{{font-family:system-ui,"Noto Sans CJK SC",sans-serif;margin:24px;background:#f6f6f4;color:#222}}
h1{{font-size:20px}} .hint{{color:#666;margin:6px 0 18px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(620px,1fr));gap:18px}}
.card{{background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px}}
.card img{{width:100%;display:block;border-radius:4px}}
.cap{{font-size:13px;padding:6px 4px 2px}} .sub{{color:#777;font-size:12px}}
</style></head><body>
<h1>砚坪乐室外 · 区块判读（{len(cards)} 块）</h1>
<p class="hint">每张图：左边全场定位，右边该块放大并标出相邻块编号（虚线）。判读结论按编号告诉我即可，例如「Z09 是草坪」。</p>
<div class="grid">
{''.join(rows)}
</div></body></html>'''
    (ZOOM_DIR / "index.html").write_text(page, encoding="utf-8")
    print(f"→ {len(cards)} 张图 + index.html 在 {ZOOM_DIR}")


if __name__ == "__main__":
    main()
