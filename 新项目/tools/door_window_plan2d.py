#!/usr/bin/env python3
"""门窗表（2D 平面版）：全程在落位图平面里算，不混 3D 坐标。

之前反复出错的原因是：轴向量按平面算（cos/sin），顶点却是 3D（z 是 y 的镜像），
两者点乘出来的位置不属于任何一个坐标系。这里统一：
    顶点 (x,y,z) → 平面 (x, −y)，标高取 z? 不 —— GLB 里 Y 才是标高，
    所以平面 (X, −Z)、标高 Y。
然后 2D 法向、2D 轴、2D 并集，全在同一坐标里。

用法：
    .venv/bin/python 新项目/tools/door_window_plan2d.py <glb> 新项目/out/placement_final.json -o 新项目/out
输出 out/门窗表_几何.csv（覆盖旧文件）
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Polygon as ShPoly
from shapely.ops import unary_union

PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]
WALL_MATS = ("[Color M03]", "[Color M04]")
DOOR_SILL, MIN_W, MIN_H = 0.35, 0.4, 0.6


def g2p():
    Pm = np.mean([p[0] for p in PAIRS], axis=0)
    Q = np.array([[p[1][0], -p[1][1]] for p in PAIRS])
    Pc = np.array([p[0] for p in PAIRS]) - Pm
    Qc = Q - Q.mean(0)
    U, S, Vt = np.linalg.svd(Qc.T @ Pc)
    R = U @ Vt
    if np.linalg.det(R) < 0:
        U[:, -1] *= -1
        R = U @ Vt
    s = S.sum() / (Pc ** 2).sum()
    t = Q.mean(0) - (Pc @ R.T * s).mean(0)
    return lambda xz: (np.array([xz[0], -xz[1]], float) - t) @ R / s + Pm


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    sc = trimesh.load(args.glb, force="scene")
    f_map = g2p()
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))

    # 收集墙面三角面 → 平面 2D + 标高
    tris, elev, nrm3 = [], [], []
    for name, g in sc.geometry.items():
        mat = getattr(g.visual.material, "name", "") if hasattr(g.visual, "material") else ""
        if mat not in WALL_MATS:
            continue
        V = np.asarray(g.vertices, float)
        F = np.asarray(g.faces)
        P = np.array([f_map((v[0], v[2])) for v in V])
        tris.append(P[F])
        elev.append(V[:, 1][F])
        T3 = V[F]
        n3 = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0])
        l3 = np.linalg.norm(n3, axis=1, keepdims=True)
        l3[l3 == 0] = 1
        nrm3.append(n3 / l3)
    T = np.concatenate(tris)
    Y = np.concatenate(elev)
    N3 = np.concatenate(nrm3)
    # 3D 法向 → 平面法向（平面 y = −Z）
    NF = np.column_stack([N3[:, 0], -N3[:, 2]])     # 面法向（平面），别和立面的 N2 重名
    ln2 = np.linalg.norm(NF, axis=1, keepdims=True)
    ln2[ln2 == 0] = 1
    NF = NF / ln2
    print(f"墙面三角面 {len(T)}")

    from matplotlib.path import Path as MPath
    rows = []
    for b in plan["建筑"]:
        code = b["编号"]
        poly = MPath(np.array(b["轮廓_局部"], float))
        cen = T.mean(1)
        inside = poly.contains_points(cen, radius=0.8)
        if inside.sum() == 0:
            continue
        TB, YB, NB = T[inside], Y[inside], NF[inside]
        cx, cy = b["形心_局部"]
        ang = math.radians(b["外接矩形_m"][2])
        L, W = b["外接矩形_m"][0], b["外接矩形_m"][1]
        U2 = np.array([math.cos(ang), math.sin(ang)])
        N2 = np.array([-math.sin(ang), math.cos(ang)])

        nrm = NB      # 用 3D 法向投到平面（平面里的"法向"对竖直墙是退化的，不能用）

        # 用该栋模型墙面的质心做原点（模型与落位图有整体偏移）
        mc = TB.reshape(-1, 2).mean(0)
        for fname, dirv, axis, half in [("长边A", N2, U2, W / 2), ("长边B", -N2, U2, W / 2),
                                        ("短边A", U2, N2, L / 2), ("短边B", -U2, N2, L / 2)]:
            sel = (nrm[:, 0] * dirv[0] + nrm[:, 1] * dirv[1]) > 0.85
            if sel.sum() < 10:
                continue
            # 位置：贴着该立面线（平面里这条判断才有意义）
            pos = (TB[sel].mean(1) - mc) @ dirv
            keep = np.abs(np.abs(pos) - half) < 1.5
            if keep.sum() < 8:
                keep = np.ones_like(pos, dtype=bool)
            F2, FY = TB[sel][keep], YB[sel][keep]
            polys = []
            for k in range(len(F2)):
                s = F2[k] @ axis
                pl = ShPoly([(float(s[0]), float(FY[k, 0])), (float(s[1]), float(FY[k, 1])),
                             (float(s[2]), float(FY[k, 2]))])
                if not pl.is_valid:
                    pl = pl.buffer(0)
                if pl.area > 1e-9:
                    polys.append(pl)
            if not polys:
                continue
            s_c = float(mc @ axis)
            for part in (list(unary_union(polys).geoms)
                         if unary_union(polys).geom_type == "MultiPolygon"
                         else [unary_union(polys)]):
                for ring in part.interiors:
                    pl = ShPoly(ring)
                    bx = pl.bounds
                    w, h = bx[2] - bx[0], bx[3] - bx[1]
                    if w < MIN_W or h < MIN_H:
                        continue
                    typ = "门" if bx[1] < DOOR_SILL else "窗"
                    rows.append({"建筑": code, "立面": fname, "类型": typ,
                                 "洞口形式": "拱顶" if len(ring.coords) > 6 else "矩形",
                                 "过梁": "无" if typ == "门" else "有",
                                 "宽_m": round(w, 2), "高_m": round(h, 2),
                                 "底标高_m": round(bx[1], 2), "顶标高_m": round(bx[3], 2),
                                 "沿立面位置_m": round((bx[0] + bx[2]) / 2 - s_c, 2),
                                 "面积_m2": round(w * h, 2),
                                 "来源": "2D 平面精确布尔"})

    cols = ["建筑", "立面", "类型", "洞口形式", "过梁", "宽_m", "高_m", "底标高_m",
            "顶标高_m", "沿立面位置_m", "面积_m2", "来源"]
    with (out / "门窗表_几何.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)

    cw = Counter(r["建筑"] for r in rows if r["类型"] == "窗")
    cd = Counter(r["建筑"] for r in rows if r["类型"] == "门")
    print(f"{'建筑':<5}{'窗':>4}{'门':>4}   位置范围（窗）")
    for b in [x["编号"] for x in plan["建筑"]]:
        ss = [float(r["沿立面位置_m"]) for r in rows if r["建筑"] == b and r["类型"] == "窗"]
        rng = f"{min(ss):.1f} ~ {max(ss):.1f}" if ss else "-"
        print(f"{b:<5}{cw.get(b,0):>4}{cd.get(b,0):>4}   {rng}")
    print(f"\n合计 {len(rows)} 条 → {out/'门窗表_几何.csv'}")


if __name__ == "__main__":
    main()
