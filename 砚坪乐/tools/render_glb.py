#!/usr/bin/env python3
"""把 GLB 用软件光栅画成 PNG（不依赖 OpenGL，matplotlib 3D 画大网格会糊）。

用法: .venv/bin/python 砚坪乐/tools/render_glb.py [glb] [out.png] [azim] [elev]
"""
import sys
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw

PROJ = Path(__file__).resolve().parents[1]


def load_mesh(path):
    sc = trimesh.load(path)
    if isinstance(sc, trimesh.Scene):
        geoms = []
        for g in sc.geometry.values():
            if g.vertices.shape[0] == 0:
                continue
            g = g.copy()
            g.visual.face_colors  # 触发
            geoms.append(g)
        mesh = trimesh.util.concatenate(geoms)
    else:
        mesh = sc
    return mesh


def render(glb, png, azim=-62, elev=38, width=2000, height=1300):
    mesh = load_mesh(glb)
    tri = mesh.vertices[mesh.faces]
    fc = np.array(mesh.visual.face_colors)
    if fc.shape[0] != tri.shape[0]:
        fc = np.tile(np.array([180, 180, 180, 255]), (tri.shape[0], 1))

    az, el = np.radians(azim), np.radians(elev)
    eye_dir = np.array([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)])
    forward = -eye_dir
    right = np.cross(forward, np.array([0.0, 0.0, 1.0]))
    right /= np.linalg.norm(right)
    upv = np.cross(right, forward)

    tri_c = tri.mean(axis=1)
    center = tri_c.mean(axis=0)
    q = tri.reshape(-1, 3) - center
    sx = (q @ right).reshape(-1, 3)
    sy = (q @ upv).reshape(-1, 3)
    dep = (q @ forward).reshape(-1, 3)

    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ln = np.linalg.norm(n, axis=1)
    ok = ln > 1e-9
    n[ok] /= ln[ok, None]
    facing = n @ eye_dir > 0
    keep = ok & facing

    minx, maxx = sx[keep].min(), sx[keep].max()
    miny, maxy = sy[keep].min(), sy[keep].max()
    pad = 40
    scale = min((width - 2 * pad) / (maxx - minx), (height - 2 * pad) / (maxy - miny))
    ox = (width - (maxx - minx) * scale) / 2 - minx * scale
    oy = height - (height - (maxy - miny) * scale) / 2 + miny * scale

    light = np.array([0.18, -0.30, 0.94])
    light /= np.linalg.norm(light)

    img = Image.new("RGB", (width, height), (246, 246, 243))
    drw = ImageDraw.Draw(img)

    idx_all = np.nonzero(keep)[0]
    order = idx_all[np.argsort(-dep[idx_all].mean(axis=1))]
    for i in order:
        p = [(sx[i][k] * scale + ox, oy - sy[i][k] * scale) for k in range(3)]
        shade = 0.72 + 0.28 * max(0.0, float(n[i] @ light))
        col = tuple(int(min(255, c * shade)) for c in fc[i][:3])
        area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])
        if abs(area) < 0.05:
            continue
        drw.polygon(p, fill=col)

    img.save(png)
    return png


if __name__ == "__main__":
    glb = sys.argv[1] if len(sys.argv) > 1 else str(PROJ / "out" / "砚坪乐_概念模型.glb")
    out = sys.argv[2] if len(sys.argv) > 2 else str(PROJ / "out" / "model_preview.png")
    az = float(sys.argv[3]) if len(sys.argv) > 3 else -62
    el = float(sys.argv[4]) if len(sys.argv) > 4 else 38
    print(render(glb, out, az, el))
