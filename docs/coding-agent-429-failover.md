# Coding Agent 429 / 529 Failover Guide (Claude Code, Codex CLI, Cursor, OpenCode)

Zero-fluff `.env` and provider config recipes to recover immediately when your primary coding-agent subscription or direct upstream hits **HTTP `429` (rate limit / concurrency cap)** or **HTTP `529` (overloaded)** — grounded strictly in HopBase's live API contract ([`https://hop-base.com/llms.txt`](https://hop-base.com/llms.txt)) and public catalog ([`https://api.hop-base.com/api/v1/models/pricing`](https://api.hop-base.com/api/v1/models/pricing)).

> **Transparent Disclosure**:
> - Partner / referral link: [https://api.hop-base.com/login?inv=d8cb8ays](https://api.hop-base.com/login?inv=d8cb8ays&utm_source=github&utm_medium=readme&utm_campaign=github_tools_oss&utm_content=llm_gateway_429_bench) *(partner disclosure: referral link; does not change your pricing or billing)*
> - Official direct pricing & docs: [https://hop-base.com/pricing](https://hop-base.com/pricing) · [https://hop-base.com/en/docs/getting-started/ai-agent](https://hop-base.com/en/docs/getting-started/ai-agent)
> - **Gateway Agnostic**: Every recipe and `node bench.mjs` check works with any OpenAI-compatible or Anthropic-compatible gateway by swapping the Base URL and API key.

---

## The #1 Protocol Gotcha: `ANTHROPIC_BASE_URL` Has **NO `/v1`**

| Protocol Surface | Correct Base URL | Wrong Base URL (causes 404) | Target Tools |
| --- | --- | --- | --- |
| **Anthropic Messages** (`/v1/messages`) | `https://api.hop-base.com` *(no `/v1`)* | ~~`https://api.hop-base.com/v1`~~ → sends `/v1/v1/messages` | **Claude Code**, Anthropic SDK, `dsh` (`anthropic-messages`) |
| **OpenAI Chat / Responses** (`/v1/chat/completions`, `/v1/responses`) | `https://api.hop-base.com/v1` *(with `/v1`)* | ~~`https://api.hop-base.com`~~ | **Codex CLI**, **Cursor**, **OpenCode**, OpenAI SDK, `dsh` (`openai-completions`) |
| **Gemini Native** (`/v1beta/models/...`) | `https://api.hop-base.com` *(no `/v1beta`)* | ~~`https://api.hop-base.com/v1beta`~~ | Gemini CLI, Antigravity CLI (`agy`), `google-genai` SDK |

> **Vercel AI SDK exception**: `@ai-sdk/anthropic` expects `baseURL: "https://api.hop-base.com/v1"` because that specific package appends `/messages` (not `/v1/messages`). For **Claude Code** and the official Anthropic SDKs, **never** append `/v1`.

---

## 3-Line `.env` Failover Recipes

Before switching any coding agent, verify which exact model IDs your API key's groups expose (prevents `404 model_not_found`):

```bash
curl -fsSL https://api.hop-base.com/v1/models -H "Authorization: Bearer $HOPBASE_API_KEY" | jq -r '.data[].id'
```

### 1. Claude Code (Anthropic Messages — **No `/v1`**)

Put these 3 lines in `.env.hopbase-claude` (never commit real keys) and `source .env.hopbase-claude` before running `claude`:

```dotenv
ANTHROPIC_BASE_URL=https://api.hop-base.com
ANTHROPIC_AUTH_TOKEN=sk-replace-with-your-hopbase-claude-key
ANTHROPIC_MODEL=claude-sonnet-5-5
```

- **Key-group note (from `ai-agent` docs)**: The `Claude Max (ccmax)` group works **only** inside the Claude Code client; for SDK / HTTP / editor traffic, attach a general Claude group (e.g., Claude Max Enterprise).
- **Verify TTFT & streaming before coding**:
  ```bash
  LLM_API_KEY="$ANTHROPIC_AUTH_TOKEN" LLM_BASE_URL="https://api.hop-base.com" \
    node bench.mjs --protocol anthropic --model claude-sonnet-5-5 --runs 3
  ```
- **Optional read-only MCP management server (`com.hop-base/mcp`)** for checking balance, key scope, usage, and model limits inside Claude Code:
  ```bash
  claude mcp add --transport http hopbase https://api.hop-base.com/mcp \
    --header "Authorization: Bearer $HOPBASE_API_KEY"
  ```

---

### 2. Codex CLI (OpenAI Responses API — **With `/v1`**)

3-line `.env`:

```dotenv
OPENAI_BASE_URL=https://api.hop-base.com/v1
OPENAI_API_KEY=sk-replace-with-your-hopbase-codex-key
HOPBASE_API_KEY=sk-replace-with-your-hopbase-codex-key
```

Minimal `~/.codex/config.toml` block (Codex CLI requires `wire_api = "responses"`):

```toml
model_provider = "hopbase"
model = "gpt-6.2-sol"

[model_providers.hopbase]
name = "HopBase"
base_url = "https://api.hop-base.com/v1"
env_key = "HOPBASE_API_KEY"
wire_api = "responses"
```

- **Multi-group automatic Azure → Codex failover**: On HopBase, a single API key can combine **GPT Official Direct (Azure)** with **Codex Plus** or **Codex Pro** (`gpt-6.1-sol`, `gpt-6-sol`, `gpt-6-luna`, `gpt-6-astra`, `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`, `gpt-5.5`). Azure is tried first; if Azure fails before emitting output, the gateway automatically switches to the Codex group on the same request.

---

### 3. Cursor (OpenAI-Compatible Override + Optional MCP)

3-line `.env` (for local scripts & Cursor MCP expansion):

```dotenv
OPENAI_BASE_URL=https://api.hop-base.com/v1
OPENAI_API_KEY=sk-replace-with-your-hopbase-key
HOPBASE_API_KEY=sk-replace-with-your-hopbase-key
```

In **Cursor Settings → Models**:
1. Enable **Override OpenAI Base URL** and set it to `https://api.hop-base.com/v1`.
2. Paste your `HOPBASE_API_KEY` into the OpenAI API Key field.
3. Add exact model IDs returned by `GET /v1/models` (for example `gpt-6.2-sol`, `deepseek-v4.1-flash-1214`, `gemini-3.8-flash`, or `qwen4-max`).

Optional `.cursor/mcp.json` (read-only HopBase balance / catalog / docs server):

```json
{
  "mcpServers": {
    "hopbase": {
      "url": "https://api.hop-base.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:HOPBASE_API_KEY}"
      }
    }
  }
}
```

---

### 4. OpenCode (Custom `@ai-sdk/openai-compatible` Provider)

3-line `.env` (export in shell or load via `direnv`):

```dotenv
HOPBASE_API_KEY=sk-replace-with-your-hopbase-key
OPENAI_BASE_URL=https://api.hop-base.com/v1
OPENAI_API_KEY=sk-replace-with-your-hopbase-key
```

Minimal `opencode.json` (project root or `~/.config/opencode/opencode.json`):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "provider": {
    "hopbase": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "HopBase",
      "options": {
        "baseURL": "https://api.hop-base.com/v1",
        "apiKey": "{env:HOPBASE_API_KEY}"
      },
      "models": {
        "deepseek-v4.1-flash-1214": { "name": "DeepSeek V4.1 Flash 1214" },
        "deepseek-v4.1-flash-1017-sg": { "name": "DeepSeek V4.1 Flash 1017 (SG)" },
        "gpt-6.2-sol": { "name": "GPT-6.2 Sol" }
      }
    }
  }
}
```

> OpenCode expands `{env:HOPBASE_API_KEY}` at runtime so no secret is committed to `opencode.json`.

---

## Pre-TTFT 429 / 529 Failover Safety Rules

When wiring a local proxy or router (see [`configs/magpie-fallback.json`](../configs/magpie-fallback.json)):

1. **Fail over ONLY before the first token arrives (Pre-TTFT)**:
   - Safe to switch upstream on `429` (`user_concurrency_limit`, `apikey_concurrency_limit`, upstream rate limit), `529`, or `5xx` when **zero** streamed chunks have been emitted.
   - **Never** silently retry after partial tokens or tool calls have already streamed to the agent — that duplicates side effects.
2. **Branch on machine-readable codes, never error messages**:
   - OpenAI-compatible surface: `{"error": {"code": "...", "type": "..."}}` (`401 missing_api_key`, `402 insufficient_quota`, `404 model_not_found`, `429 user_concurrency_limit` / `apikey_concurrency_limit`).
   - Anthropic Messages surface (`/v1/messages`): `{"type": "error", "error": {"type": "...", "message": "..."}}` (no `code` field; branch on HTTP status + `error.type`).
3. **Billing on failed requests**: On HopBase, requests rejected or failed before producing output (non-empty error code) are not billed.
4. **Verify your real network path** from your laptop or VPC:
   ```bash
   LLM_API_KEY="$HOPBASE_API_KEY" LLM_BASE_URL="https://api.hop-base.com/v1" \
     node bench.mjs --model deepseek-v4.1-flash-1214 --runs 5 --json > failover-probe.json
   ```

---

## DeepSeek V4.1 Flash Off-Peak Schedule (Verified From `llms.txt`)

All DeepSeek V4.1 Flash IDs (`deepseek-v4.1-flash-1214`, `deepseek-v4.1-flash-1017-sg`, `deepseek-v4.1-flash-1017`, `deepseek-v4.1-flash`) share the same official list price and follow DeepSeek's official peak/off-peak schedule:
- **Peak hours (standard list price)**: `09:00–12:00` and `14:00–18:00` Beijing time (`UTC+8`) on weekdays.
- **Off-peak hours (half price)**: all other weekday hours plus full weekends (`Sat` / `Sun`).
- **Exceptions**: `deepseek-v4-pro`, `deepseek-v4-pro-202606`, and `deepseek-v4-flash-202605` bill at a single all-day rate without off-peak reductions.
- **Singapore DC routing**: `deepseek-v4.1-flash-1017-sg` requires the **DeepSeek Singapore Data Center** group on your API key (keep the `-sg` suffix).

---

## Live Frontier Coding & Reasoning LLM Pricing Snapshot

Re-generate this table anytime with `python3 scripts/sync_catalog_pricing.py --update-markers docs/coding-agent-429-failover.md`:

<!-- catalog-sync:coding:start -->
> **Live API Snapshot**: `2026-12-21T04:27:13Z` · Source: `GET https://api.hop-base.com/api/v1/models/pricing` · Catalog total: **189 entries (176 unique model IDs)**, **99 token-priced chat/coding models**.
> *All rates are official list prices in **USD per 1M tokens** returned directly by the live API. DeepSeek V4.1 Flash IDs (`deepseek-v4.1-flash-1214`, `deepseek-v4.1-flash-1017-sg`, `deepseek-v4.1-flash-1017`, `deepseek-v4.1-flash`) follow DeepSeek's official peak/off-peak schedule documented in `llms.txt`: peak `09:00–12:00` and `14:00–18:00` Beijing time on weekdays, half price at all other hours including weekends (listed values are peak rates).*

### DeepSeek

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `deepseek-v4-flash-202605` | DeepSeek V4 Flash | 1,000,000 (~1M) | $0.44 | $0.014 | $1.32 | — |
| `deepseek-v4-flash-us` | DeepSeek V4 Flash (US) | 1,000,000 (~1M) | $0.424 | $0.042 | $1.272 | — |
| `deepseek-v4-pro` | DeepSeek V4 Pro | 1,000,000 (~1M) | $1.3235 | $0.044118 | $3.9706 | (CNY in 9/cached 0.3/out 27 @ fx 6.8) |
| `deepseek-v4-pro-202606` | DeepSeek V4 Pro | 1,048,576 (~1M) | $1.32 | $0.044 | $3.96 | — |
| `deepseek-v4-pro-us` | DeepSeek V4 Pro (US) | 1,000,000 (~1M) | $1.272 | $0.127 | $3.816 | — |
| `deepseek-v4.1-flash` | DeepSeek V4.1 Flash | 1,000,000 (~1M) | $0.294118 | $0.005882 | $1.1765 | — |
| `deepseek-v4.1-flash-1017` | DeepSeek V4.1 Flash 1017 | 1,000,000 (~1M) | $0.294118 | $0.005882 | $1.1765 | — |
| `deepseek-v4.1-flash-1017-sg` | DeepSeek V4.1 Flash 1017 (SG) | 1,000,000 (~1M) | $0.294118 | $0.005882 | $1.1765 | — |
| `deepseek-v4.1-flash-1214` | DeepSeek V4.1 Flash 1214 | 1,000,000 (~1M) | $0.294118 | $0.005882 | $1.1765 | (CNY in 2/cached 0.04/out 8 @ fx 6.8) |
| `deepseek-v4.1-flash-us` | DeepSeek V4.1 Flash (US) | 1,000,000 (~1M) | $0.283 | $0.028 | $1.131 | — |

### Anthropic Claude

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `claude-fable-5` | Claude Fable 5 | 1,000,000 (~1M) | $10 | $1 | $50 | — |
| `claude-fable-5-1` | Claude Fable 5.1 | 1,000,000 (~1M) | $10 | $0.25 | $50 | — |
| `claude-fable-5-2` | Claude Fable 5.2 | 1,000,000 (~1M) | $8 | $0.2 | $40 | — |
| `claude-haiku-4-5-20251001` | Claude Haiku 4.5 | 200K | $1 | $0.1 | $5 | — |
| `claude-haiku-5-5` | Claude Haiku 5.5 | 1,000,000 (~1M) | $0.1 | $0.01 | $0.5 | — |
| `claude-opus-4-6` | Claude Opus 4.6 | 1,000,000 (~1M) | $5 | $0.5 | $25 | — |
| `claude-opus-4-7` | Claude Opus 4.7 | 1,000,000 (~1M) | $5 | $0.5 | $25 | — |
| `claude-opus-4-8` | Claude Opus 4.8 | 1,000,000 (~1M) | $5 | $0.5 | $25 | — |
| `claude-opus-5` | Claude Opus 5 | 1,000,000 (~1M) | $5 | $0.5 | $25 | — |
| `claude-opus-5-5` | Claude Opus 5.5 | 1,000,000 (~1M) | $4 | $0.2 | $20 | — |
| `claude-sonnet-4-6` | Claude Sonnet 4.6 | 1,000,000 (~1M) | $3 | $0.3 | $15 | — |
| `claude-sonnet-5` | Claude Sonnet 5 | 1,000,000 (~1M) | $2 | $0.2 | $10 | — |
| `claude-sonnet-5-5` | Claude Sonnet 5.5 | 1,000,000 (~1M) | $2 | $0.1 | $10 | — |

### OpenAI GPT / Codex

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `codex-auto-review` | Codex Auto Review (GPT-5.3-Codex) | 128K | $1.75 | $0.175 | $14 | — |
| `gpt-4.1` | GPT 4.1 | 1,047,576 (~1M) | $2 | $0.5 | $8 | 1x (flat) |
| `gpt-4.1-mini` | GPT 4.1 Mini | 1,047,576 (~1M) | $0.4 | $0.1 | $1.6 | 1x (flat) |
| `gpt-4.1-nano` | GPT 4.1 Nano | 1,047,576 (~1M) | $0.1 | $0.025 | $0.4 | 1x (flat) |
| `gpt-4o` | GPT 4o | 128K | $2.5 | $1.25 | $10 | 1x (flat) |
| `gpt-4o-mini` | GPT 4o Mini | 128K | $0.15 | $0.075 | $0.6 | 1x (flat) |
| `gpt-5` | GPT 5 | 400K | $1.25 | $0.125 | $10 | 1x (flat) |
| `gpt-5-mini` | GPT 5 Mini | 400K | $0.25 | $0.025 | $2 | 1x (flat) |
| `gpt-5-nano` | GPT 5 Nano | 400K | $0.05 | $0.005 | $0.4 | 1x (flat) |
| `gpt-5.1` | GPT 5.1 | 400K | $1.25 | $0.125 | $10 | 1x (flat) |
| `gpt-5.2` | GPT 5.2 | 400K | $1.75 | $0.175 | $14 | 1x (flat) |
| `gpt-5.3-codex-spark` | GPT 5.3 Codex Spark | 128K | $1.75 | $0.175 | $14 | — |
| `gpt-5.4` | GPT 5.4 | 1,050,000 (~1M) | $2.5 | $0.25 | $15 | >272K: in ×2, out ×1.5 |
| `gpt-5.4-mini` | GPT 5.4 Mini | 128K | $0.75 | $0.075 | $4.5 | — |
| `gpt-5.4-nano` | GPT 5.4 Nano | 400K | $0.2 | $0.02 | $1.25 | 1x (flat) |
| `gpt-5.4-pro` | GPT 5.4 Pro | 1,050,000 (~1M) | $30 | $30 | $180 | >272K: in ×2, out ×1.5 |
| `gpt-5.5` | GPT 5.5 | 400K | $5 | $0.5 | $30 | — |
| `gpt-5.6-luna` | GPT 5.6 Luna | 1,050,000 (~1M) | $0.2 | $0.02 | $1.2 | >272K: in ×2, out ×1.5 |
| `gpt-5.6-sol` | GPT 5.6 Sol | 1,050,000 (~1M) | $4 | $0.4 | $20 | >272K: in ×2, out ×1.5 |
| `gpt-5.6-terra` | GPT 5.6 Terra | 1,050,000 (~1M) | $2 | $0.2 | $12 | >272K: in ×2, out ×1.5 |
| `gpt-6-astra` | GPT-6 Astra | 1,050,000 (~1M) | $10 | $1 | $50 | >272K: in ×2, out ×1.5 |
| `gpt-6-luna` | GPT-6 Luna | 1,050,000 (~1M) | $0.1 | $0.01 | $0.5 | >272K: in ×2, out ×1.5 |
| `gpt-6-sol` | GPT-6 Sol | 1,050,000 (~1M) | $2 | $0.2 | $10 | >272K: in ×2, out ×1.5 |
| `gpt-6.1-sol` | GPT-6.1 Sol | 1,050,000 (~1M) | $2 | $0.1 | $10 | >272K: in ×2, out ×1.5 |
| `gpt-6.1-terra` | GPT-6.1 Terra | 1,050,000 (~1M) | $1 | $0.05 | $5 | >272K: in ×2, out ×1.5 |
| `gpt-6.2-astra` | GPT-6.2 Astra | 1,050,000 (~1M) | $8 | $0.4 | $40 | >272K: in ×2, out ×1.5 |
| `gpt-6.2-sol` | GPT-6.2 Sol | 1,050,000 (~1M) | $2 | $0.1 | $10 | >272K: in ×2, out ×1.5 |
| `gpt-6.3-astra` | GPT-6.3 Astra | 1,050,000 (~1M) | $8 | $0.4 | $40 | >272K: in ×2, out ×1.5 |

### Google Gemini

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `gemini-2.5-flash` | Gemini 2.5 Flash | — | $0.3 | $0.03 | $2.5 | — |
| `gemini-2.5-flash-lite` | Gemini 2.5 Flash Lite | — | $0.1 | $0.01 | $0.4 | — |
| `gemini-2.5-pro` | Gemini 2.5 Pro | — | $1.25 | $0.125 | $10 | — |
| `gemini-3-flash-preview` | Gemini 3 Flash Preview | — | $0.5 | $0.05 | $3 | — |
| `gemini-3.1-flash-lite` | Gemini 3.1 Flash Lite | — | $0.25 | $0.025 | $1.5 | — |
| `gemini-3.1-flash-lite-preview` | Gemini 3.1 Flash Lite Preview | — | $0.25 | $0.025 | $1.5 | — |
| `gemini-3.1-pro-preview` | Gemini 3.1 Pro Preview | — | $2 | $0.2 | $12 | — |
| `gemini-3.1-pro-preview-customtools` | Gemini 3.1 Pro Preview Custom Tools | — | $2 | $0.2 | $12 | — |
| `gemini-3.5-flash` | Gemini 3.5 Flash | — | $1.5 | $0.15 | $9 | — |
| `gemini-3.5-flash-lite` | Gemini 3.5 Flash Lite | — | $0.3 | $0.03 | $2.5 | — |
| `gemini-3.6-flash` | Gemini 3.6 Flash | — | $0.75 | $0.075 | $3.75 | — |
| `gemini-3.7-flash` | Gemini 3.7 Flash | — | $0.75 | $0.075 | $3.75 | — |
| `gemini-3.8-flash` | Gemini 3.8 Flash | 1,048,576 (~1M) | $0.75 | $0.075 | $3.75 | — |
| `gemini-4-argon` | Gemini 4 Argon | 1,048,576 (~1M) | $4 | $0.2 | $20 | — |
| `gemini-4-carbon` | Gemini 4 Carbon | 1,048,576 (~1M) | $4 | $0.2 | $20 | — |
| `gemini-4-hydrogen` | Gemini 4 Hydrogen | 1,048,576 (~1M) | $1.5 | $0.075 | $7.5 | — |
| `gemini-4-neon` | Gemini 4 Neon | 1,048,576 (~1M) | $3 | $0.15 | $15 | — |

### Zhipu GLM

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `glm-5.2` | GLM-5.2 | 1,000,000 (~1M) | $1.4 | $0.26 | $4.4 | — |
| `glm-5.2-us` | GLM-5.2 (US) | 1,000,000 (~1M) | $1.1 | $0.275 | $3.851 | — |
| `glm-5.3` | GLM-5.3 | 1,000,000 (~1M) | $1.4 | $0.26 | $4.4 | — |
| `glm-5.3-flash` | GLM-5.3-Flash | 1,000,000 (~1M) | $0.15 | $0.03 | $0.5 | — |
| `glm-5.3-us` | GLM-5.3 (US) | 1,000,000 (~1M) | $1.131 | $0.283 | $3.957 | — |
| `glm-5.4` | GLM-5.4 | 1,000,000 (~1M) | $1.4 | $0.26 | $4.4 | — |

### Alibaba Qwen

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `qwen3.7-max` | Qwen3.7 Max | 1,000,000 (~1M) | $1.7647 | $0.352941 | $5.2941 | — |
| `qwen3.7-plus` | Qwen3.7 Plus | 1,000,000 (~1M) | $0.294118 | $0.058824 | $1.1765 | >262K: in ×3, out ×3 |
| `qwen3.8-flash` | Qwen3.8 Flash | 1,000,000 (~1M) | $0.147059 | $0.014706 | $0.441176 | — |
| `qwen3.8-max` | Qwen3.8 Max | 1,000,000 (~1M) | $1.7647 | $0.220588 | $5.2941 | — |
| `qwen4-max` | Qwen4 Max | 1,000,000 (~1M) | $1.4706 | $0.073529 | $4.4118 | — |

### ByteDance Doubao Seed

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `doubao-seed-2-0-mini-260428` | Doubao Seed 2.0 Mini | 262K | $0.029412 | $0.005882 | $0.294118 | >32K: in ×2, out ×2 |
| `doubao-seed-2-1-lite-260915` | Doubao Seed 2.1 Lite | 1,048,576 (~1M) | $0.117647 | $0.023529 | $0.397059 | — |
| `doubao-seed-2-1-pro-260628` | Doubao Seed 2.1 Pro | 262K | $0.882353 | $0.176471 | $4.4118 | — |
| `doubao-seed-2-1-pro-260915` | Doubao Seed 2.1 Pro (260915) | 1,048,576 (~1M) | $0.882353 | $0.176471 | $4.4118 | — |
| `doubao-seed-2-1-turbo-260628` | Doubao Seed 2.1 Turbo | 262K | $0.441176 | $0.088235 | $2.2059 | — |
| `doubao-seed-character-260628` | Doubao Seed Character | 131K | $0.117647 | $0.023529 | $0.294118 | >32K: in ×1.5, out ×3 |
| `doubao-seed-evolving` | Doubao Seed Evolving | 262K | $0.882353 | $0.176471 | $4.4118 | — |

### Other Frontier Chat (Kimi / Grok / MiniMax / Hunyuan / Meta)

| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `grok-4.20-0309-reasoning` | Grok 4.20 Reasoning | 2,000,000 (2M) | $1.25 | $0.2 | $2.5 | >200K: in ×2, out ×2 |
| `grok-4.20-multi-agent-0309` | Grok 4.20 Multi-Agent | 2,000,000 (2M) | $1.25 | $0.2 | $2.5 | >200K: in ×2, out ×2 |
| `grok-4.3` | Grok 4.3 | 1,000,000 (~1M) | $1.25 | $0.2 | $2.5 | >200K: in ×2, out ×2 |
| `grok-4.5` | Grok 4.5 | 500K | $2 | $0.3 | $6 | >200K: in ×2, out ×2 |
| `grok-4.6` | Grok 4.6 | 500K | $2 | $0.5 | $6 | >200K: in ×2, out ×2 |
| `grok-4.7` | Grok 4.7 | 500K | $2 | $0.5 | $6 | >200K: in ×2, out ×2 |
| `hy4` | Hy4 | 1,048,576 (~1M) | $0.882353 | $0.044118 | $2.6471 | (CNY in 6/cached 0.3/out 18 @ fx 6.8) |
| `hy4-preview` | Hy4 Preview | 1,048,576 (~1M) | $0.882353 | $0.044118 | $2.6471 | (CNY in 6/cached 0.3/out 18 @ fx 6.8) |
| `kimi-k3` | Kimi K3 | 1,048,576 (~1M) | $3 | $0.3 | $15 | — |
| `kimi-k3.1-pro` | Kimi K3.1 Pro | 1,048,576 (~1M) | $2 | $0.2 | $10 | — |
| `minimax-m4` | MiniMax-M4 | 1,000,000 (~1M) | $0.8 | $0.05 | $3.1 | — |
| `muse-wonder-1.0` | Muse Wonder 1.0 | 1,000,000 (~1M) | $4 | $0.2 | $20 | — |
| `muse-wonder-full-1.0` | Muse Wonder Full 1.0 | 1,000,000 (~1M) | $4 | $0.2 | $20 | — |
<!-- catalog-sync:coding:end -->
