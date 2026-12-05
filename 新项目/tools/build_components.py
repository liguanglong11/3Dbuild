#!/usr/bin/env python3
"""构件清单：把每栋建筑拆成 柱 / 梁 / 楼板 / 墙（含承重标记）/ 洞口，并建立围合关系。

数据来源：
    柱网.json        柱的 u,v 位置与截面
    构造参数.json     楼板层、梁件、墙厚
    参数表.json       结构体系（决定承重判定）
    门窗表_几何.csv   洞口（挂到墙）

承重判定（规则，可人工覆盖）：
    框架结构 / 钢结构 → 墙 = 非承重填充墙
    砌体承重         → 墙 = 承重墙（不可拆）
    混合 / 未定      → 墙厚 ≥ 240 记承重，否则非承重（标「待核」）

用法：
    .venv/bin/python 新项目/tools/build_components.py 新项目/out -o 新项目/out
产出 out/构件清单.json
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("-o", "--dest", default=None)
    args = ap.parse_args()
    out = Path(args.outdir)
    dest = Path(args.dest) if args.dest else out

    cols = load(out / "柱网.json")
    sup = load(out / "柱网_补充.json")
    # 推测柱网覆盖实测（实测优先；补充只填空缺的栋）
    for k, v in sup.items():
        base = cols.get(k, {})
        # 实测柱数过少（<3，说明只捞到零星构件）时也用推测柱网补齐
        if len(base.get("柱", [])) < 3:
            cols[k] = {**v, "来源": "推测（未实测）",
                       "依据": v.get("依据", "") + "；原模型仅测到 "
                               f"{len(base.get('柱', []))} 根柱，不足以判定围合"}
    con = load(out / "构造参数.json")
    params = load(out / "参数表.json").get("建筑", {})
    plan = load(out / "placement_final.json")

    openings = defaultdict(list)
    csv_p = out / "门窗表_几何.csv"
    if csv_p.exists():
        for r in csv.DictReader(csv_p.open(encoding="utf-8-sig")):
            openings[r["建筑"]].append({
                "立面": r["立面"], "类型": r["类型"], "形式": r["洞口形式"],
                "宽_m": float(r["宽_m"]), "高_m": float(r["高_m"]),
                "底标高_m": float(r["底标高_m"]),
                "中心_沿立面_m": float(r["沿立面位置_m"])})

    res = {}
    for b in plan["建筑"]:
        code = b["编号"]
        rect = b["外接矩形_m"]
        L, W = rect[0], rect[1]
        ang = math.radians(rect[2])
        p = params.get(code, {})
        sysname = (p.get("结构体系") or {}).get("值", "待定")
        wall_th = (p.get("外墙厚") or {}).get("值", 200) / 1000.0

        # 承重判定
        if sysname in ("框架结构", "钢结构"):
            bearing, why = False, f"{sysname}：柱梁承重，墙为填充墙"
        elif sysname in ("砌体承重", "砖混", "砖木"):
            bearing, why = True, f"{sysname}：墙体承重，不可拆"
        else:
            bearing = wall_th >= 0.24
            why = f"体系未定，按墙厚 {wall_th*1000:.0f} mm 判（待核）"

        # ── 柱 ──
        C = []
        for i, q in enumerate(sorted(cols.get(code, {}).get("柱", []),
                                     key=lambda z: (round(z["v"], 1), z["u"])), 1):
            C.append({"id": q.get("id") or f"{code}-C{i:02d}", "u": q["u"], "v": q["v"],
                      "截面_m": q["截面_m"], "高_m": q["高_m"],
                      "承重": True, "可拆": False,
                      "来源": q.get("来源", "模型实测")})

        # ── 楼板（按构造参数逐层）──
        S = []
        for i, s in enumerate(con.get(code, {}).get("楼板", []), 1):
            S.append({"id": f"{code}-S{i}", "标高_m": s["标高_m"], "厚_m": s["厚_m"],
                      "平面_m": s["平面_m"], "承重": True, "可拆": False})

        # ── 墙：按立面上的柱分跨 ──
        facades = [("长边A", W / 2, 1), ("长边B", -W / 2, -1),
                   ("短边A", L / 2, 1), ("短边B", -L / 2, -1)]
        walls = []
        for fname, line_v, _ in facades:
            us = sorted({round(((c["u"] if fname.startswith("长") else c["v"])), 2) for c in C})
            if fname.startswith("短"):
                us = sorted({round(c["v"], 2) for c in C})
            if len(us) < 2:
                # 没柱的栋：整片立面当一面墙
                us = [-L / 2, L / 2] if fname.startswith("长") else [-W / 2, W / 2]
            else:
                # **端跨补齐到建筑轮廓**：柱位来自模型（有偏移/缩放），
                # 立面总长必须等于落位图的 L / W，不能只到最外一根柱
                half = L / 2 if fname.startswith("长") else W / 2
                us = [round(-half, 2)] + [x for x in us if -half + 1 < x < half - 1] + [round(half, 2)]
            # 楼层标高：地面 + 各楼板底 + 顶（取柱顶与楼板顶的较大者）
            tops = [c["高_m"] for c in C] + [(s["标高_m"][1]) for s in S]
            top = max(tops) if tops else 4.0
            mids = sorted({round(s["标高_m"][0], 2) for s in S if s["标高_m"][0] > 0.1})
            levels = [0.0] + mids + [round(top, 2)]
            levels = sorted(set(levels))
            for k in range(len(us) - 1):
                u0, u1 = us[k], us[k + 1]
                if u1 - u0 < 1.0:
                    continue
                for lv in range(max(1, len(levels) - 1)):
                    z0 = levels[lv] if len(levels) > 1 else 0.0
                    z1 = levels[lv + 1] if len(levels) > 1 else (top if tops else 4.0)
                    walls.append({
                        "id": f"{code}-W{len(walls)+1:03d}", "立面": fname,
                        "跨": [round(u0, 2), round(u1, 2)], "净宽_m": round(u1 - u0, 2),
                        "标高_m": [round(z0, 2), round(z1, 2)],
                        "厚_m": round(wall_th, 3),
                        "承重": bearing, "可拆": not bearing,
                        "围合": {"柱": [], "梁": f"{code}-B(待挂)",
                                "楼板": [s["id"] for s in S if s["标高_m"][1] <= z1 + 0.05][-1:]},
                        "承重依据": why})

        # 围合关系：把该跨两端的柱挂上
        for w in walls:
            key = "u" if w["立面"].startswith("长") else "v"
            ends = w["跨"]
            w["围合"]["柱"] = [c["id"] for c in C
                             if abs(c[key] - ends[0]) < 0.8 or abs(c[key] - ends[1]) < 0.8]

        # ── 洞口挂到墙 ──
        ops = openings.get(code, [])
        for k, o in enumerate(ops):
            same = [w for w in walls if w["立面"] == o["立面"]]
            if not same:
                continue
            # 先找包含该位置的跨，找不到就挂到最近的一跨（避免洞口丢失）
            def ok(w):
                in_u = w["跨"][0] - 0.9 <= o["中心_沿立面_m"] <= w["跨"][1] + 0.9
                in_z = w["标高_m"][0] - 0.3 <= o["底标高_m"] <= w["标高_m"][1] + 0.3
                return in_u and in_z
            hit = next((w for w in same if ok(w)), None)
            if hit is None:
                hit = min(same, key=lambda w: min(abs(o["中心_沿立面_m"] - w["跨"][0]),
                                                  abs(o["中心_沿立面_m"] - w["跨"][1]))
                          + 5 * abs((w["标高_m"][0] + w["标高_m"][1]) / 2 - o["底标高_m"]))
            o2 = dict(o)
            o2["id"] = f"{code}-O{k + 1:03d}"
            o2["挂靠方式"] = "包含" if hit else "最近"
            hit.setdefault("洞口", []).append(o2)

        res[code] = {"结构体系": sysname, "承重判定依据": why,
                     "柱网来源": (sup.get(code, {}) or {}).get("来源", "模型实测"),
                     "墙厚_m": wall_th, "柱": C, "楼板": S, "墙": walls,
                     "基线": {"柱": len(C), "楼板": len(S), "墙": len(walls),
                              "承重墙": sum(1 for w in walls if w["承重"]),
                              "非承重墙": sum(1 for w in walls if not w["承重"]),
                              "洞口": len(ops)},
                     "统计": {"柱": len(C), "楼板": len(S), "墙": len(walls),
                              "承重墙": sum(1 for w in walls if w["承重"]),
                              "非承重墙": sum(1 for w in walls if not w["承重"]),
                              "洞口": len(ops)}}

    (dest / "构件清单.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{'建筑':<5}{'体系':<10}{'柱':>4}{'板':>4}{'墙':>5}{'承重墙':>6}{'非承重':>6}{'洞口':>5}")
    for code, r in res.items():
        s = r["统计"]
        print(f"{code:<5}{r['结构体系']:<10}{s['柱']:>4}{s['楼板']:>4}{s['墙']:>5}"
              f"{s['承重墙']:>6}{s['非承重墙']:>6}{s['洞口']:>5}")
    print(f"\n→ {dest/'构件清单.json'}")


if __name__ == "__main__":
    main()
