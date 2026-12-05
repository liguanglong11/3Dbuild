#!/usr/bin/env python3
"""柱墙关系平面图：四角柱 + 墙夹在两柱之间（用柱墙校正后的构件清单）。

用法：
  MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/draw_column_plan.py \
      --building B02 --components 新项目/out/构件清单_柱墙校正.json --outdir 新项目/out
输出：out/立面图/B02_柱墙平面_校正.png
"""
import argparse, json, math
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle

HERE = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--building", default="B02")
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单_柱墙校正.json"))
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    args = ap.parse_args()
    out = Path(args.outdir)
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    B = {b["编号"]: b for b in plan["建筑"]}[args.building]
    comp = json.loads(Path(args.components).read_text(encoding="utf-8"))[args.building]
    L, W, ang = (float(x) for x in B["外接矩形_m"])
    a = math.radians(ang)
    U2 = (math.cos(a), math.sin(a)); N2 = (-math.sin(a), math.cos(a))
    c = B["形心_局部"]

    def loc(p):
        return ((p[0] - c[0]) * U2[0] + (p[1] - c[1]) * U2[1],
                (p[0] - c[0]) * N2[0] + (p[1] - c[1]) * N2[1])

    fig, ax = plt.subplots(figsize=(22, 5.6), dpi=140)
    # 轮廓
    uv = [loc(p) for p in B["轮廓_局部"]]
    ax.add_patch(Polygon(uv, closed=True, fill=False, edgecolor="#333", lw=1.2))
    # 首层墙：夹在柱之间
    for w in comp["墙"]:
        if abs(w["标高_m"][0]) > 0.01:
            continue
        u0, u1 = w["跨"]
        f = w["立面"]
        if f == "长边A":
            ax.plot([u0, u1], [W / 2, W / 2], color="#6b7a8c", lw=4, solid_capstyle="butt")
        elif f == "长边B":
            ax.plot([u0, u1], [-W / 2, -W / 2], color="#6b7a8c", lw=4, solid_capstyle="butt")
        elif f == "短边A":
            ax.plot([L / 2, L / 2], [u0, u1], color="#6b7a8c", lw=4, solid_capstyle="butt")
        else:
            ax.plot([-L / 2, -L / 2], [u0, u1], color="#6b7a8c", lw=4, solid_capstyle="butt")
    # 柱
    corners = {(round(L / 2, 3), round(W / 2, 3)), (round(L / 2, 3), round(-W / 2, 3)),
               (round(-L / 2, 3), round(W / 2, 3)), (round(-L / 2, 3), round(-W / 2, 3))}
    for x in comp["柱"]:
        key = (round(x["u"], 3), round(x["v"], 3))
        is_corner = key in corners
        cw, ch = x["截面_m"]
        ax.add_patch(Rectangle((x["u"] - cw / 2, x["v"] - ch / 2), cw, ch,
                               facecolor="#d9480f" if is_corner else "#f08a62",
                               edgecolor="#7a2e17", lw=0.6, zorder=5))
        if is_corner:
            ax.text(x["u"], x["v"] + 0.55, x["id"], ha="center", fontsize=7,
                    color="#7a2e17", fontweight="bold", zorder=6)
    ax.set_aspect("equal")
    ax.set_xlim(-L / 2 - 4, L / 2 + 4)
    ax.set_ylim(-W / 2 - 2.5, W / 2 + 2.5)
    ax.grid(alpha=0.15)
    ax.set_xlabel("沿 U2 (m)"); ax.set_ylabel("沿 N2 (m)")
    ax.set_title(f"{args.building} 柱墙关系（首层，校正后）：深红=角柱，橙=其余柱，灰线=墙")
    fig.tight_layout()
    p = out / "立面图" / f"{args.building}_柱墙平面_校正.png"
    fig.savefig(p)
    print("→", p)


if __name__ == "__main__":
    main()
