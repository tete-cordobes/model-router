# `/model-router disable <provider>`

Disables a provider and removes its models from the `/model` picker.

## Usage

```
/model-router disable <provider-name>
```

## Arguments

- `provider-name`: The name of the provider to disable (e.g. `minimax`, `glm`, `mimo`)

## What it does

1. Reads `~/.config/model-router/config.json`
2. Sets `"enabled": false` for the specified provider
3. Writes the updated config back
4. Models from this provider will no longer appear in the `/model` picker
5. Restart is automatic on next SessionStart

## Examples

```
/model-router disable minimax
/model-router disable glm
```

## Note

The proxy does not need to be restarted after disabling — the models will simply not be routed to that provider. On the next prompt, the `UserPromptSubmit` hook will no longer inject those models into the picker.
