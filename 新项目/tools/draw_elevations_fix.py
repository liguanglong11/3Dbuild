#!/usr/bin/env python3
"""按修好的门窗表画四立面（B02 优先，其他栋也能用）。

数据源：
  out/构件清单.json（墙/柱/楼板）+ out/placement_final.json + out/门窗表_修.csv

用法：
  MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/draw_elevations_fix.py \
      --building B02 --outdir 新项目/out
输出：
  out/立面图/B02_四立面_修.png        （2×2 总览）
  out/立面图/B02_长边A_修.png 等 4 张   （单立面大图）
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.gridspec import GridSpec
from matplotlib.patches import Polygon as MplPoly
from matplotlib.patches import Rectangle

HERE = Path(__file__).resolve().parent.parent

FACADES = [
    # (标题后缀, 门窗表立面名, 是否长边)
    ("长边A（+N）", "长边A", True),
    ("长边B（-N）", "长边B", True),
    ("短边A（+U）", "短边A", False),
    ("短边B（-U）", "短边B", False),
]


def draw_one(ax, code, title, fname, is_long, B, comp, openings, labels=False):
    Lb, Wb = float(B["外接矩形_m"][0]), float(B["外接矩形_m"][1])
    walls = [w for w in comp[code].get("墙", []) if w.get("立面") == fname]
    cols = comp[code].get("柱", [])
    slabs = comp[code].get("楼板", [])
    if not walls:
        ax.set_axis_off()
        ax.text(.5, .5, "无数据", ha="center", transform=ax.transAxes)
        return 0, 0

    u0 = min(w["跨"][0] for w in walls)
    u1 = max(w["跨"][1] for w in walls)
    zmax = max(w["标高_m"][1] for w in walls)

    # 墙体
    for w in walls:
        a, b = w["跨"]
        z0, z1 = w["标高_m"]
        ax.add_patch(Rectangle((a, z0), b - a, z1 - z0,
                               facecolor="#d7dbe0", edgecolor="#7a838c",
                               lw=0.5, zorder=2))
        if labels and w.get("id"):
            ax.text((a + b) / 2, z0 + 0.06, w["id"].split("-")[-1],
                    rotation=90, fontsize=3.4, ha="center", va="bottom",
                    color="#5a626b", zorder=7)

    # 柱：只画立在该立面上的
    line = (Wb / 2 if fname == "长边A" else -Wb / 2) if is_long else \
           (Lb / 2 if fname == "短边A" else -Lb / 2)
    for c in cols:
        near = abs((c["v"] if is_long else c["u"]) - line) < 1.2
        if not near:
            continue
        p = c["u"] if is_long else c["v"]
        cw = float(c["截面_m"][0])
        ax.add_patch(Rectangle((p - cw / 2, 0), cw, c["高_m"],
                               facecolor="#f08a62", edgecolor="#8a3b1d",
                               lw=0.4, alpha=0.9, zorder=3))
        if labels and c.get("id"):
            ax.text(p, c["高_m"] + 0.10, c["id"].split("-")[-1],
                    rotation=90, fontsize=4.0, ha="center", va="bottom",
                    color="#8a3b1d", zorder=7)

    # 楼板线
    for s in slabs:
        z = s["标高_m"][0]
        if z > 0.05:
            ax.axhline(z, color="#5f8f52", lw=1.0, ls="--", alpha=0.85, zorder=6)

    # 洞口（修好的表）：s 直接是局部坐标
    ops = [o for o in openings if o["立面"] == fname]
    nw = nd = 0
    for o in ops:
        s = float(o["沿立面位置_m"])
        w = float(o["宽_m"])
        h = float(o["高_m"])
        sill = float(o["底标高_m"])
        door = o["类型"] == "门"
        face = "#f7cf94" if door else "#ffffff"
        edge = "#b5651d" if door else "#2f4a63"
        if o.get("洞口形式") == "拱顶":
            rise = min(0.35, h * 0.18)
            th = np.linspace(np.pi, 0, 25)
            xs = np.concatenate([[s - w / 2],
                                 s + (w / 2) * np.cos(th),
                                 [s + w / 2]])
            ys = np.concatenate([[sill],
                                 np.full_like(th, sill + h - rise)
                                 + rise * np.sin(th),
                                 [sill]])
            ax.add_patch(MplPoly(np.column_stack([xs, ys]), closed=True,
                                 facecolor=face, edgecolor=edge, lw=0.9, zorder=5))
        else:
            ax.add_patch(Rectangle((s - w / 2, sill), w, h,
                                   facecolor=face, edgecolor=edge,
                                   lw=0.9, zorder=5))
        if labels and o.get("洞口编号"):
            ax.text(s, sill + h / 2, o["洞口编号"].split("-")[-1],
                    rotation=90, fontsize=4.2, ha="center", va="center",
                    color="#1f3a52", zorder=8)
        if len(ops) <= 12 and w >= 1.2 and h >= 1.2 and not labels:
            ax.text(s, sill + h / 2, f"{w:.2f}×{h:.2f}",
                    ha="center", va="center", fontsize=6.5,
                    color="#33475b", zorder=6)
        nw += 0 if door else 1
        nd += 1 if door else 0

    ax.set_xlim(u0 - 2.5, u1 + 2.5)
    ax.set_ylim(-0.7, zmax + 1.3)
    ax.set_aspect("equal")
    ax.grid(alpha=0.12, lw=0.4)
    ax.set_title(f"{code} · {title}   长 {u1-u0:.1f} m × 高 {zmax:.2f} m"
                 f"    窗 {nw} / 门 {nd}", fontsize=10, loc="left")
    ax.set_xlabel("沿立面位置 (m)", fontsize=8)
    ax.set_ylabel("标高 (m)", fontsize=8)
    ax.tick_params(labelsize=7)
    return nw, nd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--building", default="B02")
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--csv", default=None, help="默认 out/门窗表_修.csv")
    ap.add_argument("--no-single", action="store_true", help="只出 2×2 总览")
    ap.add_argument("--labels", action="store_true", help="叠加构件编号（W/C/MC）")
    ap.add_argument("--components", default=None,
                    help="默认 out/构件清单.json；柱墙校正版传 out/构件清单_柱墙校正.json")
    ap.add_argument("--suffix", default=None, help="输出后缀，如 _柱墙校正")
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = out / "立面图"
    dest.mkdir(parents=True, exist_ok=True)

    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "Noto Sans CJK SC",
                                       "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    code = args.building
    plan = json.loads((out / "placement_final.json").read_text(encoding="utf-8"))
    cpath = Path(args.components) if args.components else out / "构件清单.json"
    comp = json.loads(cpath.read_text(encoding="utf-8"))
    B = {b["编号"]: b for b in plan["建筑"]}[code]
    csv_path = Path(args.csv) if args.csv else out / "门窗表_修.csv"
    with csv_path.open(encoding="utf-8-sig") as f:
        openings = [r for r in csv.DictReader(f) if r["建筑"] == code]
    print(f"门窗表：{csv_path}，{code} {len(openings)} 行")

    # ── 2×2 总览：长边各占一行，短边并排 ──
    fig = plt.figure(figsize=(22, 12.5), dpi=130)
    gs = GridSpec(3, 2, height_ratios=[1.0, 1.0, 2.0], hspace=0.42, wspace=0.18)
    ax_a = fig.add_subplot(gs[0, :])
    ax_b = fig.add_subplot(gs[1, :])
    ax_c = fig.add_subplot(gs[2, 0])
    ax_d = fig.add_subplot(gs[2, 1])
    axes = [ax_a, ax_b, ax_c, ax_d]

    total_w = total_d = 0
    for ax, (title, fname, is_long) in zip(axes, FACADES):
        nw, nd = draw_one(ax, code, title, fname, is_long, B, comp, openings, args.labels)
        total_w += nw
        total_d += nd
        if not args.no_single:
            f2, a2 = plt.subplots(figsize=(22, 4.4) if is_long else (8, 5.2),
                                  dpi=140)
            draw_one(a2, code, title, fname, is_long, B, comp, openings, args.labels)
            f2.tight_layout()
            suf = args.suffix or ("_编号" if args.labels else "_修")
            p2 = dest / f"{code}_{fname}{suf}.png"
            f2.savefig(p2)
            plt.close(f2)
            print(f"→ {p2}")

    sizes = {}
    for o in openings:
        k = (round(float(o["宽_m"]), 2), round(float(o["高_m"]), 2),
             round(float(o["底标高_m"]), 2))
        sizes[k] = sizes.get(k, 0) + 1
    top = sorted(sizes.items(), key=lambda kv: -kv[1])[:3]
    note = "；".join(f"{k[0]:.2f}×{k[1]:.2f} 底{k[2]:.2f} ×{v}" for k, v in top)
    fig.suptitle(f"{code} 四立面图（门窗表_修.csv，位置均为建筑局部坐标）"
                 f"    窗 {total_w} / 门 {total_d}\n典型洞口：{note}", fontsize=14)
    fig.tight_layout(rect=[0, 0, 1, 0.965])
    suf = args.suffix or ("_编号" if args.labels else "_修")
    png = dest / f"{code}_四立面{suf}.png"
    fig.savefig(png)
    plt.close(fig)
    print(f"\n→ {png}   合计 窗 {total_w} / 门 {total_d}")


if __name__ == "__main__":
    main()
