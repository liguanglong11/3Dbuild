#!/usr/bin/env python3
"""Build schematic 3D GLB models for Edith Farnsworth House adaptive-reuse concept.
Uses trimesh 4.12.2. Not a survey-grade or construction model. Run in /tmp/a02_venv."""
import sys,json,math,hashlib
from pathlib import Path
import numpy as np, trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals
G=next(json.loads(Path(sys.argv[1]).read_text()) for _ in [0])
OUT=Path(sys.argv[2]); OUT.mkdir(parents=True,exist_ok=True)
L=G['existing']['overallRect'][2]; D=G['existing']['overallRect'][3]; XT=G['existing']['upperTerraceRect'][2]; CORE=G['existing']['coreApproxRect']; FZ=G['existing']['zLevelsMAboveLowerTerrace']['mainFloorTop']; CZ=G['existing']['zLevelsMAboveLowerTerrace']['ceiling']; RZ=G['existing']['zLevelsMAboveLowerTerrace']['corniceTop']; COLX=[c['x'] for c in G['existing']['columns'][:4]]
FURN={'book shelf':'#355c6d','info desk':'#7b5b45','info counter':'#7b5b45','lounge chair':'#446353','side table':'#805e3f','tea counter':'#754c32','round table':'#7d5a3c','display plinth':'#947644','exhibit plinth':'#947644','workshop table':'#8a5f3f','work table':'#8a5f3f','shared table':'#8a5f3f','meeting table':'#8a5f3f','movable panel':'#9a6b4c','coffee cart':'#754c32','display screen':'#2e4448'}
COLORS={'floor':'#b4936e','terrace':'#b7ad9d','roof':'#f0ede2','column':'#e9e5d9','core':'#65574d','core_part':'#8a7868','fireplace':'#49423d','glass':'#b6d9e7','ground':'#7e9b77','path':'#c9b99f','river':'#6ea9bd','tree':'#496f49','bookshop':'#a9c9e8','reading':'#f1c6a4','tea':'#d9b8a0','gallery':'#cbb7df','workshop':'#b6d7b0','entry':'#e8cfa7','exhibit':'#cbb7df','community':'#b6d7b0','archive':'#a9c9e8','atelier':'#f1c6a4','project':'#baa28a'}
def hexrgb(h): h=h.lstrip('#'); return [int(h[i:i+2],16) for i in (0,2,4)]
_mats={}
def material(key,alpha=1.0,rough=0.75,metal=0.0):
 k=(key,alpha,rough,metal)
 if k in _mats:return _mats[k]
 c=hexrgb(COLORS.get(key,key if key.startswith('#') else '#888888'))+[round(alpha*255)]
 p=PBRMaterial(name=key,baseColorFactor=c,metallicFactor=metal,roughnessFactor=rough)
 if alpha<1:p.alphaMode='BLEND';p.doubleSided=True
 m=TextureVisuals(material=p);_mats[k]=m;return m
class Model:
 def __init__(self,label): self.s=trimesh.Scene();self.label=label;self.names=[]
 def box(self,name,x0,y0,x1,y1,z0,z1,color,alpha=1.0,rough=.8,metal=0):
  m=trimesh.creation.box(extents=[x1-x0,y1-y0,z1-z0]);m.apply_translation([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2]);m.visual=material(color,alpha,rough,metal);self.s.add_geometry(m,node_name=name,geom_name=name);self.names.append(name)
 def cyl(self,name,x,y,r,z0,z1,color,alpha=1.0):
  m=trimesh.creation.cylinder(radius=r,height=z1-z0,sections=32);m.apply_translation([x,y,(z0+z1)/2]);m.visual=material(color,alpha);self.s.add_geometry(m,node_name=name,geom_name=name);self.names.append(name)
 def ico(self,name,x,y,z,r,color):
  m=trimesh.creation.icosphere(subdivisions=2,radius=r);m.apply_translation([x,y,z]);m.visual=material(color);self.s.add_geometry(m,node_name=name,geom_name=name);self.names.append(name)
 def add_shell(self):
  self.box('site.ground',-10,-25,36,22,-0.10,0,'ground');self.box('site.river',-10,-25,36,-10,-0.07,0.015,'river')
  self.box('site.path',4.8,-8.0,11.0,0.0,-0.02,0.025,'path')
  self.box('site.road',-10,15,36,19,-0.02,0.04,'#8a8b86')
  for i,(x,y) in enumerate([(-4,-3),(28,5),(27,-5),(-5,12),(29,12)]):
   self.cyl('site.tree.trunk.'+str(i),x,y,0.18,0,2.2,'core');self.ico('site.tree.canopy.'+str(i),x,y,3.1,1.35,'tree')
  self.box('existing.slab',0,0,L,D,0.56,FZ,'floor',rough=.7)
  self.box('existing.upperTerraceDeck',0,0,XT,D,FZ-0.015,FZ+0.015,'terrace')
  self.box('existing.roofSlab',0,0,L,D,RZ-0.16,RZ,'roof',rough=.65)
  for i,x in enumerate(COLX):
   for j,y in enumerate([0.16,D-0.16]):
    self.box(f'existing.column.{i+1}{"S" if j==0 else "N"}',x-0.075,y-0.075,x+0.075,y+0.075,0,RZ-0.16,'column',metal=.3,rough=.45)
  # simplified perimeter glazing / glass curtain wall, schematic panels
  self.box('existing.glass.south',XT,0.01,L,0.04,FZ,CZ,'glass',0.045,rough=.1)
  self.box('existing.glass.north',XT,D-0.04,L,D-0.01,FZ,CZ,'glass',0.045,rough=.1)
  self.box('existing.glass.west',XT-0.015,0,XT+0.015,D,FZ,CZ,'glass',0.045,rough=.1)
  self.box('existing.glass.east',L-0.02,0,L+0.02,D,FZ,CZ,'glass',0.045,rough=.1)
  x0,y0,x1,y1=CORE
  self.box('existing.coreBlock',x0,y0,x1,y1,FZ,CZ-0.02,'core',rough=.85)
  self.box('existing.core.frontInset',x0+0.25,y0-0.02,x1-0.25,y0+0.04,FZ+0.15,CZ-0.3,'core_part')
  self.box('existing.fireplace',14.72,5.55,15.72,5.86,FZ,1.75,'fireplace')
 def add_option(self,key):
  opt=G['options'][key]
  for zid,z in opt['zones'].items():
   x0,y0,x1,y1=z['rect']; self.box(f'{key}.zone.{zid}',x0+0.04,y0+0.04,x1-0.04,y1-0.04,FZ+0.008,FZ+0.032,z['color'],rough=.92)
  for f in opt['furniture']:
   h=f['h']; name=fid=f['id']
   if f['shape']=='box':
    x0,y0,x1,y1=f['rect'];self.box(name,x0,y0,x1,y1,FZ+0.035,FZ+0.035+h,FURN.get(f['kind'],'#6b7c86'),rough=.65)
   else:
    dx,dy=f['center']; self.cyl(name,dx,dy,f['radius'],FZ+0.035,FZ+0.035+h,FURN.get(f['kind'],'#6b7c86'))
  if key=='A':
   # removable west porch timber portal fins (outside glazed enclosure)
   for i in range(24):
    y=0.2+i*0.36; self.box(f'A.ext.fin.{i}',0.18,y,0.26,y+0.055,FZ,CZ-0.1,'#9b6d42',rough=.75)
  else:
   # removable amber translucent screens at east/south bays
   for i in range(6):
    x=19.0+i*0.72; self.box(f'B.ext.screen.{i}',x,0.0,x+0.57,0.025,FZ,CZ-0.5,'#d8a347',0.25)
  return self

def build(model_key):
 m=Model(model_key);m.add_shell()
 if model_key in ['A','B']:m.add_option(model_key)
 fp=OUT/f'{model_key}.glb'
 # For glTF viewers use standard Y-up: (x,y,z)_local -> (x,z,-y)
 from trimesh.transformations import rotation_matrix
 m.s.apply_transform(rotation_matrix(-math.pi/2,[1,0,0]))
 m.s.export(fp);loaded=trimesh.load(fp); 
 return {'file':fp.name,'bytes':fp.stat().st_size,'sha256':hashlib.sha256(fp.read_bytes()).hexdigest(),'nodes':len(m.names),'bounds':loaded.bounds.round(3).tolist(),'extents':loaded.extents.round(3).tolist(),'option':model_key if model_key in ['A','B'] else 'existing'}
res={'schema':'maibuild/alpha02/model-manifest/1','date':'2026-12-21','units':'metres; glTF units by convention','coordinateNote':'local x east along long axis, y north, z up; not georeferenced; schematic/survey-limited','tool':'trimesh 4.12.2 GLB; PBR colors; transparent glass BLEND (not physically simulated)','models':[build(k) for k in ['existing','A','B']],'limitations':['Simplified pavilion reconstruction: rectangular slab/roof, 8 columns, schematic perimeter glass, one core block; no verified doors/mullions/structure details.','Interior zone mats/furniture are design hypotheses, not measured. Option external fins/screens are reversible-concept diagrams, not approved heritage changes.','No construction/flood/egress/structural semantics. GLB for design review only.']}
(OUT/'model-manifest.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n');print('models',[(x['file'],x['bytes'],x['nodes']) for x in res['models']])
