#!/usr/bin/env python3
"""落位图渲染：placement.json → 平面落位图。

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/draw_placement.py \
        新项目/out/placement.json -o 新项目/out
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MplPoly, Patch

plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    d = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    out = Path(args.outdir)

    W, H = d["场地尺寸_m"]
    fig, ax = plt.subplots(figsize=(13.5, 15), dpi=140)

    # 用地边界
    bd = [tuple(p) for p in d["用地边界"]["轮廓_局部"]]
    ax.add_patch(MplPoly(bd, closed=True, facecolor="#faf7ef", edgecolor="#8a6d3b",
                         lw=1.8, zorder=1, ls="-"))
    # 硬化/绿化等未标注区域
    for p in d["未标注多边形"]:
        if p["面积_m2"] < 20:
            continue
        ax.add_patch(MplPoly([tuple(q) for q in p["轮廓_局部"]], closed=True,
                             facecolor="#e6e2d8", edgecolor="#b9b3a4", lw=0.7, zorder=2))
    # 线要素
    for l in d.get("线要素", []):
        pts = l["点_局部"]
        if len(pts) >= 2:
            ax.plot([q[0] for q in pts], [q[1] for q in pts], color="#7a8b99", lw=1.0, zorder=3)

    # 建筑
    for b in sorted(d["建筑"], key=lambda z: -z["面积_m2"]):
        ring = [tuple(q) for q in b["轮廓_局部"]]
        big = b["面积_m2"] >= 500
        ax.add_patch(MplPoly(ring, closed=True,
                             facecolor="#9ec5e0" if big else "#c3d7e6",
                             edgecolor="#123a55", lw=1.6, zorder=6))
        cx, cy = b["形心_局部"]
        label = "、".join(b["文字"])
        ax.text(cx, cy, f"{label}\n{b['面积_m2']:.0f}m²", ha="center", va="center",
                fontsize=11 if big else 9, color="#0c2030", fontweight="bold", zorder=8,
                bbox=dict(boxstyle="round,pad=0.28", fc="white", ec="#123a55", lw=0.8, alpha=0.92))

    # 场地文字
    for t in d.get("场地文字", []):
        x, y = t["位置_局部"]
        ax.text(x, y, t["文字"], fontsize=8.5, color="#5a5a5a", ha="center", va="center",
                zorder=7, alpha=0.9)

    ax.set_xlim(-8, W + 8)
    ax.set_ylim(-8, H + 10)
    ax.set_aspect("equal")
    ax.set_xlabel("东向 (m)")
    ax.set_ylabel("北向 (m)")

    # 比例尺 + 指北针
    ax.plot([8, 58], [6, 6], color="black", lw=2.4, zorder=9)
    for t_ in (0, 25, 50):
        ax.plot([8 + t_, 8 + t_], [4.6, 7.4], color="black", lw=1.5, zorder=9)
    ax.text(33, 8.6, "50 m", ha="center", fontsize=9, zorder=9)
    ax.annotate("", xy=(W + 2, H + 4), xytext=(W + 2, H - 14),
                arrowprops=dict(arrowstyle="-|>", lw=2.2, color="black"), zorder=9)
    ax.text(W + 2, H + 6, "N", ha="center", fontsize=14, fontweight="bold", zorder=9)

    total = sum(b["面积_m2"] for b in d["建筑"])
    fig.suptitle("马丁的生命岛屿 · 建筑落位图（依「位置关系」图纸）", fontsize=17, y=0.975)
    fig.text(0.5, 0.947,
             f"用地 {W:.0f}×{H:.0f} m ≈ {W * H:.0f} m² · 建筑 {len(d['建筑'])} 栋 / 合计 {total:.0f} m² "
             f"· 建筑密度 {total / (W * H) * 100:.1f}%", ha="center", fontsize=10.5, color="#444")
    ax.legend(handles=[Patch(facecolor="#9ec5e0", edgecolor="#123a55", label="主要建筑（≥500 m²）"),
                       Patch(facecolor="#c3d7e6", edgecolor="#123a55", label="次要建筑"),
                       Patch(facecolor="#e6e2d8", edgecolor="#b9b3a4", label="硬化/绿化等场地要素"),
                       Patch(facecolor="#faf7ef", edgecolor="#8a6d3b", label="用地边界")],
              loc="lower left", fontsize=9, framealpha=0.92)
    fig.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(out / "placement_plan.png")
    print(f"→ {out / 'placement_plan.png'}")
    print(f"建筑 {len(d['建筑'])} 栋，合计 {total:.1f} m²，建筑密度 {total / (W * H) * 100:.1f}%")


if __name__ == "__main__":
    main()
