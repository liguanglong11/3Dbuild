#!/usr/bin/env bash
# 项目交付发布：把一个项目规格内嵌进渲染器，产出独立单文件产物 + 可直接打开的链接。
# 用法：bash tools/publish_project.sh <项目键(ASCII)> <规格 JSON 路径>
#   例：bash tools/publish_project.sh vena    维纳乐园_园区规格.json
#       bash tools/publish_project.sh yanping ../砚坪乐/out/砚坪乐_渲染器规格.json
# 产物：项目产物/MAIBuild-<项目键>.html（ASCII 文件名，避免代理链上中文名被二次编码 404）
set -euo pipefail
cd "$(dirname "$0")/.."
KEY="${1:?用法: publish_project.sh <项目键> <规格 JSON>}"
SPEC="${2:?用法: publish_project.sh <项目键> <规格 JSON>}"
[ -f "$SPEC" ] || { echo "规格不存在：$SPEC"; exit 1; }
# 项目键必须是 ASCII：中文名走 URL 会被中间层二次编码
case "$KEY" in *[!A-Za-z0-9_-]*) echo "项目键必须是 ASCII（字母/数字/下划线/连字符）：$KEY"; exit 1 ;; esac
OUT="项目产物/MAIBuild-$KEY.html"
mkdir -p 项目产物
node viewer/build.mjs --spec="$SPEC" --out="$OUT" >/dev/null
NAME=$(python3 -c "import json,sys;print((json.load(open(sys.argv[1])).get('文件说明') or {}).get('名称','(无名)'))" "$SPEC")
SIZE=$(wc -c < "$OUT" | tr -d " ")
HASH=$(grep -o 'data-hash="[a-f0-9]*"' "$OUT" | head -1 | cut -d'"' -f2)
PORT="${PORT:-8099}"

# 预压缩：公网/隧道下裸传 6~10MB 太慢，serve_public.py 会直接发 .gz（约 1/6 体积）
mkdir -p 发布 && cp "$OUT" 发布/ && gzip -9 -kf "发布/$(basename "$OUT")" 2>/dev/null || true
echo "已生成：${OUT}（${SIZE} B）"
echo "  项目：$NAME"
echo "  规格：${SPEC}（指纹 ${HASH}）"
ENC=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$OUT")
echo "  链接（本机）：http://127.0.0.1:$PORT/$ENC"
echo "  产物路径：$(pwd)/$OUT"
