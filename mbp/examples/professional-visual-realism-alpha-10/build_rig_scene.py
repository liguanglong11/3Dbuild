#!/usr/bin/env python3
"""Route C: place a CC0 rigged character (65-bone Quaternius base, Walk_Loop) in KILN & CO.
Uses existing animation only; no procedural human modelling.
Run: Blender -b route_b_base.blend --python build_rig_scene.py -- OUTDIR GLB ACTION FRAME
"""
import bpy, sys, math
from pathlib import Path
from mathutils import Vector

BASE = Path(__file__).resolve().parent
A = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(A[0]); GLB = Path(A[1]); ACTION = A[2] if len(A) > 2 else "Walk_Loop"; FRAME = int(A[3]) if len(A) > 3 else 15
LIB = Path(A[4]) if len(A) > 4 else None; ROT = float(A[5]) if len(A) > 5 else -150.0
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(BASE / "renders/route_b_base.blend"))
sc = bpy.context.scene

bpy.ops.import_scene.gltf(filepath=str(GLB))
new = list(bpy.context.selected_objects)
arm = next(o for o in new if o.type == "ARMATURE")
if LIB:
    bpy.ops.import_scene.gltf(filepath=str(LIB))
    for o in bpy.context.selected_objects:
        if o.type == "MESH": o.hide_render = True
for o in new:
    if o.type == "MESH" and o.name == "Icosphere":
        o.hide_render = True
# assign the packaged action, set the chosen frame
arm.animation_data_create()
if ACTION in bpy.data.actions:
    arm.animation_data.action = bpy.data.actions[ACTION]
else:
    print("ACTIONS", [a.name for a in bpy.data.actions])
sc.frame_set(FRAME)

# Locate the figure at the gallery aisle, facing the hero camera; GLB coordinates are metres with feet at z~0.
arm.location = (13.5, 2.42, 0.0)
arm.rotation_euler = (0, 0, math.radians(ROT))
bpy.context.view_layer.update()

# Aux cameras
def cam(name, loc, target, lens):
    cd = bpy.data.cameras.new(name); cd.lens = lens
    ob = bpy.data.objects.new(name, cd); sc.collection.objects.link(ob); ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cd.dof.use_dof = True; cd.dof.focus_distance = (Vector(target) - Vector(loc)).length; cd.dof.aperture_fstop = 4.0
    return ob

cam("C10_cam_mid", (11.35, 1.55, 1.45), (13.5, 2.42, 1.05), 38.0)
cam("C10_cam_near", (12.67, 1.99, 1.56), (13.5, 2.42, 1.58), 60.0)

sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 24; sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
sc.render.resolution_x = 1200; sc.render.resolution_y = 768; sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"; sc.view_settings.exposure = 2.0; sc.cycles.seed = 7
for nm, camname in [("C_rig_far_hero", "cam.hero"), ("C_rig_mid", "C10_cam_mid"), ("C_rig_near", "C10_cam_near")]:
    sc.camera = bpy.data.objects[camname]; sc.render.filepath = str(OUT / (nm + ".png")); bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "C_rig_scene.blend"))
print("A10_RIG_DONE", ARM := arm.name, FRAME, "actions", [a.name for a in bpy.data.actions])
