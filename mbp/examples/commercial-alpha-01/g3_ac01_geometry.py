#!/usr/bin/env python3
"""G3 Shapely geometry experiment for synthetic AC-01 only. Uses installed shapely 2.0.7.
No production/cax data; outputs evidence JSON/SVG. Not an engineering geometry kernel claim."""
import json, sys, math
from pathlib import Path
from shapely.geometry import box, Polygon, mapping
from shapely.ops import unary_union

OUT = Path(sys.argv[1]) if len(sys.argv)>1 else Path('ac01-geometry.json')
interior = box(0,0,18,14); col=box(5.7,5.2,6.3,5.8); shaft=box(16.2,12.8,18,14)
net=interior.difference(col).difference(shaft)
A={'welcome':box(6.8,0,10.8,5),'retail':box(0,0,5.7,14),'cafe':box(12,4,18,12),'studio':unary_union([box(5.7,8,12,14),box(12,12,18,14).difference(shaft)]),'boh':box(12,0,18,4)}
B={'welcome':box(6.5,0,12,4),'retail':box(0,0,6.5,14).difference(col),'cafe':box(12,4,18,12),'boh':box(12,0,18,4),'studio':unary_union([box(6.5,8.5,12,14),box(12,12,18,14).difference(shaft)])}
def as_geojson(g):
    if g.geom_type=='Polygon': return {'type':'Polygon','coordinates':[[list(c) for c in g.exterior.coords]]+[[list(c) for c in r.coords] for r in g.interiors]}
    if g.geom_type=='MultiPolygon': return {'type':'MultiPolygon','coordinates':[[[list(c) for c in p.exterior.coords]]+[[list(c) for c in r.coords] for r in p.interiors] for p in g.geoms]}
    if g.geom_type=='MultiLineString': return {'type':'MultiLineString','coordinates':[[list(c) for c in l.coords] for l in g.geoms]}
    if g.geom_type=='LineString': return {'type':'LineString','coordinates':[list(c) for c in g.coords]}
    return mapping(g)
def check(D):
    us=unary_union(list(D.values())); circ=net.difference(us)
    overlaps=[]; out={}
    for i,(ki,gi) in enumerate(D.items()):
        for kj,gj in list(D.items())[i+1:]:
            a=gi.intersection(gj).area
            if a>1e-9: overlaps.append([ki,kj,a])
    stats={k:{'areaM2':round(g.area,2),'geomType':g.geom_type,'valid':g.is_valid} for k,g in D.items()}
    return {'zones':{k:as_geojson(v) for k,v in D.items()},'circulation':as_geojson(circ),'area':{'netUsableM2':round(net.area,2),'acceptedUnionM2':round(us.area,2),'circulationM2':round(circ.area,2),'sumWithCirculationM2':round(us.area+circ.area,2),'rangeMinSumM2':198,'rangeMaxSumM2':300},'stats':stats,'checks':{'allZonesInsideNet':us.difference(net).area<=1e-6,'obstacleIntersectionArea':round(us.intersection(col).area+us.intersection(shaft).area,9),'overlaps':overlaps,'circulationConnectedComponents':len(getattr(circ,'geoms',[circ])),'circulationIsValid':circ.is_valid,'grossEnvelopeM2':264.96,'netUsableM2':249.48,'coversNetExactly':abs((us.area+circ.area)-net.area)<=0.01},'circulationBounds':list(circ.bounds)}
res={'schema':'maibuild/commercial-alpha-01/geometry-experiment/1','tool':{'name':'shapely','version':'2.0.7'},'fixture':'AC-01 synthetic only, not real project','boundary':{'interiorRect':[0,0,18,14],'columnRect':[5.7,5.2,6.3,5.8],'shaftRect':[16.2,12.8,18,14],'netUsableM2':249.48,'assumedExternalWallM':0.2},'options':{'A':{'name':'Studio-led / 体验课程优先',**check(A)},'B':{'name':'Retail-led / 社区零售优先',**check(B)}},'conclusion':'Both are valid simple polygon partitions under Shapely; circulation each one connected component; no interior overlaps on these rectangle-derived geometries. Does NOT validate furniture/path/clearance/visibility/professional design.'}
Path(OUT).write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n')

def svg(opt):
    D=res['options'][opt]['zones']; C=res['options'][opt]['circulation']; W,H=720,570; sx=W/18; sy=H/14; pad=30
    colors={'welcome':'#ffe8b3','retail':'#b9d9ff','cafe':'#ffd6b5','studio':'#c7e6c1','boh':'#d9d9d9'}; names={'welcome':'WELCOME / 入口','retail':'RETAIL / 零售','cafe':'CAFE / 轻食','studio':'STUDIO / 课程','boh':'BOH / 后场'}
    def cx(p): return pad+p[0]*sx, pad+(14-p[1])*sy
    out=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H+80}" width="{W}" height="{H+80}"><rect width="100%" height="100%" fill="#fff"/>']
    # net outline / obstacle
    out.append(f'<rect x="{pad}" y="{pad}" width="{18*sx}" height="{14*sy}" fill="#f7f7f7" stroke="#333" stroke-width="2"/>')
    for k,g in D.items():
        # first polygon ring only (all shapes single polygon with optional hole? render all coords as path using evenodd)
        rings=[g['coordinates'][0]] if g['type']=='Polygon' else [p[0] for p in g['coordinates']]
        d=' '.join('M '+' L '.join(f'{cx(p)[0]:.1f},{cx(p)[1]:.1f}' for p in ring)+' Z' for ring in rings)
        out.append(f'<path d="{d}" fill="{colors[k]}" fill-rule="evenodd" stroke="#555" stroke-width="1.5"/>')
        # centroid rough from bbox center
        xs=[p[0] for ring in rings for p in ring]; ys=[p[1] for ring in rings for p in ring]; x=(min(xs)+max(xs))/2; y=(min(ys)+max(ys))/2
        tx,ty=cx((x,y)); out.append(f'<text x="{tx}" y="{ty}" font-size="14" text-anchor="middle" fill="#222">{names[k]}</text>')
    # circ draw lightly outline
    rings=[C['coordinates'][0]] if C['type']=='Polygon' else [p[0] for p in C['coordinates']]
    for ring in rings: out.append('<path d="'+'M '+' L '.join(f'{cx(p)[0]:.1f},{cx(p)[1]:.1f}' for p in ring)+' Z" fill="none" stroke="#777" stroke-dasharray="6 5" stroke-width="1"/>')
    # obstacle outline
    for r in [[5.7,5.2,6.3,5.8],[16.2,12.8,18,14]]:
        x,y=cx((r[0],r[3])); out.append(f'<rect x="{x}" y="{y}" width="{(r[2]-r[0])*sx}" height="{(r[3]-r[1])*sy}" fill="#444" fill-opacity=".75"/>')
    out.append(f'<text x="{pad}" y="{H+45}" font-size="16">AC-01 option {opt} — synthetic geometry only; areas m², dashed = circulation (Shapely remainder).</text>')
    out.append(f'<text x="{pad}" y="{H+65}" font-size="13">net=249.48 m²; gross=264.96 (assumed 0.20m wall); zone areas: '+', '.join(f'{k} {v["areaM2"]}' for k,v in res['options'][opt]['stats'].items())+f'; circulation {res["options"][opt]["area"]["circulationM2"]}.</text></svg>')
    return ''.join(out)

html='<!doctype html><meta charset="utf-8"><title>AC-01 option plans (synthetic)</title><style>body{font-family:system-ui;max-width:1500px;margin:20px auto;display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:0 20px} h1{grid-column:1/-1} .note{grid-column:1/-1;color:#555}</style><h1>AC-01 — two synthetic concept plans (NOT construction/regulatory evidence)</h1><p class="note">Only 2D display of simple rectilinear polygons from Shapely experiment. No furniture/route/visibility collision proved here. Unknown real site/operations. Same Design Core objects: this is not AC-01 "ACCEPTED".</p>'+''.join(f'<section><h2>Option {o}</h2>{svg(o)}</section>' for o in ['A','B'])
Path(str(OUT).replace('ac01-geometry.json','ac01-plans.html')).write_text(html)
print('geometry evidence written',OUT)
