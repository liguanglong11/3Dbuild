#!/usr/bin/env bash
# 发布（P71）：构建 + 刷新 ASCII 命名的副本（中文名在部分代理下会被二次编码而 404）
set -euo pipefail
cd "$(dirname "$0")/.."
node viewer/build.mjs
cp 维纳乐园_离线渲染器.html park-v70.html
cp 维纳乐园_园区规格.json park-data.json
echo "已发布：park-v70.html / park-data.json（$(stat -c%s park-v70.html) B）"
