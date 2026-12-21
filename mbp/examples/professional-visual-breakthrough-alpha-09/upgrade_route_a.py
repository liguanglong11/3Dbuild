#!/usr/bin/env python3
"""Alpha 09 Route A: keep the Alpha 08 geometry, upgrade materials/light/camera exposure.

Run:
  Blender -b --python upgrade_route_a.py -- DESIGN.json ORIGINAL.blend OUTDIR VIEWS RX RY SPP PREFIX OUTBLEND [exposure]

This script deliberately does NOT move furniture, walls, openings or cameras. It replaces
procedural shaders with Poly Haven CC0 PBR maps, adds an HDRI, moderates the light rig and
sets AgX exposure / adaptive Cycles sampling. See evidence for the fixed camera hashes.
"""
import bpy, sys, json, math, time
from pathlib import Path
from mathutils import Vector

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
args = sys.argv[sys.argv.index("--") + 1:]
DESIGN, SRC, BENCH, OUT, VIEWS, RX, RY, SPP, PREFIX, OUTBLEND = args[:10]
exposure = float(args[10]) if len(args) > 10 else -0.35
OUT = Path(OUT); OUT.mkdir(parents=True, exist_ok=True)
Path(OUTBLEND).parent.mkdir(parents=True, exist_ok=True)
D = json.loads(Path(DESIGN).read_text())
B = json.loads(Path(BENCH).read_text())
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene


def img(asset, suffix, res="2k"):
    dirp = ASSETS / "textures" / asset
    matches = sorted(dirp.glob(f"*_{suffix}_{res}.*"))
    if not matches:
        raise FileNotFoundError((asset, suffix, res, str(dirp)))
    im = bpy.data.images.load(str(matches[0]), check_existing=True)
    im.colorspace_settings.name = "sRGB" if suffix == "diff" else "Non-Color"
    return im


def box_image(nodes, image, scale, loc=(0, 0)):
    """World-space tri-planar (Cycles box) projection, scale is repeats/metre."""
    geo = nodes.new("ShaderNodeNewGeometry")
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    mp.inputs["Location"].default_value = (loc[0], loc[1], 0)
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image; tex.projection = "BOX"; tex.projection_blend = 0.25
    tex.interpolation = "Linear"
    nt = nodes.id_data
    nt.links.new(geo.outputs["Position"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    return tex


def tint_mul(nodes, links, color_socket, rgb):
    m = nodes.new("ShaderNodeMixRGB"); m.blend_type = "MULTIPLY"; m.inputs[0].default_value = 1.0
    links.new(color_socket, m.inputs[1]); m.inputs[2].default_value = (*rgb, 1)
    return m.outputs[0]


def set_pbr(name, asset, scale, res="2k", tint=(1, 1, 1), rough_bias=0.0, normal_strength=0.75,
            disp_strength=0.25, disp_dist=0.015, roughness_floor=0.02):
    m = bpy.data.materials.get(name)
    if not m:
        return None
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); out.location = (600, 0)
    p = nt.nodes.new("ShaderNodeBsdfPrincipled"); p.location = (250, 0); nt.links.new(p.outputs[0], out.inputs["Surface"])
    diff = img(asset, "diff", res); nor = img(asset, "nor_gl", res); rough = img(asset, "rough", res)
    td = box_image(nt.nodes, diff, scale)
    col = tint_mul(nt.nodes, nt.links, td.outputs["Color"], tint) if tuple(tint) != (1, 1, 1) else td.outputs["Color"]
    nt.links.new(col, p.inputs["Base Color"])
    tr = box_image(nt.nodes, rough, scale)
    if rough_bias:
        rb = nt.nodes.new("ShaderNodeMath"); rb.operation = "ADD"; rb.inputs[1].default_value = rough_bias
        rb.use_clamp = True; nt.links.new(tr.outputs["Color"], rb.inputs[0]); nt.links.new(rb.outputs[0], p.inputs["Roughness"])
    else:
        nt.links.new(tr.outputs["Color"], p.inputs["Roughness"])
    tn = box_image(nt.nodes, nor, scale)
    nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = normal_strength
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    disp_files = sorted((ASSETS / "textures" / asset).glob(f"*_disp_{res}.*"))
    if disp_files:
        di = bpy.data.images.load(str(disp_files[0]), check_existing=True); di.colorspace_settings.name = "Non-Color"
        tdsp = box_image(nt.nodes, di, scale)
        bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = disp_strength; bump.inputs["Distance"].default_value = disp_dist
        nt.links.new(tdsp.outputs["Color"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], p.inputs["Normal"])
    return m


# ---- physically-based surface upgrade (same materials, same geometry) ----
set_pbr("concrete", "concrete_floor_worn_001", 0.34, tint=(1.36, 1.36, 1.32), rough_bias=-0.08)
set_pbr("concrete_wet", "concrete_floor_worn_001", 0.34, tint=(1.08, 1.12, 1.12), rough_bias=-0.15)
set_pbr("plaster", "white_plaster_02", 0.42, tint=(1.78, 1.70, 1.56), normal_strength=0.55)
set_pbr("fireboard", "white_plaster_02", 0.42, tint=(1.62, 1.50, 1.33), normal_strength=0.6)
set_pbr("ply", "white_oak_veneer", 0.80, tint=(1.55, 1.30, 1.02), normal_strength=0.45)
set_pbr("oak", "white_oak_veneer", 0.80, tint=(1.25, 1.00, 0.72), normal_strength=0.45)
set_pbr("fabric", "rough_linen", 1.4, res="1k", tint=(0.58, 0.70, 0.66), normal_strength=0.45)
set_pbr("pot", "concrete_floor_worn_001", 1.3, tint=(1.70, 1.10, 0.72), normal_strength=0.4)

# terrazzo / marble material additions for stone tops (material change only, no geometry move)
def new_pbr_like(name, asset, scale, res="1k", tint=(1, 1, 1), normal_strength=0.5, rough_bias=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); p = nt.nodes.new("ShaderNodeBsdfPrincipled"); nt.links.new(p.outputs[0], out.inputs["Surface"])
    td = box_image(nt.nodes, img(asset, "diff", res), scale)
    col = tint_mul(nt.nodes, nt.links, td.outputs["Color"], tint) if tuple(tint) != (1, 1, 1) else td.outputs["Color"]
    nt.links.new(col, p.inputs["Base Color"])
    tr = box_image(nt.nodes, img(asset, "rough", res), scale); nt.links.new(tr.outputs["Color"], p.inputs["Roughness"])
    tn = box_image(nt.nodes, img(asset, "nor_gl", res), scale); nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = normal_strength
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m

new_pbr_like("terrazzo", "terrazzo_tiles", 0.58, "1k", (1.85, 1.70, 1.50), 0.45)
new_pbr_like("marble", "marble_01", 0.65, "1k", (1.25, 1.18, 1.08), 0.4)
# Give stone tops a different insert material without touching their coordinates.
for ob in bpy.data.objects:
    if ob.type == "MESH" and (ob.name.startswith("counter.top") or ob.name.startswith("desk.top")):
        ob.data.materials.clear(); ob.data.materials.append(bpy.data.materials["terrazzo"] if ob.name.startswith("counter.top") else bpy.data.materials["marble"])

# ---- glazed ceramic / metal / glass / emissive retune ----
def tune_principled(name, **kw):
    m = bpy.data.materials.get(name)
    if not m or not m.use_nodes:
        return
    p = m.node_tree.nodes.get("Principled BSDF")
    if not p:
        p = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not p:
        return
    for key, val in kw.items():
        if key in p.inputs:
            p.inputs[key].default_value = val

for nmx, col in {"glaze_white": (0.86, 0.83, 0.76), "glaze_blue": (0.055, 0.21, 0.29), "glaze_rust": (0.38, 0.10, 0.055), "glaze_sage": (0.19, 0.30, 0.21)}.items():
    tune_principled(nmx, **{"Base Color": (*col, 1), "Roughness": 0.18, "Coat Weight": 0.45, "Coat Roughness": 0.06})
tune_principled("clay", **{"Base Color": (0.49, 0.29, 0.17, 1), "Roughness": 0.82})
tune_principled("steel", **{"Base Color": (0.20, 0.21, 0.22, 1), "Metallic": 0.9, "Roughness": 0.30})
tune_principled("kiln_body", **{"Base Color": (0.15, 0.17, 0.18, 1), "Metallic": 0.55, "Roughness": 0.37})
tune_principled("leaf", **{"Roughness": 0.52, "Subsurface Weight": 0.08})
tune_principled("led", **{"Emission Strength": 7.0})
tune_principled("rubber", **{"Roughness": 0.6})

g = bpy.data.materials.get("glass")
if g:
    g.use_nodes = True; nt = g.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = (0.90, 0.97, 0.95, 1); p.inputs["Roughness"].default_value = 0.02
    p.inputs["IOR"].default_value = 1.45; p.inputs["Transmission Weight"].default_value = 1.0
    nt.links.new(p.outputs[0], o.inputs["Surface"])

# ---- HDRI world, modest daylight, softened artificial rig ----
world = sc.world or bpy.data.worlds.new("A09_World"); sc.world = world; world.use_nodes = True
nt = world.node_tree; nt.nodes.clear()
wo = nt.nodes.new("ShaderNodeOutputWorld"); bg = nt.nodes.new("ShaderNodeBackground")
env = nt.nodes.new("ShaderNodeTexEnvironment"); tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
env.image = bpy.data.images.load(str(next((ASSETS / "hdri").glob("*.hdr"))), check_existing=True); env.interpolation = "Linear"
mp.inputs["Rotation"].default_value = (0, 0, math.radians(115))
nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"]); nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
nt.links.new(env.outputs["Color"], bg.inputs["Color"]); bg.inputs["Strength"].default_value = 0.78
nt.links.new(bg.outputs[0], wo.inputs["Surface"])

for ob in list(bpy.data.objects):
    if ob.type == "LIGHT":
        if ob.data.type == "POINT":
            ob.data.energy = 14.0
        elif ob.data.type == "AREA":
            ob.data.energy = {120: 17.0, 220: 32.0, 140: 20.0}.get(round(ob.data.energy), 16.0)
        elif ob.data.type == "SUN":
            ob.data.energy = 2.0; ob.data.angle = math.radians(3.0)

# window portals improve HDRI sampling at the two glazed facades
for nm, loc, rot, sz in [
    ("portal.south", (10.0, -0.015, 1.9), (math.radians(90), 0, 0), (20.0, 3.6)),
    ("portal.east", (20.02, 6.0, 1.9), (math.radians(90), 0, math.radians(90)), (12.0, 3.6)),
]:
    if nm in bpy.data.objects:
        continue
    ld = bpy.data.lights.new(nm, "AREA"); ld.shape = "RECTANGLE"; ld.size = sz[0]; ld.size_y = sz[1]; ld.cycles.is_portal = True
    o = bpy.data.objects.new(nm, ld); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot

# ---- render settings and fixed cameras (unchanged transforms/lenses) ----
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = int(SPP)
sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 3
sc.cycles.transmission_bounces = 6; sc.cycles.transparent_max_bounces = 8
sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.render.resolution_x = int(RX); sc.render.resolution_y = int(RY); sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = exposure; sc.view_settings.gamma = 1.0
sc.render.film_transparent = False
sc.render.use_file_extension = True

# Frozen Alpha 09 benchmark cameras (hero/studio unchanged, gallery/tea reframed to avoid
# the Alpha 08 foreground-plant obstruction); all arms share exactly these transforms.
for k, cam in B["views"].items():
    ob = bpy.data.objects.get("cam." + k)
    if ob and ob.type == "CAMERA":
        ob.location = cam["loc"]; ob.data.lens = cam["lens_mm"]
        ob.rotation_euler = (Vector(cam["target"]) - Vector(cam["loc"])).to_track_quat("-Z", "Y").to_euler()
        ob.data.dof.use_dof = True
        ob.data.dof.focus_distance = (Vector(cam["target"]) - Vector(cam["loc"])).length
        ob.data.dof.aperture_fstop = 6.3 if k in ("hero", "studio", "gallery", "tea") else 8.0

# Save before render so a debug run still leaves a traceable model.
bpy.ops.wm.save_as_mainfile(filepath=str(OUTBLEND))
log = {"route": "A", "source_blend": str(SRC), "out_blend": str(OUTBLEND), "views": [], "camera": {}, "materials": {}, "lighting": {"hdri": env.image.filepath, "world_strength": 0.78, "sun_energy": 2.0, "exposure": exposure, "spp": int(SPP)}, "resolution": [int(RX), int(RY)]}
for v in VIEWS.split(","):
    sc.camera = bpy.data.objects["cam." + v]
    sc.render.filepath = str(OUT / f"{PREFIX}-{v}.png")
    t = time.time(); bpy.ops.render.render(write_still=True); dt = round(time.time() - t, 1)
    log["views"].append({"view": v, "file": sc.render.filepath, "seconds": dt})
    log["camera"][v] = B["views"][v]
    print("RENDERED_A", v, dt, flush=True)
(OUT / f"{PREFIX}-render-log.json").write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n")
print("ROUTE_A_DONE", len(log["views"]), flush=True)
