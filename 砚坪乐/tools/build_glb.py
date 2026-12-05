#!/usr/bin/env python3
"""场地区块 + 楼梯 + 建筑 → 连续地面 + 体块的 GLB（无断面）。

v3 相对 v2 的修正（针对「不可以有断面」）：
  - v2 每个区块是独立平板，相邻块之间是栅格化留下的 0.2–0.4 m 缝，缝里直接看到底板 = 断面；
  - v3 改为**整场连续高度场**：0.5 m 网格，格点落在哪个区块就取该区块标高，
    落在缝里就用最近区块补齐，所以地面是一整张连续曲面，没有缝、没有悬空。
  - 地形做成封闭实体（顶面 + 侧裙 + 底盖），建筑和楼梯再叠在上面。

高度口径仍同前：区块标高取 elevations.json；坡地（山体绿化/绿化）取整体坡面；
四个标高组没有共同基准，这里用「坡面 + 每组偏移」做**纯可视化对齐**（不写回数据）。

用法: .venv/bin/python 砚坪乐/tools/build_glb.py
输出: out/砚坪乐_概念模型.glb、out/model_preview.png、out/model_preview_2.png
"""
import json
import math
import os
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import numpy as np
import trimesh
from scipy import ndimage
from shapely import contains_xy
from shapely.geometry import Point, Polygon
from shapely.ops import nearest_points

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

GRID = 0.5        # 地形网格步长 (m)
IDW_POWER = 2.0   # 地形插值：反距离权重
FLOOR_H = 3.0
BASE_DROP = 1.2   # 地形实体底面向下延伸

COLORS = {
    "平台": [240, 176, 96, 255],
    "建筑": [236, 234, 228, 255],
    "道路": [110, 118, 130, 255],
    "山体绿化": [104, 158, 86, 255],
    "绿化": [130, 180, 100, 255],
    "剧场": [180, 80, 70, 255],
    "未命名": [170, 170, 170, 255],
}


def load():
    zones = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))
    elev = json.loads((OUT / "elevations.json").read_text(encoding="utf-8"))
    stairs = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))
    return zones, elev, stairs


def node_positions(zones, elev, stairs):
    pos = {}
    st_map = {s["id"]: s for s in stairs["楼梯"]}
    zmap0 = {z["id"]: z for z in zones["区块"]}
    for nid in elev["节点明细"]:
        if "@" in nid:
            zid, sid = nid.split("@")
            s = st_map.get(sid)
            if not s:
                continue
            end = s["端点A"] if s["A端"]["id"] == zid else s["端点B"]
            pos[nid] = (end[0], end[1])
        elif nid in zmap0:
            v = zmap0[nid]["多边形_m"]
            pos[nid] = (sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v))
    return pos


def fit_surface(elev, pos):
    groups = [c for c in elev["分量"] if len(c) >= 2]
    gid = {n: i for i, c in enumerate(groups) for n in c}
    rows, rhs = [], []
    G = len(groups)
    for c in groups:
        for n in c:
            e = elev["标高"].get(n)
            if e is None or n not in pos:
                continue
            x, y = pos[n]
            r = [0.0] * (3 + G)
            r[0], r[1], r[2] = 1.0, x, y
            r[3 + gid[n]] = -1.0
            rows.append(r)
            rhs.append(e)
    A = np.array(rows)
    b = np.array(rhs)
    reg = np.zeros((1, 3 + G))
    reg[0, 3 + G - 1] = 100.0
    A = np.vstack([A, reg])
    b = np.concatenate([b, [0.0]])
    sol, *_ = np.linalg.lstsq(A, b, rcond=None)
    offs = {i: sol[3 + i] for i in range(G)}

    # 按标高约束把组偏移合并：约束两侧必须共用一个偏移，否则模型里会错开
    con_path = PROJ / "params" / "标高约束.json"
    if con_path.exists():
        cons = json.loads(con_path.read_text(encoding="utf-8")).get("约束", [])
        parent = list(range(G))

        def f(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        def node_group(name):
            for cand in (name, name.split("@")[0], name.replace("roof", "")):
                if cand in gid:
                    return gid[cand]
            return None

        for c in cons:
            ga, gb = node_group(c["块"]), node_group(c["等于"])
            if ga is None or gb is None or ga == gb:
                continue
            ra, rb = f(ga), f(gb)
            if ra != rb:
                parent[rb] = ra
        merged = {}
        for i in range(G):
            merged.setdefault(f(i), []).append(i)
        for root, members in merged.items():
            if len(members) < 2:
                continue
            avg = float(np.mean([offs[m] for m in members]))
            for m in members:
                offs[m] = avg

    return tuple(sol[:3]), offs, gid, \
        float(np.sqrt(np.mean((A[:-1] @ sol - b[:-1]) ** 2)))


def idw(X, Y, pts, vals, power=IDW_POWER):
    h = np.zeros(X.shape)
    wsum = np.zeros(X.shape)
    for (px, py), v in zip(pts, vals):
        d2 = (X - px) ** 2 + (Y - py) ** 2 + 1e-6
        w = 1.0 / d2 ** (power / 2)
        h += w * v
        wsum += w
    return h / wsum


def build_terrain(zones, zmap, X, Y, idw_h, carve=None):
    """整场连续高度场：格点取所在区块标高，缝里取最近区块。"""
    xs, ys = X[0, :], Y[:, 0]
    nx, ny = len(xs), len(ys)

    H = np.full(X.shape, np.nan)
    C = np.zeros(X.shape + (4,), dtype=np.uint8)
    plat_mask = np.zeros(X.shape, bool)
    plat_z = np.full(X.shape, np.nan)
    road_mask = np.zeros(X.shape, bool)
    road_z = np.full(X.shape, np.nan)
    for z in zones["区块"]:
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        poly = Polygon(v)
        if not poly.is_valid:
            poly = poly.buffer(0)
        mask = contains_xy(poly, X, Y)
        if not mask.any():
            continue
        cat = z["类别"]
        if cat in ("山体绿化", "绿化"):
            H[mask] = idw_h[mask]
        else:
            H[mask] = zmap[z["id"]]
            if cat in ("平台", "剧场"):
                plat_mask |= mask
                plat_z[mask] = zmap[z["id"]]
            elif cat == "道路":
                road_mask |= mask
                road_z[mask] = zmap[z["id"]]
        C[mask] = COLORS.get(cat, COLORS["未命名"])

    holes = np.isnan(H)
    print(f"高度场 {nx}×{ny}，未覆盖格点 {holes.sum()}（{holes.mean()*100:.1f}%）→ 用最近区块补")
    if holes.any():
        idx = ndimage.distance_transform_edt(holes, return_distances=False, return_indices=True)
        H = H[tuple(idx)]
        C = C[idx[0], idx[1]]

    # 边界高差做成缓坡，避免 0.5 m 网格上的锯齿状陡坎
    H = ndimage.gaussian_filter(H, sigma=3.5)

    # 山地不许盖住平台：平台范围内地形压到平台顶以下 0.35 m
    if plat_mask.any():
        H = np.where(plat_mask, np.minimum(H, plat_z - 0.35), H)
    # 道路：向地形渐变到道路标高，避免硬切出 0.5 m 的锯齿墙
    if road_mask.any():
        idx = ndimage.distance_transform_edt(~road_mask, return_distances=False, return_indices=True)
        rz = road_z[tuple(idx)]
        wgt = ndimage.gaussian_filter(road_mask.astype(float), sigma=2.0)
        wgt = np.clip(wgt * 1.6, 0.0, 1.0)
        H = (1 - wgt) * H + wgt * rz

    # 山地：用 params/山地分块.json 的块标高插值成连续曲面（支持 5×5 / 10×10 混合格）
    blk_path = PROJ / "params" / "山地分块.json"
    if blk_path.exists():
        from scipy.interpolate import LinearNDInterpolator
        bd = json.loads(blk_path.read_text(encoding="utf-8"))
        bx = np.array([c["中心"][0] for c in bd["块"]], dtype=float)
        by = np.array([c["中心"][1] for c in bd["块"]], dtype=float)
        bz = np.array([c["标高"] for c in bd["块"]], dtype=float)
        interp = LinearNDInterpolator(np.column_stack([bx, by]), bz)
        Hb = interp(X, Y)
        hill_mask = np.zeros(X.shape, bool)
        for z in zones["区块"]:
            if z["类别"] in ("山体绿化", "绿化"):
                poly = Polygon(z["多边形_m"])
                if poly.is_valid:
                    hill_mask |= contains_xy(poly, X, Y)
        Hb = np.where(np.isnan(Hb), H, Hb)
        H = np.where(hill_mask, Hb, H)
        H = ndimage.gaussian_filter(H, sigma=1.2)

    # 连贯基底：用 build_base_terrain.py 推测的全场基底面（含平台/道路/建筑下方）
    base_npz = OUT / "base_terrain.npz"
    if base_npz.exists():
        from scipy.interpolate import RegularGridInterpolator
        bd = np.load(base_npz)
        rg = RegularGridInterpolator((bd["y"], bd["x"]), bd["h"],
                                     bounds_error=False, fill_value=None)
        H = rg(np.column_stack([Y.ravel(), X.ravel()])).reshape(X.shape)

    # 平台/楼梯下方的地形一律压到它们以下（含边界外扩带），杜绝山体盖住构件
    if carve:
        for geom, zmax in carve:
            m2 = contains_xy(geom, X, Y)
            if m2.any():
                H[m2] = np.minimum(H[m2], zmax)
    return xs, ys, X, Y, H, C


def terrain_mesh(X, Y, H, C, base_z):
    nx, ny = X.shape
    verts = np.column_stack([X.ravel(), Y.ravel(), H.ravel()])
    idx = np.arange(nx * ny).reshape(nx, ny)
    faces = []
    quads = np.stack([
        idx[:-1, :-1].ravel(), idx[1:, :-1].ravel(),
        idx[1:, 1:].ravel(), idx[:-1, 1:].ravel()], axis=1)
    faces = np.vstack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])

    # 侧裙：把四周边缘垂到 base_z
    ring = []
    ring += [(i, 0) for i in range(nx - 1)]
    ring += [(nx - 1, j) for j in range(ny - 1)]
    ring += [(i, ny - 1) for i in range(nx - 1, 0, -1)]
    ring += [(0, j) for j in range(ny - 1, 0, -1)]
    ring_idx = [idx[i, j] for i, j in ring]
    base_start = len(verts)
    base_ring = np.column_stack([X[tuple(zip(*ring))], Y[tuple(zip(*ring))],
                                 np.full(len(ring), base_z)])
    verts = np.vstack([verts, base_ring])
    n = len(ring)
    for k in range(n):
        a = ring_idx[k]
        b = ring_idx[(k + 1) % n]
        c = base_start + (k + 1) % n
        d = base_start + k
        faces = np.vstack([faces, [[a, b, c], [a, c, d]]])

    # 底盖：中心点扇形
    cx, cy = float(X.mean()), float(Y.mean())
    center = len(verts)
    verts = np.vstack([verts, [[cx, cy, base_z]]])
    for k in range(n):
        d = base_start + k
        c = base_start + (k + 1) % n
        faces = np.vstack([faces, [[center, c, d]]])
    verts = np.vstack([verts, [[cx, cy, H.min()]]])  # 占位，保持顶点数一致

    m = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
    m.visual.vertex_colors = np.zeros((len(m.vertices), 4), dtype=np.uint8)
    # 顶点色：按最近原始格点配色
    return m, C, H


def color_terrain(m, X, Y, C):
    from scipy.spatial import cKDTree
    pts = np.column_stack([X.ravel(), Y.ravel()])
    tree = cKDTree(pts)
    _, ji = tree.query(m.vertices[:, :2])
    m.visual.vertex_colors = C.reshape(-1, 4)[ji]
    return m


def extruded(poly, z0, z1, color):
    if poly.is_empty or poly.area < 1e-6 or z1 - z0 < 0.02:
        return None
    m = trimesh.creation.extrude_polygon(poly, height=z1 - z0)
    m.apply_translation([0, 0, z0])
    m.visual.face_colors = color
    return m


def step_box(x0, y0, x1, y1, z0, z1, ang, color):
    dx, dy, dz = abs(x1 - x0), abs(y1 - y0), z1 - z0
    if dx < 1e-3 or dy < 1e-3 or dz < 1e-3:
        return None
    m = trimesh.creation.box(extents=[dx, dy, dz])
    T = trimesh.transformations.rotation_matrix(ang, [0, 0, 1])
    m.apply_transform(T)
    m.apply_translation([(x0 + x1) / 2, (y0 + y1) / 2, z0 + dz / 2])
    m.visual.face_colors = color
    return m


def main():
    zones, elev, stairs = load()
    pos = node_positions(zones, elev, stairs)
    (a, b, c), offs, gid, rms = fit_surface(elev, pos)
    print(f"坡面: a={a:.2f} b={b:.3f} c={c:.3f} RMS={rms:.2f} m")

    def surface(x, y):
        return a + b * x + c * y

    zmap = {}
    for z in zones["区块"]:
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        e = elev["标高"].get(z["id"])
        if e is not None and gid.get(z["id"]) in offs:
            zmap[z["id"]] = e + offs[gid[z["id"]]]
        else:
            zmap[z["id"]] = surface(sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v))

    # Z09 楼顶节点（供 S04 使用）
    if "Z09" in zmap:
        zmap["Z09roof"] = zmap["Z09"] + FLOOR_H

    print("标高核对: Z04=%.2f Z09=%.2f Z09roof=%.2f Z11=%.2f Z40=%.2f" % (
        zmap.get("Z04", 0), zmap.get("Z09", 0), zmap.get("Z09roof", 0),
        zmap.get("Z11", 0), zmap.get("Z40", 0)))

    # 建筑地块的标高跟建筑底一致（底 = Z04）
    for z_ in zones["区块"]:
        if z_["类别"] == "建筑" and "Z04" in zmap:
            zmap[z_["id"]] = zmap["Z04"]

    # 用户给定的固定标高
    fix_path = PROJ / "params" / "固定标高.json"
    if fix_path.exists():
        fx = json.loads(fix_path.read_text(encoding="utf-8"))
        off = float(fx.get("偏移", 0.0))
        for zid, val in fx.get("固定", {}).items():
            zmap[zid] = float(val) + off

    # 绝对标高基准：南侧马路 = ±0.000
    base_path = PROJ / "params" / "标高基准.json"
    if base_path.exists():
        bp = json.loads(base_path.read_text(encoding="utf-8"))
        zmap[bp["基准块"]] = float(bp.get("基准", 0.0))

    json.dump({k: round(float(v), 3) for k, v in zmap.items()},
              open(PROJ / "out" / "zmap.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # IDW 控制点：块标高 + 坡地接触点（都用对齐后的值）
    pts, vals = [], []
    for z in zones["区块"]:
        if z["类别"] in ("山体绿化", "绿化"):
            continue
        v = z["多边形_m"]
        if len(v) >= 3 and z["id"] in zmap and elev["标高"].get(z["id"]) is not None:
            pts.append((sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v)))
            vals.append(zmap[z["id"]])
    for nid, e in elev["标高"].items():
        if e is None or "@" not in nid:
            continue
        zid = nid.split("@")[0]
        g = gid.get(zid)
        if g is None:
            continue
        pts.append(pos[nid])
        vals.append(e + offs[g])
    print(f"地形插值控制点 {len(pts)} 个")

    x0 = min(p[0] for z in zones["区块"] for p in z["多边形_m"]) - 1
    x1 = max(p[0] for z in zones["区块"] for p in z["多边形_m"]) + 1
    y0 = min(p[1] for z in zones["区块"] for p in z["多边形_m"]) - 1
    y1 = max(p[1] for z in zones["区块"] for p in z["多边形_m"]) + 1
    gx = np.arange(x0, x1, GRID)
    gy = np.arange(y0, y1, GRID)
    GX, GY = np.meshgrid(gx, gy)
    idw_h = idw(GX, GY, pts, vals)

    # 无标高的块（道路、部分建筑、未连接平台）改用局部 IDW，而不是整体坡面，避免和地形差出 1–2 m
    for z in zones["区块"]:
        zid = z["id"]
        if elev["标高"].get(zid) is not None:
            continue
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        c = Polygon(v).centroid
        j = int(round((c.x - gx[0]) / GRID))
        i = int(round((c.y - gy[0]) / GRID))
        i = max(0, min(idw_h.shape[0] - 1, i))
        j = max(0, min(idw_h.shape[1] - 1, j))
        zmap[zid] = float(idw_h[i, j])

    # 构件下方的地形压平清单：平台外扩 0.6 m、楼梯两侧外扩 0.45 m
    from shapely.geometry import LineString
    carve = []
    zone_by_id = {z["id"]: z for z in zones["区块"]}
    for z in zones["区块"]:
        if z["类别"] not in ("平台", "剧场", "道路"):
            continue
        poly = Polygon(z["多边形_m"])
        if not poly.is_valid:
            poly = poly.buffer(0)
        drop = 0.55 if z["类别"] in ("平台", "剧场") else 0.08
        carve.append((poly.buffer(0.6, join_style=2), zmap[z["id"]] - drop))
    for s_ in stairs["楼梯"]:
        za_ = zmap.get(s_["A端"]["id"])
        zb_ = zmap.get(s_["B端"]["id"])
        if za_ is None and zb_ is None:
            continue
        if za_ is None:
            za_ = zb_ - s_["高差_米"]
        if zb_ is None:
            zb_ = za_ + s_["高差_米"]
        zmax = min(za_, zb_) - 0.2
        path = s_.get("路径") or [s_["端点A"], s_["端点B"]]
        for (x1, y1), (x2, y2) in zip(path, path[1:]):
            carve.append((LineString([(x1, y1), (x2, y2)]).buffer(s_["宽_m"] / 2 + 0.45),
                          zmax))
    print(f"地形下压带: {len(carve)} 条")

    xs, ys, X, Y, H, C = build_terrain(zones, zmap, GX, GY, idw_h, carve)
    base_z = float(H.min()) - BASE_DROP
    terrain, C, H = terrain_mesh(X, Y, H, C, base_z)
    terrain = color_terrain(terrain, X, Y, C)
    print(f"地形: 顶点 {len(terrain.vertices)}，面 {len(terrain.faces)}，"
          f"watertight={terrain.is_watertight}")

    meshes = [terrain]

    def ground_at(x, y):
        i = int(round((y - ys[0]) / GRID))
        j = int(round((x - xs[0]) / GRID))
        i = max(0, min(H.shape[0] - 1, i))
        j = max(0, min(H.shape[1] - 1, j))
        return float(H[i, j])

    # 建筑
    for z in zones["区块"]:
        if z["类别"] != "建筑":
            continue
        v = z["多边形_m"]
        poly = Polygon(v)
        if not poly.is_valid:
            poly = poly.buffer(0)
        poly = poly.buffer(0.18, join_style=2)
        floors = {"三层建筑": 3, "两层建筑": 2, "一层建筑": 1}.get(z["标签"], 2)
        zt = zmap.get("Z04", zmap[z["id"]])   # 建筑底部与 Z04 平台齐平
        m = extruded(poly, zt - 0.05, zt + floors * FLOOR_H, COLORS["建筑"])
        if m:
            meshes.append(m)

    GLASS = [120, 160, 178, 235]
    DARK = [55, 62, 70, 255]

    # 建筑立面：白墙（窗带几何在预览里会穿插，暂不生成，只保留白墙）
    # Z09 一层：屋面当露台（浅色面 + 玻璃栏板）
    for z in zones["区块"]:
        if z["标签"] != "一层建筑":
            continue
        poly = Polygon(z["多边形_m"])
        if not poly.is_valid:
            poly = poly.buffer(0)
        zt = zmap.get("Z04", zmap[z["id"]])
        roof = zt + FLOOR_H
        m = extruded(poly.buffer(0.12, join_style=2), roof, roof + 0.12, [228, 224, 214, 255])
        if m:
            meshes.append(m)

    # （按用户要求：不生成露台栏板与遮阳伞）

    # 平台/剧场面层：在地形上压 0.12 m，让台地读得出来（底埋进地形 0.3 m，不会露缝）
    for z in zones["区块"]:
        if z["类别"] not in ("平台", "剧场"):
            continue
        v = z["多边形_m"]
        poly = Polygon(v)
        if not poly.is_valid:
            poly = poly.buffer(0)
        poly = poly.buffer(0.06, join_style=2)
        zt = zmap[z["id"]]
        m = extruded(poly, zt - 0.10, zt, COLORS.get(z["类别"], COLORS["未命名"]))
        if m:
            meshes.append(m)

    # 木平台围栏扶手：高 1.05 m（临空护栏常用），立柱 90×90 @1.2–1.5 m，
    # 顶部扶手 90×50，中横档 40×40；楼梯接口处留 1.2 m 开口
    RAIL_H = 1.05
    rail_color = [150, 110, 72, 255]
    n_rail = 0

    def rail_box(x0, y0, x1, y1, zb, zt_, wdt):
        L = math.hypot(x1 - x0, y1 - y0)
        if L < 0.02:
            return None
        m = trimesh.creation.box(extents=[L, wdt, zt_ - zb])
        ang = math.atan2(y1 - y0, x1 - x0)
        m.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
        m.apply_translation([(x0 + x1) / 2, (y0 + y1) / 2, (zb + zt_) / 2])
        m.visual.face_colors = rail_color
        return m

    from shapely.geometry import Point as _P2
    # 同类台地/建筑相邻处不设栏杆（人要从这里走过去）
    neigh = []
    for zz in zones["区块"]:
        if len(zz["多边形_m"]) < 3:
            continue
        if zz["类别"] == "平台" and zz["id"] in zmap:
            neigh.append((Polygon(zz["多边形_m"]).buffer(0.05), zmap[zz["id"]], zz["id"]))
        elif zz["类别"] in ("建筑", "剧场"):
            neigh.append((Polygon(zz["多边形_m"]).buffer(0.30), None, zz["id"]))

    for z in zones["区块"]:
        if z["类别"] != "平台":
            continue
        v = z["多边形_m"]
        poly = Polygon(v)
        if not poly.is_valid:
            poly = poly.buffer(0)
        zt = zmap[z["id"]]
        open_pts = []
        for st in stairs["楼梯"]:
            for end, key in (("端点A", "A端"), ("端点B", "B端")):
                sid = st[key]["id"]
                if sid == z["id"] or sid == z["id"] + "roof" or sid[:-4] == z["id"]:
                    open_pts.append(_P2(st[end]))
        rings = [poly.exterior] if poly.geom_type == "Polygon" else \
                [g.exterior for g in getattr(poly, "geoms", []) if g.geom_type == "Polygon"]
        for ring in rings:
            L = ring.length
            n = max(2, int(L / 1.4))
            pts = [ring.interpolate(i * L / n) for i in range(n + 1)]
            for i, pt in enumerate(pts):
                near_open = any(pt.distance(o) < 1.1 for o in open_pts)
                if not near_open:
                    for npoly, nz, nid in neigh:
                        if nid == z["id"]:
                            continue
                        if npoly.distance(pt) < 0.20 and (nz is None or nz >= zt - 0.20):
                            near_open = True
                            break
                if not near_open:
                    pm = trimesh.creation.box(extents=[0.09, 0.09, RAIL_H + 0.05])
                    pm.apply_translation([pt.x, pt.y, zt + (RAIL_H + 0.05) / 2])
                    pm.visual.face_colors = rail_color
                    meshes.append(pm)
                    n_rail += 1
                if i == 0:
                    continue
                mid = ((pts[i - 1].x + pt.x) / 2, (pts[i - 1].y + pt.y) / 2)
                if any(_P2(mid).distance(o) < 1.1 for o in open_pts):
                    continue
                for zb, wdt in ((zt + RAIL_H - 0.05, 0.09), (zt + 0.48, 0.04)):
                    m = rail_box(pts[i - 1].x, pts[i - 1].y, pt.x, pt.y, zb, zb + 0.05, wdt)
                    if m:
                        meshes.append(m)
                        n_rail += 1
    print(f"平台围栏: {n_rail} 件（高 {RAIL_H} m）")

    # 平台支柱：间距 1.5 m（木平台常用立柱间距），150×150 方柱，落到地形
    POST_S, POST_W = 1.50, 0.15
    post_color = [120, 96, 72, 255]
    n_post = 0
    from shapely.geometry import Point as _Pt
    for z in zones["区块"]:
        if z["类别"] not in ("平台", "剧场"):
            continue
        v = z["多边形_m"]
        poly = Polygon(v)
        if not poly.is_valid:
            poly = poly.buffer(0)
        poly = poly.buffer(-0.30, join_style=2)
        if poly.is_empty:
            continue
        zt = zmap[z["id"]]
        minx, miny, maxx, maxy = poly.bounds
        nx = max(1, int((maxx - minx) / POST_S))
        ny = max(1, int((maxy - miny) / POST_S))
        for i in range(nx + 1):
            for j in range(ny + 1):
                px = minx + (i + 0.5) * (maxx - minx) / (nx + 1)
                py = miny + (j + 0.5) * (maxy - miny) / (ny + 1)
                if not poly.contains(_Pt(px, py)):
                    continue
                g = ground_at(px, py)
                top = zt - 0.12
                if top - g < 0.30:
                    continue
                h = top - g + 0.10
                m = trimesh.creation.box(extents=[POST_W, POST_W, h])
                m.apply_translation([px, py, g - 0.10 + h / 2])
                m.visual.face_colors = post_color
                meshes.append(m)
                n_post += 1
    print(f"平台支柱: {n_post} 根（间距 {POST_S} m）")

    # Z04 平台南侧立面的石砌挡墙（Z07/Z09 前面这段），高 2.3 m
    from shapely.geometry import box as _box
    for z in zones["区块"]:
        if z["id"] != "Z04":
            continue
        poly = Polygon(z["多边形_m"])
        if not poly.is_valid:
            poly = poly.buffer(0)
        zt4 = zmap[z["id"]]
        seg = poly.boundary.intersection(_box(50, 20, 100, 45))
        strip = seg.buffer(0.30)
        for g in getattr(strip, "geoms", [strip]):
            if g.is_empty or g.area < 0.05:
                continue
            m = extruded(g, zt4 - 2.3, zt4 + 0.02, [176, 166, 146, 255])
            if m:
                meshes.append(m)

    # 道路面层：独立薄板，压在地形上 0.10 m，保证 GLB 里能看见
    for z in zones["区块"]:
        if z["类别"] != "道路":
            continue
        v = z["多边形_m"]
        poly = Polygon(v)
        if not poly.is_valid:
            poly = poly.buffer(0)
        poly = poly.buffer(0.08, join_style=2)
        zt = zmap[z["id"]]
        m = extruded(poly, zt - 0.15, zt + 0.10, COLORS["道路"])
        if m:
            meshes.append(m)

    # 楼梯（支持折线路径 + 中途休息平台）
    stair_color = [186, 140, 92, 255]   # 木踏步，与平台同色系

    def cum_len(path):
        cum = [0.0]
        for (x1, y1), (x2, y2) in zip(path, path[1:]):
            cum.append(cum[-1] + math.dist((x1, y1), (x2, y2)))
        return cum

    def point_at(path, cum, t):
        L = cum[-1] * min(1.0, max(0.0, t))
        for i in range(len(cum) - 1):
            if L <= cum[i + 1]:
                seg = max(cum[i + 1] - cum[i], 1e-9)
                f = (L - cum[i]) / seg
                return (path[i][0] + (path[i + 1][0] - path[i][0]) * f,
                        path[i][1] + (path[i + 1][1] - path[i][1]) * f)
        return path[-1]

    stair_state = {"i": 0, "every": 1}

    def emit(p0, p1, z_bot, z_top, w):
        ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        # 木踏步：与平台一致，厚 0.10 m
        m = step_box(p0[0] - 0.02, p0[1] - w / 2, p1[0] + 0.02, p1[1] + w / 2,
                     z_top - 0.10, z_top, ang, stair_color)
        if m:
            meshes.append(m)
        # 封闭踢面：高度 = 本踏步与上一级的高差（严格等于实际踏高）
        rh = z_top - stair_state.get("prev", z_top)
        if rh > 0.02:
            rm = trimesh.creation.box(extents=[0.04, w, rh])
            rm.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
            rm.apply_translation([p0[0], p0[1], z_top - rh / 2])
            rm.visual.face_colors = [160, 116, 74, 255]
            meshes.append(rm)
        stair_state["prev"] = z_top
        # 支柱：沿梯段每 ~1.5 m 一对，150×150，落到地形
        stair_state["i"] += 1
        if stair_state["i"] % max(1, stair_state["every"]) != 0:
            return
        mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
        nxv, nyv = -math.sin(ang), math.cos(ang)
        for sgn in (-1.0, 1.0):
            px = mx + sgn * (w / 2 - 0.12) * nxv
            py = my + sgn * (w / 2 - 0.12) * nyv
            g = ground_at(px, py)
            top = z_top - 0.10
            if top - g < 0.25:
                continue
            h = top - g + 0.10
            pm = trimesh.creation.box(extents=[0.15, 0.15, h])
            pm.apply_translation([px, py, g - 0.10 + h / 2])
            pm.visual.face_colors = post_color
            meshes.append(pm)

    def snap_to_zone(pt, zid):
        """把楼梯端点吸附到对应平台/道路的边界上，保证和平台接上。"""
        zz = zone_by_id.get(zid)
        if not zz and zid.endswith("roof"):
            zz = zone_by_id.get(zid[:-4])
        if not zz:
            return pt
        poly = Polygon(zz["多边形_m"])
        if not poly.is_valid:
            poly = poly.buffer(0)
        try:
            q = nearest_points(poly.boundary, Point(pt))[0]
            return (round(q.x, 3), round(q.y, 3))
        except Exception:
            return pt

    for s in stairs["楼梯"]:
        za = zmap.get(s["A端"]["id"])
        zb = zmap.get(s["B端"]["id"])
        if za is None and zb is None:
            continue
        if za is None:
            za = zb - s["高差_米"]
        if zb is None:
            zb = za + s["高差_米"]
        n = max(2, int(s["踏步数"]))
        w = s["宽_m"]
        path = list(s.get("路径") or [s["端点A"], s["端点B"]])
        if path:
            path[0] = snap_to_zone(path[0], s["A端"]["id"])
            path[-1] = snap_to_zone(path[-1], s["B端"]["id"])
        cum = cum_len(path)
        total = cum[-1] or 1.0
        tread_depth = total / max(2, n)
        stair_state["i"] = 0
        stair_state["prev"] = za
        stair_state["every"] = max(1, int(round(1.5 / max(0.05, tread_depth))))

        landing = s.get("休息平台")
        if landing:
            f = min(0.45, float(landing.get("长_m", 1.2)) / total)
            f1 = (1 - f) / 2
            n1 = max(1, n // 2)
            n2 = max(1, n - n1)
            zm = za + (zb - za) * n1 / n
            # 第一跑
            for i in range(n1):
                t0, t1 = f1 * i / n1, f1 * (i + 1) / n1
                p0, p1 = point_at(path, cum, t0), point_at(path, cum, t1)
                zt = za + (zm - za) * (i + 1) / n1
                emit(p0, p1, min(ground_at(*p0), zt) - 0.3, zt, w)
            # 休息平台
            pa = point_at(path, cum, 1 - f1 - f)
            pb = point_at(path, cum, 1 - f1)
            emit(pa, pb, zm - 0.35, zm, w * 1.05)
            # 第二跑
            for j in range(n2):
                t0 = 1 - f1 + f1 * j / n2
                t1 = 1 - f1 + f1 * (j + 1) / n2
                p0, p1 = point_at(path, cum, t0), point_at(path, cum, t1)
                zt = zm + (zb - zm) * (j + 1) / n2
                emit(p0, p1, min(ground_at(*p0), zt) - 0.3, zt, w)
        else:
            seg_len = [math.dist(path[i], path[i + 1]) for i in range(len(path) - 1)]
            acc = 0.0
            step_i = 0
            for k, L in enumerate(seg_len):
                x0, y0 = path[k]
                x1, y1 = path[k + 1]
                ang = math.atan2(y1 - y0, x1 - x0)
                cnt = max(1, round(n * L / total))
                for j in range(cnt):
                    t0, t1 = j / cnt, (j + 1) / cnt
                    p0 = (x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0)
                    p1 = (x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1)
                    step_i += 1
                    zt = za + (zb - za) * min(1.0, step_i / n)
                    emit(p0, p1, min(ground_at(*p0), zt) - 0.3, zt, w)

    # 楼梯围栏：两侧扶手，高 1.05 m，与平台栏杆同高、两端延伸 1.1 m 搭接
    def beam3d(a, b, wdt, hgt):
        dx, dy, dz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        L = math.sqrt(dx * dx + dy * dy + dz * dz)
        if L < 0.02:
            return None
        m = trimesh.creation.box(extents=[L, wdt, hgt])
        yaw = math.atan2(dy, dx)
        pitch = math.atan2(dz, math.hypot(dx, dy))
        T = trimesh.transformations.rotation_matrix(yaw, [0, 0, 1]) @ \
            trimesh.transformations.rotation_matrix(-pitch, [0, 1, 0])
        m.apply_transform(T)
        m.apply_translation([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
        m.visual.face_colors = rail_color
        return m

    n_srail = 0
    for st in stairs["楼梯"]:
        za = zmap.get(st["A端"]["id"])
        zb = zmap.get(st["B端"]["id"])
        if za is None or zb is None:
            continue
        path = list(st.get("路径") or [st["端点A"], st["端点B"]])
        if len(path) < 2:
            continue
        cum = cum_len(path)
        total = cum[-1]
        if total < 0.3:
            continue
        w = st["宽_m"]
        ext = 1.1
        # 两端各延伸 1.1 m，和平台栏杆搭接
        d0 = ((path[0][0] - path[1][0]) / max(1e-6, math.dist(path[0], path[1])),
              (path[0][1] - path[1][1]) / max(1e-6, math.dist(path[0], path[1])))
        d1 = ((path[-1][0] - path[-2][0]) / max(1e-6, math.dist(path[-1], path[-2])),
              (path[-1][1] - path[-2][1]) / max(1e-6, math.dist(path[-1], path[-2])))
        pts = [(path[0][0] + d0[0] * ext, path[0][1] + d0[1] * ext)]
        zs = [za]
        mseg = max(2, int(total / 1.2))
        for k in range(mseg + 1):
            t = k / mseg
            q = point_at(path, cum, t)
            pts.append(q)
            zs.append(za + (zb - za) * t)
        pts.append((path[-1][0] + d1[0] * ext, path[-1][1] + d1[1] * ext))
        zs.append(zb)
        # 两端延伸段保持端部高度
        zs[0] = za
        zs[len(pts) - 1] = zb
        for side in (-1.0, 1.0):
            off = side * (w / 2 - 0.06)
            q = []
            for i in range(len(pts) - 1):
                x0, y0 = pts[i]
                x1, y1 = pts[i + 1]
                L = math.hypot(x1 - x0, y1 - y0)
                if L < 1e-6:
                    q.append((x0, y0))
                    continue
                nxv, nyv = -(y1 - y0) / L, (x1 - x0) / L
                q.append((x0 + nxv * off, y0 + nyv * off))
                if i == len(pts) - 2:
                    q.append((x1 + nxv * off, y1 + nyv * off))
            for i in range(len(q) - 1):
                h0, h1 = zs[i] if i < len(zs) else zs[-1], zs[i + 1] if i + 1 < len(zs) else zs[-1]
                for dz, wdt in ((1.00, 0.09), (0.45, 0.04)):
                    m = beam3d((q[i][0], q[i][1], h0 + dz + 0.05),
                               (q[i + 1][0], q[i + 1][1], h1 + dz + 0.05), wdt, 0.05)
                    if m:
                        meshes.append(m)
                        n_srail += 1
                if i < len(zs):
                    hh = zs[i]
                    if hh is not None:
                        pm = trimesh.creation.box(extents=[0.09, 0.09, 1.05])
                        pm.apply_translation([q[i][0], q[i][1], hh + 1.05 / 2])
                        pm.visual.face_colors = rail_color
                        meshes.append(pm)
                        n_srail += 1
    print(f"楼梯围栏: {n_srail} 件")

    meshes = [m for m in meshes if m is not None and len(m.faces)]
    scene = trimesh.Scene(meshes)
    glb = OUT / "砚坪乐_概念模型.glb"
    scene.export(glb)
    wt = sum(1 for m in meshes if m.is_watertight)
    print(f"→ {glb}  网格 {len(meshes)}，三角面 {sum(len(m.faces) for m in meshes)}，"
          f"watertight {wt}/{len(meshes)}")

    preview(meshes, OUT / "model_preview.png", azim=-62)
    preview(meshes, OUT / "model_preview_2.png", azim=-118)
    print(f"→ {OUT/'model_preview.png'} / model_preview_2.png")


def preview(meshes, png, azim=-62):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from mpl_toolkits.mplot3d.art3d import Poly3DCollection

    polys, colors, depth = [], [], []
    az, el = np.radians(azim), np.radians(38)
    view = -np.array([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)])
    for m in meshes:
        tri = m.vertices[m.faces]
        fc = m.visual.face_colors
        step = 4 if len(m.faces) > 20000 else 1     # 地形抽稀，避免预览过慢
        for t, f in list(zip(tri, fc))[::step]:
            n = np.cross(t[1] - t[0], t[2] - t[0])
            ln = np.linalg.norm(n)
            if ln < 1e-9:
                continue
            n = n / ln
            if n[2] < 0 and np.dot(n, view) < 0:
                continue
            lam = 0.35 + 0.65 * abs(float(np.dot(n, np.array([0.45, 0.35, 0.82]))))
            polys.append(t)
            colors.append(list(np.clip(f[:3] / 255.0 * lam, 0, 1)))
            depth.append(float(np.dot(t.mean(axis=0), view)))

    order = np.argsort(depth)
    fig = plt.figure(figsize=(18, 12), dpi=150)
    ax = fig.add_subplot(111, projection="3d")
    ax.add_collection3d(Poly3DCollection([polys[i] for i in order],
                                         facecolors=[colors[i] for i in order],
                                         edgecolors="none", linewidths=0, zsort="average"))
    allv = np.vstack(polys)
    ax.set_xlim(allv[:, 0].min(), allv[:, 0].max())
    ax.set_ylim(allv[:, 1].min(), allv[:, 1].max())
    ax.set_zlim(allv[:, 2].min() - 1, allv[:, 2].max() + 3)
    ax.set_box_aspect((np.ptp(allv[:, 0]), np.ptp(allv[:, 1]), np.ptp(allv[:, 2]) * 3))
    ax.view_init(elev=38, azim=azim)
    ax.set_title("砚坪乐室外 · 概念体块 v3（连续地面，无断面）", fontsize=13)
    ax.set_xlabel("X (m)")
    ax.set_ylabel("Y (m)")
    ax.set_zlabel("Z (m)")
    fig.tight_layout()
    fig.savefig(png)
    plt.close(fig)


if __name__ == "__main__":
    main()
