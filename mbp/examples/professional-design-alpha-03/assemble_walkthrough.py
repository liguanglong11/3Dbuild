#!/usr/bin/env python3
"""Assemble true Blender camera-path frames into an Alpha03 concept walkthrough MP4.
Frames are actual continuous 3D scene render sequence; no Ken Burns/picture fake.
Adds title/outro and temporal captions in post only."""
from PIL import Image,ImageDraw,ImageFont,ImageEnhance
from pathlib import Path
import subprocess,sys
D=Path(sys.argv[1]); FR=Path(sys.argv[2]); TMP=Path('/tmp/a03_walk_captioned'); TMP.mkdir(exist_ok=True)
FONTCN='/System/Library/Fonts/Hiragino Sans GB.ttc'; FONT='/System/Library/Fonts/HelveticaNeue.ttc'
W,H=1280,720; FPS=15
def f(sz,cn=False): return ImageFont.truetype(FONTCN if cn else FONT,sz)
def gm(im):
 im=im.convert('RGB').resize((W,H),Image.Resampling.LANCZOS); return im
def bottom(im,title,sub,small):
 im=im.convert('RGBA'); ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
 for y in range(H-250,H): d.line([(0,y),(W,y)],fill=(10,20,23,int(180*(y-(H-250))/250)))
 im=Image.alpha_composite(im,ov); d=ImageDraw.Draw(im)
 d.text((70,H-185),title,font=f(40),fill=(255,247,226,255)); d.text((72,H-125),sub,font=f(28,True),fill=(240,222,178,255)); d.text((72,H-57),small,font=f(17,True),fill=(222,228,213,255)); return im.convert('RGB')
seq=[]; n=0
# title 2.0s
base=gm(Image.open(D/'generated/blender/A-final-exterior.png')); base=ImageEnhance.Brightness(base).enhance(.30)
for i in range(30):
 im=base.copy(); d=ImageDraw.Draw(im); d.text((70,195),'PROFESSIONAL DESIGN ALPHA 03  /  2026.12.21',font=f(21),fill=(224,218,197)); d.text((70,255),'RIVER PAVILION',font=f(78),fill=(255,246,224)); d.text((76,370),'The River Reading Room — a continuous camera study',font=f(32),fill=(240,230,203)); d.text((76,430),'河畔阅读客厅 · 真实三维镜头路径',font=f(30,True),fill=(228,202,147)); d.text((76,560),'CONCEPT ONLY · NOT FOR CONSTRUCTION · L2 SELF-GATE: FAIL',font=f(20),fill=(212,216,200)); im.save(TMP/f'f_{n:04d}.png'); n+=1
frames=sorted(FR.glob('walk_*.png'))
for i,p in enumerate(frames):
 t=i/max(1,len(frames)-1)
 if t<.14: a,b,c='01 / APPROACH','River-side approach — the pavilion through the trees','SCHEMATIC CONCEPT WALKTHROUGH · CAMERA PATH IN ACTUAL 3D SCENE'
 elif t<.29: a,b,c='02 / THRESHOLD','Entering the glass pavilion from the south path','连续镜头由 Blender 相机路径实际渲染 · 720×405 → 720p 概念样片'
 elif t<.55: a,b,c='03 / BOOKSHOP AISLE','Move past the low oak shelves into the central aisle','书店 / 阅读 / 茶吧 · 由 Alpha03 Blender 场景实时路径'
 else: a,b,c='04 / READING & TEA','Toward the river-lit reading and tea counter','模型来自 HABS 简化重建；设计、家具、灯光为 AI 概念假设'
 im=gm(Image.open(p)); im=bottom(im,a,b,c); im.save(TMP/f'f_{n:04d}.png'); n+=1
# outro 2.4s
base=gm(Image.open(D/'generated/blender/A-final-interior.png')); base=ImageEnhance.Brightness(base).enhance(.32)
for i in range(36):
 im=base.copy(); d=ImageDraw.Draw(im); d.text((640,190),'A BETTER VISUAL ATTEMPT',font=f(55),anchor='mm',fill=(255,246,223)); d.text((640,280),'BUT L2 CLIENT-PROPOSAL GATE: FAIL',font=f(38),anchor='mm',fill=(240,179,132)); d.text((640,350),'7 PASS / 32 required  ·  18 hard-gate failures',font=f(28),anchor='mm',fill=(236,223,194)); d.text((640,445),'Still missing: professional drawing set, RCP/FFE/details,','font',fill=(224,222,203)) if False else None
 d.text((640,430),'Still missing: professional drawing set, RCP/FFE/details, engineering and independent review.',font=f(22),anchor='mm',fill=(224,222,203)); d.text((640,585),'CONCEPT ONLY · NOT FOR CONSTRUCTION · NOT A CLIENT DELIVERABLE',font=f(19),anchor='mm',fill=(207,215,201)); im.save(TMP/f'f_{n:04d}.png'); n+=1
print('frames',n)
out=D/'generated/walkthrough/alpha03-walkthrough.mp4'; out.parent.mkdir(parents=True,exist_ok=True)
subprocess.run(['/Users/wang/.local/bin/ffmpeg','-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(TMP/'f_%04d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','20','-movflags','+faststart',str(out)],check=True)
print('written',out,out.stat().st_size)
