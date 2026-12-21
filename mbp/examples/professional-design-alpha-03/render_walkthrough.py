import bpy,sys,os,time,math
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]; OUT=Path(args[0]); OUT.mkdir(parents=True,exist_ok=True)
N=int(args[1]) if len(args)>1 else 150
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=4; sc.cycles.use_denoising=True
sc.cycles.max_bounces=4; sc.cycles.transmission_bounces=4; sc.cycles.transparent_max_bounces=6
sc.render.resolution_x=720; sc.render.resolution_y=405; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'
cam=bpy.data.objects['cam.interior']; bpy.context.view_layer.objects.active=cam; cam.select_set(True); sc.camera=cam
# actual continuous camera path designed to avoid major furniture: outside approach → threshold → bookshop aisle → tea bar
loc=[(6.7,-10.0,2.35),(7.0,-4.0,2.2),(7.2,-.3,1.82),(7.5,1.35,1.70),(8.2,2.9,1.68),(11.0,3.0,1.65),(14.3,2.75,1.64),(16.2,1.85,1.63),(17.4,1.75,1.62),(19.8,1.7,1.58)]
tgt=[(11.0,4.1,1.9),(10.8,3.8,1.8),(10.4,3.2,1.55),(11.4,3.2,1.45),(12.8,3.15,1.40),(14.4,2.8,1.35),(16.8,2.2,1.35),(18.4,1.5,1.22),(19.5,1.3,1.15),(21.3,1.05,1.08)]
# repeat interpolation between control points; N frames include 1 sec hold at start and end via gentle easing
def interp(karr,t):
 x=t*(len(karr)-1); i=min(len(karr)-1,int(x)); j=min(len(karr)-1,i+1); f=x-i; f=f*f*(3-2*f); return tuple(karr[i][q]*(1-f)+karr[j][q]*f for q in range(3))
cam.data.lens=20
for i in range(N):
 t=i/max(1,N-1); p=interp(loc,t); q=interp(tgt,t); cam.location=p; cam.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=str(OUT/f'walk_{i:04d}.png'); t0=time.time(); bpy.ops.render.render(write_still=True); print('WFRAME',i,round(time.time()-t0,1),flush=True)
print('WALK_DONE')
