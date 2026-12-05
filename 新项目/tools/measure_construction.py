#!/usr/bin/env python3
"""从 GLB 量出构造参数：墙厚、楼板厚、梁截面、柱截面，写回落位图 JSON。

材料约定（用户确认）：
    楼板=[Color G03]  梁=[Color E03]  楼顶=[Color J02]  墙=[Color M03]/[Color M04]  柱=[Color B03]

量法：
    楼板厚 = 楼板件的 Y 向厚度（多条取中位数）
    梁     = 梁件的 Y 向高度 + 平面短边
    墙厚   = 同向墙面的两个平行面偏移差（只取竖直面，聚成两组取间距）
    柱截面 = 柱件聚类后的水平包围盒（长短边）

用法：
    .venv/bin/python 新项目/tools/measure_construction.py <glb> 新项目/out/placement_final.json -o 新项目/out
产出 out/构造参数.json，并把「构造参数」写进 placement_final.json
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

MAT = {"[Color G03]": "楼板", "[Color E03]": "梁", "[Color J02]": "楼顶",
       "[Color M03]": "墙", "[Color M04]": "墙", "[Color B03]": "柱"}
PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]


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

    from matplotlib.path import Path as MPath
    polys = [(b["编号"], MPath(np.array(b["轮廓_局部"], float)),
              math.radians(b["外接矩形_m"][2])) for b in plan["建筑"]]

    # 收集：每栋 × 材料 → 三角面
    bucket = defaultdict(list)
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
        role = MAT.get(name)
        if role is None:
            continue
        v = trimesh.transform_points(np.asarray(geo.vertices, float), tr)
        T = v[np.asarray(geo.faces)]
        cen = T.mean(1)
        P = np.array([f_map((c[0], c[2])) for c in cen])
        for code, pth, ang in polys:
            inside = pth.contains_points(P)
            if inside.any():
                bucket[(code, role)].append(T[inside])

    res = {}
    for code in [b["编号"] for b in plan["建筑"]]:
        rec = {}
        # 楼板厚
        if (code, "楼板") in bucket:
            # **逐层报**：地坪和楼层楼板厚度不同，取中位数会得到一个没有意义的平均值
            slabs = []
            for T1 in bucket[(code, "楼板")]:
                V = T1.reshape(-1, 3)
                lo_y, hi_y = float(V[:, 1].min()), float(V[:, 1].max())
                d = hi_y - lo_y
                if 0.01 < d < 1.0:
                    slabs.append({"标高_m": [round(lo_y, 2), round(hi_y, 2)],
                                  "厚_m": round(d, 3),
                                  "平面_m": [round(float(V[:, 0].max() - V[:, 0].min()), 1),
                                            round(float(V[:, 2].max() - V[:, 2].min()), 1)]})
            slabs.sort(key=lambda z: z["标高_m"][0])
            rec["楼板"] = slabs
            rec["楼板件数"] = len(slabs)
            # 主楼板 = 标高最高的那块（楼层板），地坪单独列
            if slabs:
                amax = max(s["平面_m"][0] * s["平面_m"][1] for s in slabs)
                main = [s for s in slabs if s["平面_m"][0] * s["平面_m"][1] >= 0.5 * amax]
                top = max(main, key=lambda z: z["标高_m"][1])
                rec["楼板厚_m"] = top["厚_m"]
                rec["楼板厚说明"] = (f"取主楼板（面积≥最大者的 50%，标高最高的那块）："
                                f"标高 {top['标高_m'][0]}–{top['标高_m'][1]}，"
                                f"平面 {top['平面_m'][0]}×{top['平面_m'][1]}")
        # 梁：高度 + 平面短边
        if (code, "梁") in bucket:
            # 逐件量（每件是独立的梁段），取中位数，不能把全部梁并成一个包围盒
            dims = []
            for T1 in bucket[(code, "梁")]:
                V = T1.reshape(-1, 3)
                dims.append((V[:, 0].max() - V[:, 0].min(),
                             V[:, 1].max() - V[:, 1].min(),
                             V[:, 2].max() - V[:, 2].min()))
            A = np.array(dims)
            rec["梁件数"] = len(dims)
            rec["梁件尺寸_m"] = [round(float(np.median(A[:, 0])), 2),
                             round(float(np.median(A[:, 1])), 2),
                             round(float(np.median(A[:, 2])), 2)]
            rec["梁截面_m"] = [round(float(np.median(np.minimum(A[:, 0], A[:, 2]))), 2),
                            round(float(np.median(A[:, 1])), 2)]
        # 柱：水平包围盒（聚类）
        if (code, "柱") in bucket:
            T = np.concatenate(bucket[(code, "柱")])
            cen = T.mean(1)
            lab = DBSCAN(eps=0.35, min_samples=6).fit_predict(np.column_stack([cen[:, 0], cen[:, 2]]))
            ws, ds = [], []
            for k in sorted(set(lab)):
                if k < 0:
                    continue
                sel = T[lab == k].reshape(-1, 3)
                ws.append(sel[:, 0].max() - sel[:, 0].min())
                ds.append(sel[:, 2].max() - sel[:, 2].min())
            if ws:
                rec["柱截面_m"] = [round(float(np.median(ws)), 2), round(float(np.median(ds)), 2)]
                rec["柱数"] = len(ws)
        # 墙厚：同向竖直面两个平行面的偏移差
        if (code, "墙") in bucket:
            T = np.concatenate(bucket[(code, "墙")])
            e1 = T[:, 1] - T[:, 0]
            e2 = T[:, 2] - T[:, 0]
            nr = np.cross(e1, e2)
            ln = np.linalg.norm(nr, axis=1, keepdims=True)
            ln[ln == 0] = 1
            nr = nr / ln
            vert = np.abs(nr[:, 1]) < 0.5
            thick = []
            ang = next(a for c, _, a in polys if c == code)
            for d in (np.array([math.cos(ang), 0, math.sin(ang)]),
                      np.array([-math.cos(ang), 0, -math.sin(ang)]),
                      np.array([-math.sin(ang), 0, math.cos(ang)]),
                      np.array([math.sin(ang), 0, -math.cos(ang)])):
                m = vert & (nr @ d > 0.85)
                if m.sum() < 20:
                    continue
                q = np.sort(np.round((T[m].mean(1) @ d) * 50) / 50)
                hist, edges = np.histogram(q, bins=120)
                top = np.argsort(hist)[::-1][:6]
                centers = sorted({round((edges[i] + edges[i + 1]) / 2, 2) for i in top})
                diffs = [abs(centers[i + 1] - centers[i]) for i in range(len(centers) - 1)]
                diffs = [x for x in diffs if 0.08 < x < 0.8]
                if diffs:
                    thick.append(min(diffs))
            if thick:
                rec["墙厚_m"] = round(float(np.median(thick)), 2)
                rec["墙厚样本_m"] = [round(x, 2) for x in sorted(thick)]
        res[code] = rec

    # 缺墙厚的按用户口径默认 200 mm，并标注来源
    DEFAULT_WALL = 0.20
    for code, r in res.items():
        if r.get("墙厚_m"):
            r["墙厚来源"] = "模型实测"
        else:
            r["墙厚_m"] = DEFAULT_WALL
            r["墙厚来源"] = "默认值（用户指定 200 mm）"

    (out / "构造参数.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for b in plan["建筑"]:
        b["构造参数"] = res.get(b["编号"], {})
    (out / "placement_final.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1),
                                              encoding="utf-8")
    print(f"{'建筑':<5}{'墙厚':>6}{'楼板厚':>7}{'梁截面':>14}{'柱截面':>14}")
    for code, r in res.items():
        print(f"{code:<5}{str(r.get('墙厚_m')):>6}{str(r.get('楼板厚_m')):>7}"
              f"{str(r.get('梁截面_m')):>14}{str(r.get('柱截面_m')):>14}")
    print(f"\n→ {out/'构造参数.json'} ；已写入 placement_final.json 的 构造参数 字段")


if __name__ == "__main__":
    main()
