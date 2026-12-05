#!/usr/bin/env python3
"""地形图 → site.json：把 CASS 格式地形图拆成「场地 + 现状要素 + 高程点」结构化数据。

用法:
    .venv/bin/python 新项目/tools/extract_site.py 新项目/out/site.dxf -o 新项目/out/site.json

图层约定（CASS / GB/T 20257.1 常见命名，本图实测）:
    JMD   居民地   → 现状建筑轮廓（闭合多段线）+ 结构/层数注记
    ZDH-* 展点号   → 高程散点（POINT，z 为高程）
    GCD   高程点   → 块引用 + ATTRIB height
    DLSS  道路设施 → 道路边线
    SXSS  水系设施 → 水面/井
    ZBTZ  植被土质 → 树/花坛（块）
    DMTZ  地貌土质 → 陡坎/田坎线
    TK    图框     → 图名/比例尺/坐标系（**不是用地红线**）
    图签            → 测绘单位/日期/图号

设计原则：**只搬运图上真实存在的东西**，不推测。每个要素带 `来源图层`。
"""
from __future__ import annotations

import argparse
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

import ezdxf

# 建筑结构注记（CASS 房屋注记：混=混合结构 砖=砖结构 简=简易 钢=钢结构 木=木结构）
STRUCT_CHARS = "混砖简钢木土石"
FLOOR_RE = re.compile(r"^([1-9])$")


def poly_area_centroid(pts):
    """鞋带公式：面积 + 形心。

    **必须先平移到局部坐标**：世界坐标 ~4.3e6，小多边形（1 m²）用绝对坐标做鞋带，
    面积的有效数字被抵消掉，形心会跑出 300 m（实测踩过）。
    """
    ox, oy = pts[0]
    pts = [(x - ox, y - oy) for x, y in pts]
    a = cx = cy = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        cross = x1 * y2 - x2 * y1
        a += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    a /= 2.0
    if abs(a) < 1e-9:
        return 0.0, (ox + sum(p[0] for p in pts) / n, oy + sum(p[1] for p in pts) / n)
    return abs(a), (ox + cx / (6 * a), oy + cy / (6 * a))


def point_in_poly(x, y, pts):
    inside = False
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1):
            inside = not inside
    return inside


def dist_to_poly(x, y, pts):
    """点到多边形边界的最近距离（判断注记归属时容差用）。"""
    best = float("inf")
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / L2))
        px, py = x1 + t * dx, y1 + t * dy
        best = min(best, math.hypot(x - px, y - py))
    return best


def build(path: Path) -> dict:
    doc = ezdxf.readfile(str(path))
    msp = doc.modelspace()
    by = defaultdict(list)
    for e in msp:
        by[e.dxf.get("layer", "0")].append(e)

    def text_of(e):
        try:
            return (e.dxf.text or "").strip()
        except AttributeError:
            return ""

    meta = {"来源文件": path.name, "解析器": "LibreDWG dwg2dxf → ezdxf"}
    # ── 图框/图签：图名、比例尺、坐标系 ──
    tk_texts = [text_of(e) for e in by["TK"] if e.dxftype() == "TEXT"]
    meta["图框文字"] = tk_texts
    joined = " ".join(tk_texts)
    m = re.search(r"1:(\d+)", joined)
    meta["比例尺"] = f"1:{m.group(1)}" if m else None
    for t in tk_texts:
        if "坐标系" in t:
            meta["坐标系"] = t
        elif "高程基准" in t or "高程" in t and "基准" in t:
            meta["高程基准"] = t
        elif "测制" in t or re.search(r"\d{4}年\d{1,2}月", t):
            meta.setdefault("测制日期", t)
        elif "测绘面积" in t:
            meta["测绘面积注记"] = t
        elif len(t) > 6 and "图" in t and "图式" not in t and "图名" not in t:
            meta.setdefault("图名", t)
    meta["图签"] = [text_of(e) for e in by["图签"] if e.dxftype() == "TEXT"]

    # ── 高程点：三条来源合并，z<50 视为未赋值丢弃 ──
    elev = []
    for ly in list(by):
        if not ly or not ly.upper().startswith("ZDH"):
            continue
        for e in by[ly]:
            if e.dxftype() == "POINT" and e.dxf.location.z > 50:
                p = e.dxf.location
                elev.append({"x": round(p.x, 3), "y": round(p.y, 3), "z": round(p.z, 3),
                             "来源": f"{ly}/POINT"})
    for e in by.get("GCD", []):
        if e.dxftype() == "INSERT":
            z = None
            for a in getattr(e, "attribs", []):
                try:
                    z = float(a.dxf.text)
                except (TypeError, ValueError):
                    continue
            if z is None and e.dxf.insert.z > 50:
                z = e.dxf.insert.z
            if z is not None and z > 50:
                elev.append({"x": round(e.dxf.insert.x, 3), "y": round(e.dxf.insert.y, 3),
                             "z": round(z, 3), "来源": "GCD/INSERT"})
    zs = [p["z"] for p in elev]
    meta["高程点数量"] = len(elev)
    if zs:
        meta["高程范围_m"] = [min(zs), max(zs)]
        meta["高差_m"] = round(max(zs) - min(zs), 2)

    # ── 现状建筑：JMD 闭合多段线 + 结构/层数注记归属 ──
    jmd = by.get("JMD", [])
    texts = [{"t": text_of(e), "x": e.dxf.insert.x, "y": e.dxf.insert.y}
             for e in jmd if e.dxftype() == "TEXT"]
    used = set()
    buildings = []
    for e in jmd:
        if e.dxftype() != "LWPOLYLINE" or not e.closed:
            continue
        pts = [(float(p[0]), float(p[1])) for p in e.get_points("xy")]
        if len(pts) < 3:
            continue
        area, (cx, cy) = poly_area_centroid(pts)
        if area < 1.0:  # 小于 1 m² 多为符号/碎线
            continue
        struct, floors, notes = None, None, []
        for i, tx in enumerate(texts):
            if i in used:
                continue
            if point_in_poly(tx["x"], tx["y"], pts) or dist_to_poly(tx["x"], tx["y"], pts) <= 2.0:
                used.add(i)
                notes.append(tx["t"])
                if tx["t"] and tx["t"][0] in STRUCT_CHARS and not struct:
                    struct = tx["t"][0]
                if FLOOR_RE.match(tx["t"]) and not floors:
                    floors = int(tx["t"])
        try:
            elev_z = round(float(e.dxf.elevation), 2)
        except Exception:  # noqa: BLE001
            elev_z = None
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        buildings.append({
            "id": f"XZ-{len(buildings) + 1:02d}",
            "轮廓": [[round(x, 2), round(y, 2)] for x, y in pts],
            "面积_m2": round(area, 1),
            "形心": [round(cx, 2), round(cy, 2)],
            "包围盒": [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)],
            "结构": struct, "层数": floors, "注记": notes,
            "地坪高程_m": elev_z,
            "来源图层": "JMD",
        })
    meta["现状建筑数量"] = len(buildings)
    meta["现状建筑面积_m2"] = round(sum(b["面积_m2"] for b in buildings), 1)

    # ── 线状要素：道路 / 水系 / 陡坎 ──
    def lines(layer, min_len=0.0):
        out = []
        for e in by.get(layer, []):
            if e.dxftype() == "LWPOLYLINE":
                pts = [(round(float(p[0]), 2), round(float(p[1]), 2)) for p in e.get_points("xy")]
            elif e.dxftype() == "POLYLINE":
                pts = [(round(v.dxf.location.x, 2), round(v.dxf.location.y, 2)) for v in e.vertices]
            elif e.dxftype() == "LINE":
                pts = [(round(e.dxf.start.x, 2), round(e.dxf.start.y, 2)),
                       (round(e.dxf.end.x, 2), round(e.dxf.end.y, 2))]
            elif e.dxftype() == "CIRCLE":
                c = e.dxf.center
                pts = [(round(c.x, 2), round(c.y, 2),), (round(e.dxf.radius, 2),)]
                out.append({"类型": "圆", "中心": pts[0], "半径_m": pts[1][0]})
                continue
            else:
                continue
            if len(pts) < 2:
                continue
            L = sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
            if L >= min_len:
                out.append({"点数": len(pts), "长度_m": round(L, 2), "点": pts})
        return out

    roads = lines("DLSS", 1.0)
    water = lines("SXSS", 0.5)
    slope_feats = lines("DMTZ", 1.0)
    meta["道路折线数"] = len(roads)
    meta["水系要素数"] = len(water)
    meta["地貌线数"] = len(slope_feats)

    planted = []
    for e in by.get("ZBTZ", []):
        if e.dxftype() == "INSERT":
            planted.append({"块": e.dxf.name, "x": round(e.dxf.insert.x, 2),
                            "y": round(e.dxf.insert.y, 2)})
    meta["植被点数量"] = len(planted)

    # ── 场地范围：所有要素的包络（图框只是图纸边界，不作用地红线）──
    allpts = [(p["x"], p["y"]) for p in elev]
    for b in buildings:
        allpts += [tuple(p) for p in b["轮廓"]]
    xs = [p[0] for p in allpts]
    ys = [p[1] for p in allpts]
    bbox = {"xmin": round(min(xs), 2), "ymin": round(min(ys), 2),
            "xmax": round(max(xs), 2), "ymax": round(max(ys), 2)}
    bbox["宽_m"] = round(bbox["xmax"] - bbox["xmin"], 2)
    bbox["深_m"] = round(bbox["ymax"] - bbox["ymin"], 2)

    return {
        "元数据": meta,
        "坐标系统": {
            "单位": "米",
            "坐标范围": bbox,
            "说明": "坐标为 2000 国家大地坐标系实测值（中央子午线 120°E）。"
                    "建模时须先平移到原点附近，否则 float32 精度不够。",
        },
        "高程点": elev,
        "现状建筑": buildings,
        "道路": roads,
        "水系": water,
        "地貌线": slope_feats,
        "植被点": planted,
        "图层统计": {k: dict(Counter(e.dxftype() for e in v)) for k, v in
                 sorted(by.items(), key=lambda kv: -len(kv[1]))},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dxf")
    ap.add_argument("-o", "--out", default=None)
    args = ap.parse_args()
    src = Path(args.dxf)
    site = build(src)
    out = Path(args.out) if args.out else src.with_suffix(".site.json")
    out.write_text(json.dumps(site, ensure_ascii=False, indent=1), encoding="utf-8")
    m = site["元数据"]
    print(f"图名      : {m.get('图名')}")
    print(f"比例尺    : {m.get('比例尺')}   {m.get('坐标系')}")
    print(f"高程基准  : {m.get('高程基准')}   测制: {m.get('测制日期')}")
    print(f"高程点    : {m['高程点数量']} 个   高程 {m.get('高程范围_m')}   高差 {m.get('高差_m')} m")
    print(f"现状建筑  : {m['现状建筑数量']} 栋 / {m['现状建筑面积_m2']} m²")
    print(f"道路/水系/地貌线: {m['道路折线数']} / {m['水系要素数']} / {m['地貌线数']}")
    print(f"植被点    : {m['植被点数量']}")
    print(f"范围      : {site['坐标系统']['坐标范围']}")
    print(f"→ {out}  ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
