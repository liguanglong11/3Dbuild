#!/usr/bin/env python3
"""Alpha04 COMMERCIAL/CONCEPT PROMO (G4-B): narrative film separate from walkthrough.
- 36s, 1920x1080,24fps, letterbox, captions, TTS narration, original ambient score.
- Images: Alpha03 Blender stills + Alpha04 dusk render + plan screenshot. No AI video/image, no replayed walkthrough EDL.
- This is a concept brand film, not a claim of top studio standard or approval."""
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageFilter,ImageOps
from pathlib import Path
import json,subprocess,sys,math
D=Path(sys.argv[1]); R03=Path(sys.argv[2]); OUT=D/'generated/promo'; OUT.mkdir(parents=True,exist_ok=True); TMP=Path('/tmp/a04_promo_frames'); TMP.mkdir(exist_ok=True)
W,H,FPS=1920,1080,24; DUR=36.0
BARS=112
EN='/System/Library/Fonts/HelveticaNeue.ttc'; CN='/System/Library/Fonts/Hiragino Sans GB.ttc'
def F(sz,bold=False,cn=False):
 p=CN if cn else EN
 try: return ImageFont.truetype(p,sz,index=1 if bold else 0)
 except Exception: return ImageFont.truetype(p,sz)
story=json.loads((D/'promo-storyboard.json').read_text()); cues=story['voice']['cues']; shots=story['shots']
# source resolver: special prefix 'B:' not used; relative from storyboard
SOURCES={}
for s in shots:
 f=s['source']
 if f:
  SOURCES[s['id']]= (R03/'generated/blender'/Path(f).name) if f.startswith('../') else (D/'generated/experiments'/f if f in ['A-dusk-dusk.png','plan-A.png','site.png'] else R03/'generated/blender'/f)
# note: promo source 'A-dusk-dusk.png' is in Alpha04 experiments; others are Alpha03 blender
# build 16:9 base images
bases={}
for sid,p in SOURCES.items():
 if not p.exists(): print('missing',sid,p); continue
 im=Image.open(p).convert('RGB')
 if sid=='S04':  # plan white sheet fill: keep whole page fit, with cream
  im=ImageOps.contain(im,(W,H-BARS*2),Image.Resampling.LANCZOS); bg=Image.new('RGB',(W,H),(245,241,230)); bg.paste(im,((W-im.width)//2,(H-im.height)//2)); im=bg
 else: im=ImageOps.fit(im,(W,H),Image.Resampling.LANCZOS)
 bases[sid]=im
# static bases for dark cards
def black_card():
 im=Image.new('RGB',(W,H),(9,19,22)); return im
def grade(im): return ImageEnhance.Contrast(ImageEnhance.Color(im).enhance(1.04)).enhance(1.05)
def vignette(im):
 v=Image.new('L',(W,H),0); d=ImageDraw.Draw(v); d.ellipse((-W*.2,-H*.25,W*1.2,H*1.25),fill=255); v=v.filter(ImageFilter.GaussianBlur(160)); black=Image.new('RGB',(W,H),(0,0,0)); return Image.composite(im,black,v)
def motion(im,t,m):
 # m: zoom0, zoom1, panx0, pany0, panx1, pany1 in normalized source fraction
 z=m.get('z0',1)+(m.get('z1',1.04)-m.get('z0',1))*t
 px=m.get('px',0) # normalized pan final delta in source widths
 py=m.get('py',0)
 # center crop with zoom; allow pan offset after zoom
 w=W/z; h=H/z
 cx=W/2 + px*W*t; cy=H/2 + py*H*t
 x=cx-w/2; y=cy-h/2
 # clamp horizontal to [0,W-w] so no black edges
 x=max(0,min(W-w,x)); y=max(0,min(H-h,y))
 return im.crop((int(x),int(y),int(x+w),int(y+h))).resize((W,H),Image.Resampling.LANCZOS)
def shot_at(t):
 for s in shots:
  if s['start']<=t<s['end']: return s
 return shots[-1]
def add_overlays(im,t,s):
 im=im.convert('RGBA'); ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
 # cinematic bars
 d.rectangle((0,0,W,BARS),fill=(8,17,20,255)); d.rectangle((0,H-BARS,W,H),fill=(8,17,20,255))
 # top label
 d.text((70,38),'MAIBUILD  ·  RIVER PAVILION  —  A QUIET ROOM FOR THE RIVER',font=F(22),fill=(208,216,201,255))
 d.text((W-70,38),'PROFESSIONAL STUDIO ALPHA 04  /  CONCEPT FILM',font=F(18),fill=(174,190,182,255),anchor='ra')
 # subtitle from active cue (hold to cue end+0.25)
 cur=None
 for c in cues:
  if c['start']<=t<=c['end']+.22: cur=c
 if cur: d.text((W//2,H-64),cur['text'],font=F(32),fill=(245,238,220,255),anchor='mm')
 # overlays per chapter
 if s['id']=='S01':
  a=min(1,t/1.0); d.text((W//2,H//2-85),'RIVER PAVILION',font=F(98),fill=(255,248,225,int(255*a)),anchor='mm'); d.text((W//2,H//2+30),'a quiet room for the river',font=F(42),fill=(225,209,172,int(255*a)),anchor='mm'); d.text((W//2,H//2+100),'a hypothetical adaptive-reuse film',font=F(27),fill=(203,211,198,int(255*a)),anchor='mm')
 elif s['id']=='S06': d.text((W//2,BARS+70),'THE RIVER READING ROOM',font=F(45),fill=(36,54,54,235),anchor='mm')
 elif s['id']=='S10': d.text((W//2,BARS+55),'OPTION B  /  AN ALTERNATIVE PROGRAMME — SAME PAVILION',font=F(27),fill=(253,243,216,255),anchor='mm')
 elif s['id']=='S12':
  im=Image.new('RGBA',(W,H),(8,16,19,255)); ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov); d.text((W//2,260),'A HYPOTHETICAL STUDY',font=F(60),fill=(245,232,199,255),anchor='mm'); d.text((W//2,380),'CONCEPT ONLY  ·  NOT FOR CONSTRUCTION',font=F(45),fill=(233,173,121,255),anchor='mm'); d.text((W//2,490),'NOT HERITAGE OR CODE APPROVED  ·  L2 DESIGN GATE: FAIL',font=F(28),fill=(206,207,191,255),anchor='mm'); d.text((W//2,620),'All spaces are AI-authored design hypotheses derived from public HABS drawings.\nNo field measurements. No independent professional review.',font=F(25),fill=(201,213,204,255),anchor='mm',spacing=10)
 elif s['id']=='S13':
  im=Image.new('RGBA',(W,H),(8,16,19,255)); ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov); d.text((W//2,240),'RIVER PAVILION',font=F(88),fill=(255,247,223,255),anchor='mm'); d.text((W//2,345),'a quiet room for the river',font=F(35),fill=(217,191,142,255),anchor='mm'); d.text((W//2,520),'MAIBUILD  ·  PROFESSIONAL STUDIO ALPHA 04  ·  2026',font=F(24),fill=(201,213,204,255),anchor='mm'); d.text((W//2,575),'Self-review process only. Design L2: FAIL. Independent review NOT RUN.',font=F(21),fill=(195,204,195,255),anchor='mm')
 im2=Image.alpha_composite(im,ov)
 return im2.convert('RGB')
# start ffmpeg rawvideo pipe
out=OUT/'alpha04-river-pavilion-promo.mp4'; cmd=['/Users/wang/.local/bin/ffmpeg','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','19','-movflags','+faststart',str(out)]
p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
# motion specs per shot
mots={'S01':{'z0':1.0,'z1':1.04},'S02':{'z0':1.0,'z1':1.06},'S03':{'z0':1.02,'z1':1.05,'px':.03},'S04':{'z0':1.0,'z1':1.04,'px':.03},'S05':{'z0':1.02,'z1':1.06},'S06':{'z0':1.02,'z1':1.04},'S07':{'z0':1.02,'z1':1.06,'px':.02},'S08':{'z0':1.08,'z1':1.12,'py':.02},'S09':{'z0':1.02,'z1':1.03},'S10':{'z0':1.03,'z1':1.05},'S11':{'z0':1.0,'z1':1.06}}
last=None
for i in range(round(DUR*FPS)):
 t=i/FPS; s=shot_at(t); u=(t-s['start'])/max(.001,s['end']-s['start'])
 if s['id'] in ['S12','S13']: im=black_card().convert('RGBA')
 else:
  base=bases[s['id']]; im=motion(base,u,mots.get(s['id'],{})).convert('RGBA')
  im=grade(im); im=vignette(im)
 # fade in/out edges and title overlay
 im2=im.convert('RGBA'); im=add_overlays(im,t,s).convert('RGBA')
 # global fade in/out first 0.5s & last0.8s
 fade=1
 if t<0.6: fade=t/0.6
 if t>DUR-0.8: fade=max(0,(DUR-t)/0.8)
 dark=Image.new('RGBA',(W,H),(0,0,0,255)); im=Image.blend(dark,im,fade).convert('RGB')
 p.stdin.write(im.tobytes()); last=im
 if i%120==0: print('frame',i,flush=True)
p.stdin.close(); rc=p.wait(); print('ffmpeg rc',rc)
# audio mix
vo=D/'generated/promo-audio/promo-voice.wav'; mu=D/'generated/promo-audio/promo-music-original.wav'; final=OUT/'alpha04-river-pavilion-promo-with-sound.mp4'
# mix: music .25, voice .95; limit; map to final
subprocess.run(['/Users/wang/.local/bin/ffmpeg','-y','-hide_banner','-loglevel','error','-i',str(out),'-i',str(vo),'-i',str(mu),'-filter_complex','[1:a]volume=0.92[vo];[2:a]volume=0.22[bg];[vo][bg]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(final)],check=True)
print('wrote',final,final.stat().st_size)
