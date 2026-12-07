#!/usr/bin/env python3
"""用户在渲染器里改过的摆件（位置/旋转/尺寸）——导出的最后一道覆盖层。

为什么单独一个文件：摆件最初是写在 export_renderer_spec.py 里的硬编码坐标，
用户在线改完如果直接改 out/*.json，下次重新导出就被冲掉了。
所以把「用户改动」沉淀成 params/摆件覆盖.json，导出时盖回 props 上，重新导出也不丢。

结构：
  { "覆盖": { "<id>": {名称, 位置, 旋转, 参数...} },   # 按 id 覆盖字段
    "新增": [ {完整摆件记录} ],                        # 用户在页面里加的件
    "删除": [ "<id>" ] }                               # 用户在页面里删的件

安全阀：覆盖项只有在基准件「名称」一致时才生效——摆件 id 是按定义顺序编号的，
将来在导出脚本里增删定义会导致 id 平移，宁可跳过也不能把改动盖到别的物体上。
"""
from __future__ import annotations

import json
from pathlib import Path

PARAMS = Path(__file__).resolve().parents[1] / "params" / "摆件覆盖.json"
FIELDS = ("名称", "类型", "位置", "旋转", "参数", "吸附")


def load(path: Path = PARAMS) -> dict:
    if not path.exists():
        return {"覆盖": {}, "新增": [], "删除": []}
    d = json.loads(path.read_text(encoding="utf-8"))
    d.setdefault("覆盖", {})
    d.setdefault("新增", [])
    d.setdefault("删除", [])
    return d


def save(d: dict, path: Path = PARAMS) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def apply_overrides(props: list, data: dict | None = None, *, quiet: bool = False) -> list:
    data = data if data is not None else load()
    by_id = {p["id"]: p for p in props if isinstance(p, dict) and p.get("id")}
    dead = set(data.get("删除") or [])
    applied = skipped = 0
    for pid, ov in (data.get("覆盖") or {}).items():
        base = by_id.get(pid)
        if base is None or pid in dead:
            skipped += 1
            continue
        want = ov.get("名称")
        if want and base.get("名称") != want:
            if not quiet:
                print(f"  ⚠ 摆件覆盖跳过 {pid}：名称不符（覆盖={want} / 基准={base.get('名称')}）——id 可能已平移")
            skipped += 1
            continue
        for f in FIELDS:
            if f in ov and f != "名称":
                base[f] = ov[f]
        applied += 1

    out = [p for p in props if not (isinstance(p, dict) and p.get("id") in dead)]
    existing = {p["id"] for p in out if isinstance(p, dict) and p.get("id")}
    added = 0
    for rec in data.get("新增") or []:
        if rec.get("id") in existing:
            continue
        out.append(rec)
        added += 1
    if not quiet and (applied or added or dead):
        print(f"用户摆件覆盖: 生效 {applied} 件 / 新增 {added} 件 / 删除 {len(dead)} 件" + (f" / 跳过 {skipped}" if skipped else ""))
    return out
