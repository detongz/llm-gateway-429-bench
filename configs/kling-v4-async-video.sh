#!/usr/bin/env bash
# Sanitized asynchronous Kling video & digital-human workflow for HopBase
# Contract reference:
#   - https://hop-base.com/llms.txt
#   - https://hop-base.com/en/docs/media/kling
#
# Demonstrates:
#   1. Key-scope verification via GET /v1/models
#   2. Async submission via POST /v1/video/generate (kling-v4 or kling-avatar)
#   3. Polling GET /v1/video/tasks/{task_id} until terminal status
#   4. Per-task cost reconciliation via usage.cost_usd (USD deducted) and usage.cost (CNY)
#
# Usage:
#   export HOPBASE_API_KEY="sk-your-kling-group-key"
#   MODE=kling-v4 bash configs/kling-v4-async-video.sh
#
#   # Or for kling-avatar (requires public HTTPS portrait image + prepared audio):
#   MODE=kling-avatar PORTRAIT_URL="https://example.com/portrait.jpg" \
#     AUDIO_URL="https://example.com/voice.mp3" bash configs/kling-v4-async-video.sh

set -euo pipefail

BASE_URL="${HOPBASE_BASE_URL:-https://api.hop-base.com/v1}"
API_KEY="${HOPBASE_API_KEY:-${LLM_API_KEY:-}}"
MODE="${MODE:-kling-v4}"
POLL_INTERVAL="${POLL_INTERVAL:-10}"
MAX_POLLS="${MAX_POLLS:-60}"

if [[ -z "$API_KEY" ]]; then
  echo "Error: set HOPBASE_API_KEY (or LLM_API_KEY) in your local environment first." >&2
  exit 2
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "Error: jq is required to parse task_id and usage.cost_usd." >&2
  exit 2
fi

echo "[1/3] Checking key scope via GET ${BASE_URL}/models ..."
MODELS_JSON="$(curl -fsSL "${BASE_URL}/models" -H "Authorization: Bearer ${API_KEY}")"
if ! echo "$MODELS_JSON" | jq -e --arg m "$MODE" '.data[]? | select(.id == $m)' >/dev/null; then
  echo "Warning: model '${MODE}' was not found in GET /v1/models for this key." >&2
  echo "Confirm your key includes the required Kling group before submitting paid tasks." >&2
  exit 1
fi

if [[ "$MODE" == "kling-avatar" ]]; then
  PORTRAIT_URL="${PORTRAIT_URL:?Set PORTRAIT_URL to a public HTTPS portrait image URL for kling-avatar}"
  AUDIO_URL="${AUDIO_URL:?Set AUDIO_URL to a public HTTPS audio file URL for kling-avatar}"
  # Note: Do NOT pass duration or videos for kling-avatar; audio length determines 1-20s output.
  PAYLOAD="$(jq -n \
    --arg img "$PORTRAIT_URL" \
    --arg audio "$AUDIO_URL" \
    '{
      model: "kling-avatar",
      resolution: "1080p",
      images: [{ url: $img }],
      extra: { sound_file: $audio }
    }')"
else
  PROMPT="${KLING_PROMPT:-Slow cinematic camera push across Victoria Harbour at dusk, realistic lighting, calm water reflections}"
  DURATION="${KLING_DURATION:-5}"
  RESOLUTION="${KLING_RESOLUTION:-1080p}"
  ASPECT_RATIO="${KLING_ASPECT_RATIO:-16:9}"
  PAYLOAD="$(jq -n \
    --arg model "$MODE" \
    --arg prompt "$PROMPT" \
    --argjson duration "$DURATION" \
    --arg resolution "$RESOLUTION" \
    --arg ratio "$ASPECT_RATIO" \
    '{
      model: $model,
      prompt: $prompt,
      duration: $duration,
      resolution: $resolution,
      aspect_ratio: $ratio
    }')"
fi

echo "[2/3] Submitting async task (${MODE}) to POST ${BASE_URL}/video/generate ..."
SUBMIT_RES="$(curl -fsSL -X POST "${BASE_URL}/video/generate" \
  -H "Authorization: Bearer ${API_KEY}" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD")"

TASK_ID="$(echo "$SUBMIT_RES" | jq -r '.id // .task_id // empty')"
if [[ -z "$TASK_ID" ]]; then
  echo "Failed to extract task_id from response:" >&2
  echo "$SUBMIT_RES" | jq . >&2
  exit 1
fi
echo "Submitted task_id: ${TASK_ID}"

echo "[3/3] Polling GET ${BASE_URL}/video/tasks/${TASK_ID} ..."
for ((i = 1; i <= MAX_POLLS; i++)); do
  TASK_RES="$(curl -fsSL "${BASE_URL}/video/tasks/${TASK_ID}" \
    -H "Authorization: Bearer ${API_KEY}")"
  STATUS="$(echo "$TASK_RES" | jq -r '.status // "unknown"')"
  echo "  poll ${i}/${MAX_POLLS}: status=${STATUS}"

  if [[ "$STATUS" == "completed" || "$STATUS" == "failed" || "$STATUS" == "cancelled" ]]; then
    COST_USD="$(echo "$TASK_RES" | jq -r '.usage.cost_usd // "n/a"')"
    COST_CNY="$(echo "$TASK_RES" | jq -r '.usage.cost // "n/a"')"
    CURRENCY="$(echo "$TASK_RES" | jq -r '.usage.currency // "CNY"')"
    echo ""
    echo "Terminal status : ${STATUS}"
    echo "Actual charge   : usage.cost_usd=${COST_USD} USD | usage.cost=${COST_CNY} ${CURRENCY}"
    if [[ "$STATUS" == "completed" ]]; then
      echo "Outputs (HopBase-hosted URLs expire 24h after completion — download promptly):"
      echo "$TASK_RES" | jq '.outputs // []'
    else
      echo "Failure details (unbilled failed tasks report usage.cost_usd=0):"
      echo "$TASK_RES" | jq '.error // .'
    fi
    exit 0
  fi
  sleep "$POLL_INTERVAL"
done

echo "Polling timed out after ${MAX_POLLS} attempts. Resume manually with:" >&2
echo "  curl -fsSL \"${BASE_URL}/video/tasks/${TASK_ID}\" -H \"Authorization: Bearer \$HOPBASE_API_KEY\" | jq ." >&2
exit 1
