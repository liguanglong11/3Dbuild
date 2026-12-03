#!/usr/bin/env python3
"""把 regression/tmp 里的 .raw（RGBA 原始帧）转成可直接看的 PNG。
用法：python3 regression/raw2png.py [--out 目录] [匹配前缀...]"""
import sys, os, re, glob
from PIL import Image

args = sys.argv[1:]
out = 'regression/preview'
if '--out' in args:
    i = args.index('--out'); out = args[i + 1]; args = args[:i] + args[i + 2:]
DIR = os.environ.get('REG_ARTIFACTS', 'regression/tmp')
files = sorted(glob.glob(os.path.join(DIR, '*.raw')))
if args:
    files = [f for f in files if any(os.path.basename(f).startswith(a) for a in args)]
if not files:
    print('没有匹配的 .raw'); sys.exit(1)
os.makedirs(out, exist_ok=True)
for f in files:
    m = re.match(r'^(.+?)\.(\d+)x(\d+)\.raw$', os.path.basename(f))
    if not m:
        continue
    name, w, h = m.group(1), int(m.group(2)), int(m.group(3))
    im = Image.frombytes('RGBA', (w, h), open(f, 'rb').read()).convert('RGB').transpose(Image.FLIP_TOP_BOTTOM)
    dst = os.path.join(out, name + '.png')
    im.save(dst)
    print(dst)
