#!/usr/bin/env python3
"""门窗表（对齐版）：在**已逐栋校正**的模型上量，坐标与落位图一致。

前置：out/model_aligned_mat.glb（保留材质分组，顶点已在落位图坐标系，X=x、Z=−y）

做法（全部在 2D 平面里）：
  1. 取材质为墙的三角面，顶点映射到落位图平面 (x, y)；
  2. 按建筑多边形归属，再按「法向 + 位置」分到四个立面；
  3. shapely 并集 → 内环 = 洞口；
  4. 输出局部坐标（相对建筑形心）。

用法：
    .venv/bin/python 新项目/tools/door_window_aligned.py 新项目/out -o 新项目/out
输出 out/门窗表.csv
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Polygon as ShPoly
from shapely.ops import unary_union

WALL_MATS = ("[Color M03]", "[Color M04]")
DOOR_SILL, MIN_W, MIN_H = 0.35, 0.4, 0.6


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out

    sc = trimesh.load(out / "model_aligned_mat.glb", force="scene")
    plan = json.loads((out / "placement_final.json").read_text(encoding="utf-8"))

    from matplotlib.path import Path as MPath
    blds = []
    for b in plan["建筑"]:
        blds.append({"code": b["编号"], "poly": MPath(np.array(b["轮廓_局部"], float)),
                     "c": np.array(b["形心_局部"], float),
                     "L": b["外接矩形_m"][0], "W": b["外接矩形_m"][1],
                     "ang": math.radians(b["外接矩形_m"][2])})

    # 墙面三角面 → 2D
    tris2d, ys = [], []
    for name, g in sc.geometry.items():
        mat = getattr(g.visual.material, "name", "") if hasattr(g.visual, "material") else ""
        if mat not in WALL_MATS:
            continue
        V = np.asarray(g.vertices, float)
        F = np.asarray(g.faces)
        P = np.column_stack([V[:, 0], -V[:, 2]])      # 3D → 平面
        tris2d.append(P[F])
        ys.append(np.asarray(g.vertices, float)[:, 1][F])
    T = np.concatenate(tris2d)
    Yall = np.concatenate(ys)
    print(f"墙面三角面 {len(T)}")

    rows = []
    for b in blds:
        cen = T.mean(1)
        # 墙体三角面正压在轮廓线上，contains_points 默认不认边界 → 用 radius 外扩
        inside = b["poly"].contains_points(cen, radius=0.8)
        if not inside.any():
            continue
        idx = np.nonzero(inside)[0]
        TB = T[idx]                      # (N,3,2) 平面
        YB = Yall[idx]                   # (N,3) 标高
        ca, sa = math.cos(b["ang"]), math.sin(b["ang"])
        # 平面 2D 法向
        e1 = TB[:, 1] - TB[:, 0]
        e2 = TB[:, 2] - TB[:, 0]
        cross = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
        ln = np.where(np.linalg.norm(e1, axis=1) == 0, 1, np.linalg.norm(e1, axis=1))
        nrm = (np.column_stack([e1[:, 1], -e1[:, 0]]) / ln[:, None]) * np.sign(cross)[:, None]

        for fname, dirv, axis, half, which in [
                ("长边A", (-sa, ca), (ca, sa), b["W"] / 2, "v"),
                ("长边B", (sa, -ca), (ca, sa), b["W"] / 2, "v"),
                ("短边A", (ca, sa), (-sa, ca), b["L"] / 2, "u"),
                ("短边B", (-ca, -sa), (-sa, ca), b["L"] / 2, "u")]:
            dot = nrm[:, 0] * dirv[0] + nrm[:, 1] * dirv[1]
            side = dot > 0.85
            if side.sum() < 10:
                continue
            c2 = TB[side].mean(1) - b["c"]
            u_ = c2[:, 0] * ca + c2[:, 1] * sa
            v_ = -c2[:, 0] * sa + c2[:, 1] * ca
            pos = v_ if which == "v" else u_
            if pos.size == 0:
                continue
            keep = np.abs(np.abs(pos) - half) < 1.5
            if keep.sum() < 10:          # 阈值不适配该栋时退回全选
                keep = np.ones_like(pos, dtype=bool)
            if keep.sum() < 10:
                continue
            # 立面平面：横轴 = 沿立面（平面投影），纵轴 = 标高
            F2 = TB[side][keep]
            FY = YB[side][keep]
            s_all = F2[:, :, 0] * axis[0] + F2[:, :, 1] * axis[1]
            polys = []
            for k in range(len(F2)):
                pl = ShPoly([(float(s_all[k, 0]), float(FY[k, 0])),
                             (float(s_all[k, 1]), float(FY[k, 1])),
                             (float(s_all[k, 2]), float(FY[k, 2]))])
                if not pl.is_valid:
                    pl = pl.buffer(0)
                if pl.area > 1e-9:
                    polys.append(pl)
            if not polys:
                continue
            uni = unary_union(polys)
            parts = list(uni.geoms) if uni.geom_type == "MultiPolygon" else [uni]
            ops = []
            for part in parts:
                for ring in part.interiors:
                    poly = ShPoly(ring)
                    bx = poly.bounds
                    w, h = bx[2] - bx[0], bx[3] - bx[1]
                    if w < MIN_W or h < MIN_H:
                        continue
                    ops.append({"s": (bx[0] + bx[2]) / 2, "sill": bx[1], "w": w, "h": h,
                                "arch": len(ring.coords) > 6})
            ded = []
            for o in sorted(ops, key=lambda z: (z["sill"], z["s"])):
                if any(abs(o["s"] - q["s"]) < 0.4 and abs(o["sill"] - q["sill"]) < 0.4 for q in ded):
                    continue
                ded.append(o)
            # s 是绝对投影值，换回建筑局部坐标（沿立面，居中）
            c_proj = b["c"][0] * axis[0] + b["c"][1] * axis[1]
            for o in ded:
                typ = "门" if o["sill"] < DOOR_SILL else "窗"
                rows.append({"建筑": b["code"], "立面": fname, "类型": typ,
                             "洞口形式": "拱顶" if o["arch"] else "矩形",
                             "过梁": "无" if typ == "门" else "有",
                             "宽_m": round(o["w"], 2), "高_m": round(o["h"], 2),
                             "底标高_m": round(o["sill"], 2),
                             "顶标高_m": round(o["sill"] + o["h"], 2),
                             "沿立面位置_m": round(o["s"] - c_proj, 2),
                             "面积_m2": round(o["w"] * o["h"], 2),
                             "来源": "对齐模型·立面精确布尔"})

    cols = ["建筑", "立面", "类型", "洞口形式", "过梁", "宽_m", "高_m", "底标高_m",
            "顶标高_m", "沿立面位置_m", "面积_m2", "来源"]
    with (dest / "门窗表.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)

    from collections import Counter
    print(f"{'建筑':<5}{'窗':>4}{'门':>4}")
    cw = Counter(r["建筑"] for r in rows if r["类型"] == "窗")
    cd = Counter(r["建筑"] for r in rows if r["类型"] == "门")
    for b in [x["编号"] for x in plan["建筑"]]:
        print(f"{b:<5}{cw.get(b,0):>4}{cd.get(b,0):>4}")
    print(f"\n合计 {len(rows)} 条 → {dest/'门窗表.csv'}")


if __name__ == "__main__":
    main()
