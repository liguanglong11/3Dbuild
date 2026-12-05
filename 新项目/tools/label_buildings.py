#!/usr/bin/env python3
"""给每栋现状建筑编号（A、B、C…）并出俯视图。

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/label_buildings.py \
        新项目/out/site.json 新项目/out/terrain.json -o 新项目/out

产出:
    out/plan_labeled.png   俯视图（等高线 + 小河 + 建筑字母 + 比例尺 + 指北针）
    out/labels.json        字母 → 建筑 id / 面积 / 结构 / 层数 / 距河 对照表
    out/site_labeled.json  site.json 增加「编号」字段

编号规则（机械、可复现）:
    先按 南→北（y 升序）、同排再 西→东（x 升序）扫掠，依次 A、B、…、Z、AA、AB…。
    「距河」= 建筑形心到水系折线的最近距离；<30 m 记「沿河带」。
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np

RIVER_NEAR = 30.0   # 距水 < 30 m 归入沿河带
MAJOR_AREA = 100.0  # ≥100 m² 记主要建筑


def letters(n: int) -> list[str]:
    """0→A 1→B … 25→Z 26→AA（Excel 式，超过 26 栋也不断）。"""
    out = []
    for i in range(n):
        s, k = "", i
        while True:
            s = chr(ord("A") + k % 26) + s
            k = k // 26 - 1
            if k < 0:
                break
        out.append(s)
    return out


def assign(site: dict) -> dict:
    wp = []
    for w in site["水系"]:
        if "点" in w:
            wp += w["点"]
        if "中心" in w:
            wp.append(w["中心"])

    def dwater(x, y):
        if not wp:
            return None
        return min(math.hypot(x - px, y - py) for px, py in wp)

    bs = site["现状建筑"]
    for b in bs:
        d = dwater(*b["形心"])
        b["距河_m"] = round(d, 1) if d is not None else None
        b["分组"] = ("沿河带" if d is not None and d < RIVER_NEAR else "内陆")
        b["体量级"] = ("主" if b["面积_m2"] >= MAJOR_AREA else
                       "中" if b["面积_m2"] >= 30 else "小")

    bs_sorted = sorted(bs, key=lambda b: (round(b["形心"][1], 1), b["形心"][0]))
    for b, L in zip(bs_sorted, letters(len(bs_sorted))):
        b["编号"] = L

    codex = [{"编号": b["编号"], "id": b["id"], "面积_m2": b["面积_m2"],
              "结构": b["结构"], "层数": b["层数"], "体量级": b["体量级"],
              "分组": b["分组"], "距河_m": b["距河_m"],
              "形心": b["形心"], "包围盒": b["包围盒"],
              "尺寸_m": [round(b["包围盒"][2] - b["包围盒"][0], 1),
                        round(b["包围盒"][3] - b["包围盒"][1], 1)]}
             for b in bs_sorted]
    return {"编号对照": codex, "建筑": bs_sorted}


def draw(site, terrain, packed, png: Path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MplPoly, Patch

    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    ox, oy = terrain["网格"]["局部原点_世界坐标"]
    step = terrain["网格采样"]["步长"]
    z = np.array([[np.nan if v is None else v for v in row] for row in terrain["网格采样"]["z"]],
                 dtype=float)
    ny, nx = z.shape
    X = np.arange(nx) * step
    Y = np.arange(ny) * step

    fig, ax = plt.subplots(figsize=(16.5, 13), dpi=135)

    # 地形底图：淡色晕渲 + 等高线
    ax.contourf(X, Y, z, levels=np.linspace(99.5, 107, 18), cmap="YlGn_r", alpha=0.35)
    cs = ax.contour(X, Y, z, levels=np.arange(99.5, 107.5, 0.5),
                    colors="#7a6a55", linewidths=0.55, alpha=0.75)
    ax.clabel(cs, inline=True, fontsize=5.5, fmt="%.1f", colors="#5b4a3f")

    # 小河（蓝色，加粗）
    for w in site["水系"]:
        if "点" in w and len(w["点"]) > 1:
            ax.plot([p[0] - ox for p in w["点"]], [p[1] - oy for p in w["点"]],
                    color="#1f7bb0", lw=2.4, solid_capstyle="round", zorder=3, alpha=0.95)
    # 道路（细灰）
    for r in site["道路"]:
        if "点" in r and len(r["点"]) > 1:
            ax.plot([p[0] - ox for p in r["点"]], [p[1] - oy for p in r["点"]],
                    color="#8a8f98", lw=0.9, alpha=0.75, zorder=2)
    # 植被（小绿点）
    zx = [p["x"] - ox for p in site["植被点"]]
    zy = [p["y"] - oy for p in site["植被点"]]
    ax.scatter(zx, zy, s=5, c="#4f7a3f", alpha=0.55, zorder=2, linewidths=0)

    # 建筑
    for b in packed["建筑"]:
        pts = [(px - ox, py - oy) for px, py in b["轮廓"]]
        river = b["分组"] == "沿河带"
        ax.add_patch(MplPoly(pts, closed=True,
                             facecolor="#8fb8d6" if river else "#a9aeb6",
                             edgecolor="#16324a" if river else "#3a3f47",
                             linewidth=0.9, zorder=4))
        cx, cy = b["形心"][0] - ox, b["形心"][1] - oy
        fs = 11 if b["体量级"] == "主" else (8.5 if b["体量级"] == "中" else 6.2)
        ax.text(cx, cy, b["编号"], ha="center", va="center", fontsize=fs,
                color="white", zorder=6, fontweight="bold",
                bbox=dict(boxstyle="circle,pad=0.18", fc="#16324a" if river else "#4a4f57",
                          ec="white", lw=0.7, alpha=0.95))

    # 比例尺
    x0, y0 = 12, 8
    ax.plot([x0, x0 + 50], [y0, y0], color="black", lw=2.2, zorder=9)
    for t in (0, 25, 50):
        ax.plot([x0 + t, x0 + t], [y0 - 1.2, y0 + 1.2], color="black", lw=1.6, zorder=9)
    ax.text(x0 + 25, y0 + 2.2, "50 m", ha="center", fontsize=9, zorder=9)

    # 指北针
    ax.annotate("", xy=(nx * step - 12, ny * step - 6), xytext=(nx * step - 12, ny * step - 26),
                arrowprops=dict(arrowstyle="-|>", lw=2.2, color="black"), zorder=9)
    ax.text(nx * step - 12, ny * step - 3, "N", ha="center", fontsize=15, fontweight="bold", zorder=9)

    # 南侧小河 / 河对岸山体 注记
    ax.annotate("南侧小河（对岸为山体，未在测绘范围）",
                xy=(nx * step * 0.62, 2), xytext=(nx * step * 0.30, -22),
                fontsize=10, color="#1f7bb0",
                arrowprops=dict(arrowstyle="->", color="#1f7bb0", lw=1.4), zorder=9)

    ax.set_aspect("equal")
    ax.set_xlim(-8, nx * step + 8)
    ax.set_ylim(-32, ny * step + 12)
    ax.set_xlabel("东向 (m)", fontsize=10)
    ax.set_ylabel("北向 (m)", fontsize=10)
    stats = terrain["面积统计_m2"]
    fig.suptitle("马丁的生命岛屿项目 · 现状建筑编号俯视图", fontsize=18, y=0.982)
    fig.text(0.5, 0.950,
             f"1:500 实测地形 · 高程 99.9–106.8 m（高差 6.9 m）· 现状建筑 {len(packed['建筑'])} 栋 "
             f"/ {site['元数据']['现状建筑面积_m2']} m² · 可建 {stats['可建合计_m2']} m²",
             ha="center", fontsize=10.5, color="#444")

    handles = [Patch(facecolor="#8fb8d6", edgecolor="#16324a", label="沿河带建筑（距水 <30 m）"),
               Patch(facecolor="#a9aeb6", edgecolor="#3a3f47", label="内陆建筑"),
               plt.Line2D([], [], color="#1f7bb0", lw=2.4, label="水系"),
               plt.Line2D([], [], color="#7a6a55", lw=0.8, label="等高线 0.5 m")]
    ax.legend(handles=handles, loc="upper left", fontsize=9, framealpha=0.92)

    fig.text(0.012, 0.006,
             "注：图上无用地红线；300×250 m 图框仅为 A2 图纸边界，不代表用地范围。"
             "等高线由 741 个实测高程点 1 m 网格插值，测区外不外推。",
             fontsize=8, color="#666")
    fig.tight_layout(rect=[0, 0.018, 1, 0.938])
    fig.savefig(png)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("site")
    ap.add_argument("terrain")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)
    site = json.loads(Path(args.site).read_text(encoding="utf-8"))
    terrain = json.loads(Path(args.terrain).read_text(encoding="utf-8"))

    packed = assign(site)
    site["现状建筑"] = packed["建筑"]
    (out / "site_labeled.json").write_text(json.dumps(site, ensure_ascii=False, indent=1),
                                           encoding="utf-8")
    (out / "labels.json").write_text(json.dumps(packed["编号对照"], ensure_ascii=False, indent=1),
                                     encoding="utf-8")
    draw(site, terrain, packed, out / "plan_labeled.png")

    codex = packed["编号对照"]
    print(f"共 {len(codex)} 栋 → A…{codex[-1]['编号']}")
    print(f"{'号':>3} {'面积':>7} {'结构':>3} {'层':>2} {'体量':>2} {'分组':>4} {'距河':>6}  尺寸")
    for r in codex:
        print(f"{r['编号']:>3} {r['面积_m2']:>7.1f} {r['结构'] or '-':>3} "
              f"{str(r['层数'] or '-'):>2} {r['体量级']:>2} {r['分组']:>4} "
              f"{r['距河_m']:>6} {r['尺寸_m']}")
    print(f"→ {out / 'plan_labeled.png'}")


if __name__ == "__main__":
    main()
