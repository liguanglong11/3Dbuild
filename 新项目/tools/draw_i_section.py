#!/usr/bin/env python3
"""B02 屋面梁“工字形”截面示意：梁相对楼板既上反又下反。

行业叫法：梁的上反段（楼板顶以上）+ 下反段（楼板底以下），楼板夹在中间，
剖面呈“工”字。不是钢梁的 I 形截面。

用法：
  MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/draw_i_section.py --outdir 新项目/out
输出：out/立面图/B02_屋面梁_工字截面.png
"""
import argparse
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

HERE = Path(__file__).resolve().parent.parent


def draw(ax, H, B, up, down, slab, title):
    # z=0 梁底；下反段 0..down；楼板 down..down+slab；上反段 down+slab..H
    zs0 = down
    zs1 = down + slab
    ax.add_patch(Rectangle((-B / 2, 0), B, down, facecolor="#cfd8e3",
                           edgecolor="#2f4a63", lw=1.2, zorder=3))
    ax.add_patch(Rectangle((-1.15, zs0), 2.30, slab, facecolor="#b9c4cf",
                           edgecolor="#2f4a63", lw=1.2, zorder=2))
    if up > 1e-9:
        ax.add_patch(Rectangle((-B / 2, zs1), B, up, facecolor="#cfd8e3",
                               edgecolor="#2f4a63", lw=1.2, zorder=3))
    # 尺寸
    ax.annotate("", xy=(-B / 2 - 0.16, 0), xytext=(-B / 2 - 0.16, H),
                arrowprops=dict(arrowstyle="<->", color="#333"))
    ax.text(-B / 2 - 0.18, H / 2, f"H={H*1000:.0f}", rotation=90,
            va="center", ha="right", fontsize=9)
    ax.annotate("", xy=(-B / 2, -0.10), xytext=(B / 2, -0.10),
                arrowprops=dict(arrowstyle="<->", color="#333"))
    ax.text(0, -0.13, f"B={B*1000:.0f}", ha="center", va="top", fontsize=9)
    if up > 1e-9:
        ax.annotate("", xy=(B / 2 + 0.12, zs1), xytext=(B / 2 + 0.12, H),
                    arrowprops=dict(arrowstyle="<->", color="#b03a2e"))
        ax.text(B / 2 + 0.15, (zs1 + H) / 2, f"上反 {up*1000:.0f}",
                fontsize=8, color="#b03a2e", va="center")
    ax.annotate("", xy=(B / 2 + 0.12, 0), xytext=(B / 2 + 0.12, down),
                arrowprops=dict(arrowstyle="<->", color="#b03a2e"))
    ax.text(B / 2 + 0.15, down / 2, f"下反 {down*1000:.0f}",
            fontsize=8, color="#b03a2e", va="center")
    ax.annotate("", xy=(-1.15, zs0), xytext=(-1.15, zs1),
                arrowprops=dict(arrowstyle="<->", color="#2f6f9f"))
    ax.text(-1.25, (zs0 + zs1) / 2, f"板厚 {slab*1000:.0f}", rotation=90,
            fontsize=8, color="#2f6f9f", va="center", ha="right")
    ax.text(0, zs1 + slab / 2, "楼板", ha="center", va="center", fontsize=8,
            color="#2f4a63")
    ax.set_xlim(-1.42, 1.42)
    ax.set_ylim(-0.22, H + 0.10)
    ax.set_aspect("equal")
    ax.grid(alpha=0.12)
    ax.set_title(title, fontsize=10)
    ax.set_xlabel("沿 U2 / 梁宽 (m)"); ax.set_ylabel("标高 z (m)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    args = ap.parse_args()
    out = Path(args.outdir)
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False
    fig, ax = plt.subplots(figsize=(8.2, 6.0), dpi=150)
    draw(ax, 0.940, 0.391, 0.320, 0.570, 0.050,
         "B02 屋面梁工字形：上反 320 + 板厚 50 + 下反 570 = H940")
    fig.suptitle("B02 屋面梁“工字形”（28 根统一，用户指定）"
                 "\n中间宽条=楼板，上下窄条=上反/下反段；B=391 模型实测",
                 fontsize=12)
    fig.tight_layout(rect=[0, 0, 1, 0.9])
    p = out / "立面图" / "B02_屋面梁_工字截面.png"
    fig.savefig(p)
    print("→", p)


if __name__ == "__main__":
    main()
