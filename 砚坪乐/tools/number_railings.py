#!/usr/bin/env python3
"""围栏统一编号 + 总平面 3×3 九块出图。

「一组」= 一个立杆 + 它到下一根立杆的一段扶手。三类一起编一套连续号：
  平台栏杆（spec.园区构件.平台[].栏杆，按 平台→边→段）
  露台玻璃栏板（附加构件里 颜色=[198,212,216] 的玻璃板，每块 + 一根立柱为一组）
  楼梯扶手（按梯段左右两侧，每两根立柱之间为一段）

编号按空间顺序：先按九宫格块号（1..9，从西北起，行优先），块内先北（y 大）后南、先西后东。
输出：
  out/围栏编号.json          清单（编号/类型/宿主/边长/标高/中点/所在块）
  out/九宫格围栏/块1..9.png   带编号的分块图
  out/九宫格围栏/总览.png     全站编号总览 + 九宫格分界线
"""
import json
import math
import os
from pathlib import Path

os.environ.setdefault("MPLCONFIGDIR", "/tmp/mpl")

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Polygon as MplPoly, Rectangle

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
DIR = OUT / "九宫格围栏"
CX, CY = 62.2, 38.6

for cand in ["WenQuanYi Zen Hei", "Noto Sans CJK SC", "SimHei"]:
    if any(f.name == cand for f in font_manager.fontManager.ttflist) or cand == "WenQuanYi Zen Hei":
        try:
            font_manager.fontManager.addfont("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc")
        except Exception:
            pass
        plt.rcParams["font.sans-serif"] = [cand, "DejaVu Sans"]
        break
plt.rcParams["axes.unicode_minus"] = False


def spec_rel(p):
    return (p[0] - CX, p[1] - CY)


def load():
    return json.loads((OUT / "砚坪乐_渲染器规格.json").read_text(encoding="utf-8"))


def platform_groups(spec, stair_ends):
    C = spec["园区"]["园区构件"]
    rows = []
    for p in C.get("平台", []):
        poly = p.get("poly") or []
        if len(poly) < 3:
            continue
        top = p["标高"]
        r = p.get("栏杆") or {}
        rh = r.get("高_m", 1.05)
        rp = r.get("间距_m", 1.4)
        glass = r.get("材质") == "glass"
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 0.15:
                continue
            n = max(1, round(L / rp))
            for k in range(n):
                t0, t1 = k / n, (k + 1) / n
                xa, ya = a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0
                xb, yb = a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1
                if any((xa - q[0]) ** 2 + (ya - q[1]) ** 2 < rr * rr for q, rr in stair_ends):
                    continue
                if any((xb - q[0]) ** 2 + (yb - q[1]) ** 2 < rr * rr for q, rr in stair_ends):
                    continue
                rows.append({
                    "类型": "平台玻璃栏板" if glass else "平台栏杆",
                    "宿主": p["id"], "边": i + 1, "段": k + 1,
                    "长_m": round(math.hypot(xb - xa, yb - ya), 2),
                    "标高": round(top, 2),
                    "中点": [round((xa + xb) / 2, 2), round((ya + yb) / 2, 2)],
                    "高_m": rh,
                })
    return rows


def stair_groups(spec):
    rows = []
    for s in spec["园区"]["园区构件"].get("楼梯", []):
        path = s.get("路径") or []
        if len(path) < 2:
            continue
        w = s.get("宽_m", 1.2)
        za, zb = s["起点标高"], s["终点标高"]
        cum = [0.0]
        for i in range(1, len(path)):
            cum.append(cum[-1] + math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
        total = cum[-1] or 1.0

        def at(t):
            L = total * t
            for i in range(len(cum) - 1):
                if L <= cum[i + 1]:
                    f = (L - cum[i]) / max(1e-6, cum[i + 1] - cum[i])
                    return (path[i][0] + (path[i + 1][0] - path[i][0]) * f,
                            path[i][1] + (path[i + 1][1] - path[i][1]) * f)
            return tuple(path[-1])

        segN = max(2, round(total / 1.4))
        off = w / 2 - 0.07
        for side, sgn in (("左", 1), ("右", -1)):
            for k in range(segN):
                t0, t1 = k / segN, (k + 1) / segN
                q0, q1 = at(t0), at(t1)
                dx, dy = q1[0] - q0[0], q1[1] - q0[1]
                Ld = math.hypot(dx, dy) or 1.0
                px, py = -dy / Ld, dx / Ld
                x0, y0 = q0[0] + sgn * off * px, q0[1] + sgn * off * py
                x1, y1 = q1[0] + sgn * off * px, q1[1] + sgn * off * py
                rows.append({
                    "类型": "楼梯扶手", "宿主": s["id"], "边": side, "段": k + 1,
                    "长_m": round(math.hypot(x1 - x0, y1 - y0), 2),
                    "标高": round(za + (zb - za) * (t0 + t1) / 2, 2),
                    "中点": [round((x0 + x1) / 2, 2), round((y0 + y1) / 2, 2)],
                    "高_m": s.get("扶手高_m", 1.05),
                })
    return rows


def terrace_glass_groups(spec):
    rows = []
    for idx, it in enumerate(spec["园区"]["园区构件"].get("附加构件", [])):
        if it.get("类型") != "box":
            continue
        if it.get("颜色", [])[:3] != [198, 212, 216]:
            continue
        x, y, z = it["中心"]
        sx, sy, sz = it["尺寸"]
        rows.append({
            "类型": "露台玻璃栏板", "宿主": "Z09 屋面", "边": "-", "段": "-",
            "长_m": round(max(sx, sy), 2), "标高": round(z - sz / 2, 2),
            "中点": [round(x, 2), round(y, 2)], "高_m": round(sz, 2),
            "附加索引": idx,
        })
    return rows


def compute(spec):
    """返回带 块/编号 的围栏组清单（不画图，供 export_renderer_spec 内嵌进规格）。"""
    zones = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
    stair_ends = []
    for s in spec["园区"]["园区构件"].get("楼梯", []):
        path = s.get("路径") or []
        if len(path) >= 2:
            rr = s.get("宽_m", 1.2) / 2 - 0.05
            stair_ends.append((path[0], rr))
            stair_ends.append((path[-1], rr))
    rows = platform_groups(spec, stair_ends) + stair_groups(spec) + terrace_glass_groups(spec)
    # 九宫格按「围栏实际分布范围」切（含 3 m 余量），保证九块都有内容
    xs = [r["中点"][0] for r in rows]
    ys = [r["中点"][1] for r in rows]
    pad = 3.0
    xmin, xmax = min(xs) - pad, max(xs) + pad
    ymin, ymax = min(ys) - pad, max(ys) + pad
    cw, ch = (xmax - xmin) / 3, (ymax - ymin) / 3
    for r in rows:
        c = min(2, max(0, int((r["中点"][0] - xmin) / cw)))
        rr = min(2, max(0, int((ymax - r["中点"][1]) / ch)))
        r["块"] = rr * 3 + c + 1
    rows.sort(key=lambda r: (r["块"], -r["中点"][1], r["中点"][0]))
    for i, r in enumerate(rows, 1):
        r["编号"] = f"R{i:03d}"
    return rows


def attach(spec_path):
    """把围栏编号写进规格（园区构件.围栏编号），页面用它画标号，保证与九宫格图纸一致。"""
    spec_path = Path(spec_path)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    rows = compute(spec)
    spec["园区"]["园区构件"]["围栏编号"] = rows
    spec_path.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")
    return len(rows)


def main():
    spec = load()
    zones = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]

    stair_ends = []
    for s in spec["园区"]["园区构件"].get("楼梯", []):
        path = s.get("路径") or []
        if len(path) >= 2:
            rr = s.get("宽_m", 1.2) / 2 - 0.05
            stair_ends.append((path[0], rr))
            stair_ends.append((path[-1], rr))

    rows = compute(spec)
    xs = [r["中点"][0] for r in rows]
    ys = [r["中点"][1] for r in rows]
    pad = 3.0
    xmin, xmax = min(xs) - pad, max(xs) + pad
    ymin, ymax = min(ys) - pad, max(ys) + pad
    cw, ch = (xmax - xmin) / 3, (ymax - ymin) / 3

    DIR.mkdir(parents=True, exist_ok=True)
    (OUT / "围栏编号.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")

    plats = spec["园区"]["园区构件"].get("平台", [])
    blds = spec["园区"]["建筑"]
    ext = 1.5

    def draw(ax, x0, x1, y0, y1, fs_num=8.0, only_tile=None, title=""):
        for p in plats:
            poly = p.get("poly") or []
            if len(poly) >= 3:
                ax.add_patch(MplPoly(poly, closed=True, fc="#7fa8d0", ec="#4a7aa8", lw=0.8, alpha=0.14, zorder=1))
        for k, b in blds.items():
            poly = b["轮廓多边形_m"]
            ax.add_patch(MplPoly(poly, closed=True, fc="#d08a5a", ec="#a8663a", lw=1.0, alpha=0.20, zorder=1))
            cx = sum(q[0] for q in poly) / len(poly)
            cy = sum(q[1] for q in poly) / len(poly)
            ax.text(cx, cy, k, fontsize=13, ha="center", va="center", fontweight="bold", color="#8a4a20", zorder=2)
        for r in rows:
            if only_tile and r["块"] != only_tile:
                continue
            x, y = r["中点"]
            color = {"平台栏杆": "#c02020", "平台玻璃栏板": "#0a6a8a",
                     "露台玻璃栏板": "#7a2ac0", "楼梯扶手": "#1c7a2a"}[r["类型"]]
            ax.plot(x, y, "o", ms=3.0, color=color, zorder=5)
            ax.text(x, y, r["编号"][1:], fontsize=fs_num, color=color, ha="center", va="center",
                    bbox=dict(boxstyle="round,pad=0.10", fc="white", ec=color, lw=0.4, alpha=0.88), zorder=6)
        ax.set_xlim(x0, x1)
        ax.set_ylim(y0, y1)
        ax.set_aspect("equal")
        ax.grid(alpha=0.25)
        ax.set_title(title, fontsize=14)
        ax.set_xlabel("X 东 (m)")
        ax.set_ylabel("Y 北 (m)")

    for n in range(1, 10):
        r_, c_ = divmod(n - 1, 3)
        x0 = xmin + c_ * cw
        x1 = x0 + cw
        y1 = ymax - r_ * ch
        y0 = y1 - ch
        n_here = sum(1 for x in rows if x["块"] == n)
        fig, ax = plt.subplots(figsize=(15, 10))
        draw(ax, x0 - ext, x1 + ext, y0 - ext, y1 + ext, fs_num=9.5, only_tile=n,
             title=f"砚坪乐 · 围栏编号 第 {n} 块（{n_here} 组）")
        plt.tight_layout()
        plt.savefig(DIR / f"块{n}.png", dpi=150)
        plt.close(fig)

    fig, ax = plt.subplots(figsize=(26, 15))
    draw(ax, xmin - ext, xmax + ext, ymin - ext, ymax + ext, fs_num=5.6,
         title=f"砚坪乐 · 围栏统一编号 总览（共 {len(rows)} 组；红=平台栏杆 蓝绿=平台玻璃 紫=露台玻璃 绿=楼梯扶手）")
    for c_ in (1, 2):
        ax.axvline(xmin + c_ * cw, color="#333", lw=1.2, ls="--", alpha=0.7)
    for r_ in (1, 2):
        ax.axhline(ymax - r_ * ch, color="#333", lw=1.2, ls="--", alpha=0.7)
    for n in range(1, 10):
        r_, c_ = divmod(n - 1, 3)
        ax.text(xmin + c_ * cw + 1.2, ymax - r_ * ch - 1.2, f"第{n}块", fontsize=16, color="#333", fontweight="bold")
    plt.tight_layout()
    plt.savefig(DIR / "总览.png", dpi=130)
    plt.close(fig)

    import collections
    print("共", len(rows), "组", collections.Counter(r["类型"] for r in rows).most_common())
    print("分块", collections.Counter(r["块"] for r in rows).most_common())
    n = attach(OUT / "砚坪乐_渲染器规格.json")
    print("已写回规格：园区构件.围栏编号", n, "组")
    print("输出", DIR, "与", OUT / "围栏编号.json")


if __name__ == "__main__":
    main()
