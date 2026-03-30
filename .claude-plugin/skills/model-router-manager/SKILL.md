# model-router-manager

Manages model-router: a plugin that routes Claude Code requests to external LLM providers (GLM, MiniMax, Xiaomi Mimo, and more) through a local proxy.

## What is model-router

model-router intercepts Claude Code requests and routes them to external LLM providers based on the selected model. It translates between Anthropic and OpenAI formats as needed.

**Architecture:**
- Proxy runs at `127.0.0.1:3456`
- Config at `~/.config/model-router/config.json`
- API keys at `~/.config/model-router/keys.json`
- PID file at `~/.config/model-router/proxy.pid`
- Logs at `~/.config/model-router/proxy.log`

## How to use this skill

When the user asks about model-router or anything related to models, providers, or API keys, use the tools below to help them.

### Checking status

```bash
# Is the proxy running?
curl -s http://127.0.0.1:3456/health | python3 -m json.tool

# What models are in the picker?
cat ~/.claude.json | python3 -c "import json,sys; cache=json.load(sys.stdin).get('additionalModelOptionsCache',[]); [print(f'  • {m[\"value\"]} ({m[\"provider\"]})') for m in cache]"

# What's enabled in config?
cat ~/.config/model-router/config.json | python3 -c "import json,sys; c=json.load(sys.stdin); [(print(f'  • {k}: {\"✓ enabled\" if v[\"enabled\"] else \"✗ disabled\"} ({len(v[\"models\"])} models)') , print(f'    Models: {\", \".join(m[\"value\"] for m in v[\"models\"])}')) for k,v in c.get('providers',{}).items()]"
```

### Enabling/disabling providers

To enable a provider:
```bash
python3 -c "
import json
with open('$HOME/.config/model-router/config.json') as f:
    c = json.load(f)
c['providers']['minimax']['enabled'] = True
with open('$HOME/.config/model-router/config.json', 'w') as f:
    json.dump(c, f, indent=2)
print('minimax enabled')
"
```

Then restart the proxy:
```bash
kill $(cat ~/.config/model-router/proxy.pid 2>/dev/null) 2>/dev/null
```

### Adding a new model

To add a model to an existing provider:
```bash
python3 -c "
import json
with open('$HOME/.config/model-router/config.json') as f:
    c = json.load(f)
c['providers']['minimax']['models'].append({
    'value': 'MiniMax-NewModel',
    'label': 'MiniMax New Model',
    'provider': 'MiniMax'
})
with open('$HOME/.config/model-router/config.json', 'w') as f:
    json.dump(c, f, indent=2)
print('Model added — restart proxy to pick it up')
"
```

### Checking API keys

```bash
# Which keys are set?
cat ~/.config/model-router/keys.json 2>/dev/null || echo "No keys.json found"

# Or check env vars
env | grep MODEL_ROUTER_ | sed 's/=.*/=***/' || echo "No MODEL_ROUTER_* env vars"
```

### Restarting the proxy

```bash
kill $(cat ~/.config/model-router/proxy.pid 2>/dev/null) 2>/dev/null
# Claude Code will restart it automatically on next SessionStart
```

Or force a restart now:
```bash
cd ~/.claude/plugins/model-router && nohup node proxy/server.mjs >> ~/.config/model-router/proxy.log 2>&1 &
echo $! > ~/.config/model-router/proxy.pid
sleep 1
curl -s http://127.0.0.1:3456/health && echo "✓ Proxy ready"
```

### Debugging issues

```bash
# Check if proxy is running
ps aux | grep 'server.mjs' | grep -v grep

# Check recent logs
tail -20 ~/.config/model-router/proxy.log

# Check health
curl http://127.0.0.1:3456/health

# Verify config syntax
python3 -c "import json; json.load(open('$HOME/.config/model-router/config.json'))" && echo "✓ Config valid"
```

## Model suggestions

When the user asks which model to use, consider:

| Task | Recommended | Why |
|------|-------------|-----|
| Code generation | MiniMax-M2.5 | Code-focused model |
| Fast coding | MiniMax-M2.5-highspeed | Low latency |
| Long documents | GLM-4-Long | 128K+ context |
| General purpose | GLM-4-Plus or MiniMax-M2.7 | Best quality |
| Quick drafts | GLM-4-Flash | Fastest |

## Supported providers

| Provider | Format | Models | Notes |
|----------|--------|--------|-------|
| GLM (Zhipu AI) | Anthropic | glm-4-plus, glm-4-flash, glm-4-long | Best for long context |
| MiniMax | Anthropic | M2.7, M2.5 variants | Good for code |
| Xiaomi Mimo | OpenAI | mimo-pro, mimo-pro-vision | Vision support |

## Adding new providers

To add a provider not in the default config:

1. Determine the format: `anthropic` or `openai`
2. Find the API endpoint and auth method
3. Add to `~/.config/model-router/config.json`:

```json
"newprovider": {
  "enabled": true,
  "format": "openai",
  "host": "api.newprovider.com",
  "basePath": "/v1",
  "modelPrefix": ["new-"],
  "models": [
    { "value": "new-model", "label": "New Model", "provider": "NewProvider" }
  ]
}
```

4. Set the API key:
   ```bash
   export MODEL_ROUTER_NEWPROVIDER_KEY="your-key"
   # or: /model-router keys set newprovider your-key
   ```

5. Restart the proxy

## Key environment variables

| Variable | Purpose |
|----------|---------|
| `MODEL_ROUTER_GLM_KEY` | API key for Zhipu AI |
| `MODEL_ROUTER_MINIMAX_KEY` | API key for MiniMax |
| `MODEL_ROUTER_MIMO_KEY` | API key for Xiaomi Mimo |
| `MODEL_ROUTER_${NAME}_KEY` | API key for any provider |

Env vars take priority over `keys.json`.

## When to use model-router vs Claude models

Use model-router when:
- You want to use a specific external model you have API access to
- You're comparing model outputs across providers
- You need models with specific capabilities (long context, code focus)

Use Claude (default) when:
- You want the best general-purpose model
- You don't have API keys for external providers
- You need guaranteed uptime and quality

## Common error codes

| Code | Meaning | Fix |
|------|---------|-----|
| 401 | Invalid API key | Check key in `keys.json` or env var |
| 502 | Provider unreachable | Check internet, provider status |
| ECONNREFUSED | Proxy not running | Restart: `kill` PID + wait for SessionStart |
| ENOTFOUND | Wrong host in config | Fix `host` in config.json |
