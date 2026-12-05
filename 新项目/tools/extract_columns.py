#!/usr/bin/env python3
"""柱网提取：每栋建筑的柱位置、截面尺寸、高度、柱距。

数据来源：[Color B03]（橙，柱）网格。一个网格里往往并了很多根柱（如 1792 个面 = 上百根），
所以按水平面 DBSCAN 聚簇，每簇 = 一根柱，再算包围盒（截面）、高度、所在立面线与柱距。

用法：
    .venv/bin/python 新项目/tools/extract_columns.py <glb> 新项目/out/placement_final.json -o 新项目/out
产出 out/柱网.json + 控制台表
"""
from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import trimesh
from sklearn.cluster import DBSCAN

COLOR_COL = "[Color B03]"
PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]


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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    ap.add_argument("--eps", type=float, default=0.35)
    args = ap.parse_args()
    out = Path(args.outdir)

    meshes = load(args.glb)
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    f_map = g2p()

    cols = [m for m in meshes if m["mat"] == COLOR_COL]
    print(f"柱网格 {len(cols)} 个，面合计 {sum(len(m['T']) for m in cols)}")
    if not cols:
        return

    # 全部柱子的三角面质心 → 水平面聚簇
    cents, owner, local = [], [], []
    for mi, m in enumerate(cols):
        c = m["T"].mean(1)
        cents.append(c)
        owner += [mi] * len(c)
        local += list(range(len(c)))
    C = np.concatenate(cents)
    owner = np.array(owner)
    local = np.array(local)
    lab = DBSCAN(eps=args.eps, min_samples=8).fit_predict(np.column_stack([C[:, 0], C[:, 2]]))
    print(f"聚出柱 {len(set(lab)) - (1 if -1 in lab else 0)} 根（eps={args.eps} m），噪声面 {int((lab == -1).sum())}")

    # 每根柱的几何
    raw = []
    for k in sorted(set(lab)):
        if k < 0:
            continue
        sel = lab == k
        idx = np.nonzero(sel)[0]
        V = []
        for i in idx:
            V.append(cols[owner[i]]["T"][local[i]])
        V = np.concatenate(V)
        lo, hi = V.min(0), V.max(0)
        raw.append({"c": [float((lo[0] + hi[0]) / 2), float((lo[2] + hi[2]) / 2)],
                    "w": float(hi[0] - lo[0]), "d": float(hi[2] - lo[2]),
                    "y": [float(lo[1]), float(hi[1])]})
    print(f"有效柱 {len(raw)} 根；截面 均值 {np.mean([r['w'] for r in raw]):.2f}×"
          f"{np.mean([r['d'] for r in raw]):.2f} m")

    # 归到建筑 + 换算到建筑局部轴
    res = {}
    for b in plan["建筑"]:
        code = b["编号"]
        r = b["外接矩形_m"]
        cx, cy = b["形心_局部"]
        ang = math.radians(r[2])
        ca, sa = math.cos(ang), math.sin(ang)
        keep = []
        for q in raw:
            p = f_map(q["c"])
            du = (p[0] - cx) * ca + (p[1] - cy) * sa
            dv = -(p[0] - cx) * sa + (p[1] - cy) * ca
            if abs(du) <= r[0] / 2 + 1.0 and abs(dv) <= r[1] / 2 + 1.0:
                keep.append({"u": round(float(du), 2), "v": round(float(dv), 2),
                             "截面_m": [round(q["w"], 2), round(q["d"], 2)],
                             "高_m": round(q["y"][1] - q["y"][0], 2),
                             "标高_m": [round(q["y"][0], 2), round(q["y"][1], 2)]})
        if not keep:
            continue
        keep.sort(key=lambda z: (round(z["v"], 1), z["u"]))
        us = sorted(q["u"] for q in keep)
        gaps = [round(us[i + 1] - us[i], 2) for i in range(len(us) - 1) if us[i + 1] - us[i] > 0.3]
        res[code] = {"柱数": len(keep), "柱": keep,
                     "柱距_m": {"最小": min(gaps) if gaps else None,
                                "常见": sorted(gaps)[len(gaps) // 2] if gaps else None,
                                "最大": max(gaps) if gaps else None},
                     "截面_m": [round(float(np.mean([q["截面_m"][0] for q in keep])), 2),
                                round(float(np.mean([q["截面_m"][1] for q in keep])), 2)],
                     "柱高_m": [round(min(q["高_m"] for q in keep), 2),
                                round(max(q["高_m"] for q in keep), 2)]}

    for code, v in res.items():
        print(f"\n=== {code}  柱 {v['柱数']} 根  截面 {v['截面_m'][0]}×{v['截面_m'][1]} m  "
              f"柱高 {v['柱高_m'][0]}–{v['柱高_m'][1]} m  柱距 {v['柱距_m']}")
        # 按立面线分组打印
        byline = defaultdict(list)
        for q in v["柱"]:
            byline[round(q["v"] / 1.0)].append(q)
        for line, qs in sorted(byline.items()):
            us = [q["u"] for q in qs]
            sp = [round(us[i + 1] - us[i], 2) for i in range(len(us) - 1)]
            print(f"   线 v={line:+.0f} m：{len(qs)} 根  u = {[round(x,1) for x in us[:12]]}"
                  f"{' ...' if len(us) > 12 else ''}  间距 {sp[:8]}")

    (out / "柱网.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n→ {out / '柱网.json'}")


if __name__ == "__main__":
    main()
