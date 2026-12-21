#!/usr/bin/env python3
"""Alpha04 DESIGN WALKTHROUGH (G4-A): organized client-oriented spatial walkthrough.
Uses actual Alpha03 Blender camera-path frames (720x405) + Alpha03 Cycles stills + plan map.
Distinct from commercial promo; no music/VO required. 1920x1080 output (path source upscaled)."""
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageFilter
from pathlib import Path
import subprocess,sys,math
D=Path(sys.argv[1]); R03=Path(sys.argv[2]); OUT=D/'generated/walkthrough'; OUT.mkdir(parents=True,exist_ok=True); TMP=Path('/tmp/a04_wt_frames'); TMP.mkdir(exist_ok=True)
W,H,FPS=1920,1080,15
CN='/System/Library/Fonts/Hiragino Sans GB.ttc'; EN='/System/Library/Fonts/HelveticaNeue.ttc'
def f(sz,cn=False): return ImageFont.truetype(CN if cn else EN,sz)
def fit(im,w=W,h=H): return im.convert('RGB').resize((w,h),Image.Resampling.LANCZOS)
def grad(im,strength=210):
 ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
 for y in range(H-300,H): d.line([(0,y),(W,y)],fill=(9,17,20,int(strength*(y-(H-300))/300)))
 return Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB')
def text(im,items):
 d=ImageDraw.Draw(im)
 for it in items:
  x,y,t,sz,cn,col=it; d.text((x,y),t,font=f(sz,cn),fill=col)
 return im
def caption(im,title,sub,small):
 im=grad(im); return text(im,[(70,H-205,title,46,False,(255,247,226)),(72,H-137,sub,34,True,(240,221,170)),(72,H-67,small,20,True,(216,226,216))])
N=0
def save(im): global N; im.save(TMP/f'f_{N:05d}.png'); N+=1
# 1 title 3s
base=ImageEnhance.Brightness(fit(Image.open(R03/'generated/blender/A-final-exterior.png'))).enhance(.30)
for i in range(45):
 im=base.copy(); im=text(im,[(70,160,'MAIBUILD · PROFESSIONAL STUDIO ALPHA 04 · 2026.12.21',22,False,(213,202,172)),(70,235,'DESIGN WALKTHROUGH',88,False,(255,247,225)),(74,365,'The River Reading Room — Edith Farnsworth House',44,False,(240,229,201)),(76,430,'方案 A · 河畔阅读客厅 · 空间参观与设计真实性',38,True,(226,199,143)),(76,580,'Client presentation · concept only · not for construction · professional review NOT RUN',25,False,(215,220,205)),(76,640,'L2 design self-gate: FAIL (carried forward, not hidden by this video)',25,True,(231,176,130))]); save(im)
# 2 plan map & route sequence 4s
plan=Image.open(D/'generated/experiments/plan-A.png').convert('RGB'); plan_crop=plan.crop((80,180,1370,805)); plan_crop.thumbnail((1500,770),Image.Resampling.LANCZOS)
for i in range(60):
 im=Image.new('RGB',(W,H),(246,243,233)); im.paste(plan_crop,((W-plan_crop.width)//2+80,170)); im=text(im,[(70,50,'01 / SPATIAL SEQUENCE — PLAN AS THE MAP',30,False,(35,65,67)),(70,100,'A: exterior approach → threshold → bookshop aisle → reading / tea. Plan is schematic; not survey.',24,True,(75,100,96)),(1460,60,'OPTION A',28,False,(125,100,55))])
 # route arrows rough on visible plan (world->px approx x0=128 ybottom744 scale49; image crop offset)
 # Just annotate stages as text; map overlay follows in path section
 im=text(im,[(100,950,'READING / TEA  →  BOOKSHOP  →  ENTRY  ←  EXTERIOR APPROACH',26,False,(45,82,83)),(100,1000,'顺序为设计展示逻辑，不是逃生/无障碍路线；实际门宽/净距未验证。',24,True,(115,94,70))]); save(im)
# 3 actual continuous camera path: 120 raw frames, map inset + captions
walk=sorted(Path('/tmp/a03_walk_frames').glob('walk_*.png'))
loc=[(6.7,-10.0,2.35),(7.0,-4.0,2.2),(7.2,-.3,1.82),(7.5,1.35,1.70),(8.2,2.9,1.68),(11.0,3.0,1.65),(14.3,2.75,1.64),(16.2,1.85,1.63),(17.4,1.75,1.62),(19.8,1.7,1.58)]
tgt=[(11.0,4.1,1.9),(10.8,3.8,1.8),(10.4,3.2,1.55),(11.4,3.2,1.45),(12.8,3.15,1.40),(14.4,2.8,1.35),(16.8,2.2,1.35),(18.4,1.5,1.22),(19.5,1.3,1.15),(21.3,1.05,1.08)]
def interp(karr,t):
 x=t*(len(karr)-1); i=min(len(karr)-1,int(x)); j=min(i+1,len(karr)-1); a=x-i; a=a*a*(3-2*a); return tuple(karr[i][q]*(1-a)+karr[j][q]*a for q in range(3))
# plan crop mapping for inset: use cropped full page approximate
inset=plan.crop((170,280,1250,770)).resize((480,218),Image.Resampling.LANCZOS)
for i,p in enumerate(walk):
 t=i/max(1,len(walk)-1); cam=interp(loc,t)
 if t<.14: chap='02 / APPROACH'; txt1='River-side approach'; txt2='The pavilion enters the frame through trees and reflected sky — a continuous 3D camera.'
 elif t<.29: chap='03 / THRESHOLD'; txt1='From the outdoor path to the glass edge'; txt2='The threshold is a designed pause; the real door geometry is NOT VERIFIED.'
 elif t<.55: chap='04 / BOOKSHOP AISLE'; txt1='Along the oak shelves into the central aisle'; txt2='Books, shelves, floor zone and circulation are the same objects in the Alpha03 Blender scene.'
 else: chap='05 / READING & TEA'; txt1='Toward the river-lit reading + tea bar'; txt2='Camera arrives at the tea/reading zone. No AI-altered frames; model-derived only.'
 im=fit(Image.open(p)); im=caption(im,chap,txt1,txt2)
 # add map inset top right + dot; map world-to pixels using measured plan mapping approx in cropped region: x world -> 128+x*49 -170 ; y -> 744-y*49-280 ; scaled 480/1080? easier use full plan panel scaled
 im=Image.alpha_composite(im.convert('RGBA'),Image.new('RGBA',(W,H),(0,0,0,0))).convert('RGB')
 # place inset & dot based on cropped region size 1080x490 →480x218
 if i>20:
  ox,oy=1380,85; im.paste(inset,(ox,oy)); d=ImageDraw.Draw(im); d.rectangle((ox-2,oy-2,ox+482,oy+220),outline=(238,225,188),width=2)
  # original crop mapping from plan page coords [170,280]; pixel per m=49
  px=(128+cam[0]*49-170)*480/1080 + ox; py=(744-cam[1]*49-280)*218/490 + oy
  d.ellipse((px-8,py-8,px+8,py+8),fill=(200,82,56),outline=(255,245,225),width=3)
  d.text((ox+8,oy+8),'PLAN MAP · NOT TO SCALE',font=f(17,True),fill=(58,82,77))
 # top left chapter label
 d=ImageDraw.Draw(im); d.rectangle((60,45,520,104),fill=(17,35,37)); d.text((74,57),chap,font=f(25,True),fill=(247,231,193)); d.text((1430,45),'DESIGN WALKTHROUGH · ALPHA04',font=f(16),fill=(230,228,211))
 save(im)
# 4 detail stills 6s (2.5s each): two images, slow push with dense text
for name,title,sub in [('A-final-interior.png','06 / READING & TEA — DETAIL','The reading / tea area in the same design version. Still stylised: not photoreal or as-built.'),('B-final-interior.png','07 / ALTERNATIVE STRATEGY — B','B Community Atelier: another programme, not the walkthrough route. Shown to clarify design comparison.')]:
 im0=Image.open(R03/'generated/blender'/name).convert('RGB'); baseW,baseH=im0.size
 for k in range(37):
  t=k/36; z=1.0+.08*t; cw=baseW/z; ch=baseH/z; x=(baseW-cw)/2; y=(baseH-ch)/2
  im=fit(im0.crop((int(x),int(y),int(x+cw),int(y+ch)))); im=caption(im,title,sub,'SAME BLENDER SCENE / ALPHA03 → ALPHA04 RE-EDIT · NO AI IMAGE'); save(im)
# 5 end card
end=ImageEnhance.Brightness(fit(Image.open(R03/'generated/blender/A-final-exterior.png'))).enhance(.28)
for i in range(55):
 im=end.copy(); im=text(im,[(960,220,'A CLEARER SPATIAL TOUR',62,False,(255,247,223)) ,(960,330,'但设计等级仍未达到 L2 客户提案级',45,True,(238,181,135)),(960,450,'Design gating unchanged: 7 PASS / 32 required · 18 hard gates fail.',28,False,(229,224,208)),(960,570,'WALKTHROUGH ≠ COMMERCIAL FILM',32,False,(224,197,151)),(960,640,'This cut shows space; next is the separate narrative film.',28,False,(224,222,206)),(960,840,'CONCEPT ONLY · NOT FOR CONSTRUCTION · NOT A CLIENT DELIVERY',21,False,(208,216,204))]); save(im)
print('frames',N,N/FPS)
out=OUT/'alpha04-design-walkthrough.mp4'
subprocess.run(['/Users/wang/.local/bin/ffmpeg','-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(TMP/'f_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','19','-movflags','+faststart',str(out)],check=True)
print(out,out.stat().st_size)
