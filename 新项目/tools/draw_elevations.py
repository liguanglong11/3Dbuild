#!/usr/bin/env python3
"""按几何数据出四立面图（正投影，不用渲染）。

对每栋建筑、四个方向：
  1. 取墙体三角面，投影到 (沿立面 u, 标高 v)；
  2. shapely 精确并集 → 墙面轮廓 + 内环（洞口）；
  3. 画：墙=浅灰实心，窗=白色+深框，门=浅橙+深框，拱顶画半圆；
  4. 标总长/总高/窗台高，较大的洞口标尺寸。

产出 out/立面图/<编号>_四立面.png
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Polygon as ShPoly
from shapely.ops import unary_union

ROLE = {"[Color M03]": "墙", "[Color M04]": "墙"}
PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]
DOOR_SILL = 0.35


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


def facade_poly(T_list, dirv, axis):
    tris = []
    for T in T_list:
        e1 = T[:, 1] - T[:, 0]
        e2 = T[:, 2] - T[:, 0]
        nr = np.cross(e1, e2)
        ln = np.linalg.norm(nr, axis=1, keepdims=True)
        ln[ln == 0] = 1
        nr = nr / ln
        F = T[nr @ dirv > 0.85]
        for f in F:
            u = f @ axis
            v = f[:, 1]
            p = ShPoly([(float(u[0]), float(v[0])), (float(u[1]), float(v[1])), (float(u[2]), float(v[2]))])
            if not p.is_valid:
                p = p.buffer(0)
            if p.area > 1e-6:
                tris.append(p)
    if not tris:
        return None
    return unary_union(tris)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)
    (out / "立面图").mkdir(parents=True, exist_ok=True)

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MplPoly, Arc
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    meshes = load(args.glb)
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    f_map = g2p()

    # ── 全体墙面三角面，一次算好归属（按"最深处在内"打分，避免重叠矩形串墙）──
    rects = []
    for b in plan["建筑"]:
        r = b["外接矩形_m"]
        rects.append({"code": b["编号"], "cx": b["形心_局部"][0], "cy": b["形心_局部"][1],
                      "ang": math.radians(r[2]), "L": r[0], "W": r[1]})
    owner = {}
    for m in meshes:
        if ROLE.get(m["mat"]) != "墙":
            continue
        T = m["T"]
        cen = T.mean(1)
        P = np.array([f_map((c[0], c[2])) for c in cen])
        for bi, R in enumerate(rects):
            ca, sa = math.cos(R["ang"]), math.sin(R["ang"])
            du = (P[:, 0] - R["cx"]) * ca + (P[:, 1] - R["cy"]) * sa
            dv = -(P[:, 0] - R["cx"]) * sa + (P[:, 1] - R["cy"]) * ca
            score = np.maximum(np.abs(du) / (R["L"] / 2), np.abs(dv) / (R["W"] / 2))
            for fi in range(len(T)):
                cur = owner.get((id(m), fi))
                if score[fi] <= 1.0 and (cur is None or score[fi] < cur[0]):
                    owner[(id(m), fi)] = (score[fi], bi)

    for b in plan["建筑"]:
        code = b["编号"]
        rect = b["外接矩形_m"]
        cx, cy = b["形心_局部"]
        ang = math.radians(rect[2])
        L, W = rect[0], rect[1]
        U = np.array([math.cos(ang), 0, math.sin(ang)])
        N = np.array([-math.sin(ang), 0, math.cos(ang)])

        bids = {i for i, R in enumerate(rects) if R["code"] == code}
        bi = next(iter(bids))
        walls = []
        for m in meshes:
            if ROLE.get(m["mat"]) != "墙":
                continue
            T = m["T"]
            sel = np.array([ (k, fi) in owner and owner[(k, fi)][1] == bi
                             for k, fi in [(id(m), f) for f in range(len(T))] ])
            if sel.sum() >= 4:
                walls.append(T[sel])
        if not walls:
            continue

        facades = [("长边A（东南）", N, U), ("长边B（西北）", -N, U),
                   ("短边A（东北）", U, N), ("短边B（西南）", -U, N)]
        fig, axes = plt.subplots(2, 2, figsize=(15, 11), dpi=130)
        k = 0
        for ax, (fname, dirv, axis) in zip(axes.flat, facades):
            k += 1
            poly = facade_poly(walls, dirv, axis)
            if poly is None:
                ax.set_axis_off(); ax.text(0.5, 0.5, "无墙体数据", ha="center", transform=ax.transAxes)
                continue
            parts = list(poly.geoms) if poly.geom_type == "MultiPolygon" else [poly]
            for part in parts:
                xy = np.array(part.exterior.coords)
                ax.add_patch(MplPoly(xy, closed=True, facecolor="#d9dce1", edgecolor="#4a4f57", lw=1.2))
                for ring in part.interiors:
                    h = ShPoly(ring)
                    b0 = h.bounds
                    wdt, hgt, sill = b0[2] - b0[0], b0[3] - b0[1], b0[1]
                    if wdt < 0.4 or hgt < 0.6:
                        continue
                    door = sill < DOOR_SILL
                    xy2 = np.array(ring.coords)
                    ax.add_patch(MplPoly(xy2, closed=True,
                                         facecolor="#f6c98a" if door else "#ffffff",
                                         edgecolor="#7a3b12" if door else "#2f4a63", lw=0.8, zorder=5))
                    if not door and hgt > 1.2 and wdt > 0.6:
                        ax.text((b0[0] + b0[2]) / 2, sill + hgt / 2, f"{wdt:.1f}×{hgt:.1f}",
                                ha="center", va="center", fontsize=5.0, color="#44546a", zorder=6)
                ax.add_patch(MplPoly(np.array(part.exterior.coords), closed=True,
                                     facecolor="none", edgecolor="#2b2f36", lw=1.4, zorder=7))
            u0, v0, u1, v1 = poly.bounds
            ax.plot([u0 - 2, u1 + 2], [v0, v0], color="#333", lw=2.0, zorder=8)   # 室外地坪
            ax.set_xlim(u0 - 3, u1 + 3)
            ax.set_ylim(v0 - 1.5, v1 + 2.0)
            ax.set_aspect("equal")
            ax.set_title(f"{code} · {fname}   总长 {u1 - u0:.1f} m   高 {v1 - v0:.2f} m",
                         fontsize=10, loc="left")
            ax.grid(alpha=0.15, lw=0.4)
            ax.tick_params(labelsize=7)
            ax.set_ylabel("标高 m", fontsize=8)

        fig.suptitle(f"{code} 四立面图（正投影，数据来自模型墙体几何）", fontsize=14)
        fig.tight_layout(rect=[0, 0, 1, 0.96])
        png = out / "立面图" / f"{code}_四立面.png"
        fig.savefig(png)
        plt.close(fig)
        print(f"→ {png}")


if __name__ == "__main__":
    main()
