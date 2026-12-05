#!/usr/bin/env python3
"""不切模型：直接对原始件 Martins Island楼间关系 (2).glb 整场景做透视截图，
相机对准 B03（按落位图判断：x≈61.27、plan y≈97.83 → 原始件 z≈−97.83，L 形 34.2×75.3，角 −78.5°）。"""
import json, math
from pathlib import Path
import numpy as np, trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
plt.rcParams['font.sans-serif']=['WenQuanYi Zen Hei','DejaVu Sans']; plt.rcParams['axes.unicode_minus']=False
HERE=Path(__file__).resolve().parent.parent; OUT=HERE/'out'
RAW=HERE/'图纸/glb/Martins Island楼间关系 (2).glb'
B={b['编号']:b for b in json.loads((OUT/'placement_final.json').read_text())['建筑']}['B03']
cx,cy=(float(x) for x in B['形心_局部']); ang=math.radians(float(B['外接矩形_m'][2]))
ca,sa=math.cos(ang),math.sin(ang)
sc=trimesh.load(RAW,force='scene')
print('raw',len(sc.geometry),'meshes',sum(len(g.faces) for g in sc.geometry.values()),'faces')
# 世界→B03局部
def to_local(p):
    x=p[0]; y=-p[2]
    return np.array([(x-cx)*ca+(y-cy)*sa, -(x-cx)*sa+(y-cy)*ca, p[1]])
def to_world(u,v,z):
    x=cx+u*ca-v*sa; y=cy+u*sa+v*ca
    return np.array([x,z,-y])   # 原始件世界 (x, height, z)
COL={'[Color M04]':(0.72,0.74,0.78),'[Color B03]':(0.94,0.48,0.28),'[Color E03]':(0.33,0.45,0.62),
     '[Color G03]':(0.80,0.82,0.85),'[Color J02]':(0.80,0.82,0.85),'[Color M03]':(0.78,0.80,0.83)}
tris=[]
for k,g in sc.geometry.items():
    V=np.asarray(g.vertices,float); F=np.asarray(g.faces)
    if len(F)==0: continue
    mat=getattr(getattr(g.visual,'material',None),'name','?') if g.visual else '?'
    col=np.array(COL.get(mat,(0.62,0.62,0.62)))
    tris.append((col,V[F]))   # 原始件世界 (x,height,z)
def render(name,eye_local,target_local,fov=55,W=720,H=500,light=(0.35,0.5,0.8)):
    eye=to_world(*eye_local); target=to_world(*target_local)
    f=target-eye; f/=np.linalg.norm(f); up=np.array([0,1,0])
    r=np.cross(f,up); r/=np.linalg.norm(r); u2=np.cross(r,f)
    depth=np.full((H,W),np.inf); img=np.ones((H,W,3)); light=np.array(light); light/=np.linalg.norm(light)
    ey=to_world(*eye_local)
    for col,T in tris:
        # 仅渲染 B03 周边（原地不切模型，只做视野裁剪）
        T=T[((np.abs(T[:,:,0]-cx)<50)&(T[:,:,2]>-125)&(T[:,:,2]<-55)).all(axis=1)]
        for t in T:
            P=t-ey
            cam=np.column_stack([P@r,P@u2,P@f])
            if np.all(cam[:,2]<=0.05): continue
            sx=(cam[:,0]/(cam[:,2]*math.tan(math.radians(fov/2))*W/H))*W/2+W/2
            sy=-cam[:,1]/(cam[:,2]*math.tan(math.radians(fov/2)))*H/2+H/2
            zv=cam[:,2]
            x0,x1=int(max(0,np.floor(sx.min()))),int(min(W-1,np.ceil(sx.max())))
            y0,y1=int(max(0,np.floor(sy.min()))),int(min(H-1,np.ceil(sy.max())))
            if x1<=x0 or y1<=y0: continue
            X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
            d=(sx[1]-sx[0])*(sy[2]-sy[0])-(sx[2]-sx[0])*(sy[1]-sy[0])
            if abs(d)<1e-12: continue
            w0=((sx[1]-X)*(sy[2]-Y)-(sx[2]-X)*(sy[1]-Y))/d
            w1=((sx[2]-X)*(sy[0]-Y)-(sx[0]-X)*(sy[2]-Y))/d; w2=1-w0-w1
            ins=(w0>=-1e-9)&(w1>=-1e-9)&(w2>=-1e-9)
            if not ins.any(): continue
            Z=w0*zv[0]+w1*zv[1]+w2*zv[2]
            upd=ins&(Z<depth[y0:y1+1,x0:x1+1])
            n=np.cross(t[1]-t[0],t[2]-t[0]); ln=np.linalg.norm(n)
            shade=0.62+0.38*abs((n/ln)@light) if ln>1e-9 else 0.72
            depth[y0:y1+1,x0:x1+1]=np.where(upd,Z,depth[y0:y1+1,x0:x1+1])
            img[y0:y1+1,x0:x1+1][upd]=np.clip(col*shade,0,1)
    fig,ax=plt.subplots(figsize=(11,7.6),dpi=120)
    ax.imshow(img,origin='upper'); ax.axis('off')
    ax.set_title(f"原始件 Martins Island楼间关系 (2) · B03 {name}（未切模型，整场景透视）",fontsize=10,loc='left')
    fig.tight_layout(); p=OUT/'立面图'/f'原始件B03_{name}.png'; fig.savefig(p); plt.close(fig); print('→',p)
V=[('外_北立面',(-32,0,3.2),(-7.5,0,1.6)),('外_南立面',(26,0,3.2),(-0.3,0,1.6)),
   ('外_西立面',(9.5,-64,3.2),(9.5,-29.5,1.6)),('外_东立面',(-4,80,3.2),(-4,45.7,1.6)),
   ('外_东内立面',(-4,14,3.2),(-4,-23.4,1.6)),('外_南内立面',(60,-26.5,3.2),(26.5,-26.5,1.6)),
   ('内_长条向南',(-4,-18,1.55),(-4,42,1.55)),('内_长条向北',(-4,42,1.55),(-4,-18,1.55)),
   ('内_南翼向东',(-6.5,-26.5,1.55),(24,-26.5,1.55)),('内_南翼向西',(24,-26.5,1.55),(-6.5,-26.5,1.55))]
for n,e,t in V: render(n,e,t)
