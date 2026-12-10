#!/usr/bin/env bash
# 回归用的两个本地服务（8937 静态 / 8938 截图接收）——手动跑 driver.mjs 时先执行它。
# 幂等：已经在跑就直接返回，不会重复启动。
set -euo pipefail
cd "$(dirname "$0")/.."

port_up() { (exec 3<>/dev/tcp/127.0.0.1/"$1") 2>/dev/null || return 1; exec 3<&- 3>&-; return 0; }
start_srv() { # $1=端口 $2=启动命令
  port_up "$1" && { echo "  ✓ $1 已在运行"; return 0; }
  ( nohup $2 >/tmp/srv-$1.log 2>&1 & disown ) 2>/dev/null || nohup $2 >/tmp/srv-$1.log 2>&1 &
  for _ in 1 2 3 4 5 6; do sleep 0.5; port_up "$1" && { echo "  ✓ $1 已启动"; return 0; }; done
  echo "  ✗ $1 启动失败（日志 /tmp/srv-$1.log）"; return 1
}

start_srv 8937 "python3 -m http.server 8937" || exit 1
start_srv 8938 "python3 regression/shot_server.py" || exit 1
curl -sf -o /dev/null "http://localhost:8937/regression/shots.json" || { echo "  8937 上 shots.json 不可达"; exit 1; }
echo "  8937/8938 就绪"
