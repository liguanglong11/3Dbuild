#!/usr/bin/env python3
"""以「南侧马路 = ±0.000」为基准，出标高平面图和楼梯累加链图。

基准链：Z32(贴路平台)=0 → S05 → Z34 → S17 → Z23 → S18 → Z13 → S15 → Z35
        → S09 → Z36 → S01 → Z04 → S03 → Z40 → S04 → Z09 楼顶(=Z11)
"""
import json
import os
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly
from shapely.geometry import Polygon

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

FILL = {"平台": "#f0c48a", "建筑": "#d8d8d4", "道路": "#b9bdc4",
        "山体绿化": "#c4d9b4", "绿化": "#d3e3c2", "剧场": "#d9a49c", "未命名": "#e2e2e2"}

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False


def main():
    z = [x for x in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
         if len(x["多边形_m"]) >= 3]
    elev = json.loads((OUT / "zmap.json").read_text(encoding="utf-8"))
    known = set(json.loads((OUT / "elevations.json").read_text(encoding="utf-8"))["标高"])
    datum = json.loads((Path(__file__).resolve().parents[1] / "params" / "标高基准.json").read_text(encoding="utf-8"))["基准块"]
    fx = json.loads((Path(__file__).resolve().parents[1] / "params" / "固定标高.json").read_text(encoding="utf-8"))
    hill = set(fx.get("山地", []))

    # ---------- 1) 标高平面 ----------
    fig, ax = plt.subplots(figsize=(18, 11.5), dpi=170)
    for x in z:
        v = x["多边形_m"]
        ax.add_patch(MplPoly(v, closed=True, fc=FILL.get(x["类别"], "#eee"),
                             ec="#777", lw=0.5, alpha=0.75, zorder=1))
        rp = Polygon(v).representative_point()
        h = elev.get(x["id"])
        if x["id"] in hill:
            lab = f'{x["id"]}\n山地'
        elif h is None:
            lab = x["id"]
        elif x["类别"] == "建筑":
            lab = f'{x["id"]}\n{h:+.2f}'
        elif x["id"] not in known and x["id"] != datum:
            lab = f'{x["id"]}\n{h:+.2f}*'   # * = 未连接楼梯，按地形插值
        else:
            lab = f'{x["id"]}\n{h:+.2f}'
        ax.text(rp.x, rp.y, lab, fontsize=4.8 if x["面积_㎡"] < 12 else 6.2,
                ha="center", va="center", zorder=3, color="#222",
                bbox=dict(fc="white", alpha=0.6, lw=0, pad=0.6))
    ax.set_xlim(-2, 126)
    ax.set_ylim(-2, 79)
    ax.set_aspect("equal")
    ax.grid(alpha=0.15, lw=0.3)
    ax.set_title("砚枰乐室外 · 标高平面（南侧马路 = ±0.000）", fontsize=13)
    ax.set_xlabel("X (m)")
    ax.set_ylabel("Y (m)")
    ax.text(2, 2, "道路/平台旁的 ±0.00 为相对本图基准；未连接楼梯的块按地形插值，标 * 号需现场核",
            fontsize=7, color="#555")
    fig.tight_layout()
    p1 = OUT / "标高平面_马路基准.png"
    fig.savefig(p1, bbox_inches="tight")
    plt.close(fig)
    print(p1)

    # ---------- 2) 楼梯累加链 ----------
    chain = [
        ("南侧马路", 0.00, "基准 ±0.000"),
        ("Z32", None, "S24 2级 +0.30"),
        ("Z34", None, "S05 10级 +1.50"),
        ("Z23", None, "S17 2级 +0.30"),
        ("Z13", None, "S18 2级 +0.30"),
        ("Z35", None, "S15 3级 +0.45"),
        ("Z36", None, "S09 7级 +1.05"),
        ("Z04", None, "S01 16级 +2.40"),
        ("Z40", None, "S03 10级 +1.50"),
        ("Z09楼顶", None, "S04 10级 +1.50"),
    ]
    fig, ax = plt.subplots(figsize=(17, 6.4), dpi=170)
    xs = list(range(len(chain)))
    heights = [0.0]
    for i in range(1, len(chain)):
        delta = float(chain[i][2].split("+")[1])
        heights.append(heights[-1] + delta)
    for i, (name, _, note) in enumerate(chain):
        ax.plot([xs[i], xs[i]], [0, heights[i]], color="#bbb", lw=1.0, zorder=1)
        ax.plot(xs[i], heights[i], "o", ms=9, color="#c98f3f", zorder=3)
        ax.text(xs[i], heights[i] + 0.35, f'{name}\n{heights[i]:+.2f}', ha="center",
                fontsize=8.6, zorder=4)
        if i > 0:
            ax.annotate("", xy=(xs[i], heights[i] - 0.05), xytext=(xs[i - 1], heights[i - 1] + 0.05),
                        arrowprops=dict(arrowstyle="-|>", color="#6a2f9e", lw=1.3,
                                        connectionstyle="arc3,rad=-0.12"), zorder=2)
            ax.text((xs[i - 1] + xs[i]) / 2, (heights[i] + heights[i - 1]) / 2 + 0.55,
                    note, ha="center", fontsize=7.4, color="#4b1f70")
    ax.axhline(0, color="#333", lw=1.2)

    ax.set_xlim(-1, len(chain))
    ax.set_ylim(-1.2, heights[-1] + 1.8)
    ax.set_xticks(xs)
    ax.set_xticklabels([c[0] for c in chain], fontsize=8.5)
    ax.set_ylabel("标高 (m)")
    ax.set_title(f"从马路到 Z09 楼顶：沿楼梯逐段累加（总高 {heights[-1]:.2f} m）", fontsize=12)
    ax.grid(axis="y", alpha=0.2, lw=0.4)
    fig.tight_layout()
    p2 = OUT / "标高累加链_马路基准.png"
    fig.savefig(p2, bbox_inches="tight")
    plt.close(fig)
    print(p2)


if __name__ == "__main__":
    main()
