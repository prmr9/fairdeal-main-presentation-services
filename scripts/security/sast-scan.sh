#!/usr/bin/env bash
# Static application security testing with Semgrep Community Edition (pinned image, no login,
# metrics off). Registry rule packs are downloaded at scan time; project rules live in .semgrep/.
#
#   sast-scan.sh [--baseline <commit>] [--fail-on error|warning|none]
#
# --baseline: only findings introduced after <commit> are reported (pull requests, pushes).
source "$(dirname "$0")/lib.sh"
baseline="" fail_on="error"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --baseline) baseline="$2"; shift 2 ;;
    --fail-on) fail_on="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done
configs=(p/javascript p/typescript p/react p/owasp-top-ten p/jwt p/xss p/python .semgrep/)
args=(semgrep scan --metrics=off --disable-version-check --quiet --timeout 30
      --json-output=/reports/semgrep.json --sarif-output=/reports/semgrep.sarif)
for c in "${configs[@]}"; do args+=(--config "$c"); done
scope="full repository" access=()
if [[ -n "$baseline" && ! "$baseline" =~ ^0+$ ]] && git cat-file -e "$baseline^{commit}" 2>/dev/null; then
  # Baseline mode checks out the base commit inside the checkout, so it needs a clean tree.
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    echo "Baseline mode needs a clean working tree (commit or stash first)." >&2; exit 2
  fi
  args+=(--baseline-commit "$baseline")
  scope="changes since ${baseline:0:12}" access=(--rw)
fi
code=0
scan_container "$SEMGREP_IMAGE" --network ${access[@]+"${access[@]}"} -e SEMGREP_SEND_METRICS=off -- "${args[@]}" || code=$?
# Without --error, 0 means the scan ran; anything else is a scanner/config failure.
[[ "$code" -eq 0 ]] || { echo "Semgrep failed (exit $code)" >&2; exit 3; }
python3 "$SECURITY_ROOT/scripts/security/gate.py" --report "$SECURITY_REPORTS/sast.json" \
  semgrep --input "$SECURITY_REPORTS/semgrep.json" --fail-on "$fail_on" --scope "$scope"
