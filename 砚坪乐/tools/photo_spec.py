#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""照片特征 → 尺寸链求解 + 未落地检查（配合 docs/照片1比1还原SOP.md）

用法:
    python3 tools/photo_spec.py params/照片还原/IMG_9281.json            # 打印求解表
    python3 tools/photo_spec.py params/照片还原/IMG_9281.json --strict   # 有未落地项则退出码 1

JSON 结构:
{
  "照片": "IMG_9281", "建筑": "Z07", "立面": "南", "层": "2F",
  "基准": {"二层楼面": 9.30, "三层楼板底": 12.30},
  "关系": [
     {"构件": "绿招牌", "下沿": "=三层楼板底-0.28", "上沿": "=绿招牌.下沿+0.60"}
  ],
  "特征": [
     {"项": "深色大分格窗", "参数": "框0.09/竖梃1/横档2", "落地": "附加构件", "状态": "已落地"}
  ]
}

表达式以 "=" 开头，支持 + - * / 和括号；标识符可以是：
  基准名、已解出的 <构件>.<面>（下沿/上沿/高/挑出 …）
"""
import json
import re
import sys
from pathlib import Path

SAFE = re.compile(r"^[0-9.+\-*/() ]+$")


def solve(spec, verbose=True):
    vals = {k: float(v) for k, v in (spec.get("基准") or {}).items()}
    rels = spec.get("关系") or []
    pending = []
    resolved = []
    for r in rels:
        comp = r.get("构件") or "?"
        for k, expr in r.items():
            if k == "构件":
                continue
            if isinstance(expr, (int, float)):      # 直接给定的数值（厚/高/挑出…）
                vals[f"{comp}.{k}"] = float(expr)
                resolved.append((comp, k, float(expr)))
                continue
            if isinstance(expr, str):
                if expr.startswith("="):
                    pending.append((comp, k, expr))
                else:
                    try:
                        vals[f"{comp}.{k}"] = float(expr)
                        resolved.append((comp, k, float(expr)))
                    except ValueError:
                        vals[f"{comp}.{k}"] = expr      # 颜色/文字等元数据，原样保留
        # end for k
    for _ in range(len(pending) + 2):
        again = []
        for comp, key, expr in pending:
            full = f"{comp}.{key}"
            if not expr.startswith("="):
                vals[full] = float(expr)
                resolved.append((comp, key, float(expr)))
                continue
            body = expr[1:].strip()
            # 长的标识符先替换，避免 构件.下沿 被 构件 截断
            for name in sorted(vals, key=len, reverse=True):
                body = body.replace(name, str(vals[name]))
            if not SAFE.match(body):
                again.append((comp, key, expr))
                continue
            try:
                v = round(eval(body, {"__builtins__": {}}, {}), 3)  # noqa: S307 - 已白名单校验
            except Exception:
                again.append((comp, key, expr))
                continue
            vals[full] = v
            resolved.append((comp, key, v))
        pending = again
        if not pending:
            break
    bad = [f"{c}.{k} = {e}" for c, k, e in pending]

    if verbose:
        print(f"照片：{spec.get('照片')}  建筑 {spec.get('建筑')}  {spec.get('立面')}立面  层 {spec.get('层')}")
        print("\n[基准]")
        for k, v in (spec.get("基准") or {}).items():
            print(f"  {k:16s} {float(v):8.3f}")
        print("\n[求解结果]")
        for c, k, v in resolved:
            print(f"  {c}.{k:6s} {v:8.3f}")
        if bad:
            print("\n[未解出]")
            for b in bad:
                print("  ✗", b)
        feats = spec.get("特征") or []
        done = [f for f in feats if f.get("状态") == "已落地"]
        todo = [f for f in feats if f.get("状态") != "已落地"]
        print(f"\n[特征] 共 {len(feats)} 项：已落地 {len(done)} / 未落地 {len(todo)}")
        for f in todo:
            print(f"  ✗ {f.get('项')} ｜ 参数 {f.get('参数')} ｜ 说明 {f.get('落地') or '-'}")
    return vals, bad, spec.get("特征") or []


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    p = Path(sys.argv[1])
    spec = json.loads(p.read_text(encoding="utf-8"))
    _, bad, feats = solve(spec)
    todo = [f for f in feats if f.get("状态") != "已落地"]
    if "--strict" in sys.argv:
        if bad or todo:
            print(f"\n严格模式：{len(bad)} 条关系未解出、{len(todo)} 项未落地 → 退出码 1")
            return 1
        print("\n严格模式：全部解出、全部落地 ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())
