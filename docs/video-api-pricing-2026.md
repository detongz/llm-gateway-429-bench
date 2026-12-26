# Video API pricing and first-charge reconciliation

A per-second quote and a token price need a common unit. Compare the same model, duration, resolution, aspect ratio and reference settings. Use the same acceptance test for each clip.

**Worked example using simulated charges.** Two five-second renders settle at `$1.10` each. If one passes review, the cost per approved clip is `$2.20`. If both pass, it is `$1.10`. If either charge is missing, leave the comparison pending. Count each distinct task once.

**Already submitted a clip?** [Check an existing task](#async-starter-snippets) before retrying.

[Open the five-second calculator](https://detongz.github.io/video-api-cost-calculator/?models=dreamina-seedance-2-5-260628&tiers=720p_no_ref&sec=5&clips=2) to compare an estimate with your settled bill. The [public catalog](https://api.hop-base.com/api/v1/models/pricing) lists prices. Check the account’s actual charge in Usage.

**Optional HopBase registration**<br>
[Create an account](https://api.hop-base.com/login?tab=register&inv=d8cb8ays&utm_source=github&utm_medium=docs&utm_campaign=github_tools_oss&utm_content=video_first_charge). On Create account, enter your email and the six-digit verification code. Review the terms and check the box if you agree, then select Next.<br>
I may earn a commission on eligible purchases through this link. Your price stays the same.<br>
[Backup link without UTM, same referral code](https://api.hop-base.com/login?tab=register&inv=d8cb8ays) · [Standard sign-in without a referral](https://api.hop-base.com/login)<br>
Before paying, check the minimum, fee and amount credited on **Recharge**. Reconcile the first request in **Usage** before running another batch.

---

## Refresh the catalog snapshot

Check the date on the snapshot. To see the current public catalog, run the read-only command below from the repository root with Python 3.

```bash
python3 scripts/sync_catalog_pricing.py --mode video
```

---

To update a local copy of this guide, use `--update-markers docs/video-api-pricing-2026.md` instead of `--mode video`.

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
- **Before new work**: Call `GET https://api.hop-base.com/v1/models` with your key first; requesting a model outside your key's attached group returns HTTP `404 model_not_found`.

---

## Async starter snippets

**A timeout leaves two different questions.** Did the server accept the request? What did it charge? A fresh submission can create a second billable job.

- **No ID:** stop. Compare your original response, request logs, [task list](https://hop-base.com/en/docs/media/seedance#task-list) and console. A timestamp or a single new job cannot establish ownership on a shared account. Try the [offline example](https://detongz.github.io/seedance-2-5-safe-polling/#offline-check).
- **Verified ID:** use the original key and poll only that ID. Match the ID in the reply before using the output or charge. Count a final `usage.cost_usd` once per task, even if several polls return it. Zero is a value. Missing means pending.
- **New request:** check model access and the group rate first. Only submit if you intend to buy another generation. These examples do not deduplicate paid submissions across runs.

### Check a Kling task

From the repo root, use Bash, `jq` and cURL with [the Kling script](../configs/kling-v4-async-video.sh). Keep your dedicated `HOPBASE_API_KEY` private. Verify that `HOPBASE_BASE_URL` is unset or points to `https://api.hop-base.com/v1`. The script no longer falls back to `LLM_API_KEY`.

**Use the full blocks below.** Older copies ignored flags and could submit a paid task even with an ID set. Each block checks for the newer version first.

**Check the original job.** Set `TASK_ID` to the verified HopBase Kling ID (starts with `kt`) in your environment. This command sends only GET requests. A blank or malformed ID stops locally. The script stops if the returned ID differs.

```bash
script=configs/kling-v4-async-video.sh
if grep -q "^# --resume " "$script"
then
  bash "$script" --resume
else
  echo "Update the script first." >&2
fi
```

**Preview locally.** This prints a request body for `kling-v4` without contacting the gateway. For `kling-avatar` set `MODE=kling-avatar`, `PORTRAIT_URL` and `AUDIO_URL` to assets you have permission to use. Keep signed URLs out of shared logs.

```bash
script=configs/kling-v4-async-video.sh
if grep -q "^# --resume " "$script"
then
  bash "$script" --preview
else
  echo "Update the script first." >&2
fi
```

**Check access before funding.** Run the following separately. It checks `GET /v1/models` only. If the model is missing, check the key group before adding funds.

```bash
script=configs/kling-v4-async-video.sh
if grep -q "^# --resume " "$script"
then
  bash "$script" --check-model
else
  echo "Update the script first." >&2
fi
```

**Paid generation is opt-in.** For one new job only, start in a clean shell without `TASK_ID`. Review the preview, confirm the price in your account, then replace `--preview` with `--submit-paid`. Save the returned ID immediately. A second paid run is a new request. With no flag, a set `TASK_ID` selects polling and an unset one selects preview.

### One status check with cURL

Use the function below in Bash with a confirmed ID. It reads one task and checks the returned ID. Calling the function with a blank ID never falls back to the task list. [Seedance](https://hop-base.com/en/docs/media/seedance), [Kling](https://hop-base.com/en/docs/media/kling) and [MiniMax](https://hop-base.com/en/docs/media/minimax) use the video path. [Wan and HappyHorse](https://hop-base.com/en/docs/media/bailian) use the separate Alibaba path.

```bash
check_video_task() (
  set -euo pipefail
  local id="${1-}" path
  [[ "$id" =~ ^[A-Za-z0-9_-]+$ ]] || exit 2
  case "$id" in
    kt?*|vt?*|mmt?*) path="/v1/video/tasks/$id" ;;
    blt?*) path="/api/v1/tasks/$id" ;;
    *) echo "Verify the HopBase task ID." >&2; exit 2 ;;
  esac
  [[ -n "${HOPBASE_API_KEY:-}" ]] || exit 2
  curl -q -fsS --max-time 30 "https://api.hop-base.com$path" \
    -H "Authorization: Bearer $HOPBASE_API_KEY" |
    jq -e --arg id "$id" '
      if (.task.id // .output.task_id // .id) != $id
      then error("Unconfirmed task ID")
      else {
        id: $id,
        status: (.task.status // .output.task_status // .status),
        usage: .usage,
        outputs: (.task.outputs // .outputs // .output.video_url)
      } end'
)
```

After checking the ID, run `check_video_task "$TASK_ID"`. Only a terminal status can settle the amount. A failed lookup leaves the original task unresolved.

### Request bodies for new work

These JSON blocks cannot submit anything by themselves. Sending them to the matching POST endpoint may incur charges. Save the task ID from the response before polling.

#### Seedance 2.5 (`dreamina-seedance-2-5-260628`)

`POST /v1/video/generate` returns `task.id`.

```json
{
  "model": "dreamina-seedance-2-5-260628",
  "content": [
    {
      "type": "text",
      "text": "An orange cat running across a sunny meadow"
    }
  ],
  "duration": 5,
  "resolution": "720p",
  "ratio": "16:9",
  "generate_audio": false,
  "watermark": false
}
```

#### MiniMax Hailuo H3 (`MiniMax-H3`)

`POST /v1/video/generate` returns `id`.

```json
{
  "model": "MiniMax-H3",
  "content": [
    {
      "type": "text",
      "text": "Aerial drone shot over snow mountains above a sea of clouds"
    }
  ],
  "resolution": "2K",
  "duration": 4,
  "ratio": "16:9"
}
```

#### Alibaba Wan 3.0 / HappyHorse 1.1 (Official Path Contract)

This Wan example uses `POST /api/v1/services/aigc/video-generation/video-synthesis`. Save `output.task_id`.

```json
{
  "model": "wan3.0-video",
  "input": {
    "prompt": "Slow tracking shot through a lantern-lit night market after rain"
  },
  "parameters": {
    "resolution": "720P",
    "duration": 5
  }
}
```

### Python 3 example for Seedance, Kling and MiniMax

Save as `video_task.py`. Without arguments it previews the Seedance request offline. Use `--resume` with a verified `TASK_ID` for GET-only polling. The only action that submits a new, billable task is `--submit-paid`. It refuses to run if `TASK_ID` is set. Check the key group and account rate before using it.

```python
import http.client
import json
import os
import re
import sys
import time

payload = {
    "model": "dreamina-seedance-2-5-260628",
    "content": [
        {
            "type": "text",
            "text": "An orange cat running across a sunny meadow"
        }
    ],
    "duration": 5,
    "resolution": "720p",
    "ratio": "16:9",
    "generate_audio": False,
    "watermark": False
}


def request(method, path, data=None):
    conn = http.client.HTTPSConnection("api.hop-base.com", timeout=30)
    headers = {"Authorization": "Bearer " + os.environ["HOPBASE_API_KEY"],
               "Content-Type": "application/json"}
    try:
        conn.request(method, "/v1" + path, json.dumps(data) if data else None, headers)
        response = conn.getresponse()
        if not 200 <= response.status < 300:
            raise ValueError(f"HTTP {response.status}")
        return json.loads(response.read())
    finally:
        conn.close()


def checked_id(value):
    if not isinstance(value, str) or not re.fullmatch(r"(vt|kt|mmt)[A-Za-z0-9_-]+", value):
        sys.exit("Unconfirmed ID. Check your logs and console before retrying.")
    return value


def run(action):
    if not action:
        print("Offline preview", json.dumps(payload, indent=2))
        return
    if not os.environ.get("HOPBASE_API_KEY"):
        sys.exit("Set a dedicated key privately.")
    if action == ["--resume"]:
        task_id = checked_id(os.environ.get("TASK_ID"))
    elif action == ["--submit-paid"] and "TASK_ID" not in os.environ:
        models = request("GET", "/models")
        if payload["model"] not in {m["id"] for m in models["data"]}:
            sys.exit("Check model access. No task submitted.")
        created = request("POST", "/video/generate", payload)
        task_id = checked_id((created.get("task") or created).get("id"))
        print("Save TASK_ID=" + task_id, flush=True)
    else:
        sys.exit("Verify the action and TASK_ID. No task submitted.")

    for attempt in range(60):
        result = request("GET", "/video/tasks/" + task_id)
        task = result.get("task") or result
        if task.get("id") != task_id:
            sys.exit("Task ID mismatch. Check ownership.")
        status = task.get("status")
        if status in ("completed", "failed"):
            usd = (result.get("usage") or {}).get("cost_usd")
            if not re.fullmatch(r"[0-9]+(?:[.][0-9]+)?", str(usd)):
                usd = "pending verification"
            print(task_id, status, "USD", usd, task.get("outputs"))
            return
        if attempt < 59:
            time.sleep(10)
    sys.exit("Keep the ID and resume polling later. Do not resubmit.")


if __name__ == "__main__":
    try:
        run(sys.argv[1:])
    except (OSError, http.client.HTTPException, ValueError, TypeError, KeyError, AttributeError):
        sys.exit("Unconfirmed result. Check your key, original task and Usage. Do not resubmit.")
```

---

## Seedance 2.0 Real-Person Reference Asset Workflow

If your Seedance 2.0 prompt includes a reference image containing a recognizable real human face (including photorealistic AI portraits):

1. Passing the image inline in `content` can be rejected synchronously with `4xx` (`error.code: "input_sensitive"` — not billed).
2. Upload the public HTTP(S) image URL first with `POST /v1/sd/assets`, poll `GET /v1/sd/assets/{asset_id}` until `Status == "Active"`, and reference it as `asset://<asset_id>`.
3. **Seedance 2.5 difference**: Seedance 2.5 (`dreamina-seedance-2-5-260628` / `doubao-seedance-2-5-260628-a`) does **not** have an asset route and rejects `asset25-*` IDs; use public HTTP(S) URLs for non-person reference media.
