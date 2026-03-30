/**
 * Anthropic ↔ OpenAI format translation layer.
 *
 * Translates requests from Claude Code's Anthropic format to OpenAI format and back.
 * Used for providers that speak OpenAI format (Xiaomi, DeepSeek, Qwen, Groq, etc.)
 *
 * Streaming: Converts OpenAI SSE events to Anthropic SSE events token-by-token.
 * Non-streaming: Converts OpenAI message response to Anthropic message envelope.
 *
 * Zero npm dependencies — Node.js built-ins only.
 *
 * @module model-router/proxy/lib/openai-translate
 */

// ── Helpers ─────────────────────────────────────────────────────────

/**
 * Writes an SSE event to the HTTP response stream.
 * @param {import('http').ServerResponse} res - HTTP response object
 * @param {string} event - SSE event name (e.g. "message_start")
 * @param {object} data - Event data payload
 */
export function sseWrite(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Extracts text content from Anthropic message content array or string.
 * Handles both string content and array of content blocks (text, tool_use, etc.)
 * @param {string|Array} content - Anthropic message content
 * @returns {string} Extracted text
 */
function extractText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n");
  }
  return "";
}

// ── Request: Anthropic → OpenAI ─────────────────────────────────────

/**
 * Translates an Anthropic API request body to OpenAI /chat/completions format.
 * Handles: system prompt, messages, max_tokens, temperature, top_p, stop_sequences, streaming.
 * @param {object} body - Anthropic request body
 * @returns {object} OpenAI-compatible request body
 */
export function anthropicToOpenAI(body) {
  const messages = [];

  if (body.system) {
    const sys =
      typeof body.system === "string"
        ? body.system
        : Array.isArray(body.system)
          ? body.system.map((b) => b.text || "").join("\n")
          : "";
    if (sys) messages.push({ role: "system", content: sys });
  }

  for (const msg of body.messages || []) {
    messages.push({ role: msg.role, content: extractText(msg.content) });
  }

  const req = { model: body.model, messages, stream: !!body.stream };
  if (body.max_tokens) req.max_tokens = body.max_tokens;
  if (body.temperature != null) req.temperature = body.temperature;
  if (body.top_p != null) req.top_p = body.top_p;
  if (body.stop_sequences) req.stop = body.stop_sequences;
  if (req.stream) req.stream_options = { include_usage: true };
  return req;
}

// ── Response: OpenAI → Anthropic (non-streaming) ────────────────────

/**
 * Translates an OpenAI /chat/completions non-streaming response to Anthropic message format.
 * Handles both regular content and reasoning_content (for models like DeepSeek).
 * @param {object} oaiBody - OpenAI response body
 * @param {string} model - Original model name requested
 * @returns {object} Anthropic message envelope
 */
export function openAIToAnthropic(oaiBody, model) {
  const choice = oaiBody.choices?.[0]?.message || {};
  const text = choice.content || choice.reasoning_content || "";

  return {
    id: oaiBody.id || `msg_${Date.now()}`,
    type: "message",
    role: "assistant",
    content: [{ type: "text", text }],
    model,
    stop_reason: "end_turn",
    usage: {
      input_tokens: oaiBody.usage?.prompt_tokens || 0,
      output_tokens: oaiBody.usage?.completion_tokens || 0,
    },
  };
}

// ── Response: OpenAI SSE → Anthropic SSE (streaming) ────────────────

/**
 * Translates an OpenAI SSE stream to Anthropic SSE format.
 * Converts OpenAI delta events → Anthropic content_block_delta events.
 * Handles: message_start, content_block_start, content_block_delta, message_delta, message_stop.
 * Uses `reasoning_content` from OpenAI deltas if present (DeepSeek-style).
 * @param {import('stream').Readable} upstream - OpenAI SSE response stream
 * @param {import('http').ServerResponse} res - HTTP response to write to
 * @param {string} model - Original model name requested
 */
export function streamOpenAIToAnthropic(upstream, res, model) {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });

  const msgId = `msg_${Date.now()}`;

  sseWrite(res, "message_start", {
    type: "message_start",
    message: {
      id: msgId,
      type: "message",
      role: "assistant",
      content: [],
      model,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });

  sseWrite(res, "content_block_start", {
    type: "content_block_start",
    index: 0,
    content_block: { type: "text", text: "" },
  });

  let buffer = "";
  let outputTokens = 0;
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    sseWrite(res, "content_block_stop", { type: "content_block_stop", index: 0 });
    sseWrite(res, "message_delta", {
      type: "message_delta",
      delta: { stop_reason: "end_turn" },
      usage: { output_tokens: outputTokens },
    });
    sseWrite(res, "message_stop", { type: "message_stop" });
    res.end();
  }

  upstream.on("data", (chunk) => {
    buffer += chunk.toString();
    let idx;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);

      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") { finish(); return; }

      try {
        const parsed = JSON.parse(data);
        const delta = parsed.choices?.[0]?.delta;
        const text = delta?.content || delta?.reasoning_content || "";
        if (text) {
          sseWrite(res, "content_block_delta", {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text },
          });
        }
        if (parsed.usage) outputTokens = parsed.usage.completion_tokens || outputTokens;
      } catch {}
    }
  });

  upstream.on("end", () => finish());
  upstream.on("error", (e) => {
    console.error(`[model-router] stream error: ${e.message}`);
    finish();
  });
}
