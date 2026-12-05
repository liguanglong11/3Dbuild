#!/usr/bin/env python3
"""山地分块：把山地区域切成正方形块、编号、给最高标高，再生成连续曲面参数。

输出:
  params/山地分块.json      网格、最高标高、每块 id/中心/标高
  out/山地分块_标注.png     带编号和高程的平面
"""
import json
import math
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
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
PARAMS = PROJ / "params"
CELL = 10.0

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False


def idw(x, y, pts, vals, power=2.0):
    num = den = 0.0
    for (px, py), v in zip(pts, vals):
        d2 = (x - px) ** 2 + (y - py) ** 2 + 1e-6
        w = 1.0 / d2 ** (power / 2)
        num += w * v
        den += w
    return num / den


def main():
    zones = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
    zmap = json.loads((OUT / "zmap.json").read_text(encoding="utf-8"))
    fx = json.loads((PARAMS / "固定标高.json").read_text(encoding="utf-8"))
    hill_ids = set(fx.get("山地", []))

    hills = [Polygon(z["多边形_m"]) for z in zones if z["id"] in hill_ids and len(z["多边形_m"]) >= 3]
    built = [Polygon(z["多边形_m"]) for z in zones
             if z["id"] not in hill_ids and len(z["多边形_m"]) >= 3]
    # 只保留真正的坡地：山地多边形减去已开发的地块，避免把平台/道路也切块
    hill = unary_union(hills).difference(unary_union(built)).buffer(-0.2)
    minx, miny, maxx, maxy = hill.bounds

    # 控制点：所有已知标高的平台/建筑（不含山地）
    pts, vals = [], []
    for z in zones:
        if z["id"] in hill_ids or len(z["多边形_m"]) < 3:
            continue
        if z["id"] in zmap:
            v = z["多边形_m"]
            pts.append((sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v)))
            vals.append(zmap[z["id"]])

    developed = unary_union([Polygon(z["多边形_m"]) for z in zones
                            if z["id"] not in hill_ids and len(z["多边形_m"]) >= 3])

    cells = []
    n = 0
    y = miny
    while y < maxy:
        x = minx
        while x < maxx:
            sq = Polygon([(x, y), (x + CELL, y), (x + CELL, y + CELL), (x, y + CELL)])
            inter = sq.intersection(hill)
            if inter.area > CELL * CELL * 0.3:
                cx, cy = x + CELL / 2, y + CELL / 2
                n += 1
                cid = f"M{n:03d}"
                # 贴近建筑/平台的块细分 2×2
                near = sq.distance(developed) <= 8.0 and cy >= 13.0
                if near:
                    sub = CELL / 2
                    for k, (dx, dy) in enumerate([(0, 0), (sub, 0), (0, sub), (sub, sub)]):
                        scx, scy = x + dx + sub / 2, y + dy + sub / 2
                        sh = idw(scx, scy, pts, vals)
                        cells.append({"id": f"{cid}{'abcd'[k]}", "中心": [round(scx, 1), round(scy, 1)],
                                      "标高": round(sh, 2), "格_m": sub,
                                      "覆盖比": round(inter.area / (CELL * CELL), 2)})
                else:
                    h = idw(cx, cy, pts, vals)
                    cells.append({"id": cid, "中心": [round(cx, 1), round(cy, 1)],
                                  "标高": round(h, 2), "格_m": CELL,
                                  "覆盖比": round(inter.area / (CELL * CELL), 2)})
            x += CELL
        y += CELL

    # 统一连续编号：按 Y 升序、X 升序，M001 起
    cells.sort(key=lambda c: (round(c["中心"][1], 1), round(c["中心"][0], 1)))
    for i, c in enumerate(cells, 1):
        c["id"] = f"M{i:03d}"

    # 用户指定：M001–M010（最南一排 10 块）标高 0
    for c in cells:
        if int(c["id"][1:]) <= 10:
            c["标高"] = 0.0

    hmax = max(c["标高"] for c in cells) if cells else 0.0
    ceil_val = math.ceil(hmax / 0.5) * 0.5
    for c in cells:
        c["标高"] = round(min(c["标高"], ceil_val), 2)

    # 用户逐块指定的标高（params/山地分块_用户标高.json）：覆盖插值
    ov_path = PARAMS / "山地分块_用户标高.json"
    n_ov = 0
    if ov_path.exists():
        ov = json.loads(ov_path.read_text(encoding="utf-8")).get("标高", {})
        for c in cells:
            if c["id"] in ov:
                c["标高"] = round(float(ov[c["id"]]), 2)
                c["来源"] = "用户指定"
                n_ov += 1
        print(f"用户指定标高: {n_ov} 块")
        import math as _m
        ceil_val = _m.ceil(max(c["标高"] for c in cells) / 0.5) * 0.5

    data = {"网格_m": CELL, "最高标高": ceil_val,
            "说明": "山地按 10×10 m 分块编号；块标高取周围平台/建筑 IDW 插值并封顶到最高标高；模型据此生成连续曲面",
            "块数": len(cells), "块": cells}
    (PARAMS / "山地分块.json").write_text(json.dumps(data, ensure_ascii=False, indent=1),
                                         encoding="utf-8")
    print(f"→ {PARAMS/'山地分块.json'}  {len(cells)} 块，最高 {ceil_val} m")

    # 图
    fig, ax = plt.subplots(figsize=(18, 11.5), dpi=170)
    for z in zones:
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        fc = "#c4d9b4" if z["id"] in hill_ids else "#e6e6e0"
        ax.add_patch(MplPoly(v, closed=True, fc=fc, ec="#888", lw=0.4, alpha=0.5, zorder=1))
    for c in cells:
        cx, cy = c["中心"]
        g = c.get("格_m", CELL)
        ax.add_patch(plt.Rectangle((cx - g / 2, cy - g / 2), g, g,
                                   fc="none", ec="#5a7f4a", lw=0.45, alpha=0.8, zorder=2))
        ax.text(cx, cy + g * 0.12, c["id"], fontsize=4.4 if g < CELL else 5.0,
                ha="center", color="#2f4a22", zorder=3)
        ax.text(cx, cy - g * 0.18, f'{c["标高"]:+.2f}', fontsize=4.0 if g < CELL else 4.6,
                ha="center", color="#6b4a2a", zorder=3)
    ax.set_xlim(-2, 126)
    ax.set_ylim(-2, 79)
    ax.set_aspect("equal")
    ax.grid(alpha=0.12, lw=0.3)
    ax.set_title(f"山地分块（{CELL:.0f}×{CELL:.0f} m，最高 +{ceil_val:.1f} m）· 编号 + 块标高", fontsize=13)
    ax.set_xlabel("X (m)")
    ax.set_ylabel("Y (m)")
    fig.tight_layout()
    p = OUT / "山地分块_标注.png"
    fig.savefig(p, bbox_inches="tight")
    plt.close(fig)
    print(p)


if __name__ == "__main__":
    main()
