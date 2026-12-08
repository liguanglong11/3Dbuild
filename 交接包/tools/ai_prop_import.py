#!/usr/bin/env python3
"""AI 造件导入：GLB → 参数化模板 → 写入规格的 摆件模板库。

为什么不是直接嵌 GLB：项目里的 tools/glb2tpl.py 把 GLB 转成 box/cyl 部件表，
一个摆件约 2~5 KB JSON（12 个模板合计 29.6 KB），单文件体积几乎不涨，且运行时零依赖。
这就是「AI 只在创作期出现，运行期仍离线」的落地方式。

用法：
  .venv/bin/python 交接包/tools/ai_prop_import.py <模型.glb> \
      --名称 原木边几 --高度 0.55 --材质 wood --模式 box --覆盖 \
      --spec 交接包/维纳乐园_园区规格.json

  # 只预览不落盘
  ... --dry-run

--覆盖：允许同名模板压过同名生成器（如把程序化的「边几」替换成 AI 版）。
        不加则仅在无同名生成器时生效。
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('--名称', required=True)
    ap.add_argument('--高度', type=float, default=0.5)
    ap.add_argument('--材质', default='ceramic')
    ap.add_argument('--模式', choices=['rev', 'box'], default='rev')
    ap.add_argument('--切片', type=int, default=14)
    ap.add_argument('--适用', default='房间')
    ap.add_argument('--覆盖', action='store_true', help='允许压过同名程序化生成器')
    ap.add_argument('--spec', default=str(HERE.parent / '维纳乐园_园区规格.json'))
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()

    glb = Path(a.glb)
    if not glb.exists():
        sys.exit(f'模型不存在：{glb}')

    # ① 转换（glb2tpl 输出模板 JSON 到 stdout）
    cmd = [sys.executable, str(HERE / 'glb2tpl.py'), str(glb), '--名称', a.名称,
           '--高度', str(a.高度), '--材质', a.材质, '--模式', a.模式, '--切片', str(a.切片), '--适用', a.适用]
    out = subprocess.run(cmd, capture_output=True, text=True)
    if out.returncode != 0:
        sys.exit('glb2tpl 失败：' + (out.stderr or '')[-400:])
    tpl = json.loads(out.stdout)
    parts = tpl.get('部件') or []
    tpl_bytes = len(json.dumps(tpl, ensure_ascii=False).encode())

    spec_path = Path(a.spec)
    if not spec_path.exists():
        sys.exit(f'规格不存在：{spec_path}（用 --spec 指定）')
    spec = json.loads(spec_path.read_text(encoding='utf-8'))
    lib = spec.setdefault('摆件模板库', {})
    before = len(json.dumps(spec, ensure_ascii=False).encode())

    if a.覆盖:
        tpl['覆盖'] = True
    lib[a.名称] = tpl
    after = len(json.dumps(spec, ensure_ascii=False).encode())

    print(f'模板：{a.名称} · 部件 {len(parts)} · {tpl_bytes} B'
          + (' · 覆盖同名生成器' if a.覆盖 else ''))
    print(f'规格体积：{before/1024:.1f} KB → {after/1024:.1f} KB（Δ {(after-before)/1024:+.1f} KB）')
    if not a.覆盖:
        print('提示：同名生成器存在时不会生效；要让 AI 版替换程序化版，加 --覆盖')

    if a.dry_run:
        print('（--dry-run：未写盘）')
        return
    bak = spec_path.with_suffix(spec_path.suffix + '.bak')
    shutil.copy2(spec_path, bak)
    spec_path.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'已写入 {spec_path}（备份 {bak.name}）')


if __name__ == '__main__':
    main()
