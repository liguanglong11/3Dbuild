#!/usr/bin/env python3
"""Alpha11 evidence: image metrics, image index, timings and file hashes."""
import json, hashlib
from pathlib import Path
from PIL import Image
import numpy as np
BASE=Path(__file__).resolve().parent; ROOT=BASE.parents[2]
D=ROOT/"交接包/docs/EXTERNAL_VISUAL_INTELLIGENCE_ALPHA_11_2026-12-21"; G=D/"generated"; E=D/"evidence"
def rec(p,root=ROOT):
    p=Path(p); return {"path":str(p.relative_to(root)),"bytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}
metrics={}
for p in sorted(G.rglob('*')):
    if p.suffix.lower() not in ('.png','.jpg','.jpeg'): continue
    im=Image.open(p).convert('RGB'); a=np.asarray(im).astype(np.float32)/255; lum=.2126*a[...,0]+.7152*a[...,1]+.0722*a[...,2]
    metrics[str(p.relative_to(D))]={"width":im.width,"height":im.height,"mean_luma":round(float(lum.mean()),4),"clipped_fraction":round(float((a.max(2)>=.99).mean()),4),"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}
(E/'final-metrics.json').write_text(json.dumps({"note":"sRGB proxy diagnostics only; includes compare sheets and baselines; not photometric calibration","images":metrics},ensure_ascii=False,indent=2)+'\n')
idx=[]
for p in sorted(G.rglob('*')):
    if p.suffix.lower() not in ('.png','.jpg') or 'compare' in p.parts: continue
    idx.append(rec(p,D))
(E/'image-index.json').write_text(json.dumps({"schema":"maibuild/alpha11/image-index/1.0","images":idx},ensure_ascii=False,indent=2)+'\n')
TM={"Alpha09_baseline_4views":"inherited Alpha09 D′ 1400x900 read-only copies; not re-rendered",
"Alpha10_baseline_4views":"inherited Alpha10 F′ 1400x900 read-only copies; not re-rendered",
"X1_luxcore_full4_1400x900_32spp": {"hero":39.2,"studio":47.5,"gallery":39.7,"tea":43.7,"studio_v2_after_exposure":48.4,"note":"times from render logs; exposure .4 except studio v2 5.6; OIDN on; CPU PATH/ Sobol; no paid"},
"X1_previews":"clay 8spp 4.1s; cycles-node 8spp 5.4s; exp1 16spp 8.4s; studio exp2 10.1s; exp4 10.0s; exp5.6 9.9s (700x450)",
"A1_fsrcnn_x4": {"hero":1.6,"studio":1.9,"gallery":1.1,"tea":1.1,"note":"1400x900 → 5600x3600; then Lanczos 2800x1800"},
"A2_real_esrgan":"no time; blocked after partial 33.4MB weight download (~3.3MB) via multiple single/parallel retries",
"A3_cloud_edit":"0s; immediate API key error; no paid call",
"H2_luxcore_then_fsrcnn":"1.6s FSRCNN after LuxCore hero; 1400x900 preview; failed to solve material/noise",
"overall_wall_time":"short local CPU session ~20 min; no paid services"}
(E/'render-timings.json').write_text(json.dumps(TM,ensure_ascii=False,indent=2)+'\n')
files=[]
for p in sorted(D.rglob('*')):
    if p.is_file() and p.name!='file-hashes.json': files.append(rec(p))
for p in sorted(BASE.glob('*.py'))+sorted(BASE.glob('*.md')): files.append(rec(p))
(E/'file-hashes.json').write_text(json.dumps({"schema":"maibuild/alpha11/file-hashes/1.0","files":files},ensure_ascii=False,indent=2)+'\n')
print('alpha11 evidence: metric images',len(metrics),'index files',len(idx),'hashed files',len(files))
