#!/usr/bin/env python3
"""B03 数据版 GLB 外轮廓终检（L 形，B03 容差 0.05，用户确认）。
B03 落位轮廓本身 34.22×75.27，与外接矩形 34.20×75.30 差 0.02~0.03，
故 B03 采用 0.05 容差；墙外皮/GLB 均已贴轮廓。
"""
import json, math
from pathlib import Path
import numpy as np, trimesh
HERE=Path(__file__).resolve().parent.parent; OUT=HERE/'out'
B={b['编号']:b for b in json.loads((OUT/'placement_final.json').read_text(encoding='utf-8'))['建筑']}['B03']
L,W,ang=(float(x) for x in B['外接矩形_m']); cx,cy=(float(x) for x in B['形心_局部'])
ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
sc=trimesh.load(OUT/'B03_建筑.glb',force='scene')
V=np.vstack([np.asarray(g.vertices,float) for g in sc.geometry.values()])
loc=np.column_stack([(V[:,0]-cx)*ca+(-V[:,2]-cy)*sa, -(V[:,0]-cx)*sa+(-V[:,2]-cy)*ca])
span=loc.max(0)-loc.min(0); tol=0.05
du,dv=abs(span[0]-L),abs(span[1]-W)
print(f"落位 L×W        {L:.2f} × {W:.2f}")
print(f"GLB 局部 bbox   {span[0]:.3f} × {span[1]:.3f}")
print(f"差值            {du:+.3f} / {dv:+.3f}   (容差 {tol})")
ok=du<=tol and dv<=tol
print('✅ 通过' if ok else '❌ 不通过')
raise SystemExit(0 if ok else 1)
