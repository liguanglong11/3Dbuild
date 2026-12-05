#!/usr/bin/env python3
"""B03 平面（真实北向上，x 东 / y 北），标六个立面真实方向。"""
import json, math
from pathlib import Path
import numpy as np
import trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "out"
plan = {b["编号"]: b for b in json.loads((OUT / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
B = plan["B03"]
C = np.array(B["轮廓_局部"], float)  # 已是平面 x/y
EDGES = [(0, "北", "北立面"), (1, "西", "西立面"), (2, "南内", "南内立面"),
         (3, "东内", "东内立面"), (4, "南", "南立面"), (5, "东", "东立面")]
sc = trimesh.load(OUT / "B03_建筑.glb", force="scene")
pts = {k: [] for k in ("M04", "B03", "E03", "G03", "J02")}
for name, g in sc.geometry.items():
    mat = getattr(getattr(g.visual, "material", None), "name", "?")
    v = np.asarray(g.vertices, float)
    pts.setdefault(mat, []).append(np.column_stack([v[:, 0], -v[:, 2]]))  # world x, -z=plan y
plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False
fig, ax = plt.subplots(figsize=(13, 20), dpi=150)
colors = {"M04": ("#9aa5b1", 1.0, "墙"), "B03": ("#e07b54", 1.0, "柱"),
          "E03": ("#5b8db8", 1.0, "梁"), "G03": ("#c9d6df", 0.6, "楼板"), "J02": ("#d9c8a9", 0.6, "屋面")}
for k, arrs in pts.items():
    if not arrs:
        continue
    P = np.vstack(arrs)
    ax.scatter(P[:, 0], P[:, 1], s=0.4, c=colors.get(k, ("#888", 1, k))[0],
               alpha=colors.get(k, ("#888", 1, k))[1], label=colors.get(k, ("#888", 1, k))[2], linewidths=0)
ax.plot(np.r_[C[:, 0], C[0, 0]], np.r_[C[:, 1], C[0, 1]], color="#222", lw=1.6)
for i, short, full in EDGES:
    p, q = C[i], C[(i + 1) % len(C)]
    d = q - p; ln = float(np.linalg.norm(d)); u = d / ln; n = np.array([-u[1], u[0]])
    from shapely.geometry import Polygon, Point
    if not Polygon(C).contains(Point(*(p + d / 2 + n * 0.3))):
        n = -n
    mid = p + d / 2 + n * 2.2
    ax.annotate(f"{full}\n{ln:.1f} m", xy=p + d / 2, xytext=mid, ha="center", va="center",
                fontsize=11, color="#b03a2e", fontweight="bold",
                arrowprops=dict(arrowstyle="-", color="#b03a2e", lw=1.2))
ax.annotate("N", xy=(0.97, 0.95), xycoords="axes fraction", ha="center", va="center",
            fontsize=20, fontweight="bold", color="#1f3a52")
ax.annotate("", xy=(0.97, 0.90), xytext=(0.97, 0.78), xycoords="axes fraction",
            arrowprops=dict(arrowstyle="-|>", color="#1f3a52", lw=2))
ax.set_aspect("equal"); ax.grid(alpha=0.15)
ax.set_xlabel("x 东 (m)"); ax.set_ylabel("y 北 (m)")
ax.set_title("B03 平面（真实方向北向上）", fontsize=14)
ax.legend(loc="lower left", fontsize=9, markerscale=8)
fig.tight_layout()
fig.savefig(OUT / "立面图" / "B03_平面_北向上.png")
print("→ out/立面图/B03_平面_北向上.png")
