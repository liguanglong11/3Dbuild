#!/usr/bin/env python3
"""按构件数据生成 B03 单栋 GLB（B02 build_b02_glb 的 L 形版）。
数据：placement_final.json / 构件清单_柱墙校正.json / 梁_柱网校正.csv / 门窗表_修.csv
输出：out/B03_建筑.glb（数据版），并打印局部 bbox 供外轮廓终检。
"""
import json, csv, math
from pathlib import Path
import numpy as np, trimesh
from shapely.geometry import Polygon, box
from trimesh.visual.material import PBRMaterial

HERE=Path(__file__).resolve().parent.parent; OUT=HERE/'out'
B={b['编号']:b for b in json.loads((OUT/'placement_final.json').read_text(encoding='utf-8'))['建筑']}['B03']
L,W,ang=(float(x) for x in B['外接矩形_m']); cx,cy=(float(x) for x in B['形心_局部'])
a=math.radians(ang); ca,sa=math.cos(a),math.sin(a)
U=np.array([ca,sa]); N=np.array([-sa,ca])
R=np.column_stack([np.array([ca,0,-sa]),np.array([0,1.0,0]),np.array([-sa,0,-ca])])
comp=json.loads((OUT/'构件清单_柱墙校正.json').read_text(encoding='utf-8'))['B03']
walls=comp['墙']; cols=comp['柱']; slabs=comp['楼板']
opens=[o for o in csv.DictReader((OUT/'门窗表_修.csv').open(encoding='utf-8-sig')) if o['建筑']=='B03']
beams=[b for b in csv.DictReader((OUT/'梁_柱网校正.csv').open(encoding='utf-8-sig')) if b['建筑']=='B03']

def plan_pt(u,v): return np.array([cx+u*ca-v*sa, cy+u*sa+v*ca])
def to_world(u,v,z):
    p=plan_pt(u,v); return np.array([p[0],z,-p[1]])
def mat(name,color,alpha=1.0,metallic=0.0,rough=0.7):
    return trimesh.visual.TextureVisuals(material=PBRMaterial(name=name,baseColorFactor=list(color)+[alpha],metallicFactor=metallic,roughnessFactor=rough))

# 立面 -> (沿轴, 固定轴, 外皮坐标, 内法向符号)
EDGE={'北':('v','u',-7.64,+1), '西':('u','v',-29.54,+1), '南内':('v','u',26.58,-1),
      '东内':('u','v',-23.40,-1), '南':('v','u',-0.32,-1), '东':('u','v',45.73,-1)}
M_WALL=mat('墙',[0.78,0.80,0.83]); M_COL=mat('柱',[0.94,0.48,0.28])
M_BEAM=mat('梁',[0.33,0.45,0.62],metallic=0.4,rough=0.5); M_SLAB=mat('楼板',[0.80,0.82,0.85])
M_GLASS=mat('窗',[0.55,0.78,0.92],alpha=0.45,rough=0.15)
M_DOOR=mat('门',[0.88,0.62,0.30],alpha=0.75)
scene=trimesh.Scene(); n_wall=0
for w in walls:
    ax, fx, outv, sgn = EDGE[w['立面']]
    s0,s1=sorted(float(x) for x in w['跨']); z0,z1=sorted(float(x) for x in w['标高_m'])
    th=float(w['厚_m'])
    outer=box(s0,z0,s1,z1)
    for o in opens:
        if o['墙编号']!=w['id'] and int(float(o.get('跨数',1)))<=1: continue
        os=float(o['沿立面位置_m']); ow=float(o['宽_m'])
        oz0,oz1=float(o['底标高_m']),float(o['顶标高_m'])
        hx0,hx1=max(s0,os-ow/2),min(s1,os+ow/2); hz0,hz1=max(z0,oz0),min(z1,oz1)
        if hx1-hx0>0.05 and hz1-hz0>0.05: outer=outer.difference(box(hx0,hz0,hx1,hz1))
    if not outer.is_valid: outer=outer.buffer(0)
    parts=list(outer.geoms) if outer.geom_type=='MultiPolygon' else ([outer] if outer.geom_type=='Polygon' else [])
    for poly in parts:
        if poly.is_empty or poly.area<1e-6: continue
        m=trimesh.creation.extrude_polygon(poly,th)
        # local (s,z,w) -> world: along axis + fixed axis(out + sgn*w)
        if ax=='v':
            cs=np.array([N[0],0,-N[1]])*1.0   # +v direction
            cw=np.array([U[0],0,-U[1]])*sgn   # ±u
            tr=to_world(outv,0.0,0.0)
        else:
            cs=np.array([U[0],0,-U[1]])*1.0   # +u
            cw=np.array([N[0],0,-N[1]])*sgn   # ±v
            tr=to_world(0.0,outv,0.0)
        M=np.eye(4); M[:3,0]=cs; M[:3,1]=np.array([0,1.0,0]); M[:3,2]=cw; M[:3,3]=tr
        m.apply_transform(M); m.visual=M_WALL
        scene.add_geometry(m,node_name=w['id'],geom_name=f"wall_{w['id']}"); n_wall+=1
for c in cols:
    ext=(float(c['截面_m'][0]),float(c['高_m']),float(c['截面_m'][1]))
    m=trimesh.creation.box(extents=ext)
    T=np.eye(4); T[:3,:3]=R; T[:3,3]=to_world(c['u'],c['v'],float(c['高_m'])/2)
    m.apply_transform(T); m.visual=M_COL; scene.add_geometry(m,node_name=c['id'],geom_name=f"col_{c['id']}")
for b in beams:
    Lb=float(b['长_m']); Bb=float(b['宽_m']); Hb=float(b['高_m']); zc=float(b['标高_z'])
    m=trimesh.creation.box(extents=(Lb,Hb,Bb))   # u, z, v
    T=np.eye(4); T[:3,:3]=R; T[:3,3]=to_world(float(b['中心_u']),float(b['中心_v']),zc)
    m.apply_transform(T); m.visual=M_BEAM; scene.add_geometry(m,node_name=b['编号'],geom_name=f"beam_{b['编号']}")
# slabs: data S1/S3, L contour
C=np.array(B['轮廓_局部'],float)
cont=np.column_stack([(C[:,0]-cx)*ca+(C[:,1]-cy)*sa, -(C[:,0]-cx)*sa+(C[:,1]-cy)*ca])
poly=Polygon(cont).buffer(0)
for i,s in enumerate(slabs):
    z0,z1=float(s['标高_m'][0]),float(s['标高_m'][1])
    m=trimesh.creation.extrude_polygon(poly,z1-z0)
    M=np.eye(4); M[:3,0]=np.array([U[0],0,-U[1]]); M[:3,1]=np.array([N[0],0,-N[1]]); M[:3,2]=np.array([0,1.0,0]); M[:3,3]=np.array([cx,z0,-cy])
    m.apply_transform(M); m.visual=M_SLAB; scene.add_geometry(m,node_name=f"slab_{i}",geom_name=f"slab_{i}")
for o in opens:
    ax, fx, outv, sgn = EDGE[o['立面']]
    s=float(o['沿立面位置_m']); w=float(o['宽_m']); h=float(o['高_m'])
    zz=(float(o['底标高_m'])+float(o['顶标高_m']))/2
    if ax=='v':
        u=outv+sgn*0.02; v=s; ext=(0.04,h,w)
        pos=to_world(u,v,zz)
    else:
        u=s; v=outv+sgn*0.02; ext=(w,h,0.04)
        pos=to_world(u,v,zz)
    m=trimesh.creation.box(extents=ext)
    T=np.eye(4); T[:3,:3]=R; T[:3,3]=pos
    m.apply_transform(T); m.visual=(M_DOOR if o['类型']=='门' else M_GLASS); scene.add_geometry(m,node_name=o['洞口编号'],geom_name=f"op_{o['洞口编号']}")
scene.export(OUT/'B03_建筑.glb')
V=np.vstack([np.asarray(g.vertices) for g in scene.geometry.values()])
loc=np.column_stack([(V[:,0]-cx)*ca+(-V[:,2]-cy)*sa, -(V[:,0]-cx)*sa+(-V[:,2]-cy)*ca])
print(f"→ out/B03_建筑.glb  墙{n_wall} 柱{len(cols)} 梁{len(beams)} 板{len(slabs)} 门窗{len(opens)} faces{sum(len(g.faces) for g in scene.geometry.values())}")
print('local bbox',np.round(loc.min(0),3),np.round(loc.max(0),3),'span',np.round(loc.max(0)-loc.min(0),3),'placement',L,W)
