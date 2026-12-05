#!/usr/bin/env python3
"""梁—柱平面图：按标高分层，每根梁两端落在柱上（用 梁_柱网校正.csv）。

用法：
  MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/draw_beam_plan.py \
      --building B02 --outdir 新项目/out
输出：out/立面图/B02_梁柱平面_校正.png
"""
import argparse, csv, json, math
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Polygon, Rectangle

HERE = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--building", default="B02")
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--beams", default=str(HERE / "out/梁_柱网校正.csv"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单_柱墙校正.json"))
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    args = ap.parse_args()
    out = Path(args.outdir)
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    B = {b["编号"]: b for b in plan["建筑"]}[args.building]
    comp = json.loads(Path(args.components).read_text(encoding="utf-8"))[args.building]
    with Path(args.beams).open(encoding="utf-8-sig") as f:
        beams = [r for r in csv.DictReader(f) if r["建筑"] == args.building]
    L, W, ang = (float(x) for x in B["外接矩形_m"])
    a = math.radians(ang)
    U2 = (math.cos(a), math.sin(a)); N2 = (-math.sin(a), math.cos(a))
    c = B["形心_局部"]

    def loc(p):
        return ((p[0] - c[0]) * U2[0] + (p[1] - c[1]) * U2[1],
                (p[0] - c[0]) * N2[0] + (p[1] - c[1]) * N2[1])

    zs_all = sorted(float(b["标高_z"]) for b in beams)
    levels = []
    for z in zs_all:
        if not levels or abs(z - levels[-1]) > 0.2:
            levels.append(z)
    fig, axes = plt.subplots(len(levels), 1, figsize=(24, 3.6 * len(levels) + 0.8),
                             dpi=140, squeeze=False)
    colors = ["#2f6f9f", "#3f8f5f", "#8a5a9f"]
    for ax, z in zip(axes.flat, levels):
        grp = [b for b in beams
               if min(levels, key=lambda q: abs(float(b["标高_z"]) - q)) == z]
        uv = [loc(p) for p in B["轮廓_局部"]]
        ax.add_patch(Polygon(uv, closed=True, fill=False, edgecolor="#333", lw=1.0))
        # 柱
        for x in comp["柱"]:
            cw, ch = x["截面_m"]
            ax.add_patch(Rectangle((x["u"] - cw / 2, x["v"] - ch / 2), cw, ch,
                                   facecolor="#f08a62", edgecolor="#7a2e17",
                                   lw=0.5, zorder=4))
        # 梁
        for b in grp:
            u0, v0 = float(b["端1_u"]), float(b["端1_v"])
            u1, v1 = float(b["端2_u"]), float(b["端2_v"])
            ax.plot([u0, u1], [v0, v1], color=colors[levels.index(z) % 3],
                    lw=2.2, solid_capstyle="round", zorder=3)
            ax.text((u0 + u1) / 2, (v0 + v1) / 2 + 0.35, b["编号"].split("-")[-1],
                    ha="center", va="bottom", fontsize=5.2, color="#1f3a52", zorder=5)
        ax.set_aspect("equal")
        ax.set_xlim(-L / 2 - 3, L / 2 + 3)
        ax.set_ylim(-W / 2 - 2.0, W / 2 + 2.0)
        ax.grid(alpha=0.12)
        ax.set_ylabel("沿 N2 (m)", fontsize=8)
        ax.tick_params(labelsize=7)
        n_ok = sum(1 for b in grp if b["柱1"] and b["柱2"])
        ax.set_title(f"{args.building} 梁—柱（z≈{z:.2f} m）  {len(grp)} 根梁，"
                     f"挂柱 {n_ok}/{len(grp)}", fontsize=10, loc="left")
    axes.flat[-1].set_xlabel("沿 U2 (m)", fontsize=8)
    handles = [Line2D([0], [0], color="#f08a62", lw=6, label="柱（截面）"),
               Line2D([0], [0], color="#2f6f9f", lw=2.2, label="梁（两端落在柱上）")]
    axes.flat[0].legend(handles=handles, loc="upper right", fontsize=7)
    fig.suptitle(f"{args.building} 梁柱关系（按标高分层，编号 B###）", fontsize=13)
    fig.tight_layout(rect=[0, 0, 1, 0.97])
    p = out / "立面图" / f"{args.building}_梁柱平面_校正.png"
    fig.savefig(p)
    print("→", p)


if __name__ == "__main__":
    main()
