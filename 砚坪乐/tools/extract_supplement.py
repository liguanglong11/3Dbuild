#!/usr/bin/env python3
"""把用户指定为「平台」但没成块的 6 处，从 DXF 线稿里抠出小多边形，写进 params/补充平台.json。

用法: .venv/bin/python 砚坪乐/tools/extract_supplement.py
"""
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import ezdxf
import numpy as np
from scipy import ndimage
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_site_json import segments_from  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
PARAMS = PROJ / "params"

# 用户逐处指定为「平台」的 6 处（P6 判为楼梯，不在此列）
PTS = [("P1", 25.1, 24.0), ("P2", 32.3, 27.6), ("P3", 35.9, 27.8),
       ("P4", 44.8, 28.3), ("P5", 48.7, 28.6), ("P7", 100.7, 44.3),
       ("Q1", 66.7, 39.7)]   # Q1 = S03/S04 之间的未标号平台；Q2 手工给（图形未闭合）


def main():
    doc = ezdxf.readfile(next((PROJ / "图纸").glob("*.dxf")))
    msp = doc.modelspace()
    ox = min(min(a[0], b[0]) for e in msp for a, b in segments_from(e))
    oy = min(min(a[1], b[1]) for e in msp for a, b in segments_from(e))
    segs = [((a[0] - ox) / 1000, (a[1] - oy) / 1000, (b[0] - ox) / 1000, (b[1] - oy) / 1000)
            for e in msp for a, b in segments_from(e)]

    items = []
    for pid, cx, cy in PTS:
        r, px = 4.0, 25
        x0, x1, y0, y1 = cx - r, cx + r, cy - r, cy + r
        sl = [s for s in segs if max(s[0], s[2]) >= x0 and min(s[0], s[2]) <= x1
              and max(s[1], s[3]) >= y0 and min(s[1], s[3]) <= y1]
        W = int(2 * r * px) + 1
        m = np.zeros((W, W), bool)
        for x1_, y1_, x2_, y2_ in sl:
            n = int(max(abs(x2_ - x1_), abs(y2_ - y1_)) * px) + 1
            for i in range(n + 1):
                t = i / n
                xx = int(round((x1_ - x0 + (x2_ - x1_) * t) * px))
                yy = int(round((y1_ - y0 + (y2_ - y1_) * t) * px))
                if 0 <= yy < W and 0 <= xx < W:
                    m[yy, xx] = True
        m = ndimage.binary_dilation(m, iterations=1)
        lab, nl = ndimage.label(~m)
        # 取「包含该点」的空白区；不包含就取最近的 0.4–6 ㎡ 区
        tx, ty = int(round((cx - x0) * px)), int(round((cy - y0) * px))
        lid = lab[ty, tx]
        if lid == 0:
            best, bl = None, -1
            for i in range(1, nl + 1):
                a = (lab == i).sum() / px ** 2
                if not (0.4 <= a <= 6):
                    continue
                ys, xs = np.nonzero(lab == i)
                d = ((x0 + xs.mean() / px - cx) ** 2 + (y0 + ys.mean() / px - cy) ** 2) ** 0.5
                if best is None or d < best[0]:
                    best, bl = (d, i), i
            if best is None:
                print(f'{pid}: 取不到封闭区')
                continue
            lid = bl
        comp = (lab == lid)
        area = comp.sum() / px ** 2
        from matplotlib import pyplot as plt
        fig = plt.figure()
        cs = plt.contour(np.pad(comp.astype(float), 1), [0.5])
        paths = cs.allsegs[0]
        plt.close(fig)
        if not paths:
            print(f'{pid}: 轮廓为空')
            continue
        path = max(paths, key=len)
        pts = [((x - 1) / px + x0, (y - 1) / px + y0) for x, y in path]
        poly = Polygon(pts).buffer(0).simplify(0.06)
        coords = [[round(x, 2), round(y, 2)] for x, y in poly.exterior.coords]
        c = poly.centroid
        print(f'{pid}: {area:.2f} ㎡ 质心({c.x:.1f},{c.y:.1f}) 顶点 {len(coords)}')
        items.append({
            "来源点": pid,
            "标签": "平台",
            "类别": "平台",
            "材质占位": "wood_deck",
            "面积_㎡": round(poly.area, 2),
            "质心": [round(c.x, 1), round(c.y, 1)],
            "多边形_m": coords,
            "依据": "用户判读 2026-12-04 逐处指定（P 点补块）",
            "置信度": 1.0,
        })

    # Q2：Z20 / Z24 交接处的小平台，图上未闭合，按用户描述手工给 1.4×1.4 m
    qx, qy = 111.55, 52.35
    items.append({
        "来源点": "Q2",
        "标签": "平台",
        "类别": "平台",
        "材质占位": "wood_deck",
        "面积_㎡": round(0.9 * 0.8, 2),
        "质心": [qx, qy],
        "多边形_m": [[qx - 0.45, qy - 0.4], [qx + 0.45, qy - 0.4],
                     [qx + 0.45, qy + 0.4], [qx - 0.45, qy + 0.4]],
        "依据": "用户口述 2026-12-04：Z20/Z24 交接处、比两块低一级；几何未闭合，按现场描述手工给",
        "置信度": 0.8,
    })

    PARAMS.mkdir(exist_ok=True)
    (PARAMS / "补充平台.json").write_text(
        json.dumps({"_说明": "用户指定为平台的 6 处小平台，由 extract_supplement.py 从 DXF 抠出；"
                              "build_site_json.py 生成区块后追加为 Z34 起的编号。",
                    "平台": items}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f'→ {PARAMS/"补充平台.json"}')


if __name__ == "__main__":
    main()
