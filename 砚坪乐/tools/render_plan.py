#!/usr/bin/env python3
"""出「带标号和命名的俯视图」：平面图 + 右侧区块/楼梯清单。

用法: .venv/bin/python 砚坪乐/tools/render_plan.py
输出: out/总平面_标注.png
"""
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stair_dirs import load_elev, up_pair as up_pair_z, low_high_ids  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

COLORS = {
    "平台": "#e2a860", "建筑": "#5a82b4", "道路": "#7e8288",
    "山体绿化": "#6a9a5e", "绿化": "#8fb46a", "剧场": "#b45046",
    "未命名": "#b0b0b0",
}

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False



def main():
    zones = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))
    stairs = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))["楼梯"]
    global ELEV
    ELEV = load_elev()
    zs = [z for z in zones["区块"] if len(z["多边形_m"]) >= 3]
    W, H = zones["场地尺寸_m"]

    fig = plt.figure(figsize=(21, 13.2), dpi=170)
    gs = fig.add_gridspec(1, 2, width_ratios=[1.62, 1], wspace=0.02)
    ax = fig.add_subplot(gs[0, 0])
    side = fig.add_subplot(gs[0, 1])
    side.axis("off")

    # 区块
    for z in zs:
        v = z["多边形_m"]
        ax.add_patch(MplPoly(v, closed=True, fc=COLORS.get(z["类别"], "#bbb"),
                             ec="#2b2b2b", lw=0.5, alpha=0.92, zorder=2))
        rp = Polygon(v).representative_point()   # 保证点落在多边形内部（环形块质心会跑出去）
        cx, cy = rp.x, rp.y
        big = z["面积_㎡"] >= 60
        txt = f'{z["id"]}\n{z["标签"] or "未命名"}' if big else z["id"]
        ax.text(cx, cy, txt, ha="center", va="center", fontsize=7.5 if big else 5.6,
                color="#111", zorder=5,
                bbox=dict(fc="white", alpha=0.72, lw=0, pad=1.2))

    # 楼梯：箭头从低端指向高端（有路径的按折线画）
    for s in stairs:
        low, high = up_pair_z(s, ELEV)
        if s.get("路径"):
            path = s["路径"]
            if low != path[0]:
                path = list(reversed(path))
            ax.plot([p[0] for p in path], [p[1] for p in path], color="#7a3fa8", lw=1.6, zorder=6)
            low, high = path[-2], path[-1]
        ax.annotate("", xy=high, xytext=low,
                    arrowprops=dict(arrowstyle="-|>", color="#7a3fa8", lw=1.6), zorder=6)
        mx, my = (low[0] + high[0]) / 2, (low[1] + high[1]) / 2
        ax.text(mx, my, f'{s["id"]}\n{s["踏步数"]}级', fontsize=5.8, color="#5b2a80",
                ha="center", va="center", zorder=7,
                bbox=dict(fc="white", alpha=0.88, lw=0, pad=0.8))

    ax.set_xlim(-2, W + 2)
    ax.set_ylim(-2, H + 2)
    ax.set_aspect("equal")
    ax.set_title("砚坪乐室外 · 总平面（标号 + 命名）", fontsize=15, pad=12)
    ax.set_xlabel("X (m)　—— 东")
    ax.set_ylabel("Y (m)　—— 北")
    ax.grid(alpha=0.18, lw=0.4)

    # 指北针 + 比例尺
    ax.annotate("", xy=(W - 6, H - 3), xytext=(W - 6, H - 13),
                arrowprops=dict(arrowstyle="-|>", color="k", lw=1.4))
    ax.text(W - 6, H - 2, "N", fontsize=11, ha="center", va="bottom", weight="bold")
    ax.plot([4, 24], [-1, -1], color="k", lw=2.2)
    ax.plot([4, 4], [-1.9, -0.1], color="k", lw=1.0)
    ax.plot([24, 24], [-1.9, -0.1], color="k", lw=1.0)
    ax.text(14, -2.8, "20 m", fontsize=8, ha="center")

    # 右侧：区块表（逐行画，避免等宽字体没中文）
    zs_sorted = sorted(zs, key=lambda x: x["id"])
    y0, dy = 0.985, 0.0232
    side.text(0.02, y0 + 0.012, "区块清单", fontsize=10, weight="bold", va="bottom")
    for i, z in enumerate(zs_sorted):
        y = y0 - i * dy
        c = "#b03a2e" if z["依据"].startswith("用户判读") else "#333"
        side.text(0.02, y, z["id"], fontsize=7.2, va="top", color=c)
        side.text(0.10, y, z["标签"] or "未命名", fontsize=7.2, va="top")
        side.text(0.255, y, f'{z["面积_㎡"]:.0f}', fontsize=7.2, va="top", ha="right")
    side.text(0.02, y0 - len(zs_sorted) * dy - 0.008,
              "红号 = 用户判读确认，黑号 = 文字命中", fontsize=6.8, color="#666", va="top")

    # 右侧：楼梯表
    x1 = 0.40
    side.text(x1, y0 + 0.012, "楼梯（级 / 水平长）", fontsize=10, weight="bold", va="bottom")
    for i, s_ in enumerate(stairs):
        y = y0 - i * dy
        side.text(x1, y, s_["id"], fontsize=7.6, va="top")
        side.text(x1 + 0.055, y, f'{s_["踏步数"]}级', fontsize=7.6, va="top")
        side.text(x1 + 0.115, y, f'{s_["水平长_m"]:.1f}m', fontsize=7.6, va="top")
        low_id, high_id = low_high_ids(s_, ELEV)
        side.text(x1 + 0.185, y, f'{low_id}→{high_id}',
                  fontsize=7.0, va="top", color="#444")

    # 图例（放右列楼梯表下方）
    ly = 0.40
    side.text(x1, ly + 0.02, "图例", fontsize=9, weight="bold", va="bottom")
    leg = [("平台", COLORS["平台"]), ("建筑", COLORS["建筑"]), ("道路", COLORS["道路"]),
           ("山体绿化", COLORS["山体绿化"]), ("绿化", COLORS["绿化"]), ("阶梯剧场", COLORS["剧场"])]
    for i, (name, col) in enumerate(leg):
        yy = ly - 0.012 - i * 0.028
        side.add_patch(MplPoly([[x1, yy], [x1 + 0.042, yy], [x1 + 0.042, yy - 0.021], [x1, yy - 0.021]],
                               closed=True, fc=col, ec="#333", lw=0.4,
                               transform=side.transAxes, clip_on=False))
        side.text(x1 + 0.055, yy - 0.004, name, fontsize=8.2, va="top", transform=side.transAxes)

    side.text(x1, 0.035,
              "紫色箭头 = 楼梯（S 编号，箭头指向踏步堆叠方向）\n"
              "标高口径见 docs/PROJECT.md 第十二～十八节",
              fontsize=7.2, va="bottom", transform=side.transAxes, color="#555")

    fig.tight_layout()
    p = OUT / "总平面_标注.png"
    fig.savefig(p, bbox_inches="tight")
    plt.close(fig)
    print(p)


if __name__ == "__main__":
    main()
