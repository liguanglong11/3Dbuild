#!/usr/bin/env python3
"""Route B: composite a real photographic cutout (xoio 09) onto Alpha09 D′ hero.

Far/mid/near placements use the projection of the fixed hero camera; no 3D geometry is
modified. This is a 2D test, so the background stays the same for all three scales.
"""
from pathlib import Path
import numpy as np, math
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

BASE = Path(__file__).resolve().parent
D = BASE.parents[2] / "交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21"
OUT = D / "generated/route_b"; OUT.mkdir(parents=True, exist_ok=True)
BG = D / "generated/baseline_alpha09_dprime/d-hero.png"
if not BG.exists():
    BG = D.parent / "PROFESSIONAL_VISUAL_BREAKTHROUGH_ALPHA_09_2026-12-21/generated/route_d/d-hero.png"
cut = Image.open(BASE / "assets/people/09_Walking_guy_01_Front.png").convert("RGBA")
# trim any empty border
bb = cut.getchannel("A").getbbox(); cut = cut.crop(bb)
print("cutout", cut.size, "bg", BG)

def color_match(rgba):
    a = np.asarray(rgba).astype(np.float32) / 255.0
    rgb = a[..., :3]; al = a[..., 3:4]
    # slightly warm, lift the dark outdoor contrast, desaturate a little
    rgb = 0.5 + (rgb - 0.5) * 0.91
    rgb = rgb * np.array([1.015, 0.955, 0.88], dtype=np.float32)
    lum = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    rgb = (lum[..., None] + (rgb - lum[..., None]) * 0.88) * 1.04
    rgb = np.clip(rgb, 0, 1)
    return Image.fromarray(np.uint8(np.concatenate([rgb, al], 2) * 255 + 0.5), "RGBA")

def shadow_layer(size, x, y, height, strength=1.0):
    W, H = size; sh = Image.new("L", (W, H), 0); d = ImageDraw.Draw(sh)
    # contact core + broader soft shadow
    rx = height * 0.21; ry = height * 0.035
    d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=int(120 * strength))
    rx2 = height * 0.40; ry2 = height * 0.060
    d.ellipse([x - rx2 - height * .05, y - ry2, x + rx2 - height * .05, y + ry2], fill=int(55 * strength))
    sh = sh.filter(ImageFilter.GaussianBlur(max(2, height * 0.045)))
    # blur only makes alpha; combine as black
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0)); out.putalpha(sh); return out

def composite(name, x, y, h, adjust=True, shadow=True):
    bg = Image.open(BG).convert("RGBA"); W, H = bg.size
    c = cut.copy(); w = max(1, round(c.width * h / c.height)); c = c.resize((w, h), Image.Resampling.LANCZOS)
    if adjust: c = color_match(c)
    if shadow: bg = Image.alpha_composite(bg, shadow_layer(bg.size, x, y, h))
    bg.alpha_composite(c, (int(round(x - w / 2)), int(round(y - h))))
    bg.convert("RGB").save(OUT / name)
    return bg.convert("RGB")

# projection under the frozen hero camera (see world points in evidence)
far = composite("B_photo_far_hero.png", 745, 722, 351)
mid = composite("B_photo_mid.png", 763, 792, 431)
near = composite("B_photo_near.png", 829, 1137, 831)
# raw failure before colour/shadow treatment
composite("B_photo_far_v1_raw.png", 745, 722, 351, adjust=False, shadow=False)
# crop a detail from the far composite to expose face/hands resolution
far.crop((655, 360, 835, 560)).resize((900, 1000), Image.Resampling.LANCZOS).save(OUT / "B_photo_face_crop_zoom.jpg", quality=92)
# larger environment-only sample without people for clean comparison
Image.open(BG).convert("RGB").save(OUT / "B_photo_no_person_bg.jpg", quality=92)
print("route B written", OUT)
