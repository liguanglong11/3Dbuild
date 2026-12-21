#!/usr/bin/env python3
"""Alpha-03 Blender 4.5 scene builder: enriches the Alpha-02 HABS-based pavilion shell
into a higher-detail client-proposal concept. All interior design is synthetic/AI-authored.
Usage: Blender -b --python build_blender_scene.py -- GEOMETRY.json OPTION(A|B) OUTDIR
Saved .blend + .glb + renders via render_views.py. No fake professional signoff."""
import bpy,bmesh,sys,os,math,random,json
from mathutils import Vector
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]; GEO=Path(args[0]); OPT=args[1]; OUT=Path(args[2]); OUT.mkdir(parents=True,exist_ok=True)
G=json.loads(GEO.read_text()); R=random.Random(12 if OPT=='A' else 77)
# reset
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for c in list(bpy.data.collections):
 if c.name!='Collection': bpy.data.collections.remove(c)
# ---------- materials ----------
def srgb(h):
 h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in c)
M={}
def mat(name,hex,rough=.5,metal=0,trans=0,emit=0,alpha=1):
 m=bpy.data.materials.new(name); m.use_nodes=True; p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*srgb(hex),1); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
 if 'Transmission Weight' in p.inputs: p.inputs['Transmission Weight'].default_value=trans
 if 'Coat Weight' in p.inputs and name.endswith('varnished'): p.inputs['Coat Weight'].default_value=.35
 if emit: p.inputs['Emission Color'].default_value=(*srgb(hex),1); p.inputs['Emission Strength'].default_value=emit
 if alpha<1:
  p.inputs['Alpha'].default_value=alpha
  try: m.surface_render_method='DITHERED'
  except Exception: pass
 M[name]=m; return m
# palette — option-specific design system
if OPT=='A':
 mats={'floor':'#cbb898','oak':'#ad7950','oak_light':'#d9b385','walnut':'#4d372c','stone':'#d9d4c7','accent':'#596e5c','fabric':'#c9bba0','rust':'#b06946','metal':'#b08d59','black':'#292a28','plaster':'#e7dfd0','paper':'#efe7d6','glass':'#bcd7e2','amber':'#dba35a','green':'#4f7450','soil':'#795c45'}
else:
 mats={'floor':'#b9b3a9','oak':'#c5a271','oak_light':'#ead2a3','walnut':'#4a4038','stone':'#d2d1c8','accent':'#bb613b','fabric':'#cdb9a0','rust':'#cf6e3e','metal':'#9f8261','black':'#252725','plaster':'#ebe4d5','paper':'#e9e3d4','glass':'#bfd7df','amber':'#dca44f','green':'#54734f','soil':'#785b44'}
# common
for k,h in mats.items(): mat(k,h,.55 if k not in ['metal','amber','glass'] else .22,1 if k=='metal' else 0)
# tune
M['floor'].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.48
M['glass'].node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value=.94
M['glass'].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.07
M['amber'].node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value=.72
for nm,hex in [('cream','#e8e0d0'),('sage','#819989'),('terracotta','#b76e50'),('book_red','#b8483d'),('book_blue','#55798a'),('book_gold','#d0a04d'),('book_white','#eee9da'),('book_dark','#334346'),('leather','#8a5e3e')]: mat(nm,hex,.6)
# tweak oak grain with noise bump
for nm in ['oak','oak_light','walnut','floor','leather','cream','fabric']:
 m=M[nm]; nt=m.node_tree; p=nt.nodes.get('Principled BSDF'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=18 if nm!='floor' else 6; n.inputs['Detail'].default_value=3; n.inputs['Roughness'].default_value=.65; b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.18; b.inputs['Distance'].default_value=.02; nt.links.new(n.outputs['Fac'],b.inputs['Height']); nt.links.new(b.outputs['Normal'],p.inputs['Normal'])
# ---------- helpers ----------
def mat_assign(o,matname):
 o.data.materials.append(M[matname]); return o
def box(name,c,dim,matname='oak',bev=.015,rot=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=c); o=bpy.context.object; o.name=name; o.dimensions=dim
 o.rotation_euler[2]=rot
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bev:
  b=o.modifiers.new('bevel','BEVEL'); b.width=bev; b.segments=2; b.limit_method='ANGLE'
 mat_assign(o,matname); return o
def cyl(name,c,r,h,matname='metal',rot=0,verts=32):
 bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=h,location=c); o=bpy.context.object; o.name=name; o.rotation_euler[2]=rot; mat_assign(o,matname); bpy.ops.object.shade_smooth(); return o
def sph(name,c,r,matname='cream',segs=24,rings=16,scale=(1,1,1)):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=segs,ring_count=rings,radius=r,location=c); o=bpy.context.object; o.name=name; o.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); mat_assign(o,matname); bpy.ops.object.shade_smooth(); return o
def text(name,body,loc,size,matname='black',rot=(math.radians(90),0,0),align='CENTER'):
 bpy.ops.object.text_add(location=loc,rotation=rot); o=bpy.context.object; o.name=name; o.data.body=body; o.data.align_x=align; o.data.size=size; o.data.extrude=.002; mat_assign(o,matname); return o
def area(name,loc,target,power,size,color=(1,.74,.48)):
 l=bpy.data.lights.new(name,'AREA'); l.energy=power; l.shape='RECTANGLE'; l.size=size[0]; l.size_y=size[1]; l.color=color; o=bpy.data.objects.new(name,l); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def point(name,loc,power,color=(1,.65,.36),radius=.08):
 l=bpy.data.lights.new(name,'POINT'); l.energy=power; l.color=color; l.shadow_soft_size=radius; o=bpy.data.objects.new(name,l); bpy.context.collection.objects.link(o); o.location=loc; return o
def shelf_unit(name,rect,h=2.15,depth=.32,matbody='oak',books=True):
 x0,y0,x1,y1=rect; cx=(x0+x1)/2; cy=(y0+y1)/2; box(name+'.back',(cx,cy,0.71+h/2),(x1-x0,depth,h),matbody,.02)
 # horizontal shelves + vertical dividers facing room (south/front)
 for i in range(5): box(f'{name}.shelf{i}',(cx,cy-depth/2-.01,0.86+i*0.43),(x1-x0-.05,.04,.035),'oak_light',.008)
 for i in range(max(2,int((x1-x0)/.75))+1): box(f'{name}.div{i}',(x0+.04+i*min(.75,(x1-x0-.08)/max(1,int((x1-x0)/.75))),cy-depth/2-.02,0.71+h/2),(.035,depth*.85,h*.92),'oak',.006)
 if books:
  palette=['book_red','book_blue','book_gold','book_white','book_dark','cream','sage']; k=0
  for sh in range(4):
   n=int((x1-x0)/.075)
   for i in range(n):
    if R.random()<.26: continue
    bx=x0+.08+i*.072; by=cy-depth/2-.045; bh=R.uniform(.15,.30); box(f'{name}.bk{sh}_{i}',(bx+R.uniform(-.015,.015),by,0.86+sh*0.43+bh/2),(R.uniform(.035,.055),.09,bh),palette[(i+sh+R.randint(0,6))%len(palette)],.004)
    k+=1
 return
def chair(name,x,y,rot=0,seat='fabric',leg='walnut'):
 # local front/back along +y? simple lounge; rot around z
 c=math.cos(rot); s=math.sin(rot)
 def tr(dx,dy): return (x+c*dx-s*dy,y+s*dx+c*dy)
 p=tr(0,0); box(name+'.seat',(*p,0.71+.43),(.50,.48,.11),seat,.055,rot); box(name+'.back',(*tr(0,.20),.71+.76),(.50,.09,.52),seat,.045,rot)
 for i,(dx,dy) in enumerate([(-.20,-.17),(.20,-.17),(-.20,.17),(.20,.17)]): box(name+f'.leg{i}',(*tr(dx,dy),0.71+.215),(.035,.035,.43),leg,.006,rot)
def table(name,x,y,w,d,h=.79,top='oak_light',leg='walnut',rot=0):
 c=math.cos(rot); s=math.sin(rot)
 def tr(dx,dy): return (x+c*dx-s*dy,y+s*dx+c*dy)
 box(name+'.top',(x,y,0.71+h),(w,d,.045),top,.025,rot)
 for i,(dx,dy) in enumerate([(-w/2+.07,-d/2+.07),(w/2-.07,-d/2+.07),(-w/2+.07,d/2-.07),(w/2-.07,d/2-.07)]): box(name+f'.leg{i}',(*tr(dx,dy),0.71+h/2),(.045,.045,h-.03),leg,.006,rot)
def round_table(name,x,y,r=.48,h=.76,top='stone'):
 cyl(name+'.base',(x,y,.71+h/2),.055,h,'metal'); cyl(name+'.top',(x,y,.71+h),r,.04,top); cyl(name+'.foot',(x,y,.71+.025),r*.48,.05,'metal')
def plinth(name,x,y,w=.8,d=.6,h=1.0,mat='stone'):
 box(name+'.body',(x,y,.71+h/2),(w,d,h),mat,.02)
def vase(name,x,y,z,r=.13,h=.4,mat='cream'):
 cyl(name+'.body',(x,y,z+h/2),r,h,mat,verts=24); sph(name+'.top',(x,y,z+h+.07),r*.68,mat,16,12,(1,.7,1))
def plant(name,x,y,scale=1,pot='terracotta'):
 cyl(name+'.pot',(x,y,0.71+.22*scale),.23*scale,.44*scale,pot)
 cyl(name+'.stem',(x,y,0.71+.9*scale),.025*scale,1.05*scale,'walnut',verts=12)
 for i in range(8):
  a=math.pi*2*i/8; Rr=.43*scale; sph(f'{name}.leaf{i}',(x+math.cos(a)*Rr,y+math.sin(a)*Rr,0.71+(1.15+R.random()*.35)*scale),.22*scale,'green',16,10,(.35,1.4,.16))
def pendant(name,x,y,z,drop=.55,r=.14,power=25,color=(1,.69,.39)):
 cyl(name+'.cord',(x,y,z-drop/2),.006,drop,'black',verts=8); sph(name+'.shade',(x,y,z-drop),r,'paper',16,12,(1,1,.8))
 l=bpy.data.lights.new(name+'.light','POINT'); l.energy=power; l.color=color; l.shadow_soft_size=.12; o=bpy.data.objects.new(name+'.light',l); bpy.context.collection.objects.link(o); o.location=(x,y,z-drop-.05)
# ---------- ground/site ----------
mat('grass','#768c65',.92); mat('asphalt','#4d5654',.9); mat('water','#3e7d8e',.08,0,.75); mat('treeleaf','#4d6e49',.8)
bpy.ops.mesh.primitive_plane_add(size=1,location=(13,0,-0.012)); g=bpy.context.object; g.name='site.ground'; g.dimensions=(90,80,1); bpy.ops.object.transform_apply(scale=True); mat_assign(g,'grass')
bpy.ops.mesh.primitive_plane_add(size=1,location=(13,-30,-.005)); w=bpy.context.object; w.name='site.river'; w.dimensions=(90,25,1); bpy.ops.object.transform_apply(scale=True); mat_assign(w,'water')
box('site.approach',(9,-7,.01),(7,12,.05),'asphalt',.01)
# road north
box('site.road',(13,20,.02),(60,5,.04),'asphalt',.005)
# trees (stylised clusters)
for i,(x,y) in enumerate([(-7,1),(31,3),(-6,14),(31,15)]):
 cyl(f'tree{i}.trunk',(x,y,1.7),.18,3.4,'walnut',verts=14)
 for j in range(7):
  sph(f'tree{i}.canopy{j}',(x+R.uniform(-1.2,1.2),y+R.uniform(-1.2,1.2),2.8+R.uniform(-.5,1.6)),R.uniform(1.0,1.6),'treeleaf',18,12,(1,1,.85))
# ---------- existing pavilion shell ----------
FZ=.71; CZ=3.58; RZ=4.11; L=23.57; D=8.74
box('slab',(L/2,D/2,.635),(L,D,.15),'floor',.025)
box('roof',(L/2,D/2,RZ-.08),(L,D,.16),'plaster',.02)
for i,x in enumerate([1.0,7.7,14.4,21.1]):
 for j,y in enumerate([.16,D-.16]):
  box(f'column.{i}{j}',(x,y,2.055),(.14,.14,4.11),'black',.01)
# mullions at glazing lines (slim dark bronze)
for i in range(12):
 x=4.99+i*1.56
 for y in [0.03,D-.03]: box(f'mullion.{i}.{y}',(x,y,(FZ+CZ)/2),(.035,.035,CZ-FZ),'black',.004)
for x in [4.99,23.53]:
 for i in range(5):
  y=.15+i*1.7; box(f'mullion.side.{x}.{i}',(x,y,(FZ+CZ)/2),(.04,.04,CZ-FZ),'black',.004)
# glass planes
for name,loc,dim in [('glass.south',(14.27,.015,(FZ+CZ)/2),(18.52,.02,CZ-FZ)),('glass.north',(14.27,D-.015,(FZ+CZ)/2),(18.52,.02,CZ-FZ)),('glass.west',(4.99,D/2,(FZ+CZ)/2),(.02,D,CZ-FZ)),('glass.east',(L-.02,D/2,(FZ+CZ)/2),(.02,D,CZ-FZ))]:
 o=box(name,loc,dim,'glass',0); o.visible_shadow=False
# core (approx) + wood panel
cx0,cy0,cx1,cy1=11.0,5.8,18.4,8.74
box('core',((cx0+cx1)/2,(cy0+cy1)/2,(FZ+CZ)/2),(cx1-cx0,cy1-cy0,CZ-FZ),'walnut',.025)
# panel seams & kitchens fronts
for i in range(5): box(f'core.seam{i}',(cx0+i*(cx1-cx0)/5,cy0-.012,1.9),(.02,.02,2.2),'oak',.005)
box('fireplace',(15.22,5.64,1.2),(1.0,.18,1.0),'stone',.02); box('fireplace.glass',(15.22,5.54,1.24),(.55,.02,.33),'black',.01)
# existing upper terrace timber fins? Only option A creates new fins.
# ---------- option build ----------
zone=G['options'][OPT]['zones']; furn=G['options'][OPT]['furniture']
# floor tinted mats to establish zones (thin actual rugs/program not just colour)
for zid,z in zone.items():
 x0,y0,x1,y1=z['rect']; mm={'entry':'oak_light','bookshop':'fabric','reading':'cream','tea':'stone','gallery':'paper','workshop':'oak_light','exhibit':'fabric','community':'oak_light','archive':'paper','atelier':'cream','project':'fabric'}.get(zid,'cream')
 # only if it fits as area rug; alpha's floor is travertine; design zones via thin rugs
 if zid in (['reading','tea','gallery','bookshop','workshop'] if OPT=='A' else ['exhibit','community','archive','atelier','project']): box(f'{OPT}.zone.rug.{zid}',((x0+x1)/2,(y0+y1)/2,.723),(max(.3,x1-x0-.3),max(.3,y1-y0-.3),.018),mm,.01)
# front sign
text('sign',('THE RIVER READING ROOM' if OPT=='A' else 'THE COMMUNITY DESIGN ATELIER'),(5.55,D-.1,2.55),.28,'black',(math.radians(90),0,math.radians(180)))
# detailed furniture from footprints
for f in furn:
 nm=f['id']; k=f['kind']; 
 if k=='book shelf':
  x0,y0,x1,y1=f['rect']; shelf_unit(nm,(x0,y0,x1,y1),2.15,.3,'oak'); box(nm+'.cap',((x0+x1)/2,y0-.02,.71+2.19),(x1-x0,.12,.06),'oak_light',.008)
 elif k=='info desk' or k=='info counter':
  x0,y0,x1,y1=f['rect']; box(nm,( (x0+x1)/2,(y0+y1)/2,.71+f['h']/2),(x1-x0,y1-y0,f['h']),'oak',.04); box(nm+'.top',((x0+x1)/2,(y0+y1)/2,.71+f['h']+.025),(x1-x0+.12,y1-y0+.08,.05),'stone',.015); text(nm+'.label','INFORMATION',((x0+x1)/2,y0-.01,1.0),.14,'black',(math.radians(90),0,0))
 elif k=='lounge chair' or (OPT=='A' and k=='lounge chair'):
  x0,y0,x1,y1=f['rect']; chair(nm,(x0+x1)/2,(y0+y1)/2,0,'sage' if OPT=='A' else 'rust')
 elif k=='side table': x0,y0,x1,y1=f['rect']; table(nm,(x0+x1)/2,(y0+y1)/2,x1-x0,y1-y0,.5,'stone')
 elif k=='tea counter' or k=='coffee cart':
  x0,y0,x1,y1=f['rect']; box(nm+'.front',((x0+x1)/2,y0+.10,.71+f['h']/2),(x1-x0,.18,f['h']),'oak',.02); box(nm+'.counter',((x0+x1)/2,(y0+y1)/2,.71+f['h']+.025),(x1-x0+.12,y1-y0+.14,.05),'stone',.02); box(nm+'.backbar',((x0+x1)/2,y0-.03,.71+1.7),(min(2.2,x1-x0),.13,.55),'oak',.02); cyl(nm+'.machine',(x0+.8,y0+.38,.71+f['h']+.25),.18,.3,'metal'); text(nm+'.label','TEA BAR' if OPT=='A' else 'COFFEE',((x0+x1)/2,(y0+y1)/2-.02,.71+f['h']+.3),.14,'black',(math.radians(90),0,0))
 elif k=='round table':
  x,y=f['center']; r=f['radius']; round_table(nm,x,y,r,f['h'],'stone' if OPT=='A' else 'oak_light')
  for a in [0,math.pi/2,math.pi,math.pi*1.5]: chair(nm+f'.ch{a:.1f}',x+math.cos(a)*(r+.55),y+math.sin(a)*(r+.55),-a+math.pi/2,'rust' if OPT=='A' else 'sage')
 elif k=='display plinth' or k=='exhibit plinth': x0,y0,x1,y1=f['rect']; cx=(x0+x1)/2; cy=(y0+y1)/2; plinth(nm,cx,cy,x1-x0,y1-y0,f['h'],'stone'); vase(nm+'.vase',cx,cy,.71+f['h']+.02,.15,.35,'accent' if OPT=='A' else 'rust')
 elif k=='workshop table' or k=='work table' or k=='shared table' or k=='meeting table':
  x0,y0,x1,y1=f['rect']; table(nm,(x0+x1)/2,(y0+y1)/2,x1-x0,y1-y0,f['h'],'oak_light','walnut')
  if k=='meeting table':
   for a in range(4): chair(nm+f'.chair{a}',x0+ .65+a*.55,y0-.35,0,'cream')
  else:
   for a in range(4): 
    cx=x0+.65+a*.55; chair(nm+f'.stool{a}',cx,y0-.4,0,'rust' if OPT=='A' else 'accent')
 elif k=='movable panel': x0,y0,x1,y1=f['rect']; box(nm+'.panel',((x0+x1)/2,(y0+y1)/2,.71+f['h']/2),(.07,y1-y0,f['h']),'paper',.02); box(nm+'.art',((x0+x1)/2-.045,(y0+y1)/2,.71+f['h']*.62),(.03,(y1-y0)*.65,.55),'accent',.01)
 elif k=='display screen': x0,y0,x1,y1=f['rect']; box(nm+'.screen',((x0+x1)/2,(y0+y1)/2,.71+f['h']/2),(.045,y1-y0,f['h']),'black',.01); box(nm+'.glow',((x0+x1)/2-.026,(y0+y1)/2,.71+f['h']/2),(.008,(y1-y0)*.76,f['h']*.68),'accent',.005)
# extra details by option
if OPT=='A':
 # large reading rug + low table + floor lamp
 box('A.reading.rug',(8.35,7.15,.726),(5.4,2.6,.022),'fabric',.02)
 table('A.reading.oval',8.15,7.1,2.2,1.15,.35,'stone','walnut')
 for i,(x,y) in enumerate([(6.3,6.4),(6.4,7.9),(8.5,8.2)]): chair(f'A.extra.lounge{i}',x,y,0,'sage')
 cyl('A.floorlamp',(10.2,8.2,.71+1.15),.025,2.3,'metal'); sph('A.floorlamp.shade',(10.2,8.2,3.02),.24,'paper',20,12,(1,1,.8)); point('A.floorlamp.light',(10.2,8.2,2.95),30)
 plant('A.plant.reading',10.4,6.4,1.1); plant('A.plant.entry',5.5,1.8,.8); plant('A.plant.tea',22.6,2.9,.9)
 for i,x in enumerate([17.2,18.46,19.72,20.98]): pendant(f'A.pendant.tea{i}',x,.72,3.15,.55,.16,32)
 # gallery two pendant spots and art
 for i,x in enumerate([16.8,18.4]): point(f'A.gallery.spot{i}',(x,4.7,3.4),30)
 # wood acoustic slats over reading / bookshop (light)
 for i in range(11): box(f'A.ceiling.slat{i}',(10.4,6.2+i*.11,3.53),(5.4,.055,.08),'oak',.008)
 # sheer curtain at south glass in reading
 box('A.curtain',(8.35,D-.12,2.15),(4.6,.018,2.85),'paper',.008)
 # timber fins outside west porch (reversible concept)
 for i in range(24): box(f'A.ext.fin{i}',(.25,.2+i*.36,2.15),(.06,.055,2.86),'oak',.003)
 # bookshelf end cap sign
 text('A.sign.books','BOOKS · IDEAS · RIVER',(10.35,5.6,3.15),.17,'black',(math.radians(90),0,0))
else:
 # orange circular/rect rug under community table
 box('B.community.rug',(8.0,7.25,.727),(5.2,2.6,.022),'rust',.02)
 # exhibition text panels and free-standing plinths already; add hanging track lights
 for i,x in enumerate([6.0,8.4,10.8,14.8,16.8]): point(f'B.track{i}',(x,4.0,3.35),28)
 # archive reading bench
 box('B.archive.bench',(15.5,3.1,.71+.45),(2.5,.5,.9),'oak',.03); box('B.archive.benchTop',(15.5,3.1,1.18),(2.6,.52,.05),'stone',.015)
 # add books on table / small vases
 for i in range(4): box(f'B.display.book{i}',(16.0+i*.3,3.2,1.3),(.22,.16,.05),'book_red' if i%2 else 'book_gold',.005)
 # coffee cart canopy: warm pendants
 for i,x in enumerate([19.2,20.0,20.8]): pendant(f'B.pendant.cafe{i}',x,.6,3.0,.4,.13,24)
 # project screen table lamp/sideboard
 box('B.project.sideboard',(21.5,8.56,.71+.45),(4.0,.28,.9),'oak',.025)
 for i in range(6): box(f'B.project.books{i}',(19.8+i*.6,8.53,1.51),(.22,.16,.35),'paper',.006)
 # plants
 for i,(x,y) in enumerate([(5.4,1.55),(22.7,4.6),(18.8,7.8),(11.1,2.1)]): plant(f'B.plant{i}',x,y,.8 if i<2 else 1.05)
 # amber removable screens east/south
 for i in range(6):
  x=19.0+i*.72; o=box(f'B.ext.screen{i}',(x,.01,2.05),(.57,.025,2.6),'amber',.008); o.visible_shadow=False
 # text sign
 text('B.sign.workshop','MAKE / SHARE / LEARN',(10.4,5.65,3.1),.18,'black',(math.radians(90),0,0))
# ---------- world/lights/cameras ----------
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=64; sc.cycles.use_denoising=True
try: sc.view_settings.look='AgX - Medium High Contrast'
except Exception: pass
sc.render.resolution_x=1600; sc.render.resolution_y=1000; sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'; sc.render.film_transparent=False
sc.render.engine='CYCLES'; sc.cycles.max_bounces=8; sc.cycles.transmission_bounces=8; sc.cycles.transparent_max_bounces=12
sc.world=bpy.data.worlds.new('World'); sc.world.use_nodes=True; nt=sc.world.node_tree; bg=nt.nodes.get('Background'); sky=nt.nodes.new('ShaderNodeTexSky'); 
try: sky.sky_type='NISHITA'; sky.sun_elevation=math.radians(16); sky.sun_rotation=math.radians(130); sky.sun_disc=False
except Exception: pass
nt.links.new(sky.outputs['Color'],bg.inputs['Color']); bg.inputs['Strength'].default_value=.32
l=bpy.data.lights.new('sun','SUN'); l.energy=3.2; l.angle=math.radians(3); l.color=(1,.86,.69); o=bpy.data.objects.new('sun',l); sc.collection.objects.link(o); o.rotation_euler=(math.radians(52),0,math.radians(125))
area('fill.sky',(12,-8,8),(12,4,1.5),600,(15,15),color=(0.65,0.8,1.0))
area('interior.ambient',(12,3.5,3.2),(12,3.5,0.74),250,(7,5),color=(1,.83,.66))
def camera(name,loc,target,lens):
 d=bpy.data.cameras.new(name); d.lens=lens; o=bpy.data.objects.new(name,d); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
cams={'exterior':((25,-13,2.6),(11.7,4.15,1.95),32),'south':((11.78,-24,2.15),(11.78,4.2,2.0),35),'aerial':((12,-9.5,11.5),(11.9,4.2,1.45),35),'interior':((7.1,1.2,1.70),(17.0,3.25,1.38),22),'detail':((17.4,2.25,1.65),(19.6,1.0,1.12),40),'dusk':((25,-13,2.6),(11.7,4.15,1.95),32)}
if OPT=='B': cams['interior']=((14.2,1.2,1.60),(20.4,4.5,1.33),24)
for n,(loc,targ,lens) in cams.items(): camera('cam.'+n,loc,targ,lens)
sc.camera=bpy.data.objects['cam.exterior']
# save .blend and export .glb
blend=OUT/f'{OPT}.blend'; bpy.ops.wm.save_as_mainfile(filepath=str(blend)); print('SAVED',blend)
# export selection of objects only? export all supports lights/cameras but fine; viewers ignore
try:
 bpy.ops.export_scene.gltf(filepath=str(OUT/f'{OPT}.glb'),export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)
except Exception as e: print('GLB export error',e)
print('DONE',OPT)
