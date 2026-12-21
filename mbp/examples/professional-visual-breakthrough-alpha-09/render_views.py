#!/usr/bin/env python3
"""Render named cameras from an Alpha 09 scene; logs per-view time and settings.
Run: Blender -b SCENE.blend --python render_views.py -- OUTDIR VIEWS RX RY SPP PREFIX [exposure]
"""
import bpy, sys, json, time
from pathlib import Path

a = sys.argv[sys.argv.index("--") + 1:]
OUT, VIEWS, RX, RY, SPP, PREFIX = a[:6]
exposure = float(a[6]) if len(a) > 6 else None
OUT = Path(OUT); OUT.mkdir(parents=True, exist_ok=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = int(SPP)
sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
sc.render.resolution_x = int(RX); sc.render.resolution_y = int(RY); sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
if exposure is not None: sc.view_settings.exposure = exposure
log = {"scene": bpy.data.filepath, "output_dir": str(OUT), "views": [], "resolution": [int(RX), int(RY)], "spp": int(SPP), "exposure": sc.view_settings.exposure}
for v in VIEWS.split(","):
    sc.camera = bpy.data.objects["cam." + v]
    sc.render.filepath = str(OUT / f"{PREFIX}-{v}.png")
    t = time.time(); bpy.ops.render.render(write_still=True); dt = round(time.time() - t, 1)
    log["views"].append({"view": v, "file": sc.render.filepath, "seconds": dt})
    print("RENDERED", PREFIX, v, dt, flush=True)
(OUT / f"{PREFIX}-render-log.json").write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n")
print("RENDER_DONE", PREFIX, flush=True)
