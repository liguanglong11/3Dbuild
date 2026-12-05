#!/usr/bin/env python3
"""门窗表硬校验：在数据落盘前拦住几何错误。

设计原则：**不看图，只算数**。每条断言都能独立证伪，失败就拒绝出表。

断言
----
 A. 位置不越界   洞口沿立面位置必须落在 ±(该立面半长) 内（留 0.5 m 余量）
 B. 尺寸合理     宽 0.3–6.0 m、高 0.5–5.0 m、面积 ≥0.3 m²
 C. 必须挂得上墙 每个洞口能落到该栋同立面、同楼层带的某面墙的「跨」范围内
 D. 面积占比     单立面洞口总面积 ≤ 该立面墙体总面积的 50%
 E. 楼层归属     洞口底标高必须落在该栋某个墙段的高度带内（±0.5 m）

用法
----
    .venv/bin/python 新项目/tools/validate_windows.py 门窗表.csv \
        --placement 新项目/out/placement_final.json \
        --components 新项目/out/构件清单.json [--json 报告.json] [--quiet]

退出码：0 全通过；1 有失败。
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

MARGIN_POS = 0.5      # 位置余量 m
W_RANGE = (0.3, 6.0)
H_RANGE = (0.5, 5.0)
MIN_AREA = 0.3
MAX_RATIO = 0.50      # 单立面洞口面积 / 墙体面积
LEVEL_TOL = 0.5


def load(p):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--placement", default="新项目/out/placement_final.json")
    ap.add_argument("--components", default="新项目/out/构件清单.json")
    ap.add_argument("--json", default=None)
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    rows = list(csv.DictReader(Path(args.csv).open(encoding="utf-8-sig")))
    plan = {b["编号"]: b for b in load(args.placement)["建筑"]}
    comp = load(args.components)

    fails = defaultdict(list)
    stats = {"行数": len(rows), "建筑": len({r.get("建筑") for r in rows})}

    for r in rows:
        code = r.get("建筑")
        face = r.get("立面")
        b = plan.get(code)
        if not b:
            fails["F.未知建筑"].append(f"{code} {face}")
            continue
        L, W = b["外接矩形_m"][0], b["外接矩形_m"][1]
        half = (L if face.startswith("长") else W) / 2
        try:
            pos = float(r["沿立面位置_m"])
            w = float(r["宽_m"])
            h = float(r["高_m"])
            sill = float(r["底标高_m"])
        except (TypeError, ValueError, KeyError):
            fails["B.尺寸合理"].append(f"{code} {face} 数值无法解析")
            continue

        # A. 位置不越界
        if abs(pos) > half + MARGIN_POS:
            fails["A.位置越界"].append(
                f"{code} {face} 位置 {pos:.1f} m 超出 ±{half:.1f} m")

        # B. 尺寸合理
        if not (W_RANGE[0] <= w <= W_RANGE[1]):
            fails["B.尺寸合理"].append(f"{code} {face} 宽 {w} m 不在 {W_RANGE}")
        if not (H_RANGE[0] <= h <= H_RANGE[1]):
            fails["B.尺寸合理"].append(f"{code} {face} 高 {h} m 不在 {H_RANGE}")
        if w * h < MIN_AREA:
            fails["B.尺寸合理"].append(f"{code} {face} 面积 {w*h:.2f} < {MIN_AREA}")

        # C/E. 必须挂得上墙 + 楼层归属
        walls = [x for x in comp.get(code, {}).get("墙", []) if x["立面"] == face]
        hit = None
        for x in walls:
            in_u = x["跨"][0] - 0.9 <= pos <= x["跨"][1] + 0.9
            in_z = x["标高_m"][0] - LEVEL_TOL <= sill <= x["标高_m"][1] + LEVEL_TOL
            if in_u and in_z:
                hit = x
                break
        if hit is None:
            if not walls:
                fails["C.挂墙失败"].append(f"{code} {face} 该立面没有墙体")
            else:
                fails["C.挂墙失败"].append(
                    f"{code} {face} 位置 {pos:.1f} 标高 {sill:.2f} 落不到任何墙")

    # D. 面积占比（按 建筑×立面）
    wall_area = defaultdict(float)
    for code, c in comp.items():
        for x in c.get("墙", []):
            wall_area[(code, x["立面"])] += abs(x["跨"][1] - x["跨"][0]) * abs(
                x["标高_m"][1] - x["标高_m"][0])
    open_area = defaultdict(float)
    for r in rows:
        try:
            open_area[(r["建筑"], r["立面"])] += float(r["宽_m"]) * float(r["高_m"])
        except (TypeError, ValueError, KeyError):
            pass
    for k, a in open_area.items():
        wa = wall_area.get(k, 0)
        if wa > 0 and a / wa > MAX_RATIO:
            fails["D.面积占比"].append(
                f"{k[0]} {k[1]} 洞口 {a:.1f} m² / 墙 {wa:.1f} m² = {a/wa:.0%} > {MAX_RATIO:.0%}")

    ok = not fails
    report = {"结论": "通过" if ok else "不通过", "统计": stats,
              "失败": {k: v for k, v in fails.items()}, "断言": {
                  "A.位置越界": f"|位置| ≤ 半长+{MARGIN_POS}",
                  "B.尺寸合理": f"宽 {W_RANGE} 高 {H_RANGE} 面积 ≥{MIN_AREA}",
                  "C.挂墙失败": "必须落到同立面同楼层的某面墙",
                  "D.面积占比": f"≤{MAX_RATIO:.0%}",
                  "E.楼层归属": f"底标高落在墙高带 ±{LEVEL_TOL}"}}
    if args.json:
        Path(args.json).write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")

    if not args.quiet:
        print(f"校验：{args.csv}")
        print(f"  条目 {stats['行数']} 条 / {stats['建筑']} 栋")
        if ok:
            print("  ✅ 全部通过")
        else:
            for k, v in fails.items():
                print(f"  ❌ {k}：{len(v)} 处")
                for line in v[:6]:
                    print(f"       {line}")
                if len(v) > 6:
                    print(f"       … 另有 {len(v)-6} 处")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
