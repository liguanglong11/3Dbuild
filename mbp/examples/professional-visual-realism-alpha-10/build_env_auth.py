#!/usr/bin/env python3
"""Route F: human-free authenticity pass on the Alpha09 Route B scene.
Adds glaze-test tiles, shelf labels, real fruit; slightly deeper lighting; DoF f/4.5.
Keeps architecture, 69 design anchors and all four frozen cameras untouched.
"""
import bpy, json, math, sys, glob
from pathlib import Path
from mathutils import Vector

BASE = Path(__file__).resolve().parent
D = BASE.parents[2] / "交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21"
OUT = Path(sys.argv[sys.argv.index("--") + 1]) if sys.argv[sys.argv.index("--") + 1:] else BASE / "renders/route_f"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(BASE / "renders/route_b_base.blend"))
sc = bpy.context.scene
D0 = json.loads((D / "evidence/design.json").read_text())
sc.cycles.seed = 105
sc.render.resolution_x = 1400; sc.render.resolution_y = 900; sc.render.resolution_percentage = 100

# 1. More photographic contrast: reduce the broad fill and deepen local gallery/tea pools.
for ob in bpy.data.objects:
    if ob.type != "LIGHT": continue
    n = ob.name
    if "A09.fill.gallery" in n: ob.data.energy = 35.2
    elif "A09.fill.tea" in n: ob.data.energy = 52.8
    elif "A09.fill.entry" in n: ob.data.energy = 7.7
    elif "A09.track." in n and ob.data.type == "SPOT": ob.data.energy = 120.0
    elif "A09.pendant." in n and ob.data.type == "POINT": ob.data.energy = 20.0
for k in ("hero", "studio", "gallery", "tea"):
    c = bpy.data.objects.get("cam." + k)
    if c: c.data.dof.aperture_fstop = 4.5

# 2. Glaze-test tile board above the studio shelf (wall y=11.985 on the studio side).
def mat(name):
    m = bpy.data.materials.get(name)
    if m is None: raise KeyError(name)
    return m

def box(name, x0, y0, x1, y1, z0, z1, m, bevel=0.003):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0+x1)/2, (y0+y1)/2, (z0+z1)/2))
    o = bpy.context.object; o.name = name; o.dimensions = (x1-x0, y1-y0, z1-z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat(m))
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL"); b.width = bevel; b.segments = 2
    return o

box("A10_glaze_board", 0.92, 11.965, 2.66, 11.985, 2.17, 3.14, "oak", 0.005)
glazes = ["glaze_white", "glaze_blue", "glaze_rust", "glaze_sage", "glaze_cream",
          "glaze_amber", "glaze_charcoal", "glaze_mist", "glaze_white",
          "glaze_rust", "glaze_sage", "glaze_blue", "glaze_cream", "glaze_amber", "glaze_charcoal"]
k = 0
for r in range(3):
    for c in range(5):
        x = 1.13 + c * 0.28; z = 2.91 - r * 0.30
        box(f"A10_testtile_{k:02d}", x-0.085, 11.955, x+0.085, 11.968, z-0.085, z+0.085, glazes[k], 0.004)
        k += 1

# 3. Small shelf labels along the front edge of each shelf (inventory/price-tag feel).
label_i = 0
for gi, f in enumerate(D0["furniture"]):
    if f["kind"] != "shelf": continue
    x, y, w, d, h = f["x"], f["y"], f["w"], f["d"], f["h"]
    yfront = y - d / 2 - 0.002
    for level in (0.80, 1.30, 1.78):
        for c in range(3):
            xx = x - w / 2 + w * (0.18 + c * 0.30)
            box(f"A10_shelflabel_{label_i:03d}", xx - 0.055, yfront - 0.004, xx + 0.055, yfront, level, level + 0.055, "card", 0.001)
            label_i += 1

# 4. Real CC0 fruit (Poly Haven 1k glTF) - small styling, not new furniture/layout.
def import_fruit(aid, target_h, x, y, z, rotz=0.0):
    folder = BASE / "assets/models" / aid
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(next(folder.glob("*.gltf"))))
    new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in new: o.select_set(True)
    bpy.context.view_layer.objects.active = new[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vs = [Vector(v.co) for v in o.data.vertices]
    zmin = min(v.z for v in vs); zmax = max(v.z for v in vs)
    s = target_h / (zmax - zmin); o.scale = (s, s, s); bpy.context.view_layer.update()
    b = [o.matrix_world @ Vector(c) for c in o.bound_box]
    cx = (min(v.x for v in b) + max(v.x for v in b)) / 2; cy = (min(v.y for v in b) + max(v.y for v in b)) / 2; mz = min(v.z for v in b)
    o.location.x += x - cx; o.location.y += y - cy; o.location.z += z - mz
    o.rotation_euler[2] = rotz
    o.name = "A10_env_" + aid + "_" + str(x) + "_" + str(y)
    return o

# a few apples nested in the existing wooden bowl on the gallery table; pears beside tea service
for i, (xx, yy, zz, hh) in enumerate([(18.03, 2.20, .765, .082), (18.15, 2.15, .775, .078), (18.10, 2.27, .78, .085)]):
    try: import_fruit("food_apple_01", hh, xx, yy, zz, i * 1.2)
    except Exception as e: print("FRUIT_ERR", e)
for i, (xx, yy, zz, hh) in enumerate([(4.86, 3.52, 1.055, .11), (4.93, 3.60, 1.055, .10)]):
    try: import_fruit("food_pears_asian_01", hh, xx, yy, zz, i * 0.8)
    except Exception as e: print("FRUIT_ERR", e)
try: import_fruit("food_lychee_01", .055, 18.09, 2.11, .84, 0.6)
except Exception as e: print("FRUIT_ERR", e)

# 5. Export manifest before rendering
bpy.ops.wm.save_as_mainfile(filepath=str(BASE / "renders/route_f_scene.blend"))
print("A10_ENV_BUILT", len(bpy.data.objects), "labels", label_i, "tiles", k)
