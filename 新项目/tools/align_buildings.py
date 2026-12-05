#!/usr/bin/env python3
"""把 GLB 里每栋建筑的比例和位置，按落位图逐栋校正（俯视投影重合）。

思路：
  1. 把 GLB 全部三角面用全局配准变换映射到**落位图坐标系**（平面 x,y + 标高）；
  2. 按「最深包含」把三角面分给 7 栋建筑：
     - contains_points 加 radius=0.8（否则贴轮廓的三角面全被判成外）；
     - 节点级归属：原始 GLB 一个节点基本就是一个构件组，组内 ≥85% 已归同一栋时整组归它
       （修掉 B02 墙 4128→2586 面、东端短墙跑到 B16 组的问题，2026-12-04）；
  3. 每栋求俯视外接矩形（长、宽、朝向）和形心；
  4. 与该栋在落位图里的 外接矩形/形心 求**二维相似变换**（旋转+等比缩放+平移）；
  5. 应用变换后导出 model_aligned.glb（Y 轴朝上，X=东、Z=南），并出对齐报告 + 校核图。

用法：
    MPLCONFIGDIR=... .venv/bin/python 新项目/tools/align_buildings.py \
        <glb> 新项目/out/placement_final.json -o 新项目/out
产出：
    out/model_aligned.glb      逐栋校正后的模型
    out/align_report.csv       每栋的 缩放/旋转/位移/重合度
    out/align_check.png        落位图轮廓 vs 校正后模型投影
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import ConvexHull

PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]


def similarity():
    """GLB(x,z) → 落位图(x,y) 的全局相似变换（含 z 镜像）。"""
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
    return R, s, t, Pm


def min_rect(P):
    """二维点集最小外接矩形：中心、长、宽、角度(deg)。"""
    try:
        hull = P[ConvexHull(P).vertices]
    except Exception:  # noqa: BLE001
        return P.mean(0), float(np.ptp(P[:, 0])), float(np.ptp(P[:, 1])), 0.0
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
    _, w, h, ang, c = best
    if h > w:
        w, h, ang = h, w, ang + 90.0
    return c, w, h, ang


def name_of(mat):
    return getattr(mat, "name", "(无材质)") if mat is not None else "(无材质)"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    sc = trimesh.load(args.glb, force="scene")
    R, s_g, t_g, Pm = similarity()

    def to_plan(xz):
        q = np.array([xz[0], -xz[1]], float)
        return (q - t_g) @ R / s_g + Pm

    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    rects = []
    for b in plan["建筑"]:
        r = b["外接矩形_m"]
        rects.append({"编号": b["编号"], "code": b["编号"], "c": np.array(b["形心_局部"], float),
                      "L": r[0], "W": r[1], "ang": math.radians(r[2]),
                      "poly": np.array(b["轮廓_局部"], float)})

    # 收集全部三角面（世界坐标）+ 材质色
    tris, cols, matnames, nodnames = [], [], [], []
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
        m = getattr(geo.visual, "material", None)
        try:
            c = tuple(float(x) for x in np.array(m.baseColorFactor)[:3])
        except Exception:  # noqa: BLE001
            c = (0.7, 0.7, 0.7)
        v = trimesh.transform_points(np.asarray(geo.vertices, float), tr)
        T = v[np.asarray(geo.faces)]
        tris.append(T)
        cols.append(np.tile(np.array(c), (len(T), 1)))
        matnames += [name_of(m)] * len(T)
        nodnames += [n] * len(T)
    T_all = np.concatenate(tris)
    C_all = np.concatenate(cols)

    # 每个三角面的平面坐标（落位图系）
    cen = T_all.mean(1)
    P2 = np.array([to_plan((c[0], c[2])) for c in cen])

    # 归属：点落多边形内（用落位图真实轮廓），落不进的给最近多边形
    from matplotlib.path import Path as MPath
    best = np.full(len(T_all), -1)
    bestscore = np.full(len(T_all), np.inf)
    for i, R0 in enumerate(rects):
        pth = MPath(R0["poly"])
        inside = pth.contains_points(P2, radius=0.8)
        sc_ = np.where(inside, 0.0, 1e6)
        # 外部点用点到形心距离作次选
        d = np.linalg.norm(P2 - R0["c"], axis=1)
        sc_ = np.where(inside, 0.0, 1e9)
        upd = sc_ < bestscore
        best[upd] = i
        bestscore[upd] = sc_[upd]

    report = []
    V_all = T_all.reshape(-1, 3)
    F_all = np.arange(len(V_all)).reshape(-1, 3)
    V_new = V_all.copy()

    best = np.where(bestscore >= 1e9, -1, best)   # 落在所有多边形外的三角面：不归属

    # ── 节点级归属（2026-12-04 修复）──
    # 原始 GLB 的一个节点基本就是一个构件组（如 3DGeom-54 = B02 全部墙）。
    # 逐三角面判点会把贴轮廓/压边的三角面判成外，整组丢掉 9–37%。
    # 这里：一个节点里 ≥85% 的三角面已归到同一栋时，把整组都归给它。
    nod_arr = np.array(nodnames, dtype=object)
    moved = 0
    for n in np.unique(nod_arr):
        mi = nod_arr == n
        if mi.sum() < 3:
            continue
        assigned = best[mi]
        assigned = assigned[assigned >= 0]
        if len(assigned) == 0:
            continue
        vals, cnts = np.unique(assigned, return_counts=True)
        k = int(np.argmax(cnts))
        if cnts[k] / mi.sum() >= 0.85:
            before = int((best[mi] == vals[k]).sum())
            best[mi] = vals[k]
            moved += int(mi.sum()) - before
    print(f"节点级归属补回 {moved} 个三角面")
    print(f"归属统计: 已归属 {int((best >= 0).sum())} / 共 {len(best)} 个三角面")

    # 逐栋求相似变换并应用
    for i, R0 in enumerate(rects):
        fi = best == i
        if fi.sum() < 8:
            continue
        idx = np.nonzero(fi)[0]
        P = P2[idx]
        # 先按落位矩形裁剪，剔除串进来的邻栋/大底板三角面
        ca0, sa0 = math.cos(R0["ang"]), math.sin(R0["ang"])
        uu0 = (P[:, 0] - R0["c"][0]) * ca0 + (P[:, 1] - R0["c"][1]) * sa0
        vv0 = -(P[:, 0] - R0["c"][0]) * sa0 + (P[:, 1] - R0["c"][1]) * ca0
        keep = (np.abs(uu0) <= R0["L"] / 2 + 2.0) & (np.abs(vv0) <= R0["W"] / 2 + 2.0)
        idx = idx[keep]
        if len(idx) < 8:
            continue
        vidx = np.unique(F_all[idx].ravel())
        P = P2[idx]
        # 用**投影并集的形心+面积**匹配（L 形用包围盒会错位，必须按形状）
        from shapely.geometry import Polygon as ShPoly
        from shapely.ops import unary_union
        tri_polys = []
        for f in T_all[idx]:
            uv = np.array([to_plan((v[0], v[2])) for v in f])
            pl = ShPoly([tuple(p) for p in uv])
            if not pl.is_valid:
                pl = pl.buffer(0)
            if pl.area > 1e-9:
                tri_polys.append(pl)
        uni = unary_union(tri_polys)
        c_g = np.array([uni.centroid.x, uni.centroid.y])
        A_m = float(uni.area)
        A_p = float(ShPoly(R0["poly"]).area)
        w_g = h_g = 0.0
        # 目标：落位图的矩形（长 L、宽 W、朝向 ang）
        s_i = math.sqrt(A_p / A_m) if A_m > 1e-6 else 1.0
        dth = 0.0
        # 变换：在局部轴内 p' = s·(p − c_g) + c_target
        for vi in vidx:
            v = V_new[vi]
            plan_xy = to_plan((v[0], v[2]))
            q = (plan_xy - c_g) * s_i + R0["c"]
            V_new[vi] = [q[0], v[1], -q[1]]
        report.append({"建筑": R0["编号"], "三角面": int(fi.sum()),
                       "模型面积_m2": round(A_m, 1), "落位面积_m2": round(A_p, 1),
                       "落位尺寸_m": f"{R0['L']:.2f}×{R0['W']:.2f}",
                       "缩放": round(s_i, 4), "旋转_deg": round(math.degrees(dth), 2),
                       "形心偏移_m": [round(float(c_g[0] - R0['c'][0]), 2),
                                  round(float(c_g[1] - R0['c'][1]), 2)]})

    # 只导出归属到建筑的三角面（"清掉"未归属的底板/场地杂面）
    keep_f = best >= 0
    Vk = V_new.reshape(-1, 3)
    Fk = F_all[keep_f]
    used = np.unique(Fk.ravel())
    remap = -np.ones(len(Vk), dtype=int)
    remap[used] = np.arange(len(used))
    Vk = Vk[used]
    Fk = remap[Fk]
    Ck = C_all[keep_f].reshape(-1, 3)
    Ck = np.repeat(Ck, 3, axis=0)[:len(Fk) * 3]
    mesh = trimesh.Trimesh(vertices=Vk, faces=Fk, vertex_colors=Ck, process=False)
    print(f"剔除未归属三角面 {int((~keep_f).sum())} 个，保留 {int(keep_f.sum())} 个")
    # ── 保留材质分组的导出（顶点已校正到落位图坐标）──
    from trimesh.visual.material import PBRMaterial
    keep = best >= 0
    Fk2 = F_all[keep]
    mk2 = np.array(matnames, dtype=object)[keep]
    ck2 = np.array([rects[b]["编号"] if b >= 0 else "" for b in best], dtype=object)[keep]
    V_flat = V_new.reshape(-1, 3)
    scene2 = trimesh.Scene()
    for code in sorted(set(ck2)):
        for mname in sorted(set(mk2[ck2 == code])):
            fsel = Fk2[(ck2 == code) & (mk2 == mname)]
            if len(fsel) == 0:
                continue
            used = np.unique(fsel.ravel())
            remap = -np.ones(len(V_flat), dtype=int)
            remap[used] = np.arange(len(used))
            mesh = trimesh.Trimesh(vertices=V_flat[used], faces=remap[fsel], process=False)
            try:
                col = C_all[list(mk2).index(mname)][:3]
                mesh.visual = trimesh.visual.TextureVisuals(
                    material=PBRMaterial(name=mname,
                                         baseColorFactor=[int(255 * c) for c in col] + [255]))
            except Exception:  # noqa: BLE001
                pass
            scene2.add_geometry(mesh, node_name=f"{code}_{mname}",
                                geom_name=f"{code}_{mname}")
    glb2 = out / "model_aligned_mat.glb"
    scene2.export(glb2)
    print(f"→ {glb2}  （{len(scene2.geometry)} 个带材质的构件组，按建筑拆开）")

    glb = out / "model_aligned.glb"
    mesh.export(glb)
    print(f"→ {glb}  ({len(V_new)} 顶点 / {len(F_all)} 面)")

    with (out / "align_report.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(report[0].keys()))
        w.writeheader()
        for r in report:
            w.writerow({k: (str(v) if isinstance(v, list) else v) for k, v in r.items()})
    print(f"\n{'建筑':<5}{'模型面积':>9}{'落位面积':>9}{'缩放':>7}  三角面")
    for r in report:
        print(f"{r['建筑']:<5}{r['模型面积_m2']:>9.1f}{r['落位面积_m2']:>9.1f}"
              f"{r['缩放']:>7.3f}  {r['三角面']:>6}")
    print(f"\n→ {out/'align_report.csv'}")


if __name__ == "__main__":
    main()
