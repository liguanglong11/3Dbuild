#!/usr/bin/env python3
"""真实挖洞：把墙上的门窗洞、楼板上的开洞用布尔运算真正切出来，再导 GLB。

输入 out/构件清单_改造后.json（含墙的 洞口 / 楼板的 开洞）
输出 out/改造后_挖洞.glb

坐标：落位图 (x, y) + 标高 z  →  GLB: X = x, Y = z, Z = −y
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


def frame(ang):
    """落位图局部轴 (u,v) 在 3D 里的方向。"""
    du = np.array([math.cos(ang), 0, -math.sin(ang)])
    dv = np.array([-math.sin(ang), 0, -math.cos(ang)])
    dy = np.array([0, 1, 0])
    return np.column_stack([du, dy, dv])          # 局部(x,y,z) → 世界(X,Y,Z)


def place_box(center3, extents, R):
    m = trimesh.creation.box(extents=extents)
    T = np.eye(4)
    T[:3, :3] = R
    T[:3, 3] = center3
    m.apply_transform(T)
    return m


def plan_to_3d(cx, cy, ang, u, v):
    """建筑局部 (u,v) → 3D 坐标 (x, z=0, -y 的平面部分)。"""
    x = cx + u * math.cos(ang) - v * math.sin(ang)
    y = cy + u * math.sin(ang) + v * math.cos(ang)
    return np.array([x, 0.0, -y])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out

    comp = load(out / "构件清单_改造后.json")
    plan = load(out / "placement_final.json")
    B = {b["编号"]: b for b in plan["建筑"]}

    parts, stats = [], {"墙洞": 0, "板洞": 0, "失败": 0}
    for code, c in comp.items():
        b = B.get(code)
        if not b:
            continue
        L, W = b["外接矩形_m"][0], b["外接矩形_m"][1]
        cx, cy = b["形心_局部"]
        ang = math.radians(b["外接矩形_m"][2])
        R = frame(ang)

        # ── 墙：盒子 − 洞口 ──
        for w in c["墙"]:
            u0, u1 = w["跨"]
            z0, z1 = w["标高_m"]
            t = max(w["厚_m"], 0.05)
            f = w["立面"]
            if f.startswith("长"):
                vline = W / 2 if f == "长边A" else -W / 2
            else:
                vline = L / 2 if f == "短边A" else -L / 2
            uc, zc = (u0 + u1) / 2, (z0 + z1) / 2
            body = place_box(plan_to_3d(cx, cy, ang, uc, vline) + np.array([0, zc, 0]),
                             (abs(u1 - u0), abs(z1 - z0), t), R)
            cutters = []
            for o in w.get("洞口", []):
                ow = float(o.get("宽_m") or 0)
                oh = float(o.get("高_m") or 0)
                if ow <= 0 or oh <= 0:
                    continue
                ou = float(o.get("中心_沿立面_m") or uc)
                osill = float(o.get("底标高_m") or 0)
                if f.startswith("长"):
                    pos = plan_to_3d(cx, cy, ang, ou, vline)
                else:
                    pos = plan_to_3d(cx, cy, ang, vline, ou)
                cutters.append(place_box(pos + np.array([0, osill + oh / 2, 0]),
                                         (ow, oh, t + 0.3), R))
                stats["墙洞"] += 1
            if cutters:
                try:
                    body = trimesh.boolean.difference([body] + cutters)
                    if body.is_empty:
                        raise ValueError("空结果")
                except Exception:  # noqa: BLE001
                    stats["失败"] += 1
            parts.append(body)

        # ── 楼板：盒子 − 开洞 ──
        for s in c["楼板"]:
            z0 = s["标高_m"][0]
            z1 = z0 + s["厚_m"]
            body = place_box(plan_to_3d(cx, cy, ang, 0, 0) + np.array([0, (z0 + z1) / 2, 0]),
                             (L, abs(z1 - z0), W), R)
            cutters = []
            for h in s.get("开洞", []):
                hw, hh = float(h.get("宽_m") or 0), float(h.get("高_m") or 0)
                if hw <= 0 or hh <= 0:
                    continue
                # 开洞位置暂按建筑中心
                cutters.append(place_box(plan_to_3d(cx, cy, ang, 0, 0) + np.array([0, (z0 + z1) / 2, 0]),
                                         (hw, abs(z1 - z0) + 0.2, hh), R))
                stats["板洞"] += 1
            if cutters:
                try:
                    body = trimesh.boolean.difference([body] + cutters)
                except Exception:  # noqa: BLE001
                    stats["失败"] += 1
            parts.append(body)

        # ── 柱 ──
        for col in c["柱"]:
            cw, cd = col["截面_m"]
            h = col["高_m"]
            parts.append(place_box(plan_to_3d(cx, cy, ang, col["u"], col["v"]) + np.array([0, h / 2, 0]),
                                   (cw, h, cd), R))

    scene = trimesh.Scene()
    for i, m in enumerate(parts):
        if m is not None and not m.is_empty:
            scene.add_geometry(m, node_name=f"p{i}", geom_name=f"p{i}")
    glb = dest / "改造后_挖洞.glb"
    scene.export(glb)
    print(f"→ {glb}  {len(scene.geometry)} 个构件  "
          f"（挖墙洞 {stats['墙洞']} 个 / 板洞 {stats['板洞']} 个 / 布尔失败 {stats['失败']}）")


if __name__ == "__main__":
    main()
