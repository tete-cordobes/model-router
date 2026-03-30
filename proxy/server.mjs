#!/usr/bin/env node
/**
 * model-router proxy — Config-driven LLM request router for Claude Code.
 *
 * Routing logic:
 * 1. Parse `model` from request body
 * 2. Find provider by matching model prefix (modelPrefix[] in config)
 * 3. If provider found and format is "openai" → translate Anthropic→OpenAI→Anthropic
 * 4. If provider found and format is "anthropic" → passthrough with API key swap
 * 5. If no provider matched → default passthrough to api.anthropic.com
 *
 * Model injection:
 * - On bootstrap responses (JSON with additional_model_options), injects custom models
 *   so they appear in Claude Code's /model picker automatically.
 *
 * Zero npm dependencies — Node.js built-ins only.
 *
 * @module model-router/proxy/server
 */

import { createServer } from "node:http";
import { request as httpsRequest } from "node:https";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import {
  anthropicToOpenAI,
  openAIToAnthropic,
  streamOpenAIToAnthropic,
  sseWrite,
} from "./lib/openai-translate.mjs";

// ── Config ──────────────────────────────────────────────────────────

const CONFIG_DIR = join(homedir(), ".config", "model-router");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const KEYS_PATH = join(CONFIG_DIR, "keys.json");
const ANTHROPIC_HOST = "api.anthropic.com";

function loadJSON(path) {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf-8"));
}

const config = loadJSON(CONFIG_PATH);
if (!config) {
  console.error(`[model-router] Config not found at ${CONFIG_PATH}`);
  console.error(`[model-router] Run the model-router-setup skill or create config manually.`);
  process.exit(1);
}

const keys = loadJSON(KEYS_PATH) || {};
const PORT = config.port || 3456;

// Build provider lookup: modelPrefix → provider config + key
const providers = [];
for (const [name, prov] of Object.entries(config.providers || {})) {
  if (!prov.enabled) continue;
  const key = process.env[`MODEL_ROUTER_${name.toUpperCase()}_KEY`] || keys[name] || "";
  providers.push({ ...prov, name, key });
}

function findProvider(model) {
  if (!model) return null;
  for (const prov of providers) {
    for (const prefix of prov.modelPrefix || []) {
      if (model.startsWith(prefix)) return prov;
    }
  }
  return null;
}

// Collect all custom models for picker injection
const allCustomModels = providers.flatMap((p) => p.models || []);

// ── Anthropic passthrough ───────────────────────────────────────────

function forwardAnthropic(fakeReq, res, body) {
  const path = fakeReq.url;
  const headers = { ...fakeReq.headers, host: ANTHROPIC_HOST };
  delete headers["content-length"];
  delete headers["accept-encoding"];
  delete headers["connection"];
  delete headers["transfer-encoding"];
  headers["content-length"] = body.length;

  const opts = { hostname: ANTHROPIC_HOST, port: 443, path, method: fakeReq.method, headers };

  const proxy = httpsRequest(opts, (upstream) => {
    if (upstream.statusCode >= 400) {
      const errChunks = [];
      upstream.on("data", (c) => errChunks.push(c));
      upstream.on("end", () => {
        const errBody = Buffer.concat(errChunks).toString();
        console.error(`[model-router] Anthropic ${upstream.statusCode}: ${errBody.slice(0, 300)}`);
        res.writeHead(upstream.statusCode, upstream.headers);
        res.end(errBody);
      });
      return;
    }

    // Intercept JSON responses to inject custom models into bootstrap
    const ct = upstream.headers["content-type"] || "";
    if (ct.includes("application/json") && allCustomModels.length > 0) {
      const rChunks = [];
      upstream.on("data", (c) => rChunks.push(c));
      upstream.on("end", () => {
        let raw = Buffer.concat(rChunks).toString();
        try {
          const json = JSON.parse(raw);
          if ("additional_model_options" in json) {
            const existing = new Set((json.additional_model_options || []).map((m) => m.value));
            const extra = allCustomModels.filter((m) => !existing.has(m.value));
            json.additional_model_options = [...(json.additional_model_options || []), ...extra];
            raw = JSON.stringify(json);
            console.log(`[model-router] injected ${extra.length} model(s) into bootstrap`);
          }
        } catch {}
        const outHeaders = { ...upstream.headers, "content-length": Buffer.byteLength(raw) };
        res.writeHead(upstream.statusCode, outHeaders);
        res.end(raw);
      });
      return;
    }

    // Stream everything else (SSE)
    res.writeHead(upstream.statusCode, upstream.headers);
    upstream.pipe(res);
  });

  proxy.on("error", (e) => {
    console.error(`[model-router] Anthropic error: ${e.message}`);
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  });
  proxy.end(body);
}

// ── Anthropic-format provider (passthrough with key swap) ───────────

function forwardAnthropicProvider(fakeReq, res, body, provider) {
  const basePath = provider.basePath || "";
  const path = basePath ? fakeReq.url.replace(/^\//, basePath + "/") : fakeReq.url;

  const headers = { ...fakeReq.headers, host: provider.host };
  delete headers["content-length"];
  delete headers["accept-encoding"];
  delete headers["connection"];
  delete headers["transfer-encoding"];
  delete headers["authorization"];
  delete headers["x-api-key"];
  headers["x-api-key"] = provider.key;
  headers["content-length"] = body.length;

  const opts = { hostname: provider.host, port: 443, path, method: fakeReq.method, headers };

  const proxy = httpsRequest(opts, (upstream) => {
    if (upstream.statusCode >= 400) {
      const errChunks = [];
      upstream.on("data", (c) => errChunks.push(c));
      upstream.on("end", () => {
        const errBody = Buffer.concat(errChunks).toString();
        console.error(`[model-router] ${provider.name} ${upstream.statusCode}: ${errBody.slice(0, 300)}`);
        res.writeHead(upstream.statusCode, upstream.headers);
        res.end(errBody);
      });
      return;
    }
    res.writeHead(upstream.statusCode, upstream.headers);
    upstream.pipe(res);
  });

  proxy.on("error", (e) => {
    console.error(`[model-router] ${provider.name} error: ${e.message}`);
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  });
  proxy.end(body);
}

// ── OpenAI-format provider (Anthropic ↔ OpenAI translation) ─────────

function forwardOpenAIProvider(res, rawBody, provider) {
  let anthropicBody;
  try {
    anthropicBody = JSON.parse(rawBody.toString());
  } catch {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "Bad JSON" } }));
    return;
  }

  const openAIBody = anthropicToOpenAI(anthropicBody);
  const isStream = openAIBody.stream;
  const payload = JSON.stringify(openAIBody);
  const endpoint = (provider.basePath || "/v1") + "/chat/completions";

  const opts = {
    hostname: provider.host,
    port: 443,
    path: endpoint,
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${provider.key}`,
      "content-length": Buffer.byteLength(payload),
    },
  };

  const proxy = httpsRequest(opts, (upstream) => {
    if (upstream.statusCode >= 400) {
      const errChunks = [];
      upstream.on("data", (c) => errChunks.push(c));
      upstream.on("end", () => {
        const errBody = Buffer.concat(errChunks).toString();
        console.error(`[model-router] ${provider.name} ${upstream.statusCode}: ${errBody.slice(0, 300)}`);
        res.writeHead(upstream.statusCode, { "content-type": "application/json" });
        res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: errBody } }));
      });
      return;
    }

    if (isStream) {
      streamOpenAIToAnthropic(upstream, res, anthropicBody.model);
    } else {
      const chunks = [];
      upstream.on("data", (c) => chunks.push(c));
      upstream.on("end", () => {
        try {
          const oai = JSON.parse(Buffer.concat(chunks).toString());
          const resp = openAIToAnthropic(oai, anthropicBody.model);
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify(resp));
        } catch (e) {
          res.writeHead(502, { "content-type": "application/json" });
          res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: e.message } }));
        }
      });
    }
  });

  proxy.on("error", (e) => {
    console.error(`[model-router] ${provider.name} error: ${e.message}`);
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: e.message } }));
  });
  proxy.end(payload);
}

// ── Health endpoint ─────────────────────────────────────────────────

function handleHealth(res) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(
    JSON.stringify({
      status: "ok",
      port: PORT,
      providers: providers.map((p) => p.name),
      models: allCustomModels.map((m) => m.value),
      uptime: process.uptime() | 0,
    }),
  );
}

// ── Main server ─────────────────────────────────────────────────────

const server = createServer((req, res) => {
  // Health check
  if (req.url === "/health" && req.method === "GET") {
    return handleHealth(res);
  }

  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    let model = null;
    try { model = JSON.parse(body.toString()).model; } catch {}

    const provider = findProvider(model);

    if (provider) {
      console.log(`[model-router] ${model} → ${provider.name} (${provider.format})`);
      if (provider.format === "openai") {
        forwardOpenAIProvider(res, body, provider);
      } else {
        // Anthropic format passthrough
        const fakeReq = Object.create(req);
        fakeReq.on = (evt, cb) => {
          if (evt === "data") { cb(body); return fakeReq; }
          if (evt === "end") { cb(); return fakeReq; }
          return req.on(evt, cb);
        };
        forwardAnthropicProvider(fakeReq, res, body, provider);
      }
    } else {
      // Default: Anthropic passthrough
      console.log(`[model-router] ${model || "unknown"} → Anthropic`);
      const fakeReq = Object.create(req);
      fakeReq.on = (evt, cb) => {
        if (evt === "data") { cb(body); return fakeReq; }
        if (evt === "end") { cb(); return fakeReq; }
        return req.on(evt, cb);
      };
      forwardAnthropic(fakeReq, res, body);
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[model-router] listening on http://127.0.0.1:${PORT}`);
  for (const p of providers) {
    console.log(`[model-router]   ${p.modelPrefix.join(", ")} → ${p.name} (${p.host}, ${p.format})`);
  }
  console.log(`[model-router]   * → Anthropic (passthrough)`);
});
