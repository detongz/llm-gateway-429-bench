#!/usr/bin/env bash
# Run from the repository root. Only jq and a fake curl appear on the test PATH.
set -euo pipefail
box="$(mktemp -d)"
trap 'rm -rf "$box"' EXIT
ln -s "$(command -v jq)" "$box/jq"
cat > "$box/curl" <<'FAKE'
#!/bin/bash
set -eu
for arg in "$@"; do
  case "$arg" in
    https://offline.invalid/v1/models)
      echo 'models' >>"$LOG"
      echo '{"data":[{"id":"kling-v4"},{"id":"kling-avatar"}]}'
      exit 0 ;;
    https://offline.invalid/v1/video/generate)
      echo 'submit' >>"$LOG"
      if [[ "$CASE" == timeout ]]; then exit 28; fi
      if [[ "$CASE" == missing ]]; then echo '{}'; else echo '{"id":"ktNew"}'; fi
      exit 0 ;;
    https://offline.invalid/v1/video/tasks/*)
      id="${arg##*/}"
      echo "poll $id" >>"$LOG"
      case "$CASE" in
        mismatch) echo '{"id":"ktOther","status":"completed","usage":{"cost_usd":2}}' ;;
        charged) echo '{"id":"ktOld","status":"completed","usage":{"cost_usd":"0.125","cost":0.85,"currency":"CNY"}}' ;;
        zero) echo '{"id":"ktOld","status":"failed","usage":{"cost_usd":0},"error":{"code":"test"}}' ;;
        wait) echo '{"id":"ktOld","status":"processing"}' ;;
        poll_error) exit 28 ;;
        bad_cost) echo '{"id":"ktOld","status":"completed","usage":{"cost_usd":"?"}}' ;;
        *) printf '{"id":"%s","status":"completed","outputs":[]}\n' "$id" ;;
      esac
      exit 0 ;;
  esac
done
echo unexpected >>"$LOG"
exit 1
FAKE
chmod +x "$box/curl"

check() {
  local name=$1 rc=$2 calls=$3 phrase=$4 action=$5 actual=0
  shift 5
  : >"$box/calls"
  env -i PATH="$box" LOG="$box/calls" CASE="$name" MAX_POLLS=1 \
    HOPBASE_BASE_URL=https://offline.invalid/v1 HOPBASE_API_KEY=offline-test "$@" \
    /bin/bash configs/kling-v4-async-video.sh ${action:+"$action"} >"$box/result" 2>&1 || actual=$?
  if [[ "$rc" != "$actual" || "$calls" != "$(<"$box/calls")" ]] || ! grep -Fq "$phrase" "$box/result"; then
    echo "FAIL $name (exit $actual)" >&2
    cat "$box/calls" "$box/result" >&2
    exit 1
  fi
  echo "ok $name"
}

check default 0 '' 'Offline preview' ''
check explicit_preview 0 '' 'Offline preview' --preview TASK_ID=ktOld
check avatar 0 '' 'sound_file' --preview MODE=kling-avatar PORTRAIT_URL=https://offline.invalid/p AUDIO_URL=https://offline.invalid/a
check models 0 models 'Model visible' --check-model
check resume 0 'poll ktOld' 'pending verification' --resume TASK_ID=ktOld
check legacy 0 'poll ktOld' 'pending verification' '' TASK_ID=ktOld
check absent 2 '' 'verified original' --resume
check blank 2 '' 'verified original' '' TASK_ID=
check whitespace 2 '' 'verified original' --resume 'TASK_ID=   '
check malformed 2 '' 'verified original' --resume TASK_ID=ktWrong/path
check conflict 2 '' 'No request sent' --submit-paid TASK_ID=ktOld
check conflict_empty 2 '' 'No request sent' --submit-paid TASK_ID=
check wrong_action 2 '' 'Choose' --submit
check timeout 2 $'models\nsubmit' 'unconfirmed' --submit-paid
check missing 2 $'models\nsubmit' 'unconfirmed' --submit-paid
check new 0 $'models\nsubmit\npoll ktNew' 'pending verification' --submit-paid
check mismatch 2 'poll ktOld' 'Different task' --resume TASK_ID=ktOld
check zero 1 'poll ktOld' 'usage.cost_usd=0 USD' --resume TASK_ID=ktOld
check wait 2 'poll ktOld' 'Polling limit' --resume TASK_ID=ktOld
check poll_error 2 'poll ktOld' 'Polling interrupted' --resume TASK_ID=ktOld
check bad_cost 0 'poll ktOld' 'pending verification' --resume TASK_ID=ktOld
check charged 0 'poll ktOld' 'usage.cost_usd=0.125 USD' --resume TASK_ID=ktOld
check key 2 '' 'dedicated HOPBASE_API_KEY' --resume TASK_ID=ktOld HOPBASE_API_KEY= LLM_API_KEY=offline-only
