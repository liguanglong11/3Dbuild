#!/usr/bin/env python3
"""Assemble Alpha05 walkthrough and promo videos from real Blender frames."""
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageFilter,ImageOps
from pathlib import Path
import json,subprocess,sys
D=Path(sys.argv[1]); WALK=Path(sys.argv[2]); PROMO=Path(sys.argv[3])
SB=json.loads((D/'promo-storyboard.json').read_text()); CUES=json.loads((D/'generated/promo-audio/promo-voice-cues.json').read_text())
CN='/System/Library/Fonts/Hiragino Sans GB.ttc'; EN='/System/Library/Fonts/HelveticaNeue.ttc'
def F(sz,cn=False,bold=False):
    try: return ImageFont.truetype(CN if cn else EN,sz,index=1 if bold else 0)
    except Exception: return ImageFont.truetype(CN if cn else EN,sz)
FFMPEG='/Users/wang/.local/bin/ffmpeg'
def fit(im,w,h): return ImageOps.fit(im.convert('RGB'),(w,h),Image.Resampling.LANCZOS)
def band(im,h0,h1,alpha=200):
    ov=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(ov); W,H=im.size
    for y in range(h0,h1): d.line([(0,y),(W,y)],fill=(9,17,20,int(alpha*(y-h0)/(h1-h0))))
    return Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB')
# ---------------- walkthrough ----------------
W,H,FPS=1920,1080,10
tmp=Path('/tmp/a05_wt_out'); tmp.mkdir(exist_ok=True); n=0
def save(im): 
    global n; im.save(tmp/f'f_{n:05d}.png'); n+=1
base=ImageEnhance.Brightness(fit(Image.open(D/'generated/blender/et-entry.png'),W,H)).enhance(.32)
for i in range(40):
    im=base.copy(); d=ImageDraw.Draw(im)
    d.text((80,170),'MAIBUILD · PROFESSIONAL DESIGN CAPABILITY ALPHA 05 · 2026.12.21',font=F(22),fill=(214,205,180))
    d.text((80,240),'DESIGN WALKTHROUGH',font=F(84),fill=(255,247,225))
    d.text((84,350),'EMBER & TIDE — fine-dining restaurant and bar',font=F(40),fill=(240,229,201))
    d.text((86,415),'合成研究项目 · 连续三维相机路径 · 非施工文件',font=F(32,True),fill=(226,199,143))
    d.text((86,560),'CONCEPT · SYNTHETIC STUDY · NOT FOR CONSTRUCTION · NO LICENSED REVIEW',font=F(24),fill=(214,220,206))
    d.text((86,610),'设计质量门 L2：未通过（见报告）',font=F(26,True),fill=(232,178,133))
    save(im)
frames=sorted(WALK.glob('walk_*.png'))
chapters=[(0.00,'01 / ENTRY','From the host desk into the room'),(0.22,'02 / DINING ROOM','Along the north bay toward the glazing'),
          (0.48,'03 / TURN','Back across the room to the pass'),(0.72,'04 / PASS','The open kitchen on the same line as the bar'),
          (0.90,'05 / PRIVATE ROOM','The east end closes the room')]
for i,p in enumerate(frames):
    t=i/max(1,len(frames)-1)
    ch=[c for c in chapters if t>=c[0]][-1]
    im=fit(Image.open(p),W,H); im=band(im,H-260,H)
    d=ImageDraw.Draw(im)
    d.text((80,H-190),ch[1],font=F(44),fill=(255,247,226)); d.text((82,H-125),ch[2],font=F(32,True),fill=(238,218,170))
    d.text((82,H-62),'CONTINUOUS 3D CAMERA PATH RENDERED IN BLENDER · 96 REAL FRAMES AT 10 FPS · SAME DESIGN VERSION · NO AI IMAGE',font=F(20),fill=(216,224,214))
    d.rectangle((70,60,560,112),fill=(17,35,37)); d.text((86,72),ch[1],font=F(24,True),fill=(247,231,193))
    save(im)
end=ImageEnhance.Brightness(fit(Image.open(D/'generated/blender/et-dining.png'),W,H)).enhance(.30)
for i in range(55):
    im=end.copy(); d=ImageDraw.Draw(im)
    d.text((960,240),'THE ROOM, IN ORDER',font=F(64),anchor='mm',fill=(255,247,223))
    d.text((960,340),'entry → dining → pass → private room',font=F(36),anchor='mm',fill=(224,197,151))
    d.text((960,450),'设计质量门 L2 未通过 · 图纸/工程/专业评审仍未完成',font=F(34,True),anchor='mm',fill=(238,181,135))
    d.text((960,820),'CONCEPT ONLY · NOT FOR CONSTRUCTION · NOT A CLIENT DELIVERABLE',font=F(22),anchor='mm',fill=(208,216,204))
    save(im)
out=D/'generated/walkthrough/alpha05-design-walkthrough.mp4'; out.parent.mkdir(parents=True,exist_ok=True)
subprocess.run([FFMPEG,'-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(tmp/'f_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','19','-movflags','+faststart',str(out)],check=True)
print('walkthrough',out.stat().st_size,'frames',n)
# ---------------- promo ----------------
W,H,FPS=1920,1080,24
tmp2=Path('/tmp/a05_promo_out'); tmp2.mkdir(exist_ok=True); m=0
def save2(im):
    global m; im.save(tmp2/f'f_{m:05d}.png'); m+=1
def card(lines,sub=None):
    im=Image.new('RGB',(W,H),(9,18,21)); d=ImageDraw.Draw(im)
    for i,(txt,sz,col) in enumerate(lines):
        d.text((W//2,260+i*90),txt,font=F(sz,True if i>0 else False),anchor='mm',fill=col)
    if sub: d.text((W//2,H-140),sub,font=F(22),anchor='mm',fill=(200,210,202))
    return im
moves={'bar':'bar','pass':'pass','dining':'dining','axon':'axon'}
stills={'entry':'et-entry.png','private':'et-private.png','dining':'et-dining.png'}
t=0.0
for s in SB['shots']:
    nfr=int(round(s['dur']*FPS))
    src=s['source']
    for k in range(nfr):
        u=k/max(1,nfr-1)
        if src.startswith('promo move: '):
            name=moves[src.split(': ')[1]]; fr=sorted(PROMO.glob(f'{name}_*.png'))
            im=fit(Image.open(fr[min(len(fr)-1,int(u*(len(fr)-1)))]),W,H)
        elif src.startswith('still '):
            f=src.split('still ')[1]+'.png'; im0=Image.open(D/'generated/blender'/f).convert('RGB')
            z=1.0+0.05*u; cw,chh=im0.width/z,im0.height/z; x=(im0.width-cw)/2; y=(im0.height-chh)/2
            im=fit(im0.crop((int(x),int(y),int(x+cw),int(y+chh))),W,H)
        elif src=='card' and s['id']=='P08':
            im=card([('A CONCEPT STUDY',58,(245,232,199)),('NOT FOR CONSTRUCTION',46,(233,173,121)),('NO LICENSED REVIEW · DESIGN L2 GATE: FAIL',28,(206,207,191))],'All spaces are design proposals for a synthetic project. No AI image or video is used.')
        else:
            im=card([('EMBER & TIDE',88,(255,247,223)),('one long room, one long counter',34,(217,191,142)),('MAIBUILD · PROFESSIONAL DESIGN CAPABILITY ALPHA 05 · 2026',24,(201,213,204))],'Self-produced concept film · no film professional review')
        # letterbox + caption
        im=band(im,H-150,H,180); d=ImageDraw.Draw(im)
        d.rectangle((0,0,W,90),fill=(8,17,20)); d.rectangle((0,H-90,W,H),fill=(8,17,20))
        d.text((70,32),'EMBER & TIDE  ·  ONE LONG ROOM, ONE LONG COUNTER',font=F(22),fill=(208,216,201))
        d.text((W-70,32),'CONCEPT FILM · ALPHA 05',font=F(20),fill=(174,190,182),anchor='ra')
        cur=[c for c in CUES['lines'] if c['start']<=t<=c['end']+0.2]
        if cur: d.text((W//2,H-46),cur[0]['text'],font=F(30),fill=(245,238,220),anchor='mm')
        save2(im); t+=1/FPS
out2=D/'generated/promo/alpha05-ember-tide-promo.mp4'; out2.parent.mkdir(parents=True,exist_ok=True)
subprocess.run([FFMPEG,'-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(tmp2/'f_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','19',str(out2)],check=True)
final=D/'generated/promo/alpha05-ember-tide-promo-with-sound.mp4'
subprocess.run([FFMPEG,'-y','-hide_banner','-loglevel','error','-i',str(out2),'-i',str(D/'generated/promo-audio/promo-voice.wav'),'-i',str(D/'generated/promo-audio/promo-music-original.wav'),
 '-filter_complex','[1:a]volume=0.95[vo];[2:a]volume=0.30[bg];[vo][bg]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(final)],check=True)
print('promo',final.stat().st_size,'frames',m)
