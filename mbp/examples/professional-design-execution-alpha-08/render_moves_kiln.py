import bpy,sys,time
from pathlib import Path
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; OUT=Path(a[0]); mode=a[1]; N=int(a[2]); rx=int(a[3]); ry=int(a[4]); spp=int(a[5])
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=spp; sc.cycles.use_denoising=True
sc.cycles.max_bounces=3; sc.cycles.transmission_bounces=3; sc.render.resolution_x=rx; sc.render.resolution_y=ry
sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'
def interp(k,t):
    x=t*(len(k)-1); i=min(len(k)-1,int(x)); j=min(i+1,len(k)-1); f=x-i; f=f*f*(3-2*f)
    return tuple(k[i][q]*(1-f)+k[j][q]*f for q in range(3))
cam=bpy.data.objects['cam.hero']; sc.camera=cam; cam.data.lens=20
if mode=='walk':
    loc=[(10.0,-1.2,1.6),(10.0,1.2,1.6),(13.0,2.2,1.6),(17.5,2.4,1.6),(14.0,3.6,1.6),(11.0,2.6,1.6),(9.5,1.2,1.6),(7.2,2.0,1.6),(4.0,2.0,1.6),(3.0,4.4,1.6),(3.0,6.2,1.6),(5.5,8.5,1.6),(7.2,10.5,1.6),(9.5,10.8,1.6)]
    tgt=[(10.0,4.0,1.4),(13.5,3.0,1.3),(18.0,2.6,1.2),(13.0,5.0,1.3),(11.0,2.0,1.3),(8.0,2.0,1.3),(6.0,2.4,1.3),(2.0,3.0,1.2),(2.0,4.2,1.2),(4.0,7.0,1.2),(6.0,8.0,1.2),(9.5,7.0,1.2),(12.0,10.5,1.1),(15.0,10.8,1.1)]
    for i in range(N):
        t=i/max(1,N-1); p=interp(loc,t); q=interp(tgt,t)
        cam.location=p; cam.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=str(OUT/f'walk_{i:04d}.png'); t0=time.time(); bpy.ops.render.render(write_still=True)
        if i%20==0: print('W',i,round(time.time()-t0,1),flush=True)
    print('WALK_DONE')
else:
    shots={'tea':[(6.0,1.2,1.45),(3.4,1.6,1.45)],'gallery':[(18.6,0.9,1.5),(15.2,1.2,1.5)],
           'studio':[(1.2,5.8,1.55),(3.4,6.4,1.55)],'axon':[(24.0,-9.0,17.0),(20.0,-10.5,16.0)]}
    tgt={'tea':(2.0,3.8,1.1),'gallery':(12.5,3.2,1.1),'studio':(8.5,7.5,1.1),'axon':(10.0,6.0,0.5)}
    lens={'tea':26,'gallery':24,'studio':22,'axon':30}
    for name,pts in shots.items():
        for o in bpy.data.objects:
            if o.name=='ceiling': o.hide_render=(name=='axon')
        cam.data.lens=lens[name]
        for i in range(N):
            t=i/max(1,N-1); p=interp(pts,t); q=tgt[name]
            cam.location=p; cam.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler()
            sc.render.filepath=str(OUT/f'{name}_{i:04d}.png'); t0=time.time(); bpy.ops.render.render(write_still=True)
            if i%12==0: print('P',name,i,round(time.time()-t0,1),flush=True)
    print('PROMO_DONE')
