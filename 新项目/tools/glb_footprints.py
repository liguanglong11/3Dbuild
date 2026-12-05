#!/usr/bin/env python3
"""GLB → 俯视投影建筑群（体块）提取。

用法:
    .venv/bin/python 新项目/tools/glb_footprints.py 新项目/图纸/glb/xxx.glb -o 新项目/out

做法:
  1. 遍历 scene 节点，把几何顶点乘上世界变换，收集全部三角面；
  2. 三角面质心投到 XZ 平面（本模型 Y 为竖直方向），按 eps=2 m 做 DBSCAN 聚成体块；
  3. 每个体块求：投影凸包面积、最小外接矩形(长/宽/朝向)、形心、高度范围。
输出 out/glb_blocks.json（+ 打印）
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import trimesh


def min_area_rect(P):
    from scipy.spatial import ConvexHull

    try:
        hull = P[ConvexHull(P).vertices]
    except Exception:  # noqa: BLE001
        return float(np.ptp(P[:, 0])), float(np.ptp(P[:, 1])), 0.0, P.mean(0)
    best = None
    n = len(hull)
    for i in range(n):
        e = hull[(i + 1) % n] - hull[i]
        L = math.hypot(*e)
        if L < 1e-9:
            continue
        u = e / L
        v = np.array([-u[1], u[0]])
        a = (hull - hull[i]) @ u
        b = (hull - hull[i]) @ v
        w, h = float(a.max() - a.min()), float(b.max() - b.min())
        if best is None or w * h < best[0]:
            c = hull[i] + u * ((a.max() + a.min()) / 2) + v * ((b.max() + b.min()) / 2)
            best = (w * h, w, h, math.degrees(math.atan2(u[1], u[0])), c)
    return best[1], best[2], best[3], best[4]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    ap.add_argument("--eps", type=float, default=2.0)
    args = ap.parse_args()

    sc = trimesh.load(args.glb, force="scene")
    tris = []
    for n in sc.graph.nodes:
        try:
            tr, g = sc.graph[n]
        except Exception:  # noqa: BLE001
            continue
        if g is None:
            continue
        geo = sc.geometry[g]
        if len(geo.vertices) == 0 or len(geo.faces) == 0:
            continue
        v = trimesh.transform_points(np.asarray(geo.vertices, float), tr)
        tris.append(v[np.asarray(geo.faces)])
    T = np.concatenate(tris)          # (F,3,3)
    print(f"节点 {len(sc.graph.nodes)}  三角面 {len(T)}")

    # Y 轴为竖直：取 XZ 平面
    cen = T.mean(1)
    XZ = cen[:, [0, 2]]
    y = cen[:, 1]

    from sklearn.cluster import DBSCAN

    lab = DBSCAN(eps=args.eps, min_samples=5).fit_predict(XZ)
    blocks = []
    for k in sorted(set(lab)):
        if k < 0:
            continue
        m = lab == k
        if m.sum() < 8:
            continue
        P = XZ[m]
        w, h, ang, c = min_area_rect(P)
        if h > w:
            w, h, ang = h, w, ang + 90.0
        area = w * h
        blocks.append({
            "id": f"M{len(blocks) + 1:02d}",
            "三角面": int(m.sum()),
            "形心_xz": [round(float(c[0]), 2), round(float(c[1]), 2)],
            "长_m": round(w, 2), "宽_m": round(h, 2), "朝向_deg": round(ang, 2),
            "外接矩形面积_m2": round(area, 1),
            "高度_m": [round(float(y[m].min()), 2), round(float(y[m].max()), 2)],
            "范围_x": [round(float(P[:, 0].min()), 1), round(float(P[:, 0].max()), 1)],
            "范围_z": [round(float(P[:, 1].min()), 1), round(float(P[:, 1].max()), 1)],
        })
    blocks.sort(key=lambda b: -b["外接矩形面积_m2"])

    print(f"\n体块 {len(blocks)} 个（eps={args.eps} m）")
    print(f"{'id':<5}{'尺寸 m':<16}{'朝向':>8}{'面积 m2':>10}{'高度 m':>12}  形心(x,z)")
    for b in blocks:
        print(f"{b['id']:<5}{b['长_m']:7.1f}×{b['宽_m']:5.1f}   {b['朝向_deg']:7.1f}°"
              f"{b['外接矩形面积_m2']:10.1f}  {b['高度_m'][0]:5.2f}-{b['高度_m'][1]:5.2f}"
              f"  {b['形心_xz']}")

    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)
    (out / "glb_blocks.json").write_text(
        json.dumps({"来源": Path(args.glb).name, "体块": blocks}, ensure_ascii=False, indent=1),
        encoding="utf-8")
    print(f"\n→ {out / 'glb_blocks.json'}")


if __name__ == "__main__":
    main()
