#!/usr/bin/env python3
"""DXF 线稿 → 场地平面区块（JSON）+ 校对图。

思路：把线稿按 0.1 m/px 栅格化成「墙」，墙体围住的空白区域就是区块
（比 shapely.polygonize 稳：不受线段没闭合、端点没咬合影响），
再用 region 内命中的文字给区块贴标签。

用法:
    .venv/bin/python 砚坪乐/tools/build_site_json.py [图纸.dxf]

输出:
    out/site_zones.json   场地区块表（毫米原坐标 + 米制局部坐标 + 面积 + 标签 + 置信度）
    out/zones_check.png   校对图（原线稿 + 区块色块 + 编号 + 文字）
零随机，同一输入同一输出。
"""
import json
import os
import sys
from collections import Counter
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import numpy as np
import ezdxf
from scipy import ndimage
from shapely.geometry import Point, Polygon

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
PX_PER_M = 10          # 0.1 m / px
MIN_AREA_M2 = 3.0      # 小于这个面积的碎块当噪声
LINE_PX = 2            # 线宽（px）≈ 0.2 m

# 标签 → (类别, 材质占位, 颜色)
CATEGORY = {
    "三层建筑": ("建筑", "concrete"),
    "一层建筑": ("建筑", "concrete"),
    "户外平台": ("平台", "wood_deck"),
    "平台": ("平台", "wood_deck"),
    "楼梯": ("楼梯", "stone_step"),
    "道路": ("道路", "asphalt"),
    "过道": ("道路", "paving"),
    "山间小路": ("道路", "gravel_path"),
    "山体": ("山体绿化", "grass_slope"),
    "阶梯剧场": ("剧场", "stone_step"),
}
COLOR = {"建筑": "#3b6ea5", "平台": "#c98f3f", "楼梯": "#8a6fbf",
         "道路": "#6b6b6b", "山体绿化": "#4f8f3f", "剧场": "#b5473f",
         "绿化": "#8fbf6f", "未命名": "#bbbbbb"}


def segments_from(ent):
    t = ent.dxftype()
    if t == "LINE":
        s, e = ent.dxf.start, ent.dxf.end
        yield (s.x, s.y), (e.x, e.y)
    elif t == "LWPOLYLINE":
        pts = [(p[0], p[1]) for p in ent.get_points()]
        if ent.closed and len(pts) > 2:
            pts.append(pts[0])
        for a, b in zip(pts, pts[1:]):
            yield a, b
    elif t == "SPLINE":
        try:
            pts = [(v[0], v[1]) for v in ent.flattening(1.0)]
        except Exception:
            pts = [(p[0], p[1]) for p in ent.control_points]
        for a, b in zip(pts, pts[1:]):
            yield a, b


def main(path):
    doc = ezdxf.readfile(path)
    msp = doc.modelspace()

    segs = []
    for ent in msp:
        segs.extend(segments_from(ent))
    segs = [s for s in segs if np.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) > 0.5]

    xs = [p[0] for s in segs for p in s]
    ys = [p[1] for s in segs for p in s]
    ox, oy = min(xs), min(ys)
    w = int((max(xs) - ox) / 1000 * PX_PER_M) + 3
    h = int((max(ys) - oy) / 1000 * PX_PER_M) + 3

    mask = np.zeros((h, w), dtype=bool)
    for (x1, y1), (x2, y2) in segs:
        a = ((y1 - oy) / 1000 * PX_PER_M, (x1 - ox) / 1000 * PX_PER_M)
        b = ((y2 - oy) / 1000 * PX_PER_M, (x2 - ox) / 1000 * PX_PER_M)
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) + 1
        for i in range(n + 1):
            t = i / n
            yy = int(round(a[0] + (b[0] - a[0]) * t))
            xx = int(round(a[1] + (b[1] - a[1]) * t))
            mask[max(0, min(h - 1, yy)), max(0, min(w - 1, xx))] = True
    mask = ndimage.binary_dilation(mask, iterations=1)  # 补缝隙

    free = ~mask
    lab, nlab = ndimage.label(free)
    print(f"栅格 {w}×{h} px，线宽后墙 {mask.sum()} px，空白连通块 {nlab} 个")

    texts = []
    for ent in msp.query("TEXT"):
        p = ent.dxf.insert
        texts.append((ent.dxf.text, p.x, p.y))

    zones = []
    for i in range(1, nlab + 1):
        comp = (lab == i)
        area_m2 = comp.sum() / PX_PER_M ** 2
        if area_m2 < MIN_AREA_M2:
            continue
        # 贴边 = 图外
        edge = comp[0, :].any() or comp[-1, :].any() or comp[:, 0].any() or comp[:, -1].any()
        ys_i, xs_i = np.nonzero(comp)
        cx = ox + xs_i.mean() / PX_PER_M * 1000
        cy = oy + ys_i.mean() / PX_PER_M * 1000
        hits = [t for t, tx, ty in texts if comp[
            max(0, min(h - 1, int((ty - oy) / 1000 * PX_PER_M))),
            max(0, min(w - 1, int((tx - ox) / 1000 * PX_PER_M)))]]
        label = max(set(hits), key=hits.count) if hits else ""
        cat, mat = CATEGORY.get(label, ("未命名", "unknown"))
        poly = comp_to_polygon(comp, ox, oy)
        zones.append({
            "id": None,
            "标签": label,
            "类别": cat,
            "材质占位": mat,
            "面积_㎡": round(area_m2, 1),
            "质心_mm": [round(cx, 1), round(cy, 1)],
            "是否贴边": bool(edge),
            "命中文字": hits,
            "依据": "文字标注落点" if label else "无标注，未判定",
            "置信度": 0.7 if label else 0.2,
            "多边形_m": poly,
        })

    # 去掉外框细环：bbox 几乎覆盖全场但面积却很小
    W = (max(xs) - ox) / 1000
    H = (max(ys) - oy) / 1000
    kept = []
    for z in zones:
        v = z["多边形_m"]
        if len(v) >= 3:
            bx = (max(p[0] for p in v) - min(p[0] for p in v))
            by = (max(p[1] for p in v) - min(p[1] for p in v))
            if z["是否贴边"] and bx > 0.9 * W and by > 0.9 * H and z["面积_㎡"] < 200:
                print(f"  丢弃外框细环: {z['面积_㎡']}㎡")
                continue
        kept.append(z)
    zones = kept
    zones.sort(key=lambda z: -z["面积_㎡"])
    for i, z in enumerate(zones, 1):
        z["id"] = f"Z{i:02d}"

    # 用户人工判读覆盖（params/用户判读.json）
    ov_path = PROJ / "params" / "用户判读.json"
    applied = 0
    if ov_path.exists():
        ov = json.loads(ov_path.read_text(encoding="utf-8"))
        for z in zones:
            o = ov.get(z["id"])
            if not o:
                continue
            z["原自动判读"] = {"标签": z["标签"], "类别": z["类别"], "置信度": z["置信度"]}
            for k in ("标签", "类别", "材质占位", "备注"):
                if k in o:
                    z[k] = o[k]
            z["依据"] = "用户判读 2026-12-04"
            z["置信度"] = 1.0
            applied += 1
        print(f"用户判读覆盖: {applied} 块")

    # 用户逐处指定、但面积小于阈值没成块的补充平台（params/补充平台.json）
    sup_path = PROJ / "params" / "补充平台.json"
    if sup_path.exists():
        sup = json.loads(sup_path.read_text(encoding="utf-8")).get("平台", [])
        n = max(int(z["id"][1:]) for z in zones)
        for k, it in enumerate(sup, 1):
            v = it["多边形_m"]
            zones.append({
                "id": f"Z{n + k:02d}",
                "标签": it["标签"],
                "类别": it["类别"],
                "材质占位": it["材质占位"],
                "面积_㎡": it["面积_㎡"],
                "质心_mm": [round(ox + it["质心"][0] * 1000, 1),
                            round(oy + it["质心"][1] * 1000, 1)],
                "是否贴边": False,
                "命中文字": [],
                "多边形_m": v,
                "依据": it["依据"],
                "置信度": it["置信度"],
                "备注": f'补充自 {it["来源点"]}',
            })
        print(f"补充平台: {len(sup)} 块")

    data = {
        "源文件": Path(path).name,
        "坐标系": {
            "原图": "绝对坐标，毫米，未投影（X≈3.22e6, Y≈1.37e5 大数偏移）",
            "局部": "局部米制：左上角为原点，X 向东、Y 向北；换算 x_mm = X_局部*1000 + 3223768.775, y_mm = Y_局部*1000 + 136728.374",
        },
        "范围_mm": [round(v, 1) for v in (ox, oy, max(xs), max(ys))],
        "场地尺寸_m": [round((max(xs) - ox) / 1000, 1), round((max(ys) - oy) / 1000, 1)],
        "栅格精度_m": 1 / PX_PER_M,
        "最小成块面积_㎡": MIN_AREA_M2,
        "类别统计": dict(Counter(z["类别"] for z in zones).most_common()),
        "区块": zones,
        "说明": "区块由栅格连通域提取，边界精度约 0.1–0.3 m；标签靠文字落点判定，标注位置偏的会落到未命名，需人工复核。",
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "site_zones.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {OUT/'site_zones.json'}  区块 {len(zones)} 个")
    print("类别:", data["类别统计"])

    render(segs, texts, zones, (ox, oy, max(xs), max(ys)), OUT / "zones_check.png")
    print(f"→ {OUT/'zones_check.png'}")


def comp_to_polygon(comp, ox, oy):
    """连通域 → 外轮廓（米制局部坐标，简化 0.2 m）。"""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    # 用等高线取外轮廓
    padded = np.pad(comp.astype(float), 1)
    fig = plt.figure()
    cs = plt.contour(padded, levels=[0.5])
    paths = cs.allsegs[0]
    plt.close(fig)
    if not paths:
        return []
    path = max(paths, key=len)
    pts = []
    for x, y in path:  # matplotlib contour 路径是 (列, 行) = (x, y)
        x_m = round((x - 1) / PX_PER_M, 2)
        y_m = round((y - 1) / PX_PER_M, 2)
        if not pts or (abs(pts[-1][0] - x_m) > 0.15 or abs(pts[-1][1] - y_m) > 0.15):
            pts.append([x_m, y_m])
    if len(pts) > 3:
        poly = Polygon(pts).simplify(0.2)
        pts = [[round(a, 2), round(b, 2)] for a, b in poly.exterior.coords]
    return pts[:400]


def render(segs, texts, zones, ext, png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib import font_manager
    for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
        if any(f.name == cand for f in font_manager.fontManager.ttflist):
            plt.rcParams["font.sans-serif"] = [cand]
            break
    plt.rcParams["axes.unicode_minus"] = False

    fig, ax = plt.subplots(figsize=(20, 12.5), dpi=150)
    ox, oy = ext[0], ext[1]
    for a, b in segs:
        ax.plot([(a[0] - ox) / 1000, (b[0] - ox) / 1000],
                [(a[1] - oy) / 1000, (b[1] - oy) / 1000], color="#444", lw=0.35)
    for z in zones:
        if len(z["多边形_m"]) < 3:
            continue
        v = z["多边形_m"]
        ax.fill([p[0] for p in v], [p[1] for p in v], color=COLOR[z["类别"]],
                alpha=0.22, ec=COLOR[z["类别"]], lw=0.7)
        if z["面积_㎡"] >= 8:
            cx = sum(p[0] for p in v) / len(v)
            cy = sum(p[1] for p in v) / len(v)
            ax.text(cx, cy, f'{z["id"]} {z["标签"] or "?"}\n{z["面积_㎡"]:.0f}㎡', fontsize=4.6,
                    color="#111", ha="center", va="center",
                    bbox=dict(fc="white", alpha=0.65, lw=0, pad=0.6))
    ax.set_aspect("equal")
    ax.set_xlim(0, (ext[2] - ext[0]) / 1000 + 2)
    ax.set_ylim(0, (ext[3] - ext[1]) / 1000 + 2)
    ax.set_title(f'砚坪乐室外 · 区块校对（{len(zones)} 块，0.1 m 栅格）', fontsize=10)
    ax.grid(alpha=0.15, lw=0.3)
    fig.tight_layout()
    fig.savefig(png)
    plt.close(fig)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(PROJ / "图纸" / "砚枰乐室外(1).dxf"))
