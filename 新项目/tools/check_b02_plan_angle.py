#!/usr/bin/env python3
"""核对 B02 GLB 的平面轮廓与落位图 B02 多边形的角度/位置。

输出 out/立面图/B02_落位对照.png
"""
import json, math
from pathlib import Path
import numpy as np
import trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from shapely.geometry import MultiPoint, Polygon
from shapely.ops import nearest_points

HERE = Path(__file__).resolve().parent.parent
out = HERE / "out"
plan = {b["编号"]: b for b in json.loads((out / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
B = plan["B02"]
C = np.array(B["轮廓_局部"], float)
sc = trimesh.load(out / "B02_建筑.glb", force="scene")
V = np.vstack([np.asarray(g.vertices, float) for g in sc.geometry.values()])
# 平面：x=X, y=-Z
P = np.column_stack([V[:, 0], -V[:, 2]])
h = MultiPoint(P).convex_hull
rect = np.array(h.minimum_rotated_rectangle.exterior.coords)
edge = rect[1] - rect[0]
ang = math.degrees(math.atan2(edge[1], edge[0]))
poly = Polygon(C)
maxd = max(poly.exterior.distance(__import__("shapely").geometry.Point(p)) for p in np.array(h.exterior.coords))

plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False
fig, axes = plt.subplots(1, 2, figsize=(18, 4.8), dpi=140)
for ax, mode in zip(axes, ("plan", "zup")):
    if mode == "plan":
        gx, gy = h.exterior.xy
        cx, cy = C[:, 0], C[:, 1]
        ax.set_title(f"落位图坐标系 (x,y)：轮廓重合\n长边 {ang:.2f}°，最大偏差 {maxd:.2f} m")
    else:
        # Z-up top view: (X,Z) of the GLB vs the plan (x,y)
        gx = np.array(h.exterior.xy[0]); gy = -np.array(h.exterior.xy[1])
        cx, cy = C[:, 0], C[:, 1]
        ax.set_title("GLB 的 Z-up 俯视 (X,Z)：看起来镜像\n这是 Z=-y 的坐标映射，不是模型被转错")
    ax.plot(cx, cy, color="#222", lw=2, label="落位图 B02 轮廓")
    ax.plot(gx, gy, color="#d1495b", lw=1.2, ls="--", label="GLB 轮廓")
    ax.set_aspect("equal"); ax.grid(alpha=0.15); ax.legend(fontsize=8)
    ax.set_xlabel("x / X (m)"); ax.set_ylabel("y / Z (m)")
fig.tight_layout()
p = out / "立面图" / "B02_落位对照.png"
fig.savefig(p)
print("angle", round(ang, 2), "max deviation", round(maxd, 3), "->", p)
