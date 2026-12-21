import bpy,sys,time,math
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]; OUT=Path(args[0]); mode=args[1]; N=int(args[2]); rx=int(args[3]); ry=int(args[4]); samples=int(args[5])
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True
sc.cycles.max_bounces=4; sc.cycles.transmission_bounces=4; sc.render.resolution_x=rx; sc.render.resolution_y=ry
sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'
def interp(k,t):
    x=t*(len(k)-1); i=min(len(k)-1,int(x)); j=min(i+1,len(k)-1); a=x-i; a=a*a*(3-2*a)
    return tuple(k[i][q]*(1-a)+k[j][q]*a for q in range(3))
cam=bpy.data.objects['cam.entry']; sc.camera=cam
if mode=='walk':
    loc=[(7.0,14.6,1.62),(9.9,14.2,1.62),(14.0,14.2,1.62),(20.0,14.2,1.62),(26.0,13.6,1.62),(25.2,11.0,1.62),(23.2,10.4,1.62),(24.5,8.7,1.60)]
    tgt=[(11.0,12.5,1.25),(20.0,13.0,1.20),(22.0,13.0,1.20),(27.0,12.0,1.15),(16.0,10.5,1.15),(11.0,7.5,1.05),(24.2,7.6,1.05),(24.2,7.45,1.00)]
    cam.data.lens=20
    for i in range(N):
        t=i/max(1,N-1); p=interp(loc,t); q=interp(tgt,t)
        cam.location=p; cam.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=str(OUT/f'walk_{i:04d}.png'); t0=time.time(); bpy.ops.render.render(write_still=True)
        if i%20==0: print('WFRAME',i,round(time.time()-t0,1),flush=True)
    print('WALK_DONE')
else:
    shots={'bar':[(9.0,12.4,1.45),(6.0,11.6,1.45)],'pass':[(15.5,10.4,1.55),(12.0,9.0,1.55)],
           'dining':[(11.0,10.6,1.50),(14.5,10.9,1.50)],'axon':[(30.0,-9.0,16.0),(27.0,-10.5,15.0)]}
    tgt={'bar':(2.5,10.7,1.15),'pass':(11.0,7.0,1.05),'dining':(24.0,12.6,1.20),'axon':(14.0,7.5,0.6)}
    lens={'bar':26,'pass':28,'dining':22,'axon':28}
    for name,pts in shots.items():
        for o in bpy.data.objects:
            if o.name.startswith('ceiling'): o.hide_render=(name=='axon')
        cam.data.lens=lens[name]
        for i in range(N):
            t=i/max(1,N-1); p=interp(pts,t); q=tgt[name]
            cam.location=p; cam.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler()
            sc.render.filepath=str(OUT/f'{name}_{i:04d}.png'); t0=time.time(); bpy.ops.render.render(write_still=True)
            if i%20==0: print('PFRAME',name,i,round(time.time()-t0,1),flush=True)
    print('PROMO_MOVES_DONE')
