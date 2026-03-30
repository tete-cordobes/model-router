# model-router

> Usa cualquier modelo de LLM desde Claude Code — sin cambiar nada. GLM, MiniMax, Xiaomi Mimo, DeepSeek, Qwen, y más.

## Qué es

`model-router` es un plugin de Claude Code que hace de **proxy local** entre Claude Code y cualquier provider de LLM. Cuando seleccionas un modelo en el picker de `/model`, el proxy intercepta la request y la envía al provider correcto, traduciendo el formato si es necesario.

**Sin dependencias externas.** Solo Node.js. 394 líneas de código en total.

## Modelos soportados

| Provider | Modelos | Formato |
|----------|---------|---------|
| **GLM** (Zhipu AI) | glm-4-plus, glm-4-flash, glm-4-long | Anthropic |
| **MiniMax** | MiniMax-M2.7, M2.5, highspeed | Anthropic |
| **Xiaomi Mimo** | mimo-pro, mimo-pro-vision | OpenAI |

Puedes añadir cualquier provider: DeepSeek, Qwen, Groq, Mistral, Ollama local, etc.

## Quick start

### 1. Instala el plugin

```bash
claude plugins install josegilarte/model-router
# o clona el repo y enlaza manualmente
```

### 2. Añade tus API keys

```bash
mkdir -p ~/.config/model-router

# Crea ~/.config/model-router/keys.json
cat > ~/.config/model-router/keys.json << 'EOF'
{
  "minimax": "tu-key-de-minimax",
  "glm": "tu-key-de-glm",
  "mimo": "tu-key-de-mimo"
}
EOF
```

O usa variables de entorno (más seguro):
```bash
export MODEL_ROUTER_MINIMAX_KEY="tu-key-de-minimax"
export MODEL_ROUTER_GLM_KEY="tu-key-de-glm"
```

### 3. Activa los providers

Edita `~/.config/model-router/config.json` y cambia `"enabled": false` a `"enabled": true` en los providers que quieras:

```json
"minimax": {
  "enabled": true,  // <-- cambiar a true
  ...
}
```

### 4. Listo

Inicia Claude Code. Los modelos aparecerán en `/model`.

## Cómo funciona

```
Claude Code → /model picker
              ↓ (seleccionas "MiniMax-M2.7")
         Proxy local :3456
              ↓ (routing por prefijo)
         api.minimax.io
```

- **SessionStart**: Arranca el proxy + inyecta modelos en el picker
- **UserPromptSubmit**: Sincroniza modelos (path rápido <5ms)
- **Request**: Routing por prefijo de modelo + traducción de formato si necesario

Ver [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) para detalles completos.

## Comandos

Usa `/model-router` seguido de:

| Comando | Descripción |
|---------|-------------|
| `status` | Muestra providers activos y estado del proxy |
| `list` | Lista todos los modelos disponibles |
| `enable <provider>` | Activa un provider |
| `disable <provider>` | Desactiva un provider |
| `add` | Añade un nuevo modelo paso a paso |
| `keys` | Gestiona API keys |
| `restart` | Reinicia el proxy |

## Añadir nuevos modelos

Edita `~/.config/model-router/config.json`:

```json
"providers": {
  "deepseek": {
    "enabled": true,
    "format": "openai",
    "host": "api.deepseek.com",
    "basePath": "/v1",
    "modelPrefix": ["deepseek-"],
    "models": [
      { "value": "deepseek-chat", "label": "DeepSeek Chat", "provider": "DeepSeek" }
    ]
  }
}
```

Ver [docs/MODELOS.md](docs/MODELOS.md) para guías de providers populares.

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md) — cómo funciona internamente
- [Modelos](docs/MODELOS.md) — modelos disponibles y cómo añadir más
- [API Keys](docs/API_KEYS.md) — configuración de autenticación
- [Troubleshooting](docs/TROUBLESHOOTING.md) — problemas comunes y soluciones

## Estructura

```
model-router/
├── hooks/
│   ├── session-start.sh     # Arranca proxy al iniciar sesión
│   └── inject-models.sh   # Inyecta modelos en el picker
├── proxy/
│   ├── server.mjs          # Proxy HTTP (routing + traducción)
│   └── lib/
│       └── openai-translate.mjs  # Traductor Anthropic↔OpenAI
├── config/
│   └── defaults.json       # Config por defecto
├── docs/                   # Documentación
└── .claude-plugin/
    ├── plugin.json         # Metadata del plugin
    └── commands/            # Slash commands
```

## Requirements

- Node.js 18+ (solo built-ins, sin npm)
- Claude Code
- API keys del provider que quieras usar

## Contributing

Issues y PRs bienvenidos. Si encuentras un bug con un provider, incluye:
- Provider y modelo
- Request completo (puede sanitizar la key)
- Log del proxy (`tail ~/.config/model-router/proxy.log`)
