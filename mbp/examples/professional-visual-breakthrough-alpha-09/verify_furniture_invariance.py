import bpy,sys,json,re
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]; design=json.load(open(args[0])); out=args[1]
# bbox center helper (bound box in world)
def ctr(o):
 vs=[o.matrix_world@Vector(c) for c in o.bound_box]; return [(min(v[i] for v in vs)+max(v[i] for v in vs))/2 for i in range(3)]
def dims(o):
 vs=[o.matrix_world@Vector(c) for c in o.bound_box]; return [max(v[i] for v in vs)-min(v[i] for v in vs) for i in range(3)]
tpl={'bench':'A09.bench.{i}.top','stool':'A09.stool.{i}.{seat}','shelf':'A09.shelf.{i}.top','wheel':'A09.wheel.{i}.base','kiln':'A09.kiln.{i}.body','rack':'A09.rack.{i}.level0','table':'A09.table.{i}.top','chair':'A09.chair.{i}.seat','counter':'A09.counter.{i}.top','backbar':'A09.backbar.{i}.base','plinth':'A09.plinth.{i}.body','desk':'A09.desk.{i}.top','wc':'A09.wc.{i}.base','basin':'A09.basin.{i}.top','sink':'A09.sink.{i}.cabinet','locker':'A09.locker.{i}.body'}
rows=[]; ok=True; pi=0
for i,f in enumerate(design['furniture'],1):
 k=f['kind']
 if k=='plant':
  pi+=1; o=bpy.data.objects.get(f'A09.plant.{pi}')
  if o: err=max(abs(o.location.x-f['x']),abs(o.location.y-f['y'])); rows.append({'idx':i,'kind':k,'obj':o.name,'center_error_xy':round(err,4),'ok':err<0.021})
  else: rows.append({'idx':i,'kind':k,'ok':False}); ok=False
  continue
 name=tpl[k].format(i=i,seat=('cushion' if f.get('zone')=='tea_bar' else 'seat'))
 o=bpy.data.objects.get(name)
 if not o: rows.append({'idx':i,'kind':k,'obj':name,'ok':False}); ok=False; continue
 c=ctr(o); err=max(abs(c[0]-f['x']),abs(c[1]-f['y']))
 row={'idx':i,'kind':k,'zone':f.get('zone'),'obj':name,'center_error_xy':round(err,4),'ok':err<0.021}
 if k in ('bench','shelf','table','plinth','rack'):
  dd=dims(o); row['size_diff']=[round(dd[0]-f['w'],3),round(dd[1]-f['d'],3),round(dd[2]-f['h'],3)]
  row['size_ok']=abs(dd[0]-f['w'])<.021 and abs(dd[1]-f['d'])<.021
  if not row['size_ok']: row['ok']=False
 if not row['ok']: ok=False
 rows.append(row)
res={'design_furniture_count':len(design['furniture']),'checked':len(rows),'all_anchor_checks_pass':ok,'max_center_error_m':max(r.get('center_error_xy',0) for r in rows),'plants_checked':pi,'rows':rows,'method':'design.json x/y compared with route_b mesh bounding-box centre for the named top-level component (or plant location); tolerance 0.021 m; main horizontal surfaces for bench/shelf/table/plinth/rack must also match w/d within 0.021 m. Does not prove absence of every possible prop/style change; architecture is separately checked bit-for-bit in architecture-invariance.json.'}
open(out,'w').write(json.dumps(res,indent=2,ensure_ascii=False)+'\n'); print('FURN_PROOF',ok,len(rows),res['max_center_error_m'])
