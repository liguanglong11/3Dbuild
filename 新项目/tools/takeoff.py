#!/usr/bin/env python3
"""算量：按轮次统计拆除/新增的工程量。

读 out/改造历史.json（每条记录带 量 字段）
出 out/算量.json、out/算量表.csv，并打印分轮与累计
"""
from __future__ import annotations
import argparse, csv, json
from collections import defaultdict
from pathlib import Path

KEYS = ["拆除墙面积_m2", "拆除墙体积_m3", "新增洞口面积_m2",
        "板洞面积_m2", "板洞混凝土_m3", "楼梯投影面积_m2", "夹层面积_m2"]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("--params", default="新项目/params")
    a = ap.parse_args()
    out = Path(a.outdir)
    hist = json.loads((out / "改造历史.json").read_text(encoding="utf-8"))

    rows, by_round, by_bld = [], defaultdict(lambda: defaultdict(float)), defaultdict(lambda: defaultdict(float))
    for rd in hist.get("历史", []):
        for r in rd["记录"]:
            if r.get("执行", "").startswith("未执行"):
                continue
            q = r.get("量") or {}
            for k, v in q.items():
                by_round[rd["轮次"]][k] += float(v)
                by_bld[r.get("建筑", "?")][k] += float(v)
                rows.append({"轮次": rd["轮次"], "建筑": r.get("建筑"), "操作": r["操作"],
                             "对象": r.get("墙", ""), "项目": k, "数量": round(float(v), 3),
                             "单位": k.split("_")[-1]})

    # ── 造价 ──
    price_p = Path(a.params) / "单价表.json"
    pr = json.loads(price_p.read_text(encoding="utf-8")) if price_p.exists() else {}
    unit = {k: v["单价"] for k, v in pr.get("项目", {}).items()}
    coef = pr.get("系数", {})
    cost_rows = []
    for k, v in total.items() if False else []:
        pass

    total = defaultdict(float)
    for d in by_round.values():
        for k, v in d.items():
            total[k] += v

    # ── 造价与材料 ──
    def cny(item, qty):
        u = unit.get(item)
        return (round(qty * u, 2), u) if u else (None, None)

    plan_cost = [
        ("拆墙", "拆除墙面积_m2", total.get("拆除墙面积_m2", 0)),
        ("墙上开洞", "新增洞口面积_m2", total.get("新增洞口面积_m2", 0)),
        ("楼板开洞", "板洞面积_m2", total.get("板洞面积_m2", 0)),
        ("混凝土修补", "板洞混凝土_m3", total.get("板洞混凝土_m3", 0)),
        ("钢楼梯", "楼梯投影面积_m2", total.get("楼梯投影面积_m2", 0)),
        ("钢结构夹层", "夹层面积_m2", total.get("夹层面积_m2", 0)),
    ]
    for name, key, qty in plan_cost:
        amt, u = cny(key, qty)
        if amt is None or qty <= 0:
            continue
        cost_rows.append({"项目": name, "计算项": key, "数量": round(qty, 2),
                          "单价": u, "金额": amt})
    # 垃圾外运
    k_loose = float(coef.get("垃圾松散系数", 1.4))
    vol_wall = total.get("拆除墙体积_m3", 0)
    vol_slab = total.get("板洞混凝土_m3", 0)
    vol_all = vol_wall + vol_slab
    if vol_all > 0:
        loose = vol_all * k_loose
        amt, u = cny("垃圾外运_m3", loose)
        cost_rows.append({"项目": "垃圾外运", "计算项": "拆除墙体积_m3+板洞混凝土_m3",
                          "数量": round(loose, 2), "单价": u, "金额": amt,
                          "说明": f"=({vol_wall:.2f} 墙 + {vol_slab:.2f} 板) × 松散系数 {k_loose}"})
    # 钢筋
    conc = total.get("板洞混凝土_m3", 0)
    if conc > 0:
        kg = conc * float(coef.get("钢筋含量_kg每m3", 100))
        amt, u = cny("钢筋_t", kg / 1000)
        if amt:
            cost_rows.append({"项目": "钢筋", "计算项": "板洞混凝土_m3",
                              "数量": round(kg / 1000, 3), "单价": u, "金额": amt,
                              "说明": f"={conc:.2f} m³ × 100 kg/m³"})
    direct = round(sum(r["金额"] or 0 for r in cost_rows), 2)
    rates = pr.get("费率", {})
    m_rate = float(rates.get("措施费率", {}).get("值", 0))
    t_rate = float(rates.get("税金率", {}).get("值", 0))
    measure = round(direct * m_rate, 2)
    subtotal = round(direct + measure, 2)
    tax = round(subtotal * t_rate, 2)
    cost_total = round(subtotal + tax, 2)
    for nm, q in (("措施费", measure), ("税金", tax)):
        cost_rows.append({"项目": nm, "计算项": f"费率 {m_rate if nm == '措施费' else t_rate:.0%}",
                          "数量": round((direct if nm == '措施费' else subtotal), 2),
                          "单价": None, "金额": q,
                          "说明": f"= {direct if nm == '措施费' else subtotal:,.2f} × "
                                  f"{(m_rate if nm == '措施费' else t_rate):.0%}"})

    (out / "算量.json").write_text(json.dumps(
        {"说明": "按改造历史统计；只计已执行的条目",
         "分轮": {str(k): {kk: round(vv, 3) for kk, vv in v.items()} for k, v in by_round.items()},
         "分建筑": {k: {kk: round(vv, 3) for kk, vv in v.items()} for k, v in by_bld.items()},
         "累计": {k: round(v, 3) for k, v in total.items()},
         "明细": rows,
         "造价": {"单价表": "params/单价表.json（行业经验值）",
                  "明细": cost_rows, "合计_元": cost_total}},
        ensure_ascii=False, indent=1), encoding="utf-8")

    with (out / "算量表.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=["轮次", "建筑", "操作", "对象", "项目", "数量", "单位"])
        w.writeheader(); w.writerows(rows)

    hdr = ["项目"] + [f"第{k}轮" for k in sorted(by_round)] + ["累计"]
    print(" | ".join(f"{h:>14}" for h in hdr))
    for k in KEYS:
        line = [f"{k:>14}"] + [f"{by_round[r].get(k, 0):>14.2f}" for r in sorted(by_round)]
        line.append(f"{total.get(k, 0):>14.2f}")
        print(" | ".join(line))
    print(f"\n{'项目':<12}{'数量':>10}  {'单价':>8}  {'金额(元)':>12}")
    for r in cost_rows:
        print(f"{r['项目']:<12}{r['数量']:>10.2f}  {str(r['单价']):>8}  {r['金额']:>12,.2f}")
    print(f"{'直接费':<12}{'':>10}  {'':>8}  {direct:>12,.2f}")
    print(f"{'含税总价':<12}{'':>10}  {'':>8}  {cost_total:>12,.2f}")
    print(f"\n→ {out/'算量.json'} / {out/'算量表.csv'}（{len(rows)} 条明细）")

if __name__ == "__main__":
    main()
