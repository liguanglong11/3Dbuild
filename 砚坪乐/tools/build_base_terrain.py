#!/usr/bin/env python3
"""连贯基底山地：用已标高的山地分块推测全场（含平台/道路/建筑下方）的基岩面。

输出:
  out/base_terrain.npz       全场 1 m 基底高程栅格
  out/基底地形_标注.png      等高线 + 推测值示意
"""
import json
import os
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from scipy.ndimage import gaussian_filter
from shapely.geometry import Polygon
from shapely.vectorized import contains as shp_contains

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
PARAMS = PROJ / "params"

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False


def main():
    zones = [z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
             if len(z["多边形_m"]) >= 3]
    blocks = json.loads((PARAMS / "山地分块.json").read_text(encoding="utf-8"))["块"]
    zmap = json.loads((OUT / "zmap.json").read_text(encoding="utf-8"))

    # 控制点：用户指定 + M001–M010（规则 0）
    ctrl = [b for b in blocks if b.get("来源") == "用户指定" or int(b["id"][1:]) <= 10]
    print(f"控制点 {len(ctrl)}（用户指定 {sum(1 for b in ctrl if b.get('来源')=='用户指定')}）")
    cx = np.array([b["中心"][0] for b in ctrl], float)
    cy = np.array([b["中心"][1] for b in ctrl], float)
    cz = np.array([b["标高"] for b in ctrl], float)

    lin = LinearNDInterpolator(np.column_stack([cx, cy]), cz)
    near = NearestNDInterpolator(np.column_stack([cx, cy]), cz)

    xmin = min(p[0] for z in zones for p in z["多边形_m"])
    xmax = max(p[0] for z in zones for p in z["多边形_m"])
    ymin = min(p[1] for z in zones for p in z["多边形_m"])
    ymax = max(p[1] for z in zones for p in z["多边形_m"])

    step = 1.0
    xs = np.arange(xmin, xmax + step, step)
    ys = np.arange(ymin, ymax + step, step)
    X, Y = np.meshgrid(xs, ys)

    H = lin(X, Y)
    H = np.where(np.isnan(H), near(X, Y), H)

    # 平台/道路/建筑/剧场下方：基底压到其面层以下（不穿透）
    cap_mask = np.zeros(H.shape, bool)
    for z in zones:
        if z["类别"] in ("山体绿化", "绿化"):
            continue
        zid = z["id"]
        if zid not in zmap:
            continue
        poly = Polygon(z["多边形_m"])
        if not poly.is_valid:
            continue
        inside = shp_contains(poly, X, Y)
        if not inside.any():
            continue
        cap = zmap[zid] - 0.55
        H = np.where(inside & (H > cap), cap, H)
        cap_mask |= inside

    H = gaussian_filter(H, sigma=1.2)

    # 基底格 B：已开发区（平台/道路/建筑/剧场）下方的 10 m 格，按行列编号
    dev = [Polygon(z["多边形_m"]) for z in zones if z["类别"] not in ("山体绿化", "绿化")]
    from shapely.ops import unary_union
    dev_u = unary_union(dev)
    cells_b = []
    n = 0
    yy = ymin
    while yy < ymax:
        xx = xmin
        while xx < xmax:
            sq = Polygon([(xx, yy), (xx + 10, yy), (xx + 10, yy + 10), (xx, yy + 10)])
            if sq.intersection(dev_u).area > 25:
                cx, cy = xx + 5, yy + 5
                iy = int(round((cy - ymin) / step))
                ix = int(round((cx - xmin) / step))
                if 0 <= iy < H.shape[0] and 0 <= ix < H.shape[1]:
                    cells_b.append({"id": f"B{len(cells_b) + 1:03d}",
                                    "中心": [round(cx, 1), round(cy, 1)],
                                    "标高": round(float(H[iy, ix]), 2),
                                    "类型": "平台/道路/建筑下方基底"})
            xx += 10
        yy += 10
    (PARAMS / "基底分块.json").write_text(
        json.dumps({"_说明": "已开发区下方的基底格（由已标高 M 块推测，且不高于面层-0.55）",
                    "块数": len(cells_b), "块": cells_b}, ensure_ascii=False, indent=1),
        encoding="utf-8")
    print(f"→ {PARAMS/'基底分块.json'}  {len(cells_b)} 个基底格")

    np.savez_compressed(OUT / "base_terrain.npz", x=xs, y=ys, h=H.astype(np.float32))
    print(f"→ {OUT/'base_terrain.npz'}  {H.shape}  范围 {H.min():.2f}~{H.max():.2f} m  覆盖平台下方 {cap_mask.sum()} 点")

    fig, ax = plt.subplots(figsize=(16, 10), dpi=170)
    for z in zones:
        v = z["多边形_m"]
        ax.add_patch(MplPoly(v, closed=True, fc="none", ec="#888", lw=0.5, alpha=0.6, zorder=1))
    cs = ax.contourf(X, Y, H, levels=24, cmap="YlGn", alpha=0.85, zorder=0)
    ax.contour(X, Y, H, levels=24, colors="#5a4a2a", linewidths=0.25, alpha=0.5, zorder=2)
    fig.colorbar(cs, ax=ax, shrink=0.7, label="基底标高 (m)")
    for b in blocks:
        if b.get("来源") != "用户指定":
            continue
        ax.plot(b["中心"][0], b["中心"][1], ".", ms=1.5, color="#c0392b", zorder=3)
    for b in cells_b:
        ax.text(b["中心"][0], b["中心"][1], f'{b["id"]} {b["标高"]:+.1f}', fontsize=4.2,
                ha="center", va="center", color="#1f4e79", zorder=4,
                bbox=dict(fc="white", alpha=0.55, lw=0, pad=0.4))
    ax.set_xlim(xmin - 2, xmax + 2)
    ax.set_ylim(ymin - 2, ymax + 2)
    ax.set_aspect("equal")
    ax.set_title("连贯基底山地（由已标高 M 块推测；平台/道路下方压至面层以下）", fontsize=13)
    ax.set_xlabel("X (m)")
    ax.set_ylabel("Y (m)")
    fig.tight_layout()
    p = OUT / "基底地形_标注.png"
    fig.savefig(p, bbox_inches="tight")
    plt.close(fig)
    print(p)


if __name__ == "__main__":
    main()
