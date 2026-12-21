#!/usr/bin/env python3
"""Alpha11 external renderer test: BlendLuxCore 2.10.2 (LuxCore 2.10.1) on the fixed KILN & CO scene.
Run: Blender -b SCENE.blend --python render_luxcore.py -- OUTDIR VIEWS RX RY SAMPLES PREFIX
No Blender geometry/material edits: only renderer switch/settings.
"""
import bpy, sys, time, json, traceback
from pathlib import Path
A=sys.argv[sys.argv.index("--")+1:]
OUT=Path(A[0]); VIEWS=A[1].split(","); RX=int(A[2]); RY=int(A[3]); SPP=int(A[4]); PREFIX=A[5]
EXPOSURE=float(A[6]) if len(A)>6 else 1.0
OUT.mkdir(parents=True,exist_ok=True)
sc=bpy.context.scene
log={"external_renderer":"LuxCore 2.10.1 via BlendLuxCore 2.10.2","views":[],"resolution":[RX,RY],"samples":SPP,"engine":"PATH","device":"CPU"}
try:
    sc.render.engine="LUXCORE"
    # BlendLuxCore needs this flag to read existing Cycles/Principled node trees
    # through its cycles_node_reader; without it every PBR material falls back to clay.
    for m in bpy.data.materials:
        if m.use_nodes and hasattr(m, "luxcore"):
            try: m.luxcore.use_cycles_nodes = True
            except Exception: pass
    sc.luxcore.config.engine="PATH"
    sc.luxcore.config.device="CPU"
    sc.luxcore.config.sampler="SOBOL"
    sc.luxcore.halt.enable=True; sc.luxcore.halt.use_samples=True; sc.luxcore.halt.samples=SPP
    sc.luxcore.denoiser.enabled=True
    sc.luxcore.denoiser.type="OIDN"
    sc.luxcore.config.seed=11
    sc.render.resolution_x=RX; sc.render.resolution_y=RY; sc.render.resolution_percentage=100
    sc.render.image_settings.file_format="PNG"; sc.render.image_settings.color_mode="RGB"
    sc.render.film_transparent=False
    # LuxCore owns its film/tone mapping. Try the same AgX view transform Blender uses.
    try: sc.view_settings.view_transform="AgX"; sc.view_settings.look="AgX - Medium High Contrast"
    except Exception: pass
    sc.view_settings.exposure=EXPOSURE
    log["exposure"]=EXPOSURE
    for v in VIEWS:
        sc.camera=bpy.data.objects["cam."+v]; sc.render.filepath=str(OUT/f"{PREFIX}-{v}.png")
        t=time.time(); bpy.ops.render.render(write_still=True)
        log["views"].append({"view":v,"seconds":round(time.time()-t,1),"file":sc.render.filepath})
        print("LUX_RENDERED",v,round(time.time()-t,1),flush=True)
    log["ok"]=True
except Exception as e:
    log["ok"]=False; log["error"]=repr(e); log["traceback"]=traceback.format_exc(); print("LUX_ERROR",repr(e),flush=True)
(OUT/f"{PREFIX}-lux-log.json").write_text(json.dumps(log,indent=2)+"\n")
print("LUX_DONE",log.get("ok"))
