#!/usr/bin/env python3
"""改造校验器：在构件清单 + 参数表上，判断「能不能这么改」。

支持操作：
    拆墙       {建筑, 墙}
    墙开洞     {建筑, 墙, 宽, 高, 窗台}
    楼板开洞   {建筑, 宽, 高}
    加楼梯     {建筑, 长, 宽}
    加夹层     {建筑, 净高要求}

结论三档：允许 / 需复核 / 拒绝，每条给出理由与依据。

用法：
    .venv/bin/python 新项目/tools/renovate.py 新项目/out/改造清单.json -o 新项目/out
输出 out/改造记录.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ALLOW, REVIEW, DENY = "允许", "需复核", "拒绝"


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def find_wall(comp, wid):
    return next((w for w in comp["墙"] if w["id"] == wid), None)


def op_demolish(ctx, op):
    c = ctx["comp"]
    w = find_wall(c, op.get("墙"))
    if not w:
        return DENY, f"找不到墙体 {op.get('墙')}", "构件清单"
    if w["承重"]:
        return DENY, (f"{w['id']}（{w['立面']} {w['跨'][0]}~{w['跨'][1]} m）是承重墙："
                      f"{w['承重依据']}。承重墙不可拆除，需先做结构加固或改结构方案"), w["承重依据"]
    ncol = len(w["围合"]["柱"])
    if ncol == 0:
        return REVIEW, (f"{w['id']} 按体系判为非承重墙，但**该跨没有柱**（模型里无柱网），"
                        f"所谓的框架其实是填空——拆之前要确认是否存在未建模的结构构件"
                        f"（如短肢墙、混凝土梁、屋架），否则拆完可能失去支承"), "无柱围合"
    return ALLOW, (f"{w['id']} 为非承重填充墙（{w['承重依据']}），可直接拆除；"
                   f"拆除后该跨由 {ncol} 根柱与上方梁承重，不改变结构体系"), w["承重依据"]


def op_open_wall(ctx, op):
    c, P = ctx["comp"], ctx["params"]
    w = find_wall(c, op.get("墙"))
    if not w:
        return DENY, f"找不到墙体 {op.get('墙')}", "构件清单"
    bw = float(op.get("宽", 0))
    lever = (P.get("过梁高") or {}).get("值", 120)
    if w["承重"]:
        return DENY, (f"{w['id']} 是承重墙，开洞会切断传力路径。须结构复核、加设钢过梁/托梁，"
                      f"洞口不宜大于 1.2 m，并做加固设计"), w["承重依据"]
    if float(w["净宽_m"]) < bw + 0.4:
        return DENY, (f"洞口 {bw} m 超出该跨净宽 {w['净宽_m']} m 的可开洞范围（两侧各留≥0.2 m）"), "跨宽约束"
    if bw <= 1.2:
        return ALLOW, f"非承重墙开洞 {bw} m ≤ 1.2 m，加 {lever} mm 过梁即可", "常规做法"
    return REVIEW, (f"非承重墙开洞 {bw} m > 1.2 m：需设过梁（建议 {lever} mm 以上）+ 洞边补强，"
                    f"并核算上方墙体自重"), "洞口宽度超常规"


def op_open_slab(ctx, op):
    c = ctx["comp"]
    # 位置校验：给定了 (位置_u, 位置_v) 就检查是否出界、是否撞柱
    u0, v0 = op.get("位置_u"), op.get("位置_v")
    if u0 is not None and v0 is not None:
        bw0, bh0 = float(op.get("宽", 0)), float(op.get("高", 0))
        cols = c["柱"]
        if cols:
            umin = min(x["u"] for x in cols) - 6
            umax = max(x["u"] for x in cols) + 6
            vmin = min(x["v"] for x in cols) - 6
            vmax = max(x["v"] for x in cols) + 6
            if not (umin <= u0 - bw0 / 2 and u0 + bw0 / 2 <= umax
                    and vmin <= v0 - bh0 / 2 and v0 + bh0 / 2 <= vmax):
                return DENY, f"开洞位置 ({u0}, {v0}) 超出建筑范围", "位置校验"
            near = [x for x in cols
                    if abs(x["u"] - u0) < bw0 / 2 + 1.0 and abs(x["v"] - v0) < bh0 / 2 + 1.0]
            if near:
                return DENY, (f"开洞位置 ({u0}, {v0}) 距离 {len(near)} 根柱过近"
                              f"（最近 {min(abs(x['u']-u0) for x in near):.2f} m），会切到柱，改位置或做托换"), "撞柱校验"
        return ALLOW, (f"开洞 {bw0}×{bh0} m 位于 ({u0}, {v0})，"
                       f"未与柱冲突；沿洞边加 200×400 边梁"), "位置校验"
    col = ctx["cols"].get(ctx["code"], {}).get("柱距_m", {})
    bay = float(col.get("常见") or 4.0)      # 柱网.json 里已是米
    bw, bh = float(op.get("宽", 0)), float(op.get("高", 0))
    slab_th = next((s["厚_m"] for s in c["楼板"] if s["标高_m"][1] > 0.5), 0.12)
    if bw * bh > (bay * bay) * 0.25:
        return REVIEW, (f"洞口 {bw}×{bh} m 已超过板格（{bay:.1f}×{bay:.1f} m，厚 {slab_th} m）的 1/4，"
                        f"需结构复核并沿洞边设边梁，可能需切断板筋重配"), "板格比例"
    return ALLOW, (f"洞口 {bw}×{bh} m 在板格（{bay:.1f}×{bay:.1f} m）的 1/4 以内，"
                   f"沿洞边加 200×400 边梁、洞口钢筋补强即可"), "板格比例"


def op_stair(ctx, op):
    c, P = ctx["comp"], ctx["params"]
    need = (P.get("楼梯所需空间") or {}).get("值", [2400, 4800])
    L, W = float(op.get("长", 0)), float(op.get("宽", 0))
    if L < need[0] / 1000 or W < need[1] / 1000:
        return DENY, (f"可用空间 {L}×{W} m 小于双跑楼梯最小 {need[0]/1000}×{need[1]/1000} m"), "默认参数"
    levels = [0.0] + [s["标高_m"][0] for s in c["楼板"] if s["标高_m"][0] > 0.1]
    h = max(levels) if len(levels) > 1 else 3.6
    tread = (P.get("踏步") or {}).get("值", [150, 280])
    n = round(h * 1000 / tread[0])
    return ALLOW, (f"空间满足；层高 {h:.2f} m，按踏步 {tread[0]}×{tread[1]} mm 需 {n} 级、"
                   f"每跑 {n//2} 级，梯段净宽 {((P.get('梯段净宽') or {}).get('值', 1100))/1000:.2f} m"), "默认参数"


def op_mezz(ctx, op):
    c, P = ctx["comp"], ctx["params"]
    levels = [0.0] + [s["标高_m"][0] for s in c["楼板"] if s["标高_m"][0] > 0.1]
    h = max(levels) if len(levels) > 1 else 3.6
    need = 2.6 * 2 + 0.15
    if h < need:
        return DENY, f"层高 {h:.2f} m < 加夹层所需的 {need:.2f} m（上下各 2.6 m 净高 + 板厚）", "净高约束"
    return ALLOW, f"层高 {h:.2f} m 可加夹层，夹层板建议 100 mm 组合板或轻钢楼板", "净高约束"


OPS = {"拆墙": op_demolish, "墙开洞": op_open_wall, "楼板开洞": op_open_slab,
       "加楼梯": op_stair, "加夹层": op_mezz}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("plan")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    args = ap.parse_args()
    out = Path(args.outdir)

    comp = load(out / "构件清单.json")
    params = load(out / "参数表.json").get("建筑", {})
    cols = load(out / "柱网.json")
    plan = load(Path(args.plan))

    records = []
    for op in plan.get("改造", []):
        kind = op.get("操作")
        fn = OPS.get(kind)
        code = op.get("建筑")
        if not fn or code not in comp:
            records.append({**op, "结论": DENY, "理由": "操作不支持或建筑不存在"})
            continue
        ctx = {"comp": comp[code], "params": params.get(code, {}), "cols": cols, "code": code}
        verdict, reason, basis = fn(ctx, op)
        records.append({**op, "结论": verdict, "理由": reason, "依据": basis})

    (out / "改造记录.json").write_text(json.dumps(
        {"说明": "每条改造操作的校验结果；依据来自 构件清单/参数表/柱网",
         "记录": records}, ensure_ascii=False, indent=1), encoding="utf-8")

    for r in records:
        print(f"[{r['结论']}] {r.get('建筑')} {r.get('操作')} {r.get('墙','')}：{r['理由']}")
    print(f"\n→ {out/'改造记录.json'}")


if __name__ == "__main__":
    main()
