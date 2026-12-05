#!/usr/bin/env python3
"""山地分块图按 3×3 切成 9 张放大图，字号加大，便于逐块看标高。

输出: out/九宫格_山地/块1.png … 块9.png、九宫格山地_总览.png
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
DIR = OUT / "九宫格_山地"

FILL = {"平台": "#f0c48a", "建筑": "#d8d8d4", "道路": "#b9bdc4",
        "山体绿化": "#cfe0c0", "绿化": "#dcead0", "剧场": "#d9a49c", "未命名": "#e2e2e2"}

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
    cw, ch = (xmax - xmin) / 3, (ymax - ymin) / 3

    DIR.mkdir(parents=True, exist_ok=True)

    def draw(ax, fs_z=10, fs_b=10, lw=0.8, bounds=None):
        for z in zones:
            v = z["多边形_m"]
            ax.add_patch(MplPoly(v, closed=True, fc=FILL.get(z["类别"], "#eee"),
                                 ec="#777", lw=lw, alpha=0.6, zorder=1))
            rp = Polygon(v).representative_point()
            ax.text(rp.x, rp.y, z["id"], fontsize=fs_z, ha="center", va="center",
                    zorder=3, clip_on=True, color="#333",
                    bbox=dict(fc="white", alpha=0.7, lw=0, pad=0.8))
        for b in blocks:
            cx, cy = b["中心"]
            if bounds and not (bounds[0] <= cx <= bounds[1] and bounds[2] <= cy <= bounds[3]):
                continue
            g = b.get("格_m", 10.0)
            ax.add_patch(Rectangle((cx - g / 2, cy - g / 2), g, g, fc="none",
                                   ec="#3f6a30", lw=0.7, alpha=0.75, zorder=2))
            ax.text(cx, cy + g * 0.13, b["id"], fontsize=fs_b if g >= 10 else fs_b - 1.5,
                    ha="center", va="center", color="#1f3a14", zorder=3, clip_on=True)
            ax.text(cx, cy - g * 0.20, f'{b["标高"]:+.2f}', fontsize=fs_b - 1.5 if g >= 10 else fs_b - 2.5,
                    ha="center", va="center", color="#7a4a12", zorder=3, clip_on=True)

    n = 0
    for row in range(3):
        for col in range(3):
            n += 1
            x0, x1 = xmin + col * cw, xmin + (col + 1) * cw
            y0, y1 = ymin + row * ch, ymin + (row + 1) * ch
            fig, ax = plt.subplots(figsize=(14, 9), dpi=200)
            draw(ax, bounds=(x0, x1, y0, y1))
            ax.add_patch(Rectangle((x0, y0), cw, ch, fc="none", ec="#c0392b", lw=1.8, zorder=5))
            ax.set_xlim(x0 - 0.8, x1 + 0.8)
            ax.set_ylim(y0 - 0.8, y1 + 0.8)
            ax.set_aspect("equal")
            ax.grid(alpha=0.2, lw=0.4)
            ax.set_title(f"块{n}（山地放大）　X {x0:.0f}–{x1:.0f} m　Y {y0:.0f}–{y1:.0f} m", fontsize=17)
            ax.set_xlabel("X (m)", fontsize=12)
            ax.set_ylabel("Y (m)", fontsize=12)
            ax.tick_params(labelsize=11)
            fig.tight_layout()
            fig.savefig(DIR / f"块{n}.png")
            plt.close(fig)
            print(DIR / f"块{n}.png")

    # 总览
    fig, ax = plt.subplots(figsize=(18, 11.5), dpi=180)
    draw(ax, fs_z=8, fs_b=4.0, lw=0.4)
    for i in range(1, 3):
        ax.axvline(xmin + i * cw, color="#c0392b", lw=1.6, zorder=6)
        ax.axhline(ymin + i * ch, color="#c0392b", lw=1.6, zorder=6)
    n = 0
    for row in range(3):
        for col in range(3):
            n += 1
            ax.text(xmin + (col + 0.5) * cw, ymin + (row + 0.5) * ch, f"块{n}",
                    fontsize=30, ha="center", va="center", color="#c0392b", alpha=0.5, zorder=7)
    ax.set_xlim(xmin - 2, xmax + 2)
    ax.set_ylim(ymin - 2, ymax + 2)
    ax.set_aspect("equal")
    ax.grid(alpha=0.12, lw=0.3)
    ax.set_title("山地分块九宫格索引（M001–M215）", fontsize=18)
    fig.tight_layout()
    p = DIR / "九宫格山地_总览.png"
    fig.savefig(p, bbox_inches="tight")
    plt.close(fig)
    print(p)


if __name__ == "__main__":
    main()
