# Troubleshooting — model-router

## El modelo no aparece en el picker de `/model`

**Causas posibles:**

1. El provider está `enabled: false`
   ```bash
   cat ~/.config/model-router/config.json | grep -A2 '"minimax"'
   # Busca "enabled": true
   ```

2. El proxy no está corriendo
   ```bash
   curl http://127.0.0.1:3456/health
   # Si da error, el proxy no está activo
   ```

3. Los modelos no se han inyectado aún
   - Envía cualquier prompt en Claude Code para disparar `UserPromptSubmit`
   - El hook inyectará los modelos en ese momento

4. El modelo no tiene el prefijo correcto
   - Verifica que el `modelPrefix` del provider cubre tu modelo
   - Ejemplo: si el modelo es `MiniMax-M2.7`, el prefijo debe ser `MiniMax-`

**Solución forzada:**
```bash
# Elimina el PID para forzar reinicio del proxy
rm ~/.config/model-router/proxy.pid

# Reinicia la sesión de Claude Code
```

## El proxy no arranca (SessionStart lento o falla)

**Síntoma:** Claude Code tarda 5+ segundos en iniciar, o muestra el mensaje de setup cada vez.

**Pasos de diagnóstico:**

1. ¿El script de hook es ejecutable?
   ```bash
   ls -la ~/.claude/plugins/model-router/hooks/session-start.sh
   # Debe tener -rwx--x--x
   ```

2. ¿Hay un PID antiguo que no corresponde a un proceso?
   ```bash
   cat ~/.config/model-router/proxy.pid
   # Verifica que ese PID existe
   ps aux | grep <pid>
   ```

3. ¿El puerto 3456 está ocupado?
   ```bash
   lsof -i :3456
   # Si hay algo, ese proceso está usando el puerto
   ```

4. ¿El proxy tiene errores de sintaxis?
   ```bash
   cd ~/.claude/plugins/model-router
   node proxy/server.mjs
   # Si hay error de sintaxis, lo verás aquí
   ```

**Solución:**
```bash
# Matar cualquier proceso stuck
kill -9 $(cat ~/.config/model-router/proxy.pid 2>/dev/null) 2>/dev/null

# Limpiar estado
rm -f ~/.config/model-router/proxy.pid

# Crear config si no existe
mkdir -p ~/.config/model-router
cp ~/.claude/plugins/model-router/config/defaults.json \
   ~/.config/model-router/config.json

# Reiniciar sesión de Claude Code
```

## Error 502 Bad Gateway

**Síntoma:**
```
[model-router] minimax error: getaddrinfo ENOTFOUND api.minimax.io
# o
[model-router] minimax 502: {"error":"..."}
```

**Causas:**
- El host del provider es incorrecto
- Sin conexión a internet
- El provider está caído

**Diagnóstico:**
```bash
# Test de conectividad directa
curl -v https://api.minimax.io/anthropic/v1/messages \
  -H "x-api-key: tu-key" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d '{"model":"MiniMax-M2.7","messages":[{"role":"user","content":"hi"}],"max_tokens":10}'

# Si el curl falla, el problema es de red/provider
```

## Error 401 Unauthorized

**Síntoma:**
```
[model-router] glm 401: {"error":{"message":"invalid api key"}}
```

**Solución:**
1. Verifica que la key en `keys.json` o la variable de entorno es correcta
2. Comprueba que no hay espacios o saltos de línea en la key
3. Prueba la key directamente con curl (ver sección anterior)
4. La key puede haber expirado — genera una nueva en el portal del provider

## La respuesta del modelo está truncada o malformada

**Síntoma:** La respuesta se corta o tiene caracteres extraños.

**Causa probable:** Problema en la traducción SSE para providers OpenAI.

**Diagnóstico:**
```bash
# Mira los logs del proxy en tiempo real
tail -f ~/.config/model-router/proxy.log
```

**Solución:** Puede ser un bug en el stream parsing. Abre un issue en GitHub con:
- El modelo usado
- El provider
- El log completo del error
- Un ejemplo del request

## `/model` muestra modelos duplicados

**Causa:** `inject-models.sh` se ha ejecutado múltiples veces y ha añadido los mismos modelos repetidamente al cache.

**Solución:**
```bash
# Edita ~/.claude.json y elimina duplicados de additionalModelOptionsCache
# O limpia todo el cache y deja que se regenere:
jq '.additionalModelOptionsCache = []' ~/.claude.json > /tmp/claude.json \
  && mv /tmp/claude.json ~/.claude.json

# Reinicia sesión de Claude Code
```

## Claude Code ignora el modelo seleccionado

**Síntoma:** Seleccionas `MiniMax-M2.7` en el picker pero sigue usando Claude.

**Causa:** El modelo no está en el cache de Claude Code todavía.

**Solución:**
1. Envía un prompt para disparar `UserPromptSubmit`
2. Verifica que el proxy está corriendo: `curl http://127.0.0.1:3456/health`
3. Comprueba que el modelo aparece en `curl http://127.0.0.1:3456/health`
4. Comprueba `~/.claude.json` → `additionalModelOptionsCache` contiene tu modelo

## El proxy responde pero el modelo no funciona

**Diagnóstico paso a paso:**

1. Verifica que el provider está activo:
   ```bash
   curl http://127.0.0.1:3456/health | jq
   ```

2. Verifica que la key es correcta probando directo:
   ```bash
   # Con GLM/MiniMax (formato Anthropic):
   curl -X POST https://api.minimax.io/anthropic/v1/messages \
     -H "x-api-key: TU_KEY" \
     -H "anthropic-version: 2023-06-01" \
     -H "content-type: application/json" \
     -d '{"model":"MiniMax-M2.7","messages":[{"role":"user","content":"hi"}],"max_tokens":10}'

   # Con Xiaomi Mimo (formato OpenAI):
   curl -X POST https://api.xiaomi.com/v1/chat/completions \
     -H "Authorization: Bearer TU_KEY" \
     -H "content-type: application/json" \
     -d '{"model":"mimo-pro","messages":[{"role":"user","content":"hi"}],"max_tokens":10}'
   ```

3. Si la request directa funciona pero desde Claude Code no, el problema está en el proxy. Revisa los logs:
   ```bash
   tail -20 ~/.config/model-router/proxy.log
   ```

## Mensaje "Run /model-router-setup to configure providers"

Aparece en el primer inicio porque `config.json` no existe.

**Solución:**
```bash
# La primera vez que inicies Claude Code, se crea automáticamente.
# Si no, crea la config manualmente:
mkdir -p ~/.config/model-router
cp ~/.claude/plugins/model-router/config/defaults.json \
   ~/.config/model-router/config.json

# Luego edita config.json para poner enabled: true en los providers que quieras
# Y añade tus API keys en keys.json
```

## Verificar la instalación completa

```bash
# 1. Plugin instalado
ls ~/.claude/plugins/ | grep model-router

# 2. Hooks registrados
cat ~/.claude.json | jq '.hooks'

# 3. Proxy corriendo
curl http://127.0.0.1:3456/health | jq

# 4. Modelos en cache
cat ~/.claude.json | jq '.additionalModelOptionsCache'

# 5. Config correcta
cat ~/.config/model-router/config.json | jq '.providers'
```

Si todos estos pasos pasan, la instalación está correcta.
