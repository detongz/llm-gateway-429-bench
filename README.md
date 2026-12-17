# llm-gateway-429-bench

Zero-dependency Node.js 18+ CLI for verifying **LLM gateway TTFT (Time To First Token)**, **SSE streaming integrity**, **HTTP 429 / 529 Pre-TTFT failover classification**, and **API key scope (`GET /v1/models`)** from your own host or VPC—paired with sanitized multi-model agent config templates for **Claude Code, Codex CLI, DeepSeek Harness (`dsh`), Magpie-style fallback routing, and Kling async video**.

> **Hong Kong & APAC Quick Notes（香港繁體速覽）**
> - **實測優先、絕不虛構數據**：香港、新加坡、東京與歐美機房到不同 AI 網關的實際延遲（TTFT）及串流穩定性差異極大，請直接在本機或部署 VPC 執行 `node bench.mjs` 取得真實數據。
> - **新加坡節點與錯峰策略**：配置模板已內建 `deepseek-v4.1-flash-1214`（12 月新版）及 `deepseek-v4.1-flash-1017-sg`（新加坡機房獨立分組，按 DeepSeek 官方工作日 09:00–12:00 / 14:00–18:00 北京時間外錯峰半價計費）。
> - **429 / 529 熔斷核查**：腳本自動解析 `Retry-After` 與 `error.code`，區分「首字輸出前可安全切備援（Pre-TTFT failover）」與「串流中途斷線」，避免 Agent 重複執行副作用。
> - **透明利益披露**：文中若使用 [https://hop-base.com/?inv=d8cb8ays](https://hop-base.com/?inv=d8cb8ays) 為合作推廣連結（不影響用戶原有定價與帳單）；你亦可直接使用純淨官方入口 [https://hop-base.com/](https://hop-base.com/) 並指向任何 OpenAI / Anthropic 相容網關進行對比測試。

---

## Why this repository exists

When running coding agents (Claude Code, Codex CLI, DeepSeek Harness) or production API services from Hong Kong, Singapore, or global cloud regions, static marketing claims and vendor status pages rarely tell you what your client actually experiences:

1. **Key-scope mismatch (`404 model_not_found`)**: Multi-group enterprise keys only expose the models attached to their plan groups. Calling unverified model names wastes debugging time.
2. **Pre-TTFT vs. mid-stream failures**: An HTTP `429` (`user_concurrency_limit`, `apikey_concurrency_limit`, or upstream rate limit) or `529` before the first token arrives is safely failover-eligible; a stream truncated after partial tokens is not.
3. **Protocol surface gotchas**: Anthropic Messages expects `ANTHROPIC_BASE_URL` **without** `/v1`, while OpenAI Chat Completions and Codex Responses API expect `OPENAI_BASE_URL` **with** `/v1`.

`bench.mjs` uses **only Node.js 18+ built-ins** (`fetch`, `AbortController`, `node:perf_hooks`)—no `npm install`, no hidden telemetry, and **no fabricated benchmark numbers or SLA promises**. Every number comes directly from your own network path.

---

## Quick Start (Reproducible Self-Test)

### Requirements

- Node.js **18.0+** (`node -v`)
- An API key for any OpenAI-compatible or Anthropic-compatible gateway (defaults to `https://api.hop-base.com/v1`)

### 1. Inspect CLI options

```bash
node bench.mjs --help
```

### 2. Run an OpenAI-compatible verification probe

```bash
export LLM_API_KEY="sk-your-key"
export LLM_BASE_URL="https://api.hop-base.com/v1"

# Step 1: GET /v1/models (verifies key scope & auto-picks first chat model)
# Step 2: Non-streaming POST /v1/chat/completions
# Step 3: Streaming SSE POST /v1/chat/completions (TTFT, total latency, [DONE] check)
node bench.mjs
```

### 3. Benchmark a specific model over multiple iterations (e.g. APAC / Singapore DeepSeek)

```bash
LLM_API_KEY="sk-your-key" node bench.mjs \
  --model deepseek-v4.1-flash-1017-sg \
  --runs 3
```

### 4. Verify Anthropic Messages protocol (Claude Code surface — no `/v1` in Base URL)

```bash
LLM_API_KEY="sk-your-claude-key" \
LLM_BASE_URL="https://api.hop-base.com" \
  node bench.mjs --protocol anthropic --model claude-sonnet-5 --runs 3
```

### 5. Export JSON for CI or multi-gateway comparison

```bash
LLM_API_KEY="sk-provider-a" LLM_BASE_URL="https://api.hop-base.com/v1" \
  node bench.mjs --model deepseek-v4.1-flash-1214 --runs 5 --json > provider-a.json

LLM_API_KEY="sk-provider-b" LLM_BASE_URL="https://api.other-gateway.example/v1" \
  node bench.mjs --model deepseek-chat --runs 5 --json > provider-b.json
```

---

## What `bench.mjs` Checks & Classifies

| Check | What is measured / verified |
| --- | --- |
| **Key Scope (`GET /models`)** | HTTP status, discovery latency, model count visible to the key, and whether `--model` is inside the key's allowlist |
| **Non-Streaming Probe** | End-to-end client latency (ms), HTTP status, `x-request-id`, response model ID, and usage object |
| **Streaming SSE Probe** | Client-side **TTFT** (first text or `reasoning_content` / `thinking` delta), total stream duration, chunk count, and stream termination (`[DONE]` / `finish_reason` / `message_stop`) |
| **429 / 529 & Error Diagnostics** | Parses `Retry-After` (seconds or HTTP-date), OpenAI `error.code` / `error.type`, and Anthropic `error.type`; flags `preTtftFailoverSafe: true` when a `429`, `529`, or `5xx` occurs before any token is emitted |

---

## Ready-to-Use Sanitized Config Templates (`configs/`)

All templates are strictly aligned with HopBase's machine-readable integration contract ([https://hop-base.com/llms.txt](https://hop-base.com/llms.txt)) and live public catalog ([https://api.hop-base.com/api/v1/models/pricing](https://api.hop-base.com/api/v1/models/pricing)). No secrets are embedded.

| File | Target Tool / Workflow | Key Protocol Detail |
| --- | --- | --- |
| [`configs/claude-code.env.example`](configs/claude-code.env.example) | Claude Code | `ANTHROPIC_BASE_URL=https://api.hop-base.com` (**no `/v1`**) + optional MCP server registration |
| [`configs/codex-and-openai.env.example`](configs/codex-and-openai.env.example) | Codex CLI & OpenAI SDK | `OPENAI_BASE_URL=https://api.hop-base.com/v1` (`wire_api = "responses"` for Codex CLI) |
| [`configs/deepseek-harness-dsh.json`](configs/deepseek-harness-dsh.json) | DeepSeek Harness (`dsh`) | Includes `deepseek-v4.1-flash-1214` (Dec 2026 release) and `deepseek-v4.1-flash-1017-sg` (Singapore DC + off-peak half-price schedule) |
| [`configs/magpie-fallback.json`](configs/magpie-fallback.json) | Subscription + Gateway Fallback | Pre-TTFT `429`/`529`/`5xx` failover chain from primary upstream to HopBase |
| [`configs/kling-v4-async-video.sh`](configs/kling-v4-async-video.sh) | Kling Video & Digital Human | `POST /v1/video/generate` (`kling-v4` / `kling-avatar`) + `GET /v1/video/tasks/{task_id}` polling + `usage.cost_usd` cost reconciliation |

---

## Official Machine-Readable Contracts & MCP Registry

- **Official `llms.txt` Integration Contract**: [https://hop-base.com/llms.txt](https://hop-base.com/llms.txt)
- **Live Public Model & Pricing JSON**: [https://api.hop-base.com/api/v1/models/pricing](https://api.hop-base.com/api/v1/models/pricing)
- **OpenAPI 3.1 Specification**: [https://hop-base.com/openapi.json](https://hop-base.com/openapi.json)
- **Official MCP Registry**: `com.hop-base/mcp` (`POST https://api.hop-base.com/mcp`, read-only balance, key info, model catalog, usage, and docs search)
  - Verify in registry: [https://registry.modelcontextprotocol.io/v0.1/servers?search=hop-base](https://registry.modelcontextprotocol.io/v0.1/servers?search=hop-base)
- **Reproducible Verification Methodology**:
  - [How LLM Gateways Survive High Concurrency](https://hop-base.com/blog/how-llm-gateways-survive-high-concurrency)
  - [Measuring LLM API Performance & TTFT](https://hop-base.com/blog/measuring-llm-api-performance-ttft)

---

## Disclosure & Neutrality

- **Transparent Partner Disclosure**: [https://hop-base.com/?inv=d8cb8ays](https://hop-base.com/?inv=d8cb8ays) is a partner/referral link. Using it does **not** increase or alter your pricing or billing terms. You can also visit the plain canonical homepage at [https://hop-base.com/](https://hop-base.com/).
- **Gateway Agnostic**: `bench.mjs` works with **any** OpenAI-compatible or Anthropic-compatible API endpoint by changing `LLM_BASE_URL` and `LLM_API_KEY`.
- **No Fabricated Metrics**: This repository intentionally ships zero hardcoded latency charts or uptime percentages. Always run the script from your own target deployment region and inspect your own `GET /v1/models` and console usage records.

## License

MIT — see [`LICENSE`](LICENSE).
