#!/usr/bin/env python3
"""Non-generative photographic finishing for Alpha 09 Route D (and the C2 2D-only control).

Pipeline: gentle S-curve, split-tone / white balance, local clarity, highlight bloom,
luminance-weighted fine grain, subtle vignette and fine sharpening. No generative fill,
no geometry or content changes. Same parameter set is used for C2 and D so the comparison
isolates whether new 3D content exists under the grade.

Usage: python photo_finish.py INPUT.png OUTPUT.png [--strength 1.0]
"""
from __future__ import annotations
import argparse, math
import numpy as np
from PIL import Image, ImageFilter


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def blur(arr, radius):
    im = Image.fromarray(np.uint8(np.clip(arr, 0, 1) * 255 + 0.5))
    im = im.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(im).astype(np.float32) / 255.0


def finish(src, dst, strength=1.0, seed=909):
    im = Image.open(src).convert("RGB")
    a = np.asarray(im).astype(np.float32) / 255.0
    H, W = a.shape[:2]
    rng = np.random.default_rng(seed)

    # 1. gentle photographic S-curve; pivot stays around mid-grey
    x = a.copy()
    s = x * x * (3 - 2 * x)
    x = x * (1 - 0.18 * strength) + s * 0.18 * strength

    # 2. bring the white balance just slightly warm; split-tone (warm highs, cool lows)
    lum = 0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2]
    hi = smoothstep(0.55, 0.95, lum)[..., None]
    lo = 1 - smoothstep(0.05, 0.40, lum)[..., None]
    x += lo * np.array([-0.004, 0.0, 0.006], dtype=np.float32) * strength
    x += hi * np.array([0.008, 0.003, -0.004], dtype=np.float32) * strength
    x[..., 0] *= 1.0 + 0.014 * strength
    x[..., 2] *= 1.0 - 0.018 * strength

    # 3. local clarity at two radii (does not invent structure)
    b1 = blur(x, max(2.0, W / 700.0))
    b2 = blur(x, max(12.0, W / 60.0))
    x = x + (x - b1) * 0.22 * strength + (x - b2) * 0.07 * strength

    # 4. highlight bloom / halation, luminance-only and modest
    lum = 0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2]
    hm = np.clip((lum - 0.78) / 0.22, 0, 1) ** 1.6
    glow = blur((x * hm[..., None]).astype(np.float32), max(8.0, W / 90.0))
    x = 1 - (1 - np.clip(x, 0, 1)) * (1 - 0.16 * strength * np.clip(glow, 0, 1))

    # 5. restrained saturation + filmic contrast
    lum = (0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2])[..., None]
    x = lum + (x - lum) * (1.0 + 0.055 * strength)
    x = (x - 0.5) * (1.0 + 0.035 * strength) + 0.5

    # 6. subtle lens vignette
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rr = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) / math.sqrt(2)
    vig = 1 - smoothstep(0.38, 0.82, rr) * 0.10 * strength
    x *= vig[..., None]

    # 7. fine luminance-weighted grain (kept below 1% of range)
    n = rng.normal(0, 1, (H, W)).astype(np.float32)
    grain_weight = 0.003 + 0.008 * np.exp(-((lum[..., 0] - 0.45) ** 2) / 0.09)
    x += (n * grain_weight * strength)[..., None]

    x = np.clip(x, 0, 1)
    out = Image.fromarray(np.uint8(x * 255 + 0.5))
    # 8. final fine sharpening after grain
    out = out.filter(ImageFilter.UnsharpMask(radius=1.1, percent=int(45 * strength), threshold=2))
    out.save(dst, compress_level=6)
    return {"src": str(src), "dst": str(dst), "size": [W, H], "strength": strength}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("dst"); ap.add_argument("--strength", type=float, default=1.0)
    ap.add_argument("--seed", type=int, default=909)
    a = ap.parse_args()
    print(finish(a.src, a.dst, a.strength, a.seed))
