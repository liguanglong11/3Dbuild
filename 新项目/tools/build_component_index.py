#!/usr/bin/env python3
"""构件统一编号表：墙 / 柱 / 梁 / 楼板 / 门窗，一个编号一句话定位。

编号规则（沿用构件清单，补齐梁和门窗）
  墙    B02-W001 …   柱 B02-C01 …   楼板 B02-S1 …
  梁    B02-B001 …   门窗 B02-MC001 …
门窗编号也写进 out/门窗表_修.csv 的「洞口编号」列。

输出：out/构件编号表.csv
用法：
    MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/build_component_index.py \
        --outdir 新项目/out
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np
import trimesh
from trimesh import graph

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE / "tools"))
import door_window_fix as dw  # noqa: E402


def beam_items(scene: trimesh.Scene, code: str, fr: dict, fit: tuple[float, float]) -> list[dict]:
    g = scene.geometry.get(f"{code}_[Color E03]")
    if g is None or len(g.faces) == 0:
        return []
    V = np.asarray(g.vertices, float)
    F = np.asarray(g.faces)
    m = trimesh.Trimesh(vertices=V, faces=F, process=True)
    m.merge_vertices()
    comps = graph.connected_components(m.face_adjacency, nodes=np.arange(len(m.faces)))
    items = []
    for c in comps:
        if len(c) < 6:
            continue
        T = m.vertices[m.faces[c]].reshape(-1, 3)
        lo, hi = T.min(0), T.max(0)
        cen = (lo + hi) / 2
        u = float((np.array([cen[0], -cen[2]]) - fr["c"]) @ fr["U2"])
        v = float((np.array([cen[0], -cen[2]]) - fr["c"]) @ fr["N2"])
        dims = np.sort(hi - lo)[::-1]
        items.append({"u": fit[0] * u + fit[1], "v": v, "z": float(cen[1]),
                      "dims": dims, "faces": len(c)})
    items.sort(key=lambda r: (round(r["z"], 2), r["u"]))
    for i, r in enumerate(items, 1):
        r["id"] = f"{code}-B{i:03d}"
    return items


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--glb", default=str(HERE / "out/model_aligned_mat.glb"))
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单.json"))
    ap.add_argument("--csv", default=str(HERE / "out/门窗表_修.csv"))
    ap.add_argument("--out", default="构件编号表.csv")
    ap.add_argument("--beam-table", default=str(HERE / "out/梁_柱网校正.csv"))
    args = ap.parse_args()

    out = Path(args.outdir)
    scene = trimesh.load(args.glb, force="scene")
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    comp = json.loads(Path(args.components).read_text(encoding="utf-8"))
    by_code = {b["编号"]: b for b in plan["建筑"]}
    with Path(args.csv).open(encoding="utf-8-sig") as f:
        openings = list(csv.DictReader(f))
    beam_tab: dict[str, list[dict]] = {}
    bp = Path(args.beam_table)
    if bp.exists():
        with bp.open(encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                beam_tab.setdefault(row["建筑"], []).append(row)

    rows: list[dict] = []
    for code, b in by_code.items():
        c = comp.get(code, {})
        fr = dw.frame_of(b)
        cols = c.get("柱", [])
        fac_long = dw.facade_defs(fr)[0]
        fit = dw.column_fit(scene, code, fr, fac_long, cols)
        fit_ab = (fit[0], fit[1]) if fit[2] else (1.0, 0.0)

        for s in c.get("楼板", []):
            z0, z1 = s["标高_m"]
            rows.append({
                "编号": s["id"], "类型": "楼板", "建筑": code, "立面": "",
                "定位_m": f"平面 {s['平面_m'][0]:.1f}×{s['平面_m'][1]:.1f}",
                "尺寸_m": f"{s['厚_m']:.2f} 厚",
                "标高_m": f"{z0:.2f}..{z1:.2f}",
                "关联": "", "备注": "承重" if s.get("承重") else "",
            })
        for x in cols:
            rows.append({
                "编号": x["id"], "类型": "柱", "建筑": code, "立面": "",
                "定位_m": f"u={x['u']:.2f}, v={x['v']:.2f}",
                "尺寸_m": f"{x['截面_m'][0]:.2f}×{x['截面_m'][1]:.2f}×{x['高_m']:.2f}",
                "标高_m": f"0.00..{x['高_m']:.2f}",
                "关联": "", "备注": "承重" if x.get("承重") else "",
            })
        for w in c.get("墙", []):
            a, bb = w["跨"]
            z0, z1 = w["标高_m"]
            cs = w.get("围合", {}).get("柱", [])
            rows.append({
                "编号": w["id"], "类型": "墙", "建筑": code, "立面": w["立面"],
                "定位_m": f"跨 {a:.2f}..{bb:.2f}",
                "尺寸_m": f"{abs(bb - a):.2f}×{z1 - z0:.2f}×{w['厚_m']:.2f}",
                "标高_m": f"{z0:.2f}..{z1:.2f}",
                "关联": "柱 " + ",".join(cs) if cs else "",
                "备注": ("承重" if w.get("承重") else "非承重") +
                        ("/可拆" if w.get("可拆") else ""),
            })
        if code in beam_tab:
            for b in beam_tab[code]:
                z = float(b["标高_z"]); h = float(b["高_m"])
                d = (float(b["长_m"]), float(b["宽_m"]), h)
                rows.append({
                    "编号": b["编号"], "类型": "梁", "建筑": code, "立面": "",
                    "定位_m": f"u={float(b['中心_u']):.2f}, v={float(b['中心_v']):.2f}, z={z:.2f}",
                    "尺寸_m": f"{d[0]:.2f}×{d[1]:.2f}×{d[2]:.2f}",
                    "标高_m": f"{z - h / 2:.2f}..{z + h / 2:.2f}",
                    "关联": (f"柱 {b['柱1']},{b['柱2']}"
                             if b.get("柱1") and b.get("柱2") else ""),
                    "备注": b.get("备注", ""),
                })
        else:
            for bm in beam_items(scene, code, fr, fit_ab):
                d = bm["dims"]
                rows.append({
                    "编号": bm["id"], "类型": "梁", "建筑": code, "立面": "",
                    "定位_m": f"u={bm['u']:.2f}, v={bm['v']:.2f}, z={bm['z']:.2f}",
                    "尺寸_m": f"{d[0]:.2f}×{d[1]:.2f}×{d[2]:.2f}",
                    "标高_m": f"{bm['z'] - d[2] / 2:.2f}..{bm['z'] + d[2] / 2:.2f}",
                    "关联": "", "备注": "模型 E03 材质，构件清单里是“B(待挂)”",
                })
        for o in openings:
            if o["建筑"] != code:
                continue
            rows.append({
                "编号": o["洞口编号"], "类型": o["类型"], "建筑": code,
                "立面": o["立面"],
                "定位_m": f"s={o['沿立面位置_m']}",
                "尺寸_m": f"{o['宽_m']}×{o['高_m']}",
                "标高_m": f"{o['底标高_m']}..{o['顶标高_m']}",
                "关联": f"墙 {o['墙编号']}" if o["墙编号"] else "",
                "备注": f"{o['洞口形式']}；{o['挂靠方式']}",
            })

    cols_out = ["编号", "类型", "建筑", "立面", "定位_m", "尺寸_m", "标高_m", "关联", "备注"]
    path = out / args.out
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols_out)
        w.writeheader()
        w.writerows(rows)

    from collections import Counter
    cnt = Counter((r["建筑"], r["类型"]) for r in rows)
    print(f"{'建筑':<5}{'墙':>5}{'柱':>5}{'梁':>5}{'板':>5}{'门窗':>6}")
    for code in by_code:
        print(f"{code:<5}{cnt.get((code,'墙'),0):>5}{cnt.get((code,'柱'),0):>5}"
              f"{cnt.get((code,'梁'),0):>5}{cnt.get((code,'楼板'),0):>5}"
              f"{cnt.get((code,'窗'),0)+cnt.get((code,'门'),0):>6}")
    print(f"合计 {len(rows)} 条 → {path}")
    for r in rows[:3]:
        print("  ", r["编号"], r["类型"], r["定位_m"], r["尺寸_m"])


if __name__ == "__main__":
    main()
