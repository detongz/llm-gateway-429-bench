# llm-gateway-429-bench

Zero-dependency Node.js 18+ CLI & Python 3 catalog sync tool for verifying **LLM gateway TTFT (Time To First Token)**, **SSE streaming integrity**, **HTTP 429 / 529 Pre-TTFT failover classification**, **API key scope (`GET /v1/models`)**, and **live public model pricing** from your own host or VPC—paired with sanitized multi-model coding-agent failover recipes (**Claude Code, Codex CLI, Cursor, OpenCode, DeepSeek Harness `dsh`, Magpie-style routing**) and **2026 Video Generation API pricing & async starter snippets** (**Seedance 2.5/2.0, Kling 4.0/Avatar, Alibaba Wan 3.0 & HappyHorse 1.1, MiniMax Hailuo H3**).

> **Partner disclosure & top-up note:** `bench.mjs` works with any OpenAI- or Anthropic-compatible gateway (no referral required). This [partner sign-in link](https://api.hop-base.com/login?inv=d8cb8ays&utm_source=github&utm_medium=readme&utm_campaign=github_tools_oss&utm_content=llm_gateway_429_bench) is a disclosed referral link that may earn the maintainer a referral commission at no extra cost to you; your prices and billing are unchanged. Prefer no referral code? Use [Standard sign-in](https://api.hop-base.com/login). Free checks (`GET /v1/models` and the public pricing catalog) cost **$0**; if you choose a paid generation, self-paid top-ups showed a **$10 minimum deposit** (**$10.67** by card including a $0.67 fee in a Dec 23, 2026 checkout preview—check your live console checkout), billed separately from per-usage generation charges.

## New in `v0.2.0`: Live Catalog Pricing & Failover Guides

| Resource | What It Covers |
| --- | --- |
| [`docs/video-api-pricing-2026.md`](docs/video-api-pricing-2026.md) | Live-synced **Video Generation API Pricing Matrix** (Seedance 2.5/2.0, Kling 4.0/3.0/Avatar/Lip Sync, Wan 3.0 & HappyHorse 1.1, MiniMax Hailuo H3) + copy-paste zero-dependency Python 3 & cURL async polling snippets with `usage.cost_usd` reconciliation |
| [`docs/coding-agent-429-failover.md`](docs/coding-agent-429-failover.md) | Zero-fluff **3-line `.env` 429/529 failover recipes** for **Claude Code** (including the `ANTHROPIC_BASE_URL` no-`/v1` gotcha), **Codex CLI**, **Cursor**, and **OpenCode**, plus live Frontier Coding LLM pricing & DeepSeek V4.1 Flash off-peak schedule |
| [`scripts/sync_catalog_pricing.py`](scripts/sync_catalog_pricing.py) | Zero-dependency Python 3 stdlib script that fetches public `GET https://api.hop-base.com/api/v1/models/pricing` (no API key needed) and emits or refreshes UTC-timestamped Markdown pricing tables |

```bash
# Generate fresh UTC-timestamped Video + Frontier Coding pricing tables straight from the live API
python3 scripts/sync_catalog_pricing.py --mode all
# Or refresh docs in place:
python3 scripts/sync_catalog_pricing.py \
  --update-markers docs/video-api-pricing-2026.md \
  --update-markers docs/coding-agent-429-failover.md
```

> **Hong Kong & APAC Quick Notes（香港繁體速覽）**
> - **實測優先、絕不虛構數據**：香港、新加坡、東京與歐美機房到不同 AI 網關的實際延遲（TTFT）及串流穩定性差異極大，請直接在本機或部署 VPC 執行 `node bench.mjs` 取得真實數據。
> - **新加坡節點與錯峰策略**：配置模板已內建 `deepseek-v4.1-flash-1214`（12 月新版）及 `deepseek-v4.1-flash-1017-sg`（新加坡機房獨立分組，按 DeepSeek 官方工作日 09:00–12:00 / 14:00–18:00 北京時間外錯峰半價計費）。
> - **429 / 529 熔斷核查**：腳本自動解析 `Retry-After` 與 `error.code`，區分「首字輸出前可安全切備援（Pre-TTFT failover）」與「串流中途斷線」，避免 Agent 重複執行副作用。

---

## Why this repository exists

When running coding agents (Claude Code, Codex CLI, DeepSeek Harness) or production API services from Hong Kong, Singapore, or global cloud regions, static marketing claims and vendor status pages rarely tell you what your client actually experiences:

1. **Key-scope mismatch (`404 model_not_found`)**: Multi-group enterprise keys only expose the models attached to their plan groups. Calling unverified model names wastes debugging time.
2. **Pre-TTFT vs. mid-stream failures**: An HTTP `429` (`user_concurrency_limit`, `apikey_concurrency_limit`, or upstream rate limit) or `529` before the first token arrives is safely failover-eligible; a stream truncated after partial tokens is not.
3. **Protocol surface gotchas**: Anthropic Messages expects `ANTHROPIC_BASE_URL` **without** `/v1`, while OpenAI Chat Completions and Codex Responses API expect `OPENAI_BASE_URL` **with** `/v1`.

`bench.mjs` uses **only Node.js 18+ built-ins** (`fetch`, `AbortController`, `node:perf_hooks`)—no `npm install`, no hidden telemetry, and **no fabricated benchmark numbers or SLA promises**. Every number comes directly from your own network path.

---

## Quick Start: Benchmarking Claude Code & OpenAI-Compatible Gateways

Zero `npm install`, zero telemetry, **Node.js 18+** built-ins only (`fetch`, `AbortController`, `node:perf_hooks`). Works against **any** OpenAI-compatible or Anthropic-compatible gateway.

### Protocol Base URL Gotcha (Top Cause of HTTP 404)

| Surface / Tool | Correct Base URL | Wrong Base URL (404) | Endpoint Hit |
| --- | --- | --- | --- |
| **Claude Code / Anthropic SDK** (`--protocol anthropic`) | `https://api.hop-base.com` *(**no `/v1`**)* | ~~`https://api.hop-base.com/v1`~~ → `/v1/v1/messages` | `POST /v1/messages` |
| **OpenAI SDK / Codex CLI / Cursor / OpenCode** (`--protocol openai`) | `https://api.hop-base.com/v1` *(**with `/v1`**)* | ~~`https://api.hop-base.com`~~ | `POST /v1/chat/completions`, `/v1/responses` |

*(Exception: `@ai-sdk/anthropic` expects `/v1` because it appends `/messages` instead of `/v1/messages`. For **Claude Code** itself, `ANTHROPIC_BASE_URL` must **never** include `/v1`.)*

### 1. Benchmark Claude Code / Anthropic Messages Gateway (no `/v1`)

```bash
export LLM_API_KEY="sk-your-claude-key"
export LLM_BASE_URL="https://api.hop-base.com"   # NO /v1 suffix

node bench.mjs --protocol anthropic --model claude-sonnet-5-5 --runs 3
```

### 2. Benchmark OpenAI-Compatible Gateway (with `/v1`)

```bash
export LLM_API_KEY="sk-your-key"
export LLM_BASE_URL="https://api.hop-base.com/v1"

# Step 1: GET /v1/models (verifies key scope & auto-picks first chat model)
# Step 2: Non-streaming POST /v1/chat/completions
# Step 3: Streaming SSE POST /v1/chat/completions (TTFT, total latency, [DONE] check)
node bench.mjs
```

### 3. Benchmark APAC / Singapore DeepSeek V4.1 Flash (multi-run)

```bash
LLM_API_KEY="sk-your-key" node bench.mjs \
  --model deepseek-v4.1-flash-1017-sg \
  --runs 3
```

### 4. Side-by-Side JSON Comparison Across Two Gateways

```bash
LLM_API_KEY="sk-provider-a" LLM_BASE_URL="https://api.hop-base.com/v1" \
  node bench.mjs --model deepseek-v4.1-flash-1214 --runs 5 --json > provider-a.json

LLM_API_KEY="sk-provider-b" LLM_BASE_URL="https://api.other-gateway.example/v1" \
  node bench.mjs --model deepseek-chat --runs 5 --json > provider-b.json
```

---

## Pre-TTFT 429 vs. Mid-Stream Timeout (Why Retry Strategy Matters)

When running coding agents (Claude Code, Codex CLI, DeepSeek Harness), treating every error the same corrupts edits or replays tool calls:

| Failure Mode | Stream State | Safe Action | How `bench.mjs` Classifies It |
| --- | --- | --- | --- |
| **HTTP `429` / `529` / `5xx` before first token** | Zero text or tool chunks emitted | **Safe to fail over** immediately to backup upstream/key (`preTtftFailoverSafe: true`), respecting `Retry-After` if retrying same upstream | Parses `Retry-After`, OpenAI `error.code` (`user_concurrency_limit`, `apikey_concurrency_limit`), and Anthropic `error.type` |
| **Mid-stream timeout / reset / missing `[DONE]` or `message_stop`** | Partial tokens or tool call deltas already received | **Do NOT silently retry/replay** to another provider — surface error or ask user before re-running side-effecting tool calls | Flags `preTtftFailoverSafe: false` and marks incomplete SSE termination |

*(See [`docs/coding-agent-429-failover.md`](docs/coding-agent-429-failover.md) for 3-line `.env` failover templates for Claude Code, Codex CLI, Cursor, and OpenCode.)*

---

## Dec 2026 Verified LLM Pricing Snapshot (Live API, `2026-12-21`)

Official USD **per 1M tokens** synced directly from `GET https://api.hop-base.com/api/v1/models/pricing` on **`2026-12-21`** (all 99 token-priced chat/coding models verified unchanged vs. `2026-12-17`). No fabricated benchmark latencies or throughput claims — run `node bench.mjs` from your own host/VPC to measure TTFT.

| Model ID | Vendor | Context | Input / 1M | Cached / 1M | Output / 1M | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `deepseek-v4.1-flash-1214` | DeepSeek | 1M | `$0.294118` | `$0.005882` | `$1.1765` | Off-peak 50% off (outside Mon–Fri 09–12 / 14–18 BJT) |
| `deepseek-v4.1-flash-1017-sg` | DeepSeek | 1M | `$0.294118` | `$0.005882` | `$1.1765` | Singapore DC group; same off-peak schedule |
| `deepseek-v4-pro` | DeepSeek | 1M | `$1.3235` | `$0.044118` | `$3.9706` | Flat all-day rate (CNY 9 / 0.3 / 27 @ fx 6.8) |
| `claude-haiku-5-5` | Anthropic | 1M | `$0.1` | `$0.01` | `$0.5` | Anthropic Messages (no `/v1`) |
| `claude-sonnet-5-5` | Anthropic | 1M | `$2` | `$0.1` | `$10` | Anthropic Messages (no `/v1`) |
| `claude-opus-5-5` | Anthropic | 1M | `$4` | `$0.2` | `$20` | Anthropic Messages (no `/v1`) |
| `gpt-6.1-terra` | OpenAI | 1.05M | `$1` | `$0.05` | `$5` | `>272K`: in ×2, out ×1.5 |
| `gpt-6.2-sol` | OpenAI | 1.05M | `$2` | `$0.1` | `$10` | `>272K`: in ×2, out ×1.5 |
| `gpt-6.3-astra` | OpenAI | 1.05M | `$8` | `$0.4` | `$40` | `>272K`: in ×2, out ×1.5 |
| `gemini-3.8-flash` | Google | 1.05M | `$0.75` | `$0.075` | `$3.75` | Flat rate |
| `gemini-4-argon` | Google | 1.05M | `$4` | `$0.2` | `$20` | Flat rate |
| `qwen4-max` | Alibaba | 1M | `$1.4706` | `$0.073529` | `$4.4118` | Flat rate |
| `glm-5.4` | Zhipu | 1M | `$1.4` | `$0.26` | `$4.4` | Flat rate |
| `grok-4.7` | xAI | 500K | `$2` | `$0.5` | `$6` | `>200K`: in ×2, out ×2 |

> Full 99-model coding/reasoning table: [`docs/coding-agent-429-failover.md`](docs/coding-agent-429-failover.md) · Full 38-model video table: [`docs/video-api-pricing-2026.md`](docs/video-api-pricing-2026.md).

---

## What `bench.mjs` Checks & Classifies

| Check | What is measured / verified |
| --- | --- |
| **Key Scope (`GET /models`)** | HTTP status, discovery latency, model count visible to the key, and whether `--model` is inside the key's allowlist |
| **Non-Streaming Probe** | End-to-end client latency (ms), HTTP status, `x-request-id`, response model ID, and usage object |
| **Streaming SSE Probe** | Client-side **TTFT** (first text or `reasoning_content` / `thinking` delta), total stream duration, chunk count, and stream termination (`[DONE]` / `finish_reason` / `message_stop`) |
| **429 / 529 & Error Diagnostics** | Parses `Retry-After` (seconds or HTTP-date), OpenAI `error.code` / `error.type`, and Anthropic `error.type`; flags `preTtftFailoverSafe: true` when a `429`, `529`, or `5xx` occurs before any token is emitted |

---

## Live Public Endpoint Connectivity (TLS + TTFB) & Catalog Probe Snapshot

> **Scope & Honesty Notice**: The table below records a real **unauthenticated public-endpoint connectivity (DNS / TCP / TLS / HTTP TTFB) and live catalog probe** executed from a single macOS client host on **`2026-12-17T04:39:08Z`** (`curl` + Node.js `v18.20.7`). It measures network reachability, auth-contract error shape, and live public catalog metadata only — **it is NOT an authenticated LLM streaming TTFT benchmark or HTTP 429 rate-limit measurement**. To measure real streaming TTFT and 429/529 failover behavior from your own host or VPC, run `bench.mjs` with your own API key (see [Reproducing a Full Streaming TTFT + 429 Test](#reproducing-a-full-streaming-ttft--429-test) below).

### 1. Public Endpoint TLS & HTTP TTFB Probe (`2026-12-17T04:39:08Z`)

| Endpoint | Purpose | HTTP Status | DNS | TCP | TLS Handshake | HTTP TTFB | Total | Payload |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET https://api.hop-base.com/api/v1/models/pricing` | Public live model & pricing catalog | `200` | `2.7 ms` | `3.3 ms` | `1002.4 ms` | `1221.4 ms` | `1539.5 ms` | `52,708 B` |
| `GET https://api.hop-base.com/v1/models` *(unauthenticated)* | API gateway reachability & auth-error contract (`missing_api_key`) | `401` | `2.8 ms` | `3.5 ms` | `738.2 ms` | `963.1 ms` | `963.6 ms` | `94 B` |
| `GET https://hop-base.com/llms.txt` | Machine-readable integration contract | `200` | `14.2 ms` | `14.8 ms` | `744.0 ms` | `1008.4 ms` | `1540.1 ms` | `93,421 B` |
| `GET https://hop-base.com/zh-tw/` | Traditional Chinese official docs portal | `200` | `4.3 ms` | `5.1 ms` | `761.3 ms` | `1004.5 ms` | `1538.0 ms` | `97,677 B` |

- Unauthenticated `GET https://api.hop-base.com/v1/models` live response body: `{"error":{"code":"missing_api_key","message":"Missing API key","type":"authentication_error"}}`
- Live catalog count returned by `GET https://api.hop-base.com/api/v1/models/pricing`: **189 catalog entries (176 unique model IDs)** across 9 platform groups (`openai`: 92, `kling`: 27, `gemini`: 22, `seedance`: 17, `claude`: 13, `bailian`: 7, `minimax`: 6, `doubao`: 3, `typesafe`: 2).

### 2. Live Catalog Pricing Fields Sampled (`2026-12-17T04:39:08Z`)

| Model ID | Name | Category / Unit | Capabilities | Exact Live Pricing Fields Returned by API |
| --- | --- | --- | --- | --- |
| `deepseek-v4.1-flash-1214` | DeepSeek V4.1 Flash 1214 | `chat` / `token` (`context_window: 1000000`) | `chat`, `reasoning` | `input: 0.29411764705882354`, `cached_input: 0.0058823529411764705`, `output: 1.1764705882352942`, `list_price: {"currency":"CNY","fx":6.8,"input":2,"cached_input":0.04,"output":8}` |
| `kling-v4` | Kling 4.0 | `video` / `second` | `video_generation` | `video_tokens: {"1080p_audio_noref": 0.22058823529411764, "1080p_silent_noref": 0.22058823529411764, "720p_audio_noref": 0.14705882352941177, "720p_silent_noref": 0.14705882352941177}` |

### Exact Reproduction Commands

#### Reproduce the public connectivity & catalog probe (no API key required)

```bash
date -u '+%Y-%m-%dT%H:%M:%SZ'
for url in \
  "https://api.hop-base.com/api/v1/models/pricing" \
  "https://api.hop-base.com/v1/models" \
  "https://hop-base.com/llms.txt" \
  "https://hop-base.com/zh-tw/"
do
  curl -sS -o /dev/null -w "%{url_effective} | HTTP %{http_code} | dns=%{time_namelookup}s | tcp=%{time_connect}s | tls=%{time_appconnect}s | ttfb=%{time_starttransfer}s | total=%{time_total}s | bytes=%{size_download}\n" "$url"
done

node --input-type=module -e '
const res = await fetch("https://api.hop-base.com/api/v1/models/pricing");
const json = await res.json();
const all = json.data.flatMap(g => g.models);
console.log({ totalEntries: all.length, uniqueIds: new Set(all.map(m => m.id)).size });
console.log(all.filter(m => m.id === "deepseek-v4.1-flash-1214" || m.id === "kling-v4"));
'
```

#### Reproducing a Full Streaming TTFT + 429 Test

To measure real authenticated model-generation **TTFT**, SSE `[DONE]` / `message_stop` integrity, and **HTTP 429 / 529 Pre-TTFT failover classification** from your own network path, create an API key on your gateway of choice (see [Console Access and Disclosure](#console-access-and-disclosure) below for HopBase partner and standard sign-in links, or use any other OpenAI/Anthropic-compatible gateway) and run:

```bash
# OpenAI-compatible streaming TTFT + 429/529 check (5 iterations, JSON output)
LLM_API_KEY="sk-your-key" LLM_BASE_URL="https://api.hop-base.com/v1" \
  node bench.mjs --model deepseek-v4.1-flash-1214 --runs 5 --json > ttft-report.json

# Anthropic Messages surface (Claude Code compatible — base URL without /v1)
LLM_API_KEY="sk-your-claude-key" LLM_BASE_URL="https://api.hop-base.com" \
  node bench.mjs --protocol anthropic --model claude-sonnet-5 --runs 3
```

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

- **Official Traditional Chinese Docs（繁體中文官方文件）**: [https://hop-base.com/zh-tw/](https://hop-base.com/zh-tw/)
- **Official `llms.txt` Integration Contract**: [https://hop-base.com/llms.txt](https://hop-base.com/llms.txt)
- **Live Public Model & Pricing JSON**: [https://api.hop-base.com/api/v1/models/pricing](https://api.hop-base.com/api/v1/models/pricing)
- **OpenAPI 3.1 Specification**: [https://hop-base.com/openapi.json](https://hop-base.com/openapi.json)
- **Official MCP Registry**: `com.hop-base/mcp` (`POST https://api.hop-base.com/mcp`, read-only balance, key info, model catalog, usage, and docs search)
  - Verify in registry: [https://registry.modelcontextprotocol.io/v0.1/servers?search=hop-base](https://registry.modelcontextprotocol.io/v0.1/servers?search=hop-base)
- **Reproducible Verification Methodology**:
  - [How LLM Gateways Survive High Concurrency](https://hop-base.com/blog/how-llm-gateways-survive-high-concurrency)
  - [Measuring LLM API Performance & TTFT](https://hop-base.com/blog/measuring-llm-api-performance-ttft)

---

## Console Access and Disclosure

- **Console Sign-In (HopBase, optional)**: Create an account / get an API key via the [HopBase partner link](https://api.hop-base.com/login?inv=d8cb8ays&utm_source=github&utm_medium=readme&utm_campaign=github_tools_oss&utm_content=llm_gateway_429_bench) (disclosed referral link—may earn the maintainer a commission; your pricing and billing are unchanged) or via [Standard sign-in](https://api.hop-base.com/login) (no referral code). New accounts follow the registration/sign-in prompts shown on the console page.
  - **Free first**: `GET /v1/models` (key scope check) and `GET https://api.hop-base.com/api/v1/models/pricing` (public catalog) cost **$0** and generate nothing.
  - **Minimum top-up vs. usage charges**: If balance or approved test credits do not cover a paid run, self-paid top-ups showed a **$10 minimum deposit** in a Dec 23, 2026 card checkout preview (**$10.67** charged by card including a $0.67 fee—check your live [top-up page](https://api.hop-base.com/plugins/payment-epay/recharge) for current terms), separate from per-token / per-second generation charges.
- **Gateway Agnostic**: `bench.mjs` works with **any** OpenAI-compatible or Anthropic-compatible API endpoint by changing `LLM_BASE_URL` and `LLM_API_KEY`.
- **No Fabricated Metrics**: This repository intentionally ships zero fabricated LLM streaming TTFT benchmarks, 429 rates, or uptime SLA claims. The public snapshot above records only unauthenticated TLS/HTTP TTFB and live catalog metadata with an exact UTC timestamp and reproduction commands. Always run `bench.mjs` from your own target deployment region and inspect your own `GET /v1/models` and console usage records.

## License

MIT — see [`LICENSE`](LICENSE).
