#!/usr/bin/env bash
# 招呼语助手(resume-greeter) Linux 线上部署与重启脚本
#
# 常规更新上线(拉代码 + 更新依赖 + 子路径构建前端 + 重启后端 + 健康检查):
#   ./deploy.sh
#
# 常用参数:
#   --restart-only    仅重启后端(不拉代码、不装依赖、不构建前端)
#   --skip-pull       跳过 git pull
#   --skip-frontend   跳过前端构建(适合服务器未装 Node,本地 build:subpath 上传 dist 的场景)
#   --skip-pip        跳过后端 pip 依赖检查
#   --force-pip       强制重装 requirements.txt
#   --root-path       前端按根路径 / 构建(默认按子路径 /resume-greeter/ 构建)
#   -h, --help        查看帮助
#
# 环境变量可覆盖默认值:
#   BRANCH=main HOST=127.0.0.1 PORT=8000 VITE_BASE=/resume-greeter/ ./deploy.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend"
FRONTEND_DIR="$SCRIPT_DIR/frontend"
VENV_DIR="$BACKEND_DIR/.venv"
PID_FILE="$BACKEND_DIR/greeter.pid"
LOG_FILE="$BACKEND_DIR/greeter.log"

BRANCH="${BRANCH:-main}"
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-8000}"
VITE_BASE="${VITE_BASE:-/resume-greeter/}"

SKIP_PULL=0
SKIP_FRONTEND=0
SKIP_PIP=0
FORCE_PIP=0

usage() {
  sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --restart-only)
      SKIP_PULL=1
      SKIP_FRONTEND=1
      SKIP_PIP=1
      ;;
    --skip-pull)
      SKIP_PULL=1
      ;;
    --skip-frontend)
      SKIP_FRONTEND=1
      ;;
    --skip-pip)
      SKIP_PIP=1
      ;;
    --force-pip)
      FORCE_PIP=1
      ;;
    --root-path)
      VITE_BASE="/"
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      usage
      exit 1
      ;;
  esac
  shift
done

# 规范化 VITE_BASE,确保以 / 开头和结尾
if [[ "$VITE_BASE" != /* ]]; then
  VITE_BASE="/$VITE_BASE"
fi
if [[ "$VITE_BASE" != */ ]]; then
  VITE_BASE="${VITE_BASE}/"
fi

log() {
  printf '\n[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

die() {
  printf '[ERROR] %s\n' "$*" >&2
  exit 1
}

file_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    md5sum "$1" | awk '{print $1}'
  fi
}

# ---------- 1. 拉取最新代码 ----------
if [[ "$SKIP_PULL" -eq 0 ]]; then
  log "1/5 拉取最新代码 (origin/$BRANCH)"
  cd "$SCRIPT_DIR"
  git fetch origin "$BRANCH"
  git pull --ff-only origin "$BRANCH"
else
  log "1/5 跳过 git pull"
fi

# ---------- 2. 后端虚拟环境与依赖 ----------
if [[ ! -x "$VENV_DIR/bin/uvicorn" ]]; then
  log "未检测到虚拟环境,正在初始化 $VENV_DIR"
  python3 -m venv "$VENV_DIR"
  FORCE_PIP=1
fi

if [[ "$SKIP_PIP" -eq 0 ]]; then
  REQ_FILE="$BACKEND_DIR/requirements.txt"
  REQ_HASH_FILE="$VENV_DIR/.requirements.sha256"
  CUR_HASH="$(file_sha256 "$REQ_FILE")"
  OLD_HASH=""
  if [[ -f "$REQ_HASH_FILE" ]]; then
    OLD_HASH="$(cat "$REQ_HASH_FILE" || true)"
  fi

  if [[ "$FORCE_PIP" -eq 1 || "$CUR_HASH" != "$OLD_HASH" ]]; then
    log "2/5 安装/更新后端依赖"
    "$VENV_DIR/bin/pip" install -r "$REQ_FILE"
    printf '%s\n' "$CUR_HASH" > "$REQ_HASH_FILE"
  else
    log "2/5 requirements.txt 未变化,跳过 pip install"
  fi
else
  log "2/5 跳过后端依赖检查"
fi

# 检查 .env 提醒
if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  warn "未找到 $BACKEND_DIR/.env,请确认 GLM_API_KEY / JWT_SECRET 已通过环境变量配置"
fi

# ---------- 3. 构建或校验前端产物 ----------
DIST_INDEX="$FRONTEND_DIR/dist/index.html"

if [[ "$SKIP_FRONTEND" -eq 0 ]]; then
  if command -v npm >/dev/null 2>&1; then
    log "3/5 构建前端 (VITE_BASE=$VITE_BASE)"
    cd "$FRONTEND_DIR"
    LOCK_FILE="$FRONTEND_DIR/package-lock.json"
    LOCK_HASH_FILE="$FRONTEND_DIR/node_modules/.package-lock.sha256"
    NEED_NPM_INSTALL=0
    if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
      NEED_NPM_INSTALL=1
    elif [[ -f "$LOCK_FILE" ]]; then
      CUR_LOCK="$(file_sha256 "$LOCK_FILE")"
      OLD_LOCK=""
      if [[ -f "$LOCK_HASH_FILE" ]]; then
        OLD_LOCK="$(cat "$LOCK_HASH_FILE" || true)"
      fi
      if [[ "$CUR_LOCK" != "$OLD_LOCK" ]]; then
        NEED_NPM_INSTALL=1
      fi
    fi

    if [[ "$NEED_NPM_INSTALL" -eq 1 ]]; then
      npm ci --no-fund --no-audit || npm install --no-fund --no-audit
      if [[ -f "$LOCK_FILE" && -d "$FRONTEND_DIR/node_modules" ]]; then
        file_sha256 "$LOCK_FILE" > "$LOCK_HASH_FILE"
      fi
    fi

    VITE_BASE="$VITE_BASE" npm run build
  else
    warn "服务器未安装 npm,跳过前端构建(请使用本地 npm run build:subpath 打包后上传 frontend/dist)"
  fi
else
  log "3/5 跳过前端构建"
fi

# 校验 dist 资源前缀,防止根路径 dist 误传子路径环境导致 404
if [[ -f "$DIST_INDEX" ]]; then
  EXPECTED_PREFIX="${VITE_BASE}assets/"
  if ! grep -q "$EXPECTED_PREFIX" "$DIST_INDEX"; then
    warn "检测到 $DIST_INDEX 中的静态资源路径不包含 '$EXPECTED_PREFIX'!"
    warn "当前 index.html 片段:"
    grep -E 'assets/' "$DIST_INDEX" >&2 || true
    warn "如果线上是子路径部署,请确认使用 npm run build:subpath 或 VITE_BASE=$VITE_BASE npm run build"
  fi
else
  warn "未找到 $DIST_INDEX,后端将以纯 API 模式运行(前端页面不可用)"
fi

# ---------- 4. 停止旧后端进程并重启 ----------
log "4/5 重启后端服务 ($HOST:$PORT)"

collect_old_pids() {
  local pids=()
  if [[ -f "$PID_FILE" ]]; then
    local file_pid
    file_pid="$(tr -d '[:space:]' < "$PID_FILE" || true)"
    if [[ -n "$file_pid" && "$file_pid" =~ ^[0-9]+$ ]] && kill -0 "$file_pid" 2>/dev/null; then
      pids+=("$file_pid")
    fi
  fi

  # 兜底:按命令行匹配之前手动 nohup 起来的 uvicorn 进程
  if command -v pgrep >/dev/null 2>&1; then
    while IFS= read -r p; do
      if [[ -n "$p" && "$p" != "$$" ]]; then
        pids+=("$p")
      fi
    done < <(pgrep -f "uvicorn[[:space:]]+app\.main:app.*--port[[:space:]]+${PORT}([[:space:]]|$)" 2>/dev/null || true)
  fi

  if [[ "${#pids[@]}" -gt 0 ]]; then
    printf '%s\n' "${pids[@]}" | sort -u
  fi
}

stop_pid() {
  local pid="$1"
  if kill "$pid" 2>/dev/null; then
    :
  elif command -v sudo >/dev/null 2>&1 && sudo kill "$pid" 2>/dev/null; then
    :
  else
    die "无法停止旧进程 PID=$pid,请检查进程权限后重试"
  fi
}

force_stop_pid() {
  local pid="$1"
  kill -9 "$pid" 2>/dev/null || (command -v sudo >/dev/null 2>&1 && sudo kill -9 "$pid" 2>/dev/null) || true
}

OLD_PIDS="$(collect_old_pids)"
if [[ -n "$OLD_PIDS" ]]; then
  echo "停止旧进程: $(echo "$OLD_PIDS" | tr '\n' ' ')"
  while IFS= read -r pid; do
    if [[ -n "$pid" ]]; then
      stop_pid "$pid"
    fi
  done <<< "$OLD_PIDS"

  # 等待最多 10 秒优雅退出
  for _ in $(seq 1 20); do
    STILL_ALIVE=0
    while IFS= read -r pid; do
      if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
        STILL_ALIVE=1
      fi
    done <<< "$OLD_PIDS"
    if [[ "$STILL_ALIVE" -eq 0 ]]; then
      break
    fi
    sleep 0.5
  done

  # 仍未退出则强杀
  while IFS= read -r pid; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      warn "进程 $pid 未及时退出,强制终止"
      force_stop_pid "$pid"
    fi
  done <<< "$OLD_PIDS"
else
  echo "未发现运行中的旧 uvicorn 进程"
fi

# 检查数据目录与日志权限(避免之前 sudo 跑过导致当前普通用户无法写 SQLite 或日志)
DB_FILE="$BACKEND_DIR/app/data/app.db"
if [[ ( -f "$DB_FILE" && ! -w "$DB_FILE" ) || ( -f "$LOG_FILE" && ! -w "$LOG_FILE" ) ]]; then
  die "检测到数据文件或日志当前用户不可写(可能之前用 sudo 启动过)。请先执行一次:
  sudo chown -R \$(whoami):\$(whoami) $BACKEND_DIR/app/data $LOG_FILE
然后再运行 ./deploy.sh"
fi

# 日志过大(>20MB)自动做一次轮转备份
if [[ -f "$LOG_FILE" ]]; then
  LOG_SIZE="$(wc -c < "$LOG_FILE" 2>/dev/null || echo 0)"
  if [[ "$LOG_SIZE" -gt 20971520 ]]; then
    mv -f "$LOG_FILE" "${LOG_FILE}.old"
  fi
fi

cd "$BACKEND_DIR"
printf '\n========== [%s] deploy restart (host=%s port=%s base=%s) ==========\n' \
  "$(date '+%Y-%m-%d %H:%M:%S')" "$HOST" "$PORT" "$VITE_BASE" >> "$LOG_FILE"

nohup "$VENV_DIR/bin/uvicorn" app.main:app --host "$HOST" --port "$PORT" >> "$LOG_FILE" 2>&1 < /dev/null &
NEW_PID=$!
echo "$NEW_PID" > "$PID_FILE"
echo "已启动新进程 PID=$NEW_PID,日志文件: $LOG_FILE"

# ---------- 5. 健康检查 ----------
log "5/5 等待服务就绪 (/api/health)"
HEALTH_URL="http://${HOST}:${PORT}/api/health"
READY=0

for _ in $(seq 1 40); do
  if ! kill -0 "$NEW_PID" 2>/dev/null; then
    warn "后端进程(PID=$NEW_PID)已提前退出!最近日志如下:"
    tail -n 40 "$LOG_FILE" >&2 || true
    exit 1
  fi

  if command -v curl >/dev/null 2>&1; then
    if curl -fsS --noproxy '*' "$HEALTH_URL" >/dev/null 2>&1; then
      READY=1
      break
    fi
  else
    if "$VENV_DIR/bin/python" -c "import urllib.request; urllib.request.urlopen('$HEALTH_URL', timeout=2)" >/dev/null 2>&1; then
      READY=1
      break
    fi
  fi
  sleep 0.5
done

if [[ "$READY" -ne 1 ]]; then
  warn "等待 20 秒仍未通过健康检查 ($HEALTH_URL),最近日志如下:"
  tail -n 40 "$LOG_FILE" >&2 || true
  exit 1
fi

echo ""
echo "部署完成! 服务运行正常 (PID=$NEW_PID, http://${HOST}:${PORT})"
echo "查看实时日志: tail -f $LOG_FILE"
echo "仅重启后端:   $SCRIPT_DIR/deploy.sh --restart-only"
