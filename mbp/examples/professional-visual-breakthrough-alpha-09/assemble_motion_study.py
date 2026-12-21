#!/usr/bin/env python3
"""Assemble the 4-view motion study frames into a short H.264 preview (silent, clearly labelled)."""
import json, shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BASE = Path(__file__).resolve().parent
D = BASE.parents[2] / "交接包/docs/PROFESSIONAL_VISUAL_BREAKTHROUGH_ALPHA_09_2026-12-21"
V = D / "generated/video"; F = V / "frames"; TMP = Path("/tmp/a09/a09_motion_sequence"); TMP.mkdir(parents=True, exist_ok=True)
FFMPEG = "/Users/wang/.local/bin/ffmpeg"; FFPROBE = "/Users/wang/.local/bin/ffprobe"
for p in TMP.glob("*.png"): p.unlink()
log = json.loads((F / "motion-log.json").read_text()); N = log["frame_count"]

def font(path, size):
    try: return ImageFont.truetype(path, size)
    except Exception: return ImageFont.load_default()

FONT_SERIF = "/System/Library/Fonts/Supplemental/Georgia.ttf"
FONT_SANS = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

def card(kind, path):
    im = Image.new("RGB", (1280, 720), (15, 21, 20)); d = ImageDraw.Draw(im)
    d.rectangle([70, 70, 1210, 650], outline=(58, 73, 67), width=2)
    d.rectangle([70, 70, 80, 650], fill=(198, 145, 85))
    if kind == "title":
        d.text((130, 150), "MAIBUILD   ·   ALPHA 09", font=font(FONT_BOLD, 24), fill=(198, 145, 85))
        d.text((126, 215), "KILN & CO.", font=font(FONT_SERIF, 104), fill=(241, 233, 218))
        d.text((130, 365), "VISUAL MOTION STUDY", font=font(FONT_BOLD, 46), fill=(226, 217, 200))
        d.text((130, 448), "4 frozen views  ·  gentle push-ins  ·  Route B scene", font=font(FONT_SANS, 27), fill=(170, 185, 174))
        d.line([130, 518, 1130, 518], fill=(70, 92, 84), width=2)
        d.text((130, 540), "Non-narrative preview · 1280×720 · 6 spp · not a walkthrough · not a promo · not AI", font=font(FONT_SANS, 23), fill=(150, 168, 159))
        d.text((130, 592), "KILN & CO is a synthetic concept study — not for construction, not a client deliverable.", font=font(FONT_SANS, 20), fill=(130, 150, 143))
    else:
        d.text((130, 170), "ROUTE D′  ·  NON-GENERATIVE HYBRID", font=font(FONT_BOLD, 24), fill=(198, 145, 85))
        d.text((126, 245), "STILLS FIRST.", font=font(FONT_SERIF, 92), fill=(241, 233, 218))
        d.text((130, 385), "Route B 3D render  +  deterministic photographic finish", font=font(FONT_SANS, 36), fill=(226, 217, 200))
        d.text((130, 482), "Not AI-enhanced.  Not photoreal-grade.  No independent review.", font=font(FONT_SANS, 29), fill=(170, 185, 174))
        d.line([130, 554, 1130, 554], fill=(70, 92, 84), width=2)
        d.text((130, 586), "No people · no paid video API · no construction compliance claim · 2026-12-21", font=font(FONT_SANS, 22), fill=(150, 168, 159))
    im.save(path)

title = V / "title-card.png"; end = V / "end-card.png"; card("title", title); card("end", end)
counter = 0
# 1.5 s title (18 frames at 12 fps)
for _ in range(18):
    shutil.copyfile(title, TMP / f"{counter:05d}.png"); counter += 1
for f in log["frames"]:
    shutil.copyfile(F / f["file"], TMP / f"{counter:05d}.png"); counter += 1
for _ in range(18):
    shutil.copyfile(end, TMP / f"{counter:05d}.png"); counter += 1
out = V / "alpha09-motion-study.mp4"
subprocess.run([FFMPEG, "-loglevel", "error", "-y", "-framerate", "12", "-i", str(TMP / "%05d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium", "-movflags", "+faststart", "-an", str(out)], check=True)
info = subprocess.check_output([FFPROBE, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,nb_frames:format=duration,size", "-of", "json", str(out)]).decode()
meta = json.loads(info)
# poster + contact sheet (8 representative frames)
shutil.copyfile(D / "generated/route_d/d-hero.png", V / "cover.png")
pick = []
for vi, view in enumerate(log["views"]):
    for u in (0.18, 0.82):
        cand = [f for f in log["frames"] if f["view"] == view]
        pick.append(cand[int(round((len(cand) - 1) * u))]["file"])
tw, th = 640, 360; contact = Image.new("RGB", (tw * 2, th * 4), (15, 21, 20)); dr = ImageDraw.Draw(contact)
for i, fn in enumerate(pick):
    im = Image.open(F / fn).convert("RGB").resize((tw, th), Image.LANCZOS); x = (i % 2) * tw; y = (i // 2) * th; contact.paste(im, (x, y)); dr.rectangle([x, y, x + 155, y + 25], fill=(0, 0, 0)); dr.text((x + 5, y + 4), fn.replace(".png", ""), font=font(FONT_SANS, 16), fill=(255, 255, 255))
contact.save(V / "motion-contact-sheet.jpg", quality=90)
summary = {"schema": "maibuild/alpha09/motion-study/1.0", "kind": "non-narrative 3D motion study preview", "not_a_walkthrough": True, "not_a_promo": True, "not_ai": True, "source_scene": "mbp/examples/professional-visual-breakthrough-alpha-09/renders/route_b.scene.blend", "views": log["views"], "frames_per_view": 14, "motion_frames": N, "fps": 12, "source_resolution": [1280, 720], "spp": 6, "duration_s": round(float(meta["format"]["duration"]), 3), "bytes": out.stat().st_size, "codec": "h264", "audio": "none", "file": "generated/video/alpha09-motion-study.mp4", "note": "This is a short motion glimpse of the improved stills, not a completed walkthrough/promo and not a quality-gated deliverable; full walkthroughW2/promoP2 were not evaluated this round."}
(V / "motion-study.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n"); print(summary)
