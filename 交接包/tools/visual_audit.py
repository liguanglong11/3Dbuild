#!/usr/bin/env python3
"""视觉写实化验收指标（P72）：把"画面像不像真实世界"变成 6 个可复测的数。

用法：
  python3 tools/visual_audit.py                      # 默认量 regression/baseline
  python3 tools/visual_audit.py <目录或图片...>       # 量指定目录/文件
  python3 tools/visual_audit.py --json <路径>        # 机读输出

指标（全部只用 PIL，无 numpy）：
  动态范围  p95 − p5       真实照片约 200–230
  微对比    |L − 高斯模糊(L,2)| 的均值   照片约 4–8
  p99      第 99 百分位亮度  有镜面高光时应 ≥235
  顶部 std 画面顶部 12% 条带的亮度标准差（天空/天棚是否纯色）当前 0.00
  纯色占比 量化到 64 色后前 3 个色阶占画面的比例
  死黑/过曝 亮度 <2 或 >253 的像素占比

验收线（本方案）：动态范围 ≥195 · 微对比 ≥3.5 · p99 ≥235 · 顶部 std ≥8 · 纯色 ≤38% · clip ≤2%
"""
import sys, os, json, glob
from PIL import Image, ImageFilter

THRESH = {'动态范围': 195, '微对比': 3.5, 'p99': 235, '顶部std': 8.0, '纯色占比': 38.0, 'clip%': 2.0}

def metrics(path):
    im = Image.open(path).convert('RGB')
    g = im.convert('L')
    px = sorted(g.getdata())
    n = len(px)
    q = lambda p: px[min(n - 1, int(n * p))]
    blur = g.filter(ImageFilter.GaussianBlur(2))
    micro = sum(abs(a - b) for a, b in zip(g.getdata(), blur.getdata())) / n
    w, h = im.size
    top = g.crop((0, 0, w, max(1, int(h * 0.12))))
    tp = list(top.getdata()); tm = sum(tp) / len(tp)
    tstd = (sum((v - tm) ** 2 for v in tp) / len(tp)) ** 0.5
    qz = im.resize((320, 180)).quantize(colors=64)
    hist = qz.histogram()
    flat = 100.0 * sum(sorted(hist, reverse=True)[:3]) / (320 * 180)
    clip = 100.0 * sum(1 for v in px if v < 2 or v > 253) / n
    return {
        '动态范围': round(q(0.95) - q(0.05), 1), '微对比': round(micro, 2), 'p99': q(0.99),
        '顶部std': round(tstd, 2), '纯色占比': round(flat, 1), 'clip%': round(clip, 2),
        'p5': q(0.05), 'p50': q(0.50), 'p95': q(0.95),
    }

def collect(args):
    paths = []
    for a in args:
        if os.path.isdir(a):
            paths += sorted(glob.glob(os.path.join(a, '*.png')))
        elif os.path.isfile(a):
            paths.append(a)
    return [p for p in paths if not os.path.basename(p).startswith('diff-')]

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    as_json = '--json' in sys.argv
    paths = collect(args or [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'regression', 'baseline')])
    if not paths:
        sys.exit('没有找到图片')
    rows = [(os.path.basename(p)[:-4], metrics(p)) for p in paths]
    if as_json:
        print(json.dumps(dict(rows), ensure_ascii=False, indent=1)); return
    cols = ['动态范围', '微对比', 'p99', '顶部std', '纯色占比', 'clip%']
    w = max(len(r[0]) for r in rows) + 2
    print(''.ljust(w) + ''.join(c.rjust(10) for c in cols) + '   判定')
    for name, m in rows:
        bad = [c for c in cols if (m[c] < THRESH[c]) if c != '纯色占比' and c != 'clip%']
        bad += [c for c in ('纯色占比', 'clip%') if m[c] > THRESH[c]]
        print(name.ljust(w) + ''.join(str(m[c]).rjust(10) for c in cols) + ('   ✗ ' + ','.join(bad) if bad else '   ✓'))
    print('\n验收线: ' + ' · '.join(f'{k}{"≤" if k in ("纯色占比", "clip%") else "≥"}{v}' for k, v in THRESH.items()))

if __name__ == '__main__':
    main()
