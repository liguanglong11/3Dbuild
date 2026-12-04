#!/usr/bin/env bash
# 户外快速预览（P58）：只跑户外机位，产出可直接看的 PNG，不比对基线、不写基线。
# 用法：bash regression/preview.sh [--fast]
#   --fast  关后处理链（约 35% 更快，观感略平；仅用于看构图，不可当基线）
# 为什么单独做这个：户外机位场景大（1300+ 摆件），全量 24 机位一轮要 ~70 分钟；
#   迭代期只想看 1/2/3/01 这四个户外机位，约 6-8 分钟就够。
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
SHOTS="${PREVIEW_SHOTS:-01-park-overview,p1-plaza-eye,p2-road-eye,p3-entrance-eye,p4-road-night,p5-hill-eye}"
FAST=""
for a in "$@"; do [ "$a" = "--fast" ] && FAST=1; done

export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$ROOT/../.pw-browsers}"
export REG_ARTIFACTS="${REG_ARTIFACTS:-$ROOT/regression/tmp}"

# 服务
curl -sf -o /dev/null --max-time 2 http://localhost:8937/regression/shots.json \
  || (setsid nohup python3 -m http.server 8937 --directory "$ROOT" >/tmp/s8737.log 2>&1 < /dev/null &)
sleep 1
curl -s -o /dev/null --max-time 2 -X POST --data-binary x http://localhost:8938/__p \
  || (setsid nohup python3 "$ROOT/regression/shot_server.py" >/tmp/s8938.log 2>&1 < /dev/null &)
sleep 1

rm -f "$REG_ARTIFACTS"/*.raw "$REG_ARTIFACTS"/__p.b64
T0=$(date +%s)
echo "== 户外预览：$SHOTS${FAST:+（快速模式：关后处理）}"
[ -n "$FAST" ] && export CAP_FAST=1   # 注意：前缀式 ${VAR:+X=1} 会被 bash 当成命令名
CAP_FILTER="$SHOTS" node regression/headless/driver.mjs main || { echo "  → 采集失败"; exit 1; }
T1=$(date +%s)
echo "== 采集耗时 $((T1-T0))s，转换中…"
python3 regression/raw2png.py --out regression/preview
echo "  → PNG 在 regression/preview/（可直接打开看构图；**不要**据此存基线）"
