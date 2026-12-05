#!/usr/bin/env python3
"""把卫星截图配准到地形图坐标系（相似变换：缩放 + 旋转 + 平移）。

思路：
  1. 从卫星图里抠出「非植被」掩膜（建筑/硬化地面），做腐蚀去掉细路；
  2. 对建好的掩膜取距离变换 D（图像里离最近像素的像素距离，×分辨率=米）；
  3. 把 DWG 建筑轮廓按 1 m 采样成点集，用变换 (θ, s, tx, ty) 投到图像，
     目标函数 = 采样点处 D 的加权均值（越小越贴合）；
  4. 先按「形心对齐 + 网格扫角度/比例」找初值，再 Nelder-Mead 精修。

用法:
    .venv/bin/python 新项目/tools/register_satellite.py 卫星 图 site.json -o 新项目/out
输出 out/sat_transform.json: {θ, s, tx, ty, 残差_m, 控制点数}
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage, optimize


def building_mask(im: np.ndarray) -> np.ndarray:
    """非植被掩膜：植被 G 明显高于 R/B；建筑灰/白/红都不满足。"""
    r, g, b = im[..., 0].astype(float), im[..., 1].astype(float), im[..., 2].astype(float)
    veg = (g > r * 1.12) & (g > b * 1.05)
    m = ~veg
    m = ndimage.binary_closing(m, np.ones((5, 5)))
    m = ndimage.binary_opening(m, np.ones((3, 3)))
    # 腐蚀一次：去掉细路和边线，只留大块建筑/硬化地
    m = ndimage.binary_erosion(m, np.ones((3, 3)))
    m = ndimage.binary_dilation(m, np.ones((3, 3)))
    return m


def sample_polygons(buildings, step=1.0):
    """把每个建筑轮廓按 step 米栅格化采样，返回点集与世界面积权重。"""
    pts, w = [], []
    for b in buildings:
        ring = np.array(b["轮廓"], dtype=float)
        xmin, ymin = ring.min(0)
        xmax, ymax = ring.max(0)
        gx = np.arange(xmin + step / 2, xmax, step)
        gy = np.arange(ymin + step / 2, ymax, step)
        if len(gx) == 0 or len(gy) == 0:
            continue
        GX, GY = np.meshgrid(gx, gy)
        # 射线法判定内部
        inside = np.zeros(GX.shape, dtype=bool)
        n = len(ring)
        for i in range(n):
            x1, y1 = ring[i]
            x2, y2 = ring[(i + 1) % n]
            if y1 == y2:
                continue
            cond = ((GY >= min(y1, y2)) & (GY < max(y1, y2)))
            xi = (x2 - x1) * (GY - y1) / (y2 - y1) + x1
            inside ^= cond & (GX < xi)
        pts.append(np.column_stack([GX[inside], GY[inside]]))
        w.append(np.full(inside.sum(), b.get("面积_m2", 1.0)))
    P = np.vstack(pts) if pts else np.zeros((0, 2))
    W = np.concatenate(w) if w else np.zeros(0)
    return P, W / W.sum()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("site")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()

    im = np.asarray(Image.open(args.image).convert("RGB"))
    H, W = im.shape[:2]
    site = json.loads(Path(args.site).read_text(encoding="utf-8"))
    ox, oy = site["坐标系统"]["坐标范围"]["xmin"], site["坐标系统"]["坐标范围"]["ymin"]

    mask = building_mask(im)
    D = ndimage.distance_transform_edt(~mask)  # 像素距离

    # 只取像样的建筑（≥30 m²），小碎块会污染拟合
    bs = [b for b in site["现状建筑"] if b["面积_m2"] >= 30]
    P, Wt = sample_polygons(bs, step=1.5)
    P[:, 0] -= ox
    P[:, 1] -= oy
    print(f"建筑 {len(bs)} 栋，采样点 {len(P)}，图像 {W}x{H}")
    print(f"掩膜占比 {mask.mean() * 100:.1f}%")

    # 用掩膜的大块连通域质心做初始落点参考
    lab, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    keep = np.argsort(sizes)[::-1][:1]
    big = lab == (keep[0] + 1)
    ys, xs = np.nonzero(big)
    img_c = np.array([xs.mean(), ys.mean()])
    print(f"最大硬化块质心 {img_c.round(1)}，面积 {sizes[keep[0]]:.0f}px")

    # 采样点形心（局部坐标）
    pc = (P * Wt[:, None]).sum(0)

    def cost(p):
        th, s, tx, ty = p
        c, si = np.cos(th), np.sin(th)
        R = np.array([[c, -si], [si, c]])
        Q = (P @ R.T) * s
        x = Q[:, 0] + tx
        y = Q[:, 1] + ty
        ok = (x >= 0) & (x < W - 1) & (y >= 0) & (y < H - 1)
        if ok.sum() < len(P) * 0.5:
            return 1e6
        d = D[np.clip(y.astype(int), 0, H - 1), np.clip(x.astype(int), 0, W - 1)]
        return float((d * Wt)[ok].sum() / Wt[ok].sum())

    best = (1e18, None)
    # 粗扫：角度 × 比例；平移按「采样点形心 ↔ 掩膜质心」对齐
    for thd in np.arange(-40, 41, 4):
        th = np.radians(thd)
        for s in np.arange(4.5, 8.01, 0.25):
            c, si = np.cos(th), np.sin(th)
            R = np.array([[c, -si], [si, c]])
            pc_r = (pc @ R.T) * s
            tx, ty = img_c[0] - pc_r[0], img_c[1] - pc_r[1]
            cst = cost((th, s, tx, ty))
            if cst < best[0]:
                best = (cst, (th, s, tx, ty))
    print(f"粗扫最优 残差 {best[0]:.1f}px  θ={np.degrees(best[1][0]):.1f}° s={best[1][1]:.2f}px/m")

    res = optimize.minimize(cost, np.array(best[1]), method="Nelder-Mead",
                            options={"xatol": 1e-4, "fatol": 1e-3, "maxiter": 4000})
    th, s, tx, ty = res.x
    print(f"精修 残差 {res.fun:.2f}px ({res.fun / s:.2f} m)  θ={np.degrees(th):.2f}° "
          f"s={s:.3f}px/m  t=({tx:.1f},{ty:.1f})")

    out = {"theta_deg": float(np.degrees(th)), "scale_px_per_m": float(s),
           "tx": float(tx), "ty": float(ty), "residual_px": float(res.fun),
           "residual_m": float(res.fun / s), "image": Path(args.image).name,
           "image_size": [W, H], "local_origin": [ox, oy],
           "samples": int(len(P)), "buildings_used": len(bs)}
    p = Path(args.outdir) / "sat_transform.json"
    p.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {p}")


if __name__ == "__main__":
    main()
