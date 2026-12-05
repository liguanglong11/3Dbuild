#!/usr/bin/env python3
"""标高剖面示意：Z04 → S03 → Z40 → S04 → Z09 楼顶 → Z11，验证两条约束。"""
import json
import math
import os
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [cand]
        break
plt.rcParams["axes.unicode_minus"] = False


def main():
    e = json.loads((OUT / "elevations.json").read_text(encoding="utf-8"))["标高"]
    z = {x["id"]: x for x in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]}

    def c(zid):
        v = z[zid]["多边形_m"]
        return (sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v))

    chain = ["Z04", "Z40", "Z09", "Z11"]
    pts = [c(k) for k in chain]
    dist = [0.0]
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        dist.append(dist[-1] + math.hypot(x2 - x1, y2 - y1))

    fig, ax = plt.subplots(figsize=(14, 7), dpi=170)
    ax.axhline(e["Z09roof"], color="#c0392b", ls="--", lw=1.4, zorder=1)
    ax.text(dist[-1], e["Z09roof"] + 0.15, f'Z09 楼顶 = Z11 = {e["Z09roof"]:.2f} m',
            color="#c0392b", ha="right", va="bottom", fontsize=10)

    # 平台台面
    for i, k in enumerate(chain):
        if k == "Z11":
            x0, x1 = dist[i] - 3.0, dist[i] + 3.0
        else:
            x0, x1 = dist[i] - 1.4, dist[i] + 1.4
        ax.plot([x0, x1], [e[k], e[k]], color="#c98f3f", lw=7, solid_capstyle="butt", zorder=3)
        ax.text(dist[i], e[k] - 0.45, f'{k} {e[k]:.2f}', ha="center", fontsize=9, color="#7a4a12")

    # Z09 建筑（底 Z04，高 3.0）
    x9 = dist[2]
    base = e["Z04"]
    ax.add_patch(plt.Rectangle((x9 - 2.2, base), 4.4, 3.0, fc="#eeeeea", ec="#333", lw=1.2, zorder=2))
    ax.text(x9, base + 1.5, "Z09\n1F", ha="center", va="center", fontsize=9)

    # 楼梯：S03 Z04→Z40；S04 Z40→Z09roof
    def steps(x0, x1, z0, z1, n=10, color="#6a2f9e"):
        xs, ys = [], []
        for i in range(n):
            a = x0 + (x1 - x0) * i / n
            b = x0 + (x1 - x0) * (i + 1) / n
            zt = z0 + (z1 - z0) * (i + 1) / n
            xs += [a, b]
            ys += [zt, zt]
        ax.plot(xs, ys, color=color, lw=2.0, zorder=4)

    steps(dist[0] + 1.4, dist[1] - 1.4, e["Z04"], e["Z40"])
    ax.text((dist[0] + dist[1]) / 2, (e["Z04"] + e["Z40"]) / 2 + 0.5,
            "S03\n10级 1.50", ha="center", fontsize=8.5, color="#4b1f70")
    steps(dist[1] + 1.4, dist[2] - 2.2, e["Z40"], e["Z09roof"])
    ax.text((dist[1] + dist[2]) / 2, (e["Z40"] + e["Z09roof"]) / 2 + 0.5,
            "S04\n10级 1.50", ha="center", fontsize=8.5, color="#4b1f70")

    ax.set_xlim(-4, dist[-1] + 6)
    ax.set_ylim(4.5, 11.5)
    ax.set_xlabel("沿剖面距离 (m)　Z04 → Z40 → Z09 → Z11")
    ax.set_ylabel("相对标高 (m)")
    ax.set_title("标高剖面：Z04 → S03 → Z40 → S04 → Z09 楼顶 = Z11")
    ax.grid(alpha=0.2, lw=0.4)
    fig.tight_layout()
    p = OUT / "标高剖面_Z04-Z11.png"
    fig.savefig(p, bbox_inches="tight")
    plt.close(fig)
    print(p)


if __name__ == "__main__":
    main()
