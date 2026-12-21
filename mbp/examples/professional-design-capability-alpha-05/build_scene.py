#!/usr/bin/env python3
"""Alpha05 Blender scene builder for EMBER & TIDE (synthetic study).
Usage: Blender -b --python build_scene.py -- design.json OUTDIR
Creates .blend + .glb, then renders via render_views.py."""
import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
D=json.loads(Path(args[0]).read_text()); OUT=Path(args[1]); OUT.mkdir(parents=True,exist_ok=True)
Z=D["zones"]; S=D["shell"]; L,DD,H=S["L"],S["D"],S["H"]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in c)
M={}
def mat(name,hexc,rough=.6,metal=0.0,trans=0.0,emit=0.0):
    m=bpy.data.materials.new(name); m.use_nodes=True; p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*srgb(hexc),1); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    if trans and 'Transmission Weight' in p.inputs: p.inputs['Transmission Weight'].default_value=trans
    if emit: p.inputs['Emission Color'].default_value=(*srgb(hexc),1); p.inputs['Emission Strength'].default_value=emit
    M[name]=m; return m
mat('floor_guest','#4c4f4d',.42); mat('floor_boh','#7d8482',.5); mat('floor_oak','#9a6c43',.5)
mat('wall_guest','#e8e2d3',.85); mat('wall_boh','#cfd6d2',.6); mat('ceiling','#efe9dc',.9)
mat('oak','#a8733f',.5); mat('oak_dark','#5a3f2a',.55); mat('charred','#2c2623',.7); mat('stone','#d6d0c2',.35)
mat('steel','#2e3234',.35,0.9); mat('tile','#b9c2bd',.3); mat('fabric','#8c5a3c',.9); mat('fabric2','#3f5a55',.9)
mat('glass','#bcd7e2',.08,0,0.92); mat('paper','#efe7d6',.8); mat('brass','#b08d59',.3,1.0); mat('plant','#4f7450',.8); mat('pot','#8b5a3c',.8)
mat('led','#ffd9a0',.4,0,0,6.0)
def box(name,x0,y0,x1,y1,z0,z1,m,bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); o=bpy.context.object; o.name=name
    o.dimensions=(max(0.001,x1-x0),max(0.001,y1-y0),max(0.001,z1-z0)); bpy.ops.object.transform_apply(scale=True)
    if bevel: b=o.modifiers.new('bev','BEVEL'); b.width=bevel; b.segments=2
    o.data.materials.append(M[m]); return o
def cyl(name,x,y,r,z0,z1,m,verts=28):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=z1-z0,location=(x,y,(z0+z1)/2)); o=bpy.context.object; o.name=name
    o.data.materials.append(M[m]); bpy.ops.object.shade_smooth(); return o
def sph(name,x,y,z,r,m,sc=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=r,location=(x,y,z)); o=bpy.context.object; o.name=name; o.scale=sc
    bpy.ops.object.transform_apply(scale=True); o.data.materials.append(M[m]); bpy.ops.object.shade_smooth(); return o
def light(name,x,y,z,power,color=(1,.72,.45),size=.12,kind='POINT'):
    l=bpy.data.lights.new(name,kind); l.energy=power; l.color=color
    if kind=='POINT': l.shadow_soft_size=size
    else: l.shape='RECTANGLE'; l.size=size; l.size_y=size*0.25
    o=bpy.data.objects.new(name,l); bpy.context.collection.objects.link(o); o.location=(x,y,z); return o
# floors
box('floor.guest',0,0,L,DD,-0.05,0,'floor_guest')
box('floor.oak',9.5,9.75,28,15,0.0,0.012,'floor_oak')
for k,z in Z.items():
    if z["kind"]=="boh" or z["program"] in ("circulation","obstacle","assumption"):
        r=z["rect"]; box(f'floor.{k}',r[0],r[1],r[2],r[3],0.0,0.008,'floor_boh')
# ceiling: guest at 3.2, boh open
box('ceiling.guest',0,9.75,L,15,3.2,3.3,'ceiling')
box('ceiling.boh',0,0,L,9.75,H,H+0.1,'ceiling')
# shell walls
box('wall.north',-0.2,DD,L+0.2,DD+0.2,0,H,'wall_guest')
box('wall.south',-0.2,-0.2,L+0.2,0,0,H,'wall_guest')
box('wall.west',-0.2,0,0,DD,0,H,'wall_guest')
# east glazing with mullions
box('glass.east',L,0,L+0.03,DD,0,H,'glass')
for i in range(7):
    y=min(DD-0.05,i*2.5); box(f'mullion.{i}',L-0.03,y-0.03,L+0.06,y+0.03,0,H,'steel')
# columns and shaft
for i,(cx,cy) in enumerate(S["columns"]): box(f'column.{i}',cx-0.25,cy-0.25,cx+0.25,cy+0.25,0,H,'wall_guest')
box('shaft',0,0,1.5,1.5,0,H,'wall_boh')
# partitions from zone adjacency minus openings
keys=list(Z)
def edges(a,b):
    ra,rb=Z[a]["rect"],Z[b]["rect"]; ex0=max(ra[0],rb[0]); ex1=min(ra[2],rb[2]); ey0=max(ra[1],rb[1]); ey1=min(ra[3],rb[3])
    if abs(ra[2]-rb[0])<1e-6 or abs(ra[0]-rb[2])<1e-6:
        x=ra[2] if abs(ra[2]-rb[0])<1e-6 else ra[0]
        if ey1-ey0>1e-6: return ('v',x,ey0,ey1)
    if abs(ra[3]-rb[1])<1e-6 or abs(ra[1]-rb[3])<1e-6:
        y=ra[3] if abs(ra[3]-rb[1])<1e-6 else ra[1]
        if ex1-ex0>1e-6: return ('h',y,ex0,ex1)
    return None
n=0
for i,a in enumerate(keys):
    for b in keys[i+1:]:
        e=edges(a,b)
        if not e: continue
        kind,pos,lo,hi=e; segs=[(lo,hi)]
        for o in D["openings"]:
            if set(o["connects"])!={a,b}: continue
            ox0,oy0,ox1,oy1=o["segment"]
            if kind=='v' and abs(ox0-ox1)<1e-6 and abs(ox0-pos)<1e-6:
                l2,h2=sorted([oy0,oy1]); segs=[(s0,min(s1,l2)) for s0,s1 in segs if s0<l2]+[(max(s0,h2),s1) for s0,s1 in segs if s1>h2]
            if kind=='h' and abs(oy0-oy1)<1e-6 and abs(oy0-pos)<1e-6:
                l2,h2=sorted([ox0,ox1]); segs=[(s0,min(s1,l2)) for s0,s1 in segs if s0<l2]+[(max(s0,h2),s1) for s0,s1 in segs if s1>h2]
        gu=Z[a]["kind"]=="guest" or Z[b]["kind"]=="guest"
        th=0.2 if (Z[a]["kind"]=="guest")!=(Z[b]["kind"]=="guest") else 0.12
        hgt=3.2 if gu else H
        for s0,s1 in segs:
            if s1-s0<0.05: continue
            if kind=='v': box(f'wall.{a}.{b}.{n}',pos-th/2,s0,pos+th/2,s1,0,hgt,'wall_guest' if gu else 'wall_boh')
            else: box(f'wall.{a}.{b}.{n}',s0,pos-th/2,s1,pos+th/2,0,hgt,'wall_guest' if gu else 'wall_boh')
            n+=1
# furniture
def chair(x,y,rot=0,m='fabric'):
    c,s=math.cos(rot),math.sin(rot)
    def tr(dx,dy): return (x+c*dx-s*dy, y+s*dx+c*dy)
    p=tr(0,0); box(f'chair.seat.{x:.1f}.{y:.1f}',p[0]-0.23,p[1]-0.23,p[0]+0.23,p[1]+0.23,0.42,0.50,m,0.02)
    q=tr(0,0.2); box(f'chair.back.{x:.1f}.{y:.1f}',q[0]-0.23,q[1]-0.04,q[0]+0.23,q[1]+0.04,0.50,0.85,m,0.02)
    for dx,dy in [(-0.19,-0.19),(0.19,-0.19),(-0.19,0.19),(0.19,0.19)]:
        r=tr(dx,dy); box(f'chair.leg.{x:.1f}.{y:.1f}.{dx}{dy}',r[0]-0.02,r[1]-0.02,r[0]+0.02,r[1]+0.02,0,0.42,'oak_dark')
for zone,cfg in D["seating"].items():
    for (x,y,seats,kind) in cfg["tables"]:
        if kind in ("square","two"):
            w=0.45; d=0.45 if kind=="square" else 0.30
            box(f'table.{x:.1f}.{y:.1f}',x-w,y-d,x+w,y+d,0.71,0.75,'oak',0.01)
            box(f'table.leg.{x:.1f}.{y:.1f}',x-0.04,y-0.04,x+0.04,y+0.04,0,0.71,'oak_dark')
            if kind=="square":
                for a in range(4): chair(x+0.62*math.cos(a*math.pi/2),y+0.62*math.sin(a*math.pi/2),-a*math.pi/2+math.pi/2)
            else:
                chair(x,y+0.55,math.pi); chair(x,y-0.55,0)
        elif kind=="long":
            box('table.long',x-2.1,y-0.55,x+2.1,y+0.55,0.71,0.75,'oak',0.01)
            box('table.long.leg1',x-1.8,y-0.05,x-1.7,y+0.05,0,0.71,'oak_dark'); box('table.long.leg2',x+1.7,y-0.05,x+1.8,y+0.05,0,0.71,'oak_dark')
            for i in range(6): chair(x-1.75+i*0.7,y+0.85,math.pi); chair(x-1.75+i*0.7,y-0.85,0)
        elif kind=="stool":
            cyl(f'stool.seat.{x:.1f}',x,y,0.19,0.70,0.75,'fabric2'); cyl(f'stool.leg.{x:.1f}',x,y,0.03,0,0.70,'steel')
# counters
box('bar.back',0.6,9.95,9.2,10.35,0,2.2,'charred'); box('bar.counter',0.6,10.55,9.2,11.15,0,1.05,'oak_dark')
box('bar.top',0.55,10.5,9.25,11.2,1.05,1.09,'stone',0.01)
box('pass.counter',5.0,6.6,16.8,7.5,0,0.90,'tile'); box('pass.top',5.0,6.55,16.8,7.55,0.90,0.94,'steel')
box('pass.plating',5.0,7.5,16.8,8.5,0,0.90,'oak_dark'); box('pass.plating.top',5.0,7.45,16.8,8.55,0.90,0.94,'stone')
box('kitchen.hotline',5.9,4.9,14.2,5.25,0,0.90,'steel')
for x in [6.5,9.0,11.5,14.0]: box(f'kitchen.bench.{x}',x-1.0,0.4,x+1.0,1.15,0,0.90,'steel')
box('dish.hood',18.4,0.3,20.5,1.1,0,1.5,'steel'); box('storage.cold',14.8,0.2,17.2,2.2,0,2.2,'tile')
box('host.desk',5.4,13.2,7.0,13.8,0,1.10,'oak',0.02); box('host.desk.top',5.35,13.15,7.05,13.85,1.10,1.14,'stone')
box('lounge.sofa',0.4,12.7,2.6,13.6,0,0.42,'fabric2',0.03); box('lounge.sofa.back',0.4,12.6,2.6,12.8,0.42,0.85,'fabric2',0.03)
box('lounge.table',2.9,13.0,3.8,13.6,0,0.40,'oak',0.02)
box('wc.accessible',0.3,5.6,2.5,7.6,0,0.05,'tile')
# plants
for i,(x,y) in enumerate([(4.2,14.4),(8.9,9.9),(27.2,14.4),(27.3,10.2),(9.9,14.5)]):
    cyl(f'pot.{i}',x,y,0.22,0,0.45,'pot'); cyl(f'stem.{i}',x,y,0.03,0.45,1.5,'oak_dark')
    for j in range(7):
        a=2*math.pi*j/7; sph(f'leaf.{i}.{j}',x+0.38*math.cos(a),y+0.38*math.sin(a),1.7+0.2*math.sin(j),0.22,'plant',(0.4,1.3,0.18))
# pendants + lights
for zone,cfg in D["seating"].items():
    for (x,y,seats,kind) in cfg["tables"]:
        if kind=="stool": continue
        cyl(f'pend.cord.{x:.1f}.{y:.1f}',x,y,0.008,1.75,3.2,'steel',8)
        sph(f'pend.shade.{x:.1f}.{y:.1f}',x,y,1.62,0.17,'paper',(1,1,0.8))
        pass  # emissive shade only; area lights carry the illumination
for i in range(2): light(f'pass.light.{i}',7.5+i*6.0,7.05,2.6,260,color=(1,.93,.85),size=3.0,kind='AREA')
for i in range(2): light(f'kitchen.light.{i}',7.5+i*5.0,2.6,3.0,300,color=(1,.95,.9),size=3.0,kind='AREA')
light('wc.light',2.2,7.5,3.0,120,color=(1,.9,.8),size=2.0,kind='AREA')
light('bar.light',4.8,10.85,2.6,320,color=(1,.72,.45),size=6.0,kind='AREA')
light('entry.light',6.9,13.6,2.6,60,color=(1,.74,.48),size=0.3)
light('lounge.light',2.2,13.4,2.4,40,color=(1,.74,.48),size=0.3)
light('corridor.light',10.0,5.9,3.0,70,color=(1,.93,.85),size=1.0,kind='AREA')
light('dining.fill',18.5,12.4,3.0,700,color=(1,.78,.55),size=8.0,kind='AREA')
light('sun',0,0,0,0) if False else None
# world
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=True
sc.cycles.max_bounces=3; sc.cycles.transmission_bounces=3; sc.render.resolution_x=1400; sc.render.resolution_y=900
sc.world=bpy.data.worlds.new('W'); sc.world.use_nodes=True; bg=sc.world.node_tree.nodes.get('Background'); bg.inputs['Color'].default_value=(0.75,0.82,0.9,1); bg.inputs['Strength'].default_value=0.6
try: sc.view_settings.look='AgX - Medium High Contrast'
except Exception: pass
def cam(name,loc,tgt,lens=24):
    d=bpy.data.cameras.new(name); d.lens=lens; o=bpy.data.objects.new(name,d); sc.collection.objects.link(o)
    o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
cam('cam.entry',(6.6,14.4,1.62),(14.0,11.5,1.25),22)
cam('cam.dining',(10.5,10.4,1.62),(24.0,12.6,1.2),22)
cam('cam.bar',(9.2,12.2,1.60),(2.0,10.6,1.15),24)
cam('cam.pass',(14.5,10.2,1.65),(11.0,7.0,1.05),26)
cam('cam.private',(22.6,9.3,1.60),(25.6,7.6,1.10),22)
cam('cam.axon',(30.0,-9.0,16.0),(14.0,7.5,0.6),28)
sc.camera=bpy.data.objects['cam.entry']
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ember-tide.blend'))
try: bpy.ops.export_scene.gltf(filepath=str(OUT/'ember-tide.glb'),export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)
except Exception as e: print('glb error',e)
print('SCENE_OK objects',len(bpy.data.objects))
