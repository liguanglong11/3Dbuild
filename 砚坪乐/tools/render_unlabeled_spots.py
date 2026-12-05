#!/usr/bin/env python3
"""7 处「平台」文字未落进平台块的逐处放大图 + 拼版，供用户逐处指定。

输出:
  out/未标号平台/P1…P7.png
  out/未标号平台/拼版.png
"""
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import ezdxf
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly
from shapely.geometry import Point, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_site_json import segments_from  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
DIR = OUT / "未标号平台"

FILL = {"平台": "#f0b070", "建筑": "#8aa8cc", "道路": "#c3c7cd",
        "山体绿化": "#b3d0a4", "绿化": "#caded8", "剧场": "#d99a92", "未命名": "#ddd"}

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False

PTS = [
    ("P1", 25.1, 24.0), ("P2", 32.3, 27.6), ("P3", 35.9, 27.8), ("P4", 44.8, 28.3),
    ("P5", 48.7, 28.6), ("P6", 69.9, 61.5), ("P7", 100.7, 44.3),
]


def load():
    zones = [z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
             if len(z["多边形_m"]) >= 3]
    doc = ezdxf.readfile(next((PROJ / "图纸").glob("*.dxf")))
    msp = doc.modelspace()
    ox = min(min(a[0], b[0]) for e in msp for a, b in segments_from(e))
    oy = min(min(a[1], b[1]) for e in msp for a, b in segments_from(e))
    segs = [((a[0] - ox) / 1000, (a[1] - oy) / 1000, (b[0] - ox) / 1000, (b[1] - oy) / 1000)
            for e in msp for a, b in segments_from(e)]
    stairs = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))["楼梯"]
    return zones, segs, stairs


def draw(ax, zones, segs, stairs, cx, cy, r, fs=8):
    for x1, y1, x2, y2 in segs:
        if max(x1, x2) < cx - r - 2 or min(x1, x2) > cx + r + 2:
            continue
        if max(y1, y2) < cy - r - 2 or min(y1, y2) > cy + r + 2:
            continue
        ax.plot([x1, x2], [y1, y2], color="#2b2b2b", lw=0.7, zorder=3)
    for z in zones:
        v = z["多边形_m"]
        ax.add_patch(MplPoly(v, closed=True, fc=FILL.get(z["类别"], "#ddd"),
                             ec="#666", lw=0.7, alpha=0.55, zorder=2))
        rp = Polygon(v).representative_point()
        if cx - r - 2 < rp.x < cx + r + 2 and cy - r - 2 < rp.y < cy + r + 2:
            ax.text(rp.x, rp.y, z["id"], fontsize=fs, ha="center", va="center",
                    bbox=dict(fc="white", alpha=0.8, lw=0, pad=1.0), zorder=5)
    for s in stairs:
        mx = (s["端点A"][0] + s["端点B"][0]) / 2
        my = (s["端点A"][1] + s["端点B"][1]) / 2
        if cx - r < mx < cx + r and cy - r < my < cy + r:
            ax.annotate("", xy=s["端点B"], xytext=s["端点A"],
                        arrowprops=dict(arrowstyle="-|>", color="#6a2f9e", lw=1.2), zorder=4)
            ax.text(mx, my + 0.8, f'{s["id"]} {s["踏步数"]}级', fontsize=fs - 0.5, color="#5b2a80",
                    ha="center", zorder=6, bbox=dict(fc="white", alpha=0.85, lw=0, pad=0.8))
    ax.plot(cx, cy, "o", ms=11, mfc="none", mec="#c00", mew=2.4, zorder=8)
    ax.set_xlim(cx - r, cx + r)
    ax.set_ylim(cy - r, cy + r)
    ax.set_aspect("equal")
    ax.grid(alpha=0.2, lw=0.3)


def main():
    zones, segs, stairs = load()
    DIR.mkdir(parents=True, exist_ok=True)
    files = []
    for pid, x, y in PTS:
        fig, ax = plt.subplots(figsize=(8, 8), dpi=150)
        draw(ax, zones, segs, stairs, x, y, 7.0)
        ax.set_title(f'{pid}　平台文字 @({x:.1f}, {y:.1f})　窗口 14×14 m　红圈=文字位置', fontsize=11)
        ax.set_xlabel("X (m)")
        ax.set_ylabel("Y (m)")
        fig.tight_layout()
        fp = DIR / f"{pid}.png"
        fig.savefig(fp)
        plt.close(fig)
        files.append(fp)
        print(fp)

    # 拼版 4×2
    fig, axes = plt.subplots(4, 2, figsize=(16, 28), dpi=120)
    for ax, (pid, x, y) in zip(axes.ravel(), PTS):
        draw(ax, zones, segs, stairs, x, y, 7.0, fs=6.5)
        ax.set_title(f'{pid}　平台 @({x:.1f}, {y:.1f})', fontsize=9)
        ax.set_xticks([])
        ax.set_yticks([])
    axes.ravel()[-1].axis("off")
    fig.suptitle("7 处未落进平台块的「平台」文字 · 逐处判读", fontsize=14)
    fig.tight_layout()
    sheet = DIR / "拼版.png"
    fig.savefig(sheet, bbox_inches="tight")
    plt.close(fig)
    print(sheet)


if __name__ == "__main__":
    main()
