#!/usr/bin/env python3
"""建筑落位图（DWG→DXF）→ 落位 JSON。

用法:
    .venv/bin/python 新项目/tools/parse_placement.py 新项目/out/落地.dxf -o 新项目/out

输入特征（本图实测）:
    - 单图层 0，单位 INSUNITS=4（**毫米**），坐标量级 6.9e5 / 4.4e6
    - 36 条 LWPOLYLINE：1 条 161 m 用地边界 + 建筑 + 硬质空地/绿化/河道/山体/驳岸
    - 23 个 TEXT + 2 个 MTEXT：B01…B25 与场地要素名

做法:
    文字按「点落多边形内」归到所属多边形（取面积最小的包含者），
    再按文字前缀分类：B## → 建筑，其余 → 场地要素。
    未归到任何文字的闭合多边形单列「未标注」，不当作建筑。

输出 out/placement.json + out/placement_plan.png
"""
from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path

import ezdxf
import numpy as np

BUILDING_RE = re.compile(r"^B\s*(\d{1,2})$")


def polygon_area(pts):
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def centroid(pts):
    ox, oy = pts[0]
    p = [(x - ox, y - oy) for x, y in pts]
    a = cx = cy = 0.0
    n = len(p)
    for i in range(n):
        x1, y1 = p[i]
        x2, y2 = p[(i + 1) % n]
        c = x1 * y2 - x2 * y1
        a += c
        cx += (x1 + x2) * c
        cy += (y1 + y2) * c
    if abs(a) < 1e-9:
        return ox + sum(q[0] for q in p) / n, oy + sum(q[1] for q in p) / n
    return ox + cx / (3 * a), oy + cy / (3 * a)


def point_in_poly(x, y, pts):
    inside = False
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1):
            inside = not inside
    return inside


def min_area_rect(pts):
    from scipy.spatial import ConvexHull

    P = np.asarray(pts, float)
    try:
        hull = P[ConvexHull(P).vertices]
    except Exception:  # noqa: BLE001
        return float(np.ptp(P[:, 0])), float(np.ptp(P[:, 1])), 0.0, (float(P[:, 0].mean()), float(P[:, 1].mean()))
    best = None
    n = len(hull)
    for i in range(n):
        e = hull[(i + 1) % n] - hull[i]
        L = math.hypot(*e)
        if L < 1e-9:
            continue
        u = e / L
        v = np.array([-u[1], u[0]])
        a = (hull - hull[i]) @ u
        b = (hull - hull[i]) @ v
        w, h = float(a.max() - a.min()), float(b.max() - b.min())
        if best is None or w * h < best[0]:
            c = hull[i] + u * ((a.max() + a.min()) / 2) + v * ((b.max() + b.min()) / 2)
            best = (w * h, w, h, math.degrees(math.atan2(u[1], u[0])), (float(c[0]), float(c[1])))
    return best[1], best[2], best[3], best[4]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dxf")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    doc = ezdxf.readfile(args.dxf)
    msp = doc.modelspace()
    unit_mm = doc.header.get("$INSUNITS", 4) in (4, 0)  # 0 时按本图实测仍为 mm
    k = 0.001 if unit_mm else 1.0

    polys, texts, lines = [], [], []
    for e in msp:
        t = e.dxftype()
        if t == "LWPOLYLINE":
            pts = [(float(p[0]), float(p[1])) for p in e.get_points("xy")]
            if len(pts) < 3:
                if len(pts) >= 2:
                    lines.append({"点": pts})
                continue
            polys.append({"点": pts, "closed": bool(e.closed)})
        elif t in ("TEXT", "MTEXT"):
            s = (e.dxf.text if t == "TEXT" else e.text) or ""
            s = s.replace("\\P", " ").strip()
            if s:
                texts.append({"文字": s, "xy": (float(e.dxf.insert[0]), float(e.dxf.insert[1]))})

    for p in polys:
        p["面积_mm2"] = polygon_area(p["点"])
    ox = min(x for p in polys for x, _ in p["点"])
    oy = min(y for p in polys for _, y in p["点"])
    polys.sort(key=lambda p: -p["面积_mm2"])
    boundary = polys[0]                      # 最大者 = 用地边界
    inner = polys[1:]

    def dist_to_poly(x, y, pts):
        best = 1e18
        n = len(pts)
        for i in range(n):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % n]
            dx, dy = x2 - x1, y2 - y1
            L2 = dx * dx + dy * dy
            t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / L2))
            best = min(best, math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)))
        return best

    # 建筑文字：先看落在哪个多边形内，否则取最近的多边形（B 标签常画在轮廓外一点）
    for tx in texts:
        if not BUILDING_RE.match(tx["文字"]):
            continue
        x, y = tx["xy"]
        cands = [p for p in inner if point_in_poly(x, y, p["点"])]
        if cands:
            tgt = min(cands, key=lambda p: p["面积_mm2"])
        elif inner:
            tgt = min(inner, key=lambda p: dist_to_poly(x, y, p["点"]))
        else:
            tgt = None
        if tgt is not None:
            tgt.setdefault("文字", []).append(tx["文字"])
            tx["归属"] = tgt

    # 其余文字（河道/山体/绿化/…）只做就近标注，不强行绑多边形
    for tx in texts:
        if BUILDING_RE.match(tx["文字"]):
            continue
        tx["归属"] = None

    # 归堆
    buildings, features, unlabeled = [], [], []
    boundary_note = {"面积_m2": round(boundary["面积_mm2"] * k * k, 1),
                     "轮廓_局部": [[round((x - ox) * k, 2), round((y - oy) * k, 2)]
                                for x, y in boundary["点"]]}
    for p in inner:
        labels = p.get("文字", [])
        P = [(x, y) for x, y in p["点"]]
        cx, cy = centroid(P)
        area_m2 = p["面积_mm2"] * k * k
        cand = min((math.dist((cx, cy), (x, y)) for x, y in P), default=0)
        rec = {
            "面积_m2": round(area_m2, 1),
            "形心_局部": [round((cx - ox) * k, 2), round((cy - oy) * k, 2)],
            "轮廓_局部": [[round((x - ox) * k, 2), round((y - oy) * k, 2)] for x, y in P],
            "闭合": p["closed"] or math.dist(P[0], P[-1]) < 0.5,
            "文字": labels,
        }
        bm = [BUILDING_RE.match(l) for l in labels]
        bms = [m for m in bm if m]
        if bms:
            rec["编号"] = labels[0]
            rec["编号去重"] = labels
            buildings.append(rec)
        elif labels:
            rec["要素"] = labels[0]
            features.append(rec)
        else:
            rec["要素"] = "未标注"
            unlabeled.append(rec)

    site_w = (max(x for p in polys for x, _ in p["点"]) - ox) * k
    site_h = (max(y for p in polys for _, y in p["点"]) - oy) * k

    res = {
        "来源": Path(args.dxf).name,
        "单位": "米（原图 mm，已 ÷1000）",
        "局部原点": [round(ox, 1), round(oy, 1)],
        "场地尺寸_m": [round(site_w, 1), round(site_h, 1)],
        "用地边界": boundary_note,
        "建筑": buildings,
        "场地要素": features,
        "线要素": [{"点_局部": [[round((x - ox) * k, 2), round((y - oy) * k, 2)] for x, y in l["点"]]}
                for l in lines],
        "场地文字": [{"文字": t["文字"], "位置_局部": [round((t["xy"][0] - ox) * k, 2),
                                                round((t["xy"][1] - oy) * k, 2)]}
                 for t in texts if not BUILDING_RE.match(t["文字"])],
        "未标注多边形": unlabeled,
        "统计": {"建筑": len(buildings), "场地要素": len(features),
                 "未标注": len(unlabeled), "文字": len(texts)},
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "placement.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"场地 {site_w:.1f} × {site_h:.1f} m  |  多边形 {len(polys)}  文字 {len(texts)}")
    print(f"建筑 {len(buildings)}  场地要素 {len(features)}  未标注 {len(unlabeled)}")
    print(f"\n{'编号':<6}{'面积':>8}  尺寸(矩形)        朝向     形心")
    for b in sorted(buildings, key=lambda z: -z["面积_m2"]):
        P = np.array(b["轮廓_局部"])
        w, h, ang, c = min_area_rect(P)
        b["外接矩形_m"] = [round(w, 1), round(h, 1), round(ang, 1)]
        print(f"{','.join(b['文字']):<6}{b['面积_m2']:>8.1f}  {w:6.1f}×{h:5.1f}  {ang:6.1f}°  {b['形心_局部']}")
    print("\n场地要素：")
    for f in sorted(features, key=lambda z: -z["面积_m2"])[:20]:
        print(f"  {','.join(f['文字']):<16}{f['面积_m2']:>10.1f} m²")
    (out / "placement.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n→ {out / 'placement.json'}")


if __name__ == "__main__":
    main()
