#!/usr/bin/env python3
"""生成朝向矩阵测试件 fixture：27 类型 × 4 朝向 = 108 件，注入删空建筑/摆件后的园区。
行列布局（世界系判定读图依据）：
  列 x = -44 + 3i（i=0..26），列序见 COLS；行 spec-y：N=22.5 / E=19.5 / W=16.5 / S=13.5（世界 z 取负）。
  旋转按 P5 修正后的 FRONT_ROT 黄金表写入：+X 正面件 N90/E0/W180/S-90；+Z 正面件 N180/E90/W-90/S0；对称件恒 0。
  挂画 z=1.4、壁灯 z=2.0（绝对标高），其余 0。
用法：python3 regression/orient_matrix/build_matrix.py  （重新生成 matrix.json；matrix.json 已随套件存档，正式 JSON 结构变更时才需重跑）
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(ROOT, '维纳乐园_园区规格.json')
OUT = os.path.join(HERE, 'matrix.json')

COLS = ['路灯', '树', '灌木丛', '长椅', '小汽车', '垃圾桶', '花坛', '桌子', '椅子', '床', '沙发',
        '吊灯', '接待台', '橱柜', '落地灯', '台灯', '凳子', '茶几', '地毯', '相框', '挂画',
        '仙人掌盆栽', '书架', '电视柜', '边几', '吧椅', '壁灯']
FRONT_X = {'路灯', '挂画', '壁灯'}                                            # GEN_FRONT '+X'
FRONT_Z = {'长椅', '椅子', '床', '沙发', '橱柜', '相框', '书架', '电视柜', '吧椅'}  # GEN_FRONT '+Z'
#          行:  (spec_y, +X 件 rot, +Z 件 rot)
ROWS = [('N', 22.5, 90, 180),
        ('E', 19.5, 0, 90),
        ('W', 16.5, 180, -90),
        ('S', 13.5, -90, 0)]

def main():
    spec = json.load(open(SRC, encoding='utf-8'))
    park = spec['园区']
    park['建筑'] = {}
    park['摆件'] = []
    props = []
    for ci, t in enumerate(COLS):
        x = -44 + 3 * ci
        for rname, y, rx, rz in ROWS:
            if t in FRONT_X:
                rot = rx
            elif t in FRONT_Z:
                rot = rz
            else:
                rot = 0
            z = 1.4 if t == '挂画' else (2.0 if t == '壁灯' else 0)
            props.append({'id': f'om-{t}-{rname}', '名称': f'矩阵{t}{rname}',
                          '类型': t, '位置': [x, y, z], '旋转': rot})
    park['摆件'] = props
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(spec, f, ensure_ascii=False, indent=1)
    print(f'matrix.json  written: {len(props)} 件（{len(COLS)} 类型 × {len(ROWS)} 朝向）')

if __name__ == '__main__':
    main()
