#!/usr/bin/env python3
"""GLB 俯视投影 ↔ 落位图 对应关系。

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/match_glb.py \
        新项目/图纸/glb/xxx.glb 新项目/out/placement_final.json -o 新项目/out

原理:
  1. GLB 里每个建筑都是「上下两块盖板 + 侧墙」的棱柱；盖板 y 跨度 <0.3 m，面积即footprint。
     取盖板的最大/最小 y 得到檐口高度。
  2. 按「尺寸 + 面积」与落位图里的 B## 配对；
  3. 用配对点做**带镜像的相似变换**最小二乘（GLB 的 z = −落位图的 y，导出坐标系翻转），
     残差用来验证配对是否正确。残差 <1 m 即视为匹配成立。
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import ConvexHull
from scipy.optimize import minimize


def cap_polygons(glb):
    """返回 GLB 里所有盖板：面积、最小外接矩形、高度、多边形点。"""
    sc = trimesh.load(glb, force="scene")
    caps = []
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
        v = trimesh.transform_points(np.asarray(geo.vertices, float), tr)
        lo, hi = v.min(0), v.max(0)
        if hi[1] - lo[1] >= 0.3:          # 不是水平盖板
            continue
        P = v[:, [0, 2]]
        try:
            hull = P[ConvexHull(P).vertices]
        except Exception:  # noqa: BLE001
            continue
        a = 0.0
        for i in range(len(hull)):
            x1, y1 = hull[i]
            x2, y2 = hull[(i + 1) % len(hull)]
            a += x1 * y2 - x2 * y1
        area = abs(a) / 2
        if area < 20:
            continue
        best = None
        nn = len(hull)
        for i in range(nn):
            e = hull[(i + 1) % nn] - hull[i]
            L = math.hypot(*e)
            if L < 1e-9:
                continue
            u = e / L
            w_ = np.array([-u[1], u[0]])
            q = (hull - hull[i]) @ u
            r = (hull - hull[i]) @ w_
            w, h = float(q.max() - q.min()), float(r.max() - r.min())
            if best is None or w * h < best[0]:
                c = hull[i] + u * ((q.max() + q.min()) / 2) + w_ * ((r.max() + r.min()) / 2)
                best = (w * h, w, h, c)
        caps.append({
            "mesh": n, "y": round(float(v[:, 1].mean()), 2), "面积_m2": round(area, 1),
            "长_m": round(max(best[1], best[2]), 2), "宽_m": round(min(best[1], best[2]), 2),
            "形心_xz": [round(float(best[3][0]), 2), round(float(best[3][1]), 2)],
        })
    # 同一栋的上下盖板形心相同 → 合并
    merged = []
    for c in sorted(caps, key=lambda z: z["形心_xz"][0]):
        hit = None
        for m in merged:
            if (abs(c["形心_xz"][0] - m["形心_xz"][0]) < 0.5
                    and abs(c["形心_xz"][1] - m["形心_xz"][1]) < 0.5):
                hit = m
                break
        if hit:
            hit["顶_m"] = max(hit["顶_m"], c["y"])
            hit["底_m"] = min(hit["底_m"], c["y"])
            hit["面积_m2"] = max(hit["面积_m2"], c["面积_m2"])
        else:
            merged.append({**c, "顶_m": c["y"], "底_m": c["y"]})
    for m in merged:
        m["高度_m"] = round(m["顶_m"] - m["底_m"], 2)
    merged.sort(key=lambda z: -z["面积_m2"])
    for i, m in enumerate(merged, 1):
        m["id"] = f"G{i:02d}"
    return merged


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    caps = cap_polygons(args.glb)
    print("GLB 建筑体块：")
    for c in caps:
        print(f"  {c['id']}  {c['长_m']:6.1f}×{c['宽_m']:5.1f}  {c['面积_m2']:7.1f} m²  "
              f"高 {c['高度_m']:5.2f} m  形心({c['形心_xz'][0]:6.1f},{c['形心_xz'][1]:7.1f})")

    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    bs = plan["建筑"]
    print("\n落位图建筑：")
    for b in bs:
        print(f"  {b['编号']:4s} {b['面积_m2']:7.1f} m²")

    # 手工配对（按尺寸/面积，脚本里写死以便复现；残差会验证对错）
    MATCH = [("B01", "G02"), ("B02", "G03"), ("B17", "G05"), ("B08", "G04")]
    P, Q, used = [], [], []
    for code, gid in MATCH:
        b = next(x for x in bs if x["编号"] == code)
        c = next(x for x in caps if x["id"] == gid)
        P.append(b["形心_局部"]); Q.append(c["形心_xz"]); used.append((code, gid))
    P, Q = np.array(P, float), np.array(Q, float)

    Pm, Qm = P.mean(0), Q.mean(0)
    Pc, Qc = P - Pm, Q - Qm
    Qc2 = Qc.copy(); Qc2[:, 1] *= -1          # GLB 的 z = −落位图的 y

    def solve(v):
        s, th, tx, tz = v
        R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
        return (Pc @ R.T) * s + np.array([tx, tz])

    res = minimize(lambda v: np.sum((solve(v) - Qc2) ** 2), [1.0, 0.0, Qm[0], Qm[1]],
                   method="Nelder-Mead", options={"maxiter": 8000, "fatol": 1e-10})
    s, th, tx, tz = res.x
    R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
    err = np.linalg.norm((Pc @ R.T) * s + np.array([tx, tz]) - Qc2, axis=1)
    print(f"\n相似变换: 比例 {s:.4f}  旋转 {math.degrees(th):.2f}°  最大残差 {err.max():.2f} m")
    for (code, gid), e in zip(used, err):
        print(f"  {code:4s}↔{gid}  残差 {e:.2f} m")

    def to_plan(xz):
        """GLB(x,z) → 落位图(x,y)。"""
        q = np.asarray(xz, float).copy()
        q[..., 1] *= -1
        q = q - np.array([tx, tz])
        return q @ R / s + Pm

    rows = []
    for code, gid in used:
        b = next(x for x in bs if x["编号"] == code)
        c = next(x for x in caps if x["id"] == gid)
        rows.append({"落位图编号": code, "GLB": gid,
                     "落位面积_m2": b["面积_m2"], "GLB面积_m2": c["面积_m2"],
                     "GLB尺寸_m": [c["长_m"], c["宽_m"]], "檐口高_m": c["顶_m"],
                     "GLB形心_落位图坐标": [round(float(v), 2) for v in to_plan(c["形心_xz"])]})
    for r, e in zip(rows, err):
        r["残差_m"] = round(float(e), 2)
        r["面积差_pct"] = round((r["GLB面积_m2"] - r["落位面积_m2"]) / r["落位面积_m2"] * 100, 1)

    unmatched = [b["编号"] for b in bs if b["编号"] not in {m[0] for m in MATCH}]
    res_obj = {"来源": Path(args.glb).name, "变换": {"比例": round(float(s), 5),
               "旋转_deg": round(float(math.degrees(th)), 3), "镜像_z": True},
               "对应": rows, "GLB未配对的体块": [c["id"] for c in caps
               if c["id"] not in {m[1] for m in MATCH}], "落位图未配对": unmatched}
    (out / "glb_match.json").write_text(json.dumps(res_obj, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n落位图未在 GLB 中找到: {unmatched}")
    print(f"→ {out / 'glb_match.json'}")


if __name__ == "__main__":
    main()
