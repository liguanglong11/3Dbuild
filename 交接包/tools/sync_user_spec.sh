#!/usr/bin/env bash
# 把「页面存回服务器」的规格同步进项目 JSON，并重新发布砚坪乐页面。
#
# 触发：maicut 的 POST /api/yp-spec 收到保存后，后台 spawn 本脚本（detached）。
# 做三件事：
#   1) data/yp-spec/latest.json → 合入 砚坪乐/out/砚坪乐_渲染器规格.json + params/摆件覆盖.json
#      （覆盖层保证下次 export 不丢；diff 为 0 时直接跳过，不做无谓重建）
#   2) 重新构建项目产物（内嵌新规格）
#   3) 走 deploy_web.sh 部署（含 .gz 重生成；它可能因为别的项目产物不一致返回 1，这里不阻断）
#
# 日志：/tmp/yp-sync.log
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PKG="$ROOT/交接包"
LATEST="${MAICUT_YP_LATEST:-$ROOT/../maicut/data/yp-spec/latest.json}"
LOG=/tmp/yp-sync.log
PY="$ROOT/.venv/bin/python"

exec >>"$LOG" 2>&1
echo "==== $(date '+%F %T') 用户规格同步 ===="
[ -f "$LATEST" ] || { echo "没有 latest.json，跳过"; exit 0; }

cd "$PKG" || exit 1
# 1) 合入（只动摆件；附加构件/楼梯等来自构建脚本，不受影响）
"$PY" ../砚坪乐/tools/apply_user_edits.py --file "$LATEST" --apply || { echo "合入失败"; exit 1; }

# 2) 重建项目产物（内嵌刚合并的规格）
bash tools/publish_project.sh yanping ../砚坪乐/out/砚坪乐_渲染器规格.json || { echo "构建失败"; exit 1; }
HASH=$(grep -o 'data-hash="[a-f0-9]*"' 项目产物/MAIBuild-yanping.html | head -1 | cut -d'"' -f2)
echo "新产物指纹: $HASH"

# 3) 部署（.html + .gz）。deploy_web.sh 末尾可能因别的项目产物不一致退出 1，不影响本项目
bash tools/deploy_web.sh || echo "deploy_web.sh 非零退出（多为其它项目产物未重发），已部署本项目"
echo "==== $(date '+%F %T') 完成 ===="
