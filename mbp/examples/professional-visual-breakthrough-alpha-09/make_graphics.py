#!/usr/bin/env python3
"""Generate original, text-safe poster graphics for KILN & CO (no third-party artwork)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BASE = Path(__file__).resolve().parent
OUT = BASE / "assets" / "graphics"; OUT.mkdir(parents=True, exist_ok=True)
SERIF = "/System/Library/Fonts/Supplemental/Baskerville.ttc"
SANS = "/System/Library/Fonts/Supplemental/Arial.ttf"
SANSB = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FUTURA = "/System/Library/Fonts/Supplemental/Futura.ttc"


def font(path, size, index=0):
    try: return ImageFont.truetype(path, size, index=index)
    except Exception: return ImageFont.truetype(path, size)


def centered(draw, y, text, f, fill, W):
    bb = draw.textbbox((0, 0), text, font=f)
    draw.text(((W - (bb[2] - bb[0])) / 2, y), text, font=f, fill=fill)


def poster_fired():
    W, H = 900, 1200
    im = Image.new("RGB", (W, H), "#eee7d9")
    d = ImageDraw.Draw(im)
    d.rectangle([55, 55, W - 55, H - 55], outline="#9a6248", width=3)
    centered(d, 105, "KILN & CO.", font(SANSB, 34), "#263a39", W)
    centered(d, 165, "STUDIO NOTES  /  01", font(SANS, 23), "#8a5f4d", W)
    # large kiln-arch / flame motif
    d.arc([245, 305, 655, 765], 180, 360, fill="#883d2d", width=22)
    d.rectangle([245, 535, 267, 700], fill="#883d2d"); d.rectangle([633, 535, 655, 700], fill="#883d2d")
    d.rectangle([245, 690, 655, 712], fill="#883d2d")
    for k, (x, y, r) in enumerate([(385, 620, 55), (430, 565, 77), (480, 620, 61)]):
        d.ellipse([x-r, y-r, x+r, y+r], fill=["#b96945", "#d39255", "#7b9a8d"][k])
    centered(d, 790, "FIRED", font(SERIF, 150), "#1f3436", W)
    centered(d, 925, "BY HAND", font(SERIF, 122), "#1f3436", W)
    centered(d, 1080, "STONEWARE  ·  SMALL BATCH  ·  KILN & CO. STUDIO", font(SANS, 24), "#6e5647", W)
    im.save(OUT / "poster-fired-by-hand.png")


def poster_menu():
    W, H = 900, 1200
    im = Image.new("RGB", (W, H), "#203d3b")
    d = ImageDraw.Draw(im)
    d.rectangle([52, 52, W - 52, H - 52], outline="#c5a870", width=3)
    centered(d, 110, "KILN & CO.", font(SANSB, 34), "#e8d8b8", W)
    centered(d, 172, "TEA AT THE GALLERY", font(SANS, 24), "#c5a870", W)
    centered(d, 305, "THE", font(SERIF, 112), "#f1e8d5", W)
    centered(d, 430, "SLOW", font(SERIF, 158), "#d58b61", W)
    centered(d, 610, "POUR", font(SERIF, 158), "#f1e8d5", W)
    d.line([220, 805, 680, 805], fill="#c5a870", width=2)
    for i, t in enumerate(["HOJICHA", "OOLONG", "GENMAICHA", "MATCHA · WHISKED"]):
        centered(d, 845 + i * 58, t, font(SANS, 30), "#e8d8b8", W)
    centered(d, 1110, "LEAF  ·  CLAY  ·  FIRE  ·  WATER", font(SANS, 23), "#c5a870", W)
    im.save(OUT / "poster-tea-menu.png")


def poster_glaze():
    W, H = 900, 1200
    im = Image.new("RGB", (W, H), "#e7ddd0")
    d = ImageDraw.Draw(im)
    centered(d, 95, "KILN & CO.", font(SANSB, 34), "#263a39", W)
    centered(d, 155, "GLAZE LIBRARY  /  TESTS 01—08", font(SANS, 23), "#875844", W)
    colors = ["#3f6f86", "#a8563a", "#7d9179", "#d5b281", "#34424c", "#e5e0d1", "#bb6a49", "#748e9a"]
    for i, c in enumerate(colors):
        x = 135 + (i % 2) * 345; y = 245 + (i // 2) * 205
        d.rounded_rectangle([x, y, x + 285, y + 140], radius=18, fill=c, outline="#d9ccbb", width=5)
        d.text((x + 10, y + 150), f"0{i+1}  /  {['CELADON','RUST','SAGE','SAND','INK','BONE','AMBER','MIST'][i]}", font=font(SANS, 22), fill="#4f4237")
    d.line([95, 1090, 805, 1090], fill="#9a6248", width=2)
    centered(d, 1115, "GLAZES ARE MIXED, TESTED AND FIRED ON SITE.", font(SANS, 22), "#6e5647", W)
    im.save(OUT / "poster-glaze-library.png")


if __name__ == "__main__":
    poster_fired(); poster_menu(); poster_glaze()
    print("graphics written", [p.name for p in OUT.glob("*.png")])
