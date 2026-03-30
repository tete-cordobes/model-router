# Arquitectura — model-router

## Overview

`model-router` es un plugin de Claude Code que permite usar modelos de LLM chinos y cualquier provider externo desde el mismo `/model` picker de Claude Code. Sin cambios en Claude Code. Sin dependencias externas. Solo Node.js.

## Arquitectura de alto nivel

```
┌─────────────────────────────────────────────────────────────────┐
│                         Claude Code                             │
│                                                                 │
│  ┌─────────────┐    ┌──────────────┐    ┌─────────────────┐   │
│  │ /model      │───▶│ Model Picker │───▶│ POST /v1/messages│   │
│  │ (usuario)   │    │  (UI)        │    │                 │   │
│  └─────────────┘    └──────────────┘    └────────┬────────┘   │
│                                                    │             │
│  ┌──────────────────────────────────────────────┐ │             │
│  │            Lifecycle Hooks                    │ │             │
│  │                                               │ │             │
│  │  SessionStart ──▶ session-start.sh           │ │             │
│  │                      ├─▶ Inicia proxy :3456   │ │             │
│  │                      └─▶ inject-models.sh     │ │             │
│  │                                               │ │             │
│  │  UserPromptSubmit ──▶ inject-models.sh        │ │             │
│  │                      (sincroniza picker)       │ │             │
│  └───────────────────────────────────────────────┘ │             │
│                                                    │             │
│                              ┌─────────────────────┘             │
└──────────────────────────────│───────────────────────────────────┘
                               │ localhost
                               ▼
                    ┌─────────────────────┐
                    │  Proxy :3456       │
                    │  (server.mjs)      │
                    │                    │
                    │  ┌───────────────┐ │
                    │  │ findProvider()│ │
                    │  │  (routing)   │ │
                    │  └───────┬───────┘ │
                    │          │           │
                    │   ┌──────▼──────┐   │
                    │   │ format?     │   │
                    │   ├─ openai     │───┼───▶ forwardOpenAIProvider()
                    │   │             │   │     (traducción Anthropic↔OpenAI)
                    │   └─ anthropic  │───┼───▶ forwardAnthropicProvider()
                    │                   │     (passthrough con swap de key)
                    └───────────────────┘
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
        ┌───────────┐   ┌───────────┐   ┌───────────────┐
        │ Zhipu AI  │   │  MiniMax  │   │    Xiaomi     │
        │ (GLM)     │   │           │   │    (Mimo)    │
        │           │   │           │   │               │
        │ glm-4-plus│   │MiniMax-M2.7│  │  mimo-pro     │
        │ glm-4-    │   │MiniMax-M2.5│  │               │
        │  flash    │   │           │   │               │
        └───────────┘   └───────────┘   └───────────────┘
        anthropic     anthropic       openai
```

## Componentes

### 1. Lifecycle Hooks (`hooks/`)

#### `hooks/session-start.sh`
Se ejecuta cuando Claude Code inicia una sesión nueva.

**Responsabilidades:**
1. Verificar que `~/.config/model-router/config.json` existe
   - Si no existe: copiar defaults y mostrar mensaje de setup
2. Leer el puerto del proxy desde la config
3. Verificar si el proxy ya está corriendo (via PID file)
   - Si ya corre: solo inyectar modelos y salir
4. Iniciar el proxy en background: `node proxy/server.mjs`
5. Esperar a que el proxy responda en `/health` (max 3s)
6. Ejecutar `inject-models.sh` para sincronizar el picker

**Flujo:**
```
SessionStart
  ├─ config existe? ──NO──▶ cp defaults.json ──▶ exit (setup necesario)
  │
  ├─ proxy corriendo? ──YES──▶ inject-models.sh ──▶ exit
  │
  └─NO──▶ inicia proxy (nohup)
            ├─ espera /health (3s max)
            └─ inject-models.sh
```

#### `hooks/inject-models.sh`
Se ejecuta en cada `UserPromptSubmit` — es el path rápido (<5ms).

**Responsabilidades:**
1. Leer `~/.config/model-router/config.json`
2. Recoger todos los modelos de providers **habilitados**
3. Leer `~/.claude.json` → `additionalModelOptionsCache[]`
4. Comparar: ¿qué modelos faltan en el cache?
5. Si faltan: añadirlos al cache y escribir de vuelta
6. Si no faltan: exit silencioso (path rápido)

**Python inline** — usa Python3 para parsear JSON (disponible en macOS por defecto).

### 2. Proxy Server (`proxy/server.mjs`)

Proxy HTTP ligero en Node.js. Escucha en `127.0.0.1:3456` (localhost only).

#### Routing logic

```javascript
// 1. Extraer model del body
const model = JSON.parse(body).model

// 2. Buscar provider por prefijo
const provider = findProvider(model)
//  findProvider() itera modelPrefix[] de cada provider activo

// 3. Routing
if (provider) {
  if (provider.format === "openai") {
    // Xiaomi, DeepSeek, Qwen, etc.
    forwardOpenAIProvider()  // traduce Anthropic → OpenAI → Anthropic
  } else {
    // GLM, MiniMax, Zhipu (formato Anthropic nativo)
    forwardAnthropicProvider()  // passthrough + swap de API key
  }
} else {
  // Provider no encontrado → default a Anthropic
  forwardAnthropic()
}
```

#### Modelo de inyección en bootstrap

Cuando routing es a Anthropic y la respuesta es JSON (bootstrap), el proxy **inyecta los modelos custom** directamente en la respuesta:

```javascript
// En forwardAnthropic(), cuando la respuesta tiene additional_model_options:
if ("additional_model_options" in json) {
  const extra = allCustomModels.filter(m => !existing.has(m.value))
  json.additional_model_options = [...existing, ...extra]
}
```

Esto hace que los modelos aparezcan en el picker de forma transparente.

#### Formato de logs del proxy

```
[model-router] listening on http://127.0.0.1:3456
[model-router]   glm- → glm (open.bigmodel.cn, anthropic)
[model-router]   MiniMax- → minimax (api.minimax.io, anthropic)
[model-router]   * → Anthropic (passthrough)
[model-router] MiniMax-M2.7 → minimax (anthropic)
```

### 3. Translation Layer (`proxy/lib/openai-translate.mjs`)

Traduce entre los formatos Anthropic y OpenAI para providers que solo soportan OpenAI.

#### Formato Anthropic (request)
```json
{
  "model": "mimo-pro",
  "system": "You are helpful.",
  "messages": [{"role": "user", "content": "Hello"}],
  "max_tokens": 1024,
  "temperature": 0.7
}
```

#### Formato OpenAI (request) — después de traducción
```json
{
  "model": "mimo-pro",
  "messages": [
    {"role": "system", "content": "You are helpful."},
    {"role": "user", "content": "Hello"}
  ],
  "max_tokens": 1024,
  "temperature": 0.7,
  "stream": true,
  "stream_options": {"include_usage": true}
}
```

#### Respuesta streaming (OpenAI SSE → Anthropic SSE)

El proxy convierte eventos SSE de OpenAI:
```
data: {"choices":[{"delta":{"content":"Hello"}}]}
```
↓
```
event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}
```

## Configuración

### `~/.config/model-router/config.json`
```json
{
  "port": 3456,
  "providers": {
    "minimax": {
      "enabled": true,
      "format": "anthropic",
      "host": "api.minimax.io",
      "basePath": "/anthropic",
      "modelPrefix": ["MiniMax-"],
      "models": [
        {"value": "MiniMax-M2.7", "label": "MiniMax M2.7", "provider": "MiniMax"}
      ]
    }
  }
}
```

### `~/.config/model-router/keys.json`
```json
{
  "minimax": "tu-api-key-aqui",
  "glm": "tu-api-key-aqui",
  "mimo": "tu-api-key-aqui"
}
```

### Preferencia de API keys
1. Variable de entorno: `MODEL_ROUTER_${NAME}_KEY` (mayúsculas)
2. `keys.json`: clave `name`
3. Empty string (error de auth)

## Ficheros relevantes

| Fichero | Propósito |
|---------|-----------|
| `hooks/session-start.sh` | Inicio de sesión — arranca proxy |
| `hooks/inject-models.sh` | Sincroniza modelos al picker |
| `proxy/server.mjs` | Proxy HTTP — routing + passthrough |
| `proxy/lib/openai-translate.mjs` | Traductor Anthropic↔OpenAI |
| `config/defaults.json` | Config por defecto (shipped) |
| `~/.config/model-router/config.json` | Config del usuario (copia de defaults) |
| `~/.config/model-router/keys.json` | API keys (nunca en git) |
| `~/.config/model-router/proxy.pid` | PID del proceso proxy |
| `~/.config/model-router/proxy.log` | Logs del proxy |
