#!/usr/bin/env python3
import subprocess,json,sys,wave
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageOps
import numpy as np
D=Path(sys.argv[1]); WALK=Path(sys.argv[2]); PROMO=Path(sys.argv[3]); SB=json.loads((D/'promo-storyboard.json').read_text())
CN='/System/Library/Fonts/Hiragino Sans GB.ttc'; EN='/System/Library/Fonts/HelveticaNeue.ttc'
def F(sz,cn=False):
    try: return ImageFont.truetype(CN if cn else EN,sz)
    except Exception: return ImageFont.truetype(EN,sz)
FF='/Users/wang/.local/bin/ffmpeg'; W,H=1920,1080
def fit(im,w=W,h=H): return ImageOps.fit(im.convert('RGB'),(w,h),Image.Resampling.LANCZOS)
def band(im,h0,h1,a=200):
    ov=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(ov)
    for y in range(h0,h1): d.line([(0,y),(W,y)],fill=(9,17,20,int(a*(y-h0)/(h1-h0))))
    return Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB')
# ---------- walkthrough ----------
tmp=Path('/tmp/a08_wt'); tmp.mkdir(exist_ok=True); n=0
def save(im): 
    global n; im.save(tmp/f'f_{n:05d}.png'); n+=1
base=ImageEnhance.Brightness(fit(Image.open(D/'generated/blender/k-hero.png'))).enhance(.32)
for i in range(30):
    im=base.copy(); d=ImageDraw.Draw(im)
    d.text((80,170),'MAIBUILD · PROFESSIONAL DESIGN EXECUTION ALPHA 08 · 2026.12.21',font=F(22),fill=(214,205,180))
    d.text((80,240),'DESIGN WALKTHROUGH',font=F(84),fill=(255,247,225))
    d.text((84,350),'KILN & CO — ceramics studio, gallery and tea bar',font=F(40),fill=(240,229,201))
    d.text((86,415),'合成研究项目 · 连续三维相机路径 · 声音设计',font=F(32,True),fill=(226,199,143))
    d.text((86,560),'CONCEPT · SYNTHETIC STUDY · NOT FOR CONSTRUCTION · NO LICENSED REVIEW',font=F(24),fill=(214,220,206))
    save(im)
frames=sorted(WALK.glob('walk_*.png'))
chap=[(0.0,'01 / ARRIVAL','From the street into the entry'),(0.14,'02 / GALLERY','Objects made on site, along the glazing'),
 (0.34,'03 / TURN','Back across the room toward the kiln wall'),(0.52,'04 / TEA BAR','The counter and the street front'),
 (0.70,'05 / STUDIO','Into the class studio'),(0.88,'06 / WHEEL ROOM','Hands on the wheel')]
for i,p in enumerate(frames):
    t=i/max(1,len(frames)-1); c=[x for x in chap if t>=x[0]][-1]
    im=band(fit(Image.open(p)),H-260,H); d=ImageDraw.Draw(im)
    d.text((80,H-190),c[1],font=F(44),fill=(255,247,226)); d.text((82,H-125),c[2],font=F(32,True),fill=(238,218,170))
    d.text((82,H-62),f'{len(frames)} REAL CAMERA FRAMES AT 1280x720 / 3 SAMPLES · 10 FPS · SAME DESIGN VERSION · NO AI IMAGE',font=F(20),fill=(216,224,214))
    d.rectangle((70,60,560,112),fill=(17,35,37)); d.text((86,72),c[1],font=F(24,True),fill=(247,231,193)); save(im)
end=ImageEnhance.Brightness(fit(Image.open(D/'generated/blender/k-studio.png'))).enhance(.30)
for i in range(45):
    im=end.copy(); d=ImageDraw.Draw(im)
    d.text((960,240),'THE ROOM, IN ORDER',font=F(64),anchor='mm',fill=(255,247,223))
    d.text((960,340),'entry → gallery → tea bar → studio → wheel room',font=F(34),anchor='mm',fill=(224,197,151))
    d.text((960,450),'设计质量门：见 gate-output.json',font=F(32,True),anchor='mm',fill=(238,181,135))
    d.text((960,820),'CONCEPT ONLY · NOT FOR CONSTRUCTION · NOT A CLIENT DELIVERABLE',font=F(22),anchor='mm',fill=(208,216,204)); save(im)
out=D/'generated/walkthrough/alpha08-design-walkthrough.mp4'; out.parent.mkdir(parents=True,exist_ok=True)
sil=D/'generated/walkthrough/_sil.mp4'
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-framerate','10','-i',str(tmp/'f_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','19',str(sil)],check=True)
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-i',str(sil),'-i',str(D/'generated/audio/promo-sound-design.wav'),'-filter_complex','[1:a]volume=1.5[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(out)],check=True)
print('walk',out.stat().st_size)
# ---------- promo ----------
SR=48000; total=sum(s['dur'] for s in SB['shots']); nsamp=int(SR*total)
vm=np.zeros(nsamp,dtype=np.float32); cues=[]
for i,line in enumerate(SB['narration']):
    p=Path(f'/tmp/a08_l{i}.aiff'); subprocess.run(['say','-v','Samantha','-r','158','-o',str(p),line['text']],check=True)
    raw=subprocess.check_output([FF,'-v','error','-i',str(p),'-f','s16le','-ac','1','-ar',str(SR),'-'])
    a=np.frombuffer(raw,dtype='<i2').astype(np.float32)/32768; s=int(line['t']*SR)
    vm[s:s+min(len(a),nsamp-s)]+=a[:max(0,min(len(a),nsamp-s))]*0.9; cues.append({"t":line['t'],"text":line['text']})
(D/'generated/audio/promo-voice.wav').parent.mkdir(parents=True,exist_ok=True)
with wave.open(str(D/'generated/audio/promo-voice.wav'),'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(vm,-1,1)*32767).astype('<i2').tobytes())
t2=Path('/tmp/a08_pr'); t2.mkdir(exist_ok=True); m=0; FPS=24; t=0.0
moves={'tea':'tea','gallery':'gallery','studio':'studio','axon':'axon'}; stills={'detail':'k-detail.png','hero':'k-hero.png'}
def save2(im):
    global m; im.save(t2/f'f_{m:05d}.png'); m+=1
for s in SB['shots']:
    nf=int(round(s['dur']*FPS))
    for k in range(nf):
        u=k/max(1,nf-1); src=s['src']
        if src.startswith('move:'):
            fr=sorted(PROMO.glob(f"{moves[src.split(':')[1]]}_*.png")); im=fit(Image.open(fr[min(len(fr)-1,int(u*(len(fr)-1)))]))
        elif src.startswith('still:'):
            im0=Image.open(D/'generated/blender'/stills[src.split(':')[1]]).convert('RGB'); z=1.0+.05*u; cw,ch=im0.width/z,im0.height/z
            im=fit(im0.crop((int((im0.width-cw)/2),int((im0.height-ch)/2),int((im0.width-cw)/2+cw),int((im0.height-ch)/2+ch))))
        elif src=='card':
            im=Image.new('RGB',(W,H),(9,18,21)); d=ImageDraw.Draw(im)
            d.text((W//2,300),'A CONCEPT STUDY',font=F(60),anchor='mm',fill=(245,232,199))
            d.text((W//2,420),'NOT FOR CONSTRUCTION',font=F(46),anchor='mm',fill=(233,173,121))
            d.text((W//2,540),'NO LICENSED REVIEW · SYNTHETIC PROJECT',font=F(28),anchor='mm',fill=(206,207,191))
        else:
            im=Image.new('RGB',(W,H),(9,18,21)); d=ImageDraw.Draw(im)
            d.text((W//2,260),'KILN & CO',font=F(92),anchor='mm',fill=(255,247,223))
            d.text((W//2,370),'the fire in the middle of the room',font=F(36),anchor='mm',fill=(217,191,142))
            d.text((W//2,540),'MAIBUILD · PROFESSIONAL DESIGN EXECUTION ALPHA 08 · 2026',font=F(24),anchor='mm',fill=(201,213,204))
        im=band(im,H-150,H,180); d=ImageDraw.Draw(im)
        d.rectangle((0,0,W,90),fill=(8,17,20)); d.rectangle((0,H-90,W,H),fill=(8,17,20))
        d.text((70,32),'KILN & CO  ·  THE FIRE IN THE MIDDLE OF THE ROOM',font=F(22),fill=(208,216,201))
        d.text((W-70,32),'CONCEPT FILM · ALPHA 08',font=F(20),fill=(174,190,182),anchor='ra')
        cur=[c for c in cues if c['t']<=t<=c['t']+3.2]
        if cur: d.text((W//2,H-46),cur[-1]['text'],font=F(30),fill=(245,238,220),anchor='mm')
        save2(im); t+=1/FPS
out2=D/'generated/promo/alpha08-kiln-promo.mp4'; out2.parent.mkdir(parents=True,exist_ok=True)
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-framerate',str(FPS),'-i',str(t2/'f_%05d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','19',str(out2)],check=True)
fin=D/'generated/promo/alpha08-kiln-promo-with-sound.mp4'
subprocess.run([FF,'-y','-hide_banner','-loglevel','error','-i',str(out2),'-i',str(D/'generated/audio/promo-voice.wav'),'-i',str(D/'generated/audio/promo-sound-design.wav'),
 '-filter_complex','[1:a]volume=0.95[vo];[2:a]volume=0.5[bg];[vo][bg]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(fin)],check=True)
print('promo',fin.stat().st_size,'frames',m)
