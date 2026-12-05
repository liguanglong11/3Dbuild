#!/usr/bin/env python3
"""楼梯上行方向的统一判定（供各出图脚本共用）。

优先级：
  1. elevations.json 里解出的标高（与 GLB 模型一致）
  2. 两端 y 坐标（北高南低）
  3. stairs.json 的「上端_推测」
"""
import json
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"


def load_elev():
    d = json.loads((OUT / "elevations.json").read_text(encoding="utf-8"))
    return d["标高"]


def stair_end_z(s, elev):
    """返回 (eA, eB)，缺失记 None。"""
    sid = s["id"]

    def look(zone):
        if zone in elev:
            return elev[zone]
        k = f"{zone}@{sid}"
        if k in elev:
            return elev[k]
        return None

    return look(s["A端"]["id"]), look(s["B端"]["id"])


def up_pair(s, elev):
    """返回 (低端坐标, 高端坐标)。"""
    a, b = s["端点A"], s["端点B"]
    za, zb = stair_end_z(s, elev)
    if za is not None and zb is not None and abs(za - zb) > 1e-6:
        return (a, b) if zb > za else (b, a)
    if abs(b[1] - a[1]) >= 1.0:
        return (a, b) if b[1] > a[1] else (b, a)
    t = s.get("上端_推测", "") or ""
    if t.startswith("A"):
        return b, a
    if t.startswith("B"):
        return a, b
    return a, b


def low_high_ids(s, elev):
    low, high = up_pair(s, elev)
    idA, idB = s["A端"]["id"] or "?", s["B端"]["id"] or "?"
    low_id = idA if abs(low[0] - s["端点A"][0]) < 1e-6 else idB
    high_id = idB if low_id == idA else idA
    return low_id, high_id
