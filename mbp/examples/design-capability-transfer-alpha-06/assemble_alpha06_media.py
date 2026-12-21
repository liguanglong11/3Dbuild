#!/usr/bin/env python3
"""Alpha06 media: walkthrough re-rendered at 1280x720/4spp with sound design, and the Alpha05 promo
with an added synthesised sound-design bed (room tone, service cues, transitions)."""
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageOps
from pathlib import Path
import subprocess,sys
D=Path(sys.argv[1]); WALK=Path(sys.argv[2]); SRC=Path('交接包/docs/PROFESSIONAL_DESIGN_CAPABILITY_ALPHA_05_2026-12-21')
CN='/System/Library/Fonts/Hiragino Sans GB.ttc'; EN='/System/Library/Fonts/HelveticaNeue.ttc'
def F(sz,cn=False):
    try: return ImageFont.truetype(CN if cn else EN,sz)
    except Exception: return ImageFont.truetype(EN,sz)
FF='/Users/wang/.local/bin/ffmpeg'; W,H,FPS=1920,1080,10
tmp=Path('/tmp/a06_wt'); tmp.mkdir(exist_ok=True); n=0
def save(im): 
    global n; im.save(tmp/f'f_{n:05d}.png'); n+=1
def fit(im,w=W,h=H): return ImageOps.fit(im.convert('RGB'),(w,h),Image.Resampling.LANCZOS)
def band(im,h0,h1,a=200):
    ov=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(ov)
    for y in range(h0,h1): d.line([(0,y),(W,y)],fill=(9,17,20,int(a*(y-h0)/(h1-h0))))
    return Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB')
base=ImageEnhance.Brightness(fit(Image.open(SRC/'generated/blender/et-entry.png'))).enhance(.32)
for i in range(30):
    im=base.copy(); d=ImageDraw.Draw(im)
    d.text((80,170),'MAIBUILD · DESIGN CAPABILITY TRANSFER ALPHA 06 · 2026.12.21',font=F(22),fill=(214,205,180))
    d.text((80,240),'DESIGN WALKTHROUGH',font=F(84),fill=(255,247,225))
    d.text((84,350),'EMBER & TIDE — re-rendered at 1280x720, 4 samples',font=F(40),fill=(240,229,201))
    d.text((86,415),'合成研究项目 · 连续三维相机路径 · 声音设计已加入',font=F(32,True),fill=(226,199,143))
    d.text((86,560),'CONCEPT · SYNTHETIC STUDY · NOT FOR CONSTRUCTION · NO LICENSED REVIEW',font=F(24),fill=(214,220,206))
    save(im)
frames=sorted(WALK.glob('walk_*.png'))
chapters=[(0.00,'01 / ENTRY','From the host desk into the room'),(0.22,'02 / DINING ROOM','Along the north bay toward the glazing'),
          (0.48,'03 / TURN','Back across the room to the pass'),(0.72,'04 / PASS','The open kitchen on the same line as the bar'),(0.90,'05 / PRIVATE ROOM','The east end closes the room')]
for i,p in enumerate(frames):
    t=i/max(1,len(frames)-1); ch=[c for c in chapters if t>=c[0]][-1]
    im=band(fit(Image.open(p)),H-260,H); d=ImageDraw.Draw(im)
    d.text((80,H-190),ch[1],font=F(44),fill=(255,247,226)); d.text((82,H-125),ch[2],font=F(32,True),fill=(238,218,170))
    d.text((82,H-62),'96 REAL CAMERA FRAMES AT 1280x720 / 4 SAMPLES · 10 FPS · SAME DESIGN VERSION · NO AI IMAGE',font=F(20),fill=(216,224,214))
    d.rectangle((70,60,560,112),fill=(17,35,37)); d.text((86,72),ch[1],font=F(24,True),fill=(247,231,193))
    save(im)
end=ImageEnhance.Brightness(fit(Image.open(SRC/'generated/blender/et-dining.png'))).enhance(.30)
for i in range(45):
    im=end.copy(); d=ImageDraw.Draw(im)
    d.text((960,240),'THE ROOM, IN ORDER',font=F(64),anchor='mm',fill=(255,247,223))
    d.text((960,340),'entry → dining → pass → private room',font=F(36),anchor='mm',fill=(224,197,151))
    d.text((960,450),'设计质量门 L2 仍未通过 · 工程与独立评审仍未完成',font=F(34,True),anchor='mm',fill=(238,181,135))
    d.text((960,820),'CONCEPT ONLY · NOT FOR CONSTRUCTION · NOT A CLIENT DELIVERABLE',font=F(22),anchor='mm',fill=(208,216,204))
    save(im)
out=D/'generated/walkthrough/alpha06-design-walkthrough.mp4'; out.parent.mkdir(parents=True,exist_ok=True)
silent=D/'generated/walkthrough/_walk_silent.mp4'
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(tmp/'f_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','19',str(silent)],check=True)
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-i',str(silent),'-i',str(D/'generated/audio/walk-sound-design.wav'),
 '-filter_complex','[1:a]volume=1.6[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(out)],check=True)
print('walkthrough',out.stat().st_size,n)
# promo: reuse Alpha05 promo video, add sound-design bed under the existing narration+music
src=SRC/'generated/promo/alpha05-ember-tide-promo-with-sound.mp4'
out2=D/'generated/promo/alpha06-ember-tide-promo-with-sound.mp4'; out2.parent.mkdir(parents=True,exist_ok=True)
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-i',str(src),'-i',str(D/'generated/audio/promo-sound-design.wav'),
 '-filter_complex','[0:a]volume=1.0[a0];[1:a]volume=0.55[a1];[a0][a1]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(out2)],check=True)
print('promo',out2.stat().st_size)
