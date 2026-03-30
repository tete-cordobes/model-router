# `/model-router restart`

Restarts the model-router proxy.

## Usage

```
/model-router restart
```

## What it does

1. Kills the current proxy process (via PID file)
2. Starts a fresh proxy instance
3. Waits for the proxy to be ready (health check)
4. Re-injects all models into the Claude Code picker
5. Reports status

## When to use

- After editing `~/.config/model-router/config.json` manually
- After adding/removing providers or models
- If the proxy is not responding correctly
- After a crash

## Example output

```
/model-router restart
──────────────────────────────────────────────
Stopping proxy (PID: 12345)... ✓ stopped
Starting proxy... ✓ started
Waiting for health check... ✓ ready
Proxy uptime: 0s
3 models active (MiniMax)
──────────────────────────────────────────────
✓ Restart complete
```
