#!/usr/bin/env python3
"""应用用户对楼梯的人工修正：S07 重配对 + 追加 5 跑漏检楼梯。

在 detect_stairs.py 之后运行：
    .venv/bin/python 砚坪乐/tools/apply_stair_fixes.py
输入: out/stairs.json, out/site_zones.json, params/楼梯人工.json
输出: 覆盖 out/stairs.json（含 修正 字段）
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
PARAMS = PROJ / "params"
TREAD_H = 0.15


def zone_poly(z, zid):
    for x in z:
        if x["id"] == zid:
            return Polygon(x["多边形_m"])
    raise KeyError(zid)


def measure_width(segs, a, b):
    """在两端连线附近找垂直方向、长度 0.8–3.2 m 的踏步线，取中位长度。"""
    ax, ay = a
    bx, by = b
    L = math.hypot(bx - ax, by - ay) or 1.0
    ux, uy = (bx - ax) / L, (by - ay) / L
    px, py = -uy, ux
    midx, midy = (ax + bx) / 2, (ay + by) / 2
    tread = (math.atan2(uy, ux) + math.pi / 2) % math.pi
    ws = []
    for x1, y1, x2, y2 in segs:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        if abs(mx - midx) > 2.5 or abs(my - midy) > 2.5:
            continue
        Ls = math.hypot(x2 - x1, y2 - y1)
        if not (0.6 <= Ls <= 3.2):
            continue
        ang = math.atan2(y2 - y1, x2 - x1) % math.pi
        d = min(abs(ang - tread), math.pi - abs(ang - tread))
        if math.degrees(d) > 15:
            continue
        ws.append(Ls)
    return round(float(np.median(ws)), 2) if ws else 1.5


def main():
    stairs_doc = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))
    stairs = stairs_doc["楼梯"]
    zones = [z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]
             if len(z["多边形_m"]) >= 3]
    manual = json.loads((PARAMS / "楼梯人工.json").read_text(encoding="utf-8"))["新增"]

    # —— S07 重配对：几何不动，只改两端平台
    for s in stairs:
        if s["id"] != "S07":
            continue
        pa = Point(s["端点A"])
        pb = Point(s["端点B"])
        z19 = zone_poly(zones, "Z19")
        z40 = zone_poly(zones, "Z41")
        # 端点 A 靠近哪个块就配哪个
        if z19.distance(pa) <= z40.distance(pa):
            s["A端"] = {"id": "Z19", "类别": "道路", "标签": "山间小路", "端点距_m": round(z19.distance(pa), 2)}
            s["B端"] = {"id": "Z41", "类别": "平台", "标签": "平台", "端点距_m": round(z40.distance(pb), 2)}
        else:
            s["A端"] = {"id": "Z41", "类别": "平台", "标签": "平台", "端点距_m": round(z40.distance(pa), 2)}
            s["B端"] = {"id": "Z19", "类别": "道路", "标签": "山间小路", "端点距_m": round(z19.distance(pb), 2)}
        s["备注"] = "用户修正：S07 实为 Z19→Z40 的 7 级台阶，原配对 Z01/Z16 有误"
        print(f'S07 重配对 → {s["A端"]["id"]} / {s["B端"]["id"]}')

    # —— 用户指定配对覆盖（params/楼梯配对覆盖.json）
    ov_path = PARAMS / "楼梯配对覆盖.json"
    if ov_path.exists():
        ov = json.loads(ov_path.read_text(encoding="utf-8")).get("覆盖", {})
        for st in stairs:
            o = ov.get(st["id"])
            if not o:
                continue
            st["A端"] = {"id": o["A"], "类别": "", "标签": "", "端点距_m": 0.0}
            st["B端"] = {"id": o["B"], "类别": "", "标签": "", "端点距_m": 0.0}
            print(f'{st["id"]} 配对覆盖 → {o["A"]} / {o["B"]}')

    # —— 追加人工楼梯
    ezdxf = __import__("ezdxf")
    doc = ezdxf.readfile(next((PROJ / "图纸").glob("*.dxf")))
    msp = doc.modelspace()
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from build_site_json import segments_from
    ox = min(min(a[0], b[0]) for e in msp for a, b in segments_from(e))
    oy = min(min(a[1], b[1]) for e in msp for a, b in segments_from(e))
    segs = [((a[0] - ox) / 1000, (a[1] - oy) / 1000, (b[0] - ox) / 1000, (b[1] - oy) / 1000)
            for e in msp for a, b in segments_from(e)]

    existing = {s["id"]: s for s in stairs}
    for item in manual:
        s_exist = existing.get(item["id"])
        za = zone_poly(zones, item["低端"])
        zb = zone_poly(zones, item["高端"])
        path = item.get("路径")
        if path:
            a = (round(path[0][0], 2), round(path[0][1], 2))
            b = (round(path[-1][0], 2), round(path[-1][1], 2))
            run = sum(math.hypot(x2 - x1, y2 - y1)
                      for (x1, y1), (x2, y2) in zip(path, path[1:]))
        else:
            # 取两块的「缝隙中点」，避免最近点落在长边的角上
            from shapely.geometry import Point as _P
            gap = za.buffer(1.5).intersection(zb.buffer(1.5))
            if not gap.is_empty and gap.area > 0.2:
                c = gap.centroid
            else:
                pa0, pb0 = nearest_points(za, zb)
                c = _P((pa0.x + pb0.x) / 2, (pa0.y + pb0.y) / 2)
            pa = nearest_points(za, c)[0]
            pb = nearest_points(zb, c)[0]
            a = (round(pa.x, 2), round(pa.y, 2))
            b = (round(pb.x, 2), round(pb.y, 2))
            run = math.hypot(b[0] - a[0], b[1] - a[1])
        n = int(item["级数"])
        if not path and run < 0.25:
            # 两块贴边：沿两块质心方向造 n*0.3 的短跑
            ca, cb = za.centroid, zb.centroid
            dx, dy = cb.x - ca.x, cb.y - ca.y
            L = math.hypot(dx, dy) or 1.0
            dx, dy = dx / L, dy / L
            cxm, cym = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            half = n * 0.3 / 2
            a = (round(cxm - dx * half, 2), round(cym - dy * half, 2))
            b = (round(cxm + dx * half, 2), round(cym + dy * half, 2))
            run = n * 0.3
        w = item.get("宽_m") or measure_width(segs, a, b)
        new = {
            "id": item["id"],
            "宽_m": w,
            "踏步数": n,
            "踏面深_m": round(run / max(n, 1), 2),
            "水平长_m": round(run, 2),
            "方向_deg": round(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 180, 1),
            "端点A": list(a),
            "端点B": list(b),
            "中心": [round((a[0] + b[0]) / 2, 2), round((a[1] + b[1]) / 2, 2)],
            "A端": {"id": item["低端"], "类别": "", "标签": "", "端点距_m": 0.0},
            "B端": {"id": item["高端"], "类别": "", "标签": "", "端点距_m": 0.0},
            "高差_米": round(n * TREAD_H, 2),
            "踢面高_米": TREAD_H,
            "上端_推测": "B端（用户指定）",
            "依据": "用户口述补录（自动检测漏检）",
            "置信度": 1.0,
            "备注": item.get("备注", ""),
            **({"休息平台": item["休息平台"]} if item.get("休息平台") else {}),
            **({"路径": [[round(x, 2), round(y, 2)] for x, y in item["路径"]],
                "弧形": bool(item.get("弧形"))} if item.get("路径") else {}),
        }
        if s_exist is not None:
            s_exist.update(new)
            print(f'更新 {item["id"]}: {item["低端"]}→{item["高端"]} {n}级 宽{w} 水平{run:.2f}')
        else:
            stairs.append(new)
            print(f'新增 {item["id"]}: {item["低端"]}→{item["高端"]} {n}级 宽{w} 水平{run:.2f}')

    stairs_doc["楼梯"] = stairs
    stairs_doc["楼梯跑数"] = len(stairs)
    stairs_doc["人工修正"] = "S07 重配对；S17–S21 为用户补录"
    (OUT / "stairs.json").write_text(json.dumps(stairs_doc, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f'→ {OUT/"stairs.json"}  共 {len(stairs)} 跑')


if __name__ == "__main__":
    main()
