#!/usr/bin/env python3
import subprocess,wave,json,math,random
from pathlib import Path
import numpy as np
OUT=Path(__import__('sys').argv[1]); TMP=Path('/tmp/a04_audio')
lines=Path('/tmp/a04_audio/narration.txt').read_text().strip().split('\n')
FPS=24; SR=48000; total=36.0
# per-line TTS with timing
ct=2.15; cues=[]; parts=[]; cursor=0
for i,line in enumerate(lines):
 p=TMP/f'line{i:02d}.aiff'; subprocess.run(['say','-v','Samantha','-r','155','-o',str(p),line],check=True)
 d=float(subprocess.check_output(['/Users/wang/.local/bin/ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)]).decode().strip())
 cues.append({'index':i,'start':round(ct,3),'end':round(ct+d,3),'text':line,'duration':round(d,3)}); ct+=d+0.32
print('voice end',ct,'total',max(total,ct+2.5))
# synth warm ambient original score
T=total; n=int(SR*T); t=np.arange(n)/SR; rng=np.random.default_rng(42)
def freq(nm): return 440*2**((nm-69)/12)
# chord pads (MIDI)
chords=[[50,57,62,66],[47,54,59,62],[43,50,55,59],[45,52,57,61]] # D major-ish
pad=np.zeros(n)
for ci,ch in enumerate(chords*3):
 start=ci*3.0; end=min(T,start+4.2); mask=(t>=start)&(t<end); tt=t[mask]-start
 env=np.minimum(tt/1.2,1)*np.minimum((end-start-tt)/1.8,1); env=np.clip(env,0,1)
 for nm in ch:
  f=freq(nm); fr=1+0.002*rng.random(); pad[mask]+=0.11*env*np.sin(2*np.pi*f*fr*tt+rng.random()*3)* (1+0.2*np.sin(2*np.pi*.07*tt))
# bell/pentatonic arpeggio
bell=np.zeros(n)
notes=[74,78,81,86,83,78,81,74,76,79,86,81,78,74,76,81]
for i,nm in enumerate(notes):
 st=1.0+i*1.85; 
 if st>T-2: break
 m=(t>=st); dt=t[m]-st; env=np.exp(-dt*2.7)*np.minimum(dt/.02,1); f=freq(nm); bell[m]+=.055*env*(np.sin(2*np.pi*f*dt)+.3*np.sin(2*np.pi*f*2.0*dt)*np.exp(-dt*4))
# subtle air noise
rn=rng.normal(0,1,n); cs=np.cumsum(np.insert(rn,0,0)); ma=(cs[800:]-cs[:-800])/800; air=np.zeros(n); air[400:400+len(ma)]=ma; air=air*.012
sig=pad+bell+air
# stereo: simple detune pan + short delays
left=sig.copy(); right=np.roll(sig,400)*0.95
# gentle fades
fade=np.ones(n); fi=int(2.0*SR); fo=int(3.0*SR); fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo); left*=fade; right*=fade
mx=np.stack([left,right],axis=1); mx=np.tanh(mx*1.8)/1.8; mx=(mx*0.85).astype('<i2')
with wave.open(str(OUT/'promo-music-original.wav'),'wb') as w:
 w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(mx.tobytes())
# assemble narration track: start with silence then each line with 0.32 gaps (we measured start)
# Generate via ffmpeg filter complex using per-line files and adelay is easier in shell. For now write cue json.
(OUT/'promo-voice-cues.json').write_text(json.dumps({'totalAudioSec':max(total,ct+2.5),'lines':cues,'startPadSec':2.15,'voice':'macOS say Samantha r155; synthesized local TTS','music':'promo-music-original.wav; original synthesized pad/bell/air, no sampled/licensed audio'},ensure_ascii=False,indent=2)+'\n')
# concat voice files into full track at their start using numpy int16 mono
vm=np.zeros(int(SR*T),dtype=np.float32)
for i,c in enumerate(cues):
 p=TMP/f'line{i:02d}.aiff'; raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-f','s16le','-ac','1','-ar',str(SR),'-'])
 a=np.frombuffer(raw,dtype='<i2').astype(np.float32)/32768; s=int(c['start']*SR); vm[s:s+min(len(a),len(vm)-s)]+=a[:max(0,min(len(a),len(vm)-s))]*0.9
# write mono voice wav
with wave.open(str(OUT/'promo-voice.wav'),'wb') as w: w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR); w.writeframes((np.clip(vm,-1,1)*32767).astype('<i2').tobytes())
print('cues',len(cues),'voice end',ct,'music bytes',(OUT/'promo-music-original.wav').stat().st_size)
