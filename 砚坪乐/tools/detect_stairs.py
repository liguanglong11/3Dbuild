#!/usr/bin/env python3
"""识别图纸里的楼梯：踏步链 → 宽/级数/踏面深/水平长/高差，并挂接两端平台。

原理：楼梯符号 = 一串等长、等距、平行的短线（踏步）。
  - 成对判定：方向差 ≤5°、长度差 ≤0.08 m、法向间距 0.18–0.50 m、沿踏步方向对齐
  - 并查集成链；链内踏步 ≥4 且间距规整才算楼梯
  - 中间隔 >0.65 m 视为休息平台，拆成两跑

用法:
    .venv/bin/python 砚坪乐/tools/detect_stairs.py

输出:
    out/stairs.json      楼梯表（端点、宽、踏步数、水平长、高差、两端平台、上端推测）
    out/stairs_check.png 校对图
零随机。
"""
import json
import math
import os
import sys
from collections import defaultdict
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import ezdxf
import numpy as np
from shapely.geometry import LineString, Point, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_site_json import segments_from  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

TREAD_H = 0.15        # 踢面默认高（假定值，待确认）
MIN_TREADS = 3
SPACING_MIN, SPACING_MAX = 0.18, 0.50
GAP_SPLIT = 0.65      # 大于此空档 = 休息平台，拆跑
LEN_TOL = 0.08
ANG_TOL = 5.0
HILLY = ("山体绿化", "绿化")


def collect_segments(dxf):
    doc = ezdxf.readfile(dxf)
    msp = doc.modelspace()
    raw = []
    for e in msp:
        raw.extend(segments_from(e))
    ox = min(min(a[0], b[0]) for a, b in raw)
    oy = min(min(a[1], b[1]) for a, b in raw)
    segs = [((a[0] - ox) / 1000, (a[1] - oy) / 1000,
             (b[0] - ox) / 1000, (b[1] - oy) / 1000) for a, b in raw]
    texts = [(e.dxf.text, (e.dxf.insert.x - ox) / 1000, (e.dxf.insert.y - oy) / 1000)
             for e in msp.query("TEXT")]
    return segs, texts


def analyze(segs):
    items = []
    for x1, y1, x2, y2 in segs:
        L = math.hypot(x2 - x1, y2 - y1)
        if not (0.6 <= L <= 5.5):
            continue
        ang = math.atan2(y2 - y1, x2 - x1) % math.pi
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        n = (-math.sin(ang), math.cos(ang))
        items.append({"L": L, "ang": ang, "m": (mx, my), "n": n,
                      "t": mx * n[0] + my * n[1]})
    return items


def chain(items):
    parent = list(range(len(items)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for i in range(len(items)):
        a = items[i]
        for j in range(i + 1, len(items)):
            b = items[j]
            if abs(a["L"] - b["L"]) > LEN_TOL:
                continue
            da = abs(a["ang"] - b["ang"])
            da = min(da, math.pi - da)
            if math.degrees(da) > ANG_TOL:
                continue
            dt = abs(a["t"] - b["t"])
            if not (SPACING_MIN <= dt <= SPACING_MAX):
                continue
            along = abs((a["m"][0] - b["m"][0]) * math.cos(a["ang"]) +
                        (a["m"][1] - b["m"][1]) * math.sin(a["ang"]))
            if along > 0.5 * min(a["L"], b["L"]):
                continue
            ra, rb = find(i), find(j)
            if ra != rb:
                parent[rb] = ra

    comps = defaultdict(list)
    for i in range(len(items)):
        comps[find(i)].append(items[i])
    return [c for c in comps.values() if len(c) >= MIN_TREADS]


def to_flights(comp):
    comp = sorted(comp, key=lambda it: it["t"])
    groups, cur = [], [comp[0]]
    for prev, it in zip(comp, comp[1:]):
        if it["t"] - prev["t"] > GAP_SPLIT:
            groups.append(cur)
            cur = [it]
        else:
            cur.append(it)
    groups.append(cur)

    out = []
    for g in groups:
        if len(g) < MIN_TREADS:
            continue
        # 同一条踏步线若被画成两段重合线段，只算一根
        dedup = []
        for it in g:
            if not dedup or abs(it["t"] - dedup[-1]["t"]) > 0.12:
                dedup.append(it)
        g = dedup
        ts = [it["t"] for it in g]
        gaps = [b - a for a, b in zip(ts, ts[1:])]
        med = float(np.median(gaps))
        if not (SPACING_MIN <= med <= SPACING_MAX) or np.std(gaps) > 0.12:
            continue
        ang = float(np.median([it["ang"] for it in g]))
        n = (-math.sin(ang), math.cos(ang))   # 上行/下行方向（踏步堆叠方向）
        d = (math.cos(ang), math.sin(ang))    # 踏步长度方向
        w = float(np.median([it["L"] for it in g]))
        first, last = g[0], g[-1]
        # A = t 小的一端（内侧），B = 另一端
        pa = (first["m"][0] + n[0] * med * 0.5, first["m"][1] + n[1] * med * 0.5)
        pb = (last["m"][0] - n[0] * med * 0.5, last["m"][1] - n[1] * med * 0.5)
        out.append({
            "宽_m": round(w, 2),
            "踏步数": len(g),
            "踏面深_m": round(med, 3),
            "水平长_m": round(ts[-1] - ts[0] + med, 2),
            "方向_deg": round(math.degrees(ang), 1),
            "端点A": [round(pa[0], 2), round(pa[1], 2)],
            "端点B": [round(pb[0], 2), round(pb[1], 2)],
            "中心": [round(sum(it["m"][0] for it in g) / len(g), 2),
                     round(sum(it["m"][1] for it in g) / len(g), 2)],
            "_n": n,
            "_d": d,
        })
    return out


def zone_index(zones):
    """(id, polygon, 类别) 列表，按面积升序 → 小面优先。"""
    out = []
    for z in zones:
        v = z["多边形_m"]
        if len(v) < 3:
            continue
        poly = Polygon(v)
        if poly.is_empty:
            continue
        out.append((z["id"], poly, z["类别"], z["标签"]))
    out.sort(key=lambda t: t[1].area)
    return out


def zone_at(pt, idx):
    p = Point(pt)
    for zid, poly, cat, lab in idx:
        if poly.contains(p):
            return zid, cat, lab
    return None


def link_two(A_pt, B_pt, idx):
    """楼梯两端各取一个区块：按「到楼梯线段距离」排序，两端各取最近的、且不同块。"""
    seg = LineString([A_pt, B_pt])
    pa, pb = Point(A_pt), Point(B_pt)
    cand = []
    for zid, poly, cat, lab in idx:
        da, db = poly.distance(pa), poly.distance(pb)
        side = "A" if da <= db else "B"
        cand.append((poly.distance(seg), zid, cat, lab, side, round(min(da, db), 2)))
    cand.sort(key=lambda t: t[0])
    res = {"A": None, "B": None}
    for d, zid, cat, lab, side, near in cand:
        if res[side] is None and all(v is None or v["id"] != zid for v in res.values()):
            res[side] = {"id": zid, "类别": cat, "标签": lab, "端点距_m": near, "线距_m": round(d, 2)}
        if res["A"] and res["B"]:
            break
    for k in ("A", "B"):
        if res[k] is None:
            res[k] = {"id": "", "类别": "", "标签": "", "端点距_m": None, "线距_m": None}
    return res["A"], res["B"]


def link_end(pt, outward, perp, width, idx):
    """从端点沿 outward 方向探；探不到就取最近区块（≤3.5 m）。"""
    for dist in (0.15, 0.30, 0.50, 0.80, 1.20, 1.60, 2.20, 3.00, 4.00):
        for off in (0.0, -width * 0.3, width * 0.3):
            p = (pt[0] + outward[0] * dist + perp[0] * off,
                 pt[1] + outward[1] * dist + perp[1] * off)
            hit = zone_at(p, idx)
            if hit:
                return {"id": hit[0], "类别": hit[1], "标签": hit[2], "探距_m": dist}
    # 退路：最近区块
    p = Point(pt)
    best = None
    for zid, poly, cat, lab in idx:
        dist = poly.distance(p)
        if best is None or dist < best[0]:
            best = (dist, zid, cat, lab)
    if best and best[0] <= 3.5:
        return {"id": best[1], "类别": best[2], "标签": best[3], "探距_m": round(best[0], 2)}
    return {"id": "", "类别": "", "标签": "", "探距_m": None}


def main():
    data = json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))
    zones = data["区块"]
    dxf = next((PROJ / "图纸").glob("*.dxf"))
    segs, texts = collect_segments(dxf)
    idx = zone_index(zones)
    print(f"线段 {len(segs)}，区块 {len(idx)}")

    items = analyze(segs)
    comps = chain(items)
    flights = [f for c in comps for f in to_flights(c)]
    flights.sort(key=lambda f: -f["水平长_m"])
    print(f"踏步候选 {len(items)}，成链 {len(comps)}，楼梯跑 {len(flights)}")

    stairs = []
    for i, f in enumerate(flights, 1):
        n, d = f.pop("_n"), f.pop("_d")
        A, B = link_two(f["端点A"], f["端点B"], idx)
        # 上端推测：一端是山体/绿化、另一端不是 → 山侧为上
        up = "待定"
        if A["id"] and B["id"]:
            a_hill, b_hill = A["类别"] in HILLY, B["类别"] in HILLY
            if a_hill and not b_hill:
                up = "A端（山侧）"
            elif b_hill and not a_hill:
                up = "B端（山侧）"
            elif A["类别"] == "建筑" and B["类别"] != "建筑":
                up = "A端（建筑侧）"
            elif B["类别"] == "建筑" and A["类别"] != "建筑":
                up = "B端（建筑侧）"
        stairs.append({
            "id": f"S{i:02d}",
            **f,
            "A端": A,
            "B端": B,
            "高差_米": round(f["踏步数"] * TREAD_H, 2),
            "踢面高_米": TREAD_H,
            "上端_推测": up,
            "依据": "踏步线自动识别（宽/级数/踏面深实测；踢面高假定 0.15 m；上端按山体侧推测）",
            "置信度": 0.8 if A["id"] and B["id"] else 0.5,
        })

    stair_texts = [t for t in texts if "楼梯" in t[0]]
    covered = sum(1 for _, tx, ty in stair_texts
                  if any(math.dist((tx, ty), s["中心"]) < 4 for s in stairs))

    result = {
        "源文件": data["源文件"],
        "踢面高假定_米": TREAD_H,
        "识别参数": {"踏步宽容差_m": LEN_TOL, "角度容差_deg": ANG_TOL,
                     "法向间距_m": [SPACING_MIN, SPACING_MAX],
                     "休息平台拆分阈值_m": GAP_SPLIT},
        "楼梯跑数": len(stairs),
        "原图楼梯文字数": len(stair_texts),
        "文字命中": f"{covered}/{len(stair_texts)}",
        "楼梯": stairs,
        "说明": ("一跑 = 一段连续踏步；中间隔 >0.65 m 的拆两跑。高差 = 踏步数 × 踢面高"
                 "（0.15 m 为假定值）。A/B 端按踏步堆叠方向定，上端仅按「山体侧/建筑侧」推测，"
                 "可用总高差做平台标高关系，正负号需现场确认。"),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "stairs.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {OUT/'stairs.json'}")
    render(segs, zones, stairs, (data["场地尺寸_m"][0], data["场地尺寸_m"][1]), OUT / "stairs_check.png")
    print(f"→ {OUT/'stairs_check.png'}")


def render(segs, zones, stairs, extent, png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib import font_manager
    for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
        if any(f.name == cand for f in font_manager.fontManager.ttflist):
            plt.rcParams["font.sans-serif"] = [cand]
            break
    plt.rcParams["axes.unicode_minus"] = False
    W, H = extent
    fig, ax = plt.subplots(figsize=(22, 13), dpi=150)
    for x1, y1, x2, y2 in segs:
        ax.plot([x1, x2], [y1, y2], color="#aaa", lw=0.3)
    for z in zones:
        v = z["多边形_m"]
        if len(v) >= 3 and z["面积_㎡"] > 4:
            ax.plot([p[0] for p in v] + [v[0][0]], [p[1] for p in v] + [v[0][1]],
                    color="#ccc", lw=0.4, zorder=1)
            cx = sum(p[0] for p in v) / len(v)
            cy = sum(p[1] for p in v) / len(v)
            if z["面积_㎡"] > 8:
                ax.text(cx, cy, f'{z["id"]}', fontsize=5, color="#888", ha="center", zorder=2)
    for s in stairs:
        a, b = s["端点A"], s["端点B"]
        ax.annotate("", xy=b, xytext=a, arrowprops=dict(arrowstyle="-|>", color="#c00", lw=1.6), zorder=5)
        ax.plot([a[0], b[0]], [a[1], b[1]], "o", ms=2.5, color="#c00", zorder=6)
        ax.text(s["中心"][0], s["中心"][1] + 1.0,
                f'{s["id"]} {s["踏步数"]}级 {s["水平长_m"]:.1f}m  Δ{s["高差_米"]:.2f}m\n'
                f'{s["A端"]["id"] or "?"} → {s["B端"]["id"] or "?"}',
                fontsize=4.8, color="#900", ha="center", zorder=7,
                bbox=dict(fc="white", alpha=0.8, lw=0, pad=0.5))
    ax.set_aspect("equal")
    ax.set_xlim(-1, W + 1)
    ax.set_ylim(-1, H + 1)
    ax.set_title(f"楼梯识别（{len(stairs)} 跑）· 箭头 = 踏步堆叠方向（A→B），Δ = 高差（踢面高 0.15 m 假定）",
                 fontsize=11)
    ax.grid(alpha=0.12, lw=0.3)
    fig.tight_layout()
    fig.savefig(png)
    plt.close(fig)


if __name__ == "__main__":
    main()
