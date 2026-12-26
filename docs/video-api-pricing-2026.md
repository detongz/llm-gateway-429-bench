# Video API pricing and first-charge reconciliation

A per-second quote and a token price need a common unit. Compare the same model, duration, resolution, aspect ratio and reference settings. Use the same acceptance test for each clip.

**Worked example using simulated charges.** Two five-second renders settle at `$1.10` each. If one passes review, the cost per approved clip is `$2.20`. If both pass, it is `$1.10`. If either charge is missing, leave the comparison pending. Count each distinct task once.

[Open the five-second calculator](https://detongz.github.io/video-api-cost-calculator/?models=dreamina-seedance-2-5-260628&tiers=720p_no_ref&sec=5&clips=2) to compare an estimate with your settled bill. The [public catalog](https://api.hop-base.com/api/v1/models/pricing) lists prices. Check the account’s actual charge in Usage.

**Optional HopBase registration**<br>
[Create an account](https://api.hop-base.com/login?tab=register&inv=d8cb8ays&utm_source=github&utm_medium=docs&utm_campaign=github_tools_oss&utm_content=video_first_charge) · Check Terms → Google / GitHub 1-click.<br>
I may earn a commission on eligible purchases through this link. Your price stays the same.<br>
[Backup link without UTM, same referral code](https://api.hop-base.com/login?tab=register&inv=d8cb8ays) · [Standard sign-in without a referral](https://api.hop-base.com/login)<br>
Before paying, check the minimum, fee and amount credited on **Recharge**. Reconcile the first request in **Usage** before running another batch.

---

## Refresh the catalog snapshot

Never trust stale blog tables. Re-generate the pricing matrix below directly from the live endpoint with zero external dependencies (Python 3 stdlib only):

```bash
python3 scripts/sync_catalog_pricing.py --mode video
# Or refresh the tables in this file in place:
python3 scripts/sync_catalog_pricing.py --update-markers docs/video-api-pricing-2026.md
```

---

## Live Video Model Pricing Matrix

<!-- catalog-sync:video:start -->
> **Live API Snapshot**: `2026-12-21T04:27:13Z` · Source: `GET https://api.hop-base.com/api/v1/models/pricing` · Catalog total: **189 entries (176 unique model IDs)**, **38 video models**.
> *Prices below are official list prices in USD as returned verbatim by the public catalog API. Actual account pricing is quoted per customer and visible in the authenticated console. Always verify your key's allowlist via `GET /v1/models`.*

### 1. ByteDance Seedance 2.5 & 2.0 (Billed per 1M Video Tokens)

Endpoint: `POST /v1/video/generate` → poll `GET /v1/video/tasks/{task_id}`

| Model ID | Display Name | 480p (No Ref / With Ref) | 720p (No Ref / With Ref) | 1080p (No Ref / With Ref) | 4K (No Ref / With Ref) | Unit |
| --- | --- | --- | --- | --- | --- | --- |
| `doubao-seedance-2-0-260128-a` | Seedance 2.0 (Doubao 260128-a) | $6.765 / $4.118 | $6.765 / $4.118 | $7.5 / $4.559 | — | USD / 1M video tokens |
| `doubao-seedance-2-0-fast-260128-a` | Seedance 2.0 Fast (Doubao 260128-a) | $5.441 / $3.235 | $5.441 / $3.235 | — | — | USD / 1M video tokens |
| `doubao-seedance-2-0-mini-260615-a` | Seedance 2.0 Mini (Doubao 260615-a) | $3.382 / $2.059 | $3.382 / $2.059 | — | — | USD / 1M video tokens |
| `doubao-seedance-2-5-260628-a` | Seedance 2.5 (Doubao 260628-a) | $10.294 / $6.176 | $10.294 / $6.176 | $11.324 / $6.765 | $4.559 / $2.794 | USD / 1M video tokens |
| `doubao-seedance-2-5-flash-261115-a` | Seedance 2.5 Flash (Doubao 261115-a) | $6.765 / $4.118 | $6.765 / $4.118 | — | — | USD / 1M video tokens |
| `dreamina-seedance-2-0-260128` | Seedance 2.0 (260128) | $7 / $4.3 | $7 / $4.3 | $7.7 / $4.7 | $4 / $2.4 | USD / 1M video tokens |
| `dreamina-seedance-2-0-fast-260128` | Seedance 2.0 Fast (260128) | $5.6 / $3.3 | $5.6 / $3.3 | — | — | USD / 1M video tokens |
| `dreamina-seedance-2-0-mini-260615` | Seedance 2.0 Mini (260615) | $3.5 / $2.1 | $3.5 / $2.1 | — | — | USD / 1M video tokens |
| `dreamina-seedance-2-5-260628` | Seedance 2.5 (Overseas) | $10.7 / $6.4 | $10.7 / $6.4 | $11.7 / $7 | $4.7 / $2.9 | USD / 1M video tokens |
| `dreamina-seedance-2-5-flash-261115` | Seedance 2.5 Flash (Overseas) | $7 / $4.3 | $7 / $4.3 | — | — | USD / 1M video tokens |

#### Seedance Super-Resolution (Billed per Output Second)

| Model ID | Display Name | Live Rates (USD / second) |
| --- | --- | --- |
| `dreamina-seedance-2-0-260128-sr` | Seedance 2.0 Super-Resolution | `1080p_per_second`: $0.254412/s; `1080p_with_ref_per_second`: $0.158824/s; `4k_per_second`: $0.720588/s; `4k_with_ref_per_second`: $0.441176/s |
| `dreamina-seedance-2-5-260628-sr` | Seedance 2.5 Super-Resolution | `1080p_per_second`: $0.380441/s; `1080p_with_ref_per_second`: $0.232353/s; `4k_per_second`: $1.0304/s; `4k_with_ref_per_second`: $0.624412/s |

### 2. Kuaishou Kling (Video, Motion Control, Digital Human & Lip Sync — Billed per Second)

Endpoint: `POST /v1/video/generate` → poll `GET /v1/video/tasks/{task_id}` (`kling-lip-sync` calls `POST /v1/kling/faces` first)

| Model ID | Display Name | Series | Live Rates (USD / second) |
| --- | --- | --- | --- |
| `kling-avatar` | Kling Avatar | `kling-human` | `avatar_1080p`: $0.117647/s; `avatar_720p`: $0.058824/s |
| `kling-lip-sync` | Kling Lip Sync | `kling-human` | `lip_sync`: $0.014706/s |
| `kling-o1` | Kling O1 | `kling-o1` | `1080p_silent_noref`: $0.117647/s; `1080p_silent_ref`: $0.176471/s; `2k_silent_noref`: $0.176471/s; `2k_silent_ref`: $0.264706/s; `4k_silent_noref`: $0.264706/s; `4k_silent_ref`: $0.397059/s; `720p_silent_noref`: $0.088235/s; `720p_silent_ref`: $0.132353/s; `multi_elements_1080p`: $0.176471/s; `multi_elements_2k`: $0.264706/s; `multi_elements_4k`: $0.397059/s; `multi_elements_720p`: $0.132353/s |
| `kling-v1-6` | Kling 1.6 | `kling-1` | `1080p_silent_noref`: $0.102941/s; `2k_silent_noref`: $0.147059/s; `4k_silent_noref`: $0.220588/s; `720p_silent_noref`: $0.058824/s; `multi_elements_1080p`: $0.147059/s; `multi_elements_2k`: $0.176471/s; `multi_elements_4k`: $0.211765/s; `multi_elements_720p`: $0.088235/s |
| `kling-v2-0` | Kling 2.0 | `kling-2` | `1080p_silent_noref`: $0.102941/s; `2k_silent_noref`: $0.147059/s; `4k_silent_noref`: $0.220588/s; `720p_silent_noref`: $0.058824/s |
| `kling-v2-1` | Kling 2.1 | `kling-2` | `1080p_silent_noref`: $0.102941/s; `2k_silent_noref`: $0.147059/s; `4k_silent_noref`: $0.220588/s; `720p_silent_noref`: $0.058824/s |
| `kling-v2-5-turbo` | Kling 2.5 Turbo | `kling-2` | `1080p_silent_noref`: $0.073529/s; `720p_silent_noref`: $0.044118/s |
| `kling-v2-6` | Kling 2.6 | `kling-2` | `1080p_audio_noref`: $0.147059/s; `1080p_silent_noref`: $0.073529/s; `2k_audio_noref`: $0.220588/s; `2k_silent_noref`: $0.110294/s; `4k_audio_noref`: $0.330882/s; `4k_silent_noref`: $0.164706/s; `720p_silent_noref`: $0.044118/s; `motion_control_1080p`: $0.117647/s; `motion_control_2k`: $0.176471/s; `motion_control_4k`: $0.264706/s; `motion_control_720p`: $0.073529/s |
| `kling-v2-6-motion-control` | Kling 2.6 Motion Control | `kling-2` | `motion_control_1080p`: $0.117647/s; `motion_control_720p`: $0.073529/s |
| `kling-v3` | Kling 3.0 | `kling-3` | `1080p_audio_noref`: $0.176471/s; `1080p_silent_noref`: $0.117647/s; `2k_audio_noref`: $0.220588/s; `2k_silent_noref`: $0.147059/s; `4k_audio_noref`: $0.441176/s; `4k_silent_noref`: $0.441176/s; `720p_audio_noref`: $0.132353/s; `720p_silent_noref`: $0.088235/s; `motion_control_1080p`: $0.176471/s; `motion_control_2k`: $0.264706/s; `motion_control_4k`: $0.397059/s; `motion_control_720p`: $0.132353/s |
| `kling-v3-motion-control` | Kling 3.0 Motion Control | `kling-3` | `motion_control_1080p`: $0.176471/s; `motion_control_2k`: $0.264706/s; `motion_control_4k`: $0.397059/s; `motion_control_720p`: $0.132353/s |
| `kling-v3-omni` | Kling 3.0 Omni | `kling-3` | `1080p_audio_noref`: $0.147059/s; `1080p_audio_ref`: $0.176471/s; `1080p_silent_noref`: $0.117647/s; `1080p_silent_ref`: $0.176471/s; `2k_audio_noref`: $0.176471/s; `2k_audio_ref`: $0.220588/s; `2k_silent_noref`: $0.147059/s; `2k_silent_ref`: $0.220588/s; `4k_audio_noref`: $0.441176/s; `4k_silent_noref`: $0.441176/s; `720p_audio_noref`: $0.117647/s; `720p_audio_ref`: $0.132353/s; `720p_silent_noref`: $0.088235/s; `720p_silent_ref`: $0.132353/s; `multi_elements_1080p`: $0.176471/s; `multi_elements_2k`: $0.220588/s; `multi_elements_720p`: $0.132353/s |
| `kling-v3-turbo` | Kling 3.0 Turbo | `kling-3` | `1080p_voice_noref`: $0.147059/s; `2k_voice_noref`: $0.176471/s; `4k_voice_noref`: $0.211765/s; `720p_voice_noref`: $0.117647/s |
| `kling-v4` | Kling 4.0 | `kling-4` | `1080p_audio_noref`: $0.220588/s; `1080p_silent_noref`: $0.220588/s; `720p_audio_noref`: $0.147059/s; `720p_silent_noref`: $0.147059/s |
| `kling-v4-flash` | Kling 4.0 Flash | `kling-4` | `720p_audio_noref`: $0.088235/s; `720p_silent_noref`: $0.088235/s |

### 3. Alibaba Wan 3.0 & HappyHorse 1.1 (Billed per Second)

Endpoint: `POST /api/v1/services/aigc/video-generation/video-synthesis` → poll `GET /api/v1/tasks/{task_id}`

| Model ID | Display Name | 480p | 720p | 1080p | Unit |
| --- | --- | --- | --- | --- | --- |
| `happyhorse-1.1-i2v` | HappyHorse 1.1 Image-to-Video (First Frame) | $0.066176 | $0.132353 | $0.176471 | USD / second |
| `happyhorse-1.1-r2v` | HappyHorse 1.1 Reference-to-Video | $0.066176 | $0.132353 | $0.176471 | USD / second |
| `happyhorse-1.1-t2v` | HappyHorse 1.1 Text-to-Video | $0.066176 | $0.132353 | $0.176471 | USD / second |
| `happywan` | HappyWan Omni Reference Video | $0.044118 | $0.088235 | $0.176471 | USD / second |
| `happywan-prime` | HappyWan Prime Omni Reference Video | $0.066176 | $0.132353 | $0.264706 | USD / second |
| `wan3.0-video` | Wan 3.0 Omni Reference Video | $0.044118 | $0.088235 | $0.176471 | USD / second |
| `wan3.0-video-prime` | Wan 3.0 Prime Omni Reference Video | $0.066176 | $0.132353 | $0.264706 | USD / second |

### 4. MiniMax Hailuo H3 Family (Billed per Second)

Endpoint: `POST /v1/video/generate` → poll `GET /v1/video/tasks/{task_id}`

| Model ID | Display Name | Deployment | Live Rates (USD / second) |
| --- | --- | --- | --- |
| `MiniMax-H3` | MiniMax Hailuo H3 | `official` | `2k`: $0.13/s; `768p`: $0.08/s |
| `MiniMax-H3-Max` | MiniMax Hailuo H3 Max | `official` | `480p`: $0.05/s; `768p`: $0.08/s |
| `MiniMax-H3-SelfHosted` | MiniMax Hailuo H3 Self-hosted | `self_hosted` | `1080p`: $0.073529/s; `2k`: $0.091912/s; `480p`: $0.043676/s; `4k`: $0.110294/s; `768p`: $0.055147/s |
| `MiniMax-H3-SelfHosted-Lite` | MiniMax Hailuo H3 Self-hosted Lite | `self_hosted` | `2k`: $0.13/s; `480p`: $0.05/s; `768p`: $0.08/s |
<!-- catalog-sync:video:end -->

> **Coverage Note (Veo / Sora / Grok Video)**:
> - As of the live catalog snapshot above, **Google Veo** and **OpenAI Sora** are **not** present in `GET https://api.hop-base.com/api/v1/models/pricing`.
> - `llms.txt` documents `grok-imagine-video-1.5` (`POST /v1/video/generate` → `GET /v1/video/tasks/{task_id}`) for enabled keys; always run `GET https://api.hop-base.com/v1/models` with your own API key to inspect your exact allowlist before submitting tasks.

---

## Endpoint & Billing Contract Summary

| Model Family | Submit Endpoint | Poll Endpoint | Terminal Status Field | Billing Unit | Key Gotchas |
| --- | --- | --- | --- | --- | --- |
| **Seedance 2.5 / 2.0** | `POST /v1/video/generate` | `GET /v1/video/tasks/{task_id}` | `task.status` (or top-level `status`) | Per 1M video tokens (or per second for `-sr`) | China (`doubao-seedance-*`) and overseas (`dreamina-seedance-*`) use separate group keys. Seedance 2.0 real-person reference images must be uploaded via `POST /v1/sd/assets` and referenced as `asset://asset-id`; Seedance 2.5 has no asset route and requires public HTTP(S) URLs. |
| **Kling 4.0 / 3.0 / Avatar / Lip Sync** | `POST /v1/video/generate` | `GET /v1/video/tasks/{task_id}` | `status` (`completed` / `failed`) | Per output second | `kling-avatar` takes 1–5 portrait images + 1 audio source (`extra.sound_file` or `extra.audio_id`) and **rejects `duration`**. `kling-lip-sync` requires `POST /v1/kling/faces` first. |
| **MiniMax Hailuo H3 / H3-Max / SelfHosted** | `POST /v1/video/generate` | `GET /v1/video/tasks/{task_id}` | `status` (`completed` / `failed`) | Per output second | Exact IDs (`MiniMax-H3`, `MiniMax-H3-Max`, `MiniMax-H3-SelfHosted`, `MiniMax-H3-SelfHosted-Lite`); no aliases. `MiniMax-H3-Max` supports `480P` / `768P` (no `2K`); `MiniMax-H3-SelfHosted` supports `480P`–`4K` (3–6 min typical render). |
| **Alibaba Wan 3.0 & HappyHorse 1.1** | `POST /api/v1/services/aigc/video-generation/video-synthesis` | `GET /api/v1/tasks/{task_id}` | `output.task_status` (`SUCCEEDED` / `FAILED`) | Per output second | Mirrors official Alibaba API paths directly so official SDK code migrates by changing only base URL and key. |

**Important Operational Rules (from `llms.txt`)**:
- **24-hour signed output URLs**: HopBase-hosted result links in `outputs` and `source_outputs` expire **24 hours after task completion** (HTTP `410` after). Download and persist results to your own object storage immediately.
- **Per-task cost reconciliation**. Check terminal `usage.cost_usd` once for each distinct ID. The account rate is already included. `usage.cost` represents the same amount in CNY. Keep missing charges pending and distinguish a confirmed zero from an absent field.
- **Key scope verification**: Always call `GET https://api.hop-base.com/v1/models` with your key first; requesting a model outside your key's attached group returns HTTP `404 model_not_found`.

---

## Async starter snippets

**Live submissions may cost money.** After losing a POST response, avoid re-running the snippet. Check the [task list](https://hop-base.com/en/docs/media/seedance#task-list), logs and console. A lone match can belong to another worker. If you have a verified ID, resume with a GET. Try the [offline shared-account example](https://detongz.github.io/seedance-2-5-safe-polling/#offline-check) first.

### 1. cURL: Unified Video API (Seedance 2.5 / Kling 4.0 / MiniMax Hailuo H3)

#### Seedance 2.5 (`dreamina-seedance-2-5-260628`)

```bash
export HOPBASE_API_KEY="sk-your-seedance-group-key"

# 1) Submit once. If the response is lost, check the original job.
if TASK_ID=$(curl -fsS https://api.hop-base.com/v1/video/generate \
  -H "Authorization: Bearer $HOPBASE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "dreamina-seedance-2-5-260628",
    "content": [{"type": "text", "text": "An orange cat running across a sunny meadow"}],
    "duration": 5,
    "resolution": "720p",
    "ratio": "16:9",
    "generate_audio": false,
    "watermark": false
  }' | jq -er '(.task.id // .id // .task_id) | strings | select(test("[^[:space:]]"))'); then
  echo "Submitted task_id: $TASK_ID"
  # 2) Save this ID. Repeat only this GET until a terminal status.
  curl -fsS "https://api.hop-base.com/v1/video/tasks/${TASK_ID}" \
    -H "Authorization: Bearer $HOPBASE_API_KEY" |
    jq '{status: (.task.status // .status), usage, outputs: (.task.outputs // .outputs)}'
else
  echo "No confirmed ID. Check existing tasks before doing anything else." >&2
fi
```

#### MiniMax Hailuo H3 (`MiniMax-H3`)

```bash
curl -fsSL https://api.hop-base.com/v1/video/generate \
  -H "Authorization: Bearer $HOPBASE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "MiniMax-H3",
    "content": [{"type": "text", "text": "Aerial drone shot over snow mountains above a sea of clouds"}],
    "resolution": "2K",
    "duration": 4,
    "ratio": "16:9"
  }' | jq .
```

#### Kling 4.0 (`kling-v4`) & Digital Human (`kling-avatar`)

For a full bash script with key-scope check, polling loop, and `usage.cost_usd` reconciliation, run [`configs/kling-v4-async-video.sh`](../configs/kling-v4-async-video.sh):

```bash
export HOPBASE_API_KEY="sk-your-kling-group-key"
MODE=kling-v4 bash configs/kling-v4-async-video.sh
```

#### Alibaba Wan 3.0 / HappyHorse 1.1 (Official Path Contract)

```bash
export HOPBASE_API_KEY="sk-your-bailian-group-key"

# Submit on official Alibaba synthesis path
TASK_ID=$(curl -fsSL https://api.hop-base.com/api/v1/services/aigc/video-generation/video-synthesis \
  -H "Authorization: Bearer $HOPBASE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "wan3.0-video",
    "input": {
      "prompt": "Slow tracking shot through a lantern-lit night market after rain"
    },
    "parameters": {
      "resolution": "720P",
      "duration": 5
    }
  }' | jq -r '.output.task_id // .task_id')

# Poll on official Alibaba task path until output.task_status == SUCCEEDED
curl -fsSL "https://api.hop-base.com/api/v1/tasks/${TASK_ID}" \
  -H "Authorization: Bearer $HOPBASE_API_KEY" | jq '{task_status: .output.task_status, video_url: .output.video_url, usage}'
```

---

### 2. Python 3 (Zero External Dependencies): Submit, Poll & Reconcile Cost

Works for **Seedance 2.5 / 2.0**, **Kling 4.0 / 3.0**, and **MiniMax Hailuo H3** using only Python 3's standard library (`urllib.request`, `json`, `time`).

```python
#!/usr/bin/env python3
"""Minimal zero-dependency async video submission & polling client for HopBase."""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE_URL = os.environ.get("HOPBASE_BASE_URL", "https://api.hop-base.com/v1").rstrip("/")
API_KEY = os.environ.get("HOPBASE_API_KEY", "")

if not API_KEY:
    sys.exit("Set HOPBASE_API_KEY in your environment first.")


def api_request(method: str, path: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def verify_model_scope(model_id: str) -> None:
    models = api_request("GET", "/models")
    allowed = {m.get("id") for m in models.get("data", [])}
    if model_id not in allowed:
        raise RuntimeError(
            f"Model '{model_id}' not in GET /v1/models for this key. "
            "Check your key's attached group in the console."
        )


def generate_and_poll(payload: dict, poll_interval: int = 10, max_polls: int = 60) -> dict:
    verify_model_scope(payload["model"])
    try:
        created = api_request("POST", "/video/generate", payload)
    except (OSError, ValueError) as exc:
        raise RuntimeError("Submission unconfirmed. Check the console before retrying.") from exc
    task_id = (created.get("task") or {}).get("id") or created.get("id") or created.get("task_id")
    if not isinstance(task_id, str) or not task_id.strip():
        raise RuntimeError("Missing task ID. Reconcile in the console before retrying.")
    print(f"Submitted task_id={task_id} (model={payload['model']})")

    for attempt in range(1, max_polls + 1):
        result = api_request("GET", f"/video/tasks/{task_id}")
        task = result.get("task") or result
        status = task.get("status", "unknown")
        print(f"  poll {attempt}/{max_polls}: status={status}")
        if status in ("completed", "failed", "cancelled"):
            usage = result.get("usage") or {}
            usd = usage.get("cost_usd")
            print(
                f"Terminal status={status} | cost_usd={usd if usd is not None else 'pending'} "
                f"| cost_cny={usage.get('cost', 'n/a')}"
            )
            if status == "completed":
                print("Outputs (download within 24h):", task.get("outputs"))
            else:
                print("Error payload:", task.get("error") or result.get("error"))
            return result
        time.sleep(poll_interval)

    raise TimeoutError(f"Task {task_id} did not finish within {poll_interval * max_polls}s")


if __name__ == "__main__":
    # Switch payload to Kling ("kling-v4") or MiniMax ("MiniMax-H3") on the same endpoint.
    generate_and_poll(
        {
            "model": "dreamina-seedance-2-5-260628",
            "content": [{"type": "text", "text": "An orange cat running across a sunny meadow"}],
            "duration": 5,
            "resolution": "720p",
            "ratio": "16:9",
            "generate_audio": False,
            "watermark": False,
        }
    )
```

---

## Seedance 2.0 Real-Person Reference Asset Workflow

If your Seedance 2.0 prompt includes a reference image containing a recognizable real human face (including photorealistic AI portraits):

1. Passing the image inline in `content` can be rejected synchronously with `4xx` (`error.code: "input_sensitive"` — not billed).
2. Upload the public HTTP(S) image URL first with `POST /v1/sd/assets`, poll `GET /v1/sd/assets/{asset_id}` until `Status == "Active"`, and reference it as `asset://<asset_id>`.
3. **Seedance 2.5 difference**: Seedance 2.5 (`dreamina-seedance-2-5-260628` / `doubao-seedance-2-5-260628-a`) does **not** have an asset route and rejects `asset25-*` IDs; use public HTTP(S) URLs for non-person reference media.
