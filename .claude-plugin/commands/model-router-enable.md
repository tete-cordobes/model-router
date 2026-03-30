# `/model-router enable <provider>`

Enables a provider and makes its models available in the `/model` picker.

## Usage

```
/model-router enable <provider-name>
```

## Arguments

- `provider-name`: The name of the provider to enable (e.g. `minimax`, `glm`, `mimo`)

## What it does

1. Reads `~/.config/model-router/config.json`
2. Sets `"enabled": true` for the specified provider
3. Writes the updated config back
4. Restarts the proxy so the new models are picked up
5. Confirms the provider is now active

## Examples

```
/model-router enable minimax
/model-router enable glm
/model-router enable mimo
```

## Error cases

- Unknown provider name → shows list of available providers
- Provider already enabled → confirms and exits
- Config file missing → creates from defaults first, then enables

## After enabling

Once enabled, the models from that provider will appear in `/model` picker on the next prompt you send (the `UserPromptSubmit` hook syncs models automatically).
