#!/usr/bin/env python3
"""平台标高关系图（v2：坡地拆接触点）。

v1 假设「一块 = 一个标高」，但用户确认 Z05 这类山地绿化是**坡地**，内部本身有高差，
同一块上可能接两条高差不同的楼梯（S08 1.20 m / S12 0.45 m）。v2 改为：

  平台 / 建筑 / 剧场 → 单一节点（一个标高）
  山体绿化 / 绿化    → 不设统一标高，楼梯落点各自成「接触点」节点（Z05@S08 这类）

方向：按两端坐标 y 定（北高南低），y 差不多时按「山体/绿化侧为上」。
解：最小二乘，每个连通分量各自以最低节点为 0。

用法: .venv/bin/python 砚坪乐/tools/build_elevations.py
输出: out/elevations.json、out/elevations_graph.png
零随机。
"""
import json
import math
import os
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import numpy as np

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"

FLAT = ("平台", "建筑", "剧场", "道路")   # 单一标高
SLOPE = ("山体绿化", "绿化")              # 坡地，拆接触点


def main():
    zones = {z["id"]: z for z in json.loads((OUT / "site_zones.json").read_text(encoding="utf-8"))["区块"]}
    st = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))
    stairs = st["楼梯"]

    nodes = {}   # id -> meta
    edges = []

    big = [(zid2, z2) for zid2, z2 in zones.items() if z2["面积_㎡"] >= 20]

    def nearest_big(zid, pt):
        """小平台/平台口（<20㎡）在标高图里并到最近的大块，避免硬币大小的节点主导解算。"""
        if zones[zid]["面积_㎡"] >= 20:
            return zid
        from shapely.geometry import Point as _P, Polygon as _Poly
        p_ = _P(pt)
        best = min(big, key=lambda t: _Poly(t[1]["多边形_m"]).distance(p_))
        return best[0]

    def endpoint_node(zid, sid, pt):
        if zid == "Z09roof":
            nodes.setdefault("Z09roof", {"块": "Z09", "类型": "屋顶节点",
                                         "标签": "Z09 楼顶", "类别": "屋顶", "点": pt})
            return "Z09roof"
        cat = zones[zid]["类别"]
        nid = zid if cat in FLAT else f"{zid}@{sid}"
        nodes.setdefault(nid, {
            "块": zid, "类型": "块标高" if cat in FLAT else "坡地接触点",
            "标签": zones[zid]["标签"] or cat, "类别": cat,
            "点": pt,
        })
        return nid

    for zid, z in zones.items():
        if z["类别"] in FLAT:
            v = z["多边形_m"]
            nodes[zid] = {"块": zid, "类型": "块标高", "标签": z["标签"] or z["类别"],
                          "类别": z["类别"],
                          "点": (sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v))}

    for s in stairs:
        a, b = s["A端"]["id"], s["B端"]["id"]
        if not a or not b or a == b:
            continue
        na = endpoint_node(a, s["id"], s["端点A"])
        nb = endpoint_node(b, s["id"], s["端点B"])
        if na == nb:
            continue
        edges.append({"楼梯": s["id"], "A": a, "B": b, "nA": na, "nB": nb,
                      "Δm": s["高差_米"], "级数": s["踏步数"], "宽_m": s["宽_m"],
                      "ptA": s["端点A"], "ptB": s["端点B"]})

    ids = list(nodes)
    elev_poly_cache = {}
    parent = {n: n for n in ids}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for e in edges:
        ra, rb = find(e["nA"]), find(e["nB"])
        if ra != rb:
            parent[rb] = ra

    # 标高约束也算「连通」：否则出模型时两侧会各拿一个组偏移，约束在模型里失效
    _con_path = PROJ / "params" / "标高约束.json"
    _cons = json.loads(_con_path.read_text(encoding="utf-8")).get("约束", []) if _con_path.exists() else []
    for c in _cons:
        a, b = c["块"], c["等于"]
        if a in parent and b in parent:
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[rb] = ra

    for e in edges:
        ya, yb = e["ptA"][1], e["ptB"][1]
        if abs(ya - yb) >= 0.8:
            up = "B" if yb > ya else "A"
        else:
            ca = nodes[e["nA"]]["类别"]
            cb = nodes[e["nB"]]["类别"]
            if ca in SLOPE and cb not in SLOPE:
                up = "A"
            elif cb in SLOPE and ca not in SLOPE:
                up = "B"
            else:
                up = "B"
        e["上端"] = up
        e["signed"] = e["Δm"] if up == "B" else -e["Δm"]
        e["ambiguous"] = abs(ya - yb) < 0.8

    # 用户锁定的高低关系（params/楼梯方向锁定.json）
    lock_path = PROJ / "params" / "楼梯方向锁定.json"
    locks = json.loads(lock_path.read_text(encoding="utf-8")).get("锁定", {}) if lock_path.exists() else {}
    n_locked = 0
    for e in edges:
        lk = locks.get(e["楼梯"])
        if not lk:
            continue
        za = e["nA"].split("@")[0]
        zb = e["nB"].split("@")[0]
        if zb == lk["高端"] and za == lk["低端"]:
            e["signed"], e["上端"] = e["Δm"], "B"
        elif za == lk["高端"] and zb == lk["低端"]:
            e["signed"], e["上端"] = -e["Δm"], "A"
        else:
            continue
        e["locked"] = True
        n_locked += 1
    print(f"用户锁定方向: {n_locked} 条")

    idx = {n: i for i, n in enumerate(ids)}
    import itertools

    base_rows, base_rhs = [], []
    for e in edges:
        r = np.zeros(len(ids))
        r[idx[e["nB"]]] += 1.0
        r[idx[e["nA"]]] -= 1.0
        base_rows.append(r)
        base_rhs.append(e["signed"])
    base_rows = np.array(base_rows)
    base_rhs = np.array(base_rhs, dtype=float)

    anchor = np.zeros(len(ids))
    anchor[ids.index(min(ids, key=lambda n: nodes[n]["点"][1]))] = 1.0

    # 全边枚举定向：目标 = 残差 RMS + 0.03×与「北高南低」初判相反的条数
    # 用户给定的跨块标高约束（params/标高约束.json）
    cons = _cons
    con_rows = []
    for c in cons:
        a, b = c["块"], c["等于"]
        if a not in idx or b not in idx:
            print(f"标高约束跳过（缺节点）: {a} = {b} + {c.get('加', 0)}")
            continue
        r = np.zeros(len(ids))
        r[idx[a]] += 1.0
        r[idx[b]] -= 1.0
        con_rows.append((r * 3.0, float(c.get("加", 0.0)) * 3.0))
    if con_rows:
        print(f"标高约束: {len(con_rows)} 条（权重 3）")

    # 用户给定的绝对标高（params/固定标高.json）：e = value，权重 5
    fix_path = PROJ / "params" / "固定标高.json"
    fx_doc = json.loads(fix_path.read_text(encoding="utf-8")) if fix_path.exists() else {}
    fx_off = float(fx_doc.get("偏移", 0.0))
    fix_vals = {k: v + fx_off for k, v in fx_doc.get("固定", {}).items()}
    fix_rows = []
    for zid, val in fix_vals.items():
        if zid not in idx:
            continue
        r = np.zeros(len(ids))
        r[idx[zid]] = 1.0
        fix_rows.append((r * 5.0, float(val) * 5.0))
    if fix_rows:
        con_rows.extend(fix_rows)
        print(f"固定标高: {len(fix_rows)} 条（权重 5）")

    free = [i for i, e in enumerate(edges) if not e.get("locked")]
    fixed = [i for i, e in enumerate(edges) if e.get("locked")]
    print(f"自由定向边 {len(free)} 条，锁定 {len(fixed)} 条 → 枚举 2^{len(free)} = {2 ** len(free)} 种")

    base_rows = np.array(base_rows)
    anchor_row = anchor * 10.0
    best = None
    for bits in range(2 ** len(free)):
        signs = np.ones(len(edges))
        for k, i in enumerate(free):
            signs[i] = 1.0 if (bits >> k) & 1 == 0 else -1.0
        A = base_rows
        b = np.array([edges[i]["signed"] * signs[i] for i in range(len(edges))])
        if con_rows:
            A = np.vstack([A] + [r for r, _ in con_rows] + [anchor_row])
            b = np.concatenate([b] + [[v for _, v in con_rows]] + [[0.0]])
            b = b.astype(float)
        else:
            A = np.vstack([A, anchor_row])
            b = np.concatenate([b, [0.0]])
        sol, *_ = np.linalg.lstsq(A, b, rcond=None)
        resid = A[:-1] @ sol - b[:-1]
        rms = float(np.sqrt(np.mean(resid ** 2)))
        if best is None or rms < best[0] - 1e-9:
            best = (rms, signs.copy(), sol)
    rms, signs, e_sol = best
    for i, e in enumerate(edges):
        if signs[i] < 0:
            e["signed"] = -e["signed"]
            e["上端"] = "A" if e["上端"] == "B" else "B"
    print(f"最优定向 RMS = {rms:.2f} m")

    # 按「楼梯连通 + 标高约束」合并成组，再各自以组内最低点为 0
    mroot = {r: r for r in set(find(n) for n in ids)}

    def mfind(x):
        while mroot[x] != x:
            mroot[x] = mroot[mroot[x]]
            x = mroot[x]
        return x

    for c in cons:
        ra, rb = mfind(find(c["块"])), mfind(find(c["等于"]))
        if ra != rb:
            mroot[rb] = ra
    elev = {}
    group_min = {}
    for n in ids:
        g = mfind(find(n))
        group_min[g] = min(group_min.get(g, 1e9), e_sol[idx[n]])
    for n in ids:
        g = mfind(find(n))
        members = [m for m in ids if mfind(find(m)) == g]
        elev[n] = None if len(members) < 2 else round(float(e_sol[idx[n]] - group_min[g]), 2)
    for zid, val in fix_vals.items():
        if zid in elev:
            elev[zid] = round(float(val), 2)

    res = []
    for e in edges:
        pred = e_sol[idx[e["nB"]]] - e_sol[idx[e["nA"]]]
        e["解算高差_m"] = round(float(pred), 2)
        e["残差_m"] = round(float(pred - e["signed"]), 2)
        res.append(abs(e["残差_m"]))
    maxres = max(res) if res else 0.0

    # 同一坡地内部的接触点高差 → 说明坡地内部起伏
    slope_spread = {}
    for n, m in nodes.items():
        if m["类型"] == "坡地接触点" and elev[n] is not None:
            slope_spread.setdefault(m["块"], []).append((n, elev[n]))
    spread = {k: {"低": min(v, key=lambda t: t[1]), "高": max(v, key=lambda t: t[1]),
                  "落差_m": round(max(t[1] for t in v) - min(t[1] for t in v), 2)}
              for k, v in slope_spread.items()}

    comps = {}
    for n in ids:
        comps.setdefault(find(n), []).append(n)

    result = {
        "模型": "v2：平台/建筑=单标高；山体绿化/绿化=坡地，楼梯落点各成接触点",
        "假设": {
            "方向": "北高南低（按楼梯两端 y 坐标；y 接近时山体/绿化侧为上）",
            "踢面高_m": st["踢面高假定_米"],
            "基准": "每个连通分量各自以最低节点为 0；分量之间不可比",
        },
        "节点数": len(ids),
        "边数": len(edges),
        "连通分量": len(comps),
        "最大残差_m": round(maxres, 2),
        "残差RMS_m": round(float(math.sqrt(np.mean(np.square(res)))), 2) if res else 0,
        "标高": {n: elev[n] for n in sorted([x for x in ids if elev[x] is not None], key=lambda k: elev[k])},
        "未定节点": sorted([x for x in ids if elev[x] is None]),
        "节点明细": {n: {k: v for k, v in nodes[n].items() if k != "点"} | {"y": round(nodes[n]["点"][1], 1)}
                     for n in ids},
        "坡地内部起伏": spread,
        "边": edges,
        "分量": [sorted(v) for v in comps.values()],
        "说明": ("同一块坡地拆成多个接触点后，S08/S12 的高差冲突就消失了——它们本来就落在 Z05 的不同高度。"
                 "坡地接触点之间没有连线，它们的相对高低只由各自楼梯端点高度体现。"),
    }
    (OUT / "elevations.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {OUT/'elevations.json'}")
    print(f"节点 {len(ids)}（坡地接触点 {sum(1 for m in nodes.values() if m['类型']=='坡地接触点')}），"
          f"边 {len(edges)}，分量 {len(comps)}，最大残差 {result['最大残差_m']} m")
    for k, v in spread.items():
        print(f"  坡地 {k}: {v['低'][0]} {v['低'][1]} → {v['高'][0]} {v['高'][1]}（落差 {v['落差_m']} m）")

    render(zones, nodes, edges, elev, OUT / "elevations_graph.png")
    print(f"→ {OUT/'elevations_graph.png'}")


def render(zones, nodes, edges, elev, png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib import font_manager
    for cand in ["Noto Sans CJK SC", "WenQuanYi Zen Hei", "SimHei"]:
        if any(f.name == cand for f in font_manager.fontManager.ttflist):
            plt.rcParams["font.sans-serif"] = [cand]
            break
    plt.rcParams["axes.unicode_minus"] = False

    fig, ax = plt.subplots(figsize=(18, 12), dpi=150)
    for n, m in nodes.items():
        if elev.get(n) is None:
            continue
        x, y = m["点"]
        is_slope = m["类型"] == "坡地接触点"
        color = {"平台": "#c98f3f", "建筑": "#3b6ea5", "剧场": "#b5473f",
                 "道路": "#6b6b6b"}.get(m["类别"], "#4f8f3f")
        ax.scatter(x, y, s=40 if is_slope else 95, color=color, zorder=3,
                   marker="^" if is_slope else "o", ec="white", lw=0.8)
        ax.annotate(f'{n}\n{elev[n]:.2f}m', (x, y), fontsize=5.8 if is_slope else 7,
                    ha="center", va="bottom", xytext=(0, 5), textcoords="offset points",
                    zorder=4, bbox=dict(fc="white", alpha=0.78, lw=0, pad=0.6))
    for e in edges:
        a, b = nodes[e["nA"]]["点"], nodes[e["nB"]]["点"]
        ax.plot([a[0], b[0]], [a[1], b[1]], color="#999", lw=1.0, zorder=2)
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        bad = abs(e["残差_m"]) > 0.2
        ax.annotate(f'{e["楼梯"]} Δ{e["Δm"]:.2f}', (mx, my), fontsize=5,
                    color="#00c" if bad else "#c00", ha="center", va="center", zorder=5,
                    bbox=dict(fc="white", alpha=0.8, lw=0, pad=0.4))
    ax.set_aspect("equal")
    ax.set_title("平台标高关系 v2（● 块标高 / ▲ 坡地接触点；数字 = 相对标高 m）", fontsize=10)
    ax.grid(alpha=0.15, lw=0.3)
    fig.tight_layout()
    fig.savefig(png)
    plt.close(fig)


if __name__ == "__main__":
    main()
