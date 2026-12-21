#!/usr/bin/env python3
"""Alpha06 sound design: synthesised room tone, service cues and transitions for the walkthrough,
and a layered bed for the promo. No samples, no licensed audio."""
import sys,wave,json
from pathlib import Path
import numpy as np
OUT=Path(sys.argv[1]); DUR=float(sys.argv[2]); KIND=sys.argv[3]
SR=48000; n=int(SR*DUR); t=np.arange(n)/SR; rng=np.random.default_rng(11 if KIND=='walk' else 23)
# room tone: filtered noise + low hum
rn=rng.normal(0,1,n); cs=np.cumsum(np.insert(rn,0,0)); ma=(cs[2000:]-cs[:-2000])/2000; tone=np.zeros(n); tone[1000:1000+len(ma)]=ma
hum=0.006*np.sin(2*np.pi*62*t)+0.004*np.sin(2*np.pi*124*t)
bed=tone*0.9+hum
# service cues: soft clinks and a muffled pass bell at fixed times
cues=[]
for i,st in enumerate(np.arange(2.0,DUR-1.5,3.4)):
    f=[1760,2093,2637][i%3]; m=(t>=st); dt=t[m]-st; env=np.exp(-dt*9)*np.minimum(dt/0.004,1)
    bed[m]+=0.05*env*np.sin(2*np.pi*f*dt); cues.append({"t":round(float(st),2),"type":"clink","freq":f})
for st in np.arange(6.0,DUR-2.0,7.5):
    m=(t>=st); dt=t[m]-st; env=np.exp(-dt*3.5)*np.minimum(dt/0.01,1)
    bed[m]+=0.035*env*(np.sin(2*np.pi*880*dt)+0.5*np.sin(2*np.pi*1320*dt)); cues.append({"t":round(float(st),2),"type":"pass bell"})
# transitions: soft swells at chapter changes
for st in np.arange(0.0,DUR,4.0):
    m=(t>=st)&(t<st+0.9); dt=t[m]-st
    bed[m]+=0.03*np.sin(2*np.pi*(300+200*dt)*dt)*np.exp(-((dt-0.35)/0.25)**2)
fade=np.ones(n); fi=int(1.2*SR); fo=int(1.8*SR); fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo); bed*=fade
bed=np.clip(bed,-1,1)
with wave.open(str(OUT/f'{KIND}-sound-design.wav'),'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([bed,np.roll(bed,220)*0.96],axis=1)*0.8*32767).astype('<i2').tobytes())
(OUT/f'{KIND}-sound-cues.json').write_text(json.dumps({"durationSec":DUR,"cues":cues,"source":"synthesised by numpy; no samples or licensed audio"},ensure_ascii=False,indent=2)+"\n")
print('sound',KIND,DUR,len(cues))
