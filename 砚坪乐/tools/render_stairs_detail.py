#!/usr/bin/env python3
"""楼梯标注图：每组楼梯单独编号 + 台阶数 + 上升方向箭头 + 两端连接的平面编号。

用法: .venv/bin/python 砚坪乐/tools/render_stairs_detail.py
输出:
  out/楼梯标注_总图.png   全场 + 楼梯清单
  out/楼梯标注_放大.png   西 / 中 / 东 三个放大区
"""
import json
import math
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stair_dirs import load_elev, up_pair as up_pair_z, low_high_ids  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

FILL = {
    "平台": "#f0c48a", "建筑": "#9db6d6", "道路": "#cfd2d6",
    "山体绿化": "#c8dcbb", "绿化": "#d5e4c4", "剧场": "#e0a49c",
    "未命名": "#e2e2e2",
}
STAIR = "#6a2f9e"

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False



def draw_zones(ax, zones, labels=True, fs=5.2, alpha=0.55, lw=0.4):
    for z in zones:
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        ax.add_patch(MplPoly(v, closed=True, fc=FILL.get(z["类别"], "#eee"),
                             ec="#555", lw=lw, alpha=alpha, zorder=1))
        if labels:
            rp = Polygon(v).representative_point()
            ax.text(rp.x, rp.y, z["id"], fontsize=fs, color="#333", ha="center", va="center",
                    zorder=2, alpha=0.95, clip_on=True)


def draw_stair(ax, s, fs=6.0, off=1.6, show_conn=True, push=None):
    path = s.get("路径") or [s["端点A"], s["端点B"]]
    # 折线/直线
    ax.plot([p[0] for p in path], [p[1] for p in path], color=STAIR, lw=1.6, zorder=5)
    # 箭头画在最后一段
    x1, y1 = path[-2]
    x2, y2 = path[-1]
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle="-|>", color=STAIR, lw=1.8, shrinkA=0, shrinkB=0),
                zorder=6)
    # 路径中点
    segs = [math.dist(path[i], path[i + 1]) for i in range(len(path) - 1)]
    half = sum(segs) / 2
    acc = 0.0
    mx, my = path[0]
    for i, L in enumerate(segs):
        if acc + L >= half:
            t = (half - acc) / L
            mx = path[i][0] + (path[i + 1][0] - path[i][0]) * t
            my = path[i][1] + (path[i + 1][1] - path[i][1]) * t
            break
        acc += L

    low_id, high_id = low_high_ids(s, ELEV)
    txt = f'{s["id"]}　{s["踏步数"]}级'
    if s.get("休息平台"):
        txt += "（含休息平台）"
    if show_conn:
        txt += f'\n{low_id} → {high_id}'
    if push is not None and (abs(push[0]) + abs(push[1])) > 1e-6:
        Pl = (push[0] ** 2 + push[1] ** 2) ** 0.5
        tx, ty = mx + push[0] / Pl * off * 1.35, my + push[1] / Pl * off * 1.35
    else:
        dx = path[-1][0] - path[0][0]
        dy = path[-1][1] - path[0][1]
        L = max(1e-6, (dx * dx + dy * dy) ** 0.5)
        nx, ny = -dy / L, dx / L
        k = int(s["id"][1:]) if s["id"][1:].isdigit() else 0
        side = -1 if k % 2 == 0 else 1
        tx, ty = mx + nx * off * side, my + ny * off * side

    xlo, xhi = ax.get_xlim()
    ylo, yhi = ax.get_ylim()
    pad = 0.06 * max(xhi - xlo, yhi - ylo)
    tx = min(max(tx, xlo + pad), xhi - pad)
    ty = min(max(ty, ylo + pad), yhi - pad)
    ax.text(tx, ty, txt, fontsize=fs, color="#3d1660", ha="center", va="center", zorder=7,
            linespacing=1.25, clip_on=True,
            bbox=dict(fc="white", ec=STAIR, lw=0.6, alpha=0.93, pad=1.6))


def main():
    zones = [z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
             if len(z["多边形_m"]) >= 3]
    stairs = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))["楼梯"]
    global ELEV
    ELEV = load_elev()
    W, H = 124.5, 77.3

    # ---------- 总图 ----------
    fig = plt.figure(figsize=(22, 12.6), dpi=170)
    gs = fig.add_gridspec(1, 2, width_ratios=[1.75, 1], wspace=0.02)
    ax = fig.add_subplot(gs[0, 0])
    side = fig.add_subplot(gs[0, 1])
    side.axis("off")

    draw_zones(ax, zones, labels=True, fs=5.0, alpha=0.5)
    for s in stairs:
        draw_stair(ax, s, fs=5.4, off=1.8, show_conn=False)

    ax.set_xlim(-2, W + 2)
    ax.set_ylim(-2, H + 2)
    ax.set_aspect("equal")
    ax.grid(alpha=0.15, lw=0.4)
    ax.set_title("砚坪乐室外 · 楼梯标注（编号 / 台阶数 / 上升方向 / 连接平面）", fontsize=14, pad=10)
    ax.set_xlabel("X (m)　—— 东")
    ax.set_ylabel("Y (m)　—— 北")
    ax.annotate("", xy=(W - 5, H - 2.5), xytext=(W - 5, H - 11),
                arrowprops=dict(arrowstyle="-|>", color="k", lw=1.3))
    ax.text(W - 5, H - 1.6, "N", fontsize=10, ha="center", weight="bold")

    side.text(0.01, 0.99, "楼梯清单（箭头 = 由低到高）", fontsize=10, weight="bold", va="top")
    head = ["编号", "级数", "宽", "水平长", "高差", "低端→高端"]
    cols = [0.01, 0.075, 0.135, 0.195, 0.265, 0.335]
    for c, h in zip(cols, head):
        side.text(c, 0.945, h, fontsize=8.0, weight="bold", va="top")
    for i, s_ in enumerate(stairs):
        y = 0.912 - i * 0.028
        low, high = up_pair_z(s_, ELEV)
        low_id, high_id = low_high_ids(s_, ELEV)
        vals = [s_["id"], f'{s_["踏步数"]}级', f'{s_["宽_m"]:.1f}', f'{s_["水平长_m"]:.1f}',
                f'{s_["高差_米"]:.2f}', f'{low_id}→{high_id}']
        for c, v in zip(cols, vals):
            side.text(c, y, v, fontsize=7.6, va="top")
    side.text(0.01, 0.43, "说明", fontsize=9, weight="bold", va="top")
    side.text(0.01, 0.405,
              "· 箭头指向高处（北高南低；y 相当时按「山体/建筑侧为上」推测）\n"
              "· 标签第二行 = 低端平面 → 高端平面，编号对应图中 Z 号\n"
              "· 高差 = 级数 × 0.15 m（踢面高假定值）\n"
              "· 楼梯宽度 1.0–2.0 m，踏面深 0.30 m（S07 为 0.36 m）",
              fontsize=7.6, va="top", linespacing=1.6)

    fig.tight_layout()
    p1 = OUT / "楼梯标注_总图.png"
    fig.savefig(p1, bbox_inches="tight")
    plt.close(fig)
    print(p1)

    # ---------- 三个放大区 ----------
    views = [
        ("西区（Z13 / Z34–Z38）", (16, 56), (17, 38)),
        ("中区（两栋建筑之间）", (58, 92), (33, 46)),
        ("东区（平台链 / 阶梯剧场）", (88, 126), (39, 58)),
        ("北区（宽台阶 Z11–Z21）", (53, 92), (53, 68)),
    ]
    fig, axes = plt.subplots(2, 2, figsize=(20, 15), dpi=160)
    for ax, (title, xr, yr) in zip(axes.ravel(), views):
        draw_zones(ax, zones, labels=True, fs=6.2, alpha=0.5)
        sel = [s for s in stairs
               if xr[0] <= (s["端点A"][0] + s["端点B"][0]) / 2 <= xr[1]
               and yr[0] <= (s["端点A"][1] + s["端点B"][1]) / 2 <= yr[1]]
        if sel:
            cxs = sum((s["端点A"][0] + s["端点B"][0]) / 2 for s in sel) / len(sel)
            cys = sum((s["端点A"][1] + s["端点B"][1]) / 2 for s in sel) / len(sel)
        for s in sel:
            mx = (s["端点A"][0] + s["端点B"][0]) / 2
            my = (s["端点A"][1] + s["端点B"][1]) / 2
            draw_stair(ax, s, fs=8.2, off=3.0, push=(mx - cxs, my - cys))
        ax.set_xlim(*xr)
        ax.set_ylim(*yr)
        ax.set_aspect("equal")
        ax.grid(alpha=0.18, lw=0.4)
        ax.set_title(f'{title}　（{len(sel)} 跑）', fontsize=11)
        ax.set_xlabel("X (m)")
        ax.set_ylabel("Y (m)")

    fig.suptitle("砚坪乐室外 · 楼梯放大标注（编号 / 级数 / 低端→高端）", fontsize=14, y=0.99)
    fig.tight_layout()
    p2 = OUT / "楼梯标注_放大.png"
    fig.savefig(p2, bbox_inches="tight")
    plt.close(fig)
    print(p2)


if __name__ == "__main__":
    main()
