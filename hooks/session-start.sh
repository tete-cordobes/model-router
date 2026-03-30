#!/bin/bash
# model-router: Start proxy on session start + inject models into picker.
set -euo pipefail

CONFIG_DIR="$HOME/.config/model-router"
CONFIG_FILE="$CONFIG_DIR/config.json"
PID_FILE="$CONFIG_DIR/proxy.pid"
LOG_FILE="$CONFIG_DIR/proxy.log"
PLUGIN_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# ── Ensure config exists ─────────────────────────────────────────────
if [[ ! -f "$CONFIG_FILE" ]]; then
  mkdir -p "$CONFIG_DIR"
  cp "$PLUGIN_ROOT/config/defaults.json" "$CONFIG_FILE"
  echo '[model-router] Created default config. Run /model-router-setup to configure providers.'
  exit 0
fi

# ── Read port from config ────────────────────────────────────────────
PORT=$(python3 -c "import json; print(json.load(open('$CONFIG_FILE')).get('port', 3456))" 2>/dev/null || echo 3456)

# ── Check if proxy is already running ────────────────────────────────
if [[ -f "$PID_FILE" ]]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    # Proxy already running, just inject models
    bash "$PLUGIN_ROOT/hooks/inject-models.sh"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

# ── Start proxy ──────────────────────────────────────────────────────
nohup node "$PLUGIN_ROOT/proxy/server.mjs" >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"

# Wait for proxy to be ready (max 3s)
for i in 1 2 3; do
  if curl -sf "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# ── Inject models into picker ────────────────────────────────────────
bash "$PLUGIN_ROOT/hooks/inject-models.sh"
