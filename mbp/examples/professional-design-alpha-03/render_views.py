import bpy,sys,time,os
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]; OUT=Path(args[0]); views=args[1].split(','); rx=int(args[2]); ry=int(args[3]); samples=int(args[4]); prefix=args[5] if len(args)>5 else 'render'
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True
sc.render.resolution_x=rx; sc.render.resolution_y=ry; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'
for v in views:
 sc.camera=bpy.data.objects['cam.'+v]
 # for 'dusk' camera views, lower world and warm lights still on; use same camera as exterior for now
 if v=='dusk':
  sc.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.09
  try: sc.view_settings.exposure=-0.5
  except Exception: pass
 sc.render.filepath=str(OUT/f'{prefix}-{v}.png'); t=time.time(); bpy.ops.render.render(write_still=True); print('RENDERED',v,round(time.time()-t,1),'s')
