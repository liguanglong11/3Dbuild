#!/usr/bin/env python3
"""门窗表（纯几何精确版）：墙立面投影做多边形布尔，空出来的区域就是洞口。

做法（不靠渲染、不靠目视、不靠栅格）：
  1. 取某立面方向上的外皮三角面，投影到 (沿立面 u, 标高 v) 平面；
  2. shapely 把这些三角面做**精确并集** → 得到墙面的实体轮廓（带洞的多边形）；
  3. 多边形的**内环**就是墙面上真正空出来的区域（门窗洞口）；
  4. 内环包围盒 → 宽、高、窗台标高；底部 <0.35 m → 门（无过梁）；
     顶边非直线（内环顶点 >6 且中部高于两端）→ 拱顶；
  5. 宽 >6 m 的洞按柱间跨数拆分。

产出 out/门窗表_几何.csv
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

ROLE = {"[Color G03]": "楼板", "[Color E03]": "梁", "[Color J02]": "楼顶",
        "[Color M03]": "墙", "[Color M04]": "墙", "[Color B03]": "柱"}
PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]
BAND_MIN, DOOR_SILL, MIN_W, MIN_H = 6.0, 0.35, 0.4, 0.6


def load(glb):
    sc = trimesh.load(glb, force="scene")
    out = []
    for n in sc.graph.nodes:
        try:
            tr, g = sc.graph[n]
        except Exception:  # noqa: BLE001
            continue
        if g is None:
            continue
        geo = sc.geometry[g]
        if len(geo.faces) == 0:
            continue
        mat = getattr(geo.visual, "material", None)
        name = getattr(mat, "name", "(无材质)") if mat is not None else "(无材质)"
        v = trimesh.transform_points(np.asarray(geo.vertices, float), tr)
        out.append({"name": n, "mat": name, "T": v[np.asarray(geo.faces)], "lo": v.min(0), "hi": v.max(0)})
    return out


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


def holes_of(F2, axis):
    """F2: (N,3,2) 平面坐标三角面；axis: 2D 沿立面方向。"""
    tris = []
    for f in F2:
        u = f @ axis
        v = f[:, 1]
        p = ShPoly([(float(u[0]), float(v[0])), (float(u[1]), float(v[1])), (float(u[2]), float(v[2]))])
        if not p.is_valid:
            p = p.buffer(0)
        if p.area > 1e-6:
            tris.append(p)
    if not tris:
        return []
    uni = unary_union(tris)
    parts = list(uni.geoms) if uni.geom_type == "MultiPolygon" else [uni]
    res = []
    for part in parts:
        for ring in part.interiors:
            poly = ShPoly(ring)
            b = poly.bounds
            res.append({"u0": float(b[0]), "sill": float(b[1]),
                        "w": float(b[2] - b[0]), "h": float(b[3] - b[1]),
                        "ring": np.array(ring.coords)})
    return res


def is_arch(ring):
    """顶边非直线：取最高点附近与两侧的落差。"""
    if len(ring) <= 6:
        return False
    v = ring[:, 1]
    top = v.max()
    low = v.min()
    if top - low < 1.0:
        return False
    band = v >= top - 0.03
    near_top = ring[band]
    u_span = near_top[:, 0].max() - near_top[:, 0].min()
    return 0.15 < u_span < 0.9 * (ring[:, 0].max() - ring[:, 0].min())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    meshes = load(args.glb)
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    f_map = g2p()
    rows = []

    for b in plan["建筑"]:
        code = b["编号"]
        rect = b["外接矩形_m"]
        cx, cy = b["形心_局部"]
        ang = math.radians(rect[2])
        L, W = rect[0], rect[1]
        U = np.array([math.cos(ang), 0, math.sin(ang)])
        N = np.array([-math.sin(ang), 0, math.cos(ang)])

        def in_box(m):
            p = f_map(((m["lo"] + m["hi"]) / 2)[[0, 2]])
            du = (p[0] - cx) * math.cos(ang) + (p[1] - cy) * math.sin(ang)
            dv = -(p[0] - cx) * math.sin(ang) + (p[1] - cy) * math.cos(ang)
            return abs(du) <= L / 2 + 8 and abs(dv) <= W / 2 + 8

        mine = [m for m in meshes if in_box(m)]
        walls = [m for m in mine if ROLE.get(m["mat"]) == "墙" and np.max(m["hi"] - m["lo"]) > 8]
        # 原点用**模型自身的墙面质心**：模型与落位图有 1~4 m 整体偏移，
        # 用落位形心会把所有局部坐标带偏
        if walls:
            pts = []
            for m in walls:
                V = m["T"].reshape(-1, 3)
                for p in V[::7]:
                    pts.append(f_map((p[0], p[2])))
            mc = np.mean(np.array(pts), axis=0)
        else:
            mc = np.array([cx, cy])
        u_center = mc[0] * math.cos(ang) + mc[1] * math.sin(ang)
        v_center = -mc[0] * math.sin(ang) + mc[1] * math.cos(ang)
        col_us = []
        for m in mine:
            if ROLE.get(m["mat"]) == "柱":
                col_us += list(m["T"].reshape(-1, 3) @ U)

        for fname, dirv, axis in [("长边A", N, U), ("长边B", -N, U),
                                  ("短边A", U, N), ("短边B", -U, N)]:
            ops = []
            for m in walls:
                T = m["T"]
                e1 = T[:, 1] - T[:, 0]
                e2 = T[:, 2] - T[:, 0]
                nr = np.cross(e1, e2)
                ln = np.linalg.norm(nr, axis=1, keepdims=True)
                ln[ln == 0] = 1
                nr = nr / ln
                F = T[nr @ dirv > 0.85]
                if len(F) < 10:
                    continue
                ops += holes_of(F, axis)
            if not ops:
                continue
            ded = []
            for o in sorted(ops, key=lambda z: (z["sill"], z["u0"])):
                if any(abs(o["u0"] - q["u0"]) < 0.4 and abs(o["sill"] - q["sill"]) < 0.4 for q in ded):
                    continue
                ded.append(o)
            for o in ded:
                if o["w"] < MIN_W or o["h"] < MIN_H:
                    continue
                typ = "门" if o["sill"] < DOOR_SILL else "窗"
                band = o["w"] > BAND_MIN
                n_bay = 1
                if band and col_us:
                    cs = sorted(c for c in col_us if o["u0"] - 0.5 <= c <= o["u0"] + o["w"] + 0.5)
                    if len(cs) > 2:
                        n_bay = max(1, sum(1 for i in range(len(cs) - 1) if cs[i + 1] - cs[i] > 0.8))
                form = "拱顶" if (is_arch(o["ring"]) and not band) else "矩形"
                off = u_center if fname.startswith("长") else v_center
                for k in range(n_bay):
                    rows.append({
                        "建筑": code, "立面": fname, "类型": typ, "洞口形式": form,
                        "过梁": "无" if typ == "门" else "有",
                        "宽_m": round(o["w"] / n_bay, 2), "高_m": round(o["h"], 2),
                        "底标高_m": round(o["sill"], 2),
                        "顶标高_m": round(o["sill"] + o["h"], 2),
                        "沿立面位置_m": round(o["u0"] + o["w"] * (k + 0.5) / n_bay - off, 2),
                        "面积_m2": round(o["w"] * o["h"] / n_bay, 2),
                        "跨数": n_bay,
                        "来源": "shapely 精确布尔（墙面并集的内环）",
                    })

    cols = ["建筑", "立面", "类型", "洞口形式", "过梁", "宽_m", "高_m", "底标高_m",
            "顶标高_m", "沿立面位置_m", "面积_m2", "跨数", "来源"]
    with (out / "门窗表_几何.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in cols})

    agg = defaultdict(int)
    for r in rows:
        agg[(r["建筑"], r["类型"])] += 1
    print(f"{'建筑':<6}{'窗':>5}{'门':>5}")
    for b in [x["编号"] for x in plan["建筑"]]:
        print(f"{b:<6}{agg.get((b, '窗'), 0):>5}{agg.get((b, '门'), 0):>5}")
    print(f"\n合计 {len(rows)} 行 → {out / '门窗表_几何.csv'}")
    for r in rows[:10]:
        print("  ", r["建筑"], r["立面"], r["类型"], r["洞口形式"], r["宽_m"], "×", r["高_m"],
              "底", r["底标高_m"])


if __name__ == "__main__":
    main()
