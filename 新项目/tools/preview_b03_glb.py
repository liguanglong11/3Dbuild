#!/usr/bin/env python3
"""B03 GLB 六立面 + 建筑内部 z-buffer 预览（模型版/数据版都可用）。"""
import argparse, json, math
from pathlib import Path
import numpy as np, trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
HERE=Path(__file__).resolve().parent.parent
RGB={"墙":(0.78,0.80,0.83),"柱":(0.94,0.48,0.28),"梁":(0.33,0.45,0.62),
     "窗":(0.55,0.78,0.92),"门":(0.88,0.62,0.30),"楼板":(0.80,0.82,0.85)}
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--outdir',default=str(HERE/'out'))
    ap.add_argument('--glb',default='B03_建筑.glb')
    ap.add_argument('--tag',default='数据版')
    ap.add_argument('--cx',type=float,default=None)
    ap.add_argument('--cy',type=float,default=None)
    ap.add_argument('--scale',type=float,default=1.0)
    args=ap.parse_args(); out=Path(args.outdir)
    plt.rcParams['font.sans-serif']=['WenQuanYi Zen Hei','DejaVu Sans']; plt.rcParams['axes.unicode_minus']=False
    B={b['编号']:b for b in json.loads((out/'placement_final.json').read_text(encoding='utf-8'))['建筑']}['B03']
    cx,cy=(float(x) for x in B['形心_局部']); a=math.radians(float(B['外接矩形_m'][2])); ca,sa=math.cos(a),math.sin(a)
    if args.cx is not None: cx=args.cx
    if args.cy is not None: cy=args.cy
    sc=trimesh.load(out/args.glb,force='scene')
    tris=[]
    for name,g in sc.geometry.items():
        mat=getattr(getattr(g.visual,'material',None),'name','墙') if g.visual else '墙'
        mat={'[Color M04]':'墙','[Color B03]':'柱','[Color E03]':'梁','[Color G03]':'楼板','[Color J02]':'楼板'}.get(mat,mat)
        V=np.asarray(g.vertices,float)
        u=(V[:,0]-cx)*ca+(-V[:,2]-cy)*sa; v=-(V[:,0]-cx)*sa+(-V[:,2]-cy)*ca; z=V[:,1]
        tris.append((mat,np.column_stack([u,z,v])[np.asarray(g.faces)]))
    def render(name,title,x0,x1,z0,z1,sx,sd,res=0.04):
        xs=np.arange(x0,x1,res); zs=np.arange(z0,z1,res)
        depth=np.full((len(zs),len(xs)),np.inf); img=np.ones((len(zs),len(xs),3))
        for mat,T in tris:
            col=np.array(RGB.get(mat,(.6,.6,.6)))
            for t in T:
                uu,zz,vv=t[:,0],t[:,1],t[:,2]
                X=sx(uu,vv); D=sd(uu,vv)
                i0=max(0,int((X.min()-x0)/res)); i1=min(len(xs),int((X.max()-x0)/res)+2)
                j0=max(0,int((zz.min()-z0)/res)); j1=min(len(zs),int((zz.max()-z0)/res)+2)
                if i1<=i0 or j1<=j0: continue
                Xg,Zg=np.meshgrid(xs[i0:i1],zs[j0:j1])
                d0=(X[1]-X[0])*(zz[2]-zz[0])-(X[2]-X[0])*(zz[1]-zz[0])
                if abs(d0)<1e-12: continue
                w0=((X[1]-Xg)*(zz[2]-Zg)-(X[2]-Xg)*(zz[1]-Zg))/d0
                w1=((X[2]-Xg)*(zz[0]-Zg)-(X[0]-Xg)*(zz[2]-Zg))/d0; w2=1-w0-w1
                ins=(w0>=-1e-9)&(w1>=-1e-9)&(w2>=-1e-9)
                Dg=w0*D[0]+w1*D[1]+w2*D[2]
                upd=ins&(Dg<depth[j0:j1,i0:i1])
                depth[j0:j1,i0:i1]=np.where(upd,Dg,depth[j0:j1,i0:i1])
                img[j0:j1,i0:i1][upd]=col
        fig,ax=plt.subplots(figsize=(max(8,(x1-x0)*0.5),max(4,(z1-z0)*0.9)),dpi=120)
        ax.imshow(img,origin='lower',extent=[x0,x1,z0,z1],aspect='auto')
        ax.set_title(f"B03 {args.tag} · {title}",fontsize=10,loc='left')
        ax.set_xlabel('沿立面 / 水平 (m)'); ax.set_ylabel('标高 (m)')
        ax.grid(alpha=.15); fig.tight_layout()
        p=out/'立面图'/f'B03_{args.tag}_{name}.png'; fig.savefig(p); plt.close(fig)
        print('→',p)
    # 六立面（左=真实左向）
    render('北立面','北立面（从北看，左东右西）',-46,31,-0.3,3.6,lambda u,v:-v,lambda u,v:u)
    render('南立面','南立面（从南看，左西右东）',-24,47,-0.3,3.6,lambda u,v:v,lambda u,v:-u)
    render('西立面','西立面（从西看，左北右南）',-8,27,-0.3,3.6,lambda u,v:u,lambda u,v:v)
    render('东立面','东立面（从东看，左南右北）',-8,27,-0.3,3.6,lambda u,v:-u,lambda u,v:-v)
    render('东内立面','东内立面（从东看，左南右北）',-27,1,-0.3,3.6,lambda u,v:-u,lambda u,v:-v)
    render('南内立面','南内立面（从南看，左西右东）',-30,-22,-0.3,3.6,lambda u,v:v,lambda u,v:-u)
    # 内部：长条内部两向 + 南翼内部两向
    render('内部_长条向北','长条内部（向北看，左西右东）',-8,1,-0.3,3.4,lambda u,v:-u,lambda u,v:v)
    render('内部_长条向南','长条内部（向南看，左东右西）',-8,1,-0.3,3.4,lambda u,v:u,lambda u,v:-v)
    render('内部_南翼向东','南翼内部（向东看）',-30,-22,-0.3,3.4,lambda u,v:v,lambda u,v:-u)
    render('内部_南翼向西','南翼内部（向西看）',-30,-22,-0.3,3.4,lambda u,v:-v,lambda u,v:u)
if __name__=='__main__': main()
