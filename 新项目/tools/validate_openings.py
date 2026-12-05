#!/usr/bin/env python3
"""门窗关系校验：用「洞口—墙 / 洞口—柱 / 洞口—楼板 / 洞口—洞口」的构件关系查位置。

和 validate_windows.py 的分工：
  validate_windows.py  数据落盘门槛：位置越界、尺寸、挂墙、面积占比
  validate_openings.py 关系校验：洞口是否夹在柱间、是否穿楼板、是否压柱、
                       同层洞口是否重叠、近贴柱面的告警

用法：
    .venv/bin/python 新项目/tools/validate_openings.py 新项目/out/门窗表_修.csv \
        --placement 新项目/out/placement_final.json \
        --components 新项目/out/构件清单_柱墙校正.json \
        [--exceptions 新项目/out/门窗校验豁免.json] [--json 报告.json]

退出码：0 无硬失败（告警/豁免不算失败）；1 有硬失败。
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent

TOL_WALL_S = 0.30       # 洞口中心离墙跨端的允许余量
TOL_WALL_Z0 = 0.50      # 洞口下缘低于墙底的允许余量（门/施工缝）
TOL_WALL_Z1 = 0.35      # 洞口上缘高于墙顶的允许余量（过梁/女儿墙）
TOL_COL = 0.12          # 洞口边到柱面的允许压入量
NEAR_COL = 0.005        # 压入量超过它算“近贴柱面”告警
TOL_SLAB = 0.05         # 洞口与楼板带的允许重叠
TOL_OVERLAP = 0.05      # 同层洞口允许的重叠


def load(p):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def columns_on_facade(comp: dict, face: str, L: float, W: float) -> list[tuple[float, float]]:
    """返回该立面线上的 (沿立面位置, 柱沿立面宽度)。"""
    is_long = face.startswith("长")
    side = 1 if face.endswith("A") else -1
    out = []
    for x in comp.get("柱", []):
        if is_long:
            if abs(x["v"] - side * W / 2) < 0.6:
                out.append((float(x["u"]), float(x["截面_m"][0])))
        else:
            if abs(x["u"] - side * L / 2) < 0.6:
                out.append((float(x["v"]), float(x["截面_m"][1])))
    return sorted(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单_柱墙校正.json"))
    ap.add_argument("--exceptions", default=str(HERE / "out/门窗校验豁免.json"))
    ap.add_argument("--json", default=None)
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    rows = list(csv.DictReader(Path(args.csv).open(encoding="utf-8-sig")))
    plan = {b["编号"]: b for b in load(args.placement)["建筑"]}
    comp = load(args.components)
    if not comp:
        comp = load(HERE / "out/构件清单.json")
    ex = load(args.exceptions)

    fails: dict[str, list[str]] = defaultdict(list)
    warns: dict[str, list[str]] = defaultdict(list)
    notes: list[str] = []
    n_near = 0

    # 同层洞口重叠：先按 (建筑, 立面, 楼层) 分组
    groups: dict[tuple, list[dict]] = defaultdict(list)
    for r in rows:
        code = r.get("建筑")
        wall = next((x for x in comp.get(code, {}).get("墙", [])
                     if x["id"] == r.get("墙编号")), None)
        key = (code, r.get("立面"), round(wall["标高_m"][0], 2) if wall else None)
        groups[key].append(r)
    for key, grp in groups.items():
        grp = sorted(grp, key=lambda r: float(r["沿立面位置_m"]))
        for a, b in zip(grp, grp[1:]):
            sa = float(a["沿立面位置_m"]); wa = float(a["宽_m"])
            sb = float(b["沿立面位置_m"]); wb = float(b["宽_m"])
            ov = (sa + wa / 2) - (sb - wb / 2)
            if ov > TOL_OVERLAP:
                fails["D.洞口重叠"].append(
                    f"{a['洞口编号']} 与 {b['洞口编号']} 在 {key[0]} {key[1]} 重叠 {ov:.2f} m")

    for r in rows:
        code = r.get("建筑")
        face = r.get("立面")
        b = plan.get(code)
        if not b:
            fails["A.墙"].append(f"{code} {face} 未知建筑")
            continue
        L, W = float(b["外接矩形_m"][0]), float(b["外接矩形_m"][1])
        s = float(r["沿立面位置_m"])
        w = float(r["宽_m"]); h = float(r["高_m"])
        sill = float(r["底标高_m"]); top = float(r["顶标高_m"])
        wall = next((x for x in comp.get(code, {}).get("墙", [])
                     if x["id"] == r.get("墙编号")), None)

        # A. 洞口—墙
        if wall is None:
            fails["A.墙"].append(f"{r['洞口编号']} 墙编号 {r.get('墙编号')} 不存在")
        else:
            lo, hi = sorted(wall["跨"])
            z0, z1 = sorted(wall["标高_m"])
            if not (lo - TOL_WALL_S <= s <= hi + TOL_WALL_S):
                fails["A.墙"].append(
                    f"{r['洞口编号']} s={s:.2f} 不在墙 {wall['id']} 跨 {lo:.2f}..{hi:.2f}")
            if sill < z0 - TOL_WALL_Z0:
                fails["A.墙"].append(
                    f"{r['洞口编号']} 底 {sill:.2f} 低于墙 {wall['id']} 底 {z0:.2f}")
            if top > z1 + TOL_WALL_Z1:
                fails["A.墙"].append(
                    f"{r['洞口编号']} 顶 {top:.2f} 高于墙 {wall['id']} 顶 {z1:.2f}")

        # B. 洞口—柱（夹在两柱之间，不压柱面）
        cs = columns_on_facade(comp.get(code, {}), face, L, W)
        if cs:
            left = [c for c in cs if c[0] <= s]
            right = [c for c in cs if c[0] >= s]
            if left and right:
                c_lo = left[-1][0] + left[-1][1] / 2
                c_hi = right[0][0] - right[0][1] / 2
                clash = max(c_lo - (s - w / 2), (s + w / 2) - c_hi, 0.0)
                if clash > TOL_COL:
                    fails["B.柱"].append(
                        f"{r['洞口编号']} 与柱面冲突 {clash:.2f} m"
                        f"（柱间净宽 {c_hi - c_lo:.2f} / 洞宽 {w:.2f}）")
                elif clash > NEAR_COL:
                    n_near += 1
                    warns["B.柱近贴"].append(
                        f"{r['洞口编号']} 压柱面 {clash:.3f} m（容差 {TOL_COL}）")
            else:
                fails["B.柱"].append(f"{r['洞口编号']} 外侧没有相邻柱（越出柱网）")

        # C. 洞口—楼板（不穿楼板；豁免表可放行）
        hit_slab = None
        for sl in comp.get(code, {}).get("楼板", []):
            z0, z1 = sorted(sl["标高_m"])
            ov = min(top, z1) - max(sill, z0)
            if ov > TOL_SLAB:
                hit_slab = (sl["id"], z0, z1, ov)
                break
        if hit_slab:
            sid, z0, z1, ov = hit_slab
            if r["洞口编号"] in ex:
                notes.append(f"{r['洞口编号']} 跨 {sid}（{ov:.2f} m）：{ex[r['洞口编号']]}")
            else:
                fails["C.楼板"].append(
                    f"{r['洞口编号']} 底 {sill:.2f} 顶 {top:.2f} 穿 {sid} {z0:.2f}..{z1:.2f}"
                    f"（重叠 {ov:.2f} m）")

    ok = not fails
    report = {
        "结论": "通过" if ok else "不通过",
        "条目": len(rows),
        "硬失败": {k: v for k, v in fails.items()},
        "告警": {k: v for k, v in warns.items()},
        "豁免": notes,
    }
    if args.json:
        Path(args.json).write_text(json.dumps(report, ensure_ascii=False, indent=1),
                                   encoding="utf-8")
    if not args.quiet:
        print(f"关系校验：{args.csv}")
        print(f"  条目 {len(rows)} 条 / {len({r.get('建筑') for r in rows})} 栋")
        print(f"  A 洞口—墙      硬失败 {len(fails.get('A.墙', []))}")
        print(f"  B 洞口—柱      硬失败 {len(fails.get('B.柱', []))} / 近贴告警 {n_near}")
        print(f"  C 洞口—楼板    硬失败 {len(fails.get('C.楼板', []))} / 豁免 {len(notes)}")
        print(f"  D 洞口—洞口    硬失败 {len(fails.get('D.洞口重叠', []))}")
        if notes:
            for n in notes:
                print(f"    豁免 {n}")
        if not ok:
            for k, v in fails.items():
                print(f"  ❌ {k}：{len(v)} 处")
                for line in v[:8]:
                    print(f"       {line}")
                if len(v) > 8:
                    print(f"       … 另有 {len(v) - 8} 处")
        else:
            print("  ✅ 关系校验通过")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
