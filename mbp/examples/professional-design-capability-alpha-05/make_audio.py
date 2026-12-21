#!/usr/bin/env python3
import subprocess,wave,json,sys
from pathlib import Path
import numpy as np
OUT=Path(sys.argv[1]); SB=json.loads(Path(sys.argv[2]).read_text()); TMP=Path('/tmp/a05_audio'); TMP.mkdir(exist_ok=True)
SR=48000; total=float(SB["totalSeconds"]); n=int(SR*total); t=np.arange(n)/SR; rng=np.random.default_rng(7)
# narration
cues=[]
for i,line in enumerate(SB["narration"]):
    p=TMP/f'l{i:02d}.aiff'; subprocess.run(['say','-v','Samantha','-r','158','-o',str(p),line["text"]],check=True)
    d=float(subprocess.check_output(['/Users/wang/.local/bin/ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)]).decode().strip())
    cues.append({"index":i,"start":line["t"],"end":round(line["t"]+d,3),"text":line["text"]})
vm=np.zeros(n,dtype=np.float32)
for i,c in enumerate(cues):
    raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(TMP/f'l{i:02d}.aiff'),'-f','s16le','-ac','1','-ar',str(SR),'-'])
    a=np.frombuffer(raw,dtype='<i2').astype(np.float32)/32768; s=int(c["start"]*SR)
    vm[s:s+min(len(a),n-s)]+=a[:max(0,min(len(a),n-s))]*0.9
with wave.open(str(OUT/'promo-voice.wav'),'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(vm,-1,1)*32767).astype('<i2').tobytes())
# music: pad + bell + air
def freq(nm): return 440*2**((nm-69)/12)
pad=np.zeros(n); chords=[[45,52,57,60],[43,50,55,59],[41,48,53,57],[43,50,55,60]]
for ci,ch in enumerate(chords*4):
    st=ci*3.0; en=min(total,st+4.2); m=(t>=st)&(t<en); tt=t[m]-st
    env=np.clip(np.minimum(tt/1.2,1)*np.minimum((en-st-tt)/1.8,1),0,1)
    for nm in ch: pad[m]+=0.10*env*np.sin(2*np.pi*freq(nm)*(1+0.002*rng.random())*tt+rng.random()*3)
bell=np.zeros(n)
for i,nm in enumerate([69,72,76,81,79,76,72,69,71,74,79,76,72,69,71,76]):
    st=0.8+i*1.7
    if st>total-2: break
    m=(t>=st); dt=t[m]-st; env=np.exp(-dt*2.6)*np.minimum(dt/.02,1); f=freq(nm)
    bell[m]+=0.05*env*(np.sin(2*np.pi*f*dt)+0.3*np.sin(2*np.pi*f*2*dt)*np.exp(-dt*4))
rn=rng.normal(0,1,n); cs=np.cumsum(np.insert(rn,0,0)); ma=(cs[800:]-cs[:-800])/800; air=np.zeros(n); air[400:400+len(ma)]=ma*0.010
sig=pad+bell+air
fade=np.ones(n); fi=int(1.5*SR); fo=int(2.5*SR); fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo); sig*=fade
mx=np.stack([sig,np.roll(sig,350)*0.95],axis=1); mx=np.tanh(mx*1.7)/1.7
# sfx: soft whoosh at each shot change
for s in SB["shots"][1:]:
    st=float(s["start"]) if "start" in s else None
sfx=np.zeros(n)
for i in range(1,len(SB["shots"])):
    st=sum(x["dur"] for x in SB["shots"][:i]); m=(t>=st-0.25)&(t<st+0.45); tt=t[m]-st
    sfx[m]+=0.05*np.sin(2*np.pi*(180+400*tt)*tt)*np.exp(-((tt-0.1)/0.18)**2)
left=np.clip(mx[:,0]+sfx,-1,1); right=np.clip(mx[:,1]+sfx,-1,1)
with wave.open(str(OUT/'promo-music-original.wav'),'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([left,right],axis=1)*0.85*32767).astype('<i2').tobytes())
(OUT/'promo-voice-cues.json').write_text(json.dumps({"totalSec":total,"lines":cues,"voice":"macOS say Samantha 158 wpm (local TTS)","music":"original numpy synthesis, no samples","sfx":"synthesised transitions"},ensure_ascii=False,indent=2)+"\n")
print("audio ok",total,len(cues))
