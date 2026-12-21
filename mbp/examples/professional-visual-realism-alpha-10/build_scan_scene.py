#!/usr/bin/env python3
"""Route A: place a real scanned human (Ten24 free full-body scan) in the Alpha09 scene.

Run: Blender -b route_b_base.blend --python build_scan_scene.py -- OUTDIR
Writes an Alpha10 scan test scene + far/mid/near renders. Fixed baseline cameras untouched.
"""
import bpy, sys, math, json
from pathlib import Path
from mathutils import Vector

BASE = Path(__file__).resolve().parent
OUT = Path(sys.argv[sys.argv.index("--") + 1]); OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(BASE / "renders/route_b_base.blend"))
sc = bpy.context.scene

# Import the Ten24 scan OBJ. Z-up is already correct after Blender OBJ import; inspect bounds to normalize.
bpy.ops.wm.obj_import(filepath=str(BASE / "assets/humans/Ten24_Sample_100k.OBJ"))
hi = bpy.context.object
if hi.type != "MESH":
    hi = [o for o in bpy.context.selected_objects if o.type == "MESH"][0]
hi.name = "A10_scan_ten24_body"

def world_bounds(o):
    vs = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return [(min(v[i] for v in vs), max(v[i] for v in vs)) for i in range(3)]

b = world_bounds(hi); h0 = b[2][1] - b[2][0]
# scale to a plausible adult 1.78m, place feet on the interior floor
s = 1.78 / h0; hi.scale = (s, s, s)
bpy.context.view_layer.update()
b = world_bounds(hi)
hi.location.x += 13.35 - (b[0][0] + b[0][1]) / 2
hi.location.y += 2.48 - (b[1][0] + b[1][1]) / 2
hi.location.z -= b[2][0]
hi.rotation_euler[2] = math.radians(-63.0)
bpy.context.view_layer.update()

# Build a textured PBR material on the existing UVs (Ten24 texture is 8k; we downsampled to 2k for local use).
m = bpy.data.materials.get("A10_Ten24_scan") or bpy.data.materials.new("A10_Ten24_scan")
m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
outn = nt.nodes.new("ShaderNodeOutputMaterial"); p = nt.nodes.new("ShaderNodeBsdfPrincipled")
p.inputs["Roughness"].default_value = 0.55
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(str(BASE / "assets/humans/Ten24_Colour_2k.jpg"), check_existing=True)
nt.links.new(tex.outputs["Color"], p.inputs["Base Color"]); nt.links.new(p.outputs[0], outn.inputs["Surface"])
hi.data.materials.clear(); hi.data.materials.append(m)
for poly in hi.data.polygons:
    poly.use_smooth = True

# neutral object naming / metadata (not a design object: temporary human test only)
hi["a10_route"] = "A_scanned_person"
hi["a10_license"] = "Ten24 free sample scan; free commercial use with credit, per ten24.info/sample-scan (captured 2026-12-21)"
hi["a10_asset_scale_normalized_height_m"] = 1.78

# Auxiliary cameras: far = existing frozen hero camera (untouched). Mid/near are experiment-only cameras.
def aux_cam(name, loc, target, lens):
    cd = bpy.data.cameras.new(name); cd.lens = lens
    ob = bpy.data.objects.new(name, cd); sc.collection.objects.link(ob)
    ob.location = loc; ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cd.dof.use_dof = True; cd.dof.focus_distance = (Vector(target) - Vector(loc)).length; cd.dof.aperture_fstop = 4.0
    return ob

aux_cam("A10_cam_mid", (11.35, 1.55, 1.45), (13.35, 2.48, 1.08), 38.0)
aux_cam("A10_cam_near", (12.52, 2.05, 1.56), (13.35, 2.48, 1.60), 60.0)

# Small warm bounce fills the scan's baked outdoor contrast so it sits better in the interior.
ld = bpy.data.lights.new("A10_scan_fill", "AREA"); ld.energy = 22.0; ld.color = (1.0, 0.86, 0.72)
ld.shape = "RECTANGLE"; ld.size = 2.2; ld.size_y = 2.2
lo = bpy.data.objects.new("A10_scan_fill", ld); sc.collection.objects.link(lo)
lo.location = (11.6, 1.2, 2.3); lo.rotation_euler = (Vector((13.35, 2.48, 1.15)) - lo.location).to_track_quat("-Z", "Y").to_euler()

sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 32
sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.025
sc.render.resolution_x = 1200; sc.render.resolution_y = 768; sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.view_settings.exposure = 2.0
sc.cycles.seed = 7
sc.camera = bpy.data.objects["cam.hero"]
sc.render.filepath = str(OUT / "A_scan_far_hero.png"); bpy.ops.render.render(write_still=True)
sc.camera = bpy.data.objects["A10_cam_mid"]; sc.render.filepath = str(OUT / "A_scan_mid.png"); bpy.ops.render.render(write_still=True)
sc.camera = bpy.data.objects["A10_cam_near"]; sc.render.filepath = str(OUT / "A_scan_near.png"); bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "A_scan_scene.blend"))
print("A10_SCAN_DONE", hi.name, "scale", round(s, 4), "bounds", world_bounds(hi))
