#!/usr/bin/env python3
"""Rebuild the B03 walls along the six L edges, reusing the lower-wall IDs so
the nine existing windows keep their 墙编号 and both validators stay green.

- supports per edge: the inset columns within 0.9 m, plus the edge corner when
  no column sits there;
- one wall per consecutive support pair; span = the along-edge coordinates;
- the window's wall ID is assigned to the segment that contains the window's s.
"""
import json, csv, math, collections
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "out"
plan = {b["编号"]: b for b in json.loads((OUT / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
B = plan["B03"]; L, W, ang = (float(x) for x in B["外接矩形_m"])
cx, cy = (float(x) for x in B["形心_局部"]); a = math.radians(ang)
ca, sa = math.cos(a), math.sin(a)
C = np.array(B["轮廓_局部"], float)
cont = np.column_stack([(C[:, 0] - cx) * ca + (C[:, 1] - cy) * sa,
                        -(C[:, 0] - cx) * sa + (C[:, 1] - cy) * ca])
LABELS = ["短边B", "长边B", "内凹B", "内凹A", "短边A", "长边A"]  # edges 0..5

def edge_geom(i):
    p, q = cont[i], cont[i + 1]
    d = q - p; ln = float(np.linalg.norm(d)); u = d / ln
    n = np.array([-u[1], u[0]])
    mid = (p + q) / 2
    from shapely.geometry import Polygon, Point
    if not Polygon(cont).contains(Point(*(mid + n * 0.3))):
        n = -n
    return p, q, u, n, ln

edges = [edge_geom(i) for i in range(6)]
comp_all = json.loads((OUT / "构件清单_柱墙校正.json").read_text(encoding="utf-8"))
c = comp_all["B03"]
cols = c["柱"]
original = json.loads((OUT / "构件清单.json").read_text(encoding="utf-8"))["B03"]
old_lower = [w for w in original["墙"] if abs(float(w["标高_m"][0])) < 0.01]
windows = [r for r in csv.DictReader((OUT / "门窗表_修.csv").open(encoding="utf-8-sig")) if r["建筑"] == "B03"]

def along_of(p, pt):
    return float((pt - p[0]) @ p[2])

supports = []
for i, (p, q, u, n, ln) in enumerate(edges):
    axis_v = abs(u[1]) >= abs(u[0])  # edge runs mostly along v (a constant-u edge)
    pts = []
    for col in cols:
        x = np.array([col["u"], col["v"]])
        rel = x - p
        t = float(rel @ u); perp = float(rel @ n)
        if -0.5 <= t <= ln + 0.5 and abs(perp) <= 0.9:
            pts.append((t, col["id"], float(col["v"] if axis_v else col["u"])))
    pts.sort(key=lambda z: z[0])
    # merge duplicates within 0.6 m, keep the column
    merged = []
    for t, cid, coord in pts:
        if merged and abs(t - merged[-1][0]) < 0.6:
            continue
        merged.append((t, cid, coord))
    corner0 = float(p[1] if axis_v else p[0])
    corner1 = float(q[1] if axis_v else q[0])
    if not merged or merged[0][0] > 0.6:
        merged.insert(0, (0.0, None, corner0))
    if merged[-1][0] < ln - 0.6:
        merged.append((ln, None, corner1))
    supports.append(merged)

# windows: facade 短边A -> edge 4 (east), 短边B -> edge 0 (west)
win_edge = {"短边A": 4, "短边B": 0}
# window segments
win_seg = {}   # (edge, seg index) -> old wall id
for r in windows:
    e = win_edge.get(r["立面"])
    if e is None:
        continue
    s = float(r["沿立面位置_m"])
    segs = supports[e]
    idx = None
    for j in range(len(segs) - 1):
        lo, hi = sorted((segs[j][2], segs[j + 1][2]))
        if lo - 0.05 <= s <= hi + 0.05:
            idx = j; break
    if idx is None:
        idx = min(range(len(segs) - 1), key=lambda j: abs((segs[j][2] + segs[j + 1][2]) / 2 - s))
    win_seg[(e, idx)] = r["墙编号"]

used_ids = set(win_seg.values())
free_ids = [w["id"] for w in old_lower if w["id"] not in used_ids]
template = old_lower[0]
new_walls = []
segments = []
for e in range(6):
    label = LABELS[e]
    for j in range(len(supports[e]) - 1):
        t0, c0, k0 = supports[e][j]; t1, c1, k1 = supports[e][j + 1]
        lo, hi = sorted((k0, k1))
        segments.append({"edge": e, "label": label, "span": [round(lo, 3), round(hi, 3)],
                         "cols": [x for x in (c0, c1) if x], "window_id": win_seg.get((e, j))})
# assign window ids first, then the remaining in orientation order
for seg in segments:
    if seg["window_id"]:
        seg["id"] = seg["window_id"]
for seg in segments:
    if seg.get("id"):
        continue
    if not free_ids:
        break
    seg["id"] = free_ids.pop(0)
for seg in segments:
    if not seg.get("id"):
        continue
    nw = dict(template)
    nw["id"] = seg["id"]
    nw["立面"] = seg["label"]
    nw["跨"] = seg["span"]
    nw["净宽_m"] = round(abs(seg["span"][1] - seg["span"][0]), 2)
    nw["标高_m"] = [0.0, 3.46]
    nw["厚_m"] = 0.49
    nw["围合"] = {"柱": seg["cols"], "梁": template["围合"].get("梁", ""), "楼板": ["B03-S1"]}
    new_walls.append(nw)
new_walls.sort(key=lambda w: (w["立面"], w["跨"][0]))
c["墙"] = new_walls
(OUT / "构件清单_柱墙校正.json").write_text(json.dumps(comp_all, ensure_ascii=False, indent=1), encoding="utf-8")
rep = {"新墙数": len(new_walls), "墙ID保留": sum(1 for w in new_walls if w["id"] in used_ids),
       "窗挂墙": {r["洞口编号"]: r["墙编号"] for r in windows},
       "每边段数": [len([w for w in new_walls if w["立面"] == LABELS[e]]) for e in range(6)]}
(OUT / "B03_墙重排报告.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(rep, ensure_ascii=False))
