#!/usr/bin/env python3
"""出两张图：修正后的俯视图 + 卫星校核图（把轮廓投到卫星截图上看对不对）。

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/draw_fixed.py \
        新项目/out/site_fixed.json 新项目/out/terrain.json 新项目/图纸/卫星/卫星_原始.webp -o 新项目/out

卫星配准：用红色大棚（G）做主控，尺度取 大棚主边长/建筑长边，旋转按主轴对齐，
平移按质心对齐。**精度约 ±1–2 m 图面，仅用于目视校核，坐标仍以 1:500 地形图为准。**
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage


def fit_transform(site, img_path):
    """红屋面主控 → (s, theta, A, B)。屏幕坐标：x=B+s(x cosθ-y sinθ)，y=A-s(x sinθ+y cosθ)。"""
    im = np.asarray(Image.open(img_path).convert("RGB")).astype(float)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    red = (r > 95) & (r > g * 1.25) & (r > b * 1.35) & ((im.max(2) - im.min(2)) > 35)
    red = ndimage.binary_closing(red, np.ones((3, 3)))
    red = ndimage.binary_opening(red, np.ones((3, 3)))
    lab, n = ndimage.label(red)
    sizes = ndimage.sum(red, lab, range(1, n + 1))
    ys, xs = np.nonzero(lab == int(np.argmax(sizes)) + 1)
    pts = np.column_stack([xs, ys]).astype(float)
    c_img = pts.mean(0)
    _, _, vt = np.linalg.svd(pts - c_img, full_matrices=False)
    d = vt[0]
    dw = np.array([d[0], -d[1]])           # 像素 y 向下 → 换回世界方向
    if dw[0] < 0:
        dw = -dw
    ang_red_world = math.atan2(dw[1], dw[0])
    span_img = float(((pts - c_img) @ d).max() - ((pts - c_img) @ d).min())

    ctl = next(b for b in site["现状建筑"] if b["编号"] == "G")
    rect = ctl["外接矩形"]
    angG = math.radians(rect["角度_deg"])
    s = span_img / rect["长_m"]
    theta = ang_red_world - angG
    c_world = np.array(rect["中心"], float)
    ox, oy = 623103.04, 4310744.65
    cx, cy = c_world[0] - ox, c_world[1] - oy
    B = c_img[0] - s * (cx * math.cos(theta) - cy * math.sin(theta))
    A = c_img[1] + s * (cx * math.sin(theta) + cy * math.cos(theta))
    return s, theta, A, B, c_img, span_img


def proj(pts, s, theta, A, B, ox, oy):
    p = np.asarray(pts, float) - [ox, oy]
    x = B + s * (p[..., 0] * math.cos(theta) - p[..., 1] * math.sin(theta))
    y = A - s * (p[..., 0] * math.sin(theta) + p[..., 1] * math.cos(theta))
    return np.column_stack([x, y])


def main():
    site_p, terrain_p, img_p = sys.argv[1:4]
    out = Path(sys.argv[sys.argv.index("-o") + 1] if "-o" in sys.argv else "新项目/out")
    site = json.loads(Path(site_p).read_text(encoding="utf-8"))
    terrain = json.loads(Path(terrain_p).read_text(encoding="utf-8"))
    ox, oy = terrain["网格"]["局部原点_世界坐标"]

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MplPoly, Patch

    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False
    plt.rcParams["text.hinting"] = "none"   # 该字库在小字号下 hinting 会 raster overflow

    # ── 图一：修正后俯视图 ──
    step = terrain["网格采样"]["步长"]
    z = np.array([[np.nan if v is None else v for v in row] for row in terrain["网格采样"]["z"]])
    ny, nx = z.shape
    fig, ax = plt.subplots(figsize=(16.5, 13), dpi=135)
    ax.contourf(np.arange(nx) * step, np.arange(ny) * step, z,
                levels=np.linspace(99.5, 107, 18), cmap="YlGn_r", alpha=0.35)
    ax.contour(np.arange(nx) * step, np.arange(ny) * step, z,
               levels=np.arange(99.5, 107.5, 0.5), colors="#7a6a55", linewidths=0.5, alpha=0.7)
    for w in site["水系"]:
        if "点" in w and len(w["点"]) > 1:
            ax.plot([p[0] - ox for p in w["点"]], [p[1] - oy for p in w["点"]],
                    color="#1f7bb0", lw=2.4, zorder=3)

    color = {"房屋": ("#8fb8d6", "#16324a", 4, 1.0),
             "棚墙": ("none", "#b06bd6", 5, 1.4),
             "构筑物": ("#d9c05a", "#7a6a1f", 6, 0.8)}
    for b in site["现状建筑"]:
        pts = [(px - ox, py - oy) for px, py in b["轮廓"]]
        fc, ec, zord, lw = color[b["分类"]]
        if b["分类"] == "构筑物":
            c = b["外接矩形"]["中心"]
            ax.plot(c[0] - ox, c[1] - oy, "o", ms=3.5, mfc="#d9c05a", mec="#7a6a1f", mew=0.6, zorder=zord)
            continue
        ax.add_patch(MplPoly(pts, closed=True, facecolor=fc, edgecolor=ec, linewidth=lw,
                             alpha=0.92 if b["分类"] == "房屋" else 1.0, zorder=zord))
        cx, cy = b["形心"][0] - ox, b["形心"][1] - oy
        if b["分类"] == "房屋":
            fs = 10.5 if b["面积_m2"] >= 100 else 8
            ax.text(cx, cy, b["编号"], ha="center", va="center", fontsize=fs, color="white",
                    fontweight="bold", zorder=8,
                    bbox=dict(boxstyle="circle,pad=0.2", fc="#16324a", ec="white", lw=0.7))
        else:
            ax.text(cx, cy, b["编号"], ha="center", va="center", fontsize=6.5, color="#6a2b8f",
                    zorder=8)

    x0, y0 = 12, 6
    ax.plot([x0, x0 + 50], [y0, y0], color="black", lw=2.2, zorder=9)
    for t_ in (0, 25, 50):
        ax.plot([x0 + t_, x0 + t_], [y0 - 1.4, y0 + 1.4], color="black", lw=1.5, zorder=9)
    ax.text(x0 + 25, y0 + 2.4, "50 m", ha="center", fontsize=9, zorder=9)
    ax.annotate("", xy=(nx * step - 12, ny * step - 8), xytext=(nx * step - 12, ny * step - 28),
                arrowprops=dict(arrowstyle="-|>", lw=2.2, color="black"), zorder=9)
    ax.text(nx * step - 12, ny * step - 4, "N", ha="center", fontsize=14, fontweight="bold", zorder=9)

    cnt = site["分类统计"]
    fig.suptitle("马丁的生命岛屿项目 · 现状建筑（轮廓修正版）", fontsize=18, y=0.982)
    fig.text(0.5, 0.950,
             f"房屋 {cnt.get('房屋', 0)} 栋（已按最小外接矩形规则化）· 棚墙 {cnt.get('棚墙', 0)} 条 · "
             f"构筑物 {cnt.get('构筑物', 0)} 个（<30 m²）· 高程 99.9–106.8 m",
             ha="center", fontsize=10.5, color="#444")
    ax.set_aspect("equal")
    ax.legend(handles=[Patch(facecolor="#8fb8d6", edgecolor="#16324a", label="房屋（含编号）"),
                       Patch(facecolor="none", edgecolor="#b06bd6", label="棚墙（细长条，非房屋）"),
                       plt.Line2D([], [], marker="o", ls="", mfc="#d9c05a", mec="#7a6a1f",
                                  label="构筑物（<30 m²）"),
                       plt.Line2D([], [], color="#1f7bb0", lw=2.4, label="水系")],
              loc="upper left", fontsize=9)
    ax.set_xlabel("东向 (m)"); ax.set_ylabel("北向 (m)")
    fig.tight_layout(rect=[0, 0, 1, 0.938])
    fig.savefig(out / "plan_fixed.png")
    plt.close(fig)

    # ── 图二：卫星校核 ──
    s_, th, A_, B_, c_img, span_img = fit_transform(site, img_p)
    im = Image.open(img_p).convert("RGB")
    W, H = im.size
    fig, ax = plt.subplots(figsize=(15, 12), dpi=130)
    ax.imshow(im)
    for b in site["现状建筑"]:
        q = proj(b["轮廓"], s_, th, A_, B_, ox, oy)
        if b["分类"] == "房屋":
            ax.plot(q[:, 0], q[:, 1], color="#00ff88", lw=1.6, zorder=5)
        elif b["分类"] == "棚墙":
            ax.plot(q[:, 0], q[:, 1], color="#ff5ce0", lw=1.2, zorder=5)
        else:
            ax.plot(q[:, 0], q[:, 1], "o", ms=3, mfc="none", mec="#ffd23f", mew=0.9, zorder=5)
        if b["分类"] == "房屋":
            c = proj([b["形心"]], s_, th, A_, B_, ox, oy)[0]
            ax.text(c[0], c[1], b["编号"], color="white", fontsize=8, ha="center", va="center", zorder=7)
    ax.set_xlim(0, W); ax.set_ylim(H, 0)
    ax.set_title(f"satellite check  s={s_:.2f}px/m  rot={math.degrees(th):.1f}deg", fontsize=12)
    ax.axis("off")
    fig.tight_layout()
    fig.savefig(out / "sat_check.png")
    plt.close(fig)
    print(f"-> plan_fixed.png / sat_check.png  s={s_:.2f}px/m theta={math.degrees(th):.2f}deg A={A_:.0f} B={B_:.0f}")


if __name__ == "__main__":
    main()
