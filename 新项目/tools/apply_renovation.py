#!/usr/bin/env python3
"""应用改造：把校验通过的操作落到构件清单，并重新生成模型与平面图。

规则：
    允许        → 执行
    需复核      → 执行，但打上「需复核」标记
    拒绝        → 不执行，记录原因

用法：
    .venv/bin/python 新项目/tools/apply_renovation.py 新项目/out -o 新项目/out
读：构件清单.json、改造记录.json、placement_final.json
写：构件清单_改造后.json、改造后.glb、改造前后平面.png
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import trimesh


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def box_plan(x0, x1, y0, y1, z0, z1):
    """在落位图坐标系里造一个盒子，导出时 Y 朝上（x→X，y→-Z）。"""
    v = np.array([[x0, z0, y0], [x1, z0, y0], [x1, z0, y1], [x0, z0, y1],
                  [x0, z1, y0], [x1, z1, y0], [x1, z1, y1], [x0, z1, y1]], float)
    f = np.array([[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
                  [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
                  [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]])
    return trimesh.Trimesh(vertices=v, faces=f, process=False)


def wall_to_boxes(b, w, thick):
    """把一面墙（按立面+跨+标高）变成盒子。"""
    L, W = b["外接矩形_m"][0], b["外接矩形_m"][1]
    cx, cy = b["形心_局部"]
    ang = math.radians(b["外接矩形_m"][2])
    ca, sa = math.cos(ang), math.sin(ang)
    u0, u1 = w["跨"]
    z0, z1 = w["标高_m"]
    f = w["立面"]
    if f.startswith("长"):
        line = W / 2 if f == "长边A" else -W / 2
        p0 = np.array([(u0 + u1) / 2 - cx, 0])
        local = np.array([[u0, line - thick / 2], [u1, line - thick / 2],
                          [u1, line + thick / 2], [u0, line + thick / 2]])
    else:
        line = L / 2 if f == "短边A" else -L / 2
        local = np.array([[line - thick / 2, u0], [line - thick / 2, u1],
                          [line + thick / 2, u1], [line + thick / 2, u0]])
    # 局部 → 落位图（绕形心旋转）
    R = np.array([[ca, -sa], [sa, ca]])
    pts = local @ R.T + np.array([cx, cy])
    x0, y0 = pts[:, 0].min(), pts[:, 1].min()
    x1, y1 = pts[:, 0].max(), pts[:, 1].max()
    return box_plan(x0, x1, y0, y1, z0, z1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out

    comp = load(out / "构件清单.json")
    recs = load(out / "改造记录.json").get("记录", [])
    plan = load(out / "placement_final.json")
    B = {b["编号"]: b for b in plan["建筑"]}

    log = []
    for r in recs:
        code = r.get("建筑")
        if code not in comp:
            continue
        c = comp[code]
        verdict = r["结论"]
        if verdict == "拒绝":
            log.append({"操作": r["操作"], "建筑": code, "结果": "未执行", "原因": r["理由"]})
            continue
        mark = "已执行（需复核）" if verdict == "需复核" else "已执行"
        if r["操作"] == "拆墙":
            before = len(c["墙"])
            c["墙"] = [w for w in c["墙"] if w["id"] != r["墙"]]
            log.append({"操作": "拆墙", "建筑": code, "对象": r["墙"], "结果": mark,
                        "墙数": f"{before} → {len(c['墙'])}"})
        elif r["操作"] == "墙开洞":
            w = next((x for x in c["墙"] if x["id"] == r["墙"]), None)
            if w:
                w.setdefault("洞口", []).append({
                    "id": f"{w['id']}-OP{len(w.get('洞口', [])) + 1}", "类型": "门",
                    "宽_m": r.get("宽"), "高_m": r.get("高"), "底标高_m": r.get("窗台", 0),
                    "来源": "改造新增"})
                log.append({"操作": "墙开洞", "建筑": code, "对象": r["墙"], "结果": mark})
        elif r["操作"] == "楼板开洞":
            if c["楼板"]:
                c["楼板"][-1].setdefault("开洞", []).append(
                    {"宽_m": r.get("宽"), "高_m": r.get("高"),
                     "位置_u": r.get("位置_u"), "位置_v": r.get("位置_v"),
                     "来源": "改造新增"})
            log.append({"操作": "楼板开洞", "建筑": code, "结果": mark,
                        "尺寸": f"{r.get('宽')}×{r.get('高')} m"})
        elif r["操作"] == "加楼梯":
            c.setdefault("楼梯", []).append({"长_m": r.get("长"), "宽_m": r.get("宽"),
                                          "层高_m": 4.25, "来源": "改造新增"})
            log.append({"操作": "加楼梯", "建筑": code, "结果": mark})
        elif r["操作"] == "加夹层":
            c["楼板"].append({"id": f"{code}-S-Mezz", "标高_m": [3.2, 3.3], "厚_m": 0.1,
                            "平面_m": [10, 6], "承重": False, "来源": "改造新增"})
            log.append({"操作": "加夹层", "建筑": code, "结果": mark})

    (dest / "构件清单_改造后.json").write_text(json.dumps(comp, ensure_ascii=False, indent=1),
                                           encoding="utf-8")

    # ── 从构件重建模型 ──
    meshes = []
    for code, c in comp.items():
        b = B.get(code)
        if not b:
            continue
        ang = math.radians(b["外接矩形_m"][2])
        cx, cy = b["形心_局部"]
        ca, sa = math.cos(ang), math.sin(ang)
        for col in c["柱"]:
            w, d = col["截面_m"]
            u, v = col["u"], col["v"]
            pts = np.array([[u - w / 2, v - d / 2], [u + w / 2, v - d / 2],
                            [u + w / 2, v + d / 2], [u - w / 2, v + d / 2]]) @ np.array([[ca, -sa], [sa, ca]]).T
            pts += np.array([cx, cy])
            meshes.append(box_plan(pts[:, 0].min(), pts[:, 0].max(),
                                   pts[:, 1].min(), pts[:, 1].max(), 0, col["高_m"]))
        for s in c["楼板"]:
            # 板用建筑轮廓尺寸，不能用网格包围盒（会大出两倍）
            Lb, Wb = b["外接矩形_m"][0], b["外接矩形_m"][1]
            ring = np.array([[-Lb / 2, -Wb / 2], [Lb / 2, -Wb / 2],
                             [Lb / 2, Wb / 2], [-Lb / 2, Wb / 2]]) @ np.array([[ca, -sa], [sa, ca]]).T
            ring += np.array([cx, cy])
            z0, z1 = s["标高_m"][0], s["标高_m"][0] + s["厚_m"]
            meshes.append(box_plan(ring[:, 0].min(), ring[:, 0].max(),
                                   ring[:, 1].min(), ring[:, 1].max(), z0, z1))
        for w in c["墙"]:
            meshes.append(wall_to_boxes(b, w, w["厚_m"]))

    scene = trimesh.Scene()
    for i, m in enumerate(meshes):
        scene.add_geometry(m, node_name=f"part{i}", geom_name=f"part{i}")
    glb = dest / "改造后.glb"
    scene.export(glb)
    print(f"→ {glb}（{len(meshes)} 个构件盒：柱/板/墙）")
    for l in log:
        print(f"  [{l['结果']}] {l['建筑']} {l['操作']} {l.get('对象','')} {l.get('原因','')}")
    print(f"→ {dest/'构件清单_改造后.json'}")


if __name__ == "__main__":
    main()
