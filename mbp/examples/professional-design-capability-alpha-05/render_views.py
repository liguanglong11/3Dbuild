import bpy,sys,time
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]; OUT=Path(args[0]); views=args[1].split(','); rx=int(args[2]); ry=int(args[3]); samples=int(args[4]); prefix=args[5]
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True
sc.render.resolution_x=rx; sc.render.resolution_y=ry; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'
if 'axon' in views:
    for o in bpy.data.objects:
        if o.name.startswith('ceiling'): o.hide_render=True
for v in views:
    sc.camera=bpy.data.objects['cam.'+v]; sc.render.filepath=str(OUT/f'{prefix}-{v}.png'); t=time.time(); bpy.ops.render.render(write_still=True); print('RENDERED',v,round(time.time()-t,1),flush=True)
