#!/usr/bin/env python3
"""精细模型 + 改造：在逐栋校正后的真实几何上，删掉被拆的墙、挖出新开的洞。

只处理「改造新增」的部分：原有门窗在模型里本来就是洞，不重复处理。

做法：不重建模型，直接在三角面上做**区域删除**——
把每个三角面质心换算到建筑局部坐标 (u, v, z)，
落在「被拆墙的跨 + 立面线 + 标高带」或「新增洞口的范围」内 → 删掉。

输入：out/model_aligned.glb（X=x, Z=−y, Y=标高）
      out/构件清单.json、out/构件清单_改造后.json
输出：out/精细改造后.glb
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import trimesh


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out

    m = trimesh.load(out / "model_aligned.glb", force="mesh")
    V, F = np.asarray(m.vertices, float), np.asarray(m.faces)
    cen = V[F].mean(1)
    # 3D → 落位图 (x, y)
    P = np.column_stack([cen[:, 0], -cen[:, 2]])
    Z = cen[:, 1]

    before = load(out / "构件清单.json")
    after = load(out / "构件清单_改造后.json")
    plan = load(out / "placement_final.json")
    B = {b["编号"]: b for b in plan["建筑"]}

    kill = np.zeros(len(F), dtype=bool)
    log = []

    for code, ca in after.items():
        b = B.get(code)
        if not b:
            continue
        L, W = b["外接矩形_m"][0], b["外接矩形_m"][1]
        cx, cy = b["形心_局部"]
        ang = math.radians(b["外接矩形_m"][2])
        ca_, sa_ = math.cos(ang), math.sin(ang)
        du = (P[:, 0] - cx) * ca_ + (P[:, 1] - cy) * sa_
        dv = -(P[:, 0] - cx) * sa_ + (P[:, 1] - cy) * ca_

        # ① 被拆的墙：出现在改造前、不在改造后
        keep_ids = {w["id"] for w in ca["墙"]}
        for w in before.get(code, {}).get("墙", []):
            if w["id"] in keep_ids:
                continue
            u0, u1 = w["跨"]
            z0, z1 = w["标高_m"]
            f = w["立面"]
            line = (W / 2 if f == "长边A" else -W / 2) if f.startswith("长") else \
                   (L / 2 if f == "短边A" else -L / 2)
            band = (Z >= z0 - 0.2) & (Z <= z1 + 0.2)
            if f.startswith("长"):
                rng = (du >= u0 - 0.2) & (du <= u1 + 0.2) & band
                sel = rng & (np.abs(np.abs(dv) - W / 2) < 1.2) & \
                      (np.sign(dv) == np.sign(np.median(dv[rng]) if rng.any() else 1))
            else:
                rng = (dv >= u0 - 0.2) & (dv <= u1 + 0.2) & band
                sel = rng & (np.abs(np.abs(du) - L / 2) < 1.2) & \
                      (np.sign(du) == np.sign(np.median(du[rng]) if rng.any() else 1))
            kill |= sel
            log.append(f"拆墙 {w['id']}：删 {int(sel.sum())} 个三角面")

        # ② 新增洞口：在墙上挖洞
        for w in ca["墙"]:
            for o in w.get("洞口", []):
                if o.get("来源") != "改造新增":
                    continue
                ow, oh = float(o.get("宽_m") or 0), float(o.get("高_m") or 0)
                ou, sill = float(o.get("中心_沿立面_m") or 0), float(o.get("底标高_m") or 0)
                f = w["立面"]
                line = (W / 2 if f == "长边A" else -W / 2) if f.startswith("长") else \
                       (L / 2 if f == "短边A" else -L / 2)
                band2 = (Z >= sill) & (Z <= sill + oh)
                if f.startswith("长"):
                    sel = (np.abs(du - ou) <= ow / 2) & (np.abs(np.abs(dv) - W / 2) < 1.2) & band2
                else:
                    sel = (np.abs(dv - ou) <= ow / 2) & (np.abs(np.abs(du) - L / 2) < 1.2) & band2
                kill |= sel
                log.append(f"新开洞 {w['id']} {ow}×{oh} m：删 {int(sel.sum())} 个三角面")

        # ③ 楼板新开洞
        for s in ca["楼板"]:
            for h in s.get("开洞", []):
                if h.get("来源") != "改造新增":
                    continue
                hw, hh = float(h.get("宽_m") or 0), float(h.get("高_m") or 0)
                z0 = s["标高_m"][0]
                z1 = z0 + s["厚_m"]
                sel = (np.abs(du) <= hw / 2) & (np.abs(dv) <= hh / 2) & \
                      (Z >= z0 - 0.06) & (Z <= z1 + 0.06)
                kill |= sel
                log.append(f"楼板开洞 {hw}×{hh} m：删 {int(sel.sum())} 个三角面")

    keep = ~kill
    Vk, Fk = V, F[keep]
    used = np.unique(Fk.ravel())
    remap = -np.ones(len(Vk), dtype=int)
    remap[used] = np.arange(len(used))
    mesh = trimesh.Trimesh(vertices=Vk[used], faces=remap[Fk], process=False)

    glb = dest / "精细改造后.glb"
    mesh.export(glb)
    for l in log:
        print(" ", l)
    print(f"→ {glb}  保留 {len(Fk)}/{len(F)} 个三角面（删 {int((~keep).sum())} 个）")


if __name__ == "__main__":
    main()
