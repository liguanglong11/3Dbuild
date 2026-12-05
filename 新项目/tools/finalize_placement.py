#!/usr/bin/env python3
"""对落位结果做人工裁定：剔除、合并、改名，生成最终建筑表。

用法:
    .venv/bin/python 新项目/tools/finalize_placement.py 新项目/out/placement.json -o 新项目/out

裁定来源（用户 2026-12-03）：
    - 「没有 B12，去掉」
    - 「北侧那栋同时标着 B01 和 B17，只保留 B17」
输出 out/placement_final.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

DROP = {"B12"}                      # 图上不存在的
MERGE = {"B01、B17": "B17",          # 重复标注 → 取 B17
         "B17、B01": "B17"}
RENAME = {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("placement")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    src = Path(args.placement)
    d = json.loads(src.read_text(encoding="utf-8"))
    out = Path(args.outdir)

    kept, dropped = [], []
    for b in d["建筑"]:
        labels = b.get("文字", [])
        name = "、".join(labels)
        if name in DROP or b.get("编号") in DROP:
            dropped.append(name)
            continue
        if name in MERGE:
            b["文字"] = [MERGE[name]]
            b["编号"] = MERGE[name]
            b["裁定"] = f"原标注「{name}」，按用户裁定只保留 {MERGE[name]}"
        elif name in RENAME:
            b["文字"] = [RENAME[name]]
            b["编号"] = RENAME[name]
        else:
            b["编号"] = name
        kept.append(b)

    kept.sort(key=lambda b: -b["面积_m2"])
    for i, b in enumerate(kept, 1):
        b["序号"] = i

    W, H = d["场地尺寸_m"]
    total = sum(b["面积_m2"] for b in kept)
    d["建筑"] = kept
    d["裁定记录"] = {"剔除": dropped, "合并": MERGE, "来源": "用户口头裁定 2026-12-03"}
    d["统计"] = {"建筑": len(kept), "建筑总面积_m2": round(total, 1),
                 "用地面积_m2": round(W * H, 1),
                 "建筑密度_pct": round(total / (W * H) * 100, 2)}
    p = out / "placement_final.json"
    p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"剔除: {dropped or '无'}")
    print(f"保留 {len(kept)} 栋 / {total:.1f} m² / 密度 {d['统计']['建筑密度_pct']}%")
    print(f"\n{'序号':<4}{'编号':<8}{'面积':>9}  {'外接矩形 m':<16}{'朝向':>8}")
    for b in kept:
        r = b.get("外接矩形_m") or [0, 0, 0]
        print(f"{b['序号']:<4}{b['编号']:<8}{b['面积_m2']:>9.1f}  "
              f"{r[0]:6.1f}×{r[1]:5.1f}      {r[2]:7.1f}°")
    print(f"→ {p}")


if __name__ == "__main__":
    main()
