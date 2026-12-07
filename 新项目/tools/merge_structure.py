#!/usr/bin/env python3
"""把结构构件（柱/梁/墙/楼板）并入园区规格 JSON，并回填门窗的过梁/墙编号等字段。

背景：构件清单（构件清单_柱墙校正.json）早已产出，带 承重/可拆 标记，但它用的是**建筑局部坐标 (u,v)**，
渲染器只认**场地坐标 (x,y)**，所以一直没被消费（见 交接包/docs/数据落地缺口_2026-12-07.md）。

坐标变换（与 tools/build_b03_glb.py / build_b02_glb.py 同源，已验证）：
    θ  = 外接矩形_m[2]（度）
    x  = cx + u·cosθ − v·sinθ
    y  = cy + u·sinθ + v·cosθ
    cx,cy = placement_final.json 中该栋的「形心_局部」
    渲染器世界坐标 = (x, z, −y)；规格里只存 x/y，z 由标高字段给出

输出（写回规格，缺省先备份）：
    园区.建筑.<id>.结构 = { 结构体系, 墙厚_m, 柱[], 梁[], 墙[], 楼板[] }
    门窗.记录[i] 追加 { 洞口编号, 类型, 洞口形式, 过梁, 墙编号, 跨数, 面积_m2 }

用法：
    .venv/bin/python 新项目/tools/merge_structure.py            # 写回 out/MAI_spec.json（先备份）
    .venv/bin/python 新项目/tools/merge_structure.py --dry-run   # 只统计与校验，不落盘
    .venv/bin/python 新项目/tools/merge_structure.py --out 其它规格.json
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import shutil
from collections import Counter, defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'out'


def load_json(p: Path):
    return json.loads(p.read_text(encoding='utf-8'))


def rows_of_csv(p: Path):
    with p.open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def num(x, default=0.0):
    try:
        return float(x)
    except (TypeError, ValueError):
        return default


def transform_factory(cx: float, cy: float, ang_deg: float):
    a = math.radians(ang_deg)
    ca, sa = math.cos(a), math.sin(a)

    def f(u: float, v: float):
        return (round(cx + u * ca - v * sa, 3), round(cy + u * sa + v * ca, 3))

    return f


def floor_bands(building: dict):
    """[(名称, 底, 顶)]，按标高排序；无楼层时退化成整栋一段。"""
    out = []
    for f in building.get('楼层') or []:
        b = num(f.get('底标高_m'))
        out.append((f.get('名称') or f'{b}m', b, b + num(f.get('层高_m'))))
    if not out:
        base = num(building.get('墙底标高_m'))
        out = [('一层', base, num(building.get('檐口标高_m'), base))]
    return sorted(out, key=lambda t: t[1])


def split_span(base: float, top: float, bands, min_h=0.05):
    """把 [base, top] 按楼层带切分 → [(楼层序号, 段底, 段顶)]；跨层柱会切成多段。"""
    segs = []
    for i, (_name, b0, b1) in enumerate(bands):
        lo, hi = max(base, b0), min(top, b1)
        if hi - lo >= min_h:
            segs.append((i, round(lo, 3), round(hi, 3)))
    if not segs:  # 落在所有楼层之外 → 兜到最近的一层，并让调用方计数告警
        i = 0 if base < bands[0][1] else len(bands) - 1
        segs.append((i, round(base, 3), round(top, 3)))
        segs.append('OUT_OF_BAND')
    return segs


def build_structure(bid: str, building: dict, comp: dict, pl: dict, warn: Counter, beams_csv=None):
    """返回该栋的 结构 字典；缺落位时返回 None 并记警告。"""
    if not pl:
        warn[f'{bid}:缺落位'] += 1
        return None
    L, W, ang = (num(x) for x in (pl.get('外接矩形_m') or [0, 0, 0]))
    cx, cy = (num(x) for x in (pl.get('形心_局部') or [0, 0]))
    tf = transform_factory(cx, cy, ang)
    bands = floor_bands(building)
    base_y = num(building.get('墙底标高_m'))
    eave = num(building.get('檐口标高_m'), bands[-1][2])

    # 柱排 → 用于推断长边墙所在的 v（长边A/B 分别贴最外两排）
    row_v = defaultdict(list)
    for c in comp.get('柱') or []:
        row_v[c.get('排')].append(num(c.get('v')))
    row_means = {r: sum(vs) / len(vs) for r, vs in row_v.items() if vs}
    v_a = min(row_means.values()) if row_means else -W / 2
    v_b = max(row_means.values()) if row_means else W / 2

    # ---- 柱：跨层切分 ----
    cols = []
    for c in comp.get('柱') or []:
        u, v = num(c.get('u')), num(c.get('v'))
        x, y = tf(u, v)
        base = base_y
        top = min(eave, base + num(c.get('高_m'), eave - base))
        sec = c.get('截面_m') or [0.4, 0.4]
        segs = split_span(base, top, bands)
        if segs and segs[-1] == 'OUT_OF_BAND':
            warn[f'{bid}:柱越出楼层'] += 1
            segs = segs[:-1]
        for k, (fi, lo, hi) in enumerate(segs):
            cols.append({
                'id': f"{c.get('id') or bid + '-C'}#f{fi}" + ('' if k == 0 else f'-{k}'),
                'x_m': x, 'y_m': y,
                '截面_m': [round(num(sec[0]), 3), round(num(sec[1]), 3)],
                '底标高_m': lo, '顶标高_m': hi,
                '承重': bool(c.get('承重')), '可拆': bool(c.get('可拆')),
                '排': c.get('排', ''), '楼层': fi,
                '_uv': [u, v],
            })

    # ---- 梁：comp 里的 + 梁_柱网校正.csv 里的（两栋各自缺一半，按 id 去重）----
    beam_src = list(comp.get('梁') or []) + [r for r in (beams_csv or []) if r.get('建筑') == bid]
    seen = set()
    beams = []
    for b in beam_src:
        bid_key = b.get('编号') or b.get('id')
        if bid_key in seen:
            continue
        seen.add(bid_key)
        x1, y1 = tf(num(b.get('端1_u')), num(b.get('端1_v')))
        x2, y2 = tf(num(b.get('端2_u')), num(b.get('端2_v')))
        lo = num(b.get('标高_z'))
        h = num(b.get('高_m'), 0.3)
        hi = lo + h
        # 数据冲突：部分梁顶高于规格檐口（B02 实测 8.245 > 檐口 7.78，来自两份数据源）
        # → 压到檐口以下并单独计数，避免梁飘在屋面之上
        if lo >= eave - 0.05:
            warn[f'{bid}:梁超檐口（已压到檐口）'] += 1
            hi = eave
            lo = round(hi - h, 3)
        fi = next((i for i, (_n, b0, b1) in enumerate(bands) if lo < b1 + 0.05 and hi > b0 - 0.05), None)
        if fi is None:
            warn[f'{bid}:梁越出楼层'] += 1
            fi = 0 if lo < bands[0][1] else len(bands) - 1
        beams.append({
            'id': b.get('编号') or b.get('id') or '',
            'x1_m': x1, 'y1_m': y1, 'x2_m': x2, 'y2_m': y2,
            '底标高_m': round(lo, 3), '顶标高_m': round(hi, 3),
            '宽_m': round(num(b.get('宽_m'), 0.3), 3), '高_m': round(h, 3),
            '形式': b.get('形式', ''), '排': b.get('排', ''), '楼层': fi,
        })

    # ---- 墙：长边贴排 A/B 的 v，短边贴 u=∓L/2；跨即沿墙方向的范围 ----
    floor_tops = [b for (_n, _b0, b) in bands]
    walls = []
    wall_unplaced = 0
    for w in comp.get('墙') or []:
        face = w.get('立面', '')
        s0, s1 = (num(x) for x in (w.get('跨') or [0, 0]))
        rng = w.get('标高_m')            # B02/B03 形式：[底, 顶]
        top = min(eave, num(w.get('顶标高_m'), num(rng[1]) if rng else eave))
        bot = num(rng[0]) if rng else base_y   # B01 只给顶标高 → 底=墙底，随后按层切分
        if face.startswith('长边'):
            v = v_a if face.endswith('A') else v_b
            p0, p1 = tf(s0, v), tf(s1, v)
        elif face.startswith('短边'):
            u = -L / 2 if face.endswith('A') else L / 2
            p0, p1 = tf(u, s0), tf(u, s1)
        else:
            # B03 是 L 形，立面用 东/东内/南/南内 这类场地朝向命名，无法仅凭名字定墙线；
            # 先跳过并计数（渲染器的外墙仍由轮廓推导，不影响"柱梁骨架"可见性）。
            wall_unplaced += 1
            continue
        segs = split_span(bot, top, bands)
        if segs and segs[-1] == 'OUT_OF_BAND':
            warn[f'{bid}:墙越出楼层'] += 1
            segs = segs[:-1]
        for k, (fi, lo2, hi2) in enumerate(segs):
            walls.append({
                'id': f"{w.get('id', '')}#f{fi}" + ('' if k == 0 else f'-{k}'), '立面': face,
                'x1_m': p0[0], 'y1_m': p0[1], 'x2_m': p1[0], 'y2_m': p1[1],
                '厚_m': round(num(w.get('厚_m'), 0.24), 3),
                '底标高_m': lo2, '顶标高_m': hi2,
                '承重': bool(w.get('承重')), '可拆': bool(w.get('可拆')),
                '楼层': fi, '来源': w.get('来源', ''),
            })

    # ---- 楼板：由 L×W + 形心 + 旋转角还原四边形（多边形，支持旋转）----
    slabs = []
    for s in comp.get('楼板') or []:
        lo_hi = s.get('标高_m') or [0, 0]
        lo, hi = num(lo_hi[0]), num(lo_hi[-1])
        plane = s.get('平面_m') or [L, W]
        sl, sw = num(plane[0], L), num(plane[1], W)
        corners = [(-sl / 2, -sw / 2), (sl / 2, -sw / 2), (sl / 2, sw / 2), (-sl / 2, sw / 2)]
        poly = [tf(u, v) for u, v in corners]
        slabs.append({
            'id': s.get('id', ''), '多边形_m': poly,
            '底标高_m': round(lo, 3), '顶标高_m': round(hi, 3),
            '厚_m': round(num(s.get('厚_m'), hi - lo), 3),
            '承重': bool(s.get('承重')), '可拆': bool(s.get('可拆')),
        })

    if wall_unplaced:
        warn[f'{bid}:墙未定位（L 形/场地朝向命名）'] += wall_unplaced
    return {
        '结构体系': comp.get('结构体系', ''), '墙厚_m': round(num(comp.get('墙厚_m'), 0), 3),
        '柱': cols, '梁': beams, '墙': walls, '楼板': slabs,
        '_墙未定位': wall_unplaced,
    }


def join_openings(spec: dict, win_rows, warn: Counter):
    """把 门窗表_修.csv 的 过梁/墙编号/跨数/面积 回填进 门窗.记录。

    两边的立面命名不同（csv: 长边A/短边B；spec: 南/北/东/西），
    但数值指纹一致：建筑 + 洞口宽 + 洞口高 + 底标高 + 沿立面位置。
    """
    idx = {}
    for r in win_rows:
        key = (
            r.get('建筑', ''),
            round(num(r.get('宽_m')), 2), round(num(r.get('高_m')), 2),
            round(num(r.get('底标高_m')), 2), round(num(r.get('沿立面位置_m')), 2),
        )
        idx.setdefault(key, []).append(r)
    hit = 0
    for rec in spec.get('门窗', {}).get('记录', []):
        key = (
            rec.get('建筑', ''),
            round(num(rec.get('洞口宽_m')), 2), round(num(rec.get('洞口高_m')), 2),
            round(num(rec.get('洞口底相对道路标高_m')), 2), round(num(rec.get('水平定位_m')), 2),
        )
        cand = idx.get(key)
        if not cand:
            warn['门窗:未匹配'] += 1
            continue
        r = cand.pop(0)  # 一洞一条，取走避免重复匹配
        rec['洞口编号'] = r.get('洞口编号', '')
        rec['类型'] = r.get('类型', '')
        rec['洞口形式'] = r.get('洞口形式', '')
        rec['过梁'] = (r.get('过梁', '') == '有')
        rec['墙编号'] = r.get('墙编号', '')
        rec['跨数'] = int(num(r.get('跨数'), 0))
        rec['面积_m2'] = round(num(r.get('面积_m2')), 3)
        hit += 1
    return hit


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1:
            inside = not inside
    return inside


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(OUT / 'MAI_spec.json'), help='要写回的规格 JSON（缺省 out/MAI_spec.json）')
    ap.add_argument('--dry-run', action='store_true', help='只统计与校验，不写盘')
    ap.add_argument('--margin', type=float, default=1.0, help='构件落在建筑轮廓内的容差（m）')
    args = ap.parse_args()

    spec = load_json(Path(args.out))
    comp_all = load_json(OUT / '构件清单_柱墙校正.json')
    placement = load_json(OUT / 'placement_final.json')
    pl_by_id = {b.get('编号'): b for b in placement.get('建筑', [])}
    win_rows = rows_of_csv(OUT / '门窗表_修.csv') if (OUT / '门窗表_修.csv').exists() else []
    beams_csv = rows_of_csv(OUT / '梁_柱网校正.csv') if (OUT / '梁_柱网校正.csv').exists() else []

    warn = Counter()
    stats = defaultdict(Counter)
    missing = []

    for bid, building in (spec.get('园区', {}).get('建筑') or {}).items():
        comp = comp_all.get(bid)
        if not comp:
            missing.append(bid)
            continue
        st = build_structure(bid, building, comp, pl_by_id.get(bid), warn, beams_csv)
        if st is None:
            continue
        building['结构'] = st
        stats[bid].update({'柱': len(st['柱']), '梁': len(st['梁']), '墙': len(st['墙']), '楼板': len(st['楼板']), '墙未定位': st.get('_墙未定位', 0)})

        # 校验：柱/梁端点是否落在该栋轮廓（含容差）内
        poly = building.get('轮廓多边形_m') or []
        if poly:
            outside = 0
            for c in st['柱']:
                if not point_in_poly(c['x_m'], c['y_m'], poly) and not _near_poly(c['x_m'], c['y_m'], poly, args.margin):
                    outside += 1
            if outside:
                warn[f'{bid}:柱超出轮廓'] += outside

    hit = join_openings(spec, win_rows, warn)

    print('=== 结构并入 ===')
    for bid, c in stats.items():
        extra = f' · 墙未定位 {c["墙未定位"]}' if c['墙未定位'] else ''
        print(f'  {bid}: 柱 {c["柱"]} · 梁 {c["梁"]} · 墙 {c["墙"]} · 楼板 {c["楼板"]}{extra}')
    print(f'门窗回填：命中 {hit} / {len(spec.get("门窗", {}).get("记录", []))} 条')
    if missing:
        print(f'· 无构件数据的建筑（跳过）：{", ".join(missing)}')
    if warn:
        print('警告：')
        for k, v in warn.items():
            print(f'  {k}: {v}')

    # 计数校验：源 vs 输出
    bad = []
    for bid, c in stats.items():
        src = comp_all[bid]
        src_cols = len(src.get('柱') or [])
        if c['柱'] < src_cols:  # 跨层切分只会变多，变少说明丢件
            bad.append(f'{bid}: 柱 {c["柱"]} < 源 {src_cols}')
    if bad:
        print('✗ 计数校验失败：'); [print('   ' + b) for b in bad]
        raise SystemExit(1)
    print('✓ 计数校验通过（柱跨层切分后数量 ≥ 源数量）')

    if args.dry_run:
        print('（--dry-run：未写盘）')
        return
    dst = Path(args.out)
    bak = dst.with_suffix(dst.suffix + '.bak')
    shutil.copy2(dst, bak)
    dst.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'已写回 {dst}（备份 {bak.name}）')


def _near_poly(x, y, poly, margin):
    """点到多边形边界的距离 ≤ margin 视为在边上（柱常常正好压在轮廓线上）。"""
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy
        t = 0 if L2 == 0 else max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L2))
        px, py = x1 + t * dx, y1 + t * dy
        if math.hypot(x - px, y - py) <= margin:
            return True
    return False


if __name__ == '__main__':
    main()
