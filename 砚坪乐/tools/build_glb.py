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


def apply_outline_overrides(zones):
    """params/建筑轮廓覆盖.json：人工矩形化等覆盖建筑轮廓。"""
    path = PROJ / "params" / "建筑轮廓覆盖.json"
    if not path.exists():
        return zones
    data = json.loads(path.read_text(encoding="utf-8"))
    for z in zones["区块"]:
        if z["id"] in data and isinstance(data[z["id"]], list):
            z["多边形_m"] = data[z["id"]]
    return zones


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
    apply_outline_overrides(zones)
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
    # S05 楼梯与 Z32 平台下方山地降到 0.2 m（用户要求）
    _z32 = zone_by_id.get("Z32")
    if _z32:
        carve.append((Polygon(_z32["多边形_m"]).buffer(1.5, join_style=2), 0.20))
        print("Z32 下方地形压到 0.20")
    for _s5 in stairs["楼梯"]:
        if _s5.get("id") != "S05":
            continue
        _path5 = _s5.get("路径") or [_s5["端点A"], _s5["端点B"]]
        for (_x1, _y1), (_x2, _y2) in zip(_path5, _path5[1:]):
            carve.append((LineString([(_x1, _y1), (_x2, _y2)]).buffer(_s5["宽_m"] / 2 + 1.2), 0.20))
        print("S05 下方地形压到 0.20")

    # Z07 北侧步道：沿北墙切一条 3.9 m 宽的平整带（照片里木步道 + 花池就落在这条带上）
    _z7b = zone_by_id.get("Z07")
    if _z7b:
        _vv = _z7b["多边形_m"]
        _best = None
        for _i in range(len(_vv)):
            _a, _b = _vv[_i], _vv[(_i + 1) % len(_vv)]
            _L = math.hypot(_b[0] - _a[0], _b[1] - _a[1])
            if _L < 5:
                continue
            if _best is None or (_a[1] + _b[1]) > _best[0]:
                _best = (_a[1] + _b[1], _a, _b, _L)
        if _best:
            _, _a0, _a1, _Ln = _best
            _ux = (_a1[0] - _a0[0]) / _Ln
            _uy = (_a1[1] - _a0[1]) / _Ln
            _nx, _ny = _uy, -_ux
            if _ny < 0:
                _nx, _ny = -_nx, -_ny
            _bench = Polygon([
                (_a0[0] + _nx * 0.05, _a0[1] + _ny * 0.05),
                (_a1[0] + _nx * 0.05, _a1[1] + _ny * 0.05),
                (_a1[0] + _nx * 3.7, _a1[1] + _ny * 3.7),
                (_a0[0] + _nx * 3.7, _a0[1] + _ny * 3.7),
            ]).buffer(0.2)
            carve.append((_bench, 6.25))
            print("Z07 北侧步道下压带已加入")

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

    # 南立面开窗：玻璃带 + 深色竖梃/上下框（先做南向立面）
    win_glass = [116, 152, 172, 235]
    win_dark = [62, 66, 72, 255]
    n_win = 0
    for z in zones["区块"]:
        if z["类别"] != "建筑" or z["id"] == "Z07":
            continue
        poly = Polygon(z["多边形_m"])
        if not poly.is_valid:
            poly = poly.buffer(0)
        poly = poly.buffer(0.18, join_style=2)
        floors = {"三层建筑": 3, "两层建筑": 2, "一层建筑": 1}.get(z["标签"], 2)
        zt = float(zmap.get("Z04", zmap[z["id"]]))
        miny = min(q[1] for q in poly.exterior.coords)
        for (x0, y0), (x1, y1) in zip(poly.exterior.coords, list(poly.exterior.coords)[1:]):
            L = math.hypot(x1 - x0, y1 - y0)
            if L < 3.0 or abs(y1 - y0) > 0.2 * L:
                continue
            if min(y0, y1) > miny + 0.5:
                continue
            ang = math.atan2(y1 - y0, x1 - x0)
            nxv, nyv = -math.sin(ang), math.cos(ang)
            if nyv > 0:
                nxv, nyv = -nxv, -nyv   # 法向朝南
            for f in range(1, floors + 1):
                base_f = zt + (f - 1) * FLOOR_H
                if floors == 1:
                    sill, hgt = base_f + 0.35, 2.65
                else:
                    sill, hgt = base_f + 0.85, 1.85
                a = 0.8
                b = L - 0.8
                if b - a < 1.2:
                    continue
                span = b - a
                nmod = max(1, round(span / 1.9))
                for k in range(nmod):
                    t0 = (a + span * k / nmod) / L
                    t1 = (a + span * (k + 1) / nmod) / L
                    segL = (t1 - t0) * L
                    px = x0 + (x1 - x0) * (t0 + t1) / 2
                    py = y0 + (y1 - y0) * (t0 + t1) / 2
                    gx = px + nxv * 0.05
                    gy = py + nyv * 0.05
                    gl = trimesh.creation.box(extents=[segL - 0.16, 0.04, hgt])
                    gl.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
                    gl.apply_translation([gx + nxv * 0.02, gy + nyv * 0.02, sill + hgt / 2])
                    gl.visual.face_colors = win_glass
                    meshes.append(gl)
                    n_win += 1

                for dz in (sill - 0.05, sill + hgt + 0.02):
                    band = trimesh.creation.box(extents=[span, 0.10, 0.07])
                    band.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
                    bxp = x0 + (x1 - x0) * (a + span / 2) / L
                    byp = y0 + (y1 - y0) * (a + span / 2) / L
                    band.apply_translation([bxp + nxv * 0.03, byp + nyv * 0.03, dz])
                    band.visual.face_colors = win_dark
                    meshes.append(band)
                n_win += 2
    print(f"南立面窗: {n_win} 件")

    EXTRA = []   # 立面附加构件（导出给渲染器 JSON）

    # ================= Z06 东侧 / Z08 与 Z04 衔接处的南北向矮墙（IMG_9158） =================
    # 照片：土黄色（夯土/涂料）矮墙，高约 1.4 m，顶部有一道略宽的压顶，墙后是下行台阶
    if True:
        # 落在 Z04 西边线 (-4.25,2.9)→(-5.1,17.55) 与 Z08 东边线 (-6.55,3.6)→(-6.25,25.1) 的缝隙中线上
        _w0 = (-5.42, 3.60)
        _w1 = (-5.72, 17.50)
        _dx, _dy = _w1[0] - _w0[0], _w1[1] - _w0[1]
        _Lw = math.hypot(_dx, _dy)
        _yaww = math.atan2(_dy, _dx)
        _zw0, _zw1 = 6.30, 7.72
        _thw = 0.40
        _cwx = (_w0[0] + _w1[0]) / 2
        _cwy = (_w0[1] + _w1[1]) / 2
        wall_c = [138, 104, 48, 255]
        cap_c = [112, 82, 34, 255]
        # 墙身
        _m = trimesh.creation.box(extents=[_Lw, _thw, _zw1 - _zw0])
        _m.apply_transform(trimesh.transformations.rotation_matrix(_yaww, [0, 0, 1]))
        _m.apply_translation([_cwx, _cwy, (_zw0 + _zw1) / 2])
        _m.visual.face_colors = wall_c
        meshes.append(_m)
        EXTRA.append({"类型": "box", "中心": [round(_cwx + 62.2, 3), round(_cwy + 38.6, 3), round((_zw0 + _zw1) / 2, 3)],
                      "尺寸": [round(_Lw, 3), _thw, round(_zw1 - _zw0, 3)], "偏航": round(_yaww, 4), "颜色": list(wall_c)})
        # 压顶（略宽、略深色）
        _m2 = trimesh.creation.box(extents=[_Lw + 0.06, _thw + 0.14, 0.12])
        _m2.apply_transform(trimesh.transformations.rotation_matrix(_yaww, [0, 0, 1]))
        _m2.apply_translation([_cwx, _cwy, _zw1 + 0.06])
        _m2.visual.face_colors = cap_c
        meshes.append(_m2)
        EXTRA.append({"类型": "box", "中心": [round(_cwx + 62.2, 3), round(_cwy + 38.6, 3), round(_zw1 + 0.06, 3)],
                      "尺寸": [round(_Lw + 0.06, 3), round(_thw + 0.14, 3), 0.12], "偏航": round(_yaww, 4), "颜色": list(cap_c)})
        print(f"Z06 东侧矮墙: {_Lw:.1f} m（{_zw0:.2f}–{_zw1:.2f} + 压顶）")

    # ================= Z07 北侧：木步道 + 花池 + 首层横梁（IMG_9148） =================
    z7n = next((q for q in zones["区块"] if q["id"] == "Z07"), None)
    if z7n and len(z7n["多边形_m"]) >= 3:
        vvn = z7n["多边形_m"]
        bestn = None
        for i in range(len(vvn)):
            p0v, p1v = vvn[i], vvn[(i + 1) % len(vvn)]
            L = math.hypot(p1v[0] - p0v[0], p1v[1] - p0v[1])
            if L < 5:
                continue
            if bestn is None or (p0v[1] + p1v[1]) > bestn[0]:
                bestn = (p0v[1] + p1v[1], p0v, p1v, L)
        if bestn:
            _, q0, q1, Ln = bestn
            uxn, uyn = (q1[0] - q0[0]) / Ln, (q1[1] - q0[1]) / Ln
            nnx, nny = uyn, -uxn                 # 朝北法向
            if nny < 0:
                nnx, nny = -nnx, -nny
            angN = math.atan2(uyn, uxn)
            zN = 9.30   # 照片是北侧二层平台（山坡这一侧二层即为室外地坪）

            def posN(u, n, z):
                return (q0[0] + uxn * u + nnx * n, q0[1] + uyn * u + nny * n, z)

            def boxN(u0, u1, n0, n1, z0, z1, col):
                cx = q0[0] + uxn * (u0 + u1) / 2 + nnx * (n0 + n1) / 2
                cy = q0[1] + uyn * (u0 + u1) / 2 + nny * (n0 + n1) / 2
                m = trimesh.creation.box(extents=[abs(u1 - u0), abs(n1 - n0), max(0.01, z1 - z0)])
                if abs(angN) > 1e-6:
                    m.apply_transform(trimesh.transformations.rotation_matrix(angN, [0, 0, 1]))
                m.apply_translation([cx, cy, (z0 + z1) / 2])
                m.visual.face_colors = col
                meshes.append(m)
                EXTRA.append({"类型": "box", "中心": [round(cx, 3), round(cy, 3), round((z0 + z1) / 2, 3)],
                              "尺寸": [round(abs(u1 - u0), 3), round(abs(n1 - n0), 3), round(max(0.01, z1 - z0), 3)],
                              "偏航": round(angN, 4), "颜色": list(col)})

            deck_col = [176, 138, 96, 255]
            wall_col = [146, 112, 82, 255]
            soil_col = [64, 52, 40, 255]
            # 木步道：贴墙 1.4 m 宽（照片里是贴着 Z14 平台边走的一条窄道，不跨平台面）
            boxN(0.25, Ln - 0.25, 0.06, 1.40, zN - 0.20, zN, deck_col)
            _up = 2.0
            while _up < Ln - 1.0:
                for _nn in (0.40, 2.30):
                    _px, _py, _ = posN(_up, _nn, zN)
                    _g = ground_at(_px, _py)
                    if _g > -1e8 and zN - 0.20 - _g > 0.3:
                        _h = zN - 0.20 - _g
                        _cx = _px
                        _cy = _py
                        m = trimesh.creation.box(extents=[0.14, 0.14, _h])
                        m.apply_translation([_cx, _cy, _g + _h / 2])
                        m.visual.face_colors = [120, 92, 66, 255]
                        meshes.append(m)
                        EXTRA.append({"类型": "box", "中心": [round(_cx, 3), round(_cy, 3), round(_g + _h / 2, 3)],
                                      "尺寸": [0.14, 0.14, round(_h, 3)], "偏航": round(angN, 4), "颜色": [120, 92, 66, 255]})
                _up += 4.0
            # 步道外沿的矮挡墙（照片：约 0.38 高、浅棕色、0.18 厚）
            boxN(0.25, Ln - 0.25, 1.40, 1.52, zN, zN + 0.30, wall_col)
            boxN(0.25, Ln - 0.25, 1.52, 1.58, zN, zN + 0.05, wall_col)
            # 树皮覆盖层去掉：它是沿全长 2.80-4.00 的一块板，正好整片盖在 Z14/Z18/Z21 平台
            # 和 S11/S12/S14/S19 楼梯上方（用户反馈“平台楼梯上方多了一层花池同材质的平台”）
            # 更外侧的粗糙石砌护坡：从 4.0 m 处 6.30 抬到 6.5 m 处 9.5，做成斜面楔
            def slopeN(u0, u1, n0, n1, z0, z1, col, th=0.35):
                v = [(u0, n0, z0), (u1, n0, z0), (u1, n1, z1), (u0, n1, z1)]
                vv2 = []
                for (uu2, nn2, zz2) in v:
                    wx, wy, _ = posN(uu2, nn2, zz2)
                    vv2.append([round(wx, 3), round(wy, 3), round(zz2, 3)])
                vv2 += [[x, y, round(z - th, 3)] for (x, y, z) in vv2]
                fs = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2], [0, 4, 5], [0, 5, 1], [3, 2, 6], [3, 6, 7]]
                EXTRA.append({"类型": "prism", "顶点": vv2, "面": fs, "颜色": list(col)})
                tm = trimesh.Trimesh(vertices=vv2, faces=fs, process=True)
                tm.fix_normals()
                tm.visual.face_colors = col
                meshes.append(tm)
            # 石护坡去掉：它会把北侧的 Z14/Z18/Z21 平台和 S11/S12/S14/S19 楼梯整个盖住
            # （照片里的石砌护坡等平台/楼梯位置确认后再按段补）
            # 前两步：段间的高差用短竖板收边
            boxN(0.25, 0.37, 2.62, 4.00, zN, zN + 0.38, wall_col)
            boxN(Ln - 0.37, Ln - 0.25, 2.62, 4.00, zN, zN + 0.38, wall_col)
            # 墙面筒灯：约 6 m 一道，深色圆柱
            ul = 3.2
            while ul < Ln - 1.0:
                lx, ly, _ = posN(ul, 0.14, zN + 2.30)
                cyl = trimesh.creation.cylinder(radius=0.055, height=0.22, sections=12)
                cyl.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [0, 1, 0]))
                cyl.apply_translation([lx, ly, zN + 2.30])
                cyl.visual.face_colors = [42, 40, 38, 255]
                meshes.append(cyl)
                EXTRA.append({"类型": "prism", "顶点": [[round(float(v), 3) for v in q] for q in cyl.vertices.tolist()],
                              "面": [list(map(int, f)) for f in cyl.faces.tolist()], "颜色": [42, 40, 38, 255]})
                ul += 6.0
            # 灌木先不种：覆盖层去掉后它们会悬在平台/楼梯上方
            shrub_cols = ([58, 92, 54, 255], [76, 110, 62, 255], [96, 120, 66, 255])
            us = 1.3
            kk = 0
            while False and us < Ln - 1.0:
                r = 0.30 + 0.10 * ((kk * 7) % 3) / 2.0
                npos = 3.02 + 0.06 * ((kk * 5) % 3 - 1)
                sph = trimesh.creation.icosphere(subdivisions=1, radius=r)
                sph.apply_scale([1.0, 1.0, 0.78])
                cxw, cyw, _ = posN(us, npos, zN + 0.42 + r * 0.6)
                sph.apply_translation([cxw, cyw, zN + 0.42 + r * 0.6])
                sph.visual.face_colors = shrub_cols[kk % 3]
                meshes.append(sph)
                EXTRA.append({"类型": "prism",
                              "顶点": [[round(float(v), 3) for v in q] for q in sph.vertices.tolist()],
                              "面": [list(map(int, f)) for f in sph.faces.tolist()],
                              "颜色": list(shrub_cols[kk % 3])})
                us += 1.5
                kk += 1

            # 首层玻璃门上方的深色横梁（照片里那道梁）
            boxN(0.25, Ln - 0.25, 0.0, 0.34, 12.30, 12.62, [58, 54, 50, 255])
            print("Z07 北侧：步道 %.1f m + 花池 + 横梁" % Ln)

    # ================= Z07 南立面（按 IMG_9151 实景） =================
    z7 = next((q for q in zones["区块"] if q["id"] == "Z07"), None)
    if z7:
        v7 = z7["多边形_m"]
        # 找南边（最小 y 的那条长边）
        best = None
        for i in range(len(v7)):
            p0v, p1v = v7[i], v7[(i + 1) % len(v7)]
            L = math.hypot(p1v[0] - p0v[0], p1v[1] - p0v[1])
            if L < 5:
                continue
            if best is None or (p0v[1] + p1v[1]) < best[0]:
                best = (p0v[1] + p1v[1], p0v, p1v, L)
        _, c0, c1, L7 = best
        ux, uy = (c1[0] - c0[0]) / L7, (c1[1] - c0[1]) / L7
        nx7, ny7 = uy, -ux                      # 朝南法向
        zt7 = float(zmap.get("Z04"))
        eave = zt7 + 3 * FLOOR_H                 # 15.3
        z2f = zt7 + FLOOR_H                      # 9.3（Z09 楼顶 / 露台）
        z3f = eave
        green = [47, 92, 70, 255]
        darkw = [58, 54, 50, 255]
        white = [236, 234, 228, 255]

        def P(u, n, z):
            return [c0[0] + ux * u + nx7 * n, c0[1] + uy * u + ny7 * n, z]

        def box_along(u0, u1, n0, n1, z0, z1, col):
            # 以 (u,n,z) 定义的长方体
            verts = [P(u0, n0, z0), P(u1, n0, z0), P(u1, n1, z0), P(u0, n1, z0),
                     P(u0, n0, z1), P(u1, n0, z1), P(u1, n1, z1), P(u0, n1, z1)]
            faces = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
                     [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2],
                     [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]]
            m = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
            m.fix_normals()
            m.visual.face_colors = col
            try:
                ctr = [(a + b) / 2 for a, b in zip(P(u0, n0, z0), P(u1, n1, z1))]
                EXTRA.append({"类型": "box", "中心": [round(v, 3) for v in ctr],
                              "尺寸": [round(u1 - u0, 3), round(n1 - n0, 3), round(z1 - z0, 3)],
                              "偏航": round(math.atan2(uy, ux), 4),
                              "颜色": list(col)})
            except Exception:
                pass
            return m

        # 1) 二层南立面：白墙 + 18 扇竖高落地窗 + 6 根承重柱
        #    顺序：柱-4窗-柱-2窗-柱-6窗-柱-2窗-柱-4窗-柱（最外两柱即建筑拐角）
        _groups = [4, 2, 6, 2, 4]
        _nwin = sum(_groups)                      # 18
        _colw = 0.42                              # 承重柱宽
        _W = (L7 - 6 * _colw) / _nwin             # 单扇窗宽
        _zw0, _zw1 = 9.30, 12.16                  # 落地窗：楼面 → 雨棚下沿
        _col_col = [238, 236, 230, 255]
        _glass_a = [86, 124, 150, 245]
        _dark_a = [58, 54, 50, 255]
        _u = 0.0
        _mid0 = _mid1 = None
        for _gi in range(6):
            # 承重柱
            meshes.append(box_along(_u, _u + _colw, -0.42, 0.0, _zw0, 12.42, _col_col))   # 外表面与墙面齐平
            _u += _colw
            if _gi >= 5:
                break
            _g = _groups[_gi]
            _gs, _ge = _u, _u + _g * _W
            if _g == 6:
                _mid0, _mid1 = _gs, _ge
            # 东端 4 窗仅用于定位，不保留窗：改为「黑金属墙面外突 0.40」+「顶部绿色招牌」
            # 绿色招牌下沿 = 二层北立面窗上沿（9.42 + 2.60 = 12.02），位于二层顶端
            _east = (_gi == 4)
            if _east:
                _e0, _e1 = _gs - 0.30, _ge + 0.10
                # ① 黑金属外突墙面（9.30–12.02，外突 0.40）+ 0.6 m 一道竖向板缝
                meshes.append(box_along(_e0, _e1, 0.0, 0.40, _zw0, 12.02, [56, 56, 58, 255]))
                _us = _e0 + 0.6
                while _us < _e1 - 0.05:
                    meshes.append(box_along(_us - 0.008, _us + 0.008, 0.40, 0.404, _zw0 + 0.02, 12.00, [38, 38, 40, 255]))
                    _us += 0.6
                # ② 绿色招牌带（12.02–12.62，下沿=北立面二层窗顶）+ 白色立体字
                meshes.append(box_along(_e0, _e1, 0.0, 0.45, 12.02, 12.62, [46, 84, 54, 255]))
                try:
                    from PIL import Image as _ImS, ImageDraw as _ImSD, ImageFont as _ImSF
                    _font = _ImSF.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", 64)
                    def _sign_text(txt, h_m, u_left, color, z_center):
                        bb = _font.getbbox(txt)
                        Wp, Hp = bb[2] - bb[0] + 6, bb[3] - bb[1] + 6
                        im = _ImS.new("L", (Wp, Hp), 0)
                        _ImSD.Draw(im).text((3 - bb[0], 3 - bb[1]), txt, fill=255, font=_font)
                        px = h_m / Hp
                        stride = 3
                        for jj in range(0, Hp, stride):
                            for ii in range(0, Wp, stride):
                                if im.getpixel((ii, jj)) < 120:
                                    continue
                                uu = u_left + ii * px
                                zz = z_center - h_m / 2 + (Hp - jj) * px
                                meshes.append(box_along(uu, uu + px * stride, 0.45, 0.48,
                                                        zz, zz + px * stride, color))
                        return u_left + Wp * px
                    _end = _sign_text("砚坪乐", 0.34, _e0 + 0.35, [240, 240, 236, 255], 12.32)
                    _sign_text("文化疗愈聚落", 0.15, _end + 0.22, [214, 226, 208, 255], 12.24)
                except Exception as _eS:
                    print("招牌文字跳过:", _eS)
                # ③ 三层（12.62–15.30）：灰混凝土墙 + 深色大分格窗（1 竖梃 + 1 横档）
                meshes.append(box_along(_e0, _e1, -0.02, 0.03, 12.62, 15.30, [150, 148, 144, 255]))
                _nw = 2
                _ww = ((_e1 - _e0) - 0.6) / _nw
                for _k2 in range(0):
                    _a2 = _e0 + 0.3 + _k2 * _ww
                    _w0c, _w1c = _a2 + 0.08, _a2 + _ww - 0.08
                    _zb, _zt = 12.95, 15.00
                    meshes.append(box_along(_w0c, _w1c, 0.02, 0.055, _zb, _zt, [30, 42, 51, 255]))      # 深色玻璃
                    # 深色框（外圈 0.09）
                    meshes.append(box_along(_w0c - 0.09, _w0c, 0.02, 0.08, _zb - 0.09, _zt + 0.09, [28, 30, 32, 255]))
                    meshes.append(box_along(_w1c, _w1c + 0.09, 0.02, 0.08, _zb - 0.09, _zt + 0.09, [28, 30, 32, 255]))
                    meshes.append(box_along(_w0c - 0.09, _w1c + 0.09, 0.02, 0.08, _zb - 0.09, _zb, [28, 30, 32, 255]))
                    meshes.append(box_along(_w0c - 0.09, _w1c + 0.09, 0.02, 0.08, _zt, _zt + 0.09, [28, 30, 32, 255]))
                    # 竖梃 + 横档（分 4 格）
                    _um = (_w0c + _w1c) / 2
                    meshes.append(box_along(_um - 0.045, _um + 0.045, 0.02, 0.075, _zb, _zt, [28, 30, 32, 255]))
                    meshes.append(box_along(_w0c, _w1c, 0.02, 0.075, (_zb + _zt) / 2 - 0.045, (_zb + _zt) / 2 + 0.045, [28, 30, 32, 255]))
                _u = _ge
                continue
            _zw_l = _zw0
            # 该组的窗（每扇单独一块玻璃 + 细竖梃）
            for _k in range(_g):
                _a = _gs + _k * _W
                meshes.append(box_along(_a + 0.04, _a + _W - 0.04, 0.004, 0.044, _zw_l + 0.03, _zw1 - 0.03, _glass_a))   # 玻璃贴面（略高于墙面）
                meshes.append(box_along(_a - 0.03, _a + 0.03, 0.0, 0.055, _zw_l, _zw1, _dark_a))
            meshes.append(box_along(_ge - 0.03, _ge + 0.03, 0.0, 0.055, _zw0, _zw1, _dark_a))
            # 上下横框
            meshes.append(box_along(_gs - 0.03, _ge + 0.03, 0.0, 0.055, _zw_l, _zw_l + 0.05, _dark_a))
            meshes.append(box_along(_gs - 0.03, _ge + 0.03, 0.0, 0.055, _zw1 - 0.05, _zw1, _dark_a))
            _u = _ge
        # 2) 雨棚：挪到立面正中，宽度 = 中间 6 扇窗之和
        _cw = 6 * _W                      # 宽度严格 = 6 扇窗之和
        _cc = L7 / 2                      # 立面正中
        _cw0, _cw1 = _cc - _cw / 2, _cc + _cw / 2
        meshes.append(box_along(_cw0, _cw1, -0.06, 1.20, 12.16, 12.42, [236, 234, 228, 255]))   # 雨棚挑出 1.20
        meshes.append(box_along(_cw0, _cw1, 1.15, 1.21, 12.10, 12.16, [200, 198, 190, 255]))    # 滴水线

        # 5) 三层：统一 6 樘窗（宽窗 4W、正常窗 2W×4、宽窗 4W），下沿=楼面+0.40、上沿=层顶−0.40
        _W3 = _W                              # 以二层窗宽为基准
        _z3b, _z3t = 12.30 + 0.40, 15.30 - 0.40
        _seq3 = [4, 2, 2, 2, 2, 4]            # 各樘宽度（×W3）
        _tot3 = sum(_seq3) * _W3
        _gap3 = (L7 - _tot3) / (len(_seq3) + 1)
        _uu3 = _gap3
        _g3 = [236, 234, 228, 255]
        _d3 = [58, 54, 50, 255]
        _gl3 = [96, 130, 152, 245]
        for _n in _seq3:
            _w3 = _n * _W3
            _u0, _u1 = _uu3, _uu3 + _w3
            meshes.append(box_along(_u0 + 0.04, _u1 - 0.04, 0.004, 0.040, _z3b + 0.04, _z3t - 0.04, _gl3))
            # 外圈框
            meshes.append(box_along(_u0, _u0 + 0.05, 0.0, 0.06, _z3b, _z3t, _d3))
            meshes.append(box_along(_u1 - 0.05, _u1, 0.0, 0.06, _z3b, _z3t, _d3))
            meshes.append(box_along(_u0, _u1, 0.0, 0.06, _z3b, _z3b + 0.05, _d3))
            meshes.append(box_along(_u0, _u1, 0.0, 0.06, _z3t - 0.05, _z3t, _d3))
            # 竖梃：宽窗 3 道、正常窗 1 道
            _mn = 3 if _n == 4 else 1
            for _k3 in range(1, _mn + 1):
                _um3 = _u0 + _w3 * _k3 / (_mn + 1)
                meshes.append(box_along(_um3 - 0.022, _um3 + 0.022, 0.0, 0.055, _z3b, _z3t, _d3))
            _uu3 = _u1 + _gap3

        # 6) 双坡屋顶（脊沿长轴，檐口 15.3，脊 16.8，出檐 0.6）
        W7 = 17.7
        ov = 0.6
        ze, zr = eave + 0.06, eave + 1.56
        # 山墙端不出挑：屋面端头与建筑端墙齐平，只保留长向檐口出挑
        # 山墙端与墙齐平：端头跨度取墙厚（不做挑出）
        a0 = P(0.0, 0.0, ze); a1 = P(0.0, -W7, ze); a2 = P(0.0, -W7 / 2, zr)
        b0 = P(L7, 0.0, ze); b1 = P(L7, -W7, ze); b2 = P(L7, -W7 / 2, zr)
        roofv = [a0, a1, a2, b0, b1, b2]
        rooff = [[0, 1, 2], [3, 5, 4], [0, 2, 3], [2, 5, 3], [2, 1, 4], [2, 4, 5], [0, 3, 4], [0, 4, 1]]
        roof = trimesh.Trimesh(vertices=roofv, faces=rooff, process=True)
        roof.fix_normals()
        roof.visual.face_colors = [96, 100, 104, 255]
        meshes.append(roof)
        EXTRA.append({"类型": "prism",
                      "顶点": [[round(float(v), 3) for v in q] for q in roof.vertices.tolist()],
                      "面": [list(map(int, f)) for f in roof.faces.tolist()],
                      "颜色": [96, 100, 104, 255]})
        # 白色山墙三角（两端，厚 0.10，填满檐口到屋脊）
        for ue in (0.0, L7):
            du = 0.05
            tri = [P(ue - du, 0.0, ze), P(ue - du, -W7, ze), P(ue - du, -W7 / 2, zr),
                   P(ue + du, 0.0, ze), P(ue + du, -W7, ze), P(ue + du, -W7 / 2, zr)]
            tf = [[0, 1, 2], [3, 5, 4], [0, 2, 3], [2, 5, 3], [2, 1, 4], [2, 4, 5], [0, 3, 4], [0, 4, 1]]
            tm2 = trimesh.Trimesh(vertices=tri, faces=tf, process=True)
            tm2.fix_normals()
            tm2.visual.face_colors = [236, 234, 228, 255]
            meshes.append(tm2)
            EXTRA.append({"类型": "prism", "顶点": [[round(float(v), 3) for v in q] for q in tm2.vertices.tolist()],
                          "面": [list(map(int, f)) for f in tm2.faces.tolist()], "颜色": [236, 234, 228, 255]})

        # 檐口深色封檐板（两端与山墙齐平：山墙端不出挑，原来 -0.6~L7+0.6 会在墙角伸出一截）
        meshes.append(box_along(0.0, L7, -0.02, 0.12, ze - 0.16, ze, [238, 236, 230, 255]))
        # 7) 招牌文字：栅格化成小方块（不依赖贴图，任何查看器都能看清）
        from PIL import Image as _Im, ImageDraw as _ImD, ImageFont as _ImF
        FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
        white_txt = [245, 245, 240, 255]

        def text_vox(txt, height_m, center_u, z0, n0, px=0.02):
            Hpx = max(8, int(round(height_m / px)))
            font = _ImF.truetype(FONT, Hpx)
            bb = font.getbbox(txt)
            W = bb[2] - bb[0] + 4
            H = bb[3] - bb[1] + 4
            img = _Im.new("L", (W, H), 0)
            _ImD.Draw(img).text((2 - bb[0], 2 - bb[1]), txt, fill=255, font=font)
            cubes = []
            u0 = center_u - W * px / 2
            for j in range(H):
                for i in range(W):
                    if img.getpixel((i, j)) < 128:
                        continue
                    u = u0 + (i + 0.5) * px
                    zz = z0 + (H - 1 - j + 0.5) * px
                    cc = trimesh.creation.box(extents=[px, px, px])
                    cc.apply_translation(P(u, n0, zz))
                    cubes.append(cc)
            if not cubes:
                return 0
            m = trimesh.util.concatenate(cubes)
            m.visual.face_colors = white_txt
            meshes.append(m)
            # 导出时降到 2 倍格（0.024 m），避免 JSON 里几千个小方块
            stride = 2 if px < 0.02 else 1
            k = 0
            for j in range(H):
                for i in range(W):
                    if img.getpixel((i, j)) < 128:
                        continue
                    if stride == 2 and (i % 2 or j % 2):
                        continue
                    u = u0 + (i + 0.5) * px * stride
                    zz = z0 + (H - 1 - j + 0.5) * px * stride
                    sz = px * stride
                    EXTRA.append({"类型": "box", "中心": [0, 0, 0], "尺寸": [0, 0, 0],
                                  "偏航": 0.0, "颜色": white_txt, "_u": u, "_z": zz, "_sz": sz,
                                  "_P": [tuple(c0), (ux, uy), (nx7, ny7), n0]})
            return len(cubes)

        # 8) 次入口小雨棚（4.0 m 宽、木饰面吊顶 + 垂吊射灯）——用户要求删除，只保留二层南立面新雨棚


        # 9) 东端深色包边转角柱（F2 全高）
        meshes.append(box_along(L7 - 0.05, L7 + 0.45, -0.05, 0.45, 9.30, 12.30, darkw))
        meshes.append(box_along(L7 - 0.08, L7 + 0.48, -0.08, 0.48, 12.30, 12.92, darkw))

        # 10) 西侧次入口小雨棚 + 竖向 YEPLO 灯箱
        # 竖排灯箱（绿底）
        meshes.append(box_along(0.30, 0.70, 0.80, 0.95, 9.45, 11.45, green))
        # 竖排白字 YEPLO
        chars = "YEPLO"
        for i, ch in enumerate(chars):
            text_vox(ch, 0.13, 0.50, 11.26 - i * 0.34, 0.96, 0.022)
        print("次入口小雨棚 + YEPLO 灯箱")

        nc1 = text_vox("砚枰乐", 0.40, L7 - 8.4, 12.55, 0.57, 0.012)
        nc2 = text_vox("文化行愈聚落", 0.17, L7 - 4.8, 12.62, 0.57, 0.010)
        print(f"招牌字方块: 主标 {nc1} / 副标 {nc2}")

    # ================= Z06 南立面（西段）：游客中心标识 =================
    z6 = next((q for q in zones["区块"] if q["id"] == "Z06"), None)
    if z6 and len(z6["多边形_m"]) >= 3:
        v6 = list(z6["多边形_m"])
        # 取最南的一条边当立面基准线
        best = None
        for i in range(len(v6)):
            a, b = v6[i], v6[(i + 1) % len(v6)]
            if math.hypot(b[0] - a[0], b[1] - a[1]) < 5:   # 跳过退化/短边
                continue
            if best is None or (a[1] + b[1]) < best[0]:
                best = ((a[1] + b[1]), a, b)
        _, f0, f1 = best
        L6 = math.hypot(f1[0] - f0[0], f1[1] - f0[1])
        ux6, uy6 = (f1[0] - f0[0]) / L6, (f1[1] - f0[1]) / L6
        nx6, ny6 = uy6, -ux6
        if ny6 > 0:
            nx6, ny6 = -nx6, -ny6
        ang6 = math.atan2(uy6, ux6)
        zt6 = float(zmap.get("Z06", 0))
        sign_z = zt6 + 5.74                      # 窗带上方、檐口下沿那条墙面（照片里标识就在这段）
        sign_u = L6 * 0.30                       # 南立面偏西段

        def face_pt(u, n, z):
            return (f0[0] + ux6 * u + nx6 * n, f0[1] + uy6 * u + ny6 * n, z)

        def face_box(u0, u1, n0, n1, z0, z1, col):
            cx, cy, _ = face_pt((u0 + u1) / 2, (n0 + n1) / 2, (z0 + z1) / 2)
            m = trimesh.creation.box(extents=[abs(u1 - u0), abs(n1 - n0), max(0.01, z1 - z0)])
            if abs(ang6) > 1e-6:
                m.apply_transform(trimesh.transformations.rotation_matrix(ang6, [0, 0, 1]))
            m.apply_translation([cx, cy, (z0 + z1) / 2])
            m.visual.face_colors = col
            meshes.append(m)
            EXTRA.append({"类型": "box", "中心": [round(cx, 3), round(cy, 3), round((z0 + z1) / 2, 3)],
                          "尺寸": [round(abs(u1 - u0), 3), round(abs(n1 - n0), 3), round(max(0.01, z1 - z0), 3)],
                          "偏航": round(ang6, 4), "颜色": list(col)})

        # 蓝色信息圆盘（12 边形棱柱）+ 白色 i
        disc_c = face_pt(sign_u - 1.85, 0.14, sign_z)
        R = 0.19
        verts = []
        for k in range(12):
            a = 2 * math.pi * k / 12
            verts.append([disc_c[0] + math.cos(a) * R * ux6 + math.sin(a) * R * nx6,
                          disc_c[1] + math.cos(a) * R * uy6 + math.sin(a) * R * ny6,
                          disc_c[2] + math.sin(a) * R])
        # 拉成薄饼：前后面各一圈
        vs = [[v[0] + nx6 * 0.03, v[1] + ny6 * 0.03, v[2]] for v in verts] + \
             [[v[0] - nx6 * 0.03, v[1] - ny6 * 0.03, v[2]] for v in verts]
        faces = []
        for k in range(12):
            k2 = (k + 1) % 12
            faces += [[k, k2, 12 + k2], [k, 12 + k2, 12 + k]]
        faces += [[list(range(11, -1, -1))], [list(range(12, 24))]]
        faces = [f for grp in faces for f in ([grp] if isinstance(grp[0], int) else grp)]
        EXTRA.append({"类型": "prism", "顶点": [[round(v, 3) for v in q] for q in vs],
                      "面": faces, "颜色": [40, 110, 205, 255]})
        face_box(sign_u - 1.86, sign_u - 1.84, 0.13, 0.17, sign_z - 0.10, sign_z + 0.10, [245, 245, 242, 255])  # i 竖
        face_box(sign_u - 1.90, sign_u - 1.80, 0.13, 0.17, sign_z + 0.15, sign_z + 0.20, [245, 245, 242, 255])  # i 点

        # 白色字「游客中心」
        from PIL import Image as _Im, ImageDraw as _ImD, ImageFont as _ImF
        FONT6 = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
        for k, ch in enumerate("游客中心"):
            hpx = 84
            font = _ImF.truetype(FONT6, hpx)
            bb = font.getbbox(ch)
            imgW = bb[2] - bb[0] + 8
            imgH = bb[3] - bb[1] + 8
            im = _Im.new("L", (imgW, imgH), 0)
            _ImD.Draw(im).text((4 - bb[0], 4 - bb[1]), ch, fill=255, font=font)
            Hm = 0.30
            px = Hm / imgH
            u0 = sign_u - 1.35 + k * (imgW * px + 0.07)
            stride = 5                      # 5 px 一个方块（≈3.4 cm），控制附加构件数量
            for j in range(imgH):
                for i in range(imgW):
                    if stride > 1 and (i % stride or j % stride):
                        continue
                    if im.getpixel((i, j)) < 128:
                        continue
                    uu = u0 + i * px
                    zz = sign_z - Hm / 2 + (imgH - 1 - j) * px
                    face_box(uu, uu + px * stride, 0.12, 0.17, zz, zz + px * stride, [246, 246, 244, 255])
        print("Z06 南立面：游客中心标识（圆盘 + 四字）")

    # ================= Z07 东立面：雨棚 + 筒灯 + 落水管（IMG_9147） =================
    z7e = next((q for q in zones["区块"] if q["id"] == "Z07"), None)
    if z7e and len(z7e["多边形_m"]) >= 3:
        ve = z7e["多边形_m"]
        beste = None
        for i in range(len(ve)):
            a, b = ve[i], ve[(i + 1) % len(ve)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 5:
                continue
            nx0, ny0 = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
            if abs(nx0) > abs(ny0) and nx0 > 0:
                beste = (L, a, b)
        if beste:
            Le, e0, e1 = beste
            uxe = (e1[0] - e0[0]) / Le
            uye = (e1[1] - e0[1]) / Le
            nxe, nye = uye, -uxe
            if nxe < 0:
                nxe, nye = -nxe, -nye
            ange = math.atan2(uye, uxe)
            ze = 6.30

            def boxe(u0, u1, n0, n1, z0, z1, col):
                cx = e0[0] + uxe * (u0 + u1) / 2 + nxe * (n0 + n1) / 2
                cy = e0[1] + uye * (u0 + u1) / 2 + nye * (n0 + n1) / 2
                m = trimesh.creation.box(extents=[abs(u1 - u0), abs(n1 - n0), max(0.01, z1 - z0)])
                if abs(ange) > 1e-6:
                    m.apply_transform(trimesh.transformations.rotation_matrix(ange, [0, 0, 1]))
                m.apply_translation([cx, cy, (z0 + z1) / 2])
                m.visual.face_colors = col
                meshes.append(m)
                EXTRA.append({"类型": "box", "中心": [round(cx, 3), round(cy, 3), round((z0 + z1) / 2, 3)],
                              "尺寸": [round(abs(u1 - u0), 3), round(abs(n1 - n0), 3), round(max(0.01, z1 - z0), 3)],
                              "偏航": round(ange, 4), "颜色": list(col)})

            # 二层整面玻璃店面（门窗记录在这面墙没开出洞，这里直接用玻璃/框贴面）
            _g0, _g1 = 0.55, Le - 0.55
            _gn = 9
            for k in range(_gn):
                u0 = _g0 + (_g1 - _g0) * k / _gn
                u1 = _g0 + (_g1 - _g0) * (k + 1) / _gn
                boxe(u0 + 0.03, u1 - 0.03, 0.12, 0.16, 9.46, 12.10, [116, 152, 172, 235])   # 玻璃（外挑 0.12，避免与墙面共面）
                boxe(u0, u0 + 0.06, 0.10, 0.20, 9.42, 12.14, [58, 56, 52, 255])              # 竖梃
            boxe(_g0, _g1, 0.10, 0.21, 12.10, 12.14, [58, 56, 52, 255])                     # 上横框
            boxe(_g0, _g1, 0.10, 0.21, 9.42, 9.46, [58, 56, 52, 255])                       # 下横框
            # 三层窗：南→北 = 宽窗(2×正常)×1、加高正常窗×1（顶齐、底到雨棚上沿）、正常窗×3
            _WN = 1.30	        # 正常窗宽（用户要求：三层所有窗宽加倍）
            _TOP = 14.08        # 所有窗顶（齐平）
            _BOT = 12.62        # 正常窗底
            _BOT_TALL = 12.42   # 加高窗底 = 雨棚上沿
            _seq = [(_WN * 2, _BOT, 'wide'), (_WN, _BOT_TALL, 'tall'),
                    (_WN, _BOT, 'n'), (_WN, _BOT, 'n'), (_WN, _BOT, 'n')]
            _gap = 1.60
            _tot = sum(w for w, _, _ in _seq) + _gap * (len(_seq) - 1)
            _u = (Le - _tot) / 2
            for _w, _b, _kind in _seq:
                _c = _u + _w / 2
                boxe(_c - _w / 2 + 0.03, _c + _w / 2 - 0.03, 0.12, 0.16, _b + 0.04, _TOP - 0.04, [116, 152, 172, 235])
                boxe(_c - _w / 2, _c + _w / 2, 0.10, 0.19, _b, _b + 0.04, [58, 56, 52, 255])
                boxe(_c - _w / 2, _c + _w / 2, 0.10, 0.19, _TOP - 0.04, _TOP, [58, 56, 52, 255])
                _u += _w + _gap

            # 首层玻璃上方的外挑雨棚（白板，挑出 1.25 m，板下暗藏筒灯）
            boxe(0.3, Le - 0.3, 0.0, 1.25, 12.16, 12.42, [238, 236, 230, 255])   # 二层顶雨棚（照片从 Z11 平台平视二层）
            # 板下筒灯：每 2.2 m 一盏
            uu = 1.6
            li = 0
            while uu < Le - 1.0:
                cx = e0[0] + uxe * uu + nxe * 0.75
                cy = e0[1] + uye * uu + nye * 0.75
                m = trimesh.creation.cylinder(radius=0.075, height=0.05, sections=10)
                m.apply_translation([cx, cy, 12.14])
                m.visual.face_colors = [252, 238, 200, 255]
                meshes.append(m)
                EXTRA.append({"类型": "prism",
                              "顶点": [[round(float(v), 3) for v in q] for q in m.vertices.tolist()],
                              "面": [list(map(int, f)) for f in m.faces.tolist()],
                              "颜色": [252, 238, 200, 255]})
                uu += 2.2
                li += 1
            # 落地排水沟：沿墙一条浅槽
            print(f"Z07 东立面：雨棚 + {li} 盏筒灯 + 管道 + 排水沟")

    # ================= Z07 西立面：YEPLO 绿招牌（IMG_9154） =================
    z7w = next((q for q in zones["区块"] if q["id"] == "Z07"), None)
    if z7w and len(z7w["多边形_m"]) >= 3:
        vw = z7w["多边形_m"]
        bestw = None
        for i in range(len(vw)):
            a, b = vw[i], vw[(i + 1) % len(vw)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 5:
                continue
            if bestw is None or L > bestw[0]:
                bestw = (L, a, b)
        # 取最西的长边（法向朝 -x）
        bestw = None
        for i in range(len(vw)):
            a, b = vw[i], vw[(i + 1) % len(vw)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 5:
                continue
            nx0, ny0 = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
            if abs(nx0) > abs(ny0) and nx0 < 0:
                bestw = (L, a, b)
        if bestw:
            Lw, w0, w1 = bestw
            uxw = (w1[0] - w0[0]) / Lw
            uyw = (w1[1] - w0[1]) / Lw
            nxw, nyw = uyw, -uxw
            if nxw > 0:
                nxw, nyw = -nxw, -nyw
            angw = math.atan2(uyw, uxw)
            zt7w = float(zmap.get("Z04", 6.3))

            def Pw(u, n, z):
                return (w0[0] + uxw * u + nxw * n, w0[1] + uyw * u + nyw * n, z)

            def boxw(u0, u1, n0, n1, z0, z1, col):
                cx, cy, _ = Pw((u0 + u1) / 2, (n0 + n1) / 2, (z0 + z1) / 2)
                m = trimesh.creation.box(extents=[abs(u1 - u0), abs(n1 - n0), max(0.01, z1 - z0)])
                if abs(angw) > 1e-6:
                    m.apply_transform(trimesh.transformations.rotation_matrix(angw, [0, 0, 1]))
                m.apply_translation([cx, cy, (z0 + z1) / 2])
                m.visual.face_colors = col
                meshes.append(m)
                EXTRA.append({"类型": "box", "中心": [round(cx, 3), round(cy, 3), round((z0 + z1) / 2, 3)],
                              "尺寸": [round(abs(u1 - u0), 3), round(abs(n1 - n0), 3), round(max(0.01, z1 - z0), 3)],
                              "偏航": round(angw, 4), "颜色": list(col)})

            # 一层/二层顶外挑雨棚（照片：白色薄挑板，不是玻璃盒子）
            # 二层顶板：三层楼面下方，外挑 0.95 m
            boxw(0.25, Lw - 0.25, 0.0, 0.95, 12.16, 12.40, [236, 234, 228, 255])
            # 一层顶板：二层楼面下方，外挑 0.75 m
            boxw(0.25, Lw - 0.25, 0.0, 0.75, 9.16, 9.38, [236, 234, 228, 255])
            # 绿色招牌：西墙向南延伸、突出南立面的一块**竖高**板
            # 高 = 二层 + 三层 = 9.30 → 15.30，宽 1.60，厚 0.12，外侧贴西墙面
            _sg_x0 = w0[0] if w1[1] < w0[1] else w1[0]      # 南端 x
            _sg_y0 = min(w0[1], w1[1])                      # 南立面 y
            _sgw = 1.60
            _sgt = 0.12
            _sgy = _sg_y0 - _sgw / 2 - 0.05
            # 外侧面与西墙外皮齐平（不是和雨棚外沿齐平）
            _sg_face_x = _sg_x0
            if abs(w1[1] - w0[1]) > 1e-6:
                _t_face = (_sgy - w0[1]) / (w1[1] - w0[1])
                _sg_face_x = w0[0] + (w1[0] - w0[0]) * _t_face
            _sgx = _sg_face_x + _sgt / 2
            _sgz0, _sgz1 = 9.30, 15.30
            _sgm = trimesh.creation.box(extents=[_sgt, _sgw, _sgz1 - _sgz0])
            _sgm.apply_translation([_sgx, _sgy, (_sgz0 + _sgz1) / 2])
            _sgm.visual.face_colors = [86, 168, 104, 255]
            meshes.append(_sgm)
            EXTRA.append({"类型": "box", "中心": [round(_sgx, 3), round(_sgy, 3), round((_sgz0 + _sgz1) / 2, 3)],
                          "尺寸": [_sgt, _sgw, _sgz1 - _sgz0], "偏航": 0.0, "颜色": [86, 168, 104, 255]})
            zsg0, zsg1 = _sgz0, _sgz1
            # 白色字（简化：YEPLO 用 PIL 转小方块）
            try:
                from PIL import Image as _Im3, ImageDraw as _Im3D, ImageFont as _Im3F
                font3 = _Im3F.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", 60)
                txt3 = "YEPLO"
                bb3 = font3.getbbox(txt3)
                W3, H3 = bb3[2] - bb3[0] + 8, bb3[3] - bb3[1] + 8
                im3 = _Im3.new("L", (W3, H3), 0)
                _Im3D.Draw(im3).text((4 - bb3[0], 4 - bb3[1]), txt3, fill=255, font=font3)
                hm3 = 0.52
                px3 = hm3 / H3
                stride3 = 3
                _face_x = _sgx - _sgt / 2 - 0.02
                for j3 in range(0, H3, stride3):
                    for i3 in range(0, W3, stride3):
                        if im3.getpixel((i3, j3)) < 128:
                            continue
                        _yy = _sgy + _sgw / 2 - 0.22 - i3 * px3
                        _zz = _sgz1 - 0.55 - (j3 + stride3) * px3
                        if _zz < _sgz0 + 0.2:
                            continue
                        _mm = trimesh.creation.box(extents=[0.03, px3 * stride3, px3 * stride3])
                        _mm.apply_translation([_face_x, _yy, _zz])
                        _mm.visual.face_colors = [246, 246, 242, 255]
                        meshes.append(_mm)
                        EXTRA.append({"类型": "box", "中心": [round(_face_x, 3), round(_yy, 3), round(_zz, 3)],
                                      "尺寸": [0.03, round(px3 * stride3, 3), round(px3 * stride3, 3)],
                                      "偏航": 0.0, "颜色": [246, 246, 242, 255]})
            except Exception as _e3:
                print("西立面招牌文字跳过:", _e3)
            print("Z07 西立面：绿招牌 + YEPLO")

    # ================= Z06 双坡屋面（带偏航，按照片） =================
    z6r = next((q for q in zones["区块"] if q["id"] == "Z06"), None)
    if z6r and len(z6r["多边形_m"]) >= 3:
        p6 = Polygon(z6r["多边形_m"])
        c6 = p6.centroid
        # 长边方向当屋脊走向
        vv = list(p6.exterior.coords)[:-1]
        best = None
        for i in range(len(vv)):
            a, b = vv[i], vv[(i + 1) % len(vv)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if best is None or L > best[0]:
                best = (L, a, b)
        _, ra, rb = best
        ang6r = math.atan2(rb[1] - ra[1], rb[0] - ra[0])
        ca, sa = math.cos(-ang6r), math.sin(-ang6r)
        def to_local(x, y):
            dx, dy = x - c6.x, y - c6.y
            return (dx * ca - dy * sa, dx * sa + dy * ca)
        def to_world(x, y):
            cb2, sb2 = math.cos(ang6r), math.sin(ang6r)
            return (c6.x + x * cb2 - y * sb2, c6.y + x * sb2 + y * cb2)
        loc = [to_local(x, y) for x, y in vv]
        x0l = min(q[0] for q in loc); x1l = max(q[0] for q in loc)
        y0l = min(q[1] for q in loc); y1l = max(q[1] for q in loc)
        eave6 = 12.30   # 与规格 园区.建筑.Z06.檐口标高_m 一致
        ridge6 = 15.70   # 照片坡度约 20°（檐口 12.30 → 屋脊 15.70）
        ov6 = 0.5
        ax0, ax1 = x0l - ov6, x1l + ov6
        ay0, ay1 = y0l - ov6, y1l + ov6
        ymid = (ay0 + ay1) / 2
        # 三角形棱柱：两端三角 + 两坡面 + 底
        vs6 = [to_world(ax0, ay0), to_world(ax1, ay0), to_world(ax0, ay1), to_world(ax1, ay1)]
        tri = [(0, ay0, eave6), (1, ay1, eave6), (2, ymid, ridge6)]
        # 六个顶点：西端 3 + 东端 3
        verts6 = []
        for side, xx in ((0, ax0), (1, ax1)):
            for (_, yy, zz) in tri:
                wx, wy = to_world(xx, yy)
                verts6.append([wx, wy, zz])
        faces6 = [[0, 1, 2], [3, 5, 4], [0, 2, 3], [2, 5, 3], [2, 1, 4], [2, 4, 5], [0, 3, 4], [0, 4, 1]]
        m6 = trimesh.Trimesh(vertices=verts6, faces=faces6, process=True)
        m6.fix_normals()
        m6.visual.face_colors = [96, 100, 104, 255]
        meshes.append(m6)
        EXTRA.append({"类型": "prism",
                      "顶点": [[round(float(v), 3) for v in q] for q in m6.vertices.tolist()],
                      "面": [list(map(int, f)) for f in m6.faces.tolist()],
                      "颜色": [96, 100, 104, 255]})
        # 山墙端三角（浅色木饰面）+ 屋脊压顶
        for xx in (ax0 + 0.05, ax1 - 0.05):
            tri6 = []
            for (_, yy, zz) in tri:
                wx, wy = to_world(xx, yy)
                tri6.append([wx, wy, zz])
            tv = [[q[0], q[1], q[2] - 0.02] for q in tri6] + [[q[0], q[1], q[2] - 0.02] for q in tri6]
            # 用一个薄三棱柱近似：前后两片
            nx6, ny6 = to_world(xx + 0.06, 0), to_world(xx - 0.06, 0)
            dxn = (nx6[0] - ny6[0]) / 2, (nx6[1] - ny6[1]) / 2
            front = [[q[0] + dxn[0], q[1] + dxn[1], q[2]] for q in tri6]
            back = [[q[0] - dxn[0], q[1] - dxn[1], q[2]] for q in tri6]
            v6 = front + back
            f6 = [[0, 1, 2], [3, 5, 4], [0, 2, 3], [2, 5, 3], [2, 1, 4], [2, 4, 5], [0, 3, 4], [0, 4, 1]]
            tm6 = trimesh.Trimesh(vertices=v6, faces=f6, process=True)
            tm6.fix_normals()
            tm6.visual.face_colors = [236, 232, 224, 255]
            meshes.append(tm6)
            EXTRA.append({"类型": "prism", "顶点": [[round(float(v), 3) for v in q] for q in tm6.vertices.tolist()],
                          "面": [list(map(int, f)) for f in tm6.faces.tolist()], "颜色": [236, 232, 224, 255]})
        # 屋脊压顶 + 两侧檐口收边（暗色金属，给屋面一点层次）
        def ridge_bar(x0, x1, y, z, w_, h_):
            cxw, cyw = (x0 + x1) / 2, y
            m = trimesh.creation.box(extents=[math.hypot(x1 - x0, 0), w_, h_])
            if abs(ang6r) > 1e-6:
                m.apply_transform(trimesh.transformations.rotation_matrix(ang6r, [0, 0, 1]))
            m.apply_translation([cxw, cyw, z])
            m.visual.face_colors = [58, 60, 64, 255]
            meshes.append(m)
            EXTRA.append({"类型": "box", "中心": [round(cxw, 3), round(cyw, 3), round(z, 3)],
                          "尺寸": [round(math.hypot(x1 - x0, 0), 3), round(w_, 3), round(h_, 3)],
                          "偏航": round(ang6r, 4), "颜色": [58, 60, 64, 255]})
        ridge_bar(ax0 - 0.1, ax1 + 0.1, ymid, ridge6 + 0.04, 0.34, 0.10)
        for yy in (ay0, ay1):
            wx, wy = to_world((ax0 + ax1) / 2, yy)
            m = trimesh.creation.box(extents=[ax1 - ax0 + 0.2, 0.10, 0.22])
            if abs(ang6r) > 1e-6:
                m.apply_transform(trimesh.transformations.rotation_matrix(ang6r, [0, 0, 1]))
            m.apply_translation([wx, wy, eave6 + 0.02])
            m.visual.face_colors = [58, 60, 64, 255]
            meshes.append(m)
            EXTRA.append({"类型": "box", "中心": [round(wx, 3), round(wy, 3), round(eave6 + 0.02, 3)],
                          "尺寸": [round(ax1 - ax0 + 0.2, 3), 0.10, 0.22],
                          "偏航": round(ang6r, 4), "颜色": [58, 60, 64, 255]})
        print("Z06 双坡屋面: 檐口 %.2f 屋脊 %.2f 走向 %.1f°" % (eave6, ridge6, math.degrees(ang6r)))

    # ================= Z06 门廊圆柱（按照片：首层白圆柱） =================
    if z6r and len(z6r["多边形_m"]) >= 3:
        vv6 = list(z6r["多边形_m"])
        best6 = None
        for i in range(len(vv6)):
            a, b = vv6[i], vv6[(i + 1) % len(vv6)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if (b[0] - a[0]) > 0.7 * L and (best6 is None or L > best6[0]):   # 朝东的南墙长边
                best6 = (L, a, b)
        if best6:
            _, ca6, cb6 = best6
            ux6 = (cb6[0] - ca6[0]) / best6[0]
            uy6 = (cb6[1] - ca6[1]) / best6[0]
            nx6, ny6 = uy6, -ux6
            if ny6 > 0:
                nx6, ny6 = -nx6, -ny6
            z0_6, z1_6 = 6.30, 9.28
            uc = 3.0 + 1.6
            col_n = 0
            while uc < best6[0] - 1.0:
                cxw = ca6[0] + ux6 * uc + nx6 * 0.10
                cyw = ca6[1] + uy6 * uc + ny6 * 0.10
                # 12 边形圆柱（棱柱）
                R6 = 0.24
                vs = []
                for k in range(12):
                    ang = 2 * math.pi * k / 12
                    px = cxw + math.cos(ang) * R6
                    py = cyw + math.sin(ang) * R6
                    vs.append([px, py, z0_6])
                for k in range(12):
                    ang = 2 * math.pi * k / 12
                    px = cxw + math.cos(ang) * R6
                    py = cyw + math.sin(ang) * R6
                    vs.append([px, py, z1_6])
                fs = []
                for k in range(12):
                    k2 = (k + 1) % 12
                    fs += [[k, k2, 12 + k2], [k, 12 + k2, 12 + k]]
                fs += [list(range(11, -1, -1)), list(range(12, 24))]
                EXTRA.append({"类型": "prism", "顶点": [[round(v, 3) for v in q] for q in vs],
                              "面": fs, "颜色": [240, 238, 232, 255]})
                # 柱头 + 柱础
                for zz, hh, ww in ((z1_6 - 0.10, 0.10, 0.62), (z0_6, 0.10, 0.60)):
                    EXTRA.append({"类型": "box", "中心": [round(cxw, 3), round(cyw, 3), round(zz + hh / 2, 3)],
                                  "尺寸": [round(ww, 3), round(ww, 3), round(hh, 3)],
                                  "偏航": round(math.atan2(uy6, ux6), 4), "颜色": [238, 236, 230, 255]})
                col_n += 1
                uc += 3.2
            print("Z06 门廊圆柱:", col_n, "根")

    # ================= Z06 首层：窗中梃 + 绿色海报 =================
    if z6r and len(z6r["多边形_m"]) >= 3:
        vv6b = list(z6r["多边形_m"])
        best6b = None
        for i in range(len(vv6b)):
            a, b = vv6b[i], vv6b[(i + 1) % len(vv6b)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if (b[0] - a[0]) > 0.7 * L and (best6b is None or L > best6b[0]):
                best6b = (L, a, b)
        if best6b:
            _, ca6, cb6 = best6b
            ux6 = (cb6[0] - ca6[0]) / best6b[0]
            uy6 = (cb6[1] - ca6[1]) / best6b[0]
            nx6, ny6 = uy6, -ux6
            if ny6 > 0:
                nx6, ny6 = -nx6, -ny6
            ang6b = math.atan2(uy6, ux6)
            def pt6(u, n, z):
                return (ca6[0] + ux6 * u + nx6 * n, ca6[1] + uy6 * u + ny6 * n, z)
            def bar6(u0, u1, n0, n1, z0, z1, col):
                cx, cy, _ = pt6((u0 + u1) / 2, (n0 + n1) / 2, (z0 + z1) / 2)
                m = trimesh.creation.box(extents=[abs(u1 - u0), abs(n1 - n0), max(0.01, z1 - z0)])
                if abs(ang6b) > 1e-6:
                    m.apply_transform(trimesh.transformations.rotation_matrix(ang6b, [0, 0, 1]))
                m.apply_translation([cx, cy, (z0 + z1) / 2])
                m.visual.face_colors = col
                meshes.append(m)
                EXTRA.append({"类型": "box", "中心": [round(cx, 3), round(cy, 3), round((z0 + z1) / 2, 3)],
                              "尺寸": [round(abs(u1 - u0), 3), round(abs(n1 - n0), 3), round(max(0.01, z1 - z0), 3)],
                              "偏航": round(ang6b, 4), "颜色": list(col)})
            # 窗中梃：每开间中心一根深色竖梃（读作“两扇窗”）
            uc = 3.0 + 1.6
            n_mull = 0
            while uc < best6b[0] - 1.0:
                bar6(uc - 0.035, uc + 0.035, 0.055, 0.11, 10.16, 11.64, [46, 40, 34, 255])
                n_mull += 1
                uc += 3.2
            # 绿色海报：挂在首层玻璃前的栏杆上（照片里那块“无事喝茶”）
            bar6(0.9, 3.5, 0.62, 0.70, 7.00, 8.30, [122, 178, 120, 255])
            bar6(1.15, 3.25, 0.70, 0.72, 7.95, 8.02, [246, 246, 242, 255])
            print("Z06 首层补充: 窗中梃", n_mull, "根 + 绿色海报")

    # ================= Z09 屋顶露台 + 玻璃围栏 =================
    z9 = next((q for q in zones["区块"] if q["id"] == "Z09"), None)
    if z9:
        def add_box(cx, cy, z0, z1, sx, sy, yaw, col):
            m = trimesh.creation.box(extents=[sx, sy, max(0.01, z1 - z0)])
            if abs(yaw) > 1e-6:
                m.apply_transform(trimesh.transformations.rotation_matrix(yaw, [0, 0, 1]))
            m.apply_translation([cx, cy, (z0 + z1) / 2])
            m.visual.face_colors = col
            meshes.append(m)
            EXTRA.append({"类型": "box", "中心": [round(cx, 3), round(cy, 3), round((z0 + z1) / 2, 3)],
                          "尺寸": [round(sx, 3), round(sy, 3), round(max(0.01, z1 - z0), 3)],
                          "偏航": round(yaw, 4), "颜色": list(col)})

        p9 = Polygon(z9["多边形_m"])
        if not p9.is_valid:
            p9 = p9.buffer(0)
        top = float(zmap.get("Z04", zmap.get("Z09"))) + FLOOR_H     # 9.30
        # 露台面层：与建筑轮廓同尺寸（按多边形棱柱，不用 bbox）
        ring = [(round(q[0], 3), round(q[1], 3)) for q in list(p9.exterior.coords)[:-1]]
        n = len(ring)
        zb, zt2 = top + 0.005, top + 0.105
        verts = [[q[0], q[1], zb] for q in ring] + [[q[0], q[1], zt2] for q in ring]
        faces = []
        for i in range(1, n - 1):
            faces.append([0, i + 1, i])
            faces.append([n, n + i, n + i + 1])
        for i in range(n):
            j = (i + 1) % n
            faces += [[i, j, n + j], [i, n + j, n + i]]
        tm = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
        tm.fix_normals()
        tm.visual.face_colors = [232, 228, 218, 255]
        meshes.append(tm)
        EXTRA.append({"类型": "prism", "顶点": [[round(float(v), 3) for v in q] for q in tm.vertices.tolist()],
                      "面": [list(map(int, f)) for f in tm.faces.tolist()], "颜色": [232, 228, 218, 255]})
        # 玻璃围栏（南/东/西三边，北边接 Z07 留空）
        glass = [198, 212, 216, 85]
        post = [120, 126, 132, 255]
        railc = [170, 176, 182, 255]
        cs = list(p9.exterior.coords)[:-1]
        maxy = max(q[1] for q in cs)
        for i in range(len(cs)):
            a, b = cs[i], cs[(i + 1) % len(cs)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 1.0:
                continue
            if abs((a[1] + b[1]) / 2 - maxy) < 1.2:
                continue                      # 北边不设栏（接 Z07）
            ux9, uy9 = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            yaw = math.atan2(uy9, ux9)
            n = max(1, int(L / 1.2))
            for k in range(n + 1):
                t = k / n
                px, py = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                add_box(px, py, top, top + 1.05, 0.05, 0.05, yaw, post)
            for k in range(n):
                t0, t1 = k / n, (k + 1) / n
                x0, y0 = a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0
                x1, y1 = a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1
                mx, my = (x0 + x1) / 2, (y0 + y1) / 2
                segL = L / n
                add_box(mx, my, top + 0.10, top + 1.00, segL - 0.06, 0.02, yaw, glass)
            add_box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, top + 1.02, top + 1.07,
                    L, 0.06, yaw, railc)
        # 露台板下白色封边（照片里 9.3 处有一圈白色厚封边）
        cs9 = list(p9.exterior.coords)[:-1]
        for i in range(len(cs9)):
            a, b = cs9[i], cs9[(i + 1) % len(cs9)]
            L9e = math.hypot(b[0] - a[0], b[1] - a[1])
            if L9e < 0.3:
                continue
            add_box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, top - 0.28, top + 0.02,
                    L9e + 0.06, 0.10, math.atan2(b[1] - a[1], b[0] - a[0]), [238, 236, 230, 255])

        # 注：Z04→Z09 屋面这道楼梯（S03+S04）由规格里的 楼梯构件 生成（花岗岩踏步 + 玻璃栏板 + 白墙），
        # 这里不再自己摆台阶——旧实现在 Z07 里，位置是错的。
        west = None
        for i in range(len(cs9)):
            a, b = cs9[i], cs9[(i + 1) % len(cs9)]
            if west is None or (a[0] + b[0]) < west[0]:
                west = ((a[0] + b[0]), a, b)
        _, wa, wb = west
        Lw9 = math.hypot(wb[0] - wa[0], wb[1] - wa[1])
        uxw, uyw = (wb[0] - wa[0]) / Lw9, (wb[1] - wa[1]) / Lw9
        nxw, nyw = -uyw, uxw                     # 朝西
        if nxw > 0:
            nxw, nyw = -nxw, -nyw
        zbase9 = float(zmap.get("Z04", 0))
        # Z09 西立面玻璃幕（与南面对齐：6.45–9.15，深色竖梃）
        nseg9w = 5
        for k in range(nseg9w):
            u0 = 0.5 + (Lw9 - 1.0) * k / nseg9w
            u1 = 0.5 + (Lw9 - 1.0) * (k + 1) / nseg9w
            um = (u0 + u1) / 2
            add_box(wa[0] + uxw * um + nxw * 0.06, wa[1] + uyw * um + nyw * 0.06,
                    zbase9 + 0.15, zbase9 + 2.85, (u1 - u0) - 0.10, 0.05,
                    math.atan2(uyw, uxw) + math.pi / 2, [116, 152, 172, 235])
            add_box(wa[0] + uxw * u0 + nxw * 0.05, wa[1] + uyw * u0 + nyw * 0.05,
                    zbase9 + 0.12, zbase9 + 2.90, 0.09, 0.10,
                    math.atan2(uyw, uxw) + math.pi / 2, [58, 56, 52, 255])
        add_box(wa[0] + uxw * (Lw9 / 2) + nxw * 0.06, wa[1] + uyw * (Lw9 / 2) + nyw * 0.06,
                zbase9 + 0.02, zbase9 + 0.16, Lw9 - 0.6, 0.14,
                math.atan2(uyw, uxw) + math.pi / 2, [238, 236, 230, 255])
        print("Z09 西侧: 白色封边 + 室外楼梯 + 西立面玻璃")

        # 楼梯北侧白墙改由 S03/S04 的「侧墙」生成（在规格里，随梯段走），这里不再摆一道挡墙

        print("Z09 露台: 面层 + 玻璃围栏完成")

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
    n_bal = 0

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
                # 竖向立杆：间距 ≤110 mm，只在临空侧（下方净空 > 0.6 m）
                gseg = ground_at(mid[0], mid[1])
                if zt - gseg > 0.6:
                    Lseg = math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y)
                    nb = max(1, int(Lseg / 0.11))
                    for q in range(nb):
                        tq = (q + 0.5) / nb
                        bx = pts[i - 1].x + (pt.x - pts[i - 1].x) * tq
                        by = pts[i - 1].y + (pt.y - pts[i - 1].y) * tq
                        bl = trimesh.creation.box(extents=[0.03, 0.03, 0.92])
                        bl.apply_translation([bx, by, zt + 0.06 + 0.46])
                        bl.visual.face_colors = rail_color
                        meshes.append(bl)
                        n_bal += 1
    print(f"平台围栏: {n_rail} 件（高 {RAIL_H} m）· 立杆 {n_bal} 根（≤110 mm）")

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
        wall_col = [176, 166, 146, 255]
        lines = getattr(seg, "geoms", [seg])
        n_wall = 0
        for ln in lines:
            if ln.is_empty or ln.length < 0.2:
                continue
            nstep = max(1, int(ln.length / 1.0))
            for i in range(nstep):
                q0 = ln.interpolate(i / nstep, normalized=True)
                q1 = ln.interpolate((i + 1) / nstep, normalized=True)
                L = q0.distance(q1)
                if L < 0.05:
                    continue
                mid = ((q0.x + q1.x) / 2, (q0.y + q1.y) / 2)
                gnd = ground_at(*mid)
                bot = min(gnd - 0.25, zt4 - 0.6)
                ang = math.atan2(q1.y - q0.y, q1.x - q0.x)
                h = zt4 + 0.02 - bot
                m = trimesh.creation.box(extents=[L, 0.30, h])
                m.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
                m.apply_translation([mid[0], mid[1], bot + h / 2])
                m.visual.face_colors = wall_col
                meshes.append(m)
                n_wall += 1
        print(f"南侧挡墙: {n_wall} 段（按地形取高）")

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

    for it in EXTRA:
        if "_P" in it:
            (c0x, c0y), (ux_, uy_), (nx_, ny_), n0_ = it["_P"]
            u_, z_, sz_ = it["_u"], it["_z"], it["_sz"]
            it["中心"] = [round(c0x + ux_ * u_ + nx_ * n0_, 3),
                          round(c0y + uy_ * u_ + ny_ * n0_, 3), round(float(z_), 3)]
            it["尺寸"] = [round(sz_, 3), round(sz_, 3), round(sz_, 3)]
            it["偏航"] = round(math.atan2(uy_, ux_), 4)
            for k in ("_u", "_z", "_sz", "_P"):
                it.pop(k, None)
    (OUT / "立面构件.json").write_text(
        json.dumps(EXTRA, ensure_ascii=False), encoding="utf-8")
    print(f"立面构件: {len(EXTRA)} 条 → out/立面构件.json")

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
