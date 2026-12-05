#!/usr/bin/env python3
"""把楼板做成封闭实体 + 布尔挖洞，再与墙体壳体合并。

步骤：
  1. 从 model_aligned.glb 里剔除原有楼板面（水平面且落在板标高带内）
  2. 按构件清单为每层板生成**实体盒**（建筑轮廓 × 板厚）
  3. 对实体盒做三维布尔：减去「改造新增」的开洞
  4. 墙体壳体 + 实体楼板 → out/精细改造后_实体板.glb
"""
from __future__ import annotations
import json, math, argparse
from pathlib import Path
import numpy as np, trimesh

def load(p): return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}

def frame(ang):
    du=np.array([math.cos(ang),0,-math.sin(ang)]); dv=np.array([-math.sin(ang),0,-math.cos(ang)])
    return np.column_stack([du,np.array([0,1,0]),dv])

def place(center,ext,R):
    m=trimesh.creation.box(extents=ext); T=np.eye(4); T[:3,:3]=R; T[:3,3]=center; m.apply_transform(T); return m

def p3(cx,cy,ang,u,v,z):
    x=cx+u*math.cos(ang)-v*math.sin(ang); y=cy+u*math.sin(ang)+v*math.cos(ang)
    return np.array([x,z,-y])

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('outdir'); ap.add_argument('-o','--dest')
    a=ap.parse_args(); out=Path(a.outdir); dest=Path(a.dest) if a.dest else out
    m=trimesh.load(out/'model_aligned.glb',force='mesh')
    V=np.asarray(m.vertices,float); F=np.asarray(m.faces)
    n=np.cross(V[F][:,1]-V[F][:,0], V[F][:,2]-V[F][:,0])
    L=np.linalg.norm(n,axis=1,keepdims=True); L[L==0]=1; n=n/L
    cen=V[F].mean(1)
    comp=load(out/'构件清单_改造后.json'); plan=load(out/'placement_final.json')
    B={b['编号']:b for b in plan['建筑']}
    is_slab=np.zeros(len(F),bool); parts=[]; holes=0
    for code,c in comp.items():
        b=B.get(code)
        if not b: continue
        Lb,Wb=b['外接矩形_m'][0],b['外接矩形_m'][1]; cx,cy=b['形心_局部']
        ang=math.radians(b['外接矩形_m'][2]); R=frame(ang)
        ca,sa=math.cos(ang),math.sin(ang)
        du=(cen[:,0]-cx)*ca+(-cen[:,2]-cy)*sa; dv=-(cen[:,0]-cx)*sa+(-cen[:,2]-cy)*ca
        inb=(np.abs(du)<=Lb/2+1)&(np.abs(dv)<=Wb/2+1)
        for s in c['楼板']:
            z0=s['标高_m'][0]; z1=z0+s['厚_m']
            band=(cen[:,1]>=z0-0.06)&(cen[:,1]<=z1+0.06)
            is_slab |= inb&band&(np.abs(n[:,1])>0.85)
            body=place(p3(cx,cy,ang,0,0,(z0+z1)/2),(Lb,abs(z1-z0),Wb),R)
            cuts=[]
            for h in s.get('开洞',[]):
                hw,hh=float(h.get('宽_m') or 0),float(h.get('高_m') or 0)
                if hw<=0 or hh<=0: continue
                hu=h.get('位置_u'); hv=h.get('位置_v')
                hu=0.0 if hu is None else float(hu); hv=0.0 if hv is None else float(hv)
                cuts.append(place(p3(cx,cy,ang,hu,hv,(z0+z1)/2),(hw,abs(z1-z0)+0.3,hh),R)); holes+=1
            if cuts:
                try: body=trimesh.boolean.difference([body]+cuts)
                except Exception: pass
            parts.append(body)
    keep=~is_slab
    Vk=V; Fk=F[keep]; used=np.unique(Fk.ravel()); rm=-np.ones(len(Vk),int); rm[used]=np.arange(len(used))
    shell=trimesh.Trimesh(vertices=Vk[used],faces=rm[Fk],process=False)
    scene=trimesh.Scene(); scene.add_geometry(shell,node_name='walls',geom_name='walls')
    for i,p in enumerate(parts):
        if p is not None and not p.is_empty: scene.add_geometry(p,node_name=f'slab{i}',geom_name=f'slab{i}')
    glb=dest/'精细改造后_实体板.glb'; scene.export(glb)
    print(f'剔除原楼板面 {int(is_slab.sum())} 个 / 实体板 {len(parts)} 块 / 板洞 {holes} 个')
    print(f'→ {glb}')

if __name__=='__main__': main()
