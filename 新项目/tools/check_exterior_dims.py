#!/usr/bin/env python3
"""检查建筑外墙面距离是否等于落位图的外接矩形距离。

对指定建筑：
  1. 从校正构件清单的墙（外皮）量 u/v 极值；
  2. 从 GLB 全部顶点（局部 u/v）量极值；
  3. 与 placement_final.json 的 L×W 对比。
输出：表格 + 差值；|差|≤0.02 m 视为通过（exit 0）。

用法：
  .venv/bin/python 新项目/tools/check_exterior_dims.py --building B02 --outdir 新项目/out
"""
import argparse, json, math
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--building", default="B02")
    ap.add_argument("--glb", default=None)
    ap.add_argument("--tol", type=float, default=0.02)
    args = ap.parse_args()
    out = Path(args.outdir)
    plan = {b["编号"]: b for b in json.loads(
        (out / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
    B = plan[args.building]
    L, W, ang = (float(x) for x in B["外接矩形_m"])
    cx, cy = (float(x) for x in B["形心_局部"]); a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    comp = json.loads((out / "构件清单_柱墙校正.json").read_text(encoding="utf-8"))[args.building]

    us, vs = [], []
    for w in comp["墙"]:
        s0, s1 = sorted(float(x) for x in w["跨"])
        if w["立面"].startswith("长"):
            us += [s0, s1]
            vs.append(W / 2 if w["立面"].endswith("A") else -W / 2)
        else:
            vs += [s0, s1]
            us.append(L / 2 if w["立面"].endswith("A") else -L / 2)
    wall_dims = (max(us) - min(us), max(vs) - min(vs))

    glb = Path(args.glb) if args.glb else out / f"{args.building}_建筑.glb"
    model_dims = None
    if glb.exists():
        import trimesh
        sc = trimesh.load(glb, force="scene")
        V = np.vstack([np.asarray(g.vertices, float) for g in sc.geometry.values()])
        u = (V[:, 0] - cx) * ca + (-V[:, 2] - cy) * sa
        v = -(V[:, 0] - cx) * sa + (-V[:, 2] - cy) * ca
        model_dims = (float(u.max() - u.min()), float(v.max() - v.min()))

    def fmt(x): return f"{x[0]:.2f} × {x[1]:.2f}"
    print(f"{args.building} 外墙面尺寸检查（容差 ±{args.tol} m）")
    print(f"  落位图外接矩形 : {fmt((L, W))} m")
    print(f"  构件墙外皮     : {fmt(wall_dims)} m   Δ=({wall_dims[0]-L:+.2f}, {wall_dims[1]-W:+.2f})")
    ok = abs(wall_dims[0] - L) <= args.tol and abs(wall_dims[1] - W) <= args.tol
    if model_dims is not None:
        print(f"  GLB 模型       : {fmt(model_dims)} m   Δ=({model_dims[0]-L:+.2f}, {model_dims[1]-W:+.2f})")
        ok = ok and abs(model_dims[0] - L) <= args.tol and abs(model_dims[1] - W) <= args.tol
    print("  ✅ 通过" if ok else "  ❌ 不一致")
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
