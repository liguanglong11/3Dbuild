# -*- coding: utf-8 -*-
"""给 维纳乐园_园区规格.json 增加父子层级：园区 → 建筑 → 楼层 → 房间/走廊
每个楼层随意设计：2 个房间 + 1 个走廊（轴对齐矩形，走廊沿长边居中）。
房间矩形会自动收缩以保证角点落在建筑轮廓内。
"""
import json, copy, os

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, '维纳乐园_园区规格.json')
BAK = os.path.join(ROOT, '维纳乐园_园区规格_备份.json')

spec = json.load(open(SRC, encoding='utf-8'))
if not os.path.exists(BAK):
    json.dump(spec, open(BAK, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

CN = '零一二三四五六七八九十'
def cn_num(n):
    return CN[n] if n < 11 else str(n)

def point_in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside

def rect_ok(poly, x0, y0, x1, y1, inset=0.06):
    pts = [(x0+inset,y0+inset),(x1-inset,y0+inset),(x0+inset,y1-inset),(x1-inset,y1-inset),
           ((x0+x1)/2,(y0+y1)/2),(x0+inset,(y0+y1)/2),(x1-inset,(y0+y1)/2)]
    return all(point_in_poly(px, py, poly) for px, py in pts)

def shrink_to_fit(poly, rect, axis):
    """rect=(x0,y0,x1,y1)；axis='y' 表示优先沿 y 向外侧收缩（房间远离走廊的一侧），其次对称收缩 x。"""
    x0, y0, x1, y1 = rect
    if rect_ok(poly, x0, y0, x1, y1):
        return rect
    if axis == 'y':
        # 房间在走廊南侧：增大 y0；北侧：减小 y1。调用方用 sign 区分。
        pass
    return rect

def gen_floor_rooms(poly):
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    xmin, xmax, ymin, ymax = min(xs), max(xs), min(ys), max(ys)
    W, H = xmax - xmin, ymax - ymin
    m = 0.3          # 房间距建筑轮廓边距
    cw = 1.8         # 走廊宽
    alongX = W >= H

    def fit(rect, axis_y_first, grow_dir):
        x0, y0, x1, y1 = rect
        if rect_ok(poly, x0, y0, x1, y1):
            return rect
        # 先沿厚度方向收缩（远离走廊方向），最多收到 30%
        dim_y = (y1 - y0) if axis_y_first == 'y' else None
        if axis_y_first == 'y':
            full = y1 - y0
            for k in range(1, 25):
                d = full * 0.02 * k
                ny0, ny1 = (y0 + d, y1) if grow_dir == 'up' else (y0, y1 - d)
                if rect_ok(poly, x0, ny0, x1, ny1):
                    return (x0, ny0, x1, ny1)
            # 再对称收缩长度
            for k in range(1, 40):
                d = (x1 - x0) * 0.02 * k
                if rect_ok(poly, x0 + d, y0, x1 - d, y1):
                    return (x0 + d, y0, x1 - d, y1)
        else:
            full = x1 - x0
            for k in range(1, 25):
                d = full * 0.02 * k
                nx0, nx1 = (x0 + d, x1) if grow_dir == 'right' else (x0, x1 - d)
                if rect_ok(poly, nx0, y0, nx1, y1):
                    return (nx0, y0, nx1, y1)
            for k in range(1, 40):
                d = (y1 - y0) * 0.02 * k
                if rect_ok(poly, x0, y0 + d, x1, y1 - d):
                    return (x0, y0 + d, x1, y1 - d)
        return rect  # 放弃，兜底

    rooms = []
    if alongX:
        cy = (ymin + ymax) / 2
        cor = (xmin + m, cy - cw/2, xmax - m, cy + cw/2)
        r1 = (xmin + m, ymin + m, xmax - m, cy - cw/2)   # 南
        r2 = (xmin + m, cy + cw/2, xmax - m, ymax - m)   # 北
        r1 = fit(r1, 'y', 'up')
        r2 = fit(r2, 'y', 'down')
    else:
        cx = (xmin + xmax) / 2
        cor = (cx - cw/2, ymin + m, cx + cw/2, ymax - m)
        r1 = (xmin + m, ymin + m, cx - cw/2, ymax - m)   # 西
        r2 = (cx + cw/2, ymin + m, xmax - m, ymax - m)   # 东
        r1 = fit(r1, 'x', 'right')
        r2 = fit(r2, 'x', 'left')
    for name, typ, (x0, y0, x1, y1) in [('房间1', '房间', r1), ('走廊', '走廊', cor), ('房间2', '房间', r2)]:
        rooms.append({
            '名称': name, '类型': typ,
            '定位_x_m': round(x0, 2), '定位_y_m': round(y0, 2),
            '宽_m': round(max(x1 - x0, 0.4), 2), '深_m': round(max(y1 - y0, 0.4), 2),
        })
    return rooms

def gen_floors(b):
    poly = b['轮廓多边形_m']
    base = b['墙底标高_m']
    tops = list(b.get('楼板标高_m') or [])
    n = int(b['层数'])
    floors = []
    prev = base
    for i in range(n):
        top = tops[i] if i < len(tops) else b['檐口标高_m']
        if i == n - 1:
            top = b['檐口标高_m']
        fl = {
            '名称': cn_num(i + 1) + '层',
            '底标高_m': round(prev, 2),
            '层高_m': round(top - prev, 2),
            '房间': gen_floor_rooms(poly),
        }
        floors.append(fl)
        prev = top
    return floors

# 迁移：顶层包一层「园区」
if '园区' not in spec:
    park = {'名称': '维纳乐园'}
    park['场地'] = spec.pop('场地')
    park['建筑'] = spec.pop('建筑')
    spec2 = {'文件说明': spec.get('文件说明'), '坐标系': spec.get('坐标系'),
             '全局建模规则': spec.get('全局建模规则'), '园区': park,
             '门窗': spec.get('门窗'), '材质表': spec.get('材质表'),
             '数据来源与置信度': spec.get('数据来源与置信度')}
    spec = {k: v for k, v in spec2.items() if v is not None}

for bid, b in spec['园区']['建筑'].items():
    if not b.get('楼层'):
        b['楼层'] = gen_floors(b)

# 给每个房间/走廊补「门洞」字段（幂等）
for b in spec['园区']['建筑'].values():
    for fl in b['楼层']:
        for rm in fl['房间']:
            if '门洞' not in rm:
                rm['门洞'] = {'宽_m': 0.9, '高_m': 2.05}

json.dump(spec, open(SRC, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
n_rooms = sum(len(f['房间']) for b in spec['园区']['建筑'].values() for f in b['楼层'])
n_floors = sum(len(b['楼层']) for b in spec['园区']['建筑'].values())
print(f'完成：{len(spec["园区"]["建筑"])} 栋建筑 · {n_floors} 个楼层 · {n_rooms} 个房间/走廊')
print('C 栋一层房间：')
for r in spec['园区']['建筑']['C']['楼层'][0]['房间']:
    print(' ', r)
