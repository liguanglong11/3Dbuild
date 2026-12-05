#!/usr/bin/env python3
"""梁位置/尺寸按柱网校正：每根梁的两端必须落在柱上。

规则：
  - 横梁（长边沿 N2）：两端支承在长边 A/B 同一 u 的两根柱上，
    梁长 = 两柱中心距（B02 为 W=11.0），梁中心 v=0；
  - 纵梁（沿 U2）：两端各找最近柱（≤1.5 m），梁长 = 两柱中心距；
  - 断面（沿 u 宽、z 高）保留模型实测；柱号写进梁记录。
  - 找不到柱的梁标记“未挂柱”，不硬改。

输出：
  out/梁_柱网校正.csv
  out/梁_柱网校正报告.json
用法：
  MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/fix_beams.py --outdir 新项目/out
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np
import trimesh
from trimesh import graph

HERE = Path(__file__).resolve().parent.parent


def beams_of(scene, code, fr, comp):
    g = scene.geometry.get(f"{code}_[Color E03]")
    if g is None or len(g.faces) == 0:
        return []
    V = np.asarray(g.vertices, float)
    F = np.asarray(g.faces)
    m = trimesh.Trimesh(vertices=V, faces=F, process=True)
    m.merge_vertices()
    comps = graph.connected_components(m.face_adjacency, nodes=np.arange(len(m.faces)))
    cols = comp.get("柱", [])
    out = []
    for ci in comps:
        if len(ci) < 6:
            continue
        T = m.vertices[m.faces[ci]].reshape(-1, 3)
        Pv = np.column_stack([T[:, 0], -T[:, 2]])
        uu = (Pv - fr["c"]) @ fr["U2"]
        vv = (Pv - fr["c"]) @ fr["N2"]
        zz = T[:, 1]
        du, dv, dz = float(np.ptp(uu)), float(np.ptp(vv)), float(np.ptp(zz))
        z = float(zz.mean())
        if dv >= du:      # 横梁，沿 v 跨
            u0 = float(np.mean(uu))
            e0 = np.array([u0, float(vv.min())])
            e1 = np.array([u0, float(vv.max())])
            along = "横梁"
        else:             # 纵梁，沿 u 跨
            v0 = float(np.mean(vv))
            e0 = np.array([float(uu.min()), v0])
            e1 = np.array([float(uu.max()), v0])
            along = "纵梁"
        def near_col(p):
            if not cols:
                return None, 9e9
            ds = [math.hypot(x["u"] - p[0], x["v"] - p[1]) for x in cols]
            j = int(np.argmin(ds))
            return cols[j], float(ds[j])
        c0, d0 = near_col(e0)
        c1, d1 = near_col(e1)
        out.append(dict(along=along, z=z, z0=float(zz.min()), z1=float(zz.max()),
                        du=du, dv=dv, dz=dz,
                        e0=e0, e1=e1, c0=c0, c1=c1, d0=d0, d1=d1))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--glb", default=str(HERE / "out/model_aligned_mat.glb"))
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单_柱墙校正.json"))
    ap.add_argument("--out", default="梁_柱网校正.csv")
    ap.add_argument("--report", default="梁_柱网校正报告.json")
    args = ap.parse_args()
    out = Path(args.outdir)
    scene = trimesh.load(args.glb, force="scene")
    plan = {b["编号"]: b for b in json.loads(Path(args.placement).read_text(encoding="utf-8"))["建筑"]}
    comp = json.loads(Path(args.components).read_text(encoding="utf-8"))

    rows = []
    report = {}
    for code in plan:
        b = plan[code]
        L, W, ang = (float(x) for x in b["外接矩形_m"])
        a = math.radians(ang)
        fr = {"c": np.array(b["形心_局部"], float),
              "U2": np.array([math.cos(a), math.sin(a)]),
              "N2": np.array([-math.sin(a), math.cos(a)])}
        slab_z0 = slab_z1 = None
        gj = scene.geometry.get(f"{code}_[Color J02]")
        if gj is not None and len(gj.vertices):
            zj = np.asarray(gj.vertices, float)[:, 1]
            slab_z0, slab_z1 = float(zj.min()), float(zj.max())
        beams = beams_of(scene, code, fr, comp.get(code, {}))
        if not beams:
            continue
        # 屋面“工字形”梁 = 上反段 + 下反段（同一 u 的上下两个构件），合并成一根
        if code == "B02":
            roof = [x for x in beams if x["z0"] > 7.5]
            rest = [x for x in beams if x["z0"] <= 7.5]
            roof.sort(key=lambda q: q["u"] if "u" in q else q["e0"][0])
            merged, used = [], set()
            for i, x in enumerate(roof):
                if i in used:
                    continue
                used.add(i)
                grp = [x]
                xu = float(x["e0"][0])
                for j in range(i + 1, len(roof)):
                    if j in used:
                        continue
                    y = roof[j]
                    yu = float(y["e0"][0])
                    if abs(yu - xu) < 0.15 and (y["z1"] < x["z0"] or y["z0"] > x["z1"]):
                        grp.append(y)
                        used.add(j)
                z0 = min(g["z0"] for g in grp)
                z1 = max(g["z1"] for g in grp)
                base = dict(x)
                base.update(z0=z0, z1=z1, z=(z0 + z1) / 2, dz=z1 - z0,
                            has_up=len(grp) > 1)
                merged.append(base)
            beams = rest + merged
        beams.sort(key=lambda x: (round(x["z"], 2), float(x["e0"][0] + x["e1"][0])))
        mapped = 0
        for i, bm in enumerate(beams, 1):
            bid = f"{code}-B{i:03d}"
            c0, c1, d0, d1 = bm["c0"], bm["c1"], bm["d0"], bm["d1"]
            ok = c0 is not None and c1 is not None and d0 <= 1.5 and d1 <= 1.5
            if bm["along"] == "横梁":
                Lb = W
            else:
                Lb = float(np.linalg.norm(bm["e1"] - bm["e0"]))
            if ok:
                # 梁端对齐柱的**外侧**（外皮=墙面），不是柱中心
                su0, sv0 = (float(a_) for a_ in c0["截面_m"])
                su1, sv1 = (float(a_) for a_ in c1["截面_m"])
                if bm["along"] == "横梁":
                    uu = (float(c0["u"]) + float(c1["u"])) / 2
                    v0 = float(c0["v"]) + (sv0 / 2 if c0["v"] > 0 else -sv0 / 2)
                    v1 = float(c1["v"]) + (sv1 / 2 if c1["v"] > 0 else -sv1 / 2)
                    p0 = (uu, v0); p1 = (uu, v1)
                else:
                    vv = (float(c0["v"]) + float(c1["v"])) / 2
                    lo, hi = ((c0, c1) if c0["u"] <= c1["u"] else (c1, c0))
                    u0 = float(lo["u"]) - float(lo["截面_m"][0]) / 2
                    u1 = float(hi["u"]) + float(hi["截面_m"][0]) / 2
                    p0 = (u0, vv); p1 = (u1, vv)
                u = (p0[0] + p1[0]) / 2
                v = (p0[1] + p1[1]) / 2
                Lb = float(math.hypot(p1[0] - p0[0], p1[1] - p0[1]))
                note = ("横梁，两端对齐柱外侧/墙面" if bm["along"] == "横梁"
                        else "纵梁，两端对齐柱外侧")
            else:
                p0 = (float(bm["e0"][0]), float(bm["e0"][1]))
                p1 = (float(bm["e1"][0]), float(bm["e1"][1]))
                u = (p0[0] + p1[0]) / 2
                v = (p0[1] + p1[1]) / 2
                Lb = float(math.hypot(p1[0] - p0[0], p1[1] - p0[1]))
                note = "未挂柱（端点 1.5 m 内无柱）"
            if ok:
                mapped += 1
            is_roof = code == "B02" and bm["z0"] > 7.5
            up = down = 0.0
            if is_roof:
                # 用户指定：上反 320 / 下反 570 / 板厚 50（28 根统一）
                up, down, slab_t = 0.320, 0.570, 0.050
                H = up + slab_t + down          # 0.940
                bm["z"] = bm["z0"] + H / 2
                bm["dz"] = H
                sec_type = "工字形（上反+下反）"
                sec_dim = (f"H{int(round(H * 1000))}×B{int(round(bm['du'] * 1000))}"
                           f"，上反{int(round(up * 1000))}/下反{int(round(down * 1000))}"
                           f"，板厚{int(round(slab_t * 1000))}")
                sec_note = "工字形=上反+下反、楼板居中；上反/下反/板厚按用户指定"
                if not bm.get("has_up", True):
                    sec_note += "（模型缺上反段，已按同截面补齐）"
            else:
                sec_type = "矩形"
                sec_dim = f"{bm['du']:.2f}×{bm['dz']:.2f}"
                sec_note = "矩形"
            rows.append({
                "编号": bid, "建筑": code, "标高_z": round(bm["z"], 3),
                "中心_u": round(u, 3), "中心_v": round(v, 3),
                "长_m": round(Lb, 3),
                "宽_m": round(bm["dv"] if bm["along"] == "纵梁" else bm["du"], 3),
                "高_m": round(bm["dz"], 3),
                "柱1": c0["id"] if ok else "", "柱2": c1["id"] if ok else "",
                "端1_u": round(p0[0], 3), "端1_v": round(p0[1], 3),
                "端2_u": round(p1[0], 3), "端2_v": round(p1[1], 3),
                "形式": bm["along"], "截面类型": sec_type,
                "截面尺寸": sec_dim, "上反_m": round(up, 3),
                "下反_m": round(down, 3),
                "板厚_m": (round(slab_z1 - slab_z0, 3)
                           if is_roof and slab_z0 is not None else ""),
                "备注": note + "；" + sec_note,
            })
        report[code] = {"梁": len(beams), "挂柱": mapped,
                        "未挂柱": len(beams) - mapped,
                        "柱距_m": round(W if code == "B02" else 0, 2)}
    cols = ["编号", "建筑", "标高_z", "中心_u", "中心_v", "长_m", "宽_m", "高_m",
            "柱1", "柱2", "端1_u", "端1_v", "端2_u", "端2_v", "形式",
            "截面类型", "截面尺寸", "上反_m", "下反_m", "板厚_m", "备注"]
    with (out / args.out).open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    (out / args.report).write_text(json.dumps(report, ensure_ascii=False, indent=1),
                                   encoding="utf-8")
    print(f"{'建筑':<5}{'梁':>4}{'挂柱':>5}{'未挂柱':>6}")
    for code, r in report.items():
        print(f"{code:<5}{r['梁']:>4}{r['挂柱']:>5}{r['未挂柱']:>6}")
    print(f"\n→ {out / args.out}")


if __name__ == "__main__":
    main()
