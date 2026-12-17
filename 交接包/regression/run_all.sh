#!/usr/bin/env bash
# 全回归一键跑：引擎 13 层重应用 → 重建单文件渲染器 → 主套件 15 机位像素对比 → orient_matrix 双闸门
# 用法：bash regression/run_all.sh [--skip-apply] [--save-baseline] [--fast]
#       REG_BASELINE=mac bash regression/run_all.sh   # 用 Mac 2560×1440 基线集比对
#   --skip-apply      跳过引擎重应用（只改了渲染器/朝向表时用）
#   --save-baseline   把本轮采集存档为新基线（确认差异是预期变更后用；主套件与 orient 套件同时生效）
#   --fast            快闸门：引擎重应用 → 重建 → orient 数值闸门（headless，约 40s）
#   --paste           全量模式改回「人工粘贴」（默认已改为 headless，一般不需要）
#   --no-orient       跳过 orient 子套件（迭代期快速跑主套件用）
#                     只验「朝向表/引擎/构建」没坏，不验像素；提交前随手跑，真基线仍走全量的像素套件。
# 中段需人工配合：脚本提示后，在渲染器页面内粘贴对应采集 JS（regression/capture.js → regression/orient_matrix/capture_orient.js），
#   脚本自动轮询 <产物目录> 产物（.raw 原始字节 + .b64 文本信标）并继续；180s 超时则该相位标记 TIMEOUT；
#   页面内采集报错会先收到 __caperror.b64 信标，脚本打印报错详情并提前结束该相位（标记 FAIL(2)）。
# 关键前提：采集期间渲染器页签必须在面板中可见且系统不休眠——隐藏页签的画布背面会被 Chromium 回收，
#   表现为首帧正常、后续帧全黑（采集器检测到会报「采集全黑」）。脚本已自动 caffeinate 600s 防休眠；
#   若你在远程/合盖环境跑，请先把渲染器页签切到面板前台。
# 前置：渲染器页签已打开（http://localhost:8937/MAIBuild.html）且相位①前载入的是正式 JSON。
# 退出码：0=全部 PASS；1=任一相位 FAIL/TIMEOUT（引擎/重建失败直接中断）。
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
SKIP_APPLY=0
SAVE_BASE=""
FAST=0
PASTE=0; NO_ORIENT=0
for a in "$@"; do
  case "$a" in
    --paste) PASTE=1 ;;
    --no-orient) NO_ORIENT=1 ;;
  esac
done
for a in "$@"; do
  case "$a" in
    --skip-apply) SKIP_APPLY=1 ;;
    --save-baseline) SAVE_BASE="--save-baseline" ;;
    --fast) FAST=1 ;;
  esac
done

# ---- 基线集：REG_BASELINE 为空 = baseline/（本机 SwiftShader 1280×720）；
#      REG_BASELINE=mac = baseline-mac/（Mac 原件 2560×1440）。像素比对必须与采集机器同源 ----
export REG_BASELINE="${REG_BASELINE:-}"
echo "基线集: regression/baseline${REG_BASELINE:+-$REG_BASELINE}"

# ---- 采集产物目录：默认 regression/tmp（不用共享 /tmp——多会话并发会互删产物、串数据） ----
export REG_ARTIFACTS="${REG_ARTIFACTS:-$ROOT/regression/tmp}"
mkdir -p "$REG_ARTIFACTS"
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$ROOT/../.pw-browsers}"

# ---- 防休眠：采集窗口约 2-3 分钟，防 App Nap 冻结渲染进程（caffeinate -u 模拟用户活动） ----
( nohup caffeinate -u -t 600 >/dev/null 2>&1 & disown ) 2>/dev/null || true

# ---- 风格映射（canonical，源自待办 P2~P5 全量应用史 + P13 侘寂；换风格改这里） ----
# B1 全 4 层 = chinese-garden，C 2 层 = wabi-sabi，F = prairie（首陈设），其余 7 层 = minimal，共 14 层
# 注意：--floor 是 0 起楼层序（0=一层），本表已换算
LAYERS=("A:0:minimal" "A:1:minimal" "B:0:minimal" "B:1:minimal" "B:2:minimal" "B:3:minimal" \
        "C:0:wabi-sabi" "C:1:wabi-sabi" "D:0:minimal" "F:0:prairie" \
        "B1:0:chinese-garden" "B1:1:chinese-garden" "B1:2:chinese-garden" "B1:3:chinese-garden")

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

# ---- ① 引擎重应用（幂等，先清旧 eng- 再写回） ----
if [ $SKIP_APPLY -eq 0 ]; then
  say "① 引擎重应用 ${#LAYERS[@]} 层"
  : > regression/last_apply.log
  for L in "${LAYERS[@]}"; do
    B=${L%%:*}; REST=${L#*:}; F=${REST%%:*}; S=${REST#*:}
    printf '  %-4s %s层  %-15s ... ' "$B" "$((F + 1))" "$S"
    if node furnish_engine.mjs 维纳乐园_园区规格.json furnish_rules.json \
         --building "$B" --floor "$F" --style "$S" --apply >> regression/last_apply.log 2>&1; then
      echo OK
    else
      echo "FAIL（详见 regression/last_apply.log）"; exit 1
    fi
  done
  WARNS=$(grep -ci "warn\|告警\|重叠" regression/last_apply.log || true)
  echo "  告警行数：${WARNS}（非零不阻断，但应人工确认是否预期）"
else
  say "① 引擎重应用：跳过（--skip-apply）"
fi

# ---- ② 重建单文件渲染器 ----
say "② 重建单文件渲染器（公版，--spec=none）"
# 回归验的是「公版渲染器」，不能内嵌任何项目规格（默认值会带砚坪乐，见 ③.34 断言）
if ! node viewer/build.mjs --spec=none; then echo "构建 FAIL"; exit 1; fi

# ---- ③ 服务自检 ----
say "③ 本地服务自检"
# 8937 静态服务（工作区根）；8938 截图接收（regression/shot_server.py，勿用 /tmp 副本——macOS 会清理 /tmp）
# 端口探活：用 bash /dev/tcp（不依赖 lsof，Linux/macOS 通用；原来 lsof 在容器里不存在会误判未启动）
port_up() { (exec 3<>/dev/tcp/127.0.0.1/"$1") 2>/dev/null || return 1; exec 3<&- 3>&-; return 0; }
start_srv() { # $1=端口 $2=启动命令
  if port_up "$1"; then return 0; fi
  # nohup+disown：服务脱离 run_all.sh 进程组，脚本被中断/超时不连坐
  ( nohup $2 >/dev/null 2>&1 & disown ) 2>/dev/null || { nohup $2 >/dev/null 2>&1 & }
  sleep 1.5
  port_up "$1"
}
for PORT in 8937 8938; do
  if [ $PORT = 8937 ]; then CMD="python3 -m http.server 8937"; else CMD="python3 regression/shot_server.py"; fi
  if ! start_srv $PORT "$CMD"; then
    echo "  端口 $PORT 拉起失败（重试一次）"
    sleep 2
    start_srv $PORT "$CMD" || { echo "  端口 $PORT 无法启动，中止（请先手动排查）"; exit 1; }
  fi
done
curl -sf -o /dev/null "http://localhost:8937/regression/shots.json" || { echo "  8937 上 regression/shots.json 不可达，中止"; exit 1; }
echo "  8937/8938 就绪"

# ---- ③.5 快闸门（--fast）：headless orient 数值闸门，108 件朝向，无需人工粘贴 ----
if [ $FAST -eq 1 ]; then
  say "③.3 朝向表一致性（FRONT ↔ 素材注册表，不一致直接修）"
  node tools/check_orientation.mjs || true
  if ! node tools/check_orientation.mjs --check; then
    echo "  → 快闸门 FAIL：朝向表仍不一致（自动修复未生效）"
    exit 1
  fi
  say "③.34 产物角色断言（公版无内嵌规格 / 项目产物内嵌且指纹正确）"
  if ! node regression/check_embedded_spec.mjs; then
    echo "  → 快闸门 FAIL：产物默认模型不对（像素比对抓不到这类问题）"
    exit 1
  fi
  say "③.345 规格落地检查（JSON 有、渲染器/清单不消费的字段；未登记即 FAIL）"
  if ! node tools/spec_coverage.mjs 维纳乐园_园区规格.json --strict; then
    echo "  → 快闸门 FAIL：有字段进了 JSON 但没被渲染器/清单消费（登记到 docs/coverage_allowlist.json 或补消费）"
    exit 1
  fi
  say "③.348 规格健壮性冒烟（残缺规格不得白屏/抛错）"
  if ! node regression/check_spec_robustness.mjs; then
    echo "  → 快闸门 FAIL：残缺规格导致构建异常（公版承诺能打开任意项目 JSON）"
    exit 1
  fi
  say "③.35 diff 分类器自测（全局/局部/采样三类能否正确归类）"
  if ! python3 regression/diff.py --selftest; then
    echo "  → 快闸门 FAIL：diff 分类器判错（会造成误跳过目检）"
    exit 1
  fi
  say "③.4 托管契约自测（手工件不得被引擎改动）"
  if ! node tools/test_ownership.mjs; then
    echo "  → 快闸门 FAIL：托管契约被破坏（引擎改动了 托管=手工 的件）"
    exit 1
  fi
  say "③.5 orient 数值闸门（headless，替代人工粘贴；只验朝向不验像素）"
  rm -f "$REG_ARTIFACTS"/orient-thetas.* "$REG_ARTIFACTS"/*.raw "$REG_ARTIFACTS"/*.b64
  export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$ROOT/../.pw-browsers}"
  if node regression/headless/orient_numeric.mjs; then
    if python3 regression/orient_matrix/check.py; then
      echo "  → 快闸门 PASS（引擎/构建/朝向表未退化；像素套件未跑，提交前仍建议全量一轮）"
      exit 0
    fi
    echo "  → 快闸门 FAIL：朝向数值不符（若为预期改动，按全量流程 FAIL→目检→--save-baseline）"
    exit 1
  fi
  echo "  → 快闸门无法运行：headless 驱动失败（检查 playwright 浏览器），可行时改用全量模式"
  exit 1
fi

# ---- 产物轮询 ----
# 返回码：0=产物到齐；1=超时；2=页面采集报错（__caperror.b64 信标，含详情）
wait_artifacts() { # $1=期望产物总数（.raw+.b64）  $2=超时秒
  local want=$1 limit=$2 n=0 c c2
  while [ $n -lt $limit ]; do
    if [ -f "$REG_ARTIFACTS"/__caperror.b64 ]; then
      echo "  ✗ 页面内采集报错：$(head -c 300 "$REG_ARTIFACTS"/__caperror.b64)"
      return 2
    fi
    c=$(ls "$REG_ARTIFACTS"/*.raw "$REG_ARTIFACTS"/*.b64 2>/dev/null | wc -l | tr -d ' ')
    if [ "$c" -ge "$want" ]; then
      sleep 3
      c2=$(ls "$REG_ARTIFACTS"/*.raw "$REG_ARTIFACTS"/*.b64 2>/dev/null | wc -l | tr -d ' ')
      [ "$c2" -ge "$want" ] && return 0
    fi
    sleep 2; n=$((n+2))
  done
  return 1
}

# ---- ④ 主套件：机位像素对比（默认 headless，--paste 回退人工粘贴）----
MAIN_RC=0
say "④ 主套件（正式 JSON 机位）"
rm -f "$REG_ARTIFACTS"/*.raw "$REG_ARTIFACTS"/*.b64 "$REG_ARTIFACTS"/orient-thetas.* "$REG_ARTIFACTS"/__caperror.b64
N_MAIN=$(python3 -c "import json;print(len(json.load(open('regression/shots.json'))['shots']))")
if [ $PASTE -eq 1 ]; then
  echo "  → 请在渲染器页面内粘贴 regression/capture.js 全文（约 25s），脚本自动等待产物"
  if wait_artifacts "$N_MAIN" 180; then
    python3 regression/diff.py $SAVE_BASE || MAIN_RC=$?
    [ $MAIN_RC -eq 0 ] || echo "  （主套件有差异：先目检 regression/baseline/diff-*.png 判断是预期变更还是回归）"
  else
    rc=$?
    [ $rc -eq 2 ] && MAIN_RC=2 || { echo "  TIMEOUT：未等到 $N_MAIN 个产物"; MAIN_RC=1; }
  fi
else
  export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$ROOT/../.pw-browsers}"
  echo "  → headless 采集 $N_MAIN 机位（约 60~90 分钟，无需人工粘贴）"
  if node regression/headless/driver.mjs main; then
    python3 regression/diff.py $SAVE_BASE || MAIN_RC=$?
    [ $MAIN_RC -eq 0 ] || echo "  （主套件有差异：先目检 regression/baseline/diff-*.png 判断是预期变更还是回归）"
  else
    echo "  ✗ headless 驱动失败（检查 playwright 浏览器 / 8937 / 8938）"; MAIN_RC=1
  fi
fi

# ---- ⑤ 子套件：orient_matrix 双闸门（默认 headless）----
ORIENT_RC=0
if [ $NO_ORIENT -eq 1 ]; then
  say "⑤ orient_matrix（--no-orient：跳过）"
else
  say "⑤ orient_matrix（朝向矩阵）"
  if [ $PASTE -eq 1 ]; then
    rm -f "$REG_ARTIFACTS"/*.raw "$REG_ARTIFACTS"/*.b64
    echo "  → 请在渲染器页面内粘贴 regression/orient_matrix/capture_orient.js 全文（约 30s）"
    if wait_artifacts 15 180; then
      python3 regression/orient_matrix/check.py $SAVE_BASE || ORIENT_RC=$?
    else
      rc=$?
      [ $rc -eq 2 ] && ORIENT_RC=2 || { echo "  TIMEOUT：未等到 15 个产物"; ORIENT_RC=1; }
    fi
  else
    export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$ROOT/../.pw-browsers}"
    echo "  → headless 采集朝向矩阵（108 件，约 15 分钟）"
    if node regression/headless/driver.mjs orient; then
      python3 regression/orient_matrix/check.py $SAVE_BASE || ORIENT_RC=$?
    else
      echo "  ✗ headless 朝向采集失败"; ORIENT_RC=1
    fi
  fi
fi

# ---- 汇总 ----
say "汇总"
printf '  主套件 %s 机位：%s\n' "$N_MAIN" "$([ $MAIN_RC -eq 0 ] && echo PASS || echo "FAIL($MAIN_RC)")"
printf '  orient_matrix：  %s\n' "$([ $ORIENT_RC -eq 0 ] && echo PASS || echo "FAIL($ORIENT_RC)")"
if [ $MAIN_RC -eq 0 ] && [ $ORIENT_RC -eq 0 ]; then
  echo "  → 全部 PASS"; exit 0
else
  echo "  → 存在 FAIL，按上方指引目检后再决定是否 --save-baseline / 修码"; exit 1
fi
