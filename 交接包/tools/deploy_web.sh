#!/usr/bin/env bash
# 把产物部署到现有公网入口目录（maicut/web），由 Tailscale Funnel → 8902 对外提供。
# 命名契约：公版 = MAIBuild.html（不得内嵌项目规格）；项目 = MAIBuild-<ASCII键>.html；落地页 = maibuild-index.html
# 防护：部署前先跑回归的角色断言（公版无内嵌 / 项目内嵌且指纹正确），
#       再对"已落盘的文件"复核指纹，防的是别的流程把项目构建拷成 MAIBuild.html。
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${MAICUT_WEB:-/host/dsh/apps/maicut/web}"
[ -d "$DEST" ] || { echo "部署目录不存在：$DEST"; exit 1; }

echo "① 角色断言（公版不得内嵌项目规格；项目产物必须内嵌且指纹一致）"
if ! node regression/check_embedded_spec.mjs; then
  echo "✗ 中止：产物角色不对。先跑 bash tools/publish.sh（公版）与 publish_project.sh（项目）"
  exit 1
fi

echo "② 部署"
cp 发布/MAIBuild.html          "$DEST/MAIBuild.html"
cp 发布/MAIBuild-vena.html     "$DEST/MAIBuild-vena.html"
cp 发布/MAIBuild-yanping.html  "$DEST/MAIBuild-yanping.html"
cp 发布/index.html             "$DEST/maibuild-index.html"
rm -f "$DEST/MAIBuild-public.html"   # 旧名（公版曾用），已并入 MAIBuild.html

echo "③ 落盘复核"
fail=0
if grep -q 'id="yp-spec"' "$DEST/MAIBuild.html"; then
  echo "  ✗ 已部署的 MAIBuild.html 含内嵌项目规格——公版被项目构建覆盖了"
  fail=1
else
  echo "  ✓ MAIBuild.html 是公版（无内嵌规格）"
fi
for pair in "MAIBuild-vena.html:项目产物/MAIBuild-vena.html" "MAIBuild-yanping.html:项目产物/MAIBuild-yanping.html"; do
  dst="${pair%%:*}"; src="${pair##*:}"
  if ! grep -q 'id="yp-spec"' "$DEST/$dst"; then
    echo "  ✗ $dst 没有内嵌规格（项目交付必须内嵌）"; fail=1
  elif [ "$(md5sum "$DEST/$dst" | cut -d' ' -f1)" != "$(md5sum "$src" | cut -d' ' -f1)" ]; then
    echo "  ✗ $dst 与源产物不一致（部署过程中被改过）"; fail=1
  else
    echo "  ✓ $dst"
  fi
done
[ $fail -eq 0 ] || { echo "✗ 落盘复核失败"; exit 1; }

BASE="${PUBLIC_BASE:-https://fnos-nas-1-2.tail2b10a6.ts.net}"
echo "④ 公网入口"
echo "  落地页：  $BASE/maibuild-index.html"
echo "  公版：    $BASE/MAIBuild.html"
echo "  维纳乐园：$BASE/MAIBuild-vena.html"
echo "  砚坪乐：  $BASE/MAIBuild-yanping.html"
