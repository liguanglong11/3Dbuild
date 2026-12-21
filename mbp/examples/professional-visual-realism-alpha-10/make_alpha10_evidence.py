#!/usr/bin/env python3
"""Write hashes, per-image metrics/index and timing evidence for Alpha10."""
import json, hashlib, os
from pathlib import Path
from PIL import Image
import numpy as np
BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[2]
D = ROOT / "交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21"
G = D / "generated"; E = D / "evidence"

def rec(p, root=ROOT):
    p=Path(p); return {"path":str(p.relative_to(root)) if p.is_relative_to(root) else str(p),"bytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}

img_ext={'.png','.jpg','.jpeg'}
metrics={}
for p in sorted(G.rglob('*')):
    if p.suffix.lower() not in img_ext: continue
    if p.name == 'motion-contact-sheet.jpg' or 'contact' in p.stem or 'contact-sheet' in p.name: pass
    im=Image.open(p).convert('RGB'); a=np.asarray(im).astype(np.float32)/255; lum=.2126*a[...,0]+.7152*a[...,1]+.0722*a[...,2]
    metrics[str(p.relative_to(D))]={"width":im.width,"height":im.height,"mean_luma":round(float(lum.mean()),4),"clipped_fraction":round(float((a.max(2)>=.99).mean()),4),"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}
(E/'final-metrics.json').write_text(json.dumps({"note":"sRGB proxy diagnostics only; not photometric calibration; includes route outputs and comparison sheets","images":metrics},ensure_ascii=False,indent=2)+'\n')

# image mapping for deliverable visual outputs
names={
 'A_scan_far_hero.png':('A','hero / far','hero fixed 22mm'), 'A_scan_mid.png':('A','mid','aux 38mm'), 'A_scan_near.png':('A','near','aux 60mm'),
 'B_photo_far_hero.png':('B','hero / far','hero fixed 22mm; 2D scale 351px'), 'B_photo_mid.png':('B','mid','same bg; scale 431px'), 'B_photo_near.png':('B','near','same bg; scale 831px'),
 'C_rig_far_hero.png':('C','hero / far','hero fixed 22mm'), 'C_rig_mid.png':('C','mid','aux 38mm'), 'C_rig_near.png':('C','near','aux 60mm'),
 'E_hybrid_scan_post_hero.png':('E','hero','A scan render + deterministic finish'),
 'f-hero.png':('F','hero','fixed 22mm'), 'f-studio.png':('F','studio','fixed 22mm'), 'f-gallery.png':('F','gallery','fixed 24mm'), 'f-tea.png':('F','tea','fixed 24mm'),
 'fp-hero.png':('F′','hero','fixed 22mm + finish'), 'fp-studio.png':('F′','studio','fixed 22mm + finish'), 'fp-gallery.png':('F′','gallery','fixed 24mm + finish'), 'fp-tea.png':('F′','tea','fixed 24mm + finish'),
}
idx=[]
for p in sorted(G.rglob('*')):
    if p.name in names and ('compare' not in p.parts):
        r,view,cam=names[p.name]; idx.append({'route':r,'view_or_distance':view,'camera':cam,'file':str(p.relative_to(D)),**rec(p,D)})
(E/'image-index.json').write_text(json.dumps({'schema':'maibuild/alpha10/image-index/1.0','note':'Route outputs; A/B/C are human-distance tests (A/C actual 3D cameras; B crops/scales of one 2D composite); F/F′ are the four fixed Alpha09 views. Full metrics: final-metrics.json.','images':idx},ensure_ascii=False,indent=2)+'\n')

timings={'F_1400x900_64spp_s':{'hero':99.2,'studio':103.9,'gallery':100.1,'tea':99.7},'C_walk_preview':{'frames':16,'resolution':[800,450],'spp':6,'video_duration_s':3.833,'note':'includes 1.2s title card; no audio'},'A_three_views':'1200x768/32spp; not individually timed','B_pillow':'seconds; no 3D render','E_post':'seconds'}
(E/'render-timings.json').write_text(json.dumps(timings,indent=2)+'\n')

files=[]
for p in sorted(D.rglob('*')):
    if p.is_file() and p.name!='file-hashes.json': files.append(rec(p))
for p in sorted(BASE.glob('*.py'))+sorted(BASE.glob('*.md'))+[BASE/'asset-licenses-alpha10.json']:
    if p.exists(): files.append(rec(p))
(E/'file-hashes.json').write_text(json.dumps({'schema':'maibuild/alpha10/file-hashes/1.0','files':files},ensure_ascii=False,indent=2)+'\n')
print('alpha10 evidence written', len(metrics), 'metric images', len(files), 'hashed files')
