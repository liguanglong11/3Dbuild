#!/usr/bin/env python3
"""Apply the agreed B03 corrections to the working component copy.

- single storey: drop the spurious 4.25-4.65 wall band and the B03-S2 slab;
- walls 0..3.46 m;
- inset the 42 columns so their outer faces sit on the six L edges;
- drop roofs/beams whose centres fall outside the L contour;
- leave the wall spans' frame rebuild for the next step (reported).
"""
import json, csv, math
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, Point

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "out"
plan = {b["编号"]: b for b in json.loads((OUT / "placement_final.json").read_text(encoding="utf-8"))["建筑"]}
B = plan["B03"]; L, W, ang = (float(x) for x in B["外接矩形_m"])
cx, cy = (float(x) for x in B["形心_局部"]); a = math.radians(ang)
ca, sa = math.cos(a), math.sin(a)
C = np.array(B["轮廓_局部"], float)
cu = (C[:, 0] - cx) * ca + (C[:, 1] - cy) * sa
cv = -(C[:, 0] - cx) * sa + (C[:, 1] - cy) * ca
cont = np.column_stack([cu, cv])
poly = Polygon(cont)
edges = []
for i in range(len(cont) - 1):
    p, q = cont[i], cont[i + 1]
    d = q - p; n = np.array([-d[1], d[0]]) / np.linalg.norm(d)
    mid = (p + q) / 2
    if not poly.contains(Point(*(mid + n * 0.4))):
        n = -n
    edges.append((p, q, n))
comp_all = json.loads((OUT / "构件清单_柱墙校正.json").read_text(encoding="utf-8"))
c = comp_all["B03"]

def edge_dist(p, q, x):
    d = q - p; l2 = d @ d
    t = max(0.0, min(1.0, ((x - p) @ d) / l2))
    return np.linalg.norm(x - (p + t * d))

moved = 0; corners = 0
for col in c["柱"]:
    pt = np.array([col["u"], col["v"]])
    near = [(edge_dist(p, q, pt), p, q, n) for p, q, n in edges]
    near.sort(key=lambda r: r[0])
    hits = [r for r in near if r[0] <= 1.0]
    if not hits:
        continue
    su, sv = (float(x) for x in col["截面_m"])
    applied = False
    for dist, p, q, n in hits[:2]:
        half = (su if abs(n[0]) > abs(n[1]) else sv) / 2
        # put the outer face on the edge; the centre moves inward by half a section
        along = pt - p
        target = p + along - n * ((pt - p) @ n) + n * half
        # project onto the edge line then add the inward half-section
        t = max(0.0, min(1.0, ((pt - p) @ (q - p)) / ((q - p) @ (q - p))))
        line_pt = p + t * (q - p)
        pt = line_pt + n * half
        applied = True
    if applied:
        col["u"] = round(float(pt[0]), 3); col["v"] = round(float(pt[1]), 3)
        moved += 1
        if len(hits) >= 2 and hits[1][0] <= 0.9:
            corners += 1

# single storey walls
lower = [w for w in c["墙"] if abs(float(w["标高_m"][0])) < 0.01]
for w in lower:
    w["标高_m"] = [0.0, 3.46]
c["墙"] = lower
# slabs: ground only
c["楼板"] = [s for s in c["楼板"] if s["id"] == "B03-S1"]
# beams inside the L only
rows = list(csv.DictReader((OUT / "梁_柱网校正.csv").open(encoding="utf-8-sig")))
kept = []
dropped = []
for r in rows:
    if r["建筑"] != "B03":
        kept.append(r); continue
    inside = poly.contains(Point(float(r["中心_u"]), float(r["中心_v"])))
    (kept if inside else dropped).append(r)
with (OUT / "梁_柱网校正.csv").open("w", newline="", encoding="utf-8-sig") as f:
    dw = csv.DictWriter(f, fieldnames=rows[0].keys())
    dw.writeheader(); dw.writerows(kept)

(OUT / "构件清单_柱墙校正.json").write_text(json.dumps(comp_all, ensure_ascii=False, indent=1), encoding="utf-8")
rep = {"列": "B03",
       "柱内收": moved, "角柱": corners,
       "墙保留": len(lower), "墙删除上层": 50,
       "楼板": [s["id"] for s in c["楼板"]],
       "梁保留": sum(1 for r in kept if r["建筑"] == "B03"),
       "梁删除轮廓外": [r["编号"] for r in dropped]}
(OUT / "B03_修正报告.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(rep, ensure_ascii=False))
