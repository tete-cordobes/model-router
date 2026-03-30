# `/model-router keys`

Manages API keys for model-router providers.

## Usage

```
/model-router keys list
/model-router keys set <provider> <key>
/model-router keys clear <provider>
```

## Subcommands

### `list`
Shows which providers have API keys configured (keys themselves are hidden).

```
/model-router keys list
──────────────────────────────────────────────
Providers with keys:
  • minimax ✓ (key configured)
  • glm     ✗ (no key — set with: /model-router keys set glm <key>)
  • mimo    ✗ (no key)
──────────────────────────────────────────────
Tip: Keys can also be set via environment variables:
  MODEL_ROUTER_MINIMAX_KEY
  MODEL_ROUTER_GLM_KEY
  MODEL_ROUTER_MIMO_KEY
```

### `set <provider> <key>`
Stores an API key in `~/.config/model-router/keys.json`.

```
/model-router keys set minimax sk-xxxxxxxxxxxx
✓ Key saved for minimax
```

### `clear <provider>`
Removes the API key for a provider from `keys.json`.

```
/model-router keys clear minimax
✓ Key removed for minimax
```

## Security note

Keys are stored in plain text in `~/.config/model-router/keys.json`. Make sure this file is not committed to git. Consider using environment variables instead for production use.
