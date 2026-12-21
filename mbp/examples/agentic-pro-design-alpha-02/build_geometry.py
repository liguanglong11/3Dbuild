#!/usr/bin/env python3
"""Alpha-02 geometry & option definitions for the Edith Farnsworth House adaptive-reuse CONCEPT.
All coordinates are schematic metres derived from the public-domain HABS drawing, not a survey.
Run with /tmp/a02_venv/bin/python; uses Shapely for area/inside checks only."""
import sys, json, math
from pathlib import Path
from shapely.geometry import box, Point, LineString
from shapely.ops import unary_union
from collections import deque

OUT = Path(sys.argv[1]) if len(sys.argv)>1 else Path('geometry.json')
L, D = 23.57, 8.74
FLOOR_Z, CEIL_Z, CORNICE_Z = 0.71, 3.58, 4.11
TERRACE_X = 4.99
CORE = (11.0, 5.8, 18.4, 8.74)
COL_X = [1.0, 7.7, 14.4, 21.1]

def R(x0,y0,x1,y1): return box(x0,y0,x1,y1)
interior = R(TERRACE_X,0,L,D); core = R(*CORE); available = interior.difference(core)

# design programs; x/y rectangles in metres, derived by the LLM agent and checked here.
A = {
 'entry':      {'rect':(5.0,0.0,7.4,2.2),   'label':'Entrance / 入口门厅','color':'#e8cfa7'},
 'bookshop':   {'rect':(5.0,2.2,16.0,5.6),  'label':'Design bookshop / 设计书店','color':'#a9c9e8'},
 'reading':    {'rect':(5.0,5.6,11.0,8.74), 'label':'River reading room / 临河阅读','color':'#f1c6a4'},
 'tea':        {'rect':(16.0,0.0,L,3.6),    'label':'Tea bar / 茶饮吧','color':'#d9b8a0'},
 'gallery':    {'rect':(16.0,3.6,L,5.8),    'label':'Displays & gallery / 展陈','color':'#cbb7df'},
 'workshop':   {'rect':(18.4,5.8,L,8.74),   'label':'Workshop / 工坊','color':'#b6d7b0'},
}
B = {
 'entry':      {'rect':(5.0,0.0,8.2,2.0),   'label':'Entry / info / 入口服务','color':'#e8cfa7'},
 'exhibit':    {'rect':(5.0,2.0,13.2,5.8),  'label':'Exhibition / community market','color':'#cbb7df'},
 'community':  {'rect':(5.0,5.8,11.0,8.74), 'label':'Community workshop / 共享工坊','color':'#b6d7b0'},
 'archive':    {'rect':(13.2,2.0,18.4,5.8), 'label':'Design archive / 资料库','color':'#a9c9e8'},
 'tea':        {'rect':(18.4,0.0,L,3.1),    'label':'Coffee cart / 咖啡吧','color':'#d9b8a0'},
 'atelier':    {'rect':(18.4,3.1,L,5.8),    'label':'Atelier / 创作长桌','color':'#f1c6a4'},
 'project':    {'rect':(18.4,5.8,L,8.74),   'label':'Project room / 小会议室','color':'#baa28a'},
}

def F(name,kind,shape,geom,note='design assumption'):
 return {'id':name,'kind':kind,'shape':shape,**geom,'note':note,'status':'DESIGN_ASSUMPTION'}
# furniture (simple diagrammatic; not an ergonomic or fire-code layout)
Afun=[
 F('A.entry.desk','info desk','box',{'rect':(5.3,0.5,6.5,1.3),'h':1.05}),
 F('A.shelf.1','book shelf','box',{'rect':(5.4,4.8,10.2,5.25),'h':1.8}),
 F('A.shelf.2','book shelf','box',{'rect':(12.6,4.8,15.7,5.25),'h':1.8}),
 F('A.shelf.3','book shelf','box',{'rect':(10.7,4.15,11.0,5.5),'h':1.8}),
 F('A.read.chair.1','lounge chair','box',{'rect':(5.6,6.1,6.6,6.7),'h':0.8}),
 F('A.read.chair.2','lounge chair','box',{'rect':(6.1,7.6,7.1,8.2),'h':0.8}),
 F('A.read.chair.3','lounge chair','box',{'rect':(8.7,6.2,9.7,6.8),'h':0.8}),
 F('A.read.table','side table','box',{'rect':(7.4,6.1,8.2,6.9),'h':0.55}),
 F('A.tea.counter','tea counter','box',{'rect':(16.4,0.4,21.1,1.15),'h':1.1}),
 F('A.tea.table.1','round table','circle',{'center':(17.4,2.5),'radius':0.48,'h':0.75}),
 F('A.tea.table.2','round table','circle',{'center':(20.0,2.5),'radius':0.48,'h':0.75}),
 F('A.gallery.plinth.1','display plinth','box',{'rect':(16.6,4.2,17.5,4.9),'h':1.0}),
 F('A.gallery.plinth.2','display plinth','box',{'rect':(18.0,4.3,18.9,5.0),'h':1.0}),
 F('A.workshop.table.1','workshop table','box',{'rect':(19.0,6.2,22.2,7.5),'h':0.78}),
 F('A.workshop.table.2','workshop table','box',{'rect':(19.0,7.8,21.2,8.4),'h':0.78}),
]
Bfun=[
 F('B.entry.counter','info counter','box',{'rect':(5.4,0.4,6.7,1.0),'h':1.05}),
 F('B.exhibit.plinth.1','exhibit plinth','box',{'rect':(5.5,2.5,6.6,3.2),'h':1.0}),
 F('B.exhibit.plinth.2','exhibit plinth','box',{'rect':(8.2,3.9,9.3,4.6),'h':1.0}),
 F('B.exhibit.panel.1','movable panel','box',{'rect':(10.2,2.4,10.35,4.7),'h':2.1}),
 F('B.exhibit.panel.2','movable panel','box',{'rect':(11.7,2.3,11.85,4.5),'h':2.1}),
 F('B.archive.shelf.1','book shelf','box',{'rect':(13.4,4.9,17.8,5.35),'h':1.8}),
 F('B.archive.shelf.2','book shelf','box',{'rect':(13.4,2.3,17.8,2.75),'h':1.8}),
 F('B.community.table.1','work table','box',{'rect':(6.0,6.3,10.4,7.4),'h':0.78}),
 F('B.community.table.2','work table','box',{'rect':(6.2,8.0,9.8,8.5),'h':0.78}),
 F('B.tea.cart','coffee cart','box',{'rect':(18.8,0.4,21.0,1.15),'h':1.1}),
 F('B.atelier.table','shared table','box',{'rect':(19.0,3.7,22.5,4.9),'h':0.78}),
 F('B.project.table','meeting table','box',{'rect':(19.2,6.4,22.2,7.6),'h':0.78}),
 F('B.project.screen','display screen','box',{'rect':(22.9,5.9,23.05,7.4),'h':1.8}),
]
# interior/exterior proposal measures (reversible, schematic, not structural)
proposal = {
 'A': {'concept':'The River Reading Room / 河畔阅读客厅','furniture':Afun,
       'exterior':['removable timber fin-portal at west porch — schematic','warm low signage band, no fixing to historic glazing'],
       'circulation_note':'one broad river-side aisle; entry opens to bookshop before café.'},
 'B': {'concept':'The Community Design Atelier / 社区设计工坊','furniture':Bfun,
       'exterior':['removable amber translucent screen at east bays — schematic','open workshop threshold to terrace, no permanent façade change'],
       'circulation_note':'entry → exhibition/archive → workshop; café cart as social edge.'},
}

def check(D):
 z={k:R(*v['rect']) for k,v in D.items()}; u=unary_union(list(z.values())); overlaps=[]
 for i,(ka,ga) in enumerate(z.items()):
  for kb,gb in list(z.items())[i+1:]:
   if ga.intersection(gb).area>1e-8: overlaps.append([ka,kb,ga.intersection(gb).area])
 return {'zoneAreasM2':{k:round(g.area,2) for k,g in z.items()},'zoneSumM2':round(u.area,2),'availableM2':round(available.area,2),'circulationResidualM2':round(available.difference(u).area,2),'allInsideAvailable':u.difference(available).area<1e-6,'overlaps':overlaps,'residualPolygon':available.difference(u).geoms if False else None,'zonesCoverAvailPlusResidual':abs(u.area+available.difference(u).area-available.area)<1e-6}

def bfs_path(start,target,step=0.1):
 # grid within available; only for schematic reachability, not fire egress
 xs=[x/10 for x in range(50,int(L*10)+1)]; ys=[y/10 for y in range(0,int(D*10)+1)]
 def inside(pt): return available.contains(Point(pt)) or available.touches(Point(pt))
 start=(round(start[0]*10),round(start[1]*10)); target=(round(target[0]*10),round(target[1]*10))
 q=deque([start]); prev={start:None}; dirs=[(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]
 while q:
  p=q.popleft()
  if p==target: break
  for dx,dy in dirs:
   n=(p[0]+dx,p[1]+dy)
   if n in prev: continue
   if not (50<=n[0]<=int(L*10) and 0<=n[1]<=int(D*10)): continue
   if not inside((n[0]/10,n[1]/10)): continue
   prev[n]=p; q.append(n)
 if target not in prev: return None
 path=[]; p=target
 while p is not None: path.append([p[0]/10,p[1]/10]); p=prev[p]
 return path[::-1]

out={'schema':'maibuild/alpha02/source-geometry/1','date':'2026-12-21','case':'Edith Farnsworth House — hypothetical adaptive-reuse concept (not commissioned, not heritage approval)',
 'units':'metres','coordinateSystem':'origin at SW corner of roofed/terrace slab; x along long east-west axis (east positive); y north; z from lower terrace=0; local schematic not georeferenced',
 'sources':{'drawing':'HABS 02_General Arrangement Plan / 04_General Arrangement Sections (public domain; local copies in sources/habs)','overall':[23.57,8.74],'publishedInteriorAreaM2':'about 139.4 (1,500 sq ft) per secondary sources; not survey','derivedInteriorEnvelopeM2':round(interior.area,2),
            'derivation':'rect 23.57×8.74 includes west porch/terrace; enclosure start x=4.99 assumed from HABS 16ft4 dims; core box 11.0..18.4 x 5.8..8.74 approx from image; not survey'},
 'existing':{'overallRect':[0,0,L,D],'upperTerraceRect':[0,0,TERRACE_X,D],'interiorEnvelopeRect':[TERRACE_X,0,L,D],'coreApproxRect':list(CORE),'coreAreaM2':round(core.area,2),'coreGapNote':'core encloses existing baths/mechanical/kitchen; partitions not modeled. Its extent is approximate from drawing, not survey.',
             'zLevelsMAboveLowerTerrace':{'lowerTerrace':0.0,'mainFloorTop':FLOOR_Z,'ceiling':CEIL_Z,'corniceTop':CORNICE_Z},'columns':[{'id':f'COL-{i+1}','x':x,'y':0.16,'z0':0,'z1':CORNICE_Z} for i,x in enumerate(COL_X)]+[{'id':f'COL-{i+5}','x':x,'y':D-0.16,'z0':0,'z1':CORNICE_Z} for i,x in enumerate(COL_X)],
             'slabThicknessAssumedM':0.15,'roofThicknessAssumedM':0.16,'glass':'full-height perimeter glazing assumed from HABS elevations; panel divisions schematic; doors/operable sashes NOT verified'},
 'options':{}}
for key,Dz in [('A',A),('B',B)]:
 c=check(Dz); entry=(5.2,0.8); pts=[(0.5*(v['rect'][0]+v['rect'][2]),0.5*(v['rect'][1]+v['rect'][3])) for v in Dz.values()]
 # simpler path lookup keyed by zone name
 paths={k:bfs_path(entry,(0.5*(v['rect'][0]+v['rect'][2]),0.5*(v['rect'][1]+v['rect'][3]))) for k,v in Dz.items()}
 out['options'][key]={'title':proposal[key]['concept'],'zones':{k:{'label':v['label'],'rect':list(v['rect']),'color':v['color'],'areaM2':round(R(*v['rect']).area,2)} for k,v in Dz.items()},'furniture':proposal[key]['furniture'],'exteriorMeasures':proposal[key]['exterior'],'circulationNote':proposal[key]['circulation_note'],'checks':c,'pathsApproxFromEntry':paths,'pathLengthsM':{k:round(sum(math.dist(p[i],p[i+1]) for i in range(len(p)-1)),2) if p else None for k,p in paths.items()}}
out['assumptions']=['All option layouts/furniture are AI design hypotheses for a synthetic adaptive-reuse prompt; no client, site visit, measured survey, heritage/landmark approval or code review.',
 'Existing reconstruction is simplified: rectangular slab/roof, 8 columns, one core block, schematic glass; geometric fidelity limited to ~0.1m claim only at envelope datum from drawing, NOT field measurement.',
 'No dimensions from photos; all dimensions from HABS annotations (or simple reading of drawing geometry). Core/furniture dimensions are estimates.',
 'No flood-plain, structural, life-safety, accessibility, heritage or construction approval. Flood risk makes real commercial use a major question.',
 'Site plan is schematic; no authoritative parcel boundary or survey. 60-acre site figure is a published description, not area calculation.']
OUT.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('wrote',OUT,'A sum',out['options']['A']['checks']['zoneSumM2'],'resid',out['options']['A']['checks']['circulationResidualM2'],'B sum',out['options']['B']['checks']['zoneSumM2'])
