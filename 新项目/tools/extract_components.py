#!/usr/bin/env python3
"""GLB 构件级提取：颜色 → 楼板/梁/楼顶/墙/柱，墙洞 → 窗与门。

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/extract_components.py \
        <glb> 新项目/out/placement_final.json -o 新项目/out

颜色约定（用户 2026-12-03 确认）:
    [Color G03] 99,254,99    → 楼板
    [Color E03] 255,255,99   → 梁
    [Color J02] 203,151,254  → 楼顶
    [Color M03] 197,197,197  → 墙
    [Color M04] 148,148,148  → 墙（外墙壳）
    [Color B03] 254,138,99   → 柱
    墙面的洞口                  → 窗 / 门（直接落地为门）

开洞识别：把某个立面的竖直三角面按 0.1 m 栅格画到 (u, 高度) 平面，
补洞后求「填充区 − 墙体」= 空腔，即洞口；底标高 <0.35 m 判为门。
"""
from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage

ROLE = {
    "[Color G03]": "楼板", "[Color E03]": "梁", "[Color J02]": "楼顶",
    "[Color M03]": "墙", "[Color M04]": "墙", "[Color B03]": "柱",
}
RGBA = {
    "[Color G03]": "#63fe63", "[Color E03]": "#ffff63", "[Color J02]": "#cb97fe",
    "[Color M03]": "#c5c5c5", "[Color M04]": "#949494", "[Color B03]": "#fe8a63",
}
RES = 0.1          # 栅格 0.1 m
MIN_HOLE = 0.5     # 洞口最小面积 m²
DOOR_SILL = 0.35   # 底标高低于此值判为门


def load_meshes(glb):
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
        T = v[np.asarray(geo.faces)]
        out.append({"name": n, "mat": name, "T": T,
                    "lo": v.min(0), "hi": v.max(0)})
    return out


def face_normals(T):
    e1 = T[:, 1] - T[:, 0]
    e2 = T[:, 2] - T[:, 0]
    n = np.cross(e1, e2)
    L = np.linalg.norm(n, axis=1, keepdims=True)
    L[L == 0] = 1
    return n / L


def openings_on(T, ang, dirv, axis, offset_sign):
    """单侧立面的洞口：返回 [(u0, sill, w, h, area)]。"""
    nrm = face_normals(T)
    sel = np.abs(nrm @ dirv) > 0.85
    W = T[sel]
    if len(W) == 0:
        return [], None
    q = (W.mean(1) @ dirv)
    mid = (q.min() + q.max()) / 2
    W = W[q >= mid] if offset_sign > 0 else W[q < mid]
    if len(W) == 0:
        return [], None
    u = W @ axis
    v = W[:, :, 1]
    u0, v0 = u.min() - 0.2, v.min() - 0.2
    Wd = int((u.max() - u0) / RES) + 3
    Hd = int((v.max() - v0) / RES) + 3
    img = Image.new("L", (Wd, Hd), 0)
    d = ImageDraw.Draw(img)
    for i in range(len(W)):
        d.polygon([((u[i, j] - u0) / RES, (v[i, j] - v0) / RES) for j in range(3)], fill=255)
    a = np.array(img) > 0
    holes = ndimage.binary_fill_holes(a) & ~a
    lab, n = ndimage.label(holes)
    res = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        area = len(xs) * RES * RES
        if area < MIN_HOLE:
            continue
        res.append((round(float(xs.min() * RES + u0), 2), round(float(ys.min() * RES + v0), 2),
                    round(float((xs.max() - xs.min()) * RES), 2),
                    round(float((ys.max() - ys.min()) * RES), 2), round(float(area), 2)))
    return sorted(res, key=lambda z: z[0]), (u.min(), u.max(), v.max())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    meshes = load_meshes(args.glb)
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    bs = plan["建筑"]

    # ── GLB(x,z) → 落位图(x,y)：与 match_glb.py 同一套相似变换 ──
    PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
             ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]
    Pm = np.mean([p[0] for p in PAIRS], axis=0)
    Q = np.array([[p[1][0], -p[1][1]] for p in PAIRS])
    Pc = np.array([p[0] for p in PAIRS]) - Pm
    Qc = Q - Q.mean(0)
    U_, S_, Vt_ = np.linalg.svd(Qc.T @ Pc)
    R_ = U_ @ Vt_
    if np.linalg.det(R_) < 0:
        U_[:, -1] *= -1
        R_ = U_ @ Vt_
    sm = S_.sum() / (Pc ** 2).sum()
    t_ = Q.mean(0) - (Pc @ R_.T * sm).mean(0)

    def glb_to_plan(xz):
        q = np.array([xz[0], -xz[1]], float)
        return (q - t_) @ R_ / sm + Pm

    for b in bs:
        rect = b["外接矩形_m"]
        cx, cy = b["形心_局部"]
        ang = math.radians(rect[2])
        L, W = rect[0], rect[1]
        hit = []
        for m in meshes:
            c = (m["lo"] + m["hi"]) / 2
            px, py = glb_to_plan((c[0], c[2]))
            dx, dy = px - cx, py - cy
            u = dx * math.cos(ang) + dy * math.sin(ang)
            v = -dx * math.sin(ang) + dy * math.cos(ang)
            if abs(u) <= L / 2 + 8 and abs(v) <= W / 2 + 8:
                hit.append(m)
        b["_meshes"] = hit

    report = []
    for b in bs:
        ang = math.radians(b["外接矩形_m"][2]) if b.get("外接矩形_m") else 0.0
        U = np.array([math.cos(ang), 0, math.sin(ang)])
        N = np.array([-math.sin(ang), 0, math.cos(ang)])
        comp = Counter()
        for m in b["_meshes"]:
            comp[ROLE.get(m["mat"], m["mat"])] += 1
        facades = []
        for fname, dirv, axis in [("长边A", N, U), ("长边B", -N, U),
                                  ("短边A", U, N), ("短边B", -U, N)]:
            for side in (1, -1):
                for m in b["_meshes"]:
                    if ROLE.get(m["mat"]) != "墙":
                        continue
                    ops, ext = openings_on(m["T"], ang, dirv, axis, side)
                    if ops:
                        doors = [o for o in ops if o[1] < DOOR_SILL]
                        wins = [o for o in ops if o[1] >= DOOR_SILL]
                        facades.append({"立面": f"{('正' if side>0 else '反')}{fname}",
                                        "轴距": None, "洞口": ops,
                                        "门": len(doors), "窗": len(wins)})
        # 去重：同一立面可能被多个网格重复检出
        seen = set(); uniq = []
        for f in facades:
            k = (f["立面"], round(f["洞口"][0][0], 1) if f["洞口"] else 0, len(f["洞口"]))
            if k in seen:
                continue
            seen.add(k)
            uniq.append(f)
        report.append({"编号": b["编号"], "尺寸_m": b["外接矩形_m"], "构件": dict(comp),
                       "墙面": uniq})
        for m in b.pop("_meshes", []):
            pass

    tot = Counter()
    for r in report:
        for f in r["墙面"]:
            tot["门"] += f["门"]; tot["窗"] += f["窗"]
    print(f"构件统计（网格数）与洞口（去重后）：")
    for r in report:
        n_door = sum(f["门"] for f in r["墙面"]); n_win = sum(f["窗"] for f in r["墙面"])
        print(f"  {r['编号']:4s} {str(r['尺寸_m'][:2]):16s} {r['构件']}  窗{n_win} 门{n_door}")
    print(f"\n合计 窗 {tot['窗']} / 门 {tot['门']}")
    (out / "components.json").write_text(
        json.dumps({"颜色约定": ROLE, "建筑": report}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {out / 'components.json'}")


if __name__ == "__main__":
    main()
