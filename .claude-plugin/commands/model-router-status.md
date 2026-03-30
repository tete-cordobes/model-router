# `/model-router status`

Check the current status of the model-router proxy and all providers.

## What it does

1. Checks if the proxy is running at `127.0.0.1:3456`
2. Shows enabled vs disabled providers
3. Lists all models currently injected into the Claude Code picker
4. Shows the proxy uptime and port

## Output example

```
model-router status
──────────────────────────────────────────────
Proxy:              ✓ running on :3456 (uptime: 2h 15m)
──────────────────────────────────────────────
Provider GLM:       ✗ disabled
Provider Mimo:      ✗ disabled
Provider MiniMax:   ✓ enabled (4 models)
──────────────────────────────────────────────
Active models:
  • MiniMax-M2.7          (MiniMax)
  • MiniMax-M2.7-highspeed (MiniMax)
  • MiniMax-M2.5 (Code)    (MiniMax)
  • MiniMax-M2.5-highspeed (MiniMax)
──────────────────────────────────────────────
```

## How to run

```
/model-router status
```
