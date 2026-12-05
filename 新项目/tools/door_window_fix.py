#!/usr/bin/env python3
"""门窗定位修复版：只用落位图平面坐标 + 3D 法向投平面，不混坐标。

和 docs/PROJECT.md 第 47–50 节记录的四次失败划清界限：
  1. 取墙材质（M03/M04）三角面；
  2. 3D 法向投到平面：n_plan = (nx, −nz)
     （竖直墙投到平面后三点共线、cross=0，平面三角形求法向永远得 0）；
  3. 按立面方向筛面：n_plan·dirv > 0.85，再用「到该立面线的距离 < 1.5 m」定位皮；
  4. 投影到 (s, Y)：s = (P−c)·axis，Y = 模型 Y（GLB 的 Y 就是标高）；
  5. shapely 精确并集 → 内环 = 洞口；
  6. s 就是建筑局部坐标（c = placement_final 的形心_局部），
     再挂到 构件清单.json 里该立面的墙跨上。

数据源：
  aligned  = out/model_aligned_mat.glb（首选；2026-12-04 已按 radius=0.8 + 节点级归属
             重导，B02 墙 4128 面全在）
  original = 原始 GLB + align_report.csv 的逐栋缩放/偏移，工具内自己搬正；
             给对齐版缺墙的栋兜底
  auto（默认）= 先用 aligned，某栋一个合格洞都出不来时自动回退 original

输出：新项目/out/门窗表_修.csv（不覆盖 门窗表_几何.csv）
用法：
    .venv/bin/python 新项目/tools/door_window_fix.py                 # B02+B03+B08
    .venv/bin/python 新项目/tools/door_window_fix.py --buildings B02   # 只做 B02
    .venv/bin/python 新项目/tools/door_window_fix.py --source original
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

HERE = Path(__file__).resolve().parent.parent          # 新项目/
WALL_MATS = ("[Color M03]", "[Color M04]")
DOOR_SILL = 0.35
MIN_W, MAX_W = 0.4, 6.0
MIN_H, MAX_H = 0.6, 4.0
NORMAL_DOT = 0.85
PLANE_TOL = 1.5
DEDUP_S, DEDUP_Z = 0.50, 0.50

# align_buildings.py 用的四个控制点：(落位形心, 模型平面点)
PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]


# ────────────────────────────── 几何工具 ──────────────────────────────
def plan_of(V: np.ndarray) -> np.ndarray:
    """GLB 顶点 (x, y, z) → 落位图平面 (x, −z)。"""
    return np.column_stack([V[:, 0], -V[:, 2]])


def wall_tris(scene: trimesh.Scene, code: str,
              poly: np.ndarray | None = None) -> tuple[np.ndarray, list[str]]:
    """取某栋的墙材质三角面。

    判据 = 组名前缀属于该栋 **或** 平面中心落在该栋轮廓内（radius=0.8）。
    后者把贴着轮廓线、却被分给邻栋的外墙三角面收回来
    （典型：B02 东端短墙跑到 B16 组里）。
    """
    from matplotlib.path import Path as MPath
    path = MPath(np.asarray(poly, float)) if poly is not None else None
    tris, src = [], []
    for name, g in scene.geometry.items():
        mat = getattr(getattr(g.visual, "material", None), "name", "") if g.visual else ""
        if mat not in WALL_MATS:
            continue
        V = np.asarray(g.vertices, float)
        F = np.asarray(g.faces)
        if len(F) == 0:
            continue
        T = V[F]
        keep = np.full(len(F), name.startswith(code + "_"))
        if path is not None:
            cen = T.mean(1)
            P = np.column_stack([cen[:, 0], -cen[:, 2]])
            keep |= path.contains_points(P, radius=0.8)
        if keep.any():
            tris.append(T[keep])
            src += [name] * int(keep.sum())
    if not tris:
        return np.zeros((0, 3, 3)), []
    return np.concatenate(tris), src


def plan_normals(T: np.ndarray) -> np.ndarray:
    """3D 三角面法向的平面投影 (nx, −nz) 并归一化。"""
    n3 = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    ln = np.linalg.norm(n3, axis=1)
    ln[ln == 0] = 1.0
    n3 = n3 / ln[:, None]
    nf = np.column_stack([n3[:, 0], -n3[:, 2]])
    ln2 = np.linalg.norm(nf, axis=1)
    ln2[ln2 == 0] = 1.0
    return nf / ln2[:, None]


def frame_of(b: dict) -> dict:
    L, W, ang = (float(x) for x in b["外接矩形_m"])
    a = math.radians(ang)
    return {
        "c": np.array(b["形心_局部"], float),
        "L": L, "W": W, "ang": a,
        "U2": np.array([math.cos(a), math.sin(a)]),
        "N2": np.array([-math.sin(a), math.cos(a)]),
    }


def facade_defs(fr: dict) -> list[dict]:
    """四个立面：长边沿 U2 展开、短边沿 N2 展开。"""
    return [
        {"立面": "长边A", "dir": fr["N2"], "axis": fr["U2"], "half": fr["W"] / 2,
         "slim": fr["L"] / 2},
        {"立面": "长边B", "dir": -fr["N2"], "axis": fr["U2"], "half": fr["W"] / 2,
         "slim": fr["L"] / 2},
        {"立面": "短边A", "dir": fr["U2"], "axis": fr["N2"], "half": fr["L"] / 2,
         "slim": fr["W"] / 2},
        {"立面": "短边B", "dir": -fr["U2"], "axis": fr["N2"], "half": fr["L"] / 2,
         "slim": fr["W"] / 2},
    ]


def select_skin(P2: np.ndarray, NF: np.ndarray, c: np.ndarray,
                dirv: np.ndarray, half: float) -> tuple[np.ndarray, str]:
    """筛出一个立面的外皮三角面。

    主判据：平面法向朝外（dot>0.85）+ 到名义立面线距离 <1.5 m。
    模型有残余转角，名义线太苛刻时退化为「该方向最外侧的一簇面」。
    """
    dot = NF @ dirv
    d = (P2 - c) @ dirv
    base = (dot > NORMAL_DOT) & (np.abs(d - half) < PLANE_TOL)
    if base.sum() >= 8:
        return base, "nominal"

    cand = dot > NORMAL_DOT
    if cand.sum() < 8:
        return base, "none"
    outer = np.percentile(d[cand], 97)
    alt = cand & (np.abs(d - outer) < PLANE_TOL)
    if alt.sum() >= 6:
        return alt, f"outer({outer:.1f})"
    return base, "thin"


def union_holes(Tsel: np.ndarray, Psel: np.ndarray, c: np.ndarray,
                axis: np.ndarray) -> tuple[int, list[dict]]:
    """(s,Y) 平面里做并集，返回 (并集部件数, 内环列表)。"""
    polys = []
    for k in range(len(Tsel)):
        s = (Psel[k] - c) @ axis
        y = Tsel[k, :, 1]
        pl = ShPoly([(float(s[0]), float(y[0])),
                     (float(s[1]), float(y[1])),
                     (float(s[2]), float(y[2]))])
        if not pl.is_valid:
            pl = pl.buffer(0)
        if pl.area > 1e-9:
            polys.append(pl)
    if not polys:
        return 0, []
    uni = unary_union(polys)
    if uni.geom_type == "MultiPolygon":
        parts = list(uni.geoms)
    elif uni.geom_type == "Polygon":
        parts = [uni]
    else:
        return 0, []
    holes = []
    for part in parts:
        for ring in part.interiors:
            pl = ShPoly(ring)
            x0, y0, x1, y1 = pl.bounds
            # 拱顶判定：顶边带（最高 3 cm）明显窄于洞口宽 → 拱；矩形顶边是整宽
            coords = np.asarray(ring.coords, float)
            band = coords[:, 1] >= y1 - 0.03
            us = coords[band, 0]
            span = float(us.max() - us.min()) if len(us) else 0.0
            w = max(float(x1 - x0), 1e-9)
            arch = bool(0.15 < span < 0.85 * w)
            holes.append({"s0": float(x0), "s1": float(x1),
                          "sill": float(y0), "top": float(y1),
                          "ring_n": len(ring.coords), "arch": arch})
    return len(parts), holes


def dedup(holes: list[dict]) -> list[dict]:
    """同一洞口可能同时来自外皮/内皮（残余偏移），按中心+sill 合并。"""
    out: list[dict] = []
    for h in sorted(holes, key=lambda q: (q["sill"], q["s0"])):
        cs = (h["s0"] + h["s1"]) / 2
        dup = False
        for q in out:
            qs = (q["s0"] + q["s1"]) / 2
            if abs(cs - qs) < DEDUP_S and abs(h["sill"] - q["sill"]) < DEDUP_Z:
                if (h["s1"] - h["s0"]) * (h["top"] - h["sill"]) > \
                   (q["s1"] - q["s0"]) * (q["top"] - q["sill"]):
                    q.update(h)
                dup = True
                break
        if not dup:
            out.append(dict(h))
    return out


def ground_gap(Tsel: np.ndarray, Psel: np.ndarray, c: np.ndarray,
               axis: np.ndarray, res: float = 0.04) -> list[dict]:
    """找贴地开口（门）：外皮在 (s,Y) 上的最低覆盖高度 >0.4 m 的连续段。

    内环法只能找“被墙包住”的洞；门开在地坪线上，是外轮廓的凹口，
    所以单独做一遍底部扫描。返回模型坐标系的 {s0,s1,head}。
    """
    if len(Tsel) == 0:
        return []
    s_all = np.concatenate([(Psel[k] - c) @ axis for k in range(len(Tsel))])
    y_all = Tsel[:, :, 1].reshape(-1)
    smin, smax = float(s_all.min()) - 0.2, float(s_all.max()) + 0.2
    ymin, ymax = min(0.0, float(y_all.min())), float(y_all.max()) + 0.1
    xs = np.arange(smin, smax, res)
    ys = np.arange(ymin, ymax, res)
    if len(xs) < 3 or len(ys) < 3:
        return []
    cover = np.zeros((len(ys), len(xs)), bool)
    for k in range(len(Tsel)):
        s = (Psel[k] - c) @ axis
        y = Tsel[k, :, 1]
        i0 = max(0, int((s.min() - smin) // res))
        i1 = min(len(xs), int((s.max() - smin) // res) + 2)
        j0 = max(0, int((y.min() - ymin) // res))
        j1 = min(len(ys), int((y.max() - ymin) // res) + 2)
        if i1 <= i0 or j1 <= j0:
            continue
        X, Y = np.meshgrid(xs[i0:i1], ys[j0:j1])
        den = (s[1] - s[0]) * (y[2] - y[0]) - (s[2] - s[0]) * (y[1] - y[0])
        if abs(den) < 1e-12:
            continue
        w0 = ((s[1] - X) * (y[2] - Y) - (s[2] - X) * (y[1] - Y)) / den
        w1 = ((s[2] - X) * (y[0] - Y) - (s[0] - X) * (y[2] - Y)) / den
        w2 = 1 - w0 - w1
        ins = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
        cover[j0:j1, i0:i1] |= ins
    min_y = np.full(len(xs), np.inf)
    for i in range(len(xs)):
        col = np.nonzero(cover[:, i])[0]
        if len(col):
            min_y[i] = ys[col[0]]
    open_col = np.isfinite(min_y) & (min_y > 0.4)
    runs: list[tuple[int, int]] = []
    st = None
    for i, g in enumerate(open_col):
        if g and st is None:
            st = i
        if not g and st is not None:
            runs.append((st, i - 1))
            st = None
    if st is not None:
        runs.append((st, len(open_col) - 1))
    out = []
    for a, b in runs:
        w = xs[b] - xs[a]
        if not (0.4 <= w <= 6.0):
            continue
        head = float(np.median(min_y[a:b + 1]))
        if not (0.6 <= head <= 4.0):
            continue
        out.append({"s0": float(xs[a]), "s1": float(xs[b]), "head": head})
    return out


def attach_wall(hole: dict, facade: str, walls: list[dict]) -> tuple[str, str]:
    """把洞口挂到 构件清单 的墙跨上（同立面、跨覆盖、标高相交）。"""
    s_mid = (hole["s0"] + hole["s1"]) / 2
    best, best_d = None, 1e9
    span_hit = None
    for w in walls:
        if w.get("立面") != facade:
            continue
        a, b = w["跨"]
        lo, hi = min(a, b), max(a, b)
        if lo - 0.3 <= s_mid <= hi + 0.3:
            z0, z1 = w.get("标高_m", [0, 0])
            zlo, zhi = min(z0, z1), max(z0, z1)
            # 洞口必须落在墙高带内（下缘允许 0.5 施工余量，上缘 0.35）
            if (min(hole["top"], zhi) > max(hole["sill"], zlo)
                    and hole["sill"] >= zlo - 0.5
                    and hole["top"] <= zhi + 0.35):
                return w["id"], "包含"
            if span_hit is None:
                span_hit = w["id"]
        dist = 0.0 if lo <= s_mid <= hi else min(abs(s_mid - lo), abs(s_mid - hi))
        if dist < best_d:
            best, best_d = w, dist
    if span_hit is not None:
        return span_hit, "跨内-标高不符"
    if best is None:
        return "", "未挂墙"
    return best["id"], "邻近(%.2fm)" % best_d


def cluster_1d(vals: np.ndarray, tol: float = 0.2) -> list[float]:
    vals = np.sort(np.asarray(vals, float))
    out: list[list[float]] = []
    for x in vals:
        if not out or abs(x - out[-1][-1]) > tol:
            out.append([x])
        else:
            out[-1].append(x)
    return [float(np.mean(q)) for q in out if len(q) >= 2]


def column_fit(scene: trimesh.Scene, code: str, fr: dict, facade: dict,
               walls: list[dict]) -> tuple[float, float, int, float]:
    """模型柱网 → 构件清单柱网 的一维映射 (a, b)：comp = a*model + b。

    对齐模型与构件清单来自两条变换链，残余偏移约 0.6 m、缩放差约 0.5%；
    窗是按模型坐标提取的，必须映射到构件清单的跨坐标系才和墙/柱对得上。
    """
    is_long = facade["立面"].startswith("长")
    line = facade["half"] if facade["立面"].endswith("A") else -facade["half"]
    us, vs = [], []
    for name, g in scene.geometry.items():
        if not name.startswith(code + "_"):
            continue
        mat = getattr(getattr(g.visual, "material", None), "name", "") if g.visual else ""
        if mat != "[Color B03]":
            continue
        V = np.asarray(g.vertices, float)
        F = np.asarray(g.faces)
        if len(F) == 0:
            continue
        cen = V[F].mean(1)
        P = np.column_stack([cen[:, 0], -cen[:, 2]])
        u = (P - fr["c"]) @ fr["U2"]
        v = (P - fr["c"]) @ fr["N2"]
        perp = v if is_long else u
        m = np.abs(perp - line) < 1.2
        if m.any():
            us.append(u[m])
            vs.append(v[m])
    if not us:
        return 1.0, 0.0, 0, 0.0
    model = np.array(cluster_1d(np.concatenate(us) if is_long else np.concatenate(vs)))
    comp = []
    for w in walls:
        perp = w["v"] if is_long else w["u"]
        if abs(perp - line) < 1.2:
            comp.append(w["u"] if is_long else w["v"])
    comp = np.array(sorted(comp))
    if len(model) < 2 or len(comp) < 2:
        return 1.0, 0.0, 0, 0.0
    pairs = []
    for x in model:
        j = int(np.argmin(np.abs(comp - x)))
        if abs(comp[j] - x) < 1.0:
            pairs.append((x, comp[j]))
    if len(pairs) < 2:
        return 1.0, 0.0, 0, 0.0
    pairs = np.array(pairs)
    A = np.polyfit(pairs[:, 0], pairs[:, 1], 1)
    resid = float(np.std(pairs[:, 1] - np.polyval(A, pairs[:, 0])))
    if resid > 0.08:
        return 1.0, 0.0, 0, resid
    return float(A[0]), float(A[1]), len(pairs), resid


def similarity_map():
    """GLB 平面 (x, z) → 落位图 (x, y) 的全局相似变换（含 z 镜像）。"""
    pm = np.mean([p[0] for p in PAIRS], axis=0)
    q = np.array([[p[1][0], -p[1][1]] for p in PAIRS])
    pc = np.array([p[0] for p in PAIRS]) - pm
    qc = q - q.mean(0)
    u, sv, vt = np.linalg.svd(qc.T @ pc)
    r = u @ vt
    if np.linalg.det(r) < 0:
        u[:, -1] *= -1
        r = u @ vt
    sc = sv.sum() / (pc ** 2).sum()
    t = q.mean(0) - (pc @ r.T * sc).mean(0)
    return lambda xz: (np.array([xz[0], -xz[1]], float) - t) @ r / sc + pm


def original_building_walls(scene: trimesh.Scene, bb: dict,
                            scale: float, offset: np.ndarray) -> np.ndarray:
    """从原始 GLB 取该栋墙三角面，用 align_report 的逐栋缩放/偏移搬到落位坐标系。"""
    L, W, ang = (float(x) for x in bb["外接矩形_m"])
    c = np.array(bb["形心_局部"], float)
    a = math.radians(ang)
    u2 = np.array([math.cos(a), math.sin(a)])
    n2 = np.array([-math.sin(a), math.cos(a)])
    fmap = similarity_map()
    cg = c + np.asarray(offset, float)
    out = []
    for n in scene.graph.nodes:
        if n == "world":
            continue
        try:
            tr, g = scene.graph[n]
        except Exception:  # noqa: BLE001
            continue
        if g is None:
            continue
        geo = scene.geometry[g]
        mat = getattr(getattr(geo.visual, "material", None), "name", "") if geo.visual else ""
        if mat not in WALL_MATS or len(geo.faces) == 0:
            continue
        V = trimesh.transform_points(np.asarray(geo.vertices, float), tr)
        F = np.asarray(geo.faces)
        T = V[F]
        cen = T.mean(1)
        P = np.array([fmap((q[0], q[2])) for q in cen])
        keep = (np.abs((P - c) @ u2) <= L / 2 + 2.0) & (np.abs((P - c) @ n2) <= W / 2 + 2.0)
        if not keep.any():
            continue
        Tk = T[keep]
        Vk = Tk.reshape(-1, 3)
        Pk = np.array([fmap((q[0], q[2])) for q in Vk])
        Q = (Pk - cg) * scale + c
        T2 = Tk.copy()
        T2[:, :, 0] = Q[:, 0].reshape(-1, 3)
        T2[:, :, 2] = -Q[:, 1].reshape(-1, 3)
        out.append(T2)
    if not out:
        return np.zeros((0, 3, 3))
    return np.concatenate(out)


# ────────────────────────────── 单栋提取 ──────────────────────────────
def extract_building(T: np.ndarray, code: str, fr: dict, walls: list[dict],
                     source_label: str, fits: dict | None = None,
                     door_ann: dict | None = None
                     ) -> tuple[list[dict], list[tuple], int, int]:
    """对一栋的墙三角面逐立面做 筛面 → 并集 → 内环 → 挂墙。"""
    cen = T.mean(1)
    P2 = plan_of(cen)
    PV2 = np.column_stack([T[:, :, 0].reshape(-1),
                           -T[:, :, 2].reshape(-1)]).reshape(-1, 3, 2)
    NF = plan_normals(T)
    rows: list[dict] = []
    stats: list[tuple] = []
    n_sel_total = 0
    for fac in facade_defs(fr):
        a_fit, b_fit, n_fit, resid = (fits or {}).get(fac["立面"], (1.0, 0.0, 0, 0.0))
        mask, note = select_skin(P2, NF, fr["c"], fac["dir"], fac["half"])
        n_sel = int(mask.sum())
        n_sel_total += n_sel
        if n_sel == 0:
            stats.append((fac["立面"], 0, 0, 0, 0, "无墙面"))
            continue
        parts, holes = union_holes(T[mask], PV2[mask], fr["c"], fac["axis"])
        holes = dedup(holes)
        good = []
        for h in holes:
            w, hh = h["s1"] - h["s0"], h["top"] - h["sill"]
            if not (MIN_W <= w <= MAX_W and MIN_H <= hh <= MAX_H):
                continue
            # 模型坐标 → 构件清单跨坐标（柱网对齐修正）
            mid = a_fit * (h["s0"] + h["s1"]) / 2 + b_fit
            h["s0"] = mid - w / 2
            h["s1"] = mid + w / 2
            if not (-fac["slim"] - 0.2 <= mid <= fac["slim"] + 0.2):
                continue
            typ = "门" if h["sill"] < DOOR_SILL else "窗"
            wid, how = attach_wall(h, fac["立面"], walls)
            # 硬门槛：挂不上墙（跨内但标高不符 / 未挂墙）的洞口不写进表
            if how.startswith("跨内-标高不符") or how.startswith("未挂墙"):
                continue
            good.append({**h, "w": w, "h": hh, "typ": typ, "wall": wid, "how": how})
        # 人工标注的门：在内环里找不到（门贴地坪），单独从底部开口量
        ndoor = 0
        ann = [w for w in (door_ann or {}).get(code, {}).get(fac["立面"], [])]
        if ann:
            gaps = ground_gap(T[mask], PV2[mask], fr["c"], fac["axis"])
            by_id = {w["id"]: w for w in walls}
            for wid in ann:
                w = by_id.get(wid)
                if w is None:
                    continue
                lo, hi = sorted(w["跨"])
                m0 = (lo - b_fit) / a_fit
                m1 = (hi - b_fit) / a_fit
                cand = [g for g in gaps if g["s0"] >= m0 - 0.45 and g["s1"] <= m1 + 0.45]
                if not cand:
                    continue
                g = max(cand, key=lambda q: q["s1"] - q["s0"])
                gs0, gs1 = max(g["s0"], m0), min(g["s1"], m1)
                if gs1 - gs0 < 0.4:
                    continue
                cs0, cs1 = a_fit * gs0 + b_fit, a_fit * gs1 + b_fit
                mid = (cs0 + cs1) / 2
                if any(abs(mid - (h["s0"] + h["s1"]) / 2) < 0.6 and h["sill"] < 0.5
                       for h in good):
                    continue
                good.append({"s0": cs0, "s1": cs1, "sill": 0.0, "top": g["head"],
                             "w": cs1 - cs0, "h": g["head"], "typ": "门",
                             "wall": wid, "how": "包含", "ring_n": 0,
                             "arch": False})
                ndoor += 1
            if ndoor:
                note = f"{note} 门{ndoor}"
        stats.append((fac["立面"], n_sel, parts, len(holes), len(good), note))
        for h in good:
            rows.append({
                "建筑": code, "立面": fac["立面"], "类型": h["typ"],
                "洞口形式": "拱顶" if h.get("arch") else "矩形",
                "过梁": "无" if h["typ"] == "门" else "有",
                "宽_m": round(h["w"], 2), "高_m": round(h["h"], 2),
                "底标高_m": round(h["sill"], 2), "顶标高_m": round(h["top"], 2),
                "沿立面位置_m": round((h["s0"] + h["s1"]) / 2, 2),
                "面积_m2": round(h["w"] * h["h"], 2),
                "跨数": 1, "墙编号": h["wall"], "挂靠方式": h["how"],
                "来源": source_label,
            })
    return rows, stats, n_sel_total, len(rows)


# ────────────────────────────── 主流程 ──────────────────────────────
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--glb", default=str(HERE / "out/model_aligned_mat.glb"))
    ap.add_argument("--source", choices=("auto", "aligned", "original"), default="auto")
    ap.add_argument("--source-glb",
                    default=str(HERE / "图纸/glb/Martins Island楼间关系 (2).glb"))
    ap.add_argument("--align-report", default=str(HERE / "out/align_report.csv"))
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单.json"))
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--buildings", default="B02,B03,B08", help="逗号分隔，如 B02 或 B02,B03,B08")
    ap.add_argument("--out", default="门窗表_修.csv")
    ap.add_argument("--door-annotations",
                    default=str(HERE / "out/门窗人工标注.json"))
    args = ap.parse_args()

    outdir = Path(args.outdir)
    scene = trimesh.load(args.glb, force="scene")
    orig = None
    report: dict[str, tuple[float, np.ndarray]] = {}
    rp = Path(args.align_report)
    if args.source in ("auto", "original") and rp.exists():
        with rp.open(encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                report[row["建筑"]] = (float(row["缩放"]),
                                       np.array(json.loads(row["形心偏移_m"]), float))
    if args.source == "original" or (args.source == "auto" and report):
        orig = trimesh.load(args.source_glb, force="scene")
    door_ann = {}
    type_override: dict[str, str] = {}
    width_adj: dict[str, float] = {}
    dpath = Path(args.door_annotations)
    if dpath.exists():
        ann = json.loads(dpath.read_text(encoding="utf-8"))
        door_ann = ann.get("门", {})
        type_override = ann.get("类型覆盖", {})
        width_adj = ann.get("宽度调整", {})
    placement = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    comps = json.loads(Path(args.components).read_text(encoding="utf-8"))
    by_code = {b["编号"]: b for b in placement["建筑"]}
    codes = [c.strip() for c in args.buildings.split(",") if c.strip()]

    rows: list[dict] = []
    print(f"模型：{args.glb}")
    print(f"数据源：{args.source}")
    print(f"{'建筑':<5}{'立面':<6}{'选中面数':>8}{'并集部件':>8}{'内环数':>7}"
          f"{'去重后':>7}{'合格洞口':>8}   说明")
    for code in codes:
        if code not in by_code or code not in comps:
            print(f"  !! {code} 不在落位图/构件清单里，跳过")
            continue
        fr = frame_of(by_code[code])
        walls = comps[code].get("墙", [])
        cols = comps[code].get("柱", [])
        fits = {fac["立面"]: column_fit(scene, code, fr, fac, cols)
                for fac in facade_defs(fr)}
        rows_b: list[dict] = []
        stats: list[tuple] = []
        used = ""

        if args.source in ("auto", "aligned"):
            T, _src = wall_tris(scene, code, by_code[code].get("轮廓_局部"))
            if len(T):
                rows_b, stats, _sel, _q = extract_building(
                    T, code, fr, walls, "对齐模型 3D法向→平面 + 并集内环", fits, door_ann)
                used = "aligned"
            if args.source == "auto" and not rows_b and orig is not None and code in report:
                T2 = original_building_walls(orig, by_code[code], *report[code])
                if len(T2):
                    rows_b, stats, _sel, _q = extract_building(
                        T2, code, fr, walls, "原始模型逐栋对齐 3D法向→平面 + 并集内环", fits, door_ann)
                    used = "original"
        else:
            if orig is not None and code in report:
                T2 = original_building_walls(orig, by_code[code], *report[code])
                if len(T2):
                    rows_b, stats, _sel, _q = extract_building(
                        T2, code, fr, walls, "原始模型逐栋对齐 3D法向→平面 + 并集内环", fits, door_ann)
                    used = "original"
        if used:
            print(f"  ── {code}（{used}）")
        for st in stats:
            fname, n_sel, parts, nh, ng, note = st
            a_fit, b_fit, n_fit, resid = fits.get(fname, (1.0, 0.0, 0, 0.0))
            fix = (f"  柱网→构件清单 a={a_fit:.4f} b={b_fit:+.2f} n={n_fit}"
                   if n_fit else "  柱网未修正")
            print(f"{code:<5}{fname:<6}{n_sel:>8}{parts:>8}{nh:>7}{nh:>7}{ng:>8}   {note}{fix}")
        rows += rows_b

    if not rows:
        print("\n没有合格洞口，未写文件。")
        return

    # 统一门窗编号：按 建筑 → 立面 → 层 → 位置 排序，B02-MC001 起
    forder = {"长边A": 0, "长边B": 1, "短边A": 2, "短边B": 3}
    rows.sort(key=lambda r: (r["建筑"], r["类型"] == "门",
                             forder.get(r["立面"], 9),
                             r["底标高_m"], r["沿立面位置_m"]))
    seq: dict[str, int] = {}
    for r in rows:
        seq[r["建筑"]] = seq.get(r["建筑"], 0) + 1
        r["洞口编号"] = f"{r['建筑']}-MC{seq[r['建筑']]:03d}"

    # 人工类型覆盖 / 宽度调整（按洞口编号，出表前套用）
    for r in rows:
        t = type_override.get(r["洞口编号"])
        if t:
            r["类型"] = t
            r["过梁"] = "无" if t == "门" else "有"
        d = width_adj.get(r["洞口编号"])
        if d:
            w = round(float(r["宽_m"]) + float(d), 2)
            r["宽_m"] = w
            r["面积_m2"] = round(w * float(r["高_m"]), 2)

    cols = ["建筑", "洞口编号", "立面", "类型", "洞口形式", "过梁", "宽_m", "高_m",
            "底标高_m", "顶标高_m", "沿立面位置_m", "面积_m2", "跨数", "墙编号",
            "挂靠方式", "来源"]
    path = outdir / args.out
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)

    print("\n汇总")
    cw = Counter((r["建筑"], r["类型"]) for r in rows)
    for code in codes:
        if code not in by_code:
            continue
        nw, nd = cw.get((code, "窗"), 0), cw.get((code, "门"), 0)
        ss = [r["沿立面位置_m"] for r in rows if r["建筑"] == code]
        rng = f"{min(ss):.1f} ~ {max(ss):.1f}" if ss else "-"
        print(f"  {code}: 窗 {nw} / 门 {nd}   位置范围 {rng}")

    # B02 对照（旧验收表的 13~15/7~9 已被完整模型推翻，仅留档，不参与写表）
    if any(r["建筑"] == "B02" for r in rows):
        print("\nB02 对照（旧表 13~15/7~9 仅留档，不作验收）")
        print(f"  {'立面':<6}{'实际':>5}{'旧表':>10}{'位置范围':>20}{'越界':>6}")
        expect = {"长边A": "旧13~15", "长边B": "旧13~15",
                  "短边A": "旧7~9", "短边B": "旧7~9"}
        for f in ("长边A", "长边B", "短边A", "短边B"):
            ss = [float(r["沿立面位置_m"]) for r in rows
                  if r["建筑"] == "B02" and r["立面"] == f]
            rng = f"{min(ss):.1f} ~ {max(ss):.1f}" if ss else "-"
            lim = 56.3 if f.startswith("长") else 5.5
            out = sum(1 for x in ss if abs(x) > lim + 0.2)
            print(f"  {f:<6}{len(ss):>5}{expect[f]:>10}{rng:>20}{out:>6}")
    print(f"\n→ {path}  ({len(rows)} 行)")


if __name__ == "__main__":
    main()
