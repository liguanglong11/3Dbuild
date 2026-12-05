#!/usr/bin/env python3
"""平面布局图：总平面 + 逐栋分层平面。

画什么：
    总平面  用地边界 / 各栋轮廓 / 柱网 / 墙线 / 门窗洞 / 编号面积
    分层平面 每栋按楼板标高分层，画柱、墙、洞口（门为橙色缺口，窗为蓝色缺口）

用法：
    MPLCONFIGDIR=... .venv/bin/python 新项目/tools/draw_plan_layout.py 新项目/out -o 新项目/out
输出 out/平面布局图.png、out/分层平面图.png
"""
from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np


def load(p):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def to_plan(cx, cy, ang, u, v):
    ca, sa = math.cos(ang), math.sin(ang)
    return np.array([cx + u * ca - v * sa, cy + u * sa + v * ca])


def wall_segments(b, w):
    """一面墙 → 平面上的一串线段（洞口处断开）。"""
    L, W = b["外接矩形_m"][0], b["外接矩形_m"][1]
    cx, cy = b["形心_局部"]
    ang = math.radians(b["外接矩形_m"][2])
    u0, u1 = w["跨"]
    f = w["立面"]
    if f.startswith("长"):
        line = W / 2 if f == "长边A" else -W / 2
        # 洞口沿 u 分布
        segs = [(u0, u1)]
        for o in w.get("洞口", []):
            c = float(o.get("中心_沿立面_m") or 0)
            hw = float(o.get("宽_m") or 0) / 2
            if hw <= 0:
                continue
            new = []
            for a, bb in segs:
                if c + hw <= a or c - hw >= bb:
                    new.append((a, bb))
                    continue
                if c - hw > a:
                    new.append((a, c - hw))
                if c + hw < bb:
                    new.append((c + hw, bb))
            segs = new
        return [(to_plan(cx, cy, ang, a, line), to_plan(cx, cy, ang, bb, line)) for a, bb in segs]
    line = L / 2 if f == "短边A" else -L / 2
    segs = [(u0, u1)]
    for o in w.get("洞口", []):
        c = float(o.get("中心_沿立面_m") or 0)
        hw = float(o.get("宽_m") or 0) / 2
        if hw <= 0:
            continue
        new = []
        for a, bb in segs:
            if c + hw <= a or c - hw >= bb:
                new.append((a, bb))
                continue
            if c - hw > a:
                new.append((a, c - hw))
            if c + hw < bb:
                new.append((c + hw, bb))
        segs = new
    return [(to_plan(cx, cy, ang, line, a), to_plan(cx, cy, ang, line, bb)) for a, bb in segs]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MplPoly, Rectangle
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    comp = load(out / "构件清单_当前.json")
    plan = load(out / "placement_final.json")
    B = {b["编号"]: b for b in plan["建筑"]}

    # ── 图一：总平面 ──
    fig, ax = plt.subplots(figsize=(14, 15), dpi=130)
    bd = np.array(plan["用地边界"]["轮廓_局部"], float)
    ax.add_patch(MplPoly(bd, closed=True, facecolor="#fbf8f0", edgecolor="#8a6d3b", lw=2.0, zorder=1))
    for code, c in comp.items():
        b = B.get(code)
        if not b:
            continue
        ang = math.radians(b["外接矩形_m"][2])
        cx, cy = b["形心_局部"]
        ring = np.array(b["轮廓_局部"], float)
        ax.add_patch(MplPoly(ring, closed=True, facecolor="#dfe6ec", edgecolor="#2f4a63",
                             lw=1.4, zorder=3))
        for w in c["墙"]:
            for p1, p2 in wall_segments(b, w):
                ax.plot([p1[0], p2[0]], [p1[1], p2[1]],
                        color="#1f2d3a", lw=2.2 if w["承重"] else 1.4, zorder=5)
        for col in c["柱"]:
            p = to_plan(cx, cy, ang, col["u"], col["v"])
            w_, d_ = col["截面_m"]
            ax.add_patch(Rectangle((p[0] - w_ / 2, p[1] - d_ / 2), w_, d_,
                                   facecolor="#fe8a63", edgecolor="#7a2e17", lw=0.4, zorder=6))
        c0 = b["形心_局部"]
        ax.text(c0[0], c0[1], f"{code}\n{b['面积_m2']:.0f} m²", ha="center", va="center",
                fontsize=9, color="#123a55", fontweight="bold", zorder=9,
                bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="#123a55", alpha=0.9, lw=0.7))

    W = plan["场地尺寸_m"][0]
    H = plan["场地尺寸_m"][1]
    ax.plot([10, 60], [8, 8], color="black", lw=2.4, zorder=10)
    ax.text(35, 11, "50 m", ha="center", fontsize=9, zorder=10)
    ax.annotate("", xy=(W - 8, H - 6), xytext=(W - 8, H - 26),
                arrowprops=dict(arrowstyle="-|>", lw=2.2, color="black"), zorder=10)
    ax.text(W - 8, H - 2, "N", ha="center", fontsize=14, fontweight="bold")
    ax.set_xlim(-10, W + 10)
    ax.set_ylim(-10, H + 12)
    ax.set_aspect("equal")
    ax.grid(alpha=0.12, lw=0.4)
    ax.set_xlabel("东向 (m)")
    ax.set_ylabel("北向 (m)")
    ax.set_title("总平面布局图（墙线 / 柱网 / 门窗洞）", fontsize=15, pad=12)
    from matplotlib.lines import Line2D
    from matplotlib.patches import Patch
    ax.legend(handles=[
        Line2D([], [], color="#1f2d3a", lw=2.2, label="承重墙"),
        Line2D([], [], color="#1f2d3a", lw=1.4, label="非承重墙（洞口断开处为门窗）"),
        Line2D([], [], marker="s", ls="", mfc="#fe8a63", mec="#7a2e17", ms=6, label="柱"),
        Patch(facecolor="#dfe6ec", edgecolor="#2f4a63", label="建筑轮廓")],
        loc="upper left", fontsize=9, framealpha=0.92)
    fig.tight_layout()
    fig.savefig(dest / "平面布局图.png")
    plt.close(fig)
    print(f"→ {dest/'平面布局图.png'}")

    # ── 图二：逐栋分层平面（取柱最多、洞口最多的三栋） ──
    order = sorted(comp, key=lambda k: -(len(comp[k]["墙"])))
    picks = order[:3]
    fig, axes = plt.subplots(len(picks), 2, figsize=(15, 5.2 * len(picks)), dpi=120)
    if len(picks) == 1:
        axes = np.array([axes])
    for i, code in enumerate(picks):
        b, c = B[code], comp[code]
        ang = math.radians(b["外接矩形_m"][2])
        cx, cy = b["形心_局部"]
        L, Wd = b["外接矩形_m"][0], b["外接矩形_m"][1]
        levels = sorted({round(w["标高_m"][0], 1) for w in c["墙"]})
        for j, lv in enumerate(levels[:2]):
            ax = axes[i][j]
            for w in c["墙"]:
                if round(w["标高_m"][0], 1) != lv:
                    continue
                for p1, p2 in wall_segments(b, w):
                    ax.plot([p1[0], p2[0]], [p1[1], p2[1]],
                            color="#1f2d3a", lw=2.4 if w["承重"] else 1.6, zorder=5)
            for col in c["柱"]:
                p = to_plan(cx, cy, ang, col["u"], col["v"])
                w_, d_ = col["截面_m"]
                ax.add_patch(Rectangle((p[0] - w_ / 2, p[1] - d_ / 2), w_, d_,
                                       facecolor="#fe8a63", edgecolor="#7a2e17", lw=0.5, zorder=6))
            ax.set_aspect("equal")
            ax.grid(alpha=0.15, lw=0.4)
            ax.set_title(f"{code} · 标高 {lv:.2f} m 平面", fontsize=10)
            ax.set_xlabel("东向 (m)")
            ax.set_ylabel("北向 (m)")
            ax.set_xlim(cx - L / 2 - 4, cx + L / 2 + 4)
            ax.set_ylim(cy - Wd / 2 - 4, cy + Wd / 2 + 4)
    fig.suptitle("分层平面图（柱网 + 墙线，墙线断开处为门窗洞）", fontsize=14)
    fig.tight_layout(rect=[0, 0, 1, 0.96])
    fig.savefig(dest / "分层平面图.png")
    print(f"→ {dest/'分层平面图.png'}")


if __name__ == "__main__":
    main()
