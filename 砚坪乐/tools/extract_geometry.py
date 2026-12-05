#!/usr/bin/env python3
"""DXF → 场地几何（面域）+ 平面预览图。

用法:
    .venv/bin/python 砚坪乐/tools/extract_geometry.py 砚坪乐/图纸/xxx.dxf

做三件事：
1. 把 LINE / LWPOLYLINE / SPLINE 拆成线段，用 shapely 做平面图 → 面域（polygonize）；
2. 用 TEXT 标注点落入面域来给面域贴标签（平台/楼梯/山体/道路…），落不进的记为未命名；
3. 出 out/site_faces.json + out/plan_preview.png。
零随机，同一输入同一输出。
"""
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import ezdxf
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polygonize, unary_union

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"


def segments_from(ent):
    t = ent.dxftype()
    if t == "LINE":
        s, e = ent.dxf.start, ent.dxf.end
        yield LineString([(s.x, s.y), (e.x, e.y)])
    elif t == "LWPOLYLINE":
        pts = [(p[0], p[1]) for p in ent.get_points()]
        if ent.closed and len(pts) > 2:
            pts.append(pts[0])
        for a, b in zip(pts, pts[1:]):
            yield LineString([a, b])
    elif t == "SPLINE":
        try:
            pts = [(v[0], v[1]) for v in ent.flattening(1.0)]
        except Exception:
            pts = [(p[0], p[1]) for p in ent.control_points]
        for a, b in zip(pts, pts[1:]):
            yield LineString([a, b])


def main(path):
    doc = ezdxf.readfile(path)
    msp = doc.modelspace()

    segs = []
    for ent in msp:
        segs.extend(segments_from(ent))
    segs = [s for s in segs if s.length > 0.5]  # 忽略 <0.5mm 的碎线
    print(f"线段数: {len(segs)}")

    texts = []
    for ent in msp.query("TEXT"):
        p = ent.dxf.insert
        texts.append({"文本": ent.dxf.text, "x": round(p.x, 1), "y": round(p.y, 1),
                      "字高": round(ent.dxf.height, 1)})

    faces = []
    for poly in polygonize(unary_union(segs)):
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty or poly.area < 1e6:  # <1㎡ 的碎面不要
            continue
        labels = [t["文本"] for t in texts if poly.contains(Point(t["x"], t["y"]))]
        faces.append({
            "面积_㎡": round(poly.area / 1e6, 1),
            "标签": max(set(labels), key=labels.count) if labels else "",
            "命中文字": labels,
            "质心": [round(poly.centroid.x, 1), round(poly.centroid.y, 1)],
            "顶点": [[round(x, 1), round(y, 1)] for x, y in poly.exterior.coords],
        })
    faces.sort(key=lambda f: -f["面积_㎡"])
    print(f"面域数: {len(faces)}（≥1㎡）")
    from collections import Counter
    print("标签分布:", dict(Counter(f["标签"] or "未命名" for f in faces).most_common()))

    bbox = [round(v, 1) for v in unary_union(segs).bounds]
    data = {
        "源文件": Path(path).name,
        "单位": "mm（DXF INSUNITS=4）",
        "坐标系": "原图绝对坐标（含大数偏移），未投影",
        "包围盒_mm": bbox,
        "尺寸_米": [round((bbox[2] - bbox[0]) / 1000, 1), round((bbox[3] - bbox[1]) / 1000, 1)],
        "线段数": len(segs),
        "文字数": len(texts),
        "面域": faces,
        "文字": texts,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "site_faces.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {OUT/'site_faces.json'}")

    render(segs, texts, faces, bbox, OUT / "plan_preview.png")
    print(f"→ {OUT/'plan_preview.png'}")


def render(segs, texts, faces, bbox, png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib import font_manager

    # 中文字体（没有就用默认，会出豆腐块）
    for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei", "Microsoft YaHei"]:
        if any(f.name == cand for f in font_manager.fontManager.ttflist):
            plt.rcParams["font.sans-serif"] = [cand]
            break
    plt.rcParams["axes.unicode_minus"] = False

    fig, ax = plt.subplots(figsize=(20, 12.5), dpi=150)
    for s in segs:
        x, y = s.xy
        ax.plot(x, y, color="#333", lw=0.35, solid_capstyle="round")
    for f in faces:
        v = f["顶点"]
        ax.fill([p[0] for p in v], [p[1] for p in v], alpha=0.12,
                color="#2a7" if "平台" in f["标签"] else "#a72" if "山" in f["标签"] else "#27a")
    for t in texts:
        ax.text(t["x"], t["y"], t["文本"], fontsize=5.5, ha="center", va="center", color="#b00")
    ax.set_aspect("equal")
    ax.set_xlim(bbox[0] - 2000, bbox[2] + 2000)
    ax.set_ylim(bbox[1] - 2000, bbox[3] + 2000)
    ax.set_title(f"砚枰乐室外 · 平面（{len(segs)} 段线 / {len(faces)} 个面域）", fontsize=10)
    ax.grid(alpha=0.15, lw=0.3)
    fig.tight_layout()
    fig.savefig(png)
    plt.close(fig)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(PROJ / "图纸" / "砚枰乐室外(1).dxf"))
