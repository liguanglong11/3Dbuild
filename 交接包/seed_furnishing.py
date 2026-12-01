#!/usr/bin/env python3
"""第二轮陈设种子：C 栋全楼 6 房间 + 2 走廊按功能布置 KayKit 系参数化摆件（幂等：已有标记 id 则跳过）。"""
import json

PATH = '维纳乐园_园区规格.json'
d = json.load(open(PATH))
c = d['园区']['建筑']['C']

MARK = 'seed2-'  # 本轮种子 id 前缀，幂等判断依据

def P(pid, name, typ, x, y, z, rot=0, params=None):
    r = {'id': pid, '名称': name, '类型': typ, '位置': [round(x, 2), round(y, 2), round(z, 2)], '旋转': rot}
    if params:
        r['参数'] = params
    return r

# 已有则跳过（幂等）
existing = set()
for f in c['楼层']:
    existing.update(p['id'] for p in f.get('摆件', []))
    for r in f['房间']:
        existing.update(p['id'] for p in r.get('摆件', []))
if any(i.startswith(MARK) for i in existing):
    print('第二轮陈设种子已存在，跳过（幂等）')
    raise SystemExit

f1, f2 = c['楼层'][0], c['楼层'][1]
z1, z2 = f1['底标高_m'], f2['底标高_m']  # 0.45 / 3.55

# ---------- C 一层 · 房间1 = 会议室（已有会议桌+4椅） ----------
r11 = f1['房间'][0]
r11_list = r11.setdefault('摆件', [])
r11_list += [
    P('seed2-r11-cab', '茶水柜01', '橱柜', -10.0, 59.3, z1, 180),                 # 北墙茶水柜
    P('seed2-r11-flamp1', '落地灯01', '落地灯', -14.0, 56.95, z1, 0),             # 西南角
    P('seed2-r11-flamp2', '落地灯02', '落地灯', 8.0, 56.95, z1, 0),              # 东南角
    P('seed2-r11-photo', '相框01', '相框', -10.0, 59.3, round(z1 + 0.9, 2), 180),  # 茶水柜台面
    P('seed2-r11-cactus', '仙人掌盆栽01', '仙人掌盆栽', 20.0, 56.95, z1, 0),      # 门口绿植
]

# ---------- C 一层 · 房间2 = 卧室/休息区（已有床×2/床头柜/沙发/垃圾桶） ----------
r12 = f1['房间'][2]
r12_list = r12.setdefault('摆件', [])
r12_list += [
    P('seed2-r12-rug', '地毯01', '地毯', -13.0, 63.3, z1, 0),                     # 沙发前地毯
    P('seed2-r12-ctable', '茶几01', '茶几', -13.0, 63.3, z1, 0),
    P('seed2-r12-tlamp', '台灯01', '台灯', -21.0, 63.9, round(z1 + 0.55, 2), 0),   # 床头柜上
    P('seed2-r12-pic', '挂画01', '挂画', -8.0, 65.58, round(z1 + 1.4, 2), -90),    # 北墙（沙发上方）
    P('seed2-r12-stool', '凳子01', '凳子', -11.0, 62.3, z1, 0),
]

# ---------- C 一层 · 走廊 = 大堂过道（楼层级已有接待台/吊灯） ----------
cor1 = f1['房间'][1]
cor1_list = cor1.setdefault('摆件', [])
cor1_list += [
    P('seed2-c1-pic1', '挂画02', '挂画', -20.0, 61.32, round(z1 + 1.4, 2), -90),  # 北墙
    P('seed2-c1-pic2', '挂画03', '挂画', 8.0, 59.78, round(z1 + 1.4, 2), 90),     # 南墙
    P('seed2-c1-cactus', '仙人掌盆栽02', '仙人掌盆栽', 23.0, 60.55, z1, 0),
    P('seed2-c1-bin', '垃圾桶03', '垃圾桶', -28.0, 60.55, z1, 0),
]

# ---------- C 二层 · 房间1 = 办公室 ----------
r21 = f2['房间'][0]
r21_list = r21.setdefault('摆件', [])
r21_list += [
    P('seed2-r21-desk', '办公桌01', '桌子', -3.0, 58.0, z2, 0, {'长_m': 1.4, '宽_m': 0.8, '高_m': 0.75}),
    P('seed2-r21-chair', '办公椅01', '椅子', -3.0, 57.3, z2, 90),
    P('seed2-r21-tlamp', '台灯02', '台灯', -3.45, 58.2, round(z2 + 0.75, 2), 0),   # 桌面上
    P('seed2-r21-cab', '文件柜01', '橱柜', -6.5, 59.3, z2, 180),
    P('seed2-r21-flamp', '落地灯03', '落地灯', 2.0, 56.95, z2, 0),
]

# ---------- C 二层 · 房间2 = 茶歇区 ----------
r22 = f2['房间'][2]
r22_list = r22.setdefault('摆件', [])
r22_list += [
    P('seed2-r22-rug', '地毯02', '地毯', -8.0, 63.2, z2, 0),
    P('seed2-r22-sofa', '沙发02', '沙发', -8.0, 64.0, z2, 180, {'长度_m': 1.8}),
    P('seed2-r22-ctable', '茶几02', '茶几', -8.0, 62.9, z2, 0),
    P('seed2-r22-flamp', '落地灯04', '落地灯', -5.2, 65.3, z2, 180),
    P('seed2-r22-pic', '挂画04', '挂画', -2.0, 65.58, round(z2 + 1.4, 2), -90),
    P('seed2-r22-cactus', '仙人掌盆栽03', '仙人掌盆栽', 3.0, 62.0, z2, 0),
]

# ---------- C 二层 · 走廊 ----------
cor2 = f2['房间'][1]
cor2_list = cor2.setdefault('摆件', [])
cor2_list += [
    P('seed2-c2-pic1', '挂画05', '挂画', -15.0, 61.32, round(z2 + 1.4, 2), -90),
    P('seed2-c2-pic2', '挂画06', '挂画', 10.0, 59.78, round(z2 + 1.4, 2), 90),
    P('seed2-c2-cactus', '仙人掌盆栽04', '仙人掌盆栽', 22.0, 60.55, z2, 0),
    P('seed2-c2-bin', '垃圾桶04', '垃圾桶', -26.0, 60.55, z2, 0),
]

json.dump(d, open(PATH, 'w'), ensure_ascii=False, indent=1)
n = sum(1 for f in c['楼层'] for r in f['房间'] for p in r['摆件'] if p['id'].startswith(MARK))
print(f'已写入 {n} 个陈设种子（C 栋全楼）')
