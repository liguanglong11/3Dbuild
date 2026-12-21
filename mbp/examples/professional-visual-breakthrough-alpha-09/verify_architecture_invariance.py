import bpy,sys,hashlib,json
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]; out=args[0]
paths={'original':args[1],'route_a':args[2],'route_b':args[3]}
def isarch(n): return n in ('ceiling','door.frame') or n.startswith(('floor.','wall.','glass.','mull.','column.'))
def bound(o):
    vs=[o.matrix_world@Vector(c) for c in o.bound_box]; return [[round(min(v[i] for v in vs),5),round(max(v[i] for v in vs),5)] for i in range(3)]
def geo_hash(o):
    h=hashlib.sha256(); me=o.data
    h.update(str((len(me.vertices),len(me.polygons))).encode())
    for v in me.vertices: h.update((f'{v.co.x:.5f},{v.co.y:.5f},{v.co.z:.5f};').encode())
    return h.hexdigest()[:16]
res={}
for k,p in paths.items():
    bpy.ops.wm.open_mainfile(filepath=p); sc=bpy.context.scene
    arch={o.name:{'bounds':bound(o),'geo_hash':geo_hash(o)} for o in bpy.data.objects if o.type=='MESH' and isarch(o.name)}
    allmesh={o.name:{'bounds':bound(o)} for o in bpy.data.objects if o.type=='MESH'}
    cams={o.name:{'loc':[round(x,4) for x in o.location],'lens':round(o.data.lens,3)} for o in bpy.data.objects if o.type=='CAMERA'}
    res[k]={'arch_count':len(arch),'arch':arch,'mesh_count':len(allmesh),'mesh_names':sorted(allmesh),'cams':cams}
base=res['original']
outj={'original_arch_count':base['arch_count'],'route_a_arch_matches':all(res['route_a']['arch'].get(n)==v for n,v in base['arch'].items()),'route_b_arch_matches':all(res['route_b']['arch'].get(n)==v for n,v in base['arch'].items()),'route_a_mesh_set_matches_original':res['route_a']['mesh_names']==base['mesh_names'],'route_a_mesh_count':res['route_a']['mesh_count'],'route_b_mesh_count':res['route_b']['mesh_count'],'camera_original':base['cams'],'camera_route_a':res['route_a']['cams'],'camera_route_b':res['route_b']['cams'],'note':'geometry hash = sha256 prefix over vertex count/polygon count and 5-decimal vertex coords in mesh local space'}
Path(out).write_text(json.dumps(outj,indent=2)+'\n'); print('PROOF',outj['original_arch_count'],outj['route_a_arch_matches'],outj['route_b_arch_matches'],outj['route_a_mesh_set_matches_original'])
