#!/usr/bin/env python3
"""把总平面切成 3×3 九块，每块单独出图，便于逐块指定标高。

输出: out/九宫格/块1.png … 块9.png、out/九宫格/九宫格总览.png
"""
import json
import os
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly, Rectangle
from shapely.geometry import Polygon

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
DIR = OUT / "九宫格"

FILL = {"平台": "#f0c48a", "建筑": "#d8d8d4", "道路": "#b9bdc4",
        "山体绿化": "#c4d9b4", "绿化": "#d3e3c2", "剧场": "#d9a49c", "未命名": "#e2e2e2"}

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False


def main():
    zones = [z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
             if len(z["多边形_m"]) >= 3]
    blocks = json.loads((PROJ / "params" / "山地分块.json").read_text(encoding="utf-8"))["块"]

    xmin = min(p[0] for z in zones for p in z["多边形_m"])
    xmax = max(p[0] for z in zones for p in z["多边形_m"])
    ymin = min(p[1] for z in zones for p in z["多边形_m"])
    ymax = max(p[1] for z in zones for p in z["多边形_m"])
    W, H = xmax - xmin, ymax - ymin
    cw, ch = W / 3, H / 3

    DIR.mkdir(parents=True, exist_ok=True)

    def draw(ax, label=True, fs=13.0, bfs=9.0):
        for z in zones:
            v = z["多边形_m"]
            ax.add_patch(MplPoly(v, closed=True, fc=FILL.get(z["类别"], "#eee"),
                                 ec="#666", lw=0.7, alpha=0.55, zorder=1))
            rp = Polygon(v).representative_point()
            ax.text(rp.x, rp.y, z["id"], fontsize=fs, ha="center", va="center",
                    zorder=3, clip_on=True,
                    bbox=dict(fc="white", alpha=0.65, lw=0, pad=0.6))
        for b in blocks:
            cx, cy = b["中心"]
            g = b.get("格_m", 10.0)
            ax.add_patch(Rectangle((cx - g / 2, cy - g / 2), g, g, fc="none",
                                   ec="#4f7a3f", lw=0.35, alpha=0.5, zorder=2))
            ax.text(cx, cy, b["id"], fontsize=bfs - 1.0 if g < 10 else bfs, ha="center",
                    va="center", color="#2c4a1e", zorder=2.5, clip_on=True)

    # 1) 九块单图
    n = 0
    for row in range(3):
        for col in range(3):
            n += 1
            x0, x1 = xmin + col * cw, xmin + (col + 1) * cw
            y0, y1 = ymin + row * ch, ymin + (row + 1) * ch
            fig, ax = plt.subplots(figsize=(14, 9), dpi=200)
            draw(ax)
            ax.add_patch(Rectangle((x0, y0), cw, ch, fc="none", ec="#c0392b", lw=1.6, zorder=5))
            ax.set_xlim(x0 - 1, x1 + 1)
            ax.set_ylim(y0 - 1, y1 + 1)
            ax.set_aspect("equal")
            ax.grid(alpha=0.2, lw=0.4)
            ax.set_title(f"块{n}　X {x0:.0f}–{x1:.0f} m　Y {y0:.0f}–{y1:.0f} m", fontsize=17)
            ax.set_xlabel("X (m)")
            ax.set_ylabel("Y (m)")
            fig.tight_layout()
            fig.savefig(DIR / f"块{n}.png")
            plt.close(fig)
            print(DIR / f"块{n}.png")

    # 2) 总览
    fig, ax = plt.subplots(figsize=(18, 11.5), dpi=180)
    draw(ax, fs=9.0, bfs=4.2)
    for i in range(1, 3):
        ax.axvline(xmin + i * cw, color="#c0392b", lw=1.4, zorder=6)
        ax.axhline(ymin + i * ch, color="#c0392b", lw=1.4, zorder=6)
    n = 0
    for row in range(3):
        for col in range(3):
            n += 1
            ax.text(xmin + (col + 0.5) * cw, ymin + (row + 0.5) * ch, f"块{n}",
                    fontsize=30, ha="center", va="center", color="#c0392b", alpha=0.55, zorder=7)
    ax.set_xlim(xmin - 2, xmax + 2)
    ax.set_ylim(ymin - 2, ymax + 2)
    ax.set_aspect("equal")
    ax.grid(alpha=0.15, lw=0.3)
    ax.set_title("总平面九宫格（每块约 41.5 × 25.8 m）", fontsize=18)
    fig.tight_layout()
    p = DIR / "九宫格总览.png"
    fig.savefig(p, bbox_inches="tight")
    plt.close(fig)
    print(p)


if __name__ == "__main__":
    main()
