#!/usr/bin/env python3
"""Alpha11 compare sheets: D′/F′/Alpha11 best 3-way, external LuxCore vs Cycles, AI detail, tools & hybrid."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
D=Path(__file__).resolve().parents[3]/"交接包/docs/EXTERNAL_VISUAL_INTELLIGENCE_ALPHA_11_2026-12-21"
G=D/"generated"; C=G/"compare"; C.mkdir(parents=True,exist_ok=True)
FB="/System/Library/Fonts/Supplemental/Arial Bold.ttf"; FR="/System/Library/Fonts/Supplemental/Arial.ttf"
def ft(sz,b=True):
    try:return ImageFont.truetype(FB if b else FR,sz)
    except:return ImageFont.load_default()
def load(p,w,h): return Image.open(p).convert("RGB").resize((w,h),Image.Resampling.LANCZOS)
def label(d,x,y,w,h,t,s="",bg=(15,20,19),fg=(240,235,225),ac=(200,150,90)):
    d.rectangle([x,y,x+w,y+h],fill=bg); d.rectangle([x,y,x+5,y+h],fill=ac); d.text((x+14,y+8),t,font=ft(22),fill=fg)
    if s:d.text((x+14,y+34),s,font=ft(14,False),fill=(175,185,172))
def header(im,title,sub):
    out=Image.new("RGB",im.size); out.paste(im,(0,76)); d=ImageDraw.Draw(out); label(d,0,0,im.width,76,title,sub); return out
# 3-way all four views: D′, F′, Alpha11 best (F′ + FSRCNN x4 then 2800→display)
W,H,BH=700,450,60
for v in ["hero","studio","gallery","tea"]:
    out=Image.new("RGB",(2100,H+BH),(15,20,19)); d=ImageDraw.Draw(out)
    for i,(p,t) in enumerate([(G/"baseline_alpha09_dprime"/f"d-{v}.png","ALPHA 09 D′ · BASELINE"),
                               (G/"baseline_alpha10_fprime"/f"fp-{v}.png","ALPHA 10 F′ · PREVIOUS BEST"),
                               (G/"ai_esrgan"/f"Alpha11_best-{v}.png","ALPHA 11 · F′ + FSRCNN ×4 (display downscale)")]):
        out.paste(load(p,W,H),(i*W,BH)); label(d,i*W,0,W,BH,t,f"fixed camera · 1400x900 reference / Alpha11 5600x3600 source")
    out.save(C/f"{v}-three-way-Dprime-Fprime-Alpha11best.jpg",quality=93)
out=Image.new("RGB",(2100,(H+BH)*4),(15,20,19)); d=ImageDraw.Draw(out)
for r,v in enumerate(["hero","studio","gallery","tea"]):
    for c,p in enumerate([G/"baseline_alpha09_dprime"/f"d-{v}.png",G/"baseline_alpha10_fprime"/f"fp-{v}.png",G/"ai_esrgan"/f"Alpha11_best-{v}.png"]):
        out.paste(load(p,W,H),(c*W,r*(H+BH)+BH)); label(d,c*W,r*(H+BH),W,BH,["Alpha09 D′","Alpha10 F′","Alpha11 best: F′+FSRCNN×4"][c]+f" · {v.upper()}")
out.save(C/"all-views-three-way.jpg",quality=91)
# LuxCore vs Cycles F′ all 4; each view own exposure applied (hero .4,studio5.6,gallery .4,tea .4)
for v in ["hero","studio","gallery","tea"]:
    W,H=700,450
    out=Image.new("RGB",(1400,H+64),(15,20,19)); d=ImageDraw.Draw(out)
    out.paste(load(G/"baseline_alpha10_fprime"/f"fp-{v}.png",W,H),(0,64)); out.paste(load(G/"external_lux"/f"luxcore-{v}.png",W,H),(W,64))
    ex={"hero":".4","studio":"5.6 (v2)","gallery":".4","tea":".4"}[v]
    label(d,0,0,W,64,"CYCLES · ALPHA10 F′ (finished baseline)","fixed view / 1400x900")
    label(d,W,0,W,64,"LUXCORE 2.10.1 · external render · 32spp OIDN",f"BlendLuxCore 2.10.2 · exposure {ex} · AgX")
    out.save(C/f"{v}-cyclvs-luxcore.jpg",quality=92)
out=Image.new("RGB",(1400,4*(450+64)),(15,20,19)); d=ImageDraw.Draw(out)
for r,v in enumerate(["hero","studio","gallery","tea"]):
    out.paste(load(G/"baseline_alpha10_fprime"/f"fp-{v}.png",700,450),(0,r*514+64)); out.paste(load(G/"external_lux"/f"luxcore-{v}.png",700,450),(700,r*514+64))
    label(d,0,r*514,700,64,"Cycles F′ baseline · "+v.upper()); label(d,700,r*514,700,64,"LuxCore external · "+v.upper())
out.save(C/"all-views-cycles-vs-luxcore.jpg",quality=91)
# AI FSRCNN detail crop: show actual native crop from 4x output (hero shelf area)
f=G/"baseline_alpha10_fprime/fp-hero.png"; a=Image.open(f).convert("RGB"); box=(205,260,555,520); before=a.crop(box).resize((700,520),Image.Resampling.LANCZOS); after=Image.open(G/"ai_esrgan/fsrcnn_x4-hero.png").convert("RGB").crop(tuple(x*4 for x in box)).resize((700,520),Image.Resampling.LANCZOS)
out=Image.new("RGB",(1400,580),(15,20,19)); out.paste(before,(0,60)); out.paste(after,(700,60)); d=ImageDraw.Draw(out); label(d,0,0,700,60,"BEFORE · F′ hero shelf detail",str(box)); label(d,700,0,700,60,"AFTER · FSRCNN ×4 neural detail",str(tuple(x*4 for x in box)))
out.save(C/"fsrcnn-detail-crop.jpg",quality=94)
print("alpha11 comparisons ->",C)
