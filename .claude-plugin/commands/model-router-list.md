# `/model-router list`

Lists all models available from all configured providers.

## What it does

Reads `~/.config/model-router/config.json` and prints all models grouped by provider, with their:
- Model ID (value)
- Display label
- Provider name
- Enabled/disabled status

## Output example

```
model-router list
──────────────────────────────────────────────
GLM (Zhipu AI)  — ✗ disabled
  • glm-4-plus           (GLM 4 Plus)
  • glm-4-flash          (GLM 4 Flash)
  • glm-4-long           (GLM 4 Long Context)
──────────────────────────────────────────────
MiniMax         — ✓ enabled
  • MiniMax-M2.7          (MiniMax M2.7)
  • MiniMax-M2.7-highspeed (MiniMax M2.7 Highspeed)
  • MiniMax-M2.5          (MiniMax M2.5 Code)
  • MiniMax-M2.5-highspeed (MiniMax M2.5 Highspeed)
──────────────────────────────────────────────
Mimo (Xiaomi)   — ✗ disabled
  • mimo-pro-vision       (Mimo Pro Vision)
  • mimo-pro              (Mimo Pro)
──────────────────────────────────────────────
```

## How to run

```
/model-router list
```
