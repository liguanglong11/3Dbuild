#!/usr/bin/env python3
"""Render Alpha 08 scene (original procedural materials/lights) through the frozen Alpha 09
benchmark cameras. This is the controlled "same-camera, old look" comparator, not a new design.

Run: Blender -b ORIGINAL.blend --python render_control.py -- benchmark.json OUTDIR VIEWS RX RY SPP PREFIX
"""
import bpy, sys, json, time
from pathlib import Path
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
BENCH, OUT, VIEWS, RX, RY, SPP, PREFIX = args[:7]
OUT = Path(OUT); OUT.mkdir(parents=True, exist_ok=True)
B = json.loads(Path(BENCH).read_text()); sc = bpy.context.scene
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = int(SPP)
sc.cycles.use_denoising = True
sc.render.resolution_x = int(RX); sc.render.resolution_y = int(RY); sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
for v in VIEWS.split(","):
    spec = B["views"][v]
    ob = bpy.data.objects["cam." + v]
    ob.location = spec["loc"]; ob.data.lens = spec["lens_mm"]
    ob.rotation_euler = (Vector(spec["target"]) - Vector(spec["loc"])).to_track_quat("-Z", "Y").to_euler()
    ob.data.dof.use_dof = False
    sc.camera = ob; sc.render.filepath = str(OUT / f"{PREFIX}-{v}.png")
    t = time.time(); bpy.ops.render.render(write_still=True); print("RENDERED_CONTROL", v, round(time.time()-t, 1), flush=True)
print("CONTROL_DONE", flush=True)
