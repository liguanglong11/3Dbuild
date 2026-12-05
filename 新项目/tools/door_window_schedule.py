#!/usr/bin/env python3
"""门窗表：GLB 墙面开洞 → 逐立面洞口清单（去重后可直接下料）。

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/door_window_schedule.py \
        <glb> 新项目/out/placement_final.json -o 新项目/out

规则（用户确认）:
    楼板=[Color G03] 梁=[Color E03] 楼顶=[Color J02] 墙=[Color M03]/[Color M04] 柱=[Color B03]
    墙洞底标高 <0.35 m → 门，否则窗。

去重:
    同一洞口会被 M03 / M04 两套墙壳重复检出 → 按 (立面, 沿立面位置, 底标高, 宽, 高)
    在 0.3 m 容差内合并成一条。
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage

ROLE = {"[Color G03]": "楼板", "[Color E03]": "梁", "[Color J02]": "楼顶",
        "[Color M03]": "墙", "[Color M04]": "墙", "[Color B03]": "柱"}
RES, MIN_HOLE, DOOR_SILL, TOL = 0.1, 0.3, 0.35, 0.3

PAIRS = [((98.04, 53.67), (61.3, 1.3)), ((92.31, 74.07), (56.0, -19.2)),
         ((70.96, 132.13), (33.3, -76.9)), ((128.79, 113.87), (91.2, -58.6))]


def load(glb):
    sc = trimesh.load(glb, force="scene")
    ms = []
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
        ms.append({"name": n, "mat": name, "T": v[np.asarray(geo.faces)],
                   "lo": v.min(0), "hi": v.max(0)})
    return ms


def transform():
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


def normals(T):
    e1 = T[:, 1] - T[:, 0]
    e2 = T[:, 2] - T[:, 0]
    n = np.cross(e1, e2)
    L = np.linalg.norm(n, axis=1, keepdims=True)
    L[L == 0] = 1
    return n / L


def openings(T, dirv, axis, side):
    # 用**带符号**点积：dirv 只取朝向该方向的那面墙，避免正反两次重复
    nrm = normals(T)
    W = T[nrm @ dirv > 0.85]
    if len(W) == 0:
        return []
    u = W @ axis
    v = W[:, :, 1]
    u0, v0 = float(u.min()) - 0.2, float(v.min()) - 0.2
    Wd, Hd = int((u.max() - u0) / RES) + 3, int((v.max() - v0) / RES) + 3
    img = Image.new("L", (Wd, Hd), 0)
    d = ImageDraw.Draw(img)
    for i in range(len(W)):
        d.polygon([((u[i, j] - u0) / RES, (v[i, j] - v0) / RES) for j in range(3)], fill=255)
    a = np.array(img) > 0
    holes = ndimage.binary_fill_holes(a) & ~a
    lab, n = ndimage.label(holes)
    out = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        if len(xs) * RES * RES < MIN_HOLE:
            continue
        out.append({"u": round(float(xs.min() * RES + u0), 2),
                    "sill": round(float(ys.min() * RES + v0), 2),
                    "w": round(float((xs.max() - xs.min()) * RES), 2),
                    "h": round(float((ys.max() - ys.min()) * RES), 2)})
    return sorted(out, key=lambda z: (z["sill"], z["u"]))


def merge(ops):
    used = [False] * len(ops)
    out = []
    for i, o in enumerate(ops):
        if used[i]:
            continue
        grp = [o]
        used[i] = True
        for j in range(i + 1, len(ops)):
            if used[j]:
                continue
            p = ops[j]
            if (abs(p["u"] - o["u"]) < TOL and abs(p["sill"] - o["sill"]) < TOL
                    and abs(p["w"] - o["w"]) < TOL and abs(p["h"] - o["h"]) < TOL):
                grp.append(p)
                used[j] = True
        out.append({"u": round(float(np.mean([g["u"] for g in grp])), 2),
                    "sill": round(float(np.mean([g["sill"] for g in grp])), 2),
                    "w": round(float(np.mean([g["w"] for g in grp])), 2),
                    "h": round(float(np.mean([g["h"] for g in grp])), 2),
                    "重复": len(grp)})
    return sorted(out, key=lambda z: (z["sill"], z["u"]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)
    (out / "facades").mkdir(exist_ok=True)

    meshes = load(args.glb)
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    g2p = transform()

    for b in plan["建筑"]:
        rect = b["外接矩形_m"]
        cx, cy = b["形心_局部"]
        ang = math.radians(rect[2])
        L, W = rect[0], rect[1]
        b["_m"] = [m for m in meshes
                   if abs((lambda p: (p[0] - cx) * math.cos(ang) + (p[1] - cy) * math.sin(ang))(
                       g2p(((m["lo"] + m["hi"]) / 2)[[0, 2]]))) <= L / 2 + 8
                   and abs((lambda p: -(p[0] - cx) * math.sin(ang) + (p[1] - cy) * math.cos(ang))(
                       g2p(((m["lo"] + m["hi"]) / 2)[[0, 2]]))) <= W / 2 + 8]

    rows = []
    summary = []
    for b in plan["建筑"]:
        ang = math.radians(b["外接矩形_m"][2])
        U = np.array([math.cos(ang), 0, math.sin(ang)])
        N = np.array([-math.sin(ang), 0, math.cos(ang)])
        facades = []
        for fname, dirv, axis in [("长边A", N, U), ("长边B", -N, U),
                                  ("短边A", U, N), ("短边B", -U, N)]:
            for side in (1,):
                ops = []
                for m in b["_m"]:
                    if ROLE.get(m["mat"]) != "墙":
                        continue
                    # 跳过百叶/小构件：它们挡在洞口里，会把"洞"填掉
                    if float(np.max(m["hi"] - m["lo"])) < 8.0:
                        continue
                    ops += openings(m["T"], dirv, axis, side)
                if not ops:
                    continue
                ops = merge(ops)
                label = fname
                facades.append({"立面": label, "洞口": ops})
                for k, o in enumerate(ops, 1):
                    typ = "门" if o["sill"] < DOOR_SILL else "窗"
                    rows.append({"建筑": b["编号"], "立面": label, "序号": k, "类型": typ,
                                 "宽_m": o["w"], "高_m": o["h"], "底标高_m": o["sill"],
                                 "顶标高_m": round(o["sill"] + o["h"], 2),
                                 "沿立面位置_m": o["u"],
                                 "面积_m2": round(o["w"] * o["h"], 2)})
        nd = sum(1 for r in rows if r["建筑"] == b["编号"] and r["类型"] == "门")
        nw = sum(1 for r in rows if r["建筑"] == b["编号"] and r["类型"] == "窗")
        summary.append({"编号": b["编号"], "门": nd, "窗": nw, "立面数": len(facades),
                        "门窗总面积_m2": round(sum(r["面积_m2"] for r in rows
                                              if r["建筑"] == b["编号"]), 2)})
        b["_facades"] = facades
        b.pop("_m", None)

    with (out / "door_window_schedule.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    (out / "door_window_schedule.json").write_text(
        json.dumps({"规则": {"门": "底标高<0.35", "窗": "其余", "容差_m": TOL},
                    "汇总": summary,
                    "建筑": [{"编号": b["编号"], "立面": b["_facades"]} for b in plan["建筑"]]},
                   ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"{'编号':<5}{'门':>4}{'窗':>5}{'立面':>5}{'面积 m²':>9}")
    for s in summary:
        print(f"{s['编号']:<5}{s['门']:>4}{s['窗']:>5}{s['立面数']:>5}{s['门窗总面积_m2']:>9}")
    print(f"\n合计 门 {sum(s['门'] for s in summary)} / 窗 {sum(s['窗'] for s in summary)}")
    print(f"→ {out/'door_window_schedule.csv'}  ({len(rows)} 行)")
    return plan


if __name__ == "__main__":
    main()
