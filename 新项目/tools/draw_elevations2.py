#!/usr/bin/env python3
"""四立面图（按构件数据画，不再靠模型投影）。

每栋四个方向：横轴 = 沿立面位置，纵轴 = 标高。
画：墙体（分层）、洞口（窗/门）、柱、楼板线。
数据源：构件清单_当前.json + placement_final.json

用法：
    MPLCONFIGDIR=... .venv/bin/python 新项目/tools/draw_elevations2.py 新项目/out -o 新项目/out
输出 out/立面图/<编号>_四立面.png
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path


def load(p):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out
    (dest / "立面图").mkdir(parents=True, exist_ok=True)

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    comp = load(out / "构件清单_当前.json")
    plan = load(out / "placement_final.json")
    B = {b["编号"]: b for b in plan["建筑"]}

    for code, c in comp.items():
        b = B.get(code)
        if not b:
            continue
        Lb, Wb = b["外接矩形_m"][0], b["外接矩形_m"][1]
        walls = [w for w in c["墙"]]
        cols = c["柱"]
        slabs = c["楼板"]
        if not walls:
            continue

        facades = [("长边A（东南）", "长边A", Wb), ("长边B（西北）", "长边B", Wb),
                   ("短边A（东北）", "短边A", Lb), ("短边B（西南）", "短边B", Lb)]
        fig, axes = plt.subplots(2, 2, figsize=(16, 10), dpi=130)
        for ax, (title, fname, span) in zip(axes.flat, facades):
            ws = [w for w in walls if w["立面"] == fname]
            if not ws:
                ax.set_axis_off()
                ax.text(.5, .5, "无数据", ha="center", transform=ax.transAxes)
                continue
            # 墙体
            for w in ws:
                u0, u1 = w["跨"]
                z0, z1 = w["标高_m"]
                ax.add_patch(Rectangle((u0, z0), u1 - u0, z1 - z0,
                                       facecolor="#c9cdd3" if w["承重"] else "#dde1e6",
                                       edgecolor="#5a626b", lw=0.6, zorder=2))
                for o in w.get("洞口", []):
                    ow = float(o.get("宽_m") or 0)
                    oh = float(o.get("高_m") or 0)
                    if ow <= 0 or oh <= 0:
                        continue
                    ou = float(o.get("中心_沿立面_m") or (u0 + u1) / 2)
                    sill = float(o.get("底标高_m") or 0)
                    door = o.get("类型") == "门"
                    ax.add_patch(Rectangle((ou - ow / 2, sill), ow, oh,
                                           facecolor="#f6c98a" if door else "#ffffff",
                                           edgecolor="#a4541c" if door else "#2f4a63",
                                           lw=1.0, zorder=4))
                    if ow >= 1.0 and oh >= 1.2:
                        ax.text(ou, sill + oh / 2, f"{ow:.1f}×{oh:.1f}", ha="center", va="center",
                                fontsize=5.2, color="#44546a", zorder=5)
            # 柱：只画**立在这一面**的柱（贴近该立面线的），否则 56 根会糊满立面
            zmax = max(w["标高_m"][1] for w in ws)
            is_long = fname.startswith("长")
            line = (Wb / 2 if fname == "长边A" else -Wb / 2) if is_long else \
                   (Lb / 2 if fname == "短边A" else -Lb / 2)
            for x in cols:
                near = abs((x["v"] if is_long else x["u"]) - line) < 1.2
                if not near:
                    continue
                p = x["u"] if is_long else x["v"]
                cw = x["截面_m"][0]
                ax.add_patch(Rectangle((p - cw / 2, 0), cw, x["高_m"],
                                       facecolor="#fe8a63", edgecolor="#7a2e17", lw=0.5,
                                       alpha=0.85, zorder=1))
            # 楼板线
            for s in slabs:
                z = s["标高_m"][0]
                if z > 0.05:
                    ax.axhline(z, color="#6a8f5f", lw=1.0, ls="--", alpha=0.8, zorder=6)
            u0 = min(w["跨"][0] for w in ws)
            u1 = max(w["跨"][1] for w in ws)
            ax.set_xlim(u0 - 2, u1 + 2)
            ax.set_ylim(-0.6, zmax + 1.2)
            ax.set_aspect("equal")
            ax.grid(alpha=0.12, lw=0.4)
            ax.set_title(f"{code} · {title}    长 {u1-u0:.1f} m   高 {zmax:.2f} m", fontsize=9.5, loc="left")
            ax.set_xlabel("沿立面 (m)", fontsize=8)
            ax.set_ylabel("标高 (m)", fontsize=8)
            ax.tick_params(labelsize=7)

        nwin = sum(1 for w in walls for o in w.get("洞口", []) if o.get("类型") != "门")
        ndoor = sum(1 for w in walls for o in w.get("洞口", []) if o.get("类型") == "门")
        fig.suptitle(f"{code} 四立面图（构件数据绘制）   窗 {nwin} / 门 {ndoor}", fontsize=14)
        fig.tight_layout(rect=[0, 0, 1, 0.95])
        png = dest / "立面图" / f"{code}_四立面.png"
        fig.savefig(png)
        plt.close(fig)
        print(f"→ {png}  （窗 {nwin} / 门 {ndoor}）")


if __name__ == "__main__":
    main()
