#!/usr/bin/env python3
"""回归对比：<产物目录>/<name>.<宽>x<高>.raw（新采集，gl.readPixels 原始 RGBA 字节）vs regression/baseline/<name>.png
兼容旧格式 <产物目录>/<name>.b64（dataURL）。raw 为 bottom-up，解码后垂直翻转。
产物目录 = 环境变量 REG_ARTIFACTS，缺省 regression/tmp（不再用共享 /tmp，避免多会话互删）。
用法：python3 regression/diff.py [--thresh 0.1] [--save-baseline]
  --save-baseline：把当前采集存档为基线（首次建基线用；写入当前选中的基线集）
环境变量：REG_BASELINE=<后缀> 选基线集（空=baseline/ 本机；mac=baseline-mac/ Mac 原件）
退出码：任一镜头差异率 > thresh 时为 1（CI/流水线友好）
"""
import base64, glob, io, os, re, sys
from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.abspath(__file__))
# 基线集选择：REG_BASELINE 为空 → baseline/（本机 SwiftShader 1280×720）；
# 设为 mac → baseline-mac/（Mac 原件 2560×1440）；任意后缀名同理（baseline-<name>）
BASE_SUFFIX = os.environ.get('REG_BASELINE', '').strip()
BASE = os.path.join(ROOT, 'baseline' + ('-' + BASE_SUFFIX if BASE_SUFFIX else ''))
# 采集产物目录：REG_ARTIFACTS 优先，缺省 regression/tmp（与 shot_server.py 口径一致）
ART = os.environ.get('REG_ARTIFACTS') or os.path.join(ROOT, 'tmp')
THRESH = 0.1  # 差异像素占比阈值（%）
args = sys.argv[1:]
if '--thresh' in args:
    THRESH = float(args[args.index('--thresh') + 1])
save_base = '--save-baseline' in args
os.makedirs(BASE, exist_ok=True)

def load_any(path):
    """raw（文件名含 WxH）→ RGB 图（已翻转）；b64（旧）→ dataURL 解码"""
    name = os.path.basename(path)
    m = re.match(r'^(.+)\.(\d+)x(\d+)\.raw$', name)
    if m:
        w, h = int(m.group(2)), int(m.group(3))
        raw = open(path, 'rb').read()
        if len(raw) != w * h * 4:
            raise ValueError(f'{name}: 原始字节数 {len(raw)} ≠ {w}×{h}×4')
        return Image.frombytes('RGBA', (w, h), raw).convert('RGB').transpose(Image.FLIP_TOP_BOTTOM)
    return Image.open(io.BytesIO(base64.b64decode(open(path).read().split(',', 1)[1]))).convert('RGB')

print(f'基线集: {os.path.relpath(BASE, ROOT)}')
caps = sorted(glob.glob(os.path.join(ART, '*.raw')) + glob.glob(os.path.join(ART, '*.b64')))
# 排除信标（__caperror 等）与 orient 子套件产物（om-*/cu-*/orient-thetas）：后者由 check.py 自己消费，
# 混进主套件会被当成「无基线图」静默写入 baseline/，污染下一轮对比。
caps = [p for p in caps
        if not os.path.basename(p).startswith(('__', 'om-', 'cu-', 'orient-thetas'))]
if not caps:
    sys.exit('无采集文件：先跑 capture.js')

rows, fail = [], False
for path in caps:
    name = re.sub(r'\.\d+x\d+\.raw$', '', os.path.basename(path))[:-4] if path.endswith('.b64') else re.sub(r'\.\d+x\d+\.raw$', '', os.path.basename(path))
    cur = load_any(path)
    ref_p = os.path.join(BASE, name + '.png')
    if save_base or not os.path.exists(ref_p):
        cur.save(ref_p)
        rows.append((name, 'BASELINE', 0.0))
        continue
    ref = Image.open(ref_p).convert('RGB')
    if cur.size != ref.size:
        rows.append((name, f'尺寸不符 {cur.size}≠{ref.size}（基线来自另一台机器？用 REG_BASELINE=<后缀> 选对基线集）', 100.0)); fail = True; continue
    diff = ImageChops.difference(cur, ref)
    # 差异像素占比（任一通道差 > 8 计为差异）
    mask = diff.convert('L').point(lambda x: 255 if x > 8 else 0)
    h = mask.histogram()
    pct = 100.0 * (h[255] if len(h) > 255 else 0) / (cur.size[0] * cur.size[1])
    if pct > THRESH:
        fail = True
        ImageChops.screen(ref, Image.merge('RGB', (mask,) * 3)).save(os.path.join(BASE, 'diff-' + name + '.png'))
    rows.append((name, 'OK' if pct <= THRESH else 'CHANGED', round(pct, 3)))

w = max(len(r[0]) for r in rows)
print(f'{"shot".ljust(w)}  状态'.ljust(w + 8) + '差异率%')
for n, st, pct in rows:
    print(f'{n.ljust(w)}  {st.ljust(8)}{pct}')
print('阈值 %.3f%% → %s' % (THRESH, 'FAIL' if fail else 'PASS'))
sys.exit(1 if fail else 0)
