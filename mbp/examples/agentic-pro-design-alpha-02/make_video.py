#!/usr/bin/env python3
"""Assemble a concept teaser from actual alpha-02 GLB viewport captures.
All frames are derived from generated/renders PNGs; no external/AI-generated architecture imagery.
Uses Pillow + ffmpeg. Label: schematic concept animation, not a photoreal render or construction film."""
import sys,subprocess,os,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageFilter
R=Path(sys.argv[1]); OUT=Path(sys.argv[2]); TMP=Path('/tmp/a02_video_frames'); TMP.mkdir(parents=True,exist_ok=True)
FPS=15; W,H=1280,720
FONT='/System/Library/Fonts/Hiragino Sans GB.ttc'
FONT2='/System/Library/Fonts/HelveticaNeue.ttc'
def font(sz,cn=False): return ImageFont.truetype(FONT if cn else FONT2,sz)
scenes=[
 ('TITLE','A-aerial.png',3.2,'RIVER PAVILION','EDITH FARNSWORTH HOUSE · A HYPOTHETICAL ADAPTIVE REUSE STUDY',None),
 ('SHOT','A-exterior.png',5.0,'OPTION A — THE RIVER READING ROOM','河畔阅读客厅 · 可逆的木鳍门廊 / 书店 · 茶吧 · 展陈 · 工坊',(800,450,1.0,1.12)),
 ('SHOT','A-interior.png',4.2,'OPTION A — READING AS A PUBLIC ACT','临河阅读 · 书墙与茶吧形成缓慢停留的主厅（示意模型视图）',(760,450,1.06,1.18)),
 ('SHOT','B-exterior.png',5.0,'OPTION B — THE COMMUNITY DESIGN ATELIER','社区设计工坊 · 琥珀色可拆卸屏板 / 展览 · 共享工坊 · 资料库',(800,450,1.0,1.12)),
 ('SHOT','B-interior.png',4.2,'OPTION B — MAKE, DISPLAY, SHARE','入口—展陈/市场—社区工坊，咖啡推车作为社交边缘',(760,460,1.06,1.16)),
 ('SHOT','A-aerial.png',4.0,'TWO PROGRAM STRATEGIES · ONE EXISTING PAVILION','不是只改颜色：面积、边界、流线偏重与家具系统一起改变 — 仅设计意向',(800,450,1.14,1.0)),
 ('END','A-exterior.png',2.8,'CONCEPT ONLY · NOT SURVEY · NOT APPROVED','HABS 资料为起点 / 重建为简化 / 未知与假设见报告 · ALPHA 02',None),
]
texts=[]; f=0
for typ,fn,dur,title,sub,cm in scenes:
 n=max(1,round(dur*FPS)); texts.append((f,f+n,typ,title,sub,cm,fn)); f+=n
print('total frames',f,'duration',f/FPS)
for start,end,typ,title,sub,cm,fn in texts:
 im=Image.open(R/fn).convert('RGB')
 for j in range(end-start):
  t=j/max(1,end-start-1); target=Image.new('RGB',(W,H),(17,25,28))
  if typ=='TITLE' or typ=='END':
   # dark blurred image background
   bg=ImageEnhance.Brightness(im.filter(ImageFilter.GaussianBlur(4))).enhance(.28).resize((W,H))
   target=bg
  else:
   # focus crop with slight zoom. crop 16:9 around desired zoom
   z=cm[2]+(cm[3]-cm[2])*t; cx,cy=cm[0],cm[1]
   sw=W/z; sh=H/z
   x=min(max(0,cx-sw/2),im.width-sw); y=min(max(0,cy-sh/2),im.height-sh)
   target=im.crop((int(x),int(y),int(x+sw),int(y+sh))).resize((W,H),Image.LANCZOS)
   # subtle slow brightness + vignette not needed
  d=ImageDraw.Draw(target,'RGBA')
  # dark gradient bottom for legibility
  grad=Image.new('RGBA',(W,H),(0,0,0,0)); gd=ImageDraw.Draw(grad)
  for yy in range(H-260,H):
   a=int(200*(yy-(H-260))/260*.78); gd.line([(0,yy),(W,yy)],fill=(14,24,27,a))
  target=Image.alpha_composite(target.convert('RGBA'),grad).convert('RGB'); d=ImageDraw.Draw(target,'RGBA')
  if typ=='TITLE':
   d.text((80,180),'EDITH FARNSWORTH HOUSE  /  PLANO, ILLINOIS',font=font(22),fill=(225,222,203,255))
   d.text((80,240),'RIVER PAVILION',font=font(76),fill=(255,250,232,255))
   d.text((84,345),'A hypothetical adaptive-reuse concept',font=font(32),fill=(255,250,232,255))
   d.text((84,400),'河畔展册 · 概念改造提案',font=font(28,True),fill=(245,227,181,255))
   d.text((84,540),'ALPHA 02   /   3DBUILD-AGENTIC-PRO-DESIGN   /   2026.12',font=font(20),fill=(224,228,217,235))
  elif typ=='END':
   d.text((W//2,210),'CONCEPT ONLY',font=font(62),anchor='mm',fill=(255,247,223,255))
   d.text((W//2,315),'Not a survey. Not heritage or code approval. Not for construction.',font=font(26),anchor='mm',fill=(231,229,211,245))
   d.text((W//2,380),'简化重建 · 未知/假设保留 · 专业评审 NOT RUN',font=font(25,True),anchor='mm',fill=(232,211,163,255))
   d.text((W//2,560),'EDITH FARNSWORTH HOUSE · HABS-DERIVED SCHEMATIC MODEL',font=font(18),anchor='mm',fill=(203,212,206,235))
  else:
   d.text((70,H-190),title,font=font(28 if len(title)<50 else 24),fill=(255,247,225,255))
   d.text((72,H-137),sub,font=font(23,True),fill=(236,231,208,255))
   d.text((72,H-70),'MODEL-BASED SCHEMATIC VIEW · NOT PHOTOREAL · HABS-DERIVED SHELL + AI CONCEPT INTERIORS',font=font(14),fill=(214,216,207,235))
  # fade in/out
  fade=1
  if j<6: fade=.25+.75*j/(6-1)
  if j>=(end-start)-6: fade=.25+.75*((end-start)-1-j)/(6-1)
  if fade<1: target=ImageEnhance.Brightness(target).enhance(fade)
  target.save(TMP/f'frame_{start+j:05d}.png')
print('rendered frames',f)
cmd=['/Users/wang/.local/bin/ffmpeg','-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(TMP/'frame_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','-crf','21',str(OUT)]
subprocess.run(cmd,check=True)
print('video',OUT,OUT.stat().st_size)
