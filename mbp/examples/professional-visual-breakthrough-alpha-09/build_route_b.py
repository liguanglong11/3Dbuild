#!/usr/bin/env python3
"""Alpha 09 Route B: rebuild presentation-grade furniture + real CC0 props on top of the
Route A PBR/HDRI scene, while keeping the Alpha 08 architecture and all 69 furniture
coordinates/sizes untouched.

Run: Blender -b --python build_route_b.py -- design.json route_a.blend benchmark.json ASSETS OUT_BLEND
Outputs OUT_BLEND plus OUT_BLEND.with_suffix('.manifest.json') for audit.
"""
import bpy, sys, json, math, random, time
from pathlib import Path
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
DESIGN, A_BLEND, BENCH, ASSETS, OUT_BLEND = args[:5]
OUT_BLEND = Path(OUT_BLEND)
D = json.loads(Path(DESIGN).read_text())
B = json.loads(Path(BENCH).read_text())
ASSETS = Path(ASSETS)

bpy.ops.wm.open_mainfile(filepath=A_BLEND)
sc = bpy.context.scene
R = random.Random(909)


def is_architecture(name):
    return name in ("ceiling", "door.frame") or name.startswith(("floor.", "wall.", "glass.", "mull.", "column."))


kept = []
for ob in list(bpy.data.objects):
    if ob.type == "CAMERA":
        kept.append(ob.name); continue
    if ob.type == "MESH" and is_architecture(ob.name):
        kept.append(ob.name); continue
    bpy.data.objects.remove(ob, do_unlink=True)
print("KEPT_ARCH_CAM", len(kept), flush=True)

MATS = bpy.data.materials


def hex_lin(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def getm(name):
    if name not in MATS:
        raise KeyError("missing material " + name)
    return MATS[name]


def make_plain(name, color, rough=0.5, metal=0.0, coat=0.0, emission=None, alpha=1.0, transmission=0.0):
    m = MATS.get(name) or MATS.new(name)
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(p.outputs[0], o.inputs["Surface"])
    p.inputs["Base Color"].default_value = (*hex_lin(color), 1); p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal; p.inputs["Coat Weight"].default_value = coat
    if transmission:
        p.inputs["Transmission Weight"].default_value = transmission
    if emission:
        p.inputs["Emission Color"].default_value = (*hex_lin(emission[0]), 1); p.inputs["Emission Strength"].default_value = emission[1]
    return m


def add_glaze_variant(name, color, rough=0.2, coat=0.45):
    if name in MATS: return MATS[name]
    m = MATS["glaze_white"].copy(); m.name = name
    p = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if p:
        p.inputs["Base Color"].default_value = (*hex_lin(color), 1); p.inputs["Roughness"].default_value = rough; p.inputs["Coat Weight"].default_value = coat
    return m


make_plain("bronze", "#33251a", 0.32, 0.88)
make_plain("brass", "#b48a4b", 0.28, 0.95)
make_plain("paper", "#e7dfcf", 0.88)
make_plain("card", "#f1e9da", 0.9)
make_plain("charcoal", "#161a1c", 0.65)
make_plain("glass_jar", "#e8f0ee", 0.05, 0.0, transmission=0.9)
make_plain("warm_led", "#ffb26b", 0.35, 0.0, emission=("#ff9f55", 5.0))
make_plain("kiln_glow", "#ff7a2e", 0.4, 0.0, emission=("#ff5a16", 4.0))
add_glaze_variant("glaze_cream", "#d9c7a8", 0.25, 0.35)
add_glaze_variant("glaze_amber", "#8e4d27", 0.22, 0.45)
add_glaze_variant("glaze_charcoal", "#272d2d", 0.3, 0.3)
add_glaze_variant("glaze_mist", "#698b91", 0.24, 0.45)

# A warm-grey woven material for the lounge rug (same CC0 linen map, different scale/tint).
def make_rug_material():
    if "rug_linen" in MATS: return MATS["rug_linen"]
    m = MATS.new("rug_linen"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); p = nt.nodes.new("ShaderNodeBsdfPrincipled"); nt.links.new(p.outputs[0], out.inputs["Surface"])
    geo = nt.nodes.new("ShaderNodeNewGeometry"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.1, 1.1, 1.1)
    nt.links.new(geo.outputs["Position"], mp.inputs["Vector"])
    td = nt.nodes.new("ShaderNodeTexImage"); td.image = bpy.data.images.load(str(next((ASSETS / "textures" / "rough_linen").glob("*_diff_1k.*"))), check_existing=True)
    td.projection = "BOX"; td.projection_blend = 0.25; nt.links.new(mp.outputs["Vector"], td.inputs["Vector"])
    mx = nt.nodes.new("ShaderNodeMixRGB"); mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1.0; nt.links.new(td.outputs["Color"], mx.inputs[1]); mx.inputs[2].default_value = (1.05, 0.94, 0.78, 1)
    nt.links.new(mx.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = 0.92
    return m

make_rug_material()

# ------------------------------------------------------------------ geometry helpers
BOOKKEEPING = {"furniture": [], "prop": [], "props": [], "lights": [], "text": [], "asset_instances": []}
ALL = []

def _finish(o, name, mat, kind="prop", bevel=0.0, segments=2, smooth=False):
    o.name = name
    if mat:
        o.data.materials.append(getm(mat))
    if bevel:
        b = o.modifiers.new("A09_edge_softening", "BEVEL"); b.width = bevel; b.segments = segments; b.limit_method = "ANGLE"; b.angle_limit = math.radians(35)
    if smooth:
        try:
            bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(45))
        except Exception:
            for p in o.data.polygons: p.use_smooth = True
    ALL.append(o); BOOKKEEPING[kind].append({"name": o.name, "type": o.type})
    return o


def box(name, x0, y0, x1, y1, z0, z1, mat, bevel=0.0, seg=2, kind="prop", rot=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.dimensions = (max(0.001, x1 - x0), max(0.001, y1 - y0), max(0.001, z1 - z0))
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler[2] = rot
    return _finish(o, name, mat, kind, bevel, seg, smooth=False)


def cyl(name, x, y, r, z0, z1, mat, verts=32, bevel=0.0, kind="prop", rtop=None, rot=0.0):
    if rtop is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=rtop, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    o = bpy.context.object; o.rotation_euler[2] = rot
    return _finish(o, name, mat, kind, bevel, 2, smooth=True)


def sphere(name, x, y, z, r, mat, sx=1.0, sy=1.0, sz=1.0, kind="prop"):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=r, location=(x, y, z))
    o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, kind, 0, 2, smooth=True)


def torus(name, x, y, z, major, minor, mat, kind="prop"):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=32, minor_segments=8, location=(x, y, z))
    o = bpy.context.object
    return _finish(o, name, mat, kind, 0, 2, smooth=True)


def cylinder_between(name, p1, p2, r, mat, verts=12, kind="prop"):
    p1 = Vector(p1); p2 = Vector(p2); mid = (p1 + p2) / 2; v = p2 - p1
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=v.length, location=mid)
    o = bpy.context.object; o.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    return _finish(o, name, mat, kind, 0, 2, smooth=True)


def lathe(name, profile, x, y, z, r, h, mat, seg=36, rot=0.0, kind="prop"):
    """Revolve a double-walled (r*z normalized) profile around Z; origin is (x,y,z)."""
    N = len(profile); S = seg; verts = []
    for pp in profile:
        rr, zz = pp
        for j in range(S):
            a = 2 * math.pi * j / S
            verts.append((rr * r * math.cos(a), rr * r * math.sin(a), zz * h))
    faces = []
    for i in range(N - 1):
        for j in range(S):
            a = i * S + j; b = i * S + (j + 1) % S; c = (i + 1) * S + (j + 1) % S; d = (i + 1) * S + j
            faces.append((a, b, c, d))
    faces.append(tuple(reversed(range(S))))
    faces.append(tuple(range((N - 1) * S, N * S)))
    me = bpy.data.meshes.new(name + "_mesh"); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler[2] = rot
    return _finish(o, name, mat, kind, 0, 2, smooth=True)


def text3d(name, body, x, y, z, size, mat, font="serif"):
    cu = bpy.data.curves.new(name + "_font", "FONT"); cu.body = body; cu.align_x = "CENTER"; cu.align_y = "CENTER"
    cu.size = size; cu.extrude = 0.006; cu.bevel_depth = 0.001
    try:
        fp = "/System/Library/Fonts/Supplemental/Georgia.ttf" if font == "serif" else "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
        cu.font = bpy.data.fonts.load(fp, check_existing=True)
    except Exception:
        pass
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (math.radians(90), 0, 0)
    o.data.materials.append(getm(mat)); BOOKKEEPING["text"].append({"name": name, "text": body}); ALL.append(o); return o


def poster_plane(name, image, x0, x1, ywall, z0, z1):
    """Vertical plane on a north wall (normal -Y), with UVs."""
    m = MATS.get("poster_" + name) or MATS.new("poster_" + name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); p = nt.nodes.new("ShaderNodeBsdfPrincipled"); nt.links.new(p.outputs[0], out.inputs["Surface"])
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.load(str(image), check_existing=True); tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = 0.85
    verts = [(x0, ywall, z0), (x1, ywall, z0), (x1, ywall, z1), (x0, ywall, z1)]
    me = bpy.data.meshes.new(name + "_mesh"); me.from_pydata(verts, [], [(0, 1, 2, 3)]); me.update()
    uv = me.uv_layers.new(name="UVMap"); uv.data[0].uv = (0, 0); uv.data[1].uv = (1, 0); uv.data[2].uv = (1, 1); uv.data[3].uv = (0, 1)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); ob.data.materials.append(m); ALL.append(ob)
    # slim dark oak picture frame
    f = 0.035
    box(name + ".frame_top", x0 - f, ywall - .022, x1 + f, ywall + .004, z1, z1 + f, "bronze", .004)
    box(name + ".frame_bottom", x0 - f, ywall - .022, x1 + f, ywall + .004, z0 - f, z0, "bronze", .004)
    box(name + ".frame_left", x0 - f, ywall - .022, x0, ywall + .004, z0, z1, "bronze", .004)
    box(name + ".frame_right", x1, ywall - .022, x1 + f, ywall + .004, z0, z1, "bronze", .004)
    return ob

# ------------------------------------------------------------------ real CC0 assets
TEMPLATES = {}
TEMPLATE_DIMS = {}

def prepare_model(aid):
    if aid in TEMPLATES: return TEMPLATES[aid]
    folder = ASSETS / "models" / aid
    gl = next(folder.glob("*.gltf"))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(gl))
    new = [o for o in bpy.data.objects if o not in before]
    new_names = [o.name for o in new]
    meshes = [o for o in new if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2; mz = min(zs)
    for v in me.vertices:
        v.co.x -= cx; v.co.y -= cy; v.co.z -= mz
    ob.location = (0, 0, 0); ob.name = "LIB_" + aid
    dims = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    ob.hide_render = True; ob.hide_viewport = True; ob.hide_set(True)
    # leave a single hidden template; remove leftover empties/objects from import
    for nm in new_names:
        oo = bpy.data.objects.get(nm)
        if oo is not None and oo is not ob:
            bpy.data.objects.remove(oo, do_unlink=True)
    TEMPLATES[aid] = ob; TEMPLATE_DIMS[aid] = dims
    print("MODEL_LIB", aid, tuple(round(v, 3) for v in dims), flush=True)
    return ob


def place_asset(aid, name, x, y, z, scale=1.0, rot=0.0, **kw):
    t = prepare_model(aid); o = t.copy(); o.data = t.data; o.name = name
    sc.collection.objects.link(o); o.hide_render = False; o.hide_viewport = False; o.hide_set(False)
    o.location = (x, y, z); o.rotation_euler[2] = rot; o.scale = (scale, scale, scale)
    ALL.append(o); BOOKKEEPING["asset_instances"].append({"name": name, "asset": aid, "x": x, "y": y, "z": z, "scale": scale, "rot": rot, "height_m": round(TEMPLATE_DIMS[aid][2] * scale, 3)})
    return o

# ------------------------------------------------------------------ profiles
PROFILES = {
    "bowl": [(0.04, 0.00), (0.28, 0.00), (0.55, 0.08), (0.82, 0.30), (0.97, 0.78), (1.0, 1.0), (0.95, 1.0), (0.83, 0.67), (0.57, 0.25), (0.28, 0.11), (0.04, 0.07)],
    "cup": [(0.06, 0.0), (0.64, 0.0), (0.84, 0.05), (1.0, 0.86), (0.98, 0.99), (0.95, 1.0), (0.91, 0.98), (0.86, 0.13), (0.64, 0.07), (0.06, 0.06)],
    "vase": [(0.10, 0.0), (0.44, 0.0), (0.65, 0.08), (0.88, 0.25), (1.0, 0.45), (0.94, 0.62), (0.68, 0.77), (0.58, 0.86), (0.60, 0.96), (0.64, 1.0), (0.59, 1.0), (0.50, 0.90), (0.55, 0.75), (0.82, 0.59), (0.89, 0.43), (0.72, 0.20), (0.40, 0.10), (0.10, 0.08)],
    "plate": [(0.04, 0.0), (0.40, 0.0), (0.65, 0.12), (0.83, 0.35), (0.96, 0.72), (1.0, 1.0), (0.95, 1.0), (0.78, 0.55), (0.52, 0.23), (0.25, 0.16), (0.04, 0.16)],
    "jar": [(0.08, 0.0), (0.68, 0.0), (0.95, 0.05), (1.0, 0.16), (1.0, 0.82), (0.92, 0.93), (0.82, 0.97), (0.84, 1.0), (0.82, 1.0), (0.77, 0.92), (0.88, 0.80), (0.88, 0.19), (0.68, 0.12), (0.08, 0.10)],
}
GLAZES = ["glaze_white", "glaze_cream", "glaze_blue", "glaze_rust", "glaze_sage", "glaze_amber", "glaze_charcoal", "glaze_mist", "clay", "clay"]

def vessel(x, y, z, r=None, h=None, kind=None, mat=None, rot=None, name="cer", kind_tag="prop"):
    kind = kind or R.choice(["bowl", "cup", "vase", "plate", "jar"])
    if kind == "bowl": r = r or R.uniform(0.095, 0.16); h = h or R.uniform(0.045, 0.09)
    elif kind == "cup": r = r or R.uniform(0.038, 0.058); h = h or R.uniform(0.065, 0.11)
    elif kind == "vase": r = r or R.uniform(0.05, 0.085); h = h or R.uniform(0.15, 0.30)
    elif kind == "plate": r = r or R.uniform(0.11, 0.16); h = h or R.uniform(0.02, 0.035)
    else: r = r or R.uniform(0.065, 0.085); h = h or R.uniform(0.12, 0.21)
    mat = mat or R.choice(GLAZES); rot = R.uniform(0, 6.28) if rot is None else rot
    return lathe(name + "." + kind, PROFILES[kind], x, y, z, r, h, mat, seg=32, rot=rot, kind=kind_tag)


def plate_stack(x, y, z, n=4, r=0.14, mat=None, name="stack"):
    for i in range(n):
        lathe(name + f".{i}", PROFILES["plate"], x, y, z + i * 0.016, r, 0.03, mat or R.choice(GLAZES[:5]), seg=32, rot=R.uniform(0, 6.28))


def clay_lump(x, y, z, r, name="clay", mat="clay"):
    sphere(name, x, y, z + r * 0.42, r, mat, 1.0, R.uniform(0.78, 1.05), R.uniform(0.45, 0.62))


def tool_jar(x, y, z, name="tools", r=0.058, h=0.13):
    lathe(name + ".jar", PROFILES["cup"], x, y, z, r, h, R.choice(["glaze_white", "glaze_cream", "glaze_charcoal"]), seg=28, rot=0)
    for i in range(4):
        a = R.uniform(0, 6.28); rr = R.uniform(0.012, 0.028)
        p1 = (x + rr * math.cos(a), y + rr * math.sin(a), z + 0.04)
        p2 = (x + (rr + 0.025) * math.cos(a), y + (rr + 0.025) * math.sin(a), z + R.uniform(0.21, 0.29))
        cylinder_between(name + f".brush{i}", p1, p2, 0.0035, "oak" if i % 2 else "bronze", verts=8)
        # bristle tip
        cylinder_between(name + f".tip{i}", p2, (p2[0], p2[1], p2[2] + 0.028), 0.006, "clay", verts=8)

# ------------------------------------------------------------------ improved furniture

def stool(x, y, h, zone, idx):
    r = 0.18; cush = zone == "tea_bar"
    # seat + softly rounded rim
    if cush:
        cyl(f"A09.stool.{idx}.seat.base", x, y, r * 0.96, h - 0.072, h - 0.037, "oak", bevel=0.008, kind="furniture")
        cyl(f"A09.stool.{idx}.cushion", x, y, r * 0.95, h - 0.037, h, "fabric", bevel=0.012, kind="furniture")
    else:
        cyl(f"A09.stool.{idx}.seat", x, y, r * 0.97, h - 0.048, h, "oak", bevel=0.008, kind="furniture")
    leg_top = h - (0.072 if cush else 0.048)
    for k in range(4):
        a = math.radians(45 + 90 * k); rho_t = 0.105; rho_b = 0.151
        p1 = (x + rho_t * math.cos(a), y + rho_t * math.sin(a), leg_top + 0.004)
        p2 = (x + rho_b * math.cos(a), y + rho_b * math.sin(a), 0.008)
        cylinder_between(f"A09.stool.{idx}.leg{k}", p1, p2, 0.0125, "bronze" if cush else "steel", verts=10, kind="furniture")
    torus(f"A09.stool.{idx}.footring", x, y, 0.24 if cush else 0.16, 0.142, 0.0075, "bronze" if cush else "steel", kind="furniture")


def bench(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.bench.{idx}.top", x0, y0, x1, y1, h - 0.052, h, "oak", .022, 3, "furniture")
    box(f"A09.bench.{idx}.apron", x0 + .07, y0 + .07, x1 - .07, y1 - .07, h - .135, h - .052, "oak", .008, 2, "furniture")
    for k, (lx, ly) in enumerate([(x0 + .12, y0 + .1), (x1 - .12, y0 + .1), (x0 + .12, y1 - .1), (x1 - .12, y1 - .1)]):
        box(f"A09.bench.{idx}.leg{k}", lx - .028, ly - .028, lx + .028, ly + .028, 0, h - .08, "steel", .006, 2, "furniture")
    box(f"A09.bench.{idx}.stretcher", x0 + .16, y0 + .13, x1 - .16, y0 + .16, .24, .28, "steel", .004, 2, "furniture")


def table(f, idx, zone):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.table.{idx}.top", x0, y0, x1, y1, h - .05, h, "oak", .025 if zone == "tea_bar" else .015, 3, "furniture")
    if zone == "tea_bar":
        cyl(f"A09.table.{idx}.pedestal", x, y, .055, .035, h - .05, "bronze", verts=24, kind="furniture")
        cyl(f"A09.table.{idx}.foot", x, y, .23, .0, .035, "bronze", bevel=.01, kind="furniture")
    elif zone == "gallery":
        # gallery table: slender blackened-steel frame
        for k, (lx, ly) in enumerate([(x0 + .12, y0 + .09), (x1 - .12, y0 + .09), (x0 + .12, y1 - .09), (x1 - .12, y1 - .09)]):
            box(f"A09.table.{idx}.leg{k}", lx - .026, ly - .026, lx + .026, ly + .026, 0, h - .05, "steel", .006, 2, "furniture")
        box(f"A09.table.{idx}.apron", x0 + .10, y0 + .07, x1 - .10, y1 - .07, h - .13, h - .05, "oak", .006, 2, "furniture")
    else:
        for k, (lx, ly) in enumerate([(x0 + .08, y0 + .07), (x1 - .08, y0 + .07), (x0 + .08, y1 - .07), (x1 - .08, y1 - .07)]):
            box(f"A09.table.{idx}.leg{k}", lx - .024, ly - .024, lx + .024, ly + .024, 0, h - .05, "oak", .005, 2, "furniture")


def chair(f, idx, zone):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.chair.{idx}.seat", x0, y0, x1, y1, .42, .48, "fabric", .022, 3, "furniture")
    for k, (lx, ly) in enumerate([(x0 + .04, y0 + .04), (x1 - .04, y0 + .04), (x0 + .04, y1 - .04), (x1 - .04, y1 - .04)]):
        cylinder_between(f"A09.chair.{idx}.leg{k}", (lx, ly, 0), (lx, ly, .43), .017, "bronze" if zone == "tea_bar" else "oak", verts=10, kind="furniture")
    # curved-looking upholstered back between two slim posts
    box(f"A09.chair.{idx}.back", x0 + .02, y1 - .055, x1 - .02, y1 - .015, .68, .87, "fabric", .025, 3, "furniture")
    for s in (x0 + .045, x1 - .045):
        box(f"A09.chair.{idx}.backpost", s - .015, y1 - .055, s + .015, y1 - .028, .43, .70, "bronze" if zone == "tea_bar" else "oak", .004, 2, "furniture")


def plinth(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.plinth.{idx}.shadow", x0 + .035, y0 + .035, x1 - .035, y1 - .035, 0, .07, "charcoal", .002, 2, "furniture")
    box(f"A09.plinth.{idx}.body", x0, y0, x1, y1, .07, h, "plaster", .012, 3, "furniture")
    # small brass label on the guest-facing (south) face
    box(f"A09.plinth.{idx}.label", x - .075, y0 - .004, x + .075, y0, h - .14, h - .10, "brass", .003, 2, "furniture")


def desk(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.desk.{idx}.body", x0 + .03, y0 + .04, x1 - .03, y1 - .04, .10, h - .045, "oak", .015, 2, "furniture")
    box(f"A09.desk.{idx}.top", x0 - .01, y0 - .01, x1 + .01, y1 + .01, h - .045, h, "marble", .012, 3, "furniture")
    box(f"A09.desk.{idx}.kick", x0 + .07, y0 + .08, x1 - .07, y1 - .08, 0, .10, "charcoal", .004, 2, "furniture")
    for k in range(3):
        box(f"A09.desk.{idx}.flute{k}", x0 + .07 + k * .07, y0 - .004, x0 + .095 + k * .07, y0 + .04, .16, h - .08, "oak", .004, 2, "furniture")


def shelf_fill(zone, x0, x1, yfront, yback, z, spacing=(.27, .39), max_h=.33):
    x = x0 + R.uniform(.18, .26)
    while x < x1 - .16:
        typ = R.choices(["vase", "bowl", "cup", "plate", "jar"], weights=[4, 4, 3, 2, 3])[0]
        if typ == "plate":
            plate_stack(x, (yfront + yback) / 2 + R.uniform(-.03, .03), z, n=R.choice([3, 4, 5]), r=R.uniform(.11, .15)); x += R.uniform(.25, .34)
        else:
            if typ == "vase": r = R.uniform(.05, .083); h = min(max_h, R.uniform(.15, .30))
            elif typ == "bowl": r = R.uniform(.095, .15); h = R.uniform(.045, .085)
            elif typ == "cup": r = R.uniform(.04, .057); h = R.uniform(.07, .11)
            else: r = R.uniform(.062, .083); h = R.uniform(.12, .20)
            vessel(x, (yfront + yback) / 2 + R.uniform(-.035, .035), z, r=r, h=h, kind=typ, name="A09.ware." + zone, rot=R.uniform(0, 6.28))
            x += max(R.uniform(*spacing), r * 2 + .035)
        if R.random() < .18 and x < x1 - .35:
            x += R.uniform(.06, .15)


def big_shelf(f, idx, zone):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    side = .045; back = .025
    box(f"A09.shelf.{idx}.back", x0, y1 - back, x1, y1, .02, h, "plaster", .003, 2, "furniture")
    box(f"A09.shelf.{idx}.left", x0, y0, x0 + side, y1, 0, h, "oak", .006, 2, "furniture")
    box(f"A09.shelf.{idx}.right", x1 - side, y0, x1, y1, 0, h, "oak", .006, 2, "furniture")
    box(f"A09.shelf.{idx}.base", x0, y0, x1, y1, 0, .075, "charcoal", .003, 2, "furniture")
    item_levels = [.075, h * .36, h * .61, h * .83]
    for lev_i, ztop in enumerate(item_levels):
        if lev_i > 0:
            box(f"A09.shelf.{idx}.board{lev_i}", x0 + side, y0 + .015, x1 - side, y1 - back, ztop - .025, ztop, "oak", .005, 2, "furniture")
            box(f"A09.shelf.{idx}.led{lev_i}", x0 + side + .04, y0 + .03, x1 - side - .04, y0 + .047, ztop - .034, ztop - .027, "warm_led", .002, 2, "prop")
        next_bottom = item_levels[lev_i + 1] - .025 if lev_i + 1 < len(item_levels) else h - .035
        clearance = next_bottom - (ztop + .001) - .025
        shelf_fill(f"A09.{zone}.{idx}.{lev_i}", x0 + side + .06, x1 - side - .06, y0 + .10, y1 - back - .03, ztop + .001, max_h=min(.30, clearance))
    box(f"A09.shelf.{idx}.top", x0, y0, x1, y1, h - .035, h, "oak", .006, 2, "furniture")


def backbar(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    # base cabinet + full-height wood back
    box(f"A09.backbar.{idx}.base", x0, y0, x1, y1, 0, .91, "oak", .012, 2, "furniture")
    box(f"A09.backbar.{idx}.back", x0, y1 - .035, x1, y1, .91, h, "oak", .008, 2, "furniture")
    box(f"A09.backbar.{idx}.top", x0 - .015, y0 - .015, x1 + .015, y1, .91, .96, "oak", .012, 3, "furniture")
    # door joints
    for k in range(4):
        xdiv = x0 + (k + 1) * w / 5
        box(f"A09.backbar.{idx}.joint{k}", xdiv - .004, y0 - .004, xdiv + .004, y0, .16, .84, "charcoal", .0, 2, "furniture")
    for s, zb in enumerate([1.38, 1.76, 2.08]):
        box(f"A09.backbar.{idx}.shelf{s}", x0 + .02, y0 + .05, x1 - .02, y1 - .04, zb, zb + .025, "oak", .006, 2, "furniture")
        box(f"A09.backbar.{idx}.led{s}", x0 + .06, y0 + .055, x1 - .06, y0 + .068, zb - .007, zb, "warm_led", .001, 2, "prop")
        shelf_fill(f"A09.backbar.fill{s}", x0 + .13, x1 - .13, y0 + .07, y1 - .06, zb + .026, spacing=(.25, .42), max_h=(.27 if s < 2 else .08))
    # countertop props are added by staging block below


def counter(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.counter.{idx}.cabinet", x0 + .02, y0 + .035, x1 - .02, y1 - .02, .12, h - .03, "oak", .012, 2, "furniture")
    box(f"A09.counter.{idx}.kick", x0 + .05, y0 + .055, x1 - .05, y1 - .035, 0, .12, "charcoal", .003, 2, "furniture")
    box(f"A09.counter.{idx}.top", x0 - .02, y0 - .02, x1 + .02, y1 + .01, h - .04, h, "terrazzo", .01, 3, "furniture")
    # fluted oak front ribs across the guest-facing face
    n = 30
    for k in range(n):
        cx = x0 + .1 + k * (w - .2) / (n - 1)
        box(f"A09.counter.{idx}.flute{k}", cx - .022, y0 + .012, cx + .022, y0 + .04, .16, h - .055, "oak", .012, 2, "furniture")
    # thin brass nosing along the top edge
    box(f"A09.counter.{idx}.nosing", x0, y0 - .024, x1, y0 - .015, h - .035, h - .027, "brass", .002, 2, "furniture")


def kiln(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.kiln.{idx}.body", x0, y0, x1, y1, .05, h, "kiln_body", .025, 3, "furniture")
    box(f"A09.kiln.{idx}.plinth", x0 + .03, y0 + .04, x1 - .03, y1 - .04, 0, .06, "charcoal", .006, 2, "furniture")
    box(f"A09.kiln.{idx}.door", x0 + .08, y0 - .03, x1 - .08, y0 + .01, .19, h - .25, "steel", .015, 3, "furniture")
    # triple metal banding + warm viewing slot
    for zz in (.26, h - .30, .09):
        box(f"A09.kiln.{idx}.band{zz}", x0 + .04, y0 - .035, x1 - .04, y0 + .012, zz, zz + .035, "bronze", .006, 2, "furniture")
    box(f"A09.kiln.{idx}.window", x - .26, y0 - .038, x + .26, y0 - .03, .92, 1.18, "charcoal", .012, 2, "furniture")
    box(f"A09.kiln.{idx}.glow", x - .215, y0 - .043, x + .215, y0 - .039, .95, 1.15, "kiln_glow", .004, 2, "furniture")
    for k, xx in enumerate((x - .48, x + .48)):
        box(f"A09.kiln.{idx}.hinge{k}", xx - .02, y0 - .036, xx + .02, y0 - .009, .42, .52, "bronze", .004, 2, "furniture")
    box(f"A09.kiln.{idx}.panel", x1 - .20, y0 - .05, x1 - .075, y0 - .025, .72, 1.0, "charcoal", .006, 2, "furniture")
    for k in range(3):
        cyl(f"A09.kiln.{idx}.led{k}", x1 - .17 + k * .032, y0 - .053, .007, .79, .81, "warm_led", verts=12, kind="furniture")
    cyl(f"A09.kiln.{idx}.vent", x + .30, y + .22, .06, h, 3.45, "steel", verts=18, kind="furniture")


def wheel(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]
    cyl(f"A09.wheel.{idx}.base", x, y, .21, 0, .32, "steel", verts=28, bevel=.025, kind="furniture")
    cyl(f"A09.wheel.{idx}.pan", x, y, .29, .30, .38, "bronze", verts=36, bevel=.02, kind="furniture")
    cyl(f"A09.wheel.{idx}.head", x, y, .14, .38, .415, "steel", verts=36, bevel=.006, kind="furniture")
    clay_lump(x, y, .42, .075, f"A09.wheel.{idx}.clay")
    cyl(f"A09.wheel.{idx}.stoolseat", x, y + .55, .16, .45, .50, "ply", verts=28, bevel=.01, kind="furniture")
    cyl(f"A09.wheel.{idx}.stoolstem", x, y + .55, .035, .02, .45, "steel", verts=16, kind="furniture")
    cyl(f"A09.wheel.{idx}.stoolfoot", x, y + .55, .19, 0, .025, "steel", verts=24, bevel=.006, kind="furniture")
    # small pedal + basin water bowl
    box(f"A09.wheel.{idx}.pedal", x - .18, y + .18, x + .06, y + .28, .02, .045, "charcoal", .006, 2, "furniture")
    cyl(f"A09.wheel.{idx}.bucket", x + .26, y - .14, .085, 0, .19, "steel", verts=24, bevel=.006, kind="furniture")


def rack(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    for s in (x0, x1):
        for yy in (y0, y1):
            box(f"A09.rack.{idx}.post", s - .02, yy - .02, s + .02, yy + .02, 0, h, "steel", .004, 2, "furniture")
    for k, z in enumerate([.12, .62, 1.12, 1.62, h - .04]):
        box(f"A09.rack.{idx}.level{k}", x0, y0, x1, y1, z - .025, z, "ply", .005, 2, "furniture")
        if k < 4:
            for j in range(3):
                bx = x0 + .25 + j * (w - .5) / 3 + R.uniform(-.08, .08)
                box(f"A09.rack.{idx}.box{k}.{j}", bx, y0 + .08, bx + .45, y1 - .06, z, z + .24, "card", .01, 2, "furniture")


def simple_sink(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.sink.{idx}.cabinet", x0, y0, x1, y1, 0, h - .04, "steel", .012, 2, "furniture")
    box(f"A09.sink.{idx}.bowl", x0 + .16, y0 + .1, x1 - .16, y1 - .12, h - .05, h - .02, "glass_jar", .01, 2, "furniture")
    cylinder_between(f"A09.sink.{idx}.tap", (x, y1 - .08, h - .02), (x, y1 - .08, h + .25), .014, "steel", verts=12, kind="furniture")
    cylinder_between(f"A09.sink.{idx}.spout", (x, y1 - .08, h + .25), (x, y0 + .15, h + .24), .012, "steel", verts=12, kind="furniture")


def wc_basin(f, idx, kind):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    if kind == "wc":
        box(f"A09.wc.{idx}.base", x0 + .06, y0 + .02, x1 - .06, y1, 0, h - .12, "glaze_white", .06, 3, "furniture")
        sphere(f"A09.wc.{idx}.bowl", x, y, h - .08, .23, "glaze_white", .9, 1.04, .42)
        box(f"A09.wc.{idx}.tank", x0 + .1, y1 - .16, x1 - .1, y1, h - .08, h + .38, "glaze_white", .03, 3, "furniture")
    else:
        box(f"A09.basin.{idx}.cabinet", x0, y0, x1, y1, 0, h - .04, "oak", .012, 2, "furniture")
        box(f"A09.basin.{idx}.top", x0 - .02, y0 - .02, x1 + .02, y1 + .02, h - .04, h, "marble", .012, 2, "furniture")
        cyl(f"A09.basin.{idx}.vessel", x, y, .16, h, h + .09, "glaze_white", verts=32, bevel=.02, kind="furniture")
        cylinder_between(f"A09.basin.{idx}.tap", (x, y1 - .06, h), (x, y1 - .06, h + .20), .012, "bronze", verts=12, kind="furniture")
        cylinder_between(f"A09.basin.{idx}.spout", (x, y1 - .06, h + .20), (x, y - .02, h + .19), .011, "bronze", verts=12, kind="furniture")


def locker(f, idx):
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]; x0, x1 = x - w / 2, x + w / 2; y0, y1 = y - d / 2, y + d / 2
    box(f"A09.locker.{idx}.body", x0, y0, x1, y1, 0, h, "steel", .012, 2, "furniture")
    for k in range(3):
        xx = x0 + (k + 1) * w / 4
        box(f"A09.locker.{idx}.door{k}", xx - w / 8 - .02, y0 - .006, xx + w / 8 - .02, y0, .12, h - .08, "charcoal", .005, 2, "furniture")
        box(f"A09.locker.{idx}.handle{k}", xx - .02, y0 - .018, xx - .005, y0 - .007, h * .45, h * .56, "brass", .002, 2, "furniture")

# ------------------------------------------------------------------ build all 69 furniture items
idx = 0
for f in D["furniture"]:
    idx += 1; k = f["kind"]; z = f.get("zone", "")
    if k == "bench": bench(f, idx)
    elif k == "stool": stool(f["x"], f["y"], f["h"], z, idx)
    elif k == "shelf": big_shelf(f, idx, k if z not in ("stockroom", "glaze_lab") else z)
    elif k == "wheel": wheel(f, idx)
    elif k == "kiln": kiln(f, idx)
    elif k == "rack": rack(f, idx)
    elif k == "table": table(f, idx, z)
    elif k == "chair": chair(f, idx, z)
    elif k == "counter": counter(f, idx)
    elif k == "backbar": backbar(f, idx)
    elif k == "plinth": plinth(f, idx)
    elif k == "desk": desk(f, idx)
    elif k == "wc": wc_basin(f, idx, "wc")
    elif k == "basin": wc_basin(f, idx, "basin")
    elif k == "sink": simple_sink(f, idx)
    elif k == "locker": locker(f, idx)
    elif k == "plant": pass
    else: print("UNKNOWN KIND", k)
print("FURNITURE_DONE", idx, flush=True)

# plants are added from real CC0 scanned meshes at the exact five plant coordinates
plant_i = 0
for f in D["furniture"]:
    if f["kind"] == "plant":
        plant_i += 1
        aid = "potted_plant_01" if plant_i in (1, 2, 4, 5) else "potted_plant_02"
        # target height 1.6m from design; footprint remains close to original canopy spread (~0.7m)
        h0 = TEMPLATE_DIMS.get(aid)
        # scale chosen by nominal design height; for plant_02 multiply to reach 1.6m
        scv = 1.6 / 1.35 if aid == "potted_plant_01" else 1.6 / 0.841
        place_asset(aid, f"A09.plant.{plant_i}", f["x"], f["y"], 0.0, scale=scv, rot=[0.6, 2.2, 3.5, 5.0, 1.4][plant_i - 1])
print("PLANTS_DONE", plant_i, flush=True)

# ------------------------------------------------------------------ staging: gallery, tea bar, studio
# 7 plinth hero products (CC0 scanned), one per plinth, kept inside the plinth footprint
plinth_specs = [("ceramic_vase_01", .47, 1.15), ("ceramic_vase_02", .37, 1.0), ("ceramic_vase_03", .50, 1.15),
                ("ceramic_vase_04", .42, 1.1), ("brass_vase_01", .52, 0.75), ("ceramic_pot", .36, 0.85), ("ceramic_vase_01", .36, 0.9)]
plinth_i = 0; table_i = 0; counter_i = 0; backbar_count = 0
for f in D["furniture"]:
    if f["kind"] == "plinth":
        aid, hgt, scl = plinth_specs[plinth_i]; plinth_i += 1
        # base height offset: item's model bottom starts at 0
        place_asset(aid, f"A09.plinth_hero.{plinth_i}", f["x"], f["y"], f["h"] + .001, scale=scl, rot=0.3 * plinth_i)
    elif f["kind"] == "table" and f.get("zone") == "gallery": table_i += 1
    elif f["kind"] == "table" and f.get("zone") == "tea_bar": table_i += 1
    elif f["kind"] == "counter": counter_i += 1
    elif f["kind"] == "backbar": backbar_count += 1

# gallery table: runner + tea set + cakes + book + brass vase
gy = 2.4; gz = 0.75
box("A09.runner.gallery", 16.35, 2.22, 18.55, 2.56, gz + .001, gz + .011, "fabric", .002, 2, "prop")
place_asset("tea_set_01", "A09.table.gallery.teaset", 16.92, 2.40, gz + .012, scale=0.79, rot=0.0)
place_asset("carved_wooden_plate", "A09.table.gallery.plate1", 17.55, 2.41, gz + .008, scale=1.30, rot=0.3)
place_asset("carrot_cake", "A09.table.gallery.cake", 17.55, 2.41, gz + .008 + .038 * 1.30, scale=0.98, rot=0.2)
place_asset("wooden_bowl_01", "A09.table.gallery.bowl", 18.07, 2.20, gz + .008, scale=1.0, rot=0.5)
place_asset("brass_vase_01", "A09.table.gallery.vase", 18.34, 2.57, gz + .008, scale=0.58, rot=0.3)
place_asset("binder_notebook", "A09.table.gallery.book", 17.02, 2.69, gz + .009, scale=0.63, rot=0.42)

# tea bar countertop: cake on marble stand, tea set, folded linen, small ceramic stack
cz = 1.05
# low cake stand built from terrazzo disc + stem
cyl("A09.cakeStand.stem", 1.55, 3.61, .035, cz, cz + .09, "terrazzo", verts=24, kind="prop")
cyl("A09.cakeStand.plate", 1.55, 3.61, .175, cz + .09, cz + .115, "terrazzo", verts=40, bevel=.012, kind="prop")
place_asset("carrot_cake", "A09.counter.cake", 1.55, 3.61, cz + .116, scale=1.03, rot=0.4)
place_asset("tea_set_01", "A09.counter.teaset", 4.35, 3.60, cz + .001, scale=.72, rot=-0.08)
box("A09.counter.towel.1", 2.63, 3.48, 2.92, 3.71, cz + .004, cz + .022, "fabric", .006, 2, "prop")
box("A09.counter.towel.2", 2.68, 3.51, 2.87, 3.68, cz + .023, cz + .036, "fabric", .005, 2, "prop")
plate_stack(3.10, 3.62, cz + .004, n=3, r=.13, mat="glaze_rust")
# small cups at the bar for an in-use feel
for k, (xx, yy) in enumerate([(2.10, 3.72), (2.31, 3.53), (5.22, 3.55)]):
    vessel(xx, yy, cz, r=.043, h=.065, kind="cup", mat="glaze_sage" if k % 2 else "glaze_white", name="A09.counter.cup")

# tea tables: tea set + small stack / bowl, kept within each table top
for f, i in zip([f for f in D["furniture"] if f["kind"] == "table" and f.get("zone") == "tea_bar"], [1, 2]):
    tx, ty, th = f["x"], f["y"], f["h"]
    place_asset("tea_set_01", f"A09.table.tea{i}.teaset", tx, ty + .08, th + .004, scale=.63, rot=.15 * i)
    vessel(tx + .30, ty - .20, th + .004, r=.06, h=.12, kind="vase", mat="glaze_cream" if i == 1 else "glaze_amber", name=f"A09.table.tea{i}.vase")
    vessel(tx - .28, ty - .20, th + .004, r=.07, h=.06, kind="bowl", mat="glaze_white", name=f"A09.table.tea{i}.bowl")

# studio benches: clay, bowls, tools, notebook pages
studio_benches = [f for f in D["furniture"] if f["kind"] == "bench" and f.get("zone") == "studio_class"]
for bi, f in enumerate(studio_benches, 1):
    bx, by, bh = f["x"], f["y"], f["h"]
    clay_lump(bx - .82, by + .05, bh, .085, f"A09.studio.clay{bi}.left")
    clay_lump(bx - .26, by - .10, bh, .070, f"A09.studio.clay{bi}.mid")
    vessel(bx + .35, by + .10, bh, r=.12, h=.075, kind="bowl", mat="glaze_white", name=f"A09.studio.bowl{bi}")
    vessel(bx + .68, by - .12, bh, r=.07, h=.12, kind="cup", mat="glaze_sage", name=f"A09.studio.cup{bi}")
    plate_stack(bx + 1.0, by + .08, bh, n=3, r=.13, mat="glaze_rust")
    tool_jar(bx + .80, by + .23, bh, f"A09.studio.tools{bi}")
    tool_jar(bx - .47, by - .23, bh, f"A09.studio.tools{bi}.b", r=.055, h=.115)
    place_asset("binder_notebook", f"A09.studio.book{bi}", bx - .18, by + .20, bh + .002, scale=.45, rot=.25 + bi * .3)
    # clay sponge and wooden rib
    box(f"A09.studio.sponge{bi}", bx + .13, by - .18, bx + .25, by - .08, bh + .001, bh + .025, "clay", .01, 2, "prop")
    cylinder_between(f"A09.studio.rib{bi}", (bx + .2, by + .25, bh + .02), (bx + .43, by + .22, bh + .02), .012, "oak", verts=10)

# ceramic shelf density for kiln/glaze shelves: big_shelf already fills them.

# small clay bowls drying on wheel head already built; add a couple to the kiln shelf? done by big_shelf.

# ------------------------------------------------------------------ lighting (new fixtures; same light points as design)
for ob in list(bpy.data.objects):
    if ob.type == "LIGHT":
        bpy.data.objects.remove(ob, do_unlink=True)

def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

def add_area(name, x, y, z, sx, sy, energy, color, target=None):
    ld = bpy.data.lights.new(name, "AREA"); ld.energy = energy; ld.color = color; ld.shape = "RECTANGLE"; ld.size = sx; ld.size_y = sy
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = (x, y, z)
    if target: aim(o, target)
    BOOKKEEPING["lights"].append({"name": name, "type": "AREA", "energy": energy}); return o

def add_point(name, x, y, z, energy, color, radius=.05):
    ld = bpy.data.lights.new(name, "POINT"); ld.energy = energy; ld.color = color; ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = (x, y, z)
    BOOKKEEPING["lights"].append({"name": name, "type": "POINT", "energy": energy}); return o

def add_spot(name, x, y, z, target, energy, color, angle_deg=55, blend=.5):
    ld = bpy.data.lights.new(name, "SPOT"); ld.energy = energy; ld.color = color; ld.spot_size = math.radians(angle_deg); ld.spot_blend = blend; ld.shadow_soft_size = .04
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = (x, y, z); aim(o, target)
    BOOKKEEPING["lights"].append({"name": name, "type": "SPOT", "energy": energy}); return o


def k2rgb(k):
    if k < 3200: return (1.0, 0.72, 0.48)
    if k < 3600: return (1.0, 0.80, 0.61)
    return (1.0, 0.88, 0.77)

for L in D["lights"]:
    typ = L["type"]; col = k2rgb(L.get("kelvin", 3000)); pts = L["points"]
    if typ == "pendant":
        # hand-blown cone shades with warm point sources (design point positions preserved)
        for i, (x, y) in enumerate(pts):
            cylinder_between(f"A09.pendant.{i}.cord", (x, y, 3.78), (x, y, 2.28), .0045, "bronze", verts=8)
            cyl(f"A09.pendant.{i}.cap", x, y, .035, 2.24, 2.30, "bronze", verts=20, bevel=.004)
            # shade: cone, wider at bottom, with a small inner emissive rim
            lathe(f"A09.pendant.{i}.shade", [(0.22,1.0),(0.48,0.98),(0.75,0.82),(0.96,0.45),(1.0,0.12),(0.92,0.0),(0.88,0.10),(0.72,0.45),(0.46,0.81),(0.20,0.92)], x, y, 2.03, .16, .26, "glaze_cream", seg=36)
            sphere(f"A09.pendant.{i}.bulb", x, y, 2.077, .035, "warm_led")
            add_point(f"A09.pendant.{i}.light", x, y, 2.067, 20.0, col, .04)
    elif typ == "track":
        # track rail + directional spots toward the two plinth rows
        box("A09.track.rail.gallery", 11.5, 2.37, 18.5, 2.43, 3.63, 3.69, "bronze", .005, 2, "prop")
        for i, (x, y) in enumerate(pts):
            target = (x, 1.2 if i % 2 == 0 else 3.6, 1.15)
            cyl(f"A09.track.{i}.body", x, y, .04, 3.48, 3.58, "charcoal", verts=18, bevel=.006)
            add_spot(f"A09.track.{i}.light", x, y, 3.46, target, 120.0, col, 52, .55)
    elif typ == "linear":
        for i, (x, y) in enumerate(pts):
            # slim suspended linear fixture: warm diffuser + dark slim canopy
            box(f"A09.linear.{i}.body", x - .72, y - .055, x + .72, y + .055, 3.68, 3.77, "bronze", .008, 2, "prop")
            box(f"A09.linear.{i}.diffuser", x - .67, y - .038, x + .67, y + .038, 3.675, 3.683, "warm_led", .002, 2, "prop")
            for sx in (x - .55, x + .55): cylinder_between(f"A09.linear.{i}.wire", (sx, y, 3.78), (sx, y, 3.70), .002, "bronze", verts=6)
            add_area(f"A09.linear.{i}.light", x, y, 3.65, 1.30, .30, 36.0, col, target=(x, y, 0.9))
    else:
        # bulkhead / downlight: compact recessed area light at the design point
        for i, (x, y) in enumerate(pts):
            cyl(f"A09.downlight.{i}.trim", x, y, .095, 3.73, 3.78, "bronze", verts=24, bevel=.004)
            cyl(f"A09.downlight.{i}.lens", x, y, .07, 3.725, 3.732, "warm_led", verts=24)
            add_area(f"A09.downlight.{i}.light", x, y, 3.70, .24, .24, 20.0, col, target=(x, y, 0.9))

# window portals (as in Route A) keep HDRI sampling efficient
for nm, loc, rot, sz in [("A09.portal.south", (10.0, -0.015, 1.9), (math.radians(90), 0, 0), (20.0, 3.6)), ("A09.portal.east", (20.02, 6.0, 1.9), (math.radians(90), 0, math.radians(90)), (12.0, 3.6))]:
    ld = bpy.data.lights.new(nm, "AREA"); ld.shape = "RECTANGLE"; ld.size = sz[0]; ld.size_y = sz[1]; ld.cycles.is_portal = True
    o = bpy.data.objects.new(nm, ld); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot

# Broad, low-intensity warm fills lift the ceiling and seating-side bounce without changing
# the visible fixture design; they are camera-invisible and are recorded as lighting only.
for nm, x, y, z, sx, sy, en, col, tgt in [
    ("A09.fill.gallery", 15.6, 2.7, 3.45, 7.0, 4.0, 35.2, (1.0, .88, .76), (15.6, 2.7, .6)),
    ("A09.fill.tea", 3.2, 2.5, 3.40, 5.2, 3.8, 52.8, (1.0, .83, .67), (3.2, 2.5, .5)),
    ("A09.fill.entry", 9.8, 1.4, 3.45, 2.2, 2.2, 7.7, (1.0, .87, .74), (9.8, 1.4, .5)),
]:
    fo = add_area(nm, x, y, z, sx, sy, en, col, target=tgt)
    try: fo.visible_camera = False
    except Exception: pass

# ------------------------------------------------------------------ artwork + brand typography (original graphics)
poster_plane("poster.studio.fired", ASSETS / "graphics" / "poster-fired-by-hand.png", 6.55, 7.35, 11.985, 1.22, 2.29)
poster_plane("poster.gallery.glaze", ASSETS / "graphics" / "poster-glaze-library.png", 19.30, 19.95, 4.914, 2.36, 3.32)
text3d("sign.tea.kiln", "KILN & CO.", 3.25, 4.914, 2.95, .28, "bronze", "serif")
text3d("sign.gallery.kiln", "KILN & CO.", 15.4, 4.914, 2.72, .31, "bronze", "serif")
text3d("sign.gallery.sub", "GALLERY   /   FIRED BY HAND", 15.4, 4.914, 2.40, .085, "bronze", "sans")
text3d("sign.studio.kiln", "KILN & CO.", 4.3, 11.95, 2.52, .27, "bronze", "serif")
text3d("sign.studio.sub", "STUDIO   /   MAKING", 4.3, 11.95, 2.24, .082, "bronze", "sans")

# soft rug under tea lounge furniture (within the y=0.3..1.9 seating area, not a route)
box("A09.rug.tea", .55, .30, 5.05, 1.72, .008, .014, "rug_linen", .002, 2, "prop")

# tiny table number cards / menu cards for in-use feel
for k, (xx, yy) in enumerate([(1.15, 1.38), (4.75, 1.38), (2.0, 3.52)]):
    box(f"A09.card.{k}", xx - .055, yy - .003, xx + .055, yy + .003, .76 if k < 2 else 1.055, .76 + .065 if k < 2 else 1.055 + .065, "card", .001, 2, "prop")

# ------------------------------------------------------------------ final scene settings
sc.cycles.seed = 7
for v in B["views"]:
    cb = bpy.data.objects.get("cam." + v)
    if not cb: raise RuntimeError("missing cam " + v)
    cb.location = B["views"][v]["loc"]; cb.data.lens = B["views"][v]["lens_mm"]
    cb.rotation_euler = (Vector(B["views"][v]["target"]) - Vector(cb.location)).to_track_quat("-Z", "Y").to_euler()
    cb.data.dof.use_dof = True; cb.data.dof.focus_distance = (Vector(B["views"][v]["target"]) - Vector(cb.location)).length; cb.data.dof.aperture_fstop = 6.3
sc.camera = bpy.data.objects["cam.hero"]
sc.view_settings.exposure = 2.0

bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))
manifest = {
    "route": "B", "base_route_a_blend": A_BLEND, "out_blend": str(OUT_BLEND),
    "geometry_policy": "architecture kept from Alpha 08/Route A; all 69 design furniture footprints/positions retained; rebuilt presentation geometry stays inside original furniture footprints where applicable",
    "design_furniture_count": len(D["furniture"]), "lots_built": idx,
    "counts": {"all_objects": len(bpy.data.objects), "mesh_objects": sum(1 for o in bpy.data.objects if o.type == "MESH"), "lights": len(BOOKKEEPING["lights"]), "text_objects": len(BOOKKEEPING["text"]), "asset_instances": len(BOOKKEEPING["asset_instances"]), "props": len(BOOKKEEPING["prop"]) + len(BOOKKEEPING["props"])},
    "asset_instances": BOOKKEEPING["asset_instances"], "text": BOOKKEEPING["text"], "lights": BOOKKEEPING["lights"],
    "camera": B["views"], "materials_used": sorted(set(x for o in bpy.data.objects if o.type == "MESH" for m in o.data.materials if m for x in [m.name]))
}
Path(str(OUT_BLEND).replace(".blend", ".manifest.json")).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
print("ROUTE_B_DONE", manifest["counts"], flush=True)
