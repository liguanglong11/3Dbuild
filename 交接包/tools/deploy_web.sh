#!/usr/bin/env bash
# 把产物部署到现有公网入口目录（maicut/web），由 Tailscale Funnel → 8902 对外提供。
# 命名契约：公版 = MAIBuild.html（不得内嵌项目规格）；项目 = MAIBuild-<ASCII键>.html；落地页 = maibuild-index.html
# 防护：部署前先跑回归的角色断言（公版无内嵌 / 项目内嵌且指纹正确），
#       再对"已落盘的文件"复核指纹，防的是别的流程把项目构建拷成 MAIBuild.html。
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${MAICUT_WEB:-/host/dsh/apps/maicut/web}"
[ -d "$DEST" ] || { echo "部署目录不存在：$DEST"; exit 1; }

echo "① 打开速度门禁（gzip 体积预算）"
# 为什么卡体积：公网是 NAS + 220KB/s 量级，单文件每多 1MB 首次打开就多约 5 秒。
# 素材（天空/贴图）只允许在预算内加；超了先压素材，不要放上去。
BUDGET_PUBLIC_KB=3200     # 公版（无内嵌规格）
BUDGET_PROJECT_KB=5600    # 项目产物（含内嵌规格）
spin=0
for f in MAIBuild.html 项目产物/*.html; do
  [ -f "$f" ] || continue
  base=$(basename "$f")
  kb=$(( $(gzip -9 -c "$f" | wc -c) / 1024 ))
  if [ "$base" = "MAIBuild.html" ] || [ "$base" = "maibuild-index.html" ]; then
    limit=$BUDGET_PUBLIC_KB
  else
    limit=$BUDGET_PROJECT_KB
  fi
  if [ "$kb" -gt "$limit" ]; then
    echo "  ✗ $base gzip ${kb}KB > 预算 ${limit}KB —— 压缩素材或退回贴图后再部署"
    exit 1
  fi
  echo "  ✓ $base gzip ${kb}KB（预算 ${limit}KB）"
done

echo "① 角色断言（公版不得内嵌项目规格；项目产物必须内嵌且指纹一致）"
if ! node regression/check_embedded_spec.mjs; then
  echo "✗ 中止：产物角色不对。先跑 bash tools/publish.sh（公版）与 publish_project.sh（项目）"
  exit 1
fi

echo "② 部署"
cp 发布/MAIBuild.html "$DEST/MAIBuild.html"
cp 发布/index.html    "$DEST/maibuild-index.html"
cp 发布/manifest.json "$DEST/maibuild-manifest.json" 2>/dev/null || true
while IFS= read -r key; do
  [ -n "$key" ] || continue
  [ -f "发布/MAIBuild-$key.html" ] && cp "发布/MAIBuild-$key.html" "$DEST/MAIBuild-$key.html"
done < <(python3 -c "import json;[print(p['键']) for p in json.load(open('projects.json')).get('项目',[])]")
rm -f "$DEST/MAIBuild-public.html"   # 旧名（公版曾用），已并入 MAIBuild.html

# 预压缩：8902 按 Accept-Encoding 选 br / gz（br 比 gz 再小 15~20%），都不支持就发原文
for f in "$DEST"/MAIBuild.html "$DEST"/MAIBuild-*.html "$DEST"/maibuild-index.html; do
  [ -f "$f" ] || continue
  gzip -9 -c "$f" > "$f.gz"
  node -e "const z=require('zlib'),fs=require('fs');const b=z.brotliCompressSync(fs.readFileSync(process.argv[1]),{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}});fs.writeFileSync(process.argv[1]+'.br',b)" "$f"
done
if [ -d hd ]; then
  mkdir -p "$DEST/hd"
  cp hd/* "$DEST/hd/" 2>/dev/null || true
  echo "  已部署 hd/（$(ls hd | wc -l) 个文件）"
fi
# 演示园区（欢迎页按钮按需加载）：3.6MB，必须预压缩，否则公网拉不动
if [ -f 发布/park-data.json ]; then
  cp 发布/park-data.json "$DEST/park-data.json"
  gzip -9 -c "$DEST/park-data.json" > "$DEST/park-data.json.gz"
  node -e "const z=require('zlib'),fs=require('fs');const b=z.brotliCompressSync(fs.readFileSync(process.argv[1]),{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}});fs.writeFileSync(process.argv[1]+'.br',b)" "$DEST/park-data.json"
  echo "  已部署 park-data.json（gz/br）"
fi
echo "  已生成 .gz / .br"

echo "③ 落盘复核"
fail=0
if grep -q 'id="yp-spec"' "$DEST/MAIBuild.html"; then
  echo "  ✗ 已部署的 MAIBuild.html 含内嵌项目规格——公版被项目构建覆盖了"
  fail=1
else
  echo "  ✓ MAIBuild.html 是公版（无内嵌规格）"
fi
for pair in $(python3 -c "import json;[print('MAIBuild-%s.html:项目产物/MAIBuild-%s.html' % (p['键'], p['键'])) for p in json.load(open('projects.json')).get('项目',[])]"); do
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
python3 -c "
import json
for p in json.load(open('projects.json')).get('项目', []):
    print('  %-10s $BASE/MAIBuild-%s.html' % (p['名称'], p['键']))
"
