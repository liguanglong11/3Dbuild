#!/usr/bin/env python3
"""把浏览器里改过的摆件（位置/旋转/尺寸参数）合入规格 —— 用户改完点「☁ 存回服务器」后跑这个。

数据流：
  渲染器（MAIBuild.html）→ POST /api/yp-spec → data/yp-spec/latest.json
  → 本脚本 diff 出「摆了哪些件、动了多少」→ --apply 写回 out/砚坪乐_渲染器规格.json
  → 重新导出/构建，下一版就基于用户改过的模型。

用法：
  python tools/apply_user_edits.py                 # 只报告差异，不写文件
  python tools/apply_user_edits.py --apply         # 合入 out/砚坪乐_渲染器规格.json
  python tools/apply_user_edits.py --file x.json   # 从指定文件读（服务端存档 / 用户发来的 JSON）
  追加 --archive 会在合入后调用 DELETE /api/yp-spec 把服务端那份归档（避免下次加载又被当成「待合入」）
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import prop_overrides as OV  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "out" / "砚坪乐_渲染器规格.json"
API = "http://127.0.0.1:8902/api/yp-spec"
FIELDS = ("名称", "类型", "位置", "旋转", "参数", "吸附", "尺寸_m", "尺寸")


def walk_props(node, path=""):
    """递归找所有 摆件 容器：园区 / 建筑 / 楼层 / 房间 都有。"""
    if isinstance(node, dict):
        for k, v in node.items():
            here = f"{path}/{k}" if path else k
            if k == "摆件" and isinstance(v, list):
                yield here, v
            else:
                yield from walk_props(v, here)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk_props(v, f"{path}[{i}]")


def index(spec):
    out = {}
    for where, items in walk_props(spec.get("园区", {})):
        for rec in items:
            if isinstance(rec, dict) and rec.get("id"):
                out[rec["id"]] = (where, rec)
    return out


def fmt_pos(p):
    try:
        return "(%.2f, %.2f, %.2f)" % (p[0], p[1], p[2])
    except Exception:
        return str(p)


def diff_rec(a, b):
    """返回 [(字段, 旧, 新)]"""
    out = []
    for f in FIELDS:
        if f not in a and f not in b:
            continue
        va, vb = a.get(f), b.get(f)
        if va == vb:
            continue
        if f == "位置" and isinstance(va, list) and isinstance(vb, list) and len(va) == len(vb) == 3:
            d = [round(vb[i] - va[i], 3) for i in range(3)]
            out.append((f, fmt_pos(va) + " → " + fmt_pos(vb), "Δ=(%+.2f, %+.2f, %+.2f)" % tuple(d)))
        elif f == "参数" and isinstance(va, dict) and isinstance(vb, dict):
            keys = sorted(set(va) | set(vb))
            for k in keys:
                if va.get(k) != vb.get(k):
                    out.append((f + "." + k, va.get(k), vb.get(k)))
        elif f == "旋转":
            d = None
            try:
                d = float(vb) - float(va)
            except Exception:
                pass
            out.append((f, va, vb if d is None else "%s (%+.1f°)" % (vb, d)))
        else:
            out.append((f, va, vb))
    return out


def load_user(path: Path | None):
    if path:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if "spec" in raw and isinstance(raw["spec"], dict):  # 服务端存档格式
            return raw["spec"], raw.get("savedAt"), raw.get("baseHash")
        return raw, None, None
    try:
        with urllib.request.urlopen(API, timeout=20) as r:
            raw = json.loads(r.read().decode())
    except Exception as e:
        raise SystemExit("读不到服务端的用户修改（%s）：先让用户在页面上点「☁ 存回服务器」。" % e)
    return raw["spec"], raw.get("savedAt"), raw.get("baseHash")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", type=Path, help="从文件读用户修改（服务端 latest.json 或用户发来的 JSON）")
    ap.add_argument("--base", type=Path, default=BASE, help="基准规格（默认 out/砚坪乐_渲染器规格.json）")
    ap.add_argument("--apply", action="store_true", help="写回基准规格")
    ap.add_argument("--archive", action="store_true", help="合入后把服务端那份归档（DELETE /api/yp-spec）")
    args = ap.parse_args()

    base = json.loads(args.base.read_text(encoding="utf-8"))
    user, saved_at, base_hash = load_user(args.file)
    A, B = index(base), index(user)

    moved, added, removed = [], [], []
    for pid, (where, rec) in B.items():
        if pid not in A:
            added.append((pid, where, rec))
        else:
            d = diff_rec(A[pid][1], rec)
            if d:
                moved.append((pid, rec.get("名称") or rec.get("类型"), A[pid][1], rec, d))
    for pid, (where, rec) in A.items():
        if pid not in B:
            removed.append((pid, where, rec))

    print("基准：%s（摆件 %d）" % (args.base, len(A)))
    print("用户：%s%s（摆件 %d）" % (
        str(args.file) if args.file else API,
        (" · 保存于 " + saved_at) if saved_at else "",
        len(B),
    ))
    if base_hash:
        print("基于构建 hash：%s" % base_hash)
    print("改动：移动/改参 %d · 新增 %d · 删除 %d" % (len(moved), len(added), len(removed)))
    for pid, name, old, new, d in moved:
        print("\n  · %s %s" % (pid, name))
        for f, a, b in d:
            print("      %-12s %s → %s" % (f, a, b))
    for pid, where, rec in added:
        print("\n  + %s %s @ %s" % (pid, rec.get("名称") or rec.get("类型"), where))
    for pid, where, rec in removed:
        print("\n  - %s %s @ %s（用户删除）" % (pid, rec.get("名称") or rec.get("类型"), where))

    # 围栏删除（页面点编号删掉的组）：单独一类改动，跟着 --apply 一起落盘
    _u_fe = ((user.get("园区") or {}).get("园区构件") or {})
    _dp0 = ROOT / "params" / "围栏删除.json"
    _already = set(json.loads(_dp0.read_text(encoding="utf-8")).get("删除", [])) if _dp0.exists() else set()
    _u_del = [x for x in (_u_fe.get("围栏删除") or []) if isinstance(x, str) and x not in _already]
    if _u_del:
        print("\n围栏删除：新增 %d 组（%s）" % (len(_u_del), ", ".join(_u_del[:12]) + ("…" if len(_u_del) > 12 else "")))

    if not (moved or added or removed or _u_del):
        print("\n没有差异。")
        return

    if not args.apply:
        print("\n（未写文件；确认无误后加 --apply）")
        return

    if _u_del:
        _dp = ROOT / "params" / "围栏删除.json"
        _cur = json.loads(_dp.read_text(encoding="utf-8")).get("删除", []) if _dp.exists() else []
        _merged = sorted(set(_cur) | set(_u_del))
        _dp.write_text(json.dumps({"删除": _merged}, ensure_ascii=False, indent=1), encoding="utf-8")
        base.setdefault("园区", {}).setdefault("园区构件", {})["围栏删除"] = _merged
        for _r in base["园区"]["园区构件"].get("围栏编号", []):
            if _r.get("编号") in set(_merged):
                _r["已删除"] = True
        print("围栏删除：合并 %d 条（累计 %d）" % (len(_u_del), len(_merged)))

    # 1) 沉淀成覆盖层：重新导出时由 export_renderer_spec.py 盖回去（否则硬编码坐标会冲掉用户改动）
    ov = OV.load()
    for pid, name, old, new, d in moved:
        cur = ov["覆盖"].setdefault(pid, {})
        cur["名称"] = new.get("名称") or old.get("名称")
        for f in OV.FIELDS:
            if f != "名称" and f in new:
                cur[f] = new[f]
    have = {r.get("id") for r in ov["新增"] if isinstance(r, dict)}
    for pid, where, rec in added:
        if pid not in have:
            ov["新增"].append(rec)
    ov["删除"] = sorted(set(ov.get("删除") or []) | {pid for pid, _, _ in removed})
    ov["更新时间"] = datetime.now().astimezone().isoformat(timespec="seconds")
    OV.save(ov)
    print("\n覆盖层已更新：%s（覆盖 %d / 新增 %d / 删除 %d）"
          % (OV.PARAMS, len(ov["覆盖"]), len(ov["新增"]), len(ov["删除"])))

    # 2) 当前产物直接生效（不必等重新导出，本次构建就能打上）
    for pid, name, old, new, d in moved:
        old.update({k: new[k] for k in FIELDS if k in new})
    for pid, where, rec in added:
        for w, items in walk_props(base.get("园区", {})):
            if w == where:
                items.append(rec)
                break
    dead = {pid for pid, _, _ in removed}
    for w, items in walk_props(base.get("园区", {})):
        items[:] = [r for r in items if not (isinstance(r, dict) and r.get("id") in dead)]
    args.base.write_text(json.dumps(base, ensure_ascii=False, indent=1), encoding="utf-8")
    print("规格已写回：%s" % args.base)

    if args.archive:
        req = urllib.request.Request(API, method="DELETE")
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                print("服务端已归档：", json.loads(r.read().decode()).get("archived"))
        except Exception as e:
            print("归档失败（不影响已写回的规格）：", e)


if __name__ == "__main__":
    main()
