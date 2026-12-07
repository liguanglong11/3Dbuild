#!/usr/bin/env bash
# 把 发布/ 下的产物部署到现有公网入口目录（maicut/web），由 Tailscale Funnel → 8902 对外提供。
# 命名约定：公版 = MAIBuild.html；项目 = MAIBuild-<ASCII键>.html；落地页 = maibuild-index.html
# 注意：新增文件名要先加进 maicut/src/server/static.ts 的 WEB_FILES，否则 404；改白名单需重启 8902。
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${MAICUT_WEB:-/host/dsh/apps/maicut/web}"
[ -d "$DEST" ] || { echo "部署目录不存在：$DEST"; exit 1; }
cp 发布/MAIBuild.html          "$DEST/MAIBuild.html"
cp 发布/MAIBuild-vena.html     "$DEST/MAIBuild-vena.html"
cp 发布/MAIBuild-yanping.html  "$DEST/MAIBuild-yanping.html"
cp 发布/index.html             "$DEST/maibuild-index.html"
rm -f "$DEST/MAIBuild-public.html"   # 旧名（公版曾用），已并入 MAIBuild.html
echo "已部署到 $DEST"
BASE="${PUBLIC_BASE:-https://fnos-nas-1-2.tail2b10a6.ts.net}"
echo "  落地页：$BASE/maibuild-index.html"
echo "  公版：  $BASE/MAIBuild.html"
echo "  维纳乐园：$BASE/MAIBuild-vena.html"
echo "  砚坪乐：  $BASE/MAIBuild-yanping.html"
