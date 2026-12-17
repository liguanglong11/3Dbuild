#!/usr/bin/env bash
# 全量发布：公版 + projects.json 里所有项目 → 落地页 → 落盘部署（含四道断言）。
# 新增项目只改 projects.json，不用动脚本。
set -euo pipefail
cd "$(dirname "$0")/.."

echo "① 公版（不内嵌任何项目规格）"
node viewer/build.mjs --spec=none >/dev/null
echo "   MAIBuild.html  $(wc -c < MAIBuild.html | tr -d " ") B"

echo "② 项目产物"
mkdir -p 项目产物
while IFS=$'\t' read -r KEY SPEC; do
  [ -n "$KEY" ] || continue
  if [ ! -f "$SPEC" ]; then echo "   跳过 ${KEY}：规格不存在 $SPEC"; continue; fi
  OUT="项目产物/MAIBuild-$KEY.html"
  node viewer/build.mjs --spec="$SPEC" --out="$OUT" >/dev/null
  echo "   $OUT  $(wc -c < "$OUT" | tr -d " ") B"
done < <(python3 -c "import json;c=json.load(open('projects.json'));[print(p['键']+'\t'+p['规格']) for p in c.get('项目',[])]")

echo "③ 落地页与版本清单"
node tools/gen_landing.mjs

echo "④ 同步发布目录并预压缩"
mkdir -p 发布
cp MAIBuild.html 发布/
for f in 项目产物/MAIBuild-*.html; do cp "$f" 发布/; done
cp 维纳乐园_园区规格.json park-data.json
gzip -9 -kf 发布/*.html

echo "⑤ 部署（含公版角色断言 + 落盘复核）"
bash tools/deploy_web.sh
