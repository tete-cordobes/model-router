# API Keys — model-router

## Cómo funcionan las API keys

Cada provider de modelo necesita una API key para autenticarse. `model-router` busca la key en este orden de prioridad:

1. **Variable de entorno** `MODEL_ROUTER_${NAME}_KEY` (mayúsculas)
2. **Fichero** `~/.config/model-router/keys.json`

Si no encuentra ninguna, la request llegará al provider sin autenticación y fallará con 401.

## Configuración rápida

### Opción 1: Variables de entorno (recomendado para desarrollo)

Añade en tu `.zshrc`/`.bashrc`:

```bash
export MODEL_ROUTER_GLM_KEY="tu-key-de-glm"
export MODEL_ROUTER_MINIMAX_KEY="tu-key-de-minimax"
export MODEL_ROUTER_MIMO_KEY="tu-key-de-mimo"
```

Luego:
```bash
source ~/.zshrc
```

**Ventajas:** No se almacena en disco, funciona en cualquier shell, fácil de gestionar con herramientas como `direnv`.

### Opción 2: Fichero keys.json

Crea o edita `~/.config/model-router/keys.json`:

```json
{
  "glm": "tu-key-de-glm",
  "minimax": "tu-key-de-minimax",
  "mimo": "tu-key-de-mimo"
}
```

**Importante:** Este fichero contiene secrets. Asegúrate de que no está en git:
```bash
# Si tienes un repo de dotfiles en git
echo '~/.config/model-router/keys.json' >> ~/.gitignore_global
git config --global core.excludesFile ~/.gitignore_global
```

## Obtener las API keys

### GLM (Zhipu AI)
1. Ve a [bigmodel.cn](https://www.bigmodel.cn)
2. Regístrate / inicia sesión
3. Ve a Dashboard → API Keys
4. Copia tu key

### MiniMax
1. Ve a [minimax.io](https://www.minimax.io)
2. Regístrate / inicia sesión
3. Ve a Console → API Keys
4. Crea una nueva key y cópiala

### Xiaomi Mimo
1. Ve a la plataforma de Xiaomi AI
2. Regístrate / inicia sesión
3. Busca la sección de desarrolladores/API
4. Genera tu token

## Verificar que la key funciona

```bash
# Comprueba que el proxy está corriendo
curl http://127.0.0.1:3456/health

# Debería mostrar algo como:
# {"status":"ok","port":3456,"providers":["minimax"],"models":["MiniMax-M2.7"],...}

# Para debuggear problemas de auth, mira los logs:
tail -f ~/.config/model-router/proxy.log
```

## Formato del nombre de provider

El nombre del provider en la variable de entorno **siempre en mayúsculas**:

| Provider name | Variable de entorno |
|---------------|---------------------|
| `glm` | `MODEL_ROUTER_GLM_KEY` |
| `minimax` | `MODEL_ROUTER_MINIMAX_KEY` |
| `mimo` | `MODEL_ROUTER_MIMO_KEY` |
| `deepseek` | `MODEL_ROUTER_DEEPSEEK_KEY` |
| `qwen` | `MODEL_ROUTER_QWEN_KEY` |

El código hace:
```javascript
const key = process.env[`MODEL_ROUTER_${name.toUpperCase()}_KEY`] || keys[name] || "";
```

## Errores comunes

### 401 Unauthorized
```
[model-router] glm 401: {"error":{"message":"invalid api key"}}
```
La key no es correcta o ha expirado. Verifica que la key en `keys.json` o la variable de entorno es correcta.

### 403 Forbidden
El provider ha bloqueado tu request. Puede ser porque:
- La key no tiene permisos para ese endpoint
- Has excedido el límite de uso (rate limit o cuota)
- La IP está bloqueada (algunos providers asiáticos bloquean IPs fuera de China)

### Key no se encuentra
```
[model-router] Anthropic error: getaddrinfo ENOTFOUND api.minimax.io
```
El host no es alcanzable. Verifica:
- Que la URL del host es correcta
- Que tienes conexión a internet
- Que el firewall no bloquea el dominio

## Seguridad

- **Nunca** guardes keys en el código ni en `config.json`
- **Nunca** hagas commit de `keys.json` a git
- Usa `.gitignore` para excluirlo
- Considera usar un secrets manager si trabajas en equipo
- Rota las keys periódicamente
