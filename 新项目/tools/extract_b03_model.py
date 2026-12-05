#!/usr/bin/env python3
"""从对齐模型 B03 组提取墙板/柱/梁/板/屋面/窗的模型依据。"""
import json, math
from pathlib import Path
import numpy as np, trimesh, collections
HERE=Path(__file__).resolve().parent.parent; OUT=HERE/'out'
B={b['编号']:b for b in json.loads((OUT/'placement_final.json').read_text())['建筑']}['B03']
L,W,ang=(float(x) for x in B['外接矩形_m']); cx,cy=(float(x) for x in B['形心_局部'])
ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
C=np.array(B['轮廓_局部'],float)
cont=np.column_stack([(C[:,0]-cx)*ca+(C[:,1]-cy)*sa, -(C[:,0]-cx)*sa+(C[:,1]-cy)*ca])
sc=trimesh.load(OUT/'model_aligned_mat.glb',force='scene')
G={}
for name in sc.geometry:
    if name.startswith('B03_'):
        G[name.split('[')[-1].rstrip(']').split()[-1]]=sc.geometry[name]
def plan(v): return np.column_stack([(v[:,0]-cx)*ca+(-v[:,2]-cy)*sa, -(v[:,0]-cx)*sa+(-v[:,2]-cy)*ca])
def comps(m):
    m.merge_vertices()
    return trimesh.graph.connected_components(m.face_adjacency, nodes=np.arange(len(m.faces)))
def edge_geom(i):
    p,q=cont[i],cont[(i+1)%6]; d=q-p; ln=float(np.linalg.norm(d)); u=d/ln
    return p,u,ln
def along_dist(p,u,pts):
    return (pts-p)@u
res={}
# walls: vertical edges of M04 -> panel joints
m=G['M04']; m.merge_vertices(); V=plan(m.vertices); ed=m.edges_unique
z=m.vertices[:,1]
joints=[]
for a,b in ed:
    if abs(z[a]-z[b])>2.5:
        mix=(V[a]+V[b])/2
        joints.append((mix[0],mix[1]))
joints=np.array(joints)
J=np.unique(np.round(joints,2),axis=0)
res['墙竖缝数']=len(J)
# columns: connected comps of B03 group
mc=G['B03']; cs=comps(mc); cols=[]
for c in cs:
    vv=mc.vertices[np.unique(mc.faces[c].ravel())]; pp=plan(vv)
    cols.append({'u':float(pp[:,0].mean()),'v':float(pp[:,1].mean()),
                 'su':float(float(np.ptp(pp[:,0]))),'sv':float(float(np.ptp(pp[:,1]))),'z':[float(vv[:,1].min()),float(vv[:,1].max())]})
res['柱']=cols
res['柱数']=len(cols)
# beams E03 comps
mb=G['E03']; bs=comps(mb); beams=[]
for c in bs:
    vv=mb.vertices[np.unique(mb.faces[c].ravel())]; pp=plan(vv)
    beams.append({'u':float(pp[:,0].mean()),'v':float(pp[:,1].mean()),
                  'du':float(float(np.ptp(pp[:,0]))),'dv':float(float(np.ptp(pp[:,1]))),'z':[float(vv[:,1].min()),float(vv[:,1].max())]})
res['梁']=beams; res['梁数']=len(beams)
# wall top / thickness
res['墙顶']=float(m.vertices[:,1].max()); res['墙底']=float(m.vertices[:,1].min())
# per-edge panel joints and thickness
from shapely.geometry import Polygon, Point
poly=Polygon(cont)
EDGES=[('北',0),('西',1),('南内',2),('东内',3),('南',4),('东',5)]
per={}
for label,i in EDGES:
    p,u,ln=edge_geom(i); n=np.array([-u[1],u[0]])
    if not poly.contains(Point(*(p+np.array([u[0],u[1]])*0.5+n*0.3))): n=-n
    # joints on this edge: within 0.15 of line, between endpoints
    js=[]
    for x,y in J:
        pt=np.array([x,y]); t=float((pt-p)@u); perp=float((pt-p)@n)
        if -0.5<=t<=ln+0.5 and abs(perp)<0.4: js.append(round(t,3))
    js=sorted(set(js)); per[label]={'长':round(ln,2),'缝':js,'板数':max(0,len(js)-1)}
    # thickness: M04 vertices within 0.5 of line at z 0.5..2.5
    pts=[]
    for v in m.vertices:
        if 0.4<v[1]<2.6:
            pt=plan(np.array([[v[0],v[1],v[2]]]))[0]
            t=float((pt-p)@u); perp=float((pt-p)@n)
            if 0.3<t<ln-0.3 and abs(perp)<0.5: pts.append(perp)
    if len(pts)>4: per[label]['厚']=[round(max(pts)-min(pts),3)]
res['按边']=per
G03=G['G03']; J02=G['J02']
res['地面']=[float(G03.vertices[:,1].min()),float(G03.vertices[:,1].max())]
res['屋面']=[float(J02.vertices[:,1].min()),float(J02.vertices[:,1].max())]
res['G03面积']=float(trimesh.Trimesh(G03.vertices,G03.faces).area) if False else None
(OUT/'B03_模型提取.json').write_text(json.dumps(res,ensure_ascii=False,indent=1),encoding='utf-8')
print('柱',res['柱数'],'梁',res['梁数'],'墙顶',res['墙顶'],'墙竖缝',res['墙竖缝数'],'地面',res['地面'],'屋面',res['屋面'])
for k,v in per.items(): print(k,v)
