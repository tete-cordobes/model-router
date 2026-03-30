# `/model-router add`

Interactively adds a new model to an existing provider.

## Usage

```
/model-router add
```

## What it does

Guides you through adding a new model to an existing provider. Asks for:

1. **Provider** — Which provider to add to (shows available providers)
2. **Model ID** — The model identifier as sent in API requests (e.g. `glm-4-plus`)
3. **Label** — Human-readable name for the picker (e.g. "GLM 4 Plus")
4. **Confirmation** — Shows the final JSON and asks for confirmation

## Example session

```
/model-router add
──────────────────────────────────────────────
Adding a new model to an existing provider.

Available providers: glm, minimax, mimo

Which provider? minimax

Model ID (e.g. glm-4-plus)? MiniMax-NewModel

Display label (e.g. "GLM 4 Plus")? MiniMax New Model

──────────────────────────────────────────────
Will add to minimax:
{
  "value": "MiniMax-NewModel",
  "label": "MiniMax New Model",
  "provider": "MiniMax"
}

Confirm? (yes/no) yes
✓ Model added to minimax
✓ Restart the proxy with /model-router restart
```

## After adding

Run `/model-router restart` to reload the config and pick up the new model.

For adding a completely new provider (not just a model), see `docs/MODELOS.md`.
