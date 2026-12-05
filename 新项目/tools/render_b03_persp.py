#!/usr/bin/env python3
"""B03 原始版 GLB 的透视截图：6 个室外视角 + 4 个室内视角（真透视，非正交立面）。"""
import json, math, sys
from pathlib import Path
import numpy as np, trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
plt.rcParams['font.sans-serif']=['WenQuanYi Zen Hei','DejaVu Sans']
plt.rcParams['axes.unicode_minus']=False
HERE=Path(__file__).resolve().parent.parent; OUT=HERE/'out'
B={b['编号']:b for b in json.loads((OUT/'placement_final.json').read_text())['建筑']}['B03']
cx,cy=(float(x) for x in B['形心_局部']); a=math.radians(float(B['外接矩形_m'][2])); ca,sa=math.cos(a),math.sin(a)
glb=sys.argv[1] if len(sys.argv)>1 else 'B03_建筑_原始版.glb'
tag=sys.argv[2] if len(sys.argv)>2 else '原始版'
# 原始版在原始件坐标：先把它转回落位局部（原始版 = 派生/0.9959 + 偏移）
RAW_OFF=(-0.69,0.31); SCALE=0.9959
sc=trimesh.load(OUT/glb,force='scene')
RGB={'墙':(0.78,0.80,0.83),'柱':(0.94,0.48,0.28),'梁':(0.33,0.45,0.62),'楼板':(0.80,0.82,0.85)}
tris=[]
for name,g in sc.geometry.items():
    V=np.asarray(g.vertices,float); F=np.asarray(g.faces)
    if '原始版' in tag:
        plan=np.column_stack([V[:,0], -V[:,2]])
        u=((plan[:,0]-cx-RAW_OFF[0])*SCALE)*ca + ((plan[:,1]-cy-RAW_OFF[1])*SCALE)*sa
        v=-((plan[:,0]-cx-RAW_OFF[0])*SCALE)*sa + ((plan[:,1]-cy-RAW_OFF[1])*SCALE)*ca
    else:
        plan=np.column_stack([V[:,0], -V[:,2]])
        u=(plan[:,0]-cx)*ca+(plan[:,1]-cy)*sa; v=-(plan[:,0]-cx)*sa+(plan[:,1]-cy)*ca
    z=V[:,1]
    mat=getattr(getattr(g.visual,'material',None),'name','墙') if g.visual else '墙'
    tris.append((mat,np.column_stack([u,v,z])[F]))
def render(name,eye,target,fov=52,up=(0,0,1),W=1100,H=760):
    eye=np.array(eye,float); target=np.array(target,float); up=np.array(up,float)
    f=target-eye; f/=np.linalg.norm(f)
    r=np.cross(f,up); r/=np.linalg.norm(r)
    u2=np.cross(r,f)
    depth=np.full((H,W),np.inf); img=np.ones((H,W,3))
    light=np.array([0.3,0.4,0.86]); light/=np.linalg.norm(light)
    for mat,T in tris:
        col=np.array(RGB.get(mat,(.6,.6,.6)))
        for t in T:
            P=t-eye
            cam=np.column_stack([P@r,P@u2,P@f])  # x right,y up,z forward
            if np.all(cam[:,2]<=0.05): continue
            cam=cam[np.argsort(cam[:,2])]
            sx=(cam[:,0]/(cam[:,2]*math.tan(math.radians(fov/2))*W/H))*W/2 + W/2
            sy=-cam[:,1]/(cam[:,2]*math.tan(math.radians(fov/2)))*H/2 + H/2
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
            shade=0.62+0.38*abs((n/ln)@light) if ln>1e-9 else 0.75
            depth[y0:y1+1,x0:x1+1]=np.where(upd,Z,depth[y0:y1+1,x0:x1+1])
            img[y0:y1+1,x0:x1+1][upd]=np.clip(col*shade,0,1)
    fig,ax=plt.subplots(figsize=(11,7.6),dpi=120)
    ax.imshow(img,origin='upper'); ax.axis('off')
    ax.set_title(f"B03 {tag} · {name}（透视）",fontsize=11,loc='left')
    fig.tight_layout()
    p=OUT/'立面图'/f'B03_{tag}_{name}.png'; fig.savefig(p); plt.close(fig); print('→',p)
views=[
 ('外_北立面',(-30,0,3.2),(-7.5,0,1.6)),
 ('外_南立面',(24,0,3.2),(-0.3,0,1.6)),
 ('外_西立面',(9.5,-62,3.2),(9.5,-29.5,1.6)),
 ('外_东立面',(-4,78,3.2),(-4,45.7,1.6)),
 ('外_东内立面',(-4,12,3.2),(-4,-23.4,1.6)),
 ('外_南内立面',(58,-26.5,3.2),(26.5,-26.5,1.6)),
 ('内_长条向南',(-4,-18,1.55),(-4,42,1.55)),
 ('内_长条向北',(-4,42,1.55),(-4,-18,1.55)),
 ('内_南翼向东',(-6.5,-26.5,1.55),(24,-26.5,1.55)),
 ('内_南翼向西',(24,-26.5,1.55),(-6.5,-26.5,1.55)),
]
for n,e,t in views: render(n,e,t)
