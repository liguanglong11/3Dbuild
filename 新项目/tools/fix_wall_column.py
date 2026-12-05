#!/usr/bin/env python3
"""柱墙关系校正：框架结构里墙是柱间填充，墙端必须落在柱上，四角必须有柱。

做法（只改几何，不碰门窗）：
  1. 柱：靠近某条立面线的柱，吸附到该立面线（长边 v=±W/2，短边 u=±L/2）；
     离角点 1.5 m 内的四根柱吸附到精确角点 (±L/2, ±W/2)。
  2. 长边墙：每条长边的柱按 u 排序，相邻两柱之间的墙跨 = [柱u_i, 柱u_{i+1}]；
     墙的「围合.柱」改为这两根柱。
  3. 短边墙：跨 = [−W/2, +W/2]，围合改为该端的两个角柱。
  4. 柱数/墙数对不上的立面跳过并报告（如 B01 只有 9 根柱、不能逐跨重建）。

输出（不改原文件）：
  out/构件清单_柱墙校正.json
  out/柱墙校正报告.json

用法：
    MPLCONFIGDIR=/tmp/mpl .venv/bin/python 新项目/tools/fix_wall_column.py --outdir 新项目/out
"""
from __future__ import annotations

import argparse
import copy
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=str(HERE / "out"))
    ap.add_argument("--components", default=str(HERE / "out/构件清单.json"))
    ap.add_argument("--placement", default=str(HERE / "out/placement_final.json"))
    ap.add_argument("--out", default="构件清单_柱墙校正.json")
    ap.add_argument("--report", default="柱墙校正报告.json")
    args = ap.parse_args()

    out = Path(args.outdir)
    comp = json.loads(Path(args.components).read_text(encoding="utf-8"))
    plan = json.loads(Path(args.placement).read_text(encoding="utf-8"))
    by_code = {b["编号"]: b for b in plan["建筑"]}
    fixed = copy.deepcopy(comp)
    report: dict[str, dict] = {}

    for code, c in fixed.items():
        b = by_code.get(code)
        if not b or not c.get("柱"):
            continue
        L, W = (float(x) for x in b["外接矩形_m"][:2])
        cols = c["柱"]
        rep = {"柱吸附": 0, "角柱": [], "墙调整": 0, "墙跳过": 0,
               "违规_墙端离柱": 0, "违规_无角柱": 0, "说明": []}
        moved = []
        for x in cols:
            ou, ov = x["u"], x["v"]
            if abs(x["v"] - W / 2) < 1.5:
                x["v"] = W / 2
            elif abs(x["v"] + W / 2) < 1.5:
                x["v"] = -W / 2
            if abs(x["u"] - L / 2) < 1.5:
                x["u"] = L / 2
            elif abs(x["u"] + L / 2) < 1.5:
                x["u"] = -L / 2
            if abs(x["u"] - ou) > 1e-9 or abs(x["v"] - ov) > 1e-9:
                moved.append(x["id"])
        rep["柱吸附"] = len(moved)

        # 长边 A/B 柱对 u 对齐（同一榀的两根柱共用一个 u，梁才能中心对齐）
        ca = [x for x in cols if abs(x["v"] - W / 2) < 0.3]
        cb = [x for x in cols if abs(x["v"] + W / 2) < 0.3]
        for xa in ca:
            xb = min(cb, key=lambda q: abs(q["u"] - xa["u"])) if cb else None
            if xb is not None and abs(xb["u"] - xa["u"]) < 0.5:
                mid = round((xa["u"] + xb["u"]) / 2, 3)
                xa["u"] = mid
                xb["u"] = mid

        # 柱外皮与墙面平齐：柱中心向建筑内退半个截面
        for x in cols:
            su, sv = (float(a_) for a_ in x["截面_m"])
            on_ap = abs(x["v"] - W / 2) < 0.3
            on_bp = abs(x["v"] + W / 2) < 0.3
            on_au = abs(x["u"] - L / 2) < 0.3
            on_bu = abs(x["u"] + L / 2) < 0.3
            if on_ap:
                x["v"] = round(W / 2 - sv / 2, 3)
            elif on_bp:
                x["v"] = round(-W / 2 + sv / 2, 3)
            if on_au:
                x["u"] = round(L / 2 - su / 2, 3)
            elif on_bu:
                x["u"] = round(-L / 2 + su / 2, 3)

        # 角柱：外皮贴角（外皮 = 柱中心 ± 半截面）
        for cu in (L / 2, -L / 2):
            for cv in (W / 2, -W / 2):
                su_s = 1 if cu > 0 else -1
                sv_s = 1 if cv > 0 else -1
                near = [x for x in cols
                        if abs(x["u"] + su_s * float(x["截面_m"][0]) / 2 - cu) < 0.01
                        and abs(x["v"] + sv_s * float(x["截面_m"][1]) / 2 - cv) < 0.01]
                rep["角柱"].append({"角": [round(cu, 2), round(cv, 2)],
                                   "柱": [x["id"] for x in near]})
                if not near:
                    rep["违规_无角柱"] += 1

        # 长边墙：相邻柱之间
        for fname, side in (("长边A", 1), ("长边B", -1)):
            cs = sorted([x for x in cols if abs(x["v"] - side * W / 2) < 0.6],
                        key=lambda q: q["u"])
            zs = sorted({w["标高_m"][0] for w in c["墙"] if w["立面"] == fname})
            for z0 in zs:
                ws = sorted([w for w in c["墙"] if w["立面"] == fname
                             and abs(w["标高_m"][0] - z0) < 0.01], key=lambda w: w["跨"][0])
                if len(ws) == len(cs) - 1 and len(ws) > 0:
                    for i, w in enumerate(ws):
                        a_ = -L / 2 if i == 0 else cs[i]["u"]
                        b_ = L / 2 if i == len(ws) - 1 else cs[i + 1]["u"]
                        w["跨"] = [round(a_, 3), round(b_, 3)]
                        w["净宽_m"] = round(abs(w["跨"][1] - w["跨"][0]), 2)
                        w["围合"]["柱"] = [cs[i]["id"], cs[i + 1]["id"]]
                        rep["墙调整"] += 1
                else:
                    rep["墙跳过"] += len(ws)
                    if len(ws):
                        rep["说明"].append(
                            f"{fname} z={z0}: 墙 {len(ws)} 面 / 柱 {len(cs)} 根，不重建")

        # 短边墙：两端角柱之间
        for fname, uu in (("短边A", 1), ("短边B", -1)):
            cs = sorted([x for x in cols if abs(x["u"] - uu * L / 2) < 0.6],
                        key=lambda q: q["v"])
            ws = [w for w in c["墙"] if w["立面"] == fname]
            for w in ws:
                if len(cs) >= 2:
                    # 短边墙到建筑外皮（与角柱外皮平齐），不是到柱中心
                    w["跨"] = [round(-W / 2, 3), round(W / 2, 3)]
                    w["净宽_m"] = round(W, 2)
                    w["围合"]["柱"] = [x["id"] for x in cs]
                    rep["墙调整"] += 1
                else:
                    rep["墙跳过"] += 1
                    rep["说明"].append(f"{fname}: 角柱不足 2 根，保留原跨")

        # 墙厚按原模型切片实测 0.40 m（原清单 0.20，偏薄）
        if code == "B02":
            for w in c["墙"]:
                w["厚_m"] = 0.40
            rep["说明"].append("墙厚 0.20→0.40（原模型四立面切片实测）")

        # 柱顶以上墙带：外墙补到屋面底板（B02 8.40），消除柱顶到屋面板的镂空
        if code == "B02":
            n_fill = 0
            for w in c["墙"]:
                z0, z1 = (float(x) for x in w["标高_m"])
                if abs(z1 - 7.78) < 0.02:
                    w["标高_m"] = [z0, 8.40]
                    n_fill += 1
            rep["说明"].append(f"柱顶以上墙带补到 8.40：{n_fill} 面")

        # 统计违规：长边墙端到最近柱的距离
        bad = 0
        for fname, side in (("长边A", 1), ("长边B", -1)):
            us = [x["u"] for x in cols if abs(x["v"] - side * W / 2) < 0.6]
            if not us:
                continue
            for w in c["墙"]:
                if w["立面"] != fname:
                    continue
                for end in w["跨"]:
                    if min(abs(end - u) for u in us) > 0.35:
                        bad += 1
        rep["违规_墙端离柱"] = bad
        report[code] = rep

    # 写盘
    (out / args.out).write_text(json.dumps(fixed, ensure_ascii=False, indent=1),
                                encoding="utf-8")
    (out / args.report).write_text(json.dumps(report, ensure_ascii=False, indent=1),
                                   encoding="utf-8")

    print(f"{'建筑':<5}{'柱吸附':>6}{'墙调整':>6}{'墙跳过':>6}"
          f"{'墙端离柱':>8}{'无角柱':>6}")
    for code, r in report.items():
        print(f"{code:<5}{r['柱吸附']:>6}{r['墙调整']:>6}{r['墙跳过']:>6}"
              f"{r['违规_墙端离柱']:>8}{r['违规_无角柱']:>6}")
    print(f"\n→ {out / args.out}")
    print(f"→ {out / args.report}")


if __name__ == "__main__":
    main()
