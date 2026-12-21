#!/usr/bin/env python3
"""Alpha10 comparison sheets: baseline vs best, 6-route overview, human far/mid/near, defect crops."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math

BASE = Path(__file__).resolve().parent
D = BASE.parents[2] / "交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21"
G = D / "generated"; C = G / "compare"; C.mkdir(parents=True, exist_ok=True)
FB = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"; FR = "/System/Library/Fonts/Supplemental/Arial.ttf"
def font(sz, bold=True):
    try: return ImageFont.truetype(FB if bold else FR, sz)
    except Exception: return ImageFont.load_default()
def lab(draw,x,y,w,h,txt,sub="",bg=(19,24,23),fg=(244,239,228),ac=(200,150,90)):
    draw.rectangle([x,y,x+w,y+h],fill=bg); draw.rectangle([x,y,x+5,y+h],fill=ac); draw.text((x+16,y+8),txt,font=font(22),fill=fg)
    if sub: draw.text((x+16,y+35),sub,font=font(14,False),fill=(180,186,175))
def tile(path,w,h):
    im=Image.open(path).convert("RGB"); return im.resize((w,h),Image.Resampling.LANCZOS)
def pair(v):
    a=G/"baseline_alpha09_dprime"/f"d-{v}.png"; b=G/"route_f"/f"fp-{v}.png"; W,H=700,450; out=Image.new("RGB",(1400,H+58),(15,19,18)); d=ImageDraw.Draw(out); out.paste(tile(a,W,H),(0,58)); out.paste(tile(b,W,H),(700,58)); lab(d,0,0,W,58,"ALPHA 09 D′ · BASELINE",f"existing fixed view / {v}"); lab(d,700,0,W,58,"ALPHA 10 F′ · BEST HUMAN-FREE",f"new detail pass + finish / {v}"); out.save(C/f"{v}-alpha09-vs-alpha10-best.jpg",quality=93)
for v in ["hero","studio","gallery","tea"]: pair(v)
# all views baseline vs best (2 columns x 4 rows)
W,H=700,450; out=Image.new("RGB",(1400,4*(H+52)),(15,19,18)); d=ImageDraw.Draw(out)
for r,v in enumerate(["hero","studio","gallery","tea"]):
    for c,p in enumerate([G/"baseline_alpha09_dprime"/f"d-{v}.png",G/"route_f"/f"fp-{v}.png"]):
        out.paste(tile(p,W,H),(c*W,r*(H+52)+52)); lab(d,c*W,r*(H+52),W,52,("ALPHA 09 D′ · "+v.upper()) if c==0 else ("ALPHA 10 F′ · "+v.upper()))
out.save(C/"all-views-alpha09-vs-alpha10-best.jpg",quality=92)
# humans far/mid/near: rows A/B/C
rows=[("A · TEN24 SCANNED MESH", ["A_scan_far_hero.png","A_scan_mid.png","A_scan_near.png"], G/"route_a"),
      ("B · XOIO PHOTO CUTOUT (2D)", ["B_photo_far_hero.png","B_photo_mid.png","B_photo_near.png"], G/"route_b"),
      ("C · QUATERNIUS RIGGED WALK", ["C_rig_far_hero.png","C_rig_mid.png","C_rig_near.png"], G/"route_c")]
W,H,bh=600,385,54; out=Image.new("RGB",(1800,3*(H+bh)),(15,19,18)); d=ImageDraw.Draw(out)
for r,(name,files,dr) in enumerate(rows):
    for c,(f,dist) in enumerate(zip(files,["FAR","MID","NEAR"])):
        out.paste(tile(dr/f,W,H),(c*W,r*(H+bh)+bh)); lab(d,c*W,r*(H+bh),W,bh,f"{name} · {dist}",f"{f}")
out.save(C/"humans-far-mid-near.jpg",quality=92)
# 6 route hero overview (D is an explicit BLOCKED card, not a fake result)
items=[("A · SCANNED HUMAN",G/"route_a/A_scan_far_hero.png","Ten24 free scan / A-pose / far"),
       ("B · PHOTO COMPOSITE",G/"route_b/B_photo_far_hero.png","xoio cutout / 2D, no relighting"),
       ("C · RIG + WALK ACTION",G/"route_c/C_rig_far_hero.png","Quaternius pedestrian / Walk_Loop"),
       ("D · AI HUMAN GEN",None,"BLOCKED_BY_EXTERNAL_DEPENDENCY"),
       ("E · HYBRID (NO AI)",G/"route_e/E_hybrid_scan_post_hero.png","scan + CG + photo finish"),
       ("F′ · HUMAN-FREE BEST",G/"route_f/fp-hero.png","new detail pass + finish")]
W,H,bh=640,410,64; out=Image.new("RGB",(1920,2*(H+bh)),(15,19,18)); d=ImageDraw.Draw(out)
for i,(title,p,sub) in enumerate(items):
    x=(i%3)*W; y=(i//3)*(H+bh)+bh
    if p and p.exists(): out.paste(tile(p,W,H),(x,y))
    else:
        d.rectangle([x,y,x+W-1,y+H-1],fill=(36,28,26)); d.text((x+40,y+140),"AI IMAGE / HUMAN",font=font(31),fill=(240,180,150)); d.text((x+40,y+190),"BLOCKED",font=font(64),fill=(240,120,95)); d.text((x+40,y+285),"No Google Gemini API key",font=font(25),fill=(240,210,190)); d.text((x+40,y+325),"No output produced · no paid call",font=font(22),fill=(200,180,160))
    lab(d,x,y-bh,W,bh,title,sub)
out.save(C/"six-routes-hero-overview.jpg",quality=92)
# defect zoom strip
out=Image.new("RGB",(1800,700),(15,19,18)); d=ImageDraw.Draw(out)
for i,(p,title) in enumerate([(G/"route_a/A_scan_near.png","A · SCANNED MESH / NEAR CROP"),(G/"route_c/C_rig_near.png","C · RIGGED CHARACTER / NEAR"),(G/"route_b/B_photo_face_crop_zoom.jpg","B · PHOTO CUTOUT / FACE ZOOM")]):
    im=Image.open(p).convert("RGB"); w,h=im.size; crop=im.crop((max(0,w//2-330),max(0,h//2-330),min(w,w//2+330),min(h,h//2+330))).resize((600,600),Image.Resampling.LANCZOS); out.paste(crop,(i*600,60)); lab(d,i*600,0,600,60,title,"defect inspection crop")
out.save(C/"human-defect-zooms.jpg",quality=92)
# iterations strip: copy key failed frames exist in iterations dir
it=G/"iterations"; files=[it/"A_scan_near_v1_failed.png",it/"C_rig_near_v1_failed.png",G/"route_b/B_photo_far_v1_raw.png",it/"F_test_tea_too_dark.png"]
avail=[p for p in files if p.exists()]; out=Image.new("RGB",(len(avail)*600,390),(15,19,18)); d=ImageDraw.Draw(out)
for i,p in enumerate(avail):
    out.paste(tile(p,600,385),(i*600,0)); d.rectangle([i*600,0,i*600+280,24],fill=(0,0,0)); d.text((i*600+5,2),p.stem[:40],font=font(15),fill=(255,255,255))
out.save(C/"failed-iterations-strip.jpg",quality=88)
print("comparisons written", C)
