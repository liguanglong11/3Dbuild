#!/usr/bin/env python3
"""参数层：把「行业默认 / 模型量测 / 实测 / 用户指定」四级来源合并成每栋一份参数表。

优先级（低 → 高）：
    行业默认  <  模型量测  <  实测/设计图  <  用户指定

规则：
    · 逐字段记录 值 / 来源 / 依据 / 默认值 / 是否冲突；
    · 与默认值相差超过阈值（默认 30%）判为「冲突」，说明模型与常规做法不是一回事，
      例如 B02 楼板模型 400 mm、常规 120 mm → 必须由人拍板；
    · 结构体系按柱网反推，只作建议，允许人工覆盖。

用法：
    .venv/bin/python 新项目/tools/build_parameters.py \
        新项目/out/构造参数.json 新项目/out/柱网.json -o 新项目/out
产出 out/参数表.json、out/参数表.csv
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

CONFLICT_RATIO = 0.30   # 与默认值相差超过 30% 判冲突
SYS_ALIAS = {"砖混": "砌体承重", "砌体": "砌体承重", "框架": "框架结构",
             "钢": "钢结构", "钢结构": "钢结构", "排架": "排架结构"}


def load(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def make(value, source, basis, default=None, unit="mm"):
    rec = {"值": value, "单位": unit, "来源": source, "依据": basis}
    if default is not None:
        rec["默认值"] = default
        try:
            a, b = float(value if not isinstance(value, list) else value[0]), \
                   float(default if not isinstance(default, list) else default[0])
            if b > 0:
                rec["偏差"] = round((a - b) / b * 100, 1)
                rec["冲突"] = abs(a - b) / b > CONFLICT_RATIO
        except (TypeError, ValueError):
            pass
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("construction")
    ap.add_argument("columns")
    ap.add_argument("-o", "--outdir", default="新项目/out")
    ap.add_argument("--params", default="新项目/params")
    args = ap.parse_args()

    out = Path(args.outdir)
    pd = Path(args.params)
    dcfg = load(pd / "默认参数.json")
    defaults = dcfg["参数"]
    systems = dcfg.get("结构体系", {}).get("类型", {})
    user = load(pd / "用户指定.json").get("指定", {})
    con = load(Path(args.construction))
    col = load(Path(args.columns))

    D = {k: v["值"] for k, v in defaults.items()}
    table, rows = {}, []

    for code, c in con.items():
        P = {}

        # ── 柱截面 ──
        if c.get("柱截面_m"):
            v = [round(c["柱截面_m"][0] * 1000), round(c["柱截面_m"][1] * 1000)]
            P["柱截面"] = make(v, "模型量测", "橙柱聚类水平包围盒", D["柱截面"])
        # ── 梁截面 ──
        if c.get("梁截面_m"):
            v = [round(c["梁截面_m"][0] * 1000), round(c["梁截面_m"][1] * 1000)]
            P["梁截面"] = make(v, "模型量测", f"E03 梁件逐件中位数（{c.get('梁件数', '?')} 件）",
                              D["主梁截面"])
        # ── 楼板厚（取主楼板）──
        if c.get("楼板厚_m"):
            v = round(c["楼板厚_m"] * 1000)
            P["楼板厚"] = make(v, "模型量测", c.get("楼板厚说明", "G03 板件 Y 向厚度"),
                              D["楼板厚"])
        # ── 墙厚 ──
        if c.get("墙厚_m"):
            v = round(c["墙厚_m"] * 1000)
            src = "模型量测" if c.get("墙厚来源", "").startswith("模型") else "行业默认"
            basis = ("同向墙面平行面偏移差" if src == "模型量测"
                     else c.get("墙厚来源", "未测到，用默认值"))
            P["外墙厚"] = make(v, src, basis, D["外墙厚"])
        # ── 柱距 ──
        if code in col and col[code].get("柱距_m", {}).get("常见"):
            P["柱距"] = make(col[code]["柱距_m"]["常见"] * 1000, "模型量测",
                            f"{col[code]['柱数']} 根柱聚类", None)

        # ── 用户指定覆盖（结构体系可指定）──
        sys_user = user.get(code, {}).get("结构体系")
        for k, v in user.get(code, {}).items():
            if k == "结构体系":
                continue
            P[k] = make(v, "用户指定", "人工指定（最高优先级）", D.get(k))

        # ── 结构体系：用户指定 > 几何推断 ──
        ncol = col.get(code, {}).get("柱数", 0)
        h = c.get("柱高_m") or 0
        if ncol >= 20 and (c.get("梁件数") or 0) > 0:
            sysname, why = "框架结构", f"{ncol} 根柱成网 + 梁连柱顶"
        elif ncol >= 6:
            sysname, why = "部分框架 / 混合", f"仅 {ncol} 根柱，柱网不完整"
        elif h and h <= 3.6:
            sysname, why = "砌体承重（待核）", "基本无柱、单层低矮，疑承重墙结构"
        else:
            sysname, why = "待定", "柱与梁信息不足"
        if sys_user:
            sysname, why = sys_user, "用户指定"
        P["结构体系"] = {"值": sysname, "来源": "用户指定" if sys_user else "模型推断",
                     "依据": why, "可改": True}

        # ── 该体系的默认参数（已存在的更高级来源不覆盖）──
        key = SYS_ALIAS.get(sysname, sysname)
        for k, meta in systems.get(key, {}).get("体系参数", {}).items():
            if k in P and P[k]["来源"] in ("模型量测", "实测/设计图", "用户指定"):
                continue
            P[k] = {"值": meta["值"], "单位": "mm" if isinstance(meta["值"], (int, list)) else "",
                    "来源": f"行业默认（{sysname}）", "依据": meta.get("说明") or sysname}

        # ── 缺失参数：落默认值 ──
        for k, meta in defaults.items():
            if k in P:
                continue
            if meta["类别"] == "结构" and k in ("首层层高", "标准层高", "女儿墙高", "女儿墙厚"):
                continue   # 这些另有来源，先不铺
            P[k] = {"值": meta["值"], "单位": meta.get("单位", "mm"),
                    "来源": "行业默认", "依据": meta.get("说明") or "常规做法"}

        table[code] = P
        for k, rec in P.items():
            rows.append({"建筑": code, "参数": k, "值": rec["值"], "单位": rec.get("单位"),
                         "来源": rec["来源"], "默认值": rec.get("默认值"),
                         "偏差%": rec.get("偏差"), "冲突": "是" if rec.get("冲突") else "",
                         "依据": rec.get("依据")})

    (out / "参数表.json").write_text(json.dumps(
        {"说明": "四级来源合并结果；冲突=与行业默认偏差>30%，需人工拍板",
         "优先级": ["行业默认", "模型量测", "实测/设计图", "用户指定"],
         "建筑": table}, ensure_ascii=False, indent=1), encoding="utf-8")

    with (out / "参数表.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    print(f"{'建筑':<5}{'结构体系':<14}{'冲突项'}")
    for code, P in table.items():
        conf = [k for k, r in P.items() if r.get("冲突")]
        print(f"{code:<5}{P['结构体系']['值']:<14}{'、'.join(conf) if conf else '无'}")
    print(f"\n共 {len(rows)} 条参数 → {out/'参数表.json'} / {out/'参数表.csv'}")


if __name__ == "__main__":
    main()
