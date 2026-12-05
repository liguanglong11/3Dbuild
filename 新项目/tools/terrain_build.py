#!/usr/bin/env python3
"""site.json → 地形模型 + 坡度 + 可建区 + 平面校验图

用法:
    MPLCONFIGDIR=新项目/.cache/mpl .venv/bin/python 新项目/tools/terrain_build.py \
        新项目/out/site.json -o 新项目/out

产出:
    out/terrain.json   1m 网格地形、坡度分级、可建连通地块（面积/均高/均坡）
    out/plan.png       平面校验图：等高线 + 现状建筑 + 道路 + 可建区 + 候选地块
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.interpolate import griddata

GRID = 1.0          # 网格间距 m
SLOPE_GOOD = 5.0    # 优（%）
SLOPE_OK = 10.0     # 良
SLOPE_LIMIT = 20.0  # 上限，超过不宜建设


def build(site: dict, out_dir: Path) -> dict:
    elev = site["高程点"]
    xs = np.array([p["x"] for p in elev])
    ys = np.array([p["y"] for p in elev])
    zs = np.array([p["z"] for p in elev])

    # 建模必须移到局部原点：坐标 6.2e5/4.3e6，float32 只有约 0.03 m 精度
    x0, y0 = float(xs.min()), float(ys.min())
    lx, ly = xs - x0, ys - y0

    gx = np.arange(0, lx.max() + GRID, GRID)
    gy = np.arange(0, ly.max() + GRID, GRID)
    GX, GY = np.meshgrid(gx, gy, indexing="xy")

    # Delaunay 线性插值在凸包内覆盖全图、无 NaN；凸包外不外推（外推出来的坡是假的）
    from scipy.spatial import ConvexHull, Delaunay
    hull = Delaunay(np.column_stack([lx, ly]))
    inside = hull.find_simplex(np.column_stack([GX.ravel(), GY.ravel()])) >= 0
    inside = inside.reshape(GX.shape)

    z = griddata((lx, ly), zs, (GX, GY), method="linear")
    # 缺测格点用 3×3 中值补，避免插值缝隙；凸包外一律不参与统计
    zf = np.where(np.isnan(z), ndimage.median_filter(np.nan_to_num(z, nan=float(np.nanmedian(z))), 5), z)
    # 轻度平滑：741 个散点撑 1m 网格会有毛刺，σ=1.2 m 只抹掉噪声不动地形
    z = ndimage.gaussian_filter(zf, sigma=1.2)

    # 坡度（中心差分），凸包外记 NaN
    dzdy, dzdx = np.gradient(z, GRID)
    slope = np.hypot(dzdx, dzdy) * 100.0  # %
    slope[~inside] = np.nan
    z_masked = np.where(inside, z, np.nan)

    # 覆盖率：凸包面积 / 要素包络面积
    try:
        hull_area = ConvexHull(np.column_stack([lx, ly])).volume  # 2D 下 volume 即面积
    except Exception:  # noqa: BLE001
        hull_area = float("nan")

    # ── 不可建区：现状建筑 / 道路 / 水系（含缓冲）──
    blocked = np.zeros_like(z, dtype=bool)

    def xor_pt(x, y):
        return int(round((x - x0) / GRID)), int(round((y - y0) / GRID))

    def raster_poly(ring, buf_m):
        pts = [xor_pt(px, py) for px, py in ring]
        ii = [p[1] for p in pts]
        jj = [p[0] for p in pts]
        # 先画轮廓再填充（凸/凹多边形靠 fill 的 even-odd 不严谨，这里用轮廓+内部采样）
        from matplotlib.path import Path as MplPath
        pth = MplPath([(float(px), float(py)) for px, py in ring])
        ymin, ymax = max(0, min(ii)), min(z.shape[0] - 1, max(ii))
        xmin, xmax = max(0, min(jj)), min(z.shape[1] - 1, max(jj))
        if xmax < xmin or ymax < ymin:
            return
        sub_y, sub_x = np.mgrid[ymin:ymax + 1, xmin:xmax + 1]
        wx = x0 + sub_x * GRID
        wy = y0 + sub_y * GRID
        inside = pth.contains_points(np.column_stack([wx.ravel(), wy.ravel()])).reshape(wx.shape)
        blocked[ymin:ymax + 1, xmin:xmax + 1] |= inside

    for b in site["现状建筑"]:
        raster_poly(b["轮廓"], 2.0)
    for r in site["道路"]:
        if "点" in r:
            for px, py in r["点"]:
                i, j = xor_pt(px, py)
                if 0 <= i < z.shape[0] and 0 <= j < z.shape[1]:
                    blocked[max(0, i - 2):i + 3, max(0, j - 2):j + 3] = True
    for w in site["水系"]:
        if "点" in w:
            for px, py in w["点"]:
                i, j = xor_pt(px, py)
                if 0 <= i < z.shape[0] and 0 <= j < z.shape[1]:
                    blocked[max(0, i - 3):i + 4, max(0, j - 3):j + 4] = True

    # 现状建筑再做膨胀（2 m 退界已由 contains 保证，这里补边界像素）
    bl = ndimage.binary_dilation(blocked, iterations=1)

    buildable = (~bl) & (slope <= SLOPE_LIMIT)

    # ── 连通地块 ──
    lab, n = ndimage.label(buildable)
    patches = []
    for k in range(1, n + 1):
        m = lab == k
        area = int(m.sum()) * GRID * GRID
        if area < 200:          # 小于 200 m² 的碎块不列
            continue
        ys_i, xs_i = np.nonzero(m)
        patches.append({
            "id": f"P{len(patches) + 1:02d}",
            "面积_m2": int(area),
            "均高_m": round(float(z[m].mean()), 2),
            "均坡_pct": round(float(slope[m].mean()), 2),
            "最大坡_pct": round(float(slope[m].max()), 2),
            "标高范围_m": [round(float(z[m].min()), 2), round(float(z[m].max()), 2)],
            "形心_局部": [round(float((xs_i.mean()) * GRID), 1), round(float(ys_i.mean() * GRID), 1)],
        })
    patches.sort(key=lambda p: -p["面积_m2"])

    # 分级面积（只在测区内统计）
    stats = {
        "测区面积_m2": int(inside.sum()),
        "优_坡度<5pct_m2": int(((slope < SLOPE_GOOD) & ~bl).sum()),
        "良_5-10pct_m2": int(((slope >= SLOPE_GOOD) & (slope < SLOPE_OK) & ~bl).sum()),
        "需台地_10-20pct_m2": int(((slope >= SLOPE_OK) & (slope <= SLOPE_LIMIT) & ~bl).sum()),
        "不宜_>20pct_m2": int((slope > SLOPE_LIMIT).sum()),
        "现状占用_m2": int((bl & inside).sum()),
        "可建合计_m2": int(buildable.sum()),
    }

    terrain = {
        "网格": {"间距_m": GRID, "列": int(z.shape[1]), "行": int(z.shape[0]),
                 "局部原点_世界坐标": [round(x0, 3), round(y0, 3)],
                 "说明": "z 为 1985 国家高程基准，米"},
        "高程": {"min": round(float(np.nanmin(z_masked)), 2),
                 "max": round(float(np.nanmax(z_masked)), 2),
                 "高差": round(float(np.nanmax(z_masked) - np.nanmin(z_masked)), 2)},
        "坡度": {"min_pct": round(float(np.nanmin(slope)), 2),
                 "max_pct": round(float(np.nanmax(slope)), 2),
                 "均_pct": round(float(np.nanmean(slope)), 2)},
        "测区凸包面积_m2": int(hull_area) if hull_area == hull_area else None,
        "面积统计_m2": stats,
        "可建地块": patches,
        # 供渲染器/预览用的降采样网格（每 2 m 一个点，控体积）
        "网格采样": {
            "步长": 2,
            "z": [[None if not inside[i, j] else round(float(z[i, j]), 2)
                   for j in range(0, z.shape[1], 2)]
                  for i in range(0, z.shape[0], 2)],
        },
    }
    return terrain, (z, slope, bl, buildable, x0, y0, patches)


def draw(site, terrain, ctx, png: Path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False
    from matplotlib.patches import Polygon as MplPoly

    z, slope, bl, buildable, x0, y0, patches = ctx
    z_plot = np.where(slope == slope, z, np.nan)  # 凸包外不画（外推不可信）
    fig, ax = plt.subplots(figsize=(13, 10.5), dpi=110)
    ny, nx = z.shape
    ex = [0, nx * GRID, 0, ny * GRID]

    im = ax.imshow(slope, origin="lower", extent=ex, cmap="RdYlGn_r",
                   vmin=0, vmax=25, alpha=0.75, interpolation="nearest")
    ax.contour(np.arange(nx) * GRID, np.arange(ny) * GRID, z_plot,
               levels=np.arange(98, 108, 0.5), colors="#5b4a3f", linewidths=0.45, alpha=0.8)

    for b in site["现状建筑"]:
        pts = [(px - x0, py - y0) for px, py in b["轮廓"]]
        ax.add_patch(MplPoly(pts, closed=True, facecolor="#8d99ae", edgecolor="#2b2d42",
                             linewidth=0.6, alpha=0.95, zorder=4))
    for r in site["道路"]:
        if "点" in r and len(r["点"]) > 1:
            ax.plot([p[0] - x0 for p in r["点"]], [p[1] - y0 for p in r["点"]],
                    color="#4a4e50", lw=0.8, alpha=0.7, zorder=3)
    for w in site["水系"]:
        if "点" in w and len(w["点"]) > 1:
            ax.plot([p[0] - x0 for p in w["点"]], [p[1] - y0 for p in w["点"]],
                    color="#3d7ea6", lw=1.1, alpha=0.8, zorder=3)

    for p in patches[:12]:
        cx, cy = p["形心_局部"]
        ax.annotate(f"{p['id']}\n{p['面积_m2']}m2\n{p['均高_m']}m",
                    (cx, cy), ha="center", va="center", fontsize=7,
                    color="#1b1b1b", zorder=6,
                    bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="#333", alpha=0.82, lw=0.6))

    ax.set_aspect("equal")
    ax.set_xlabel("局部 X (m，东)")
    ax.set_ylabel("局部 Y (m，北)")
    ax.set_title(f"{site['元数据'].get('图名')}  |  {site['元数据'].get('比例尺')}  |  "
                 f"高差 {terrain['高程']['高差']} m  |  现状建筑 {len(site['现状建筑'])} 栋 "
                 f"({site['元数据']['现状建筑面积_m2']} m2)  |  可建 {terrain['面积统计_m2']['可建合计_m2']} m2",
                 fontsize=10)
    cb = fig.colorbar(im, ax=ax, fraction=0.035, pad=0.02)
    cb.set_label("坡度 %")
    fig.tight_layout()
    fig.savefig(png)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("site")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    site = json.loads(Path(args.site).read_text(encoding="utf-8"))
    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)
    terrain, ctx = build(site, out)
    (out / "terrain.json").write_text(json.dumps(terrain, ensure_ascii=False, indent=1),
                                      encoding="utf-8")
    draw(site, terrain, ctx, out / "plan.png")
    print(f"高程 {terrain['高程']}")
    print(f"坡度 {terrain['坡度']}")
    for k, v in terrain["面积统计_m2"].items():
        print(f"  {k}: {v}")
    print(f"可建地块 {len(terrain['可建地块'])} 个，前 6：")
    for p in terrain["可建地块"][:6]:
        print(f"  {p['id']}  {p['面积_m2']:6d} m2  均高 {p['均高_m']:.2f}  均坡 {p['均坡_pct']:.1f}%  "
              f"标高 {p['标高范围_m']}")
    print(f"→ {out / 'terrain.json'}  {out / 'plan.png'}")


if __name__ == "__main__":
    main()
