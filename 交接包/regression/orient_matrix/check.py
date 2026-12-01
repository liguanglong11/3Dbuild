#!/usr/bin/env python3
"""朝向矩阵回归检查（双闸门）：
  闸门① 数值：<产物目录>/orient-thetas.b64 中 108 件实例的朝向角 vs 黄金表（P5 修正值，独立于引擎代码硬编码，
              防「过表验证」循环论证）——每件的所有实例化子网格必须一致且等于期望值。
  闸门② 像素：om-*/cu-* 截图（gl.readPixels 原始 RGBA，文件名 <名>.<宽>x<高>.raw，bottom-up 需翻转）
              vs baseline/ 像素 diff（差异率 > 阈值退出 1，防生成器几何被改）。
  产物目录 = 环境变量 REG_ARTIFACTS，缺省 regression/tmp。
用法：python3 regression/orient_matrix/check.py [--thresh 0.1] [--save-baseline]
  --save-baseline：首次建基线用（确认当前行为正确时）。
退出码：任一闸门失败为 1。检查结束后清理本套件产物（防污染主套件 diff.py）。
"""
import glob, os, re, sys
from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
# 基线集选择：REG_BASELINE 为空 → baseline/（本机 1280×720）；mac → baseline-mac/（Mac 2560×1440 原件）
BASE_SUFFIX = os.environ.get('REG_BASELINE', '').strip()
BASE = os.path.join(HERE, 'baseline' + ('-' + BASE_SUFFIX if BASE_SUFFIX else ''))
# 采集产物目录：REG_ARTIFACTS 优先，缺省 regression/tmp（与 shot_server.py / diff.py 口径一致）
ART = os.environ.get('REG_ARTIFACTS') or os.path.join(os.path.dirname(HERE), 'tmp')
THRESH = 0.1
args = sys.argv[1:]
if '--thresh' in args:
    THRESH = float(args[args.index('--thresh') + 1])
save_base = '--save-baseline' in args
os.makedirs(BASE, exist_ok=True)

# ---------------- 黄金表（与 viewer.js GEN_FRONT / FRONT_ROT 修正版一致；改表必须同步改这里并重建基线） ----------------
COLS = ['路灯', '树', '灌木丛', '长椅', '小汽车', '垃圾桶', '花坛', '桌子', '椅子', '床', '沙发',
        '吊灯', '接待台', '橱柜', '落地灯', '台灯', '凳子', '茶几', '地毯', '相框', '挂画',
        '仙人掌盆栽', '书架', '电视柜', '边几', '吧椅', '壁灯']
KEYMAP = {'路灯': 'streetLamp', '树': 'tree', '灌木丛': 'bush', '长椅': 'bench', '小汽车': 'car',
          '垃圾桶': 'trashBin', '花坛': 'flowerBed', '桌子': 'table', '椅子': 'chair', '床': 'bed',
          '沙发': 'sofa', '吊灯': 'chandelier', '接待台': 'receptionDesk', '橱柜': 'cabinet',
          '落地灯': 'floorLamp', '台灯': 'tableLamp', '凳子': 'stool', '茶几': 'coffeeTable',
          '地毯': 'rug', '相框': 'photoFrame', '挂画': 'wallPicture', '仙人掌盆栽': 'cactusPot',
          '书架': 'bookshelf', '电视柜': 'tvStand', '边几': 'sideTable', '吧椅': 'barStool', '壁灯': 'wallLamp'}
FRONT_X = {'路灯', '挂画', '壁灯'}
FRONT_Z = {'长椅', '椅子', '床', '沙发', '橱柜', '相框', '书架', '电视柜', '吧椅'}
ROWS = {'N': (-22.5, 90, 180), 'E': (-19.5, 0, 90), 'W': (-16.5, 180, -90), 'S': (-13.5, -90, 0)}
#       行:  (世界z, +X件期望rot, +Z件期望rot)；对称件期望恒 0

def expect_theta(ctype, row):
    wz, rx, rz = ROWS[row]
    if ctype in FRONT_X:
        return rx
    if ctype in FRONT_Z:
        return rz
    return 0

# ---------------- 闸门①：朝向角 ----------------
theta_fail = []
n_checked = 0
theta_path = os.path.join(ART, 'orient-thetas.b64')   # 8938 接收服务统一加 .b64 后缀，内容为纯文本（非 base64）
inst = {}
if not os.path.exists(theta_path):
    theta_fail.append(f'缺 {theta_path}：先跑 capture_orient.js 或 regression/headless/orient_numeric.mjs')
else:
    inst = {}   # (key, x, z) -> set of thetas（跨子网格去重）
    for line in open(theta_path, encoding='utf-8'):
        line = line.strip()
        if not line:
            continue
        k, i, x, z, th = line.split('@')
        inst.setdefault((k, float(x), float(z)), set()).add(int(th))

    for ci, ctype in enumerate(COLS):
        x = -44 + 3 * ci
        key = KEYMAP[ctype]
        for row in ROWS:
            wz = ROWS[row][0]
            got = inst.get((key, float(x), float(wz)))
            exp = expect_theta(ctype, row)
            n_checked += 1
            if got is None:
                theta_fail.append(f'{ctype}-{row}: 实例缺失 ({key}@{x},{wz})')
            elif len(got) > 1:
                theta_fail.append(f'{ctype}-{row}: 子网格朝向不一致 {sorted(got)}')
            elif next(iter(got)) != exp:
                theta_fail.append(f'{ctype}-{row}: 期望 rot={exp} 实得 {sorted(got)}')

if theta_fail and theta_fail[0].startswith('缺 '):
    print(f'闸门① 数值：SKIP（{theta_fail[0]}）')
    theta_fail = ['闸门① 未执行：' + theta_fail[0]]
else:
    print(f'闸门① 数值：{n_checked} 件核对，{"PASS" if not theta_fail else "FAIL"}')
    for f in theta_fail:
        print('   ✗ ' + f)

# ---------------- 闸门②：像素 diff ----------------
def load_raw(path):
    """<名>.<宽>x<高>.raw：gl.readPixels 原始 RGBA 字节（bottom-up，解码后垂直翻转）"""
    name = os.path.basename(path)
    m = re.match(r'^(.+)\.(\d+)x(\d+)\.raw$', name)
    if not m:
        raise ValueError(f'{name}: 非 .raw 命名')
    w, h = int(m.group(2)), int(m.group(3))
    raw = open(path, 'rb').read()
    if len(raw) != w * h * 4:
        raise ValueError(f'{name}: 原始字节数 {len(raw)} ≠ {w}×{h}×4')
    return Image.frombytes('RGBA', (w, h), raw).convert('RGB').transpose(Image.FLIP_TOP_BOTTOM)

pix_fail = []
rows_out = []
for cap in sorted(glob.glob(os.path.join(ART, 'om-*.raw')) + glob.glob(os.path.join(ART, 'cu-*.raw'))):
    name = re.sub(r'\.\d+x\d+\.raw$', '', os.path.basename(cap))
    cur = load_raw(cap)
    ref_p = os.path.join(BASE, name + '.png')
    if save_base or not os.path.exists(ref_p):
        cur.save(ref_p)
        rows_out.append((name, 'BASELINE', 0.0))
        continue
    ref = Image.open(ref_p).convert('RGB')
    if cur.size != ref.size:
        rows_out.append((name, f'尺寸不符 {cur.size}≠{ref.size}', 100.0)); pix_fail.append(name); continue
    diff = ImageChops.difference(cur, ref)
    mask = diff.convert('L').point(lambda x: 255 if x > 8 else 0)
    h = mask.histogram()
    pct = 100.0 * (h[255] if len(h) > 255 else 0) / (cur.size[0] * cur.size[1])
    if pct > THRESH:
        pix_fail.append(name)
        ImageChops.screen(ref, Image.merge('RGB', (mask,) * 3)).save(os.path.join(BASE, 'diff-' + name + '.png'))
    rows_out.append((name, 'OK' if pct <= THRESH else 'CHANGED', round(pct, 3)))

print(f'基线集: {os.path.relpath(BASE, os.path.dirname(HERE))}')
print(f'闸门② 像素：{len(rows_out)} 张对比，{"PASS" if not pix_fail else "FAIL"}')
for n, st, pct in rows_out:
    print(f'   {n.ljust(18)} {st.ljust(9)}{pct}')

# ---------------- 清理本套件产物（raw 新格式 + 旧 b64 兜底，防污染主套件 diff.py 的 glob） ----------------
for f in (glob.glob(os.path.join(ART, 'om-*.raw')) + glob.glob(os.path.join(ART, 'cu-*.raw')) +
          glob.glob(os.path.join(ART, 'om-*.b64')) + glob.glob(os.path.join(ART, 'cu-*.b64')) + [theta_path]):
    try:
        os.remove(f)
    except OSError:
        pass

ok = not theta_fail and not pix_fail
print(f'阈值 {THRESH}% → {"PASS" if ok else "FAIL"}')
sys.exit(0 if ok else 1)
