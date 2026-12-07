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
from PIL import Image, ImageChops, ImageFilter

ROOT = os.path.dirname(os.path.abspath(__file__))
# 基线集选择：REG_BASELINE 为空 → baseline/（本机 SwiftShader 1280×720）；
# 设为 mac → baseline-mac/（Mac 原件 2560×1440）；任意后缀名同理（baseline-<name>）
BASE_SUFFIX = os.environ.get('REG_BASELINE', '').strip()
BASE = os.path.join(ROOT, 'baseline' + ('-' + BASE_SUFFIX if BASE_SUFFIX else ''))
# 采集产物目录：REG_ARTIFACTS 优先，缺省 regression/tmp（与 shot_server.py 口径一致）
ART = os.environ.get('REG_ARTIFACTS') or os.path.join(ROOT, 'tmp')
THRESH = 0.1  # 差异像素占比阈值（%）
# 采样噪声容差：SwiftShader 多线程光栅化会让抗锯齿边缘每次差一点点。
# 仅当分类器判为「采样/边缘」（差异集中在轮廓、幅度小）且占比不超过此值时，记 OK(噪声) 不算失败。
# 超过 0.5% 说明不是噪声，照常 FAIL —— 阈值宁严勿松。
NOISE_CAP = 0.5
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

def classify(cur, ref, pct):
    """把一次差异归类，减少人工目检：返回 (标签, 提示, 指标dict)。
    只用 PIL，不引 numpy（保持零额外依赖）。"""
    diff = ImageChops.difference(cur, ref).convert('L')
    hist = diff.histogram()
    total = cur.size[0] * cur.size[1]
    changed = total - sum(hist[:9])                     # 任一通道差 > 8 视为变化（与 pct 同口径）
    if changed <= 0:
        return ('无差异', '', {})
    amp = sum(i * c for i, c in enumerate(hist) if i > 8) / changed   # 变化像素的平均幅度
    # 宽掩膜（>2）：用于识别"整幅都在轻微变"的光照/色调变化——它往往低于 >8 的判定掩膜
    wide = 100.0 * sum(hist[3:]) / total
    mask = diff.point(lambda v: 255 if v > 8 else 0)
    # 边缘比对：参考图的强轮廓处若发生小幅变化，多半是采样/抗锯齿
    edges = ref.convert('L').filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 12 else 0)
    inter = ImageChops.multiply(mask, edges).histogram()
    edge_ratio = (inter[255] / changed) if len(inter) > 255 else 0.0
    m = {'changed': pct, 'wide': round(wide, 1), 'amp': round(amp, 1), 'edge': round(edge_ratio, 2)}
    # 光照/色管：必须「几乎整幅都变」（用 pct 而非宽掩膜——后面加了地面纹理后，
    # 1px 平移也会让 wide 超过 45%，宽掩膜已不足以区分整幅染色与几何错位）
    if pct > 60 and amp < 40:
        return ('光照/色管', '整幅大范围轻微变化：疑似光照、色调映射或材质底色 → 可跳过目检', m)
    # 平移/抗锯齿类：变化像素几乎都落在参考图的强轮廓上（对照：真实物件增减时物件内部也会变，边缘比很低）
    if edge_ratio > 0.35 and pct < 60 and amp < 40:
        return ('采样/边缘', '变化集中在轮廓边缘：疑似抗锯齿或采样噪声 → 可忽略', m)
    if pct < 15 and amp > 40:
        return ('几何/摆件', '局部高幅度：疑似几何、摆件增减或位移 → 需目检', m)
    if pct < 15:
        return ('局部小改', '局部低幅度：疑似小件位移或参数微调 → 建议看一眼', m)
    return ('混合变更', '大面积且幅度不均：需目检', m)

def selftest():
    """分类器自证：用一张真实基线合成三类差异，验证归类是否符合预期。
    用法：python3 regression/diff.py --selftest"""
    refs = sorted(glob.glob(os.path.join(BASE, '*.png')))
    refs = [p for p in refs if not os.path.basename(p).startswith('diff-')]
    if not refs:
        print('无基线图可用于自测'); return 1
    ref = Image.open(refs[0]).convert('RGB')
    W, H = ref.size
    cases = []
    # ① 全局 +4：模拟光照/色管整体变化
    bright = Image.eval(ref, lambda v: min(255, v + 12))
    cases.append(('全局亮度+12（应判 光照/色管）', bright, '光照/色管'))
    # ② 局部高亮块（约 3% 面积）：模拟几何/摆件出现
    box = ref.copy()
    bw, bh = int(W * 0.17), int(H * 0.17)
    box.paste(Image.new('RGB', (bw, bh), (255, 255, 255)), (int(W * 0.4), int(H * 0.4)))
    cases.append(('局部白块 3%（应判 几何/摆件）', box, '几何/摆件'))
    # ③ 整体平移 1px：模拟采样/抗锯齿
    shift = Image.new('RGB', (W, H))
    shift.paste(ref.crop((1, 0, W, H)), (0, 0))
    cases.append(('整体平移 1px（应判 采样/边缘）', shift, '采样/边缘'))
    ok = 0
    for label, img, expect in cases:
        d = ImageChops.difference(img, ref).convert('L')
        h = d.histogram()
        pct = round(100.0 * (sum(h[9:]) if len(h) > 9 else 0) / (W * H), 3)
        tag, hint, m = classify(img, ref, pct)
        good = (tag == expect)
        ok += 1 if good else 0
        print(f'  {"✅" if good else "❌"} {label} → 实测 {tag}（差异 {pct}% 幅度 {m.get("amp")} 边缘比 {m.get("edge")}）')
        if not good:
            print(f'     提示：{hint}')
    print(f'自测 {ok}/{len(cases)} 通过')
    return 0 if ok == len(cases) else 1

if '--selftest' in args:
    sys.exit(selftest())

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
        rows.append((name, 'BASELINE', 0.0, ''))
        continue
    ref = Image.open(ref_p).convert('RGB')
    if cur.size != ref.size:
        rows.append((name, f'尺寸不符 {cur.size}≠{ref.size}（基线来自另一台机器？用 REG_BASELINE=<后缀> 选对基线集）', 100.0, '')); fail = True; continue
    diff = ImageChops.difference(cur, ref)
    # 差异像素占比（任一通道差 > 8 计为差异）
    mask = diff.convert('L').point(lambda x: 255 if x > 8 else 0)
    h = mask.histogram()
    pct = 100.0 * (h[255] if len(h) > 255 else 0) / (cur.size[0] * cur.size[1])
    tag = ''
    amp = 0.0
    if pct > THRESH:
        tag, _hint, _m = classify(cur, ref, round(pct, 3))
        amp = _m.get('amp', 0.0)
    noise = pct > THRESH and pct <= NOISE_CAP and amp < 40   # 幅度+占比都小 → 抗锯齿采样噪声
    if pct > THRESH and not noise:
        fail = True
        ImageChops.screen(ref, Image.merge('RGB', (mask,) * 3)).save(os.path.join(BASE, 'diff-' + name + '.png'))
    if pct <= THRESH:
        rows.append((name, 'OK', round(pct, 3), tag))
    elif noise:
        rows.append((name, 'OK(噪声)', round(pct, 3), tag))
    else:
        rows.append((name, 'CHANGED', round(pct, 3), tag))

w = max(len(r[0]) for r in rows)
print(f'{"shot".ljust(w)}  状态'.ljust(w + 8) + '差异率%   分类')
for n, st, pct, tag in rows:
    print(f'{n.ljust(w)}  {st.ljust(8)}{str(pct).ljust(9)}{tag}')
print('阈值 %.3f%% → %s' % (THRESH, 'FAIL' if fail else 'PASS'))
sys.exit(1 if fail else 0)
