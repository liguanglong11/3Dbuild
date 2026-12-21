#!/usr/bin/env python3
"""Compose honest before/after and route-matrix still comparisons from the generated PNGs."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import sys

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[3] / "交接包/docs/PROFESSIONAL_VISUAL_BREAKTHROUGH_ALPHA_09_2026-12-21"
G = ROOT / "generated"; C = G / "compare"; C.mkdir(parents=True, exist_ok=True)
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONTR = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"


def font(sz, cn=False):
    try: return ImageFont.truetype(FONTR if cn else FONT, sz)
    except Exception: return ImageFont.truetype(FONT, sz)


def label_band(draw, x, y, w, h, text, sub="", bg=(22, 26, 26), fg=(245, 240, 230), accent=(203, 147, 84)):
    draw.rectangle([x, y, x + w, y + h], fill=bg)
    draw.rectangle([x, y, x + 5, y + h], fill=accent)
    draw.text((x + 18, y + 7), text, font=font(24), fill=fg)
    if sub:
        draw.text((x + 18, y + 34), sub, font=font(16), fill=(190, 185, 174))


def tile(im, w=700, h=450):
    out = im.convert("RGB").resize((w, h), Image.LANCZOS)
    return out


def pair(view, left, right, out, left_cap, right_cap, sub=""):
    a = tile(Image.open(left)); b = tile(Image.open(right)); H = 450 + 58
    canv = Image.new("RGB", (1400, H), (20, 23, 23)); d = ImageDraw.Draw(canv)
    canv.paste(a, (0, 58)); canv.paste(b, (700, 58))
    label_band(d, 0, 0, 700, 58, left_cap)
    label_band(d, 700, 0, 700, 58, right_cap, sub)
    canv.save(out, quality=93)


def all_routes(view):
    tiles = [
        (G / "baseline_original" / f"k-{view}.png", "ALPHA 08 ORIGINAL", "old camera / old procedural look"),
        (G / "route_c2" / f"c2-{view}.png", "C2 · 2D FINISH ONLY", "same old render + non-generative grade"),
        (G / "control" / f"control-{view}.png", "CONTROL · OLD LOOK, NEW CAMERA", "same camera as A/B/D, old materials"),
        (G / "route_a" / f"a-{view}.png", "A · PBR + HDRI + LIGHT", "geometry unchanged from Alpha 08"),
        (G / "route_b" / f"b-{view}.png", "B · REAL ASSETS + DETAILED GEOMETRY", "69 design positions retained"),
        (G / "route_d" / f"d-{view}.png", "D′ · B + PHOTO FINISH (NON-AI)", "best executed arm; no AI, no new content"),
    ]
    tw, th, bh = 700, 450, 50
    canv = Image.new("RGB", (tw * 3, (th + bh) * 2), (16, 19, 19)); d = ImageDraw.Draw(canv)
    for i, (p, cap, sub) in enumerate(tiles):
        if not p.exists(): continue
        x = (i % 3) * tw; y = (i // 3) * (th + bh)
        canv.paste(tile(Image.open(p), tw, th), (x, y + bh))
        label_band(d, x, y, tw, bh, cap, sub)
    canv.save(C / f"{view}-all-routes.jpg", quality=92)


if __name__ == "__main__":
    views = ["hero", "studio", "gallery", "tea"]
    for v in views:
        orig = G / "baseline_original" / f"k-{v}.png"; best = G / "route_d" / f"d-{v}.png"; ctl = G / "control" / f"control-{v}.png"
        if not (orig.exists() and best.exists()): print("skip", v); continue
        if v in ("gallery", "tea"):
            pair(v, orig, best, C / f"{v}-original-vs-best.jpg", "ALPHA 08 ORIGINAL · OLD CAMERA", "ALPHA 09 D′ · FROZEN NEW CAMERA", "camera reframed; see same-camera comparison")
        else:
            pair(v, orig, best, C / f"{v}-original-vs-best.jpg", "ALPHA 08 ORIGINAL", "ALPHA 09 D′ · BEST EXECUTED", "3D + photographic finish · non-generative")
        if ctl.exists(): pair(v, ctl, best, C / f"{v}-same-camera-control-vs-best.jpg", "CONTROL · OLD LOOK AT FROZEN CAMERA", "ALPHA 09 D′ · SAME FROZEN CAMERA", "isolates the visual change beyond reframing")
        all_routes(v)
    # overview: original / best per view
    tw, th, bh = 700, 450, 52
    canv = Image.new("RGB", (1400, len(views) * (th + bh)), (16, 19, 19)); d = ImageDraw.Draw(canv)
    for r, v in enumerate(views):
        for k, (p, cap) in enumerate([(G / "baseline_original" / f"k-{v}.png", f"{v.upper()} · ALPHA 08 ORIGINAL"), (G / "route_d" / f"d-{v}.png", f"{v.upper()} · ALPHA 09 D′ BEST")]):
            if not p.exists(): continue
            x = k * tw; y = r * (th + bh); canv.paste(tile(Image.open(p), tw, th), (x, y + bh)); label_band(d, x, y, tw, bh, cap)
    canv.save(C / "all-views-original-vs-best.jpg", quality=92)
    print("comparisons written", C)
