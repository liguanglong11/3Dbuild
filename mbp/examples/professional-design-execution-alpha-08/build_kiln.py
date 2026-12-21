#!/usr/bin/env python3
"""Alpha08 Blender builder for KILN & CO. Usage: Blender -b --python build_kiln.py -- design.json OUTDIR"""
import bpy,sys,json,math,random
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]; D=json.loads(Path(args[0]).read_text()); OUT=Path(args[1]); OUT.mkdir(parents=True,exist_ok=True)
Z=D["zones"]; S=D["shell"]; L,DD,H=S["L"],S["D"],S["H"]; R=random.Random(5)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in c)
M={}
def mat(n,hexc,rough=.6,metal=0.0,trans=0.0,emit=0.0,bump=0.0):
    m=bpy.data.materials.new(n); m.use_nodes=True; p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*srgb(hexc),1); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    if trans and 'Transmission Weight' in p.inputs: p.inputs['Transmission Weight'].default_value=trans
    if emit: p.inputs['Emission Color'].default_value=(*srgb(hexc),1); p.inputs['Emission Strength'].default_value=emit
    if bump:
        nt=m.node_tree; t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=40; b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump
        nt.links.new(t.outputs['Fac'],b.inputs['Height']); nt.links.new(b.outputs['Normal'],p.inputs['Normal'])
    M[n]=m; return m
mat('concrete','#8d8f8c',.35,bump=.06); mat('concrete_wet','#7a7d7c',.45,bump=.08); mat('plaster','#ebe6da',.9,bump=.03)
mat('fireboard','#d9d2c4',.85); mat('ply','#c9a877',.55,bump=.05); mat('oak','#a8733f',.45,bump=.06); mat('steel','#2e3234',.35,.9)
mat('glaze_white','#efe9dc',.2); mat('glaze_blue','#3f6f86',.18); mat('glaze_rust','#a8563a',.22); mat('glaze_sage','#7d9179',.25); mat('clay','#b98a62',.85,bump=.05)
mat('glass','#bcd7e2',.06,0,.92); mat('led','#ffe2b8',.4,0,0,8.0); mat('leaf','#4f7450',.7); mat('pot','#8b5a3c',.8)
mat('fabric','#6d7f78',.9); mat('rubber','#1f2223',.8); mat('kiln_body','#4a4f52',.5,.6)
def box(n,x0,y0,x1,y1,z0,z1,m,bev=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); o=bpy.context.object; o.name=n
    o.dimensions=(max(.001,x1-x0),max(.001,y1-y0),max(.001,z1-z0)); bpy.ops.object.transform_apply(scale=True)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=2
    o.data.materials.append(M[m]); return o
def cyl(n,x,y,r,z0,z1,m,v=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=v,radius=r,depth=z1-z0,location=(x,y,(z0+z1)/2)); o=bpy.context.object; o.name=n
    o.data.materials.append(M[m]); bpy.ops.object.shade_smooth(); return o
def sph(n,x,y,z,r,m,sc=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=r,location=(x,y,z)); o=bpy.context.object; o.name=n; o.scale=sc
    bpy.ops.object.transform_apply(scale=True); o.data.materials.append(M[m]); bpy.ops.object.shade_smooth(); return o
def lamp(n,x,y,z,power,color,size=.15,kind='POINT'):
    l=bpy.data.lights.new(n,kind); l.energy=power; l.color=color
    if kind=='POINT': l.shadow_soft_size=size
    else: l.shape='RECTANGLE'; l.size=size[0] if isinstance(size,tuple) else size; l.size_y=size[1] if isinstance(size,tuple) else size
    o=bpy.data.objects.new(n,l); bpy.context.collection.objects.link(o); o.location=(x,y,z); return o
# floors and ceiling
for k,z in Z.items():
    r=z["rect"]; wet = k in ("studio_class","wheel_room","kiln_room","glaze_lab")
    box(f'floor.{k}',r[0],r[1],r[2],r[3],0,0.006,'concrete_wet' if wet else 'concrete')
box('ceiling',0,0,L,DD,H,H+0.1,'plaster')
# shell: south and east glazing, north and west solid
box('wall.north',-0.2,DD,L+0.2,DD+0.2,0,H,'plaster'); box('wall.west',-0.2,0,0,DD,0,H,'plaster')
box('glass.south',0,-0.03,L,0.0,0,H,'glass'); box('glass.east',L,0,L+0.03,DD,0,H,'glass')
for i in range(9): box(f'mull.s.{i}',min(L-0.05,i*2.5)-0.03,-0.06,min(L-0.05,i*2.5)+0.03,0.02,0,H,'steel')
for i in range(6): box(f'mull.e.{i}',L-0.02,min(DD-0.05,i*2.4)-0.03,L+0.06,min(DD-0.05,i*2.4)+0.03,0,H,'steel')
box('door.frame',9.0,-0.08,11.0,0.02,0,2.4,'steel')
for i,(cx,cy) in enumerate(S["columns"]): box(f'column.{i}',cx-.2,cy-.2,cx+.2,cy+.2,0,H,'plaster')
# partitions from zones + openings
def edges(a,b):
    ra,rb=Z[a]["rect"],Z[b]["rect"]; ex0=max(ra[0],rb[0]); ex1=min(ra[2],rb[2]); ey0=max(ra[1],rb[1]); ey1=min(ra[3],rb[3])
    if abs(ra[2]-rb[0])<1e-6 or abs(ra[0]-rb[2])<1e-6:
        x=ra[2] if abs(ra[2]-rb[0])<1e-6 else ra[0]
        if ey1-ey0>1e-6: return ('v',x,ey0,ey1)
    if abs(ra[3]-rb[1])<1e-6 or abs(ra[1]-rb[3])<1e-6:
        y=ra[3] if abs(ra[3]-rb[1])<1e-6 else ra[1]
        if ex1-ex0>1e-6: return ('h',y,ex0,ex1)
    return None
keys=list(Z); n=0
for i,a in enumerate(keys):
    for b in keys[i+1:]:
        e=edges(a,b)
        if not e: continue
        kind,pos,lo,hi=e; segs=[(lo,hi)]
        for o in D["openings"]:
            if set(o["connects"])!={a,b}: continue
            x0,y0,x1,y1=o["segment"]
            if kind=='v' and abs(x0-x1)<1e-6 and abs(x0-pos)<1e-6:
                l2,h2=sorted([y0,y1]); segs=[(s0,min(s1,l2)) for s0,s1 in segs if s0<l2]+[(max(s0,h2),s1) for s0,s1 in segs if s1>h2]
            if kind=='h' and abs(y0-y1)<1e-6 and abs(y0-pos)<1e-6:
                l2,h2=sorted([x0,x1]); segs=[(s0,min(s1,l2)) for s0,s1 in segs if s0<l2]+[(max(s0,h2),s1) for s0,s1 in segs if s1>h2]
        gu=Z[a]["kind"]=="guest" or Z[b]["kind"]=="guest"; th=.16; hgt=H
        m='fireboard' if 'kiln_room' in (a,b) else ('glass' if {a,b}=={'kiln_room','studio_class'} or {a,b}=={'kiln_room','gallery'} else 'plaster')
        for s0,s1 in segs:
            if s1-s0<.05: continue
            if kind=='v': box(f'wall.{a}.{b}.{n}',pos-th/2,s0,pos+th/2,s1,0,hgt,m)
            else: box(f'wall.{a}.{b}.{n}',s0,pos-th/2,s1,pos+th/2,0,hgt,m)
            n+=1
# furniture
def ceramic(x,y,z,r=None):
    r=r or R.uniform(.07,.13); g=R.choice(['glaze_white','glaze_blue','glaze_rust','glaze_sage','clay'])
    k=R.choice(['vase','bowl','cyl']); h=R.uniform(.12,.32)
    if k=='vase': cyl(f'cer.{x:.2f}.{y:.2f}',x,y,r,z,z+h,g); sph(f'cer.top.{x:.2f}.{y:.2f}',x,y,z+h+r*.5,r*.7,g,(1,1,.7))
    elif k=='bowl': sph(f'cer.{x:.2f}.{y:.2f}',x,y,z+r*.5,r*1.3,g,(1,1,.55))
    else: cyl(f'cer.{x:.2f}.{y:.2f}',x,y,r,z,z+h,g)
for f in D["furniture"]:
    k=f["kind"]; x,y,w,d,h=f["x"],f["y"],f["w"],f["d"],f["h"]
    x0,y0,x1,y1=x-w/2,y-d/2,x+w/2,y+d/2
    if k=="bench": box('bench',x0,y0,x1,y1,h-.05,h,'ply',.01); box('bench.frame',x0+.05,y0+.05,x1-.05,y1-.05,0,h-.05,'steel')
    elif k=="stool": cyl('stool.seat',x,y,.18,h-.04,h,'ply'); cyl('stool.leg',x,y,.03,0,h-.04,'steel')
    elif k=="shelf":
        box('shelf.back',x0,y0,x1,y1,0,h,'ply')
        for i in range(4): box(f'shelf.b.{i}',x0,y0-.02,x1,y1+.02,.35+i*.45,.38+i*.45,'ply')
        for i in range(4):
            for j in range(int(max(1,w/.35))): ceramic(x0+.2+j*.35,y-.02,.38+i*.45)
    elif k=="wheel": cyl('wheel.base',x,y,.28,0,.35,'steel'); cyl('wheel.head',x,y,.32,.35,.38,'rubber'); cyl('wheel.stool',x,y+.55,.16,.45,.5,'ply')
    elif k=="kiln": box('kiln',x0,y0,x1,y1,0,h,'kiln_body',.02); box('kiln.door',x0+.1,y0-.03,x1-.1,y0+.01,.2,h-.3,'steel'); box('kiln.glow',x0+.25,y0-.04,x1-.25,y0-.01,.5,h-.6,'led')
    elif k=="rack": box('rack',x0,y0,x1,y1,0,h,'steel')
    elif k=="table": box('table.top',x0,y0,x1,y1,h-.04,h,'oak',.01); box('table.leg',x-.04,y-.04,x+.04,y+.04,0,h-.04,'steel')
    elif k=="chair": box('chair.seat',x0,y0,x1,y1,.42,.48,'fabric',.02); box('chair.back',x0,y1-.05,x1,y1,.48,.85,'fabric',.02); box('chair.leg',x-.03,y-.03,x+.03,y+.03,0,.42,'steel')
    elif k=="counter": box('counter',x0,y0,x1,y1,0,h-.04,'oak',.01); box('counter.top',x0-.03,y0-.03,x1+.03,y1+.03,h-.04,h,'oak')
    elif k=="backbar": box('backbar',x0,y0,x1,y1,0,h,'ply')
    elif k=="plinth": box('plinth',x0,y0,x1,y1,0,h,'plaster',.01); ceramic(x,y,h,.11)
    elif k=="desk": box('desk',x0,y0,x1,y1,0,h-.04,'oak',.02); box('desk.top',x0-.02,y0-.02,x1+.02,y1+.02,h-.04,h,'oak')
    elif k=="wc": box('wc',x0,y0,x1,y1,0,h,'glaze_white',.04)
    elif k=="basin": box('basin',x0,y0,x1,y1,h-.12,h,'glaze_white',.02); box('basin.leg',x-.03,y-.03,x+.03,y+.03,0,h-.12,'steel')
    elif k=="sink": box('sink',x0,y0,x1,y1,0,h,'steel',.02)
    elif k=="locker": box('locker',x0,y0,x1,y1,0,h,'steel')
    elif k=="plant":
        cyl('pot',x,y,.2,0,.4,'pot'); cyl('stem',x,y,.03,.4,1.1,'oak')
        for j in range(8):
            a=2*math.pi*j/8; sph(f'leaf.{x:.1f}.{j}',x+.33*math.cos(a),y+.33*math.sin(a),1.35+.15*math.sin(j),.2,'leaf',(.4,1.3,.18))
# gallery table ceramics
for i in range(6): ceramic(16.6+i*.35,2.4,0.75)
# lights
for l in D["lights"]:
    col=(1,.78,.55) if l["kelvin"]<3500 else (1,.93,.85)
    for (x,y) in l["points"]:
        if l["type"]=="pendant": cyl('cord',x,y,.008,2.3,H,'steel',8); sph('shade',x,y,2.2,.16,'plaster',(1,1,.8)); lamp('pl',x,y,2.05,45,col)
        elif l["type"]=="track": box('track',x-.15,y-.03,x+.15,y+.03,H-.12,H-.08,'steel'); lamp('tl',x,y,H-.25,120,col,kind='AREA',size=(.5,.5))
        elif l["type"]=="linear": box('linear',x-.7,y-.05,x+.7,y+.05,H-.12,H-.06,'led'); lamp('ll',x,y,H-.2,220,col,kind='AREA',size=(1.4,.3))
        else: lamp('bl',x,y,H-.2,140,col,kind='AREA',size=(.6,.6))
# daylight
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=True
sc.cycles.max_bounces=4; sc.cycles.transmission_bounces=4; sc.render.resolution_x=1400; sc.render.resolution_y=900
sc.world=bpy.data.worlds.new('W'); sc.world.use_nodes=True; nt=sc.world.node_tree; bg=nt.nodes.get('Background'); sky=nt.nodes.new('ShaderNodeTexSky')
try: sky.sky_type='NISHITA'; sky.sun_elevation=math.radians(28); sky.sun_rotation=math.radians(215)
except Exception: pass
nt.links.new(sky.outputs['Color'],bg.inputs['Color']); bg.inputs['Strength'].default_value=.5
sun=bpy.data.lights.new('sun','SUN'); sun.energy=3.5; sun.angle=math.radians(4); so=bpy.data.objects.new('sun',sun); sc.collection.objects.link(so); so.rotation_euler=(math.radians(58),0,math.radians(200))
try: sc.view_settings.look='AgX - Medium High Contrast'
except Exception: pass
for k,c in D["cameras"].items():
    cam=bpy.data.cameras.new('cam.'+k); cam.lens=c["lens"]; o=bpy.data.objects.new('cam.'+k,cam); sc.collection.objects.link(o)
    o.location=c["loc"]; o.rotation_euler=(Vector(c["target"])-Vector(c["loc"])).to_track_quat('-Z','Y').to_euler()
sc.camera=bpy.data.objects['cam.hero']
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'kiln-co.blend'))
try: bpy.ops.export_scene.gltf(filepath=str(OUT/'kiln-co.glb'),export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)
except Exception as e: print('glb',e)
print('KILN_SCENE_OK objects',len(bpy.data.objects))
