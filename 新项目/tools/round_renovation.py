#!/usr/bin/env python3
"""多轮改造：在一轮结果上接着改，状态累加。

用法：
    # 第 1 轮（从原始构件清单初始化状态）
    .venv/bin/python 新项目/tools/round_renovation.py 新项目/out 新项目/out/改造清单.json --round 1

    # 第 2 轮（在上一轮结果上继续）
    .venv/bin/python 新项目/tools/round_renovation.py 新项目/out 新项目/out/改造清单_第2轮.json --round 2

    # 重置回原始状态
    .venv/bin/python 新项目/tools/round_renovation.py 新项目/out --reset

状态文件：out/构件清单_当前.json
历史记录：out/改造历史.json（每轮每条的结论与变更）
同时把当前状态同步到 out/构件清单_改造后.json，供 build_slabs / cut_detailed 直接使用。
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def dump(p: Path, obj):
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")


def renovate_mod():
    spec = importlib.util.spec_from_file_location("renovate", HERE / "renovate.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def apply_one(comp, code, op, verdict):
    """把一条操作落到构件状态上。返回变更描述。"""
    c = comp[code]
    kind = op["操作"]
    if kind == "拆墙":
        w = next((x for x in c["墙"] if x["id"] == op.get("墙")), None)
        n0 = len(c["墙"])
        area = 0.0
        if w:
            area = abs(w["跨"][1] - w["跨"][0]) * abs(w["标高_m"][1] - w["标高_m"][0])
        c["墙"] = [x for x in c["墙"] if x["id"] != op.get("墙")]
        q = {"拆除墙面积_m2": round(area, 2),
             "拆除墙体积_m3": round(area * (w["厚_m"] if w else 0), 3) if w else 0.0}
        return f"墙 {n0} → {len(c['墙'])}", q
    if kind == "墙开洞":
        w = next((x for x in c["墙"] if x["id"] == op.get("墙")), None)
        if not w:
            return "目标墙已不存在"
        w.setdefault("洞口", []).append({
            "id": f"{w['id']}-R{len(w.get('洞口', [])) + 1}", "类型": "门",
            "宽_m": op.get("宽"), "高_m": op.get("高"), "底标高_m": op.get("窗台", 0),
            "来源": "改造新增"})
        a = float(op.get("宽") or 0) * float(op.get("高") or 0)
        return f"{w['id']} 新增洞口 {op.get('宽')}×{op.get('高')} m", \
               {"新增洞口面积_m2": round(a, 2)}
    if kind == "楼板开洞":
        n0 = len(c["楼板"])
        if n0 == 0:
            return "无楼板"
        c["楼板"][-1].setdefault("开洞", []).append({
            "宽_m": op.get("宽"), "高_m": op.get("高"),
            "位置_u": op.get("位置_u"), "位置_v": op.get("位置_v"), "来源": "改造新增"})
        a = float(op.get("宽") or 0) * float(op.get("高") or 0)
        t = c["楼板"][-1].get("厚_m", 0.12)
        return f"板洞 {op.get('宽')}×{op.get('高')} @({op.get('位置_u')},{op.get('位置_v')})", \
               {"板洞面积_m2": round(a, 2), "板洞混凝土_m3": round(a * t, 3)}
    if kind == "加楼梯":
        c.setdefault("楼梯", []).append({"长_m": op.get("长"), "宽_m": op.get("宽"),
                                      "来源": "改造新增"})
        a = float(op.get("长") or 0) * float(op.get("宽") or 0)
        return f"新增楼梯 {op.get('长')}×{op.get('宽')} m", {"楼梯投影面积_m2": round(a, 2)}
    if kind == "加夹层":
        c["楼板"].append({"id": f"{code}-S-Mezz{len(c['楼板']) + 1}", "标高_m": [3.2, 3.3],
                        "厚_m": 0.1, "平面_m": [10, 6], "承重": False, "来源": "改造新增"})
        return "新增夹层板", {"夹层面积_m2": 10 * 6.0}
    return "未识别的操作", {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("plan", nargs="?")
    ap.add_argument("--round", type=int, default=1)
    ap.add_argument("--reset", action="store_true")
    args = ap.parse_args()
    out = Path(args.outdir)
    state_p = out / "构件清单_当前.json"
    orig_p = out / "构件清单.json"

    if args.reset:
        shutil.copyfile(orig_p, state_p)
        dump(out / "改造历史.json", {"轮次": 0, "历史": []})
        print("已重置到原始构件清单")
        return

    if not state_p.exists():
        shutil.copyfile(orig_p, state_p)
        print("状态文件不存在，已用原始构件清单初始化")

    state = load(state_p)
    hist = load(out / "改造历史.json") or {"轮次": 0, "历史": []}
    P = load(out / "参数表.json").get("建筑", {})
    cols = load(out / "柱网.json")
    ops = (load(Path(args.plan)) or {}).get("改造", [])
    if not ops:
        print("改造清单为空")
        return

    rv = renovate_mod()
    records = []
    for op in ops:
        code = op.get("建筑")
        fn = rv.OPS.get(op.get("操作"))
        if not fn or code not in state:
            records.append({**op, "结论": "拒绝", "理由": "操作不支持或建筑不存在",
                            "轮次": args.round})
            continue
        ctx = {"comp": state[code], "params": P.get(code, {}), "cols": cols, "code": code}
        verdict, reason, basis = fn(ctx, op)
        rec = {**op, "结论": verdict, "理由": reason, "依据": basis, "轮次": args.round}
        if verdict != "拒绝":
            msg, qty = apply_one(state, code, op, verdict)
            rec["变更"] = msg
            if qty:
                rec["量"] = qty
            rec["执行"] = "已执行（需复核）" if verdict == "需复核" else "已执行"
        else:
            rec["执行"] = "未执行"
        records.append(rec)

    # 刷新「当前统计」，保留「基线」（第一次从原始清单带入）
    for code, c in state.items():
        c.setdefault("基线", {k: v for k, v in c.get("统计", {}).items()})
        c["当前统计"] = {
            "柱": len(c.get("柱", [])), "楼板": len(c.get("楼板", [])),
            "墙": len(c.get("墙", [])),
            "承重墙": sum(1 for w in c.get("墙", []) if w["承重"]),
            "非承重墙": sum(1 for w in c.get("墙", []) if not w["承重"]),
            "板洞": sum(len(x.get("开洞", [])) for x in c.get("楼板", [])),
            "楼梯": len(c.get("楼梯", []))}
        c["墙数变化"] = c["当前统计"]["墙"] - c["基线"].get("墙", 0)

    hist["轮次"] = max(hist.get("轮次", 0), args.round)
    hist.setdefault("历史", []).append({"轮次": args.round, "来源": Path(args.plan).name,
                                        "记录": records})
    dump(state_p, state)
    dump(out / "构件清单_改造后.json", state)      # 下游工具直接可用
    dump(out / "改造历史.json", hist)
    dump(out / f"改造记录_第{args.round}轮.json", {"轮次": args.round, "记录": records})

    print(f"=== 第 {args.round} 轮 ===")
    for r in records:
        print(f"  [{r['执行']}] {r.get('建筑')} {r.get('操作')} "
              f"{r.get('墙', '')} → {r.get('变更', r['理由'][:40])}")
    # 累计统计
    tot = {"墙": 0, "承重墙": 0, "非承重墙": 0, "板": 0, "板洞": 0, "楼梯": 0}
    for code, c in state.items():
        tot["墙"] += len(c.get("墙", []))
        tot["承重墙"] += sum(1 for w in c.get("墙", []) if w["承重"])
        tot["非承重墙"] += sum(1 for w in c.get("墙", []) if not w["承重"])
        tot["板"] += len(c.get("楼板", []))
        tot["板洞"] += sum(len(s.get("开洞", [])) for s in c.get("楼板", []))
        tot["楼梯"] += len(c.get("楼梯", []))
    changes = [(k, v["基线"].get("墙", 0), v["当前统计"]["墙"], v["墙数变化"])
               for k, v in state.items() if v.get("墙数变化")]
    if changes:
        print("墙数变化：" + "；".join(f"{k} {a} → {b}（{d:+d}）" for k, a, b, d in changes))
    print(f"累计：墙 {tot['墙']}（承重 {tot['承重墙']} / 非承重 {tot['非承重墙']}）"
          f" · 板 {tot['板']} · 板洞 {tot['板洞']} · 楼梯 {tot['楼梯']}")
    print(f"→ {out/'构件清单_当前.json'}  {out/'改造历史.json'}")


if __name__ == "__main__":
    main()
