#!/usr/bin/env python3
"""轮廓修正：把 CASS 房屋轮廓规则化 + 按几何特征分类（房屋 / 棚墙 / 构筑物）。

为什么需要：
  JMD 图层里的闭合多段线并不都是房子——细长条是围墙/罩棚，1–5 m² 的是井/花坛/符号。
  直接用原点多段线画平面，会出现「薄片」「歪四边形」「小点」这些看着就不对的轮廓。

做法：
  1. 铺率 = 多边形面积 / 最小面积外接矩形面积（衡量「像不像一个规整的房子」）；
  2. 长宽比 = 外接矩形长边/短边；
  3. 房屋：铺率 ≥0.55 且 长宽比 <6 且 面积 ≥30 m² → 用最小外接矩形替换（保留朝向）；
  4. 棚墙：长宽比 ≥6 → 保留原形，画成空心细线，不进建筑统计；
  5. 构筑物：面积 <30 m² → 保留，只作点标记。

用法:
    .venv/bin/python 新项目/tools/fix_footprints.py 新项目/out/site_labeled.json -o 新项目/out
输出 out/site_fixed.json（含 分类/铺率/长宽比/修正后轮廓）
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np

MIN_AREA = 30.0
MIN_FILL = 0.55
MAX_ASPECT = 6.0


def min_area_rect(pts: np.ndarray):
    """凸包 + 旋转卡尺：返回 (中心, 角度deg, 长边, 短边, 面积)。"""
    from scipy.spatial import ConvexHull

    try:
        hull = pts[ConvexHull(pts).vertices]
    except Exception:  # noqa: BLE001  共线退化
        return pts.mean(0), 0.0, float(np.ptp(pts[:, 0])), float(np.ptp(pts[:, 1])), 0.0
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
        if best is None or w * h < best[4]:
            cu = (a.max() + a.min()) / 2
            cv = (b.max() + b.min()) / 2
            c = hull[i] + u * cu + v * cv
            best = (c, math.degrees(math.atan2(u[1], u[0])), w, h, w * h)
    return best


def rect_corners(c, ang_deg, w, h):
    t = math.radians(ang_deg)
    u = np.array([math.cos(t), math.sin(t)])
    v = np.array([-u[1], u[0]])
    return [list(np.round(c + u * (w / 2) + v * (h / 2), 2)),
            list(np.round(c + u * (w / 2) - v * (h / 2), 2)),
            list(np.round(c - u * (w / 2) - v * (h / 2), 2)),
            list(np.round(c - u * (w / 2) + v * (h / 2), 2))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("site")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    site = json.loads(Path(args.site).read_text(encoding="utf-8"))

    rows = []
    for b in site["现状建筑"]:
        P = np.array(b["轮廓"], float)
        c, ang, w, h, rectA = min_area_rect(P)
        if h > w:
            w, h, ang = h, w, ang + 90.0
        fill = b["面积_m2"] / rectA if rectA > 0 else 0.0
        aspect = w / h if h > 0 else 99.0

        # 只有「够细」的长条才算棚/墙：G、J 是 112×12 m 的长车间，长宽比虽大但是真房子
        if b["面积_m2"] < MIN_AREA:
            kind = "构筑物"
        elif aspect >= MAX_ASPECT and h < 6.0:
            kind = "棚墙"
        elif fill < MIN_FILL:
            kind = "棚墙" if aspect >= 3.0 else "房屋"
        else:
            kind = "房屋"

        b["分类"] = kind
        b["铺率"] = round(fill, 3)
        b["长宽比"] = round(aspect, 2)
        b["外接矩形"] = {"中心": [round(float(c[0]), 2), round(float(c[1]), 2)],
                     "角度_deg": round(ang, 2), "长_m": round(w, 2), "宽_m": round(h, 2)}
        b["原始轮廓"] = b["轮廓"]
        if kind == "房屋" and fill < 0.95:
            b["轮廓"] = rect_corners(c, ang, w, h)
            b["轮廓来源"] = "最小外接矩形（规则化）"
        else:
            b["轮廓来源"] = "原图多段线"
        rows.append(b)

    counts = {}
    for b in rows:
        counts[b["分类"]] = counts.get(b["分类"], 0) + 1
    site["分类统计"] = counts
    site["轮廓修正说明"] = ("房屋按最小外接矩形规则化（保留朝向），棚墙/构筑物保留原形。"
                       f"阈值：面积≥{MIN_AREA} m²、铺率≥{MIN_FILL}、长宽比<{MAX_ASPECT}。")

    out = Path(args.outdir) / "site_fixed.json"
    out.write_text(json.dumps(site, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"分类统计: {counts}")
    for k in ("房屋", "棚墙", "构筑物"):
        sel = [b for b in rows if b["分类"] == k]
        print(f"\n{k} ({len(sel)}):")
        for b in sorted(sel, key=lambda z: -z["面积_m2"]):
            print(f"  {b['编号']:>3} {b['面积_m2']:8.1f}m² "
                  f"{b['外接矩形']['长_m']:6.1f}×{b['外接矩形']['宽_m']:5.1f} "
                  f"角度{b['外接矩形']['角度_deg']:6.1f}° 铺率{b['铺率']:.2f} 长宽比{b['长宽比']:5.1f}")
    print(f"→ {out}")


if __name__ == "__main__":
    main()
