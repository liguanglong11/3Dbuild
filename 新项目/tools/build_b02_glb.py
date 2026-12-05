#!/usr/bin/env python3
"""按现有构件数据生成 B02 单栋 GLB。

数据源：
  out/placement_final.json            B02 轮廓/尺寸/朝向
  out/构件清单_柱墙校正.json          柱、墙（已按柱网校正）、楼板
  out/梁_柱网校正.csv                梁（端点/截面/上反下反）
  out/门窗表_修.csv                  门窗（洞口坐标/尺寸）

做法：
  - 墙：墙跨×标高为外轮廓，减去门窗洞（shapely 精确差），沿墙厚挤出；
  - 柱/梁/板：按构件数据生成实体盒/挤出体；
  - 门窗：在洞口位置放半透明玻璃/门板；
  - 坐标：GLB X=x、Y=标高、Z=−y（与全项目一致）。

输出：out/B02_建筑.glb、out/立面图/B02_建筑_预览.png
用法：
  MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/build_b02_glb.py --outdir 新项目/out
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from trimesh.visual.material import PBRMaterial

HERE = Path(__file__).resolve().parent.parent


def mat(name, color, alpha=1.0, metallic=0.0, rough=0.7):
    return trimesh.visual.TextureVisuals(
        material=PBRMaterial(name=name, baseColorFactor=list(color) + [alpha],
                             metallicFactor=metallic, roughnessFactor=rough))


def frame(ang):
    U = np.array([math.cos(ang), 0.0, -math.sin(ang)])
    N = np.array([-math.sin(ang), 0.0, -math.cos(ang)])
    Y = np.array([0.0, 1.0, 0.0])
    return np.column_stack([U, Y, N]), U, N


def p3(cx, cy, u, v, z):
    return np.array([cx + u * math.cos(0) * 0 + 0, 0, 0])  # placeholder (unused)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--out", default="B02_建筑.glb")
    args = ap.parse_args()
    out = Path(args.outdir)

    plan = {b["编号"]: b for b in json.loads(
        (out / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
    B = plan["B02"]
    L, W, ang = (float(x) for x in B["外接矩形_m"])
    cx, cy = (float(x) for x in B["形心_局部"])
    a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    U = np.array([ca, sa])            # 平面 (x,y) 的 u 轴
    N = np.array([-sa, ca])           # 平面 (x,y) 的 v 轴
    R = np.column_stack([np.array([ca, 0, -sa]), np.array([0, 1.0, 0]),
                         np.array([-sa, 0, -ca])])   # (u,y,v) → 世界 (X,Y,Z)
    comp = json.loads((out / "构件清单_柱墙校正.json").read_text(encoding="utf-8"))["B02"]
    with (out / "门窗表_修.csv").open(encoding="utf-8-sig") as f:
        openings_all = list(csv.DictReader(f))
    opens = [o for o in openings_all if o["建筑"] == "B02"]
    with (out / "梁_柱网校正.csv").open(encoding="utf-8-sig") as f:
        beams = [b for b in csv.DictReader(f) if b["建筑"] == "B02"]

    def plan_pt(u, v):
        return np.array([cx + u * ca - v * sa, cy + u * sa + v * ca])

    def to_world(u, v, z):
        p = plan_pt(u, v)
        return np.array([p[0], z, -p[1]])

    scene = trimesh.Scene()
    M_WALL = mat("墙", [0.78, 0.80, 0.83])
    M_COL = mat("柱", [0.94, 0.48, 0.28])
    M_BEAM = mat("梁", [0.33, 0.45, 0.62], metallic=0.4, rough=0.5)
    M_SLAB = mat("楼板", [0.80, 0.82, 0.85])
    M_GLASS = mat("窗", [0.55, 0.78, 0.92], alpha=0.45, rough=0.15)
    M_DOOR = mat("门", [0.88, 0.62, 0.30], alpha=0.75)

    # ── 墙：减洞 + 挤出 ──
    n_wall = 0
    for w in comp["墙"]:
        face = w["立面"]; is_long = face.startswith("长")
        side = 1 if face.endswith("A") else -1
        s0, s1 = sorted(w["跨"]); z0, z1 = sorted(w["标高_m"])
        th = float(w["厚_m"])
        outer = box(s0, z0, s1, z1)
        for o in opens:
            if o["墙编号"] != w["id"]:
                continue
            os = float(o["沿立面位置_m"]); ow = float(o["宽_m"])
            oz0 = float(o["底标高_m"]); oz1 = float(o["顶标高_m"])
            hx0, hx1 = max(s0, os - ow / 2), min(s1, os + ow / 2)
            hz0, hz1 = max(z0, oz0), min(z1, oz1)
            if hx1 - hx0 > 0.05 and hz1 - hz0 > 0.05:
                outer = outer.difference(box(hx0, hz0, hx1, hz1))
        if not outer.is_valid:
            outer = outer.buffer(0)
        parts = list(outer.geoms) if outer.geom_type == "MultiPolygon" else (
            [outer] if outer.geom_type == "Polygon" else [])
        for poly in parts:
            if poly.is_empty or poly.area < 1e-6:
                continue
            m = trimesh.creation.extrude_polygon(poly, th)
            # 局部 (s,z,w) → 世界
            if is_long and side > 0:      # 长边A: v = W/2 - w
                cs = np.array([U[0], 0, -U[1]]); cw = np.array([-N[0], 0, N[1]])
                tr = np.array([cx + W / 2 * N[0], 0, -(cy + W / 2 * N[1])])
            elif is_long:                  # 长边B: v = -W/2 + w
                cs = np.array([U[0], 0, -U[1]]); cw = np.array([N[0], 0, -N[1]])
                tr = np.array([cx - W / 2 * N[0], 0, -(cy - W / 2 * N[1])])
            elif side > 0:                 # 短边A: u = L/2 - w, v = s
                cs = np.array([N[0], 0, -N[1]]); cw = np.array([-U[0], 0, U[1]])
                tr = np.array([cx + L / 2 * U[0], 0, -(cy + L / 2 * U[1])])
            else:                          # 短边B: u = -L/2 + w, v = s
                cs = np.array([N[0], 0, -N[1]]); cw = np.array([U[0], 0, -U[1]])
                tr = np.array([cx - L / 2 * U[0], 0, -(cy - L / 2 * U[1])])
            M = np.eye(4)
            M[:3, 0] = cs; M[:3, 1] = np.array([0, 1.0, 0]); M[:3, 2] = cw
            M[:3, 3] = tr
            m.apply_transform(M)
            m.visual = M_WALL
            scene.add_geometry(m, node_name=f"{w['id']}", geom_name=f"wall_{w['id']}")
            n_wall += 1

    # ── 柱 ──
    for c in comp["柱"]:
        ext = (float(c["截面_m"][0]), float(c["高_m"]), float(c["截面_m"][1]))
        m = trimesh.creation.box(extents=ext)
        T = np.eye(4); T[:3, :3] = R; T[:3, 3] = to_world(c["u"], c["v"], c["高_m"] / 2)
        m.apply_transform(T); m.visual = M_COL
        scene.add_geometry(m, node_name=c["id"], geom_name=f"col_{c['id']}")

    # ── 梁（按校正后的端点/截面；工字形按外接矩形实体） ──
    for b in beams:
        Lb = float(b["长_m"]); Bb = float(b["宽_m"]); Hb = float(b["高_m"])
        zc = float(b["标高_z"])
        m = trimesh.creation.box(extents=(Bb, Hb, Lb))   # u, z, v
        T = np.eye(4); T[:3, :3] = R; T[:3, 3] = to_world(float(b["中心_u"]), 0.0, zc)
        m.apply_transform(T); m.visual = M_BEAM
        scene.add_geometry(m, node_name=b["编号"], geom_name=f"beam_{b['编号']}")

    # ── 楼板/屋面（B02 轮廓挤出） ──
    contour = [((p[0] - cx) * ca + (p[1] - cy) * sa,
                -(p[0] - cx) * sa + (p[1] - cy) * ca) for p in B["轮廓_局部"]]
    poly = Polygon(contour).buffer(0).intersection(
        box(-L / 2, -W / 2, L / 2, W / 2))
    slabs = [(float(s["标高_m"][0]), float(s["标高_m"][1])) for s in comp["楼板"]]
    slabs += [(8.395, 8.445)]        # 屋面 J02（板厚 50）
    for i, (z0, z1) in enumerate(slabs):
        m = trimesh.creation.extrude_polygon(poly, z1 - z0)
        M = np.eye(4)
        M[:3, 0] = np.array([U[0], 0, -U[1]])
        M[:3, 1] = np.array([N[0], 0, -N[1]])
        M[:3, 2] = np.array([0, 1.0, 0])
        M[:3, 3] = np.array([cx, z0, -cy])
        m.apply_transform(M); m.visual = M_SLAB
        scene.add_geometry(m, node_name=f"slab_{i}", geom_name=f"slab_{i}")

    # ── 门窗板 ──
    for o in opens:
        face = o["立面"]; is_long = face.startswith("长")
        side = 1 if face.endswith("A") else -1
        s = float(o["沿立面位置_m"]); w = float(o["宽_m"]); h = float(o["高_m"])
        zz = (float(o["底标高_m"]) + float(o["顶标高_m"])) / 2
        if is_long:
            u, v = s, side * (W / 2 - 0.02)   # 外皮与墙面平齐
            ext = (w, h, 0.04)
        else:
            u, v = side * (L / 2 - 0.02), s
            ext = (0.04, h, w)
        m = trimesh.creation.box(extents=ext)
        T = np.eye(4); T[:3, :3] = R; T[:3, 3] = to_world(u, v, zz)
        m.apply_transform(T)
        m.visual = M_DOOR if o["类型"] == "门" else M_GLASS
        scene.add_geometry(m, node_name=o["洞口编号"], geom_name=f"op_{o['洞口编号']}")

    path = out / args.out
    scene.export(path)
    print(f"→ {path}")
    print(f"  墙 {n_wall} 块 / 柱 {len(comp['柱'])} / 梁 {len(beams)} / "
          f"板 {len(slabs)} / 门窗 {len(opens)}")
    print(f"  bbox {np.round(scene.bounds[0], 2)} .. {np.round(scene.bounds[1], 2)}  "
          f"({path.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
