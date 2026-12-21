#!/usr/bin/env python3
"""Short, clearly-labelled non-narrative motion study: 4 gentle push-ins on Route B scene.
This is NOT an AI video, not the old walkthrough, and not a promo; it only gives a playable
preview of the improved 3D stills. Run:
  Blender -b route_b.scene.blend --python render_motion_study.py -- benchmark.json OUTDIR [N] [spp]
"""
import bpy, json, math, sys, time
from pathlib import Path
from mathutils import Vector

a = sys.argv[sys.argv.index("--") + 1:]
BENCH, OUT = a[0], Path(a[1]); N = int(a[2]) if len(a) > 2 else 14; SPP = int(a[3]) if len(a) > 3 else 6
OUT.mkdir(parents=True, exist_ok=True)
B = json.loads(Path(BENCH).read_text()); sc = bpy.context.scene
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SPP; sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.04
sc.cycles.max_bounces = 3; sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 2
sc.cycles.transmission_bounces = 4; sc.cycles.transparent_max_bounces = 5
sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.render.resolution_x = 1280; sc.render.resolution_y = 720; sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
log = {"kind": "motion_study_preview", "not_a_walkthrough_or_promo": True, "frames": [], "frame_count": 0, "resolution": [1280, 720], "spp": SPP, "views": ["hero", "studio", "gallery", "tea"], "not_ai": True}
idx = 0
for v in log["views"]:
    spec = B["views"][v]; cam = bpy.data.objects["cam." + v]; sc.camera = cam
    start = Vector(spec["loc"]); tgt = Vector(spec["target"]); d = (tgt - start).normalized()
    cam.data.lens = spec["lens_mm"]
    for i in range(N):
        u = i / max(1, N - 1); e = u * u * (3 - 2 * u)
        pos = start + d * (0.015 + 0.38 * e) + Vector((0, 0, 0.035 * e))
        cam.location = pos; cam.rotation_euler = (tgt - pos).to_track_quat("-Z", "Y").to_euler()
        cam.data.dof.use_dof = True; cam.data.dof.focus_distance = (tgt - pos).length; cam.data.dof.aperture_fstop = 6.3
        sc.render.filepath = str(OUT / f"frame_{idx:04d}.png")
        t = time.time(); bpy.ops.render.render(write_still=True); dt = round(time.time() - t, 1)
        log["frames"].append({"index": idx, "view": v, "u": round(u, 3), "file": f"frame_{idx:04d}.png", "seconds": dt})
        idx += 1
        print("MOTION", idx - 1, v, dt, flush=True)
log["frame_count"] = idx
(OUT / "motion-log.json").write_text(json.dumps(log, indent=2) + "\n")
print("MOTION_DONE", idx, flush=True)
