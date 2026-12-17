#!/usr/bin/env node
/**
 * llm-gateway-429-bench (bench.mjs)
 *
 * Zero-dependency Node.js 18+ CLI to measure client-side LLM gateway behavior:
 *   1. Key scope discovery via GET /models
 *   2. Non-streaming probe latency and HTTP status
 *   3. Streaming SSE TTFT (Time To First Token), total duration, and truncation check
 *   4. Structured 429 / 529 / Pre-TTFT failover and Retry-After diagnostics
 *
 * Credentials are read exclusively from environment variables (never hardcoded).
 */

import { performance } from 'node:perf_hooks';

const DEFAULT_BASE_URL = 'https://api.hop-base.com/v1';
const DEFAULT_PROMPT = 'Reply with exactly: ok';
const DEFAULT_MAX_TOKENS = 32;
const DEFAULT_TIMEOUT_MS = 30000;
const ANTHROPIC_VERSION = '2023-06-01';

function printHelp() {
  console.log(`llm-gateway-429-bench — Zero-dependency LLM gateway TTFT, SSE & 429 failover verifier

Usage:
  LLM_API_KEY=sk-... node bench.mjs [options]

Environment variables:
  LLM_API_KEY       Required API key for the target gateway (falls back to HOPBASE_API_KEY)
  LLM_BASE_URL      Gateway base URL (default: ${DEFAULT_BASE_URL})
                    For --protocol anthropic, trailing /v1 is stripped automatically.

Options:
  --base-url <url>          Override LLM_BASE_URL
  --protocol <type>         Protocol surface: openai | anthropic (default: openai)
  --model <id>              Exact model ID to probe (defaults to first model from GET /models)
  --runs <n>                Number of probe iterations, 1-10 (default: 1)
  --timeout <ms>            Per-request timeout in ms (default: ${DEFAULT_TIMEOUT_MS})
  --max-tokens <n>          Max output tokens per probe (default: ${DEFAULT_MAX_TOKENS})
  --prompt <text>           Minimal test prompt (default: "${DEFAULT_PROMPT}")
  --skip-models             Skip initial GET /models discovery (requires --model)
  --json                    Print structured JSON report to stdout
  -h, --help                Show this help message and exit

Examples:
  # OpenAI-compatible probe against HopBase (auto-selects first model from GET /v1/models)
  LLM_API_KEY="sk-your-key" node bench.mjs

  # Probe Singapore DeepSeek route with 3 iterations
  LLM_API_KEY="sk-your-key" node bench.mjs --model deepseek-v4.1-flash-1017-sg --runs 3

  # Anthropic Messages protocol probe (Base URL without /v1)
  LLM_API_KEY="sk-your-claude-key" LLM_BASE_URL="https://api.hop-base.com" \\
    node bench.mjs --protocol anthropic --model claude-sonnet-5

  # Compare any other OpenAI-compatible gateway from the same host/region
  LLM_API_KEY="sk-other-key" LLM_BASE_URL="https://api.example.com/v1" \\
    node bench.mjs --model your-model-id --json
`);
}

function parseArgs(argv) {
  const opts = {
    baseUrl: process.env.LLM_BASE_URL || DEFAULT_BASE_URL,
    protocol: 'openai',
    model: null,
    runs: 1,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxTokens: DEFAULT_MAX_TOKENS,
    prompt: DEFAULT_PROMPT,
    skipModels: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--skip-models') {
      opts.skipModels = true;
    } else if (arg === '--base-url') {
      opts.baseUrl = argv[++i];
    } else if (arg === '--protocol') {
      opts.protocol = (argv[++i] || '').toLowerCase();
    } else if (arg === '--model') {
      opts.model = argv[++i];
    } else if (arg === '--runs') {
      opts.runs = Number.parseInt(argv[++i], 10);
    } else if (arg === '--timeout') {
      opts.timeoutMs = Number.parseInt(argv[++i], 10);
    } else if (arg === '--max-tokens') {
      opts.maxTokens = Number.parseInt(argv[++i], 10);
    } else if (arg === '--prompt') {
      opts.prompt = argv[++i];
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!['openai', 'anthropic'].includes(opts.protocol)) {
    throw new Error(`Invalid --protocol "${opts.protocol}". Use "openai" or "anthropic".`);
  }
  if (!Number.isInteger(opts.runs) || opts.runs < 1 || opts.runs > 10) {
    throw new Error('--runs must be an integer between 1 and 10.');
  }
  if (!Number.isInteger(opts.timeoutMs) || opts.timeoutMs < 1000) {
    throw new Error('--timeout must be an integer >= 1000 ms.');
  }
  if (!Number.isInteger(opts.maxTokens) || opts.maxTokens < 1) {
    throw new Error('--max-tokens must be a positive integer.');
  }
  if (!opts.baseUrl) {
    throw new Error('--base-url cannot be empty.');
  }
  return opts;
}

function normalizeEndpoints(baseUrl, protocol) {
  const trimmed = baseUrl.replace(/\/+$/, '');
  if (protocol === 'anthropic') {
    const root = trimmed.endsWith('/v1') ? trimmed.slice(0, -3) : trimmed;
    return {
      modelsUrl: `${root}/v1/models`,
      probeUrl: `${root}/v1/messages`,
      displayBaseUrl: root,
    };
  }
  const openaiBase = trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
  return {
    modelsUrl: `${openaiBase}/models`,
    probeUrl: `${openaiBase}/chat/completions`,
    displayBaseUrl: openaiBase,
  };
}

function parseRetryAfter(headerValue) {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return { raw: trimmed, seconds: Number.parseFloat(trimmed) };
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const deltaSec = Math.max(0, Math.round((parsedDate - Date.now()) / 1000));
    return { raw: trimmed, seconds: deltaSec };
  }
  return { raw: trimmed, seconds: null };
}

function extractErrorFields(bodyText) {
  if (!bodyText) return { code: null, type: null, message: null };
  try {
    const parsed = JSON.parse(bodyText);
    const err = parsed?.error || parsed;
    return {
      code: err?.code ?? null,
      type: err?.type ?? parsed?.type ?? null,
      message: typeof err?.message === 'string' ? err.message.slice(0, 240) : null,
    };
  } catch {
    return { code: null, type: null, message: bodyText.slice(0, 240).replace(/\s+/g, ' ').trim() };
  }
}

function classifyOutcome({ status, errorFields, retryAfter, stage, receivedFirstToken }) {
  if (status >= 200 && status < 300) {
    return {
      category: 'ok',
      preTtftFailoverSafe: false,
      guidance: 'Request succeeded.',
    };
  }

  const code = (errorFields?.code || '').toLowerCase();
  const type = (errorFields?.type || '').toLowerCase();

  if (status === 401 || code === 'missing_api_key' || code === 'invalid_api_key' || type === 'authentication_error') {
    return {
      category: 'auth_error',
      preTtftFailoverSafe: false,
      guidance: 'Check LLM_API_KEY / auth header format (Bearer for OpenAI, x-api-key for Anthropic). Do not retry without fixing credentials.',
    };
  }

  if (status === 402 || code === 'insufficient_quota') {
    return {
      category: 'quota_exhausted',
      preTtftFailoverSafe: !receivedFirstToken,
      guidance: 'Account balance or key spend cap reached. Failover to a secondary funded gateway key if configured.',
    };
  }

  if (status === 404 || code === 'model_not_found') {
    return {
      category: 'model_not_in_key_scope',
      preTtftFailoverSafe: false,
      guidance: 'Model ID is unavailable for this key group. Inspect GET /v1/models and use an exact returned ID.',
    };
  }

  if (status === 429 || code === 'user_concurrency_limit' || code === 'apikey_concurrency_limit' || type === 'rate_limit_error') {
    const isConcurrency = code === 'user_concurrency_limit' || code === 'apikey_concurrency_limit';
    const retryHint = retryAfter?.seconds != null ? ` Honor Retry-After (~${retryAfter.seconds}s).` : '';
    return {
      category: isConcurrency ? '429_concurrency_limit' : '429_rate_limit',
      preTtftFailoverSafe: !receivedFirstToken,
      guidance: isConcurrency
        ? `Gateway concurrency cap reached (${code}). Retry with jittered backoff or route overflow to a fallback provider.${retryHint}`
        : `HTTP 429 rate limit hit before token output. Safe candidate for pre-TTFT failover to secondary provider.${retryHint}`,
    };
  }

  if (status === 529 || type === 'overloaded_error') {
    return {
      category: '529_overloaded',
      preTtftFailoverSafe: !receivedFirstToken,
      guidance: 'Upstream capacity overloaded (HTTP 529). Safe candidate for immediate pre-TTFT failover.',
    };
  }

  if (status >= 500 || status === 408 || stage === 'network_error' || stage === 'timeout') {
    return {
      category: status ? `http_${status}_upstream` : stage,
      preTtftFailoverSafe: !receivedFirstToken,
      guidance: receivedFirstToken
        ? 'Stream interrupted AFTER first token was delivered. Do not blindly retry non-idempotent requests.'
        : 'Transient upstream/network failure before first token. Safe candidate for pre-TTFT failover.',
    };
  }

  return {
    category: `http_${status || 'unknown'}`,
    preTtftFailoverSafe: false,
    guidance: 'Inspect error.code / error.type and payload parameters before retrying.',
  };
}

function buildHeaders(apiKey, protocol) {
  if (protocol === 'anthropic') {
    return {
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    };
  }
  return {
    authorization: `Bearer ${apiKey}`,
    'content-type': 'application/json',
  };
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function discoverModels(modelsUrl, apiKey, protocol, timeoutMs) {
  const started = performance.now();
  try {
    const res = await fetchWithTimeout(
      modelsUrl,
      {
        method: 'GET',
        headers: protocol === 'anthropic'
          ? { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION }
          : { authorization: `Bearer ${apiKey}` },
      },
      timeoutMs,
    );
    const latencyMs = Math.round(performance.now() - started);
    const text = await res.text();
    const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
    const requestId = res.headers.get('x-request-id') || res.headers.get('request-id') || null;

    if (!res.ok) {
      const errorFields = extractErrorFields(text);
      return {
        ok: false,
        status: res.status,
        latencyMs,
        requestId,
        retryAfter,
        error: errorFields,
        diagnosis: classifyOutcome({ status: res.status, errorFields, retryAfter, stage: 'models', receivedFirstToken: false }),
        models: [],
      };
    }

    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed?.data) ? parsed.data : [];
    const modelIds = list.map((m) => m?.id).filter(Boolean);
    return {
      ok: true,
      status: res.status,
      latencyMs,
      requestId,
      modelCount: modelIds.length,
      models: modelIds,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const isTimeout = err?.name === 'AbortError' || /timed out/i.test(String(err?.message || ''));
    return {
      ok: false,
      status: 0,
      latencyMs,
      requestId: null,
      retryAfter: null,
      error: { code: null, type: err?.name || 'Error', message: String(err?.message || err) },
      diagnosis: classifyOutcome({ status: 0, errorFields: null, retryAfter: null, stage: isTimeout ? 'timeout' : 'network_error', receivedFirstToken: false }),
      models: [],
    };
  }
}

function buildProbePayload(protocol, model, prompt, maxTokens, stream) {
  if (protocol === 'anthropic') {
    return {
      model,
      max_tokens: maxTokens,
      stream,
      messages: [{ role: 'user', content: prompt }],
    };
  }
  return {
    model,
    max_tokens: maxTokens,
    stream,
    messages: [{ role: 'user', content: prompt }],
  };
}

async function runNonStreamingProbe(probeUrl, apiKey, protocol, model, prompt, maxTokens, timeoutMs) {
  const started = performance.now();
  try {
    const res = await fetchWithTimeout(
      probeUrl,
      {
        method: 'POST',
        headers: buildHeaders(apiKey, protocol),
        body: JSON.stringify(buildProbePayload(protocol, model, prompt, maxTokens, false)),
      },
      timeoutMs,
    );
    const bodyText = await res.text();
    const totalMs = Math.round(performance.now() - started);
    const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
    const requestId = res.headers.get('x-request-id') || res.headers.get('request-id') || null;

    if (!res.ok) {
      const errorFields = extractErrorFields(bodyText);
      return {
        ok: false,
        status: res.status,
        totalMs,
        requestId,
        retryAfter,
        error: errorFields,
        diagnosis: classifyOutcome({ status: res.status, errorFields, retryAfter, stage: 'non_streaming', receivedFirstToken: false }),
      };
    }

    let parsed = null;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      // Leave parsed null if non-JSON 2xx
    }

    let preview = '';
    if (protocol === 'anthropic') {
      const textBlock = Array.isArray(parsed?.content) ? parsed.content.find((c) => c?.type === 'text') : null;
      preview = (textBlock?.text || '').trim().slice(0, 80);
    } else {
      const msg = parsed?.choices?.[0]?.message;
      preview = (msg?.content || msg?.reasoning_content || '').trim().slice(0, 80);
    }

    return {
      ok: true,
      status: res.status,
      totalMs,
      requestId,
      responseModel: parsed?.model || null,
      usage: parsed?.usage || null,
      preview,
      diagnosis: classifyOutcome({ status: res.status, errorFields: null, retryAfter: null, stage: 'non_streaming', receivedFirstToken: true }),
    };
  } catch (err) {
    const totalMs = Math.round(performance.now() - started);
    const isTimeout = err?.name === 'AbortError' || /timed out/i.test(String(err?.message || ''));
    return {
      ok: false,
      status: 0,
      totalMs,
      requestId: null,
      retryAfter: null,
      error: { code: null, type: err?.name || 'Error', message: String(err?.message || err) },
      diagnosis: classifyOutcome({ status: 0, errorFields: null, retryAfter: null, stage: isTimeout ? 'timeout' : 'network_error', receivedFirstToken: false }),
    };
  }
}

async function runStreamingProbe(probeUrl, apiKey, protocol, model, prompt, maxTokens, timeoutMs) {
  const started = performance.now();
  let ttftMs = null;
  let chunkCount = 0;
  let sawDoneMarker = false;
  let collected = '';
  let streamError = null;
  let responseModel = null;

  try {
    const res = await fetchWithTimeout(
      probeUrl,
      {
        method: 'POST',
        headers: buildHeaders(apiKey, protocol),
        body: JSON.stringify(buildProbePayload(protocol, model, prompt, maxTokens, true)),
      },
      timeoutMs,
    );

    const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
    const requestId = res.headers.get('x-request-id') || res.headers.get('request-id') || null;

    if (!res.ok) {
      const bodyText = await res.text();
      const totalMs = Math.round(performance.now() - started);
      const errorFields = extractErrorFields(bodyText);
      return {
        ok: false,
        status: res.status,
        ttftMs: null,
        totalMs,
        chunkCount: 0,
        streamComplete: false,
        requestId,
        retryAfter,
        error: errorFields,
        diagnosis: classifyOutcome({ status: res.status, errorFields, retryAfter, stage: 'streaming_headers', receivedFirstToken: false }),
      };
    }

    if (!res.body) {
      const totalMs = Math.round(performance.now() - started);
      return {
        ok: false,
        status: res.status,
        ttftMs: null,
        totalMs,
        chunkCount: 0,
        streamComplete: false,
        requestId,
        retryAfter,
        error: { code: 'empty_stream_body', type: 'stream_error', message: 'Response had no readable body.' },
        diagnosis: classifyOutcome({ status: 502, errorFields: null, retryAfter: null, stage: 'streaming_body', receivedFirstToken: false }),
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === '[DONE]') {
          sawDoneMarker = true;
          continue;
        }

        let evt;
        try {
          evt = JSON.parse(payload);
        } catch {
          continue;
        }

        chunkCount += 1;
        if (!responseModel && evt?.model) responseModel = evt.model;
        if (!responseModel && evt?.message?.model) responseModel = evt.message.model;

        if (evt?.type === 'error' || evt?.error) {
          streamError = extractErrorFields(JSON.stringify(evt));
          continue;
        }

        if (protocol === 'anthropic') {
          if (evt?.type === 'message_stop') sawDoneMarker = true;
          const deltaText = evt?.delta?.text || evt?.delta?.thinking || '';
          if (deltaText) {
            if (ttftMs === null) ttftMs = Math.round(performance.now() - started);
            if (collected.length < 80) collected += deltaText;
          }
        } else {
          const choice = evt?.choices?.[0];
          const deltaText = choice?.delta?.content || choice?.delta?.reasoning_content || '';
          if (deltaText) {
            if (ttftMs === null) ttftMs = Math.round(performance.now() - started);
            if (collected.length < 80) collected += deltaText;
          }
          if (choice?.finish_reason) {
            sawDoneMarker = true;
          }
        }
      }
    }

    const totalMs = Math.round(performance.now() - started);
    const ok = !streamError && (sawDoneMarker || ttftMs !== null);
    const streamStatus = streamError
      ? (ttftMs === null ? 'failed_before_ttft' : 'interrupted_after_ttft')
      : sawDoneMarker
        ? 'complete'
        : ttftMs !== null
          ? 'truncated_without_done_marker'
          : 'empty_stream';

    return {
      ok,
      status: res.status,
      ttftMs,
      totalMs,
      chunkCount,
      streamComplete: sawDoneMarker && !streamError,
      streamStatus,
      requestId,
      responseModel,
      preview: collected.trim().slice(0, 80),
      error: streamError,
      diagnosis: streamError
        ? classifyOutcome({ status: 500, errorFields: streamError, retryAfter: null, stage: 'streaming_event', receivedFirstToken: ttftMs !== null })
        : classifyOutcome({ status: res.status, errorFields: null, retryAfter: null, stage: 'streaming_complete', receivedFirstToken: ttftMs !== null }),
    };
  } catch (err) {
    const totalMs = Math.round(performance.now() - started);
    const isTimeout = err?.name === 'AbortError' || /timed out/i.test(String(err?.message || ''));
    return {
      ok: false,
      status: 0,
      ttftMs,
      totalMs,
      chunkCount,
      streamComplete: false,
      streamStatus: ttftMs === null ? 'failed_before_ttft' : 'interrupted_after_ttft',
      requestId: null,
      retryAfter: null,
      error: { code: null, type: err?.name || 'Error', message: String(err?.message || err) },
      diagnosis: classifyOutcome({ status: 0, errorFields: null, retryAfter: null, stage: isTimeout ? 'timeout' : 'network_error', receivedFirstToken: ttftMs !== null }),
    };
  }
}

function summarizeNumbers(values) {
  const nums = values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  const median = nums.length % 2 === 0 ? Math.round((nums[mid - 1] + nums[mid]) / 2) : nums[mid];
  return { min: nums[0], median, max: nums[nums.length - 1], samples: nums.length };
}

function pickDefaultModel(models, protocol) {
  if (!models || models.length === 0) return null;
  if (protocol === 'anthropic') {
    return models.find((id) => /^claude-/i.test(id)) || models[0];
  }
  const preferred = models.find((id) => !/(image|video|kling|seedance|midjourney|speech|tts|audio|wan|happyhorse|avatar|lip-sync|whisper|embedding)/i.test(id));
  return preferred || models[0];
}

function printHumanReport(report) {
  console.log('=== LLM Gateway 429 & TTFT Verification Report ===');
  console.log(`Timestamp : ${report.timestamp}`);
  console.log(`Base URL  : ${report.target.baseUrl}`);
  console.log(`Protocol  : ${report.target.protocol}`);
  console.log(`Node.js   : ${report.runtime.node}`);
  console.log('');

  if (report.modelsDiscovery) {
    const m = report.modelsDiscovery;
    console.log(`[1] Key Scope Discovery (GET ${report.target.modelsUrl})`);
    console.log(`    HTTP ${m.status} | ${m.latencyMs} ms | Models visible to key: ${m.modelCount ?? 0}`);
    if (m.ok) {
      const sample = m.models.slice(0, 8).join(', ');
      console.log(`    Sample IDs: ${sample}${m.models.length > 8 ? ` (+${m.models.length - 8} more)` : ''}`);
    } else {
      console.log(`    Error     : ${m.error?.code || m.error?.type || 'unknown'} — ${m.error?.message || ''}`);
      console.log(`    Diagnosis : [${m.diagnosis.category}] ${m.diagnosis.guidance}`);
    }
    console.log('');
  }

  if (!report.selectedModel) {
    console.log('No model selected or discovered. Pass --model <exact-id> from GET /v1/models.');
    return;
  }

  console.log(`[2] Target Model: ${report.selectedModel}${report.modelInKeyScope === false ? ' (WARNING: not listed in GET /models)' : ''}`);
  console.log('');

  for (const iter of report.iterations) {
    const ns = iter.nonStreaming;
    const st = iter.streaming;
    console.log(`--- Run ${iter.run}/${report.iterations.length} ---`);
    console.log(
      `  Non-streaming : HTTP ${ns.status} | total=${ns.totalMs} ms | status=${ns.ok ? 'OK' : ns.diagnosis.category}` +
      (ns.retryAfter ? ` | Retry-After=${ns.retryAfter.raw}` : '') +
      (ns.requestId ? ` | req=${ns.requestId}` : ''),
    );
    if (!ns.ok) {
      console.log(`    Error       : code=${ns.error?.code || '-'} type=${ns.error?.type || '-'} msg=${ns.error?.message || '-'}`);
      console.log(`    Failover    : pre_ttft_safe=${ns.diagnosis.preTtftFailoverSafe} | ${ns.diagnosis.guidance}`);
    }

    console.log(
      `  Streaming SSE : HTTP ${st.status} | TTFT=${st.ttftMs != null ? `${st.ttftMs} ms` : 'n/a'} | total=${st.totalMs} ms | chunks=${st.chunkCount} | stream=${st.streamStatus || (st.ok ? 'ok' : st.diagnosis.category)}` +
      (st.retryAfter ? ` | Retry-After=${st.retryAfter.raw}` : '') +
      (st.requestId ? ` | req=${st.requestId}` : ''),
    );
    if (!st.ok) {
      console.log(`    Error       : code=${st.error?.code || '-'} type=${st.error?.type || '-'} msg=${st.error?.message || '-'}`);
      console.log(`    Failover    : pre_ttft_safe=${st.diagnosis.preTtftFailoverSafe} | ${st.diagnosis.guidance}`);
    }
  }

  if (report.summary) {
    console.log('');
    console.log('[3] Summary (measured from this client host)');
    if (report.summary.streamingTtftMs) {
      const s = report.summary.streamingTtftMs;
      console.log(`    Streaming TTFT  : min=${s.min} ms | median=${s.median} ms | max=${s.max} ms (n=${s.samples})`);
    }
    if (report.summary.streamingTotalMs) {
      const s = report.summary.streamingTotalMs;
      console.log(`    Streaming Total : min=${s.min} ms | median=${s.median} ms | max=${s.max} ms (n=${s.samples})`);
    }
    if (report.summary.nonStreamingTotalMs) {
      const s = report.summary.nonStreamingTotalMs;
      console.log(`    Non-Stream Total: min=${s.min} ms | median=${s.median} ms | max=${s.max} ms (n=${s.samples})`);
    }
    console.log(`    429/529 hits    : ${report.summary.rateLimitOrOverloadHits} | Pre-TTFT failover candidates: ${report.summary.preTtftFailoverCandidates}`);
  }
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Argument error: ${err.message}\nRun "node bench.mjs --help" for usage.`);
    process.exit(2);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const apiKey = process.env.LLM_API_KEY || process.env.HOPBASE_API_KEY || '';
  if (!apiKey) {
    console.error(
      'Missing API key. Set LLM_API_KEY (or HOPBASE_API_KEY) in your local environment:\n' +
      '  export LLM_API_KEY="sk-your-key"\n' +
      '  node bench.mjs --help',
    );
    process.exit(2);
  }

  if (opts.skipModels && !opts.model) {
    console.error('When using --skip-models you must also specify --model <exact-model-id>.');
    process.exit(2);
  }

  const endpoints = normalizeEndpoints(opts.baseUrl, opts.protocol);
  const report = {
    timestamp: new Date().toISOString(),
    runtime: { node: process.version, platform: process.platform, arch: process.arch },
    target: {
      baseUrl: endpoints.displayBaseUrl,
      protocol: opts.protocol,
      modelsUrl: endpoints.modelsUrl,
      probeUrl: endpoints.probeUrl,
    },
    modelsDiscovery: null,
    selectedModel: opts.model,
    modelInKeyScope: null,
    iterations: [],
    summary: null,
  };

  if (!opts.skipModels) {
    report.modelsDiscovery = await discoverModels(endpoints.modelsUrl, apiKey, opts.protocol, opts.timeoutMs);
    if (report.modelsDiscovery.ok) {
      if (!report.selectedModel) {
        report.selectedModel = pickDefaultModel(report.modelsDiscovery.models, opts.protocol);
      }
      if (report.selectedModel) {
        report.modelInKeyScope = report.modelsDiscovery.models.includes(report.selectedModel);
      }
    }
  }

  if (report.selectedModel) {
    for (let r = 1; r <= opts.runs; r++) {
      const nonStreaming = await runNonStreamingProbe(
        endpoints.probeUrl,
        apiKey,
        opts.protocol,
        report.selectedModel,
        opts.prompt,
        opts.maxTokens,
        opts.timeoutMs,
      );
      const streaming = await runStreamingProbe(
        endpoints.probeUrl,
        apiKey,
        opts.protocol,
        report.selectedModel,
        opts.prompt,
        opts.maxTokens,
        opts.timeoutMs,
      );
      report.iterations.push({ run: r, nonStreaming, streaming });
    }

    const allProbes = report.iterations.flatMap((i) => [i.nonStreaming, i.streaming]);
    report.summary = {
      nonStreamingTotalMs: summarizeNumbers(report.iterations.filter((i) => i.nonStreaming.ok).map((i) => i.nonStreaming.totalMs)),
      streamingTtftMs: summarizeNumbers(report.iterations.filter((i) => i.streaming.ttftMs != null).map((i) => i.streaming.ttftMs)),
      streamingTotalMs: summarizeNumbers(report.iterations.filter((i) => i.streaming.ok).map((i) => i.streaming.totalMs)),
      rateLimitOrOverloadHits: allProbes.filter((p) => p.status === 429 || p.status === 529).length,
      preTtftFailoverCandidates: allProbes.filter((p) => !p.ok && p.diagnosis?.preTtftFailoverSafe).length,
    };
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanReport(report);
  }

  const allOk =
    (!report.modelsDiscovery || report.modelsDiscovery.ok) &&
    report.iterations.length > 0 &&
    report.iterations.every((i) => i.nonStreaming.ok && i.streaming.ok);

  process.exit(allOk ? 0 : 1);
}

main().catch((err) => {
  console.error(`Unexpected error: ${err?.message || err}`);
  process.exit(1);
});
