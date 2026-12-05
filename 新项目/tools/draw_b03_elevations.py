#!/usr/bin/env python3
"""B03 六个真实立面（北/南/西/东 + 东内/南内），按真实方向、带柱/墙/窗编号。"""
import json, csv, math
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, Polygon
from shapely.geometry import Point

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "out"
plan = {b["编号"]: b for b in json.loads((OUT / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
B = plan["B03"]; L, W, ang = (float(x) for x in B["外接矩形_m"])
C = np.array(B["轮廓_局部"], float)
cx, cy = (float(x) for x in B["形心_局部"]); a = math.radians(ang)
ca, sa = math.cos(a), math.sin(a)
cont = np.column_stack([(C[:, 0] - cx) * ca + (C[:, 1] - cy) * sa,
                        -(C[:, 0] - cx) * sa + (C[:, 1] - cy) * ca])  # local u/v
comp = json.loads((OUT / "构件清单_柱墙校正.json").read_text(encoding="utf-8"))["B03"]
walls = [w for w in comp["墙"] if abs(float(w["标高_m"][0])) < 0.01]
cols = comp["柱"]
wins = [r for r in csv.DictReader((OUT / "门窗表_修.csv").open(encoding="utf-8-sig")) if r["建筑"] == "B03"]
wall_by_id = {w["id"]: w for w in walls}
# label, edge, sign for x, axis ('v' or 'u'), view note, left dir, right dir
EDGES = [("北", 0, -1, "v", "从北看，左东右西", "东", "西"),
         ("西", 1, +1, "u", "从西看，左北右南", "北", "南"),
         ("南内", 2, +1, "v", "从南看，左西右东", "西", "东"),
         ("东内", 3, -1, "u", "从东看，左南右北", "南", "北"),
         ("南", 4, +1, "v", "从南看，左西右东", "西", "东"),
         ("东", 5, -1, "u", "从东看，左南右北", "南", "北")]
Z_TOP, COL_TOP, ROOF_TOP = 3.26, 2.9, 3.46

def edge_geom(i):
    p, q = cont[i], cont[(i + 1) % len(cont)]
    d = q - p; ln = float(np.linalg.norm(d)); u = d / ln
    n = np.array([-u[1], u[0]])
    if not Polygon(cont).contains(Point(*(p + d / 2 + n * 0.3))):
        n = -n
    return p, u, n, ln

def xval(label, val):
    sign = next(s for l, e, s, ax, v, a, b in EDGES if l == label)
    return sign * val

def draw_edge(ax, label, e, big=False):
    p, u, n, ln = edge_geom(e)
    sign = next(s for l, ee, s, ax, v, a, b in EDGES if l == label)
    axx = next(ax for l, ee, s, ax, v, a, b in EDGES if l == label)
    views = next((v, a, b) for l, ee, s, ax, v, a, b in EDGES if l == label)
    fs_wall = 4.6 if big else 3.0
    fs_col = 5.4 if big else 3.4
    fs_win = 4.4 if big else 3.0
    for w in walls:
        if w["立面"] != label: continue
        s0, s1 = sorted(xval(label, float(x)) for x in w["跨"])
        ax.add_patch(Rectangle((s0, 0), s1 - s0, Z_TOP, facecolor="#e8ebef", edgecolor="#333", lw=0.7, zorder=1))
        ax.text((s0 + s1) / 2, 0.12, w["id"].split("-")[-1], ha="center", va="bottom", fontsize=fs_wall,
                rotation=90, color="#555f6b", zorder=5)
    for c in cols:
        x = np.array([c["u"], c["v"]]); rel = x - p; t = float(rel @ u)
        perp = abs(float(rel @ n))
        if perp > 0.9 or t < -0.6 or t > ln + 0.6: continue
        along = float(c["v"] if axx == 'v' else c["u"])
        xx = xval(label, along)
        wd = float(c["截面_m"][1] if axx == 'v' else c["截面_m"][0])
        ax.add_patch(Rectangle((xx - wd / 2, 0), wd, COL_TOP, facecolor="#f08a62", edgecolor="#7a2e17", lw=0.5, zorder=3))
        ax.text(xx, COL_TOP + 0.04, c["id"].split("-")[-1], ha="center", va="bottom", fontsize=fs_col, color="#7a2e17", zorder=6)
    for r in wins:
        w = wall_by_id.get(r["墙编号"])
        if w is None or w["立面"] != label: continue
        s = xval(label, float(r["沿立面位置_m"])); wd = float(r["宽_m"])
        z0 = float(r["底标高_m"]); z1 = float(r["顶标高_m"])
        ax.add_patch(Rectangle((s - wd / 2, z0), wd, z1 - z0, facecolor="white", edgecolor="#1f6f8f", lw=0.7, zorder=4))
        ax.text(s, (z0 + z1) / 2, r["洞口编号"].split("-")[-1], ha="center", va="center", fontsize=fs_win,
                color="#1f6f8f", zorder=6)
    # x range = projected edge endpoints
    xs = sorted((xval(label, float(p[1] if axx == 'v' else p[0])),
                 xval(label, float((p + u * ln)[1] if axx == 'v' else (p + u * ln)[0]))))
    ax.set_xlim(xs[0] - 0.8, xs[1] + 0.8)
    ax.set_ylim(0, 3.9); ax.grid(alpha=0.12)
    ax.set_ylabel("标高 (m)" if big else "", fontsize=7)
    ax.set_title(f"B03 · {label}立面（{views[0]}）  {ln:.1f} m   墙 "
                 f"{sum(1 for w in walls if w['立面']==label)} / 窗 "
                 f"{sum(1 for r in wins if wall_by_id.get(r['墙编号'],{}).get('立面')==label)}",
                 fontsize=10 if big else 7, loc="left")
    ax.set_xlabel(f"沿立面（{views[1]} → {views[2]}）", fontsize=7)
    ax.tick_params(labelsize=6 if big else 5)

plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False
for label, e, sign, axx, view, ld, rd in EDGES:
    fig, ax = plt.subplots(figsize=(30, 5.2), dpi=130)
    draw_edge(ax, label, e, big=True)
    fig.tight_layout()
    fig.savefig(OUT / "立面图" / f"B03_{label}立面_编号.png")
    plt.close(fig)
fig, axes = plt.subplots(len(EDGES), 1, figsize=(24, 3.6 * len(EDGES) + 0.8), dpi=130)
for ax, (label, e, sign, axx, view, ld, rd) in zip(axes, EDGES):
    draw_edge(ax, label, e, big=False)
fig.suptitle("B03 六立面（真实方向：北/南/西/东 + 东内/南内）", fontsize=13)
fig.tight_layout(rect=[0, 0, 1, 0.98])
fig.savefig(OUT / "立面图" / "B03_六立面_编号.png")
print("→ 6 立面（真实方向）+ 合并图")
