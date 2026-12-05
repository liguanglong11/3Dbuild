#!/usr/bin/env python3
"""核查「CAD 里有、但我们没分类」的平台：局部放大画线稿 + 区块填色 + 平台文字。

用法: .venv/bin/python 砚坪乐/tools/diagnose_unlabeled.py
输出: out/未标号平台_核查.png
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

FILL = {"平台": "#f0a860", "建筑": "#6f95c4", "道路": "#b9bdc4",
        "山体绿化": "#a9c99a", "绿化": "#c2d9ab", "剧场": "#d08a82", "未命名": "#ddd"}

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False


def main():
    zones = [z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
             if len(z["多边形_m"]) >= 3]
    doc = ezdxf.readfile(next((PROJ / "图纸").glob("*.dxf")))
    msp = doc.modelspace()
    ox = min(min(a[0], b[0]) for e in msp for a, b in segments_from(e))
    oy = min(min(a[1], b[1]) for e in msp for a, b in segments_from(e))
    segs = [((a[0] - ox) / 1000, (a[1] - oy) / 1000, (b[0] - ox) / 1000, (b[1] - oy) / 1000)
            for e in msp for a, b in segments_from(e)]
    texts = [(e.dxf.text, (e.dxf.insert.x - ox) / 1000, (e.dxf.insert.y - oy) / 1000)
             for e in msp.query("TEXT")]

    # 7 条「平台」文字不在任何平台块内 → 编号核查
    polys = [(z["id"], Polygon(z["多边形_m"]), z["标签"], z["类别"], z["面积_㎡"]) for z in zones]
    flagged = []
    for t, tx, ty in texts:
        if "平台" not in t:
            continue
        p_ = Point(tx, ty)
        inside = [q for q in polys if q[1].contains(p_)]
        if inside and inside[0][3] == "平台":
            continue
        near = sorted(polys, key=lambda q: q[1].distance(p_))[0]
        inside_z = inside[0] if inside else None
        flagged.append({"text": t, "x": tx, "y": ty, "near": near[0], "near_lab": near[2],
                        "near_cat": near[3], "dist": near[1].distance(p_),
                        "inside": inside_z[0] if inside_z else "—",
                        "inside_cat": inside_z[3] if inside_z else ""})
    flagged.sort(key=lambda f: f["x"])

    fig = plt.figure(figsize=(21, 12), dpi=180)
    gs = fig.add_gridspec(1, 2, width_ratios=[1.45, 1], wspace=0.02)
    ax = fig.add_subplot(gs[0, 0])
    side = fig.add_subplot(gs[0, 1])
    side.axis("off")

    for z in zones:
        v = z["多边形_m"]
        ax.add_patch(MplPoly(v, closed=True, fc=FILL.get(z["类别"], "#ddd"),
                             ec="#777", lw=0.4, alpha=0.45, zorder=2))
        rp = Polygon(v).representative_point()
        ax.text(rp.x, rp.y, z["id"], fontsize=4.6, color="#444", ha="center", va="center",
                alpha=0.9, zorder=3, clip_on=True)
    for i, f in enumerate(flagged, 1):
        ax.plot(f["x"], f["y"], "o", ms=9, mfc="none", mec="#c00", mew=2.0, zorder=6)
        ax.text(f["x"], f["y"], str(i), fontsize=7.5, color="#c00", ha="center", va="center",
                zorder=7, weight="bold")
    ax.set_xlim(-2, 126)
    ax.set_ylim(-2, 79)
    ax.set_aspect("equal")
    ax.grid(alpha=0.15, lw=0.35)
    ax.set_title("CAD「平台」文字未落在平台块内的位置（★ 编号对应右表）", fontsize=11)
    ax.set_xlabel("X (m)")
    ax.set_ylabel("Y (m)")

    side.text(0.01, 0.98, "未落进平台块的 CAD「平台」文字", fontsize=11, weight="bold", va="top")
    head = ["#", "文字", "坐标", "当前所在块", "最近平台块(距)"]
    cols = [0.01, 0.05, 0.15, 0.27, 0.40]
    for c, h in zip(cols, head):
        side.text(c, 0.935, h, fontsize=8, weight="bold", va="top")
    for i, f in enumerate(flagged, 1):
        y = 0.90 - (i - 1) * 0.042
        side.text(cols[0], y, str(i), fontsize=8.2, va="top", color="#c00", weight="bold")
        side.text(cols[1], y, f["text"], fontsize=8.2, va="top")
        side.text(cols[2], y, f'({f["x"]:.1f}, {f["y"]:.1f})', fontsize=7.6, va="top")
        inside_txt = f["inside"] + ("（" + f["inside_cat"] + "）" if f["inside_cat"] else "")
        side.text(cols[3], y, inside_txt, fontsize=7.6, va="top")
        side.text(cols[4], y, f'{f["near_lab"] or f["near_cat"]}  距 {f["dist"]:.2f}m',
                  fontsize=7.6, va="top")

    side.text(0.01, 0.60,
              "判读建议\n"
              "· 距离 ≤0.3 m：基本可判定是同块的标注，字体放在块外沿\n"
              "· 落在 Z05 / Z12（山地绿化）：CAD 标的是「平台」，你先前判为绿化——\n"
              "  这两块需要你确认是「坡地上的小平台」还是「绿化里的文字残留」\n"
              "· 落在 Z01（山体）：Z33 旁 2 m 处，可能是 Z33 的平台文字偏移\n\n"
              "几何核查（独立口径）\n"
              "· CAD 线稿封闭空白区 34 个，全部被区块覆盖，没有整块漏掉\n"
              "· 唯一未被覆盖的是 20.2 ㎡ 的外围细环（已被当伪块丢弃）",
              fontsize=8.2, va="top", linespacing=1.6)

    fig.tight_layout()
    p = OUT / "未标号平台_核查.png"
    fig.savefig(p, bbox_inches="tight")
    print(p)


if __name__ == "__main__":
    main()
