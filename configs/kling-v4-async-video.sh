#!/usr/bin/env bash
# Kling video and avatar tasks. Contract: https://hop-base.com/en/docs/media/kling
# --preview      Offline, even if your shell already has a key and a task ID.
# --resume       Requires TASK_ID from a verified submission. Only polls that ID.
# --check-model  Checks key scope only. Never submits.
# --submit-paid  One NEW, billable generation. A set TASK_ID blocks this mode.
# No arguments: preview unless TASK_ID is set, in which case resume only.
set -euo pipefail

stop() { printf '%s\n' "$1" >&2; exit 2; }
valid_id() {
  [[ "$1" =~ ^kt[A-Za-z0-9_-]+$ ]]
}
[[ $# -le 1 ]] || stop "Pass one action only."
action=--preview
if [[ $# == 1 ]]; then
  action=$1
elif [[ -n "${TASK_ID+x}" ]]; then
  action=--resume
fi
case "$action" in
  --resume) valid_id "${TASK_ID-}" || stop "Set TASK_ID to the verified original Kling ID (kt...). No request sent." ;;
  --submit-paid)
    [[ -z "${TASK_ID+x}" ]] || stop "TASK_ID is set. Use --resume to check that job. No request sent." ;;
  --preview|--check-model) ;;
  *) stop "Choose --preview, --resume, --check-model or --submit-paid." ;;
esac
command -v jq >/dev/null || stop "Install jq to use this example."
MODE="${MODE:-kling-v4}"
if [[ "$action" == --preview || "$action" == --submit-paid ]]; then
  [[ "$MODE" == kling-v4 || "$MODE" == kling-avatar ]] || stop "Choose kling-v4 or kling-avatar."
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
  if [[ "$action" == --preview ]]; then
    echo 'Offline preview. No HTTP requests. Check model access and pricing before paying.'
    printf '%s\n' "$PAYLOAD"
    exit 0
  fi
fi

BASE_URL="${HOPBASE_BASE_URL:-https://api.hop-base.com/v1}"
BASE_URL="${BASE_URL%/}"
[[ "$BASE_URL" == https://* ]] || stop "Use an HTTPS base URL."
[[ -n "${HOPBASE_API_KEY:-}" ]] || stop "Set a dedicated HOPBASE_API_KEY privately."
command -v curl >/dev/null || stop "Install curl to use this example."
POLL_INTERVAL="${POLL_INTERVAL:-10}"
MAX_POLLS="${MAX_POLLS:-60}"
[[ "$MAX_POLLS" =~ ^[1-9][0-9]{0,4}$ && "$POLL_INTERVAL" =~ ^[1-9][0-9]{0,4}$ ]] ||
  stop "Use positive integers for MAX_POLLS and POLL_INTERVAL."

# Ignore curlrc (including retries), set timeouts and do not follow redirects.
request() {
  curl -q -g -fsS --connect-timeout 10 --max-time 30 --retry 0 \
    -H "Authorization: Bearer $HOPBASE_API_KEY" "$@"
}
# Reject missing or conflicting identifiers, including concatenated responses.
response_id() {
  jq -ser '
    select(length == 1) | .[0] | select(.error == null or .status == "failed") |
    [.id, .task_id] | map(select(. != null)) | unique |
    select(length == 1) | .[0] | strings | select(test("^kt[A-Za-z0-9_-]+\\z"))'
}

if [[ "$action" != --resume ]]; then
  request "$BASE_URL/models" | jq -e --arg m "$MODE" 'any(.data[]?; .id == $m)' >/dev/null ||
    stop "Could not verify model access. Check the key group and model. No task submitted."
  echo "Model visible: $MODE"
  if [[ "$action" == --check-model ]]; then exit 0; fi
  echo "Submitting one paid $MODE task. Save the returned ID."
  if ! TASK_ID="$(request -X POST "$BASE_URL/video/generate" \
       -H "Content-Type: application/json" -d "$PAYLOAD" | response_id)" || ! valid_id "$TASK_ID"; then
    stop "Submission unconfirmed. Check request logs, tasks and Usage before retrying. Do not guess an ID."
  fi
  printf 'Submitted TASK_ID=%s\n' "$TASK_ID"
fi

echo "Polling only TASK_ID=$TASK_ID"
for ((i=1; i<=MAX_POLLS; i++)); do
  result="$(request "$BASE_URL/video/tasks/$TASK_ID")" ||
    stop "Polling interrupted. Keep TASK_ID=$TASK_ID and use --resume. Do not resubmit."
  returned="$(response_id <<<"$result")" || stop "Unverified response for $TASK_ID. Check Usage."
  [[ "$returned" == "$TASK_ID" ]] || stop "Different task returned. Stop and verify ownership."
  status="$(jq -er '.status | strings | select(length > 0)' <<<"$result")" ||
    stop "Missing status. Keep TASK_ID=$TASK_ID and check the original task."
  printf 'Poll %s/%s: %s\n' "$i" "$MAX_POLLS" "$status"
  if [[ "$status" == completed || "$status" == failed ]]; then
    jq -r '
      .usage.cost_usd as $usd |
      if (($usd | type) == "number" and $usd >= 0 and ($usd | isfinite)) or
         (($usd | type) == "string" and ($usd | test("^[0-9]+([.][0-9]+)?\\z")))
      then "usage.cost_usd=\($usd) USD. Count once per task. The CNY field is the same charge."
      else "Charge pending verification. Check this task in Usage." end' <<<"$result"
    if [[ "$status" == failed ]]; then
      jq '.error // "Task failed"' <<<"$result" >&2
      exit 1
    fi
    jq '.outputs // []' <<<"$result"
    exit 0
  fi
  if (( i < MAX_POLLS )); then sleep "$POLL_INTERVAL"; fi
done
stop "Polling limit reached. Keep TASK_ID=$TASK_ID and use --resume. Do not resubmit."
