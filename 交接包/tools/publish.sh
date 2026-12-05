#!/usr/bin/env bash
# 发布：构建 MAIBuild.html（ASCII 文件名，避免中文名在代理链上被二次编码 404）+ 数据副本 park-data.json
set -euo pipefail
cd "$(dirname "$0")/.."
node viewer/build.mjs
cp 维纳乐园_园区规格.json park-data.json
echo "已发布：MAIBuild.html（$(stat -c%s MAIBuild.html) B）/ park-data.json"
