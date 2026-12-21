#!/usr/bin/env python3
"""Render 16 sampled frames of the CC0 rigged pedestrian Walk_Loop for a dynamic preview.
Clearly not a full walkthrough/promo. Opens the saved C_rig_scene.blend.
"""
import bpy,sys,time,json
from pathlib import Path
S=Path(__file__).resolve().parent; OUT=Path(sys.argv[sys.argv.index('--')+1]) if sys.argv[sys.argv.index('--')+1:] else S/'renders/walk_preview'
OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(S/'renders/route_c/C_rig_scene.blend'))
sc=bpy.context.scene; sc.camera=bpy.data.objects['C10_cam_mid']; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=6
sc.cycles.use_denoising=True; sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=0.05
sc.render.resolution_x=800; sc.render.resolution_y=450; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'; sc.view_settings.exposure=2.0
frames=[0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30]; log={'frames':[],'source':'C_rig_scene.blend','action':'Walk_Loop','note':'16 sampled frames, 12 fps playback (1.33s looped twice); not a walkthrough or promo'}
for i,f in enumerate(frames):
 sc.frame_set(f); sc.render.filepath=str(OUT/f'walk_{i:02d}.png'); t=time.time(); bpy.ops.render.render(write_still=True); log['frames'].append({'i':i,'frame':f,'seconds':round(time.time()-t,1)}); print('WALKFRAME',i,f,flush=True)
(OUT/'walk-log.json').write_text(json.dumps(log,indent=2)+'\n'); print('WALK_PREVIEW_DONE')
