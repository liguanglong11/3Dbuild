#!/usr/bin/env python3
"""B02 建筑 GLB 的立面预览：从 GLB 三角形做 z-buffer 正交投影（长边B，从室外看）。

输出：out/立面图/B02_建筑_立面预览.png
"""
import argparse, json, math
from pathlib import Path
import numpy as np
import trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent.parent
RGB = {"墙": (0.78, 0.80, 0.83), "柱": (0.94, 0.48, 0.28),
       "梁": (0.33, 0.45, 0.62), "窗": (0.55, 0.78, 0.92),
       "门": (0.88, 0.62, 0.30)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--face", default="长边B")
    args = ap.parse_args()
    out = Path(args.outdir)
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    plan = {b["编号"]: b for b in json.loads(
        (out / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
    B = plan["B02"]; L, W, ang = (float(x) for x in B["外接矩形_m"])
    cx, cy = (float(x) for x in B["形心_局部"]); a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    sc = trimesh.load(out / "B02_建筑.glb", force="scene")

    long_face = args.face.startswith("长")
    # 从室外看：长边B 相机在 -N2，深度取 v（越小越近）；长边A 取 -v
    sign = 1 if args.face.endswith("B") else -1
    tris = []
    for name, g in sc.geometry.items():
        mat = getattr(getattr(g.visual, "material", None), "name", "墙") if g.visual else "墙"
        if mat == "楼板":
            continue
        V = np.asarray(g.vertices, float)
        u = (V[:, 0] - cx) * ca + (-V[:, 2] - cy) * sa
        v = -(V[:, 0] - cx) * sa + (-V[:, 2] - cy) * ca
        z = V[:, 1]
        tris.append((mat, np.column_stack([u, z, v])[np.asarray(g.faces)]))
    res = 0.03
    us = np.arange(-58, 58, res); zs = np.arange(-0.3, 9.2, res)
    depth = np.full((len(zs), len(us)), np.inf)
    img = np.ones((len(zs), len(us), 3))
    for mat, T in tris:
        col = np.array(RGB.get(mat, (0.6, 0.6, 0.6)))
        for t in T:
            uu, zz, vv = t[:, 0], t[:, 1], t[:, 2]
            i0 = max(0, int((uu.min() + 58) / res)); i1 = min(len(us), int((uu.max() + 58) / res) + 2)
            j0 = max(0, int((zz.min() + 0.3) / res)); j1 = min(len(zs), int((zz.max() + 0.3) / res) + 2)
            if i1 <= i0 or j1 <= j0:
                continue
            X, Y = np.meshgrid(us[i0:i1], zs[j0:j1])
            den = (uu[1] - uu[0]) * (zz[2] - zz[0]) - (uu[2] - uu[0]) * (zz[1] - zz[0])
            if abs(den) < 1e-12:
                continue
            w0 = ((uu[1] - X) * (zz[2] - Y) - (uu[2] - X) * (zz[1] - Y)) / den
            w1 = ((uu[2] - X) * (zz[0] - Y) - (uu[0] - X) * (zz[2] - Y)) / den
            w2 = 1 - w0 - w1
            inside = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
            d = sign * (w0 * vv[0] + w1 * vv[1] + w2 * vv[2])
            sub = depth[j0:j1, i0:i1]
            nearer = inside & (d < sub)
            sub[nearer] = d[nearer]
            sub_img = img[j0:j1, i0:i1]
            sub_img[nearer] = col
    fig, ax = plt.subplots(figsize=(26, 3.4), dpi=120)
    ax.imshow(img, origin="lower", extent=[us[0], us[-1], zs[0], zs[-1]], aspect="auto")
    ax.set_title(f"B02 建筑 GLB · {args.face} 立面（z-buffer 正交；窗/门/柱可见）", fontsize=11)
    ax.set_xlabel("沿立面 (m)"); ax.set_ylabel("标高 (m)")
    ax.grid(alpha=0.1)
    fig.tight_layout()
    p = out / "立面图" / "B02_建筑_立面预览.png"
    fig.savefig(p)
    print("→", p)


if __name__ == "__main__":
    main()
