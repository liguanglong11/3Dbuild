#!/usr/bin/env python3
"""多方案比选：每个方案独立跑一遍改造，出拆改量 / 造价 / 工期对比。

用法：
    .venv/bin/python 新项目/tools/compare_schemes.py 新项目/out --params 新项目/params \
        新项目/out/方案A_保守.json 新项目/out/方案B_当前.json 新项目/out/方案C_激进.json
产出 out/方案比选.json、out/方案比选.png

每个方案都从**原始构件清单**出发（互不影响），校验规则与单轮改造完全一致。
"""
from __future__ import annotations

import argparse
import copy
import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(p):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def mod(name, fname):
    spec = importlib.util.spec_from_file_location(name, HERE / fname)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("plans", nargs="+")
    ap.add_argument("--params", default="新项目/params")
    args = ap.parse_args()
    out = Path(args.outdir)
    pd = Path(args.params)

    base = load(out / "构件清单.json")
    params = load(out / "参数表.json").get("建筑", {})
    cols = load(out / "柱网.json")
    price = load(pd / "单价表.json")
    unit = {k: v["单价"] for k, v in price.get("项目", {}).items()}
    rates = price.get("费率", {})
    eff = price.get("工效", {})
    dur_cfg = price.get("工期", {})
    crew = float(dur_cfg.get("每天投入人数", 8))
    cal_k = float(dur_cfg.get("日历日系数", 1.4))
    extra = float(dur_cfg.get("固定附加天数", 0))
    rv = mod("renovate", "renovate.py")
    rr = mod("round_renovation", "round_renovation.py")

    results = []
    for plan_p in args.plans:
        plan = load(plan_p)
        state = copy.deepcopy(base)
        qty = {}
        detail = []
        for op in plan.get("改造", []):
            code = op.get("建筑")
            fn = rv.OPS.get(op.get("操作"))
            if not fn or code not in state:
                detail.append({**op, "结论": "拒绝", "理由": "不支持或建筑不存在"})
                continue
            ctx = {"comp": state[code], "params": params.get(code, {}), "cols": cols, "code": code}
            verdict, reason, basis = fn(ctx, op)
            if verdict == "拒绝":
                detail.append({**op, "结论": "拒绝", "理由": reason})
                continue
            msg, q = rr.apply_one(state, code, op, verdict)
            for k, v in q.items():
                qty[k] = qty.get(k, 0) + float(v)
            detail.append({**op, "结论": verdict, "变更": msg, "量": q})

        # 造价
        items = [("拆墙", "拆除墙面积_m2"), ("墙上开洞", "新增洞口面积_m2"),
                 ("楼板开洞", "板洞面积_m2"), ("混凝土修补", "板洞混凝土_m3"),
                 ("钢楼梯", "楼梯投影面积_m2"), ("夹层", "夹层面积_m2")]
        direct = 0.0
        lines = []
        for nm, key in items:
            q = qty.get(key, 0)
            if q <= 0 or key not in unit:
                continue
            amt = q * unit[key]
            direct += amt
            lines.append({"项目": nm, "数量": round(q, 2), "单价": unit[key], "金额": round(amt, 2)})
        k_loose = float(price.get("系数", {}).get("垃圾松散系数", 1.4))
        vol_all = qty.get("拆除墙体积_m3", 0) + qty.get("板洞混凝土_m3", 0)
        if vol_all > 0 and "垃圾外运_m3" in unit:
            amt = vol_all * k_loose * unit["垃圾外运_m3"]
            direct += amt
            lines.append({"项目": "垃圾外运", "数量": round(vol_all * k_loose, 2),
                          "单价": unit["垃圾外运_m3"], "金额": round(amt, 2)})
        if qty.get("板洞混凝土_m3", 0) > 0 and "钢筋_t" in unit:
            t = qty["板洞混凝土_m3"] * float(price.get("系数", {}).get("钢筋含量_kg每m3", 100)) / 1000
            amt = t * unit["钢筋_t"]
            direct += amt
            lines.append({"项目": "钢筋", "数量": round(t, 3), "单价": unit["钢筋_t"], "金额": round(amt, 2)})

        m_rate = float(rates.get("措施费率", {}).get("值", 0))
        t_rate = float(rates.get("税金率", {}).get("值", 0))
        total = direct * (1 + m_rate) * (1 + t_rate)

        # 工期
        man_days = 0.0
        for key, e in eff.items():
            if key == "说明":
                continue
            q = qty.get(key, 0)
            if q > 0 and e:
                man_days += q / float(e)
        work_days = man_days / crew if crew else 0
        days = work_days * cal_k + extra

        results.append({
            "方案": plan.get("方案", Path(plan_p).stem),
            "改造条数": len(plan.get("改造", [])),
            "执行条数": sum(1 for d in detail if d.get("结论") != "拒绝"),
            "拒绝条数": sum(1 for d in detail if d.get("结论") == "拒绝"),
            "工程量": {k: round(v, 2) for k, v in qty.items()},
            "造价明细": lines,
            "直接费": round(direct, 2),
            "含税总价": round(total, 2),
            "工日": round(man_days, 1),
            "工作日": round(work_days, 1),
            "工期_天": round(days, 1),
            "明细": detail})

    (out / "方案比选.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{'方案':<18}{'执行/拒绝':>10}{'拆墙 m²':>9}{'板洞 m²':>8}{'楼梯 m²':>8}{'含税总价':>12}{'工作日':>7}{'日历天':>7}")
    for r in results:
        q = r["工程量"]
        print(f"{r['方案']:<18}{str(r['执行条数']) + '/' + str(r['拒绝条数']):>10}"
              f"{q.get('拆除墙面积_m2', 0):>9.1f}{q.get('板洞面积_m2', 0):>8.1f}"
              f"{q.get('楼梯投影面积_m2', 0):>8.1f}{r['含税总价']:>12,.0f}"
              f"{r['工作日']:>7.1f}{r['工期_天']:>7.1f}")

    # 图
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        plt.rcParams["font.sans-serif"] = ["WenQuanYi Zen Hei", "DejaVu Sans"]
        plt.rcParams["axes.unicode_minus"] = False
        fig, axes = plt.subplots(1, 3, figsize=(15, 4.6), dpi=120)
        names = [r["方案"] for r in results]
        axes[0].bar(names, [r["含税总价"] for r in results], color="#4a7aa8")
        axes[0].set_title("含税总价（元）")
        axes[1].bar(names, [r["工程量"].get("板洞面积_m2", 0) for r in results], color="#c8843a")
        axes[1].set_title("楼板开洞面积（m²）")
        axes[2].bar(names, [r["工期_天"] for r in results], color="#6a8f5f")
        axes[2].set_title(f"日历工期（天，系数 {cal_k}）")
        for ax in axes:
            ax.tick_params(labelsize=8)
            ax.grid(axis="y", alpha=.2)
        fig.suptitle("改造方案比选", fontsize=13)
        fig.tight_layout(rect=[0, 0, 1, 0.93])
        fig.savefig(out / "方案比选.png")
        print(f"→ {out/'方案比选.json'} / {out/'方案比选.png'}")
    except Exception as e:  # noqa: BLE001
        print("图未生成:", e)


if __name__ == "__main__":
    main()
