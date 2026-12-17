#!/usr/bin/env bash
# 公版渲染器发布：MAIBuild.html = 纯渲染器 + 园区 JSON 资源，**不内嵌任何项目规格**。
# 打开是欢迎页，可拖入/打开任意项目 JSON；能力更新都落在这一份产物上。
# 具体项目的交付见 tools/publish_project.sh（内嵌该项目 JSON 的独立产物 + 链接）。
set -euo pipefail
cd "$(dirname "$0")/.."
node viewer/build.mjs --spec=none
cp 维纳乐园_园区规格.json park-data.json
mkdir -p 发布 && cp MAIBuild.html 发布/ && gzip -9 -kf 发布/MAIBuild.html

# 预压缩：公网/隧道下裸传太慢
gzip -9 -kf MAIBuild.html
echo "已发布公版：MAIBuild.html（$(wc -c < MAIBuild.html | tr -d " ") B，未内嵌项目规格）/ park-data.json"
