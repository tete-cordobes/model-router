# Modelos — model-router

## Modelos incluidos por defecto

### GLM (Zhipu AI)
**Endpoint:** `https://open.bigmodel.cn/api/paas/v4`
**Formato:** Anthropic (nativo)
**Auth:** `x-api-key` header

| Modelo | Label | Notas |
|--------|-------|-------|
| `glm-4-plus` | GLM 4 Plus | Modelo más capaz de la familia GLM-4 |
| `glm-4-flash` | GLM 4 Flash | Más rápido, menor coste |
| `glm-4-long` | GLM 4 Long Context | Contexto largo (128K+) |

**Cómo activar:**
```json
"glm": {
  "enabled": true,
  "format": "anthropic",
  "host": "open.bigmodel.cn",
  "basePath": "/api/paas/v4",
  "modelPrefix": ["glm-"],
  "models": [...]
}
```

### MiniMax
**Endpoint:** `https://api.minimax.io/anthropic`
**Formato:** Anthropic (nativo)
**Auth:** `x-api-key` header

| Modelo | Label | Notas |
|--------|-------|-------|
| `MiniMax-M2.7` | MiniMax M2.7 | Modelo principal, bueno para código |
| `MiniMax-M2.7-highspeed` | MiniMax M2.7 Highspeed | Variante más rápida |
| `MiniMax-M2.5` | MiniMax M2.5 (Code) | Enfocado a código |
| `MiniMax-M2.5-highspeed` | MiniMax M2.5 Highspeed | Código rápido |

**Cómo activar:**
```json
"minimax": {
  "enabled": true,
  "format": "anthropic",
  "host": "api.minimax.io",
  "basePath": "/anthropic",
  "modelPrefix": ["MiniMax-"],
  "models": [...]
}
```

### Xiaomi Mimo
**Endpoint:** `https://api.xiaomi.com/v1`
**Formato:** OpenAI (requiere traducción)
**Auth:** Bearer token

| Modelo | Label | Notas |
|--------|-------|-------|
| `mimo-pro-vision` | Mimo Pro Vision | Con soporte visual |
| `mimo-pro` | Mimo Pro | Modelo principal |

**Cómo activar:**
```json
"mimo": {
  "enabled": true,
  "format": "openai",
  "host": "api.xiaomi.com",
  "basePath": "/v1",
  "modelPrefix": ["mimo-"],
  "models": [...]
}
```

## Cómo añadir un nuevo modelo a un provider existente

### Paso 1: Añadir al array `models`

Edita `~/.config/model-router/config.json`:

```json
"minimax": {
  "enabled": true,
  "models": [
    { "value": "MiniMax-M2.7", "label": "MiniMax M2.7", "provider": "MiniMax" },
    { "value": "MiniMax-Nuevo", "label": "MiniMax Nuevo", "provider": "MiniMax" }
  ]
}
```

### Paso 2: Asegurarse de que el prefijo coincide

El `modelPrefix` debe cubrir el nombre del nuevo modelo:

```json
"modelPrefix": ["MiniMax-"]
// Si el modelo es "MiniMax-Nuevo", funciona porque empieza por "MiniMax-"
```

### Paso 3: Reiniciar el proxy

```bash
# Matar el proxy actual
kill $(cat ~/.config/model-router/proxy.pid)

# Claude Code lo reiniciará automáticamente en el siguiente SessionStart
```

## Cómo añadir un nuevo provider

### Paso 1: Determinar el formato del provider

Pregunta clave: **¿El provider habla Anthropic o OpenAI?**

- **Anthropic**: Soporta el endpoint `/v1/messages` con el formato de Claude
  - Headers: `x-api-key` o `anthropic-version`
  - No necesita traducción

- **OpenAI**: Solo acepta formato OpenAI (`/v1/chat/completions`)
  - Header: `Authorization: Bearer <key>`
  - Necesita traducción (ya la tienes hecha en `openai-translate.mjs`)

### Paso 2: Añadir provider en config

Edita `~/.config/model-router/config.json`:

```json
"nuevo-provider": {
  "enabled": true,
  "format": "anthropic",
  "host": "api.nuevoprovider.com",
  "basePath": "/v1",
  "modelPrefix": ["nuevo-"],
  "models": [
    { "value": "nuevo-modelo-1", "label": "Nuevo Modelo 1", "provider": "Nuevo Provider" },
    { "value": "nuevo-modelo-2", "label": "Nuevo Modelo 2", "provider": "Nuevo Provider" }
  ]
}
```

### Paso 3: Añadir la API key

Opción A — Variable de entorno:
```bash
export MODEL_ROUTER_NUEVO_PROVIDER_KEY="tu-api-key"
```

Opción B — Fichero `keys.json`:
```json
{
  "nuevo-provider": "tu-api-key"
}
```

### Paso 4: Configurar el prefijo correctamente

El `modelPrefix` debe cubrir todos los modelos:

```json
"modelPrefix": ["nuevo-", "nuevo-v2-"]
```

Si el provider usa modelos tipo `nuevoprovider:modelo-1`, usa:
```json
"modelPrefix": ["nuevoprovider:"]
```

## Providers populares para añadir

### DeepSeek
```json
"deepseek": {
  "enabled": false,
  "format": "openai",
  "host": "api.deepseek.com",
  "basePath": "/v1",
  "modelPrefix": ["deepseek-"],
  "models": [
    { "value": "deepseek-chat", "label": "DeepSeek Chat", "provider": "DeepSeek" },
    { "value": "deepseek-coder", "label": "DeepSeek Coder", "provider": "DeepSeek" }
  ]
}
```

### Qwen (Alibaba)
```json
"qwen": {
  "enabled": false,
  "format": "openai",
  "host": "dashscope.aliyuncs.com",
  "basePath": "/compatible-mode/v1",
  "modelPrefix": ["qwen-"],
  "models": [
    { "value": "qwen-turbo", "label": "Qwen Turbo", "provider": "Alibaba" },
    { "value": "qwen-plus", "label": "Qwen Plus", "provider": "Alibaba" }
  ]
}
```

### Groq
```json
"groq": {
  "enabled": false,
  "format": "openai",
  "host": "api.groq.com",
  "basePath": "/openai/v1",
  "modelPrefix": ["groq-"],
  "models": [
    { "value": "groq-llama-3.1-70b-versatile", "label": "Llama 3.1 70B", "provider": "Groq" },
    { "value": "groq-mixtral-8x7b-32768", "label": "Mixtral 8x7B", "provider": "Groq" }
  ]
}
```

### Mistral
```json
"mistral": {
  "enabled": false,
  "format": "openai",
  "host": "api.mistral.ai",
  "basePath": "/v1",
  "modelPrefix": ["mistral-", "mistral-small-latest", "mistral-large-latest"],
  "models": [
    { "value": "mistral-large-latest", "label": "Mistral Large", "provider": "Mistral AI" }
  ]
}
```

## Usar un modelo desde Claude Code

1. Asegúrate de que el provider está `enabled: true`
2. Añade tu API key en `keys.json` o como variable de entorno
3. Reinicia la sesión de Claude Code (o espera al próximo SessionStart)
4. Escribe `/model` y busca tu modelo por nombre o provider
5. Selecciona el modelo — todo funciona igual que con Claude

## Notas sobre streaming

**Todos los modelos soportan streaming**, incluyendo los que usan formato OpenAI. La traducción SSE está implementada en `proxy/lib/openai-translate.mjs`:

- OpenAI streaming delta → Anthropic `content_block_delta`
- `usage` (completion_tokens) se extrae del último evento
- `message_stop` se envía al final correctamente
