#!/usr/bin/env bash
# Secret scanning with TruffleHog (pinned image). Raw secret values never leave the pipe:
# TruffleHog's JSON goes straight into gate.py, which keeps only detector + location.
#
#   secret-scan.sh diff <base-commit> [head-ref]   new commits only; ANY candidate blocks
#   secret-scan.sh full                            whole git history; verified/unknown block
#
# Verification: TruffleHog checks candidates against the issuing service (for example
# Supabase, Brevo, AWS, GitHub) to tell live credentials from dead ones. That needs
# network access; pass --no-verification via TRUFFLEHOG_EXTRA_ARGS to stay offline.
source "$(dirname "$0")/lib.sh"
mode="${1:?usage: secret-scan.sh diff <base> [head] | full}"
args=(git file:///src --json --no-update --exclude-paths=/src/.github/secret-scan-exclude.txt)
# Result classes: new commits get the strictest net, including candidates TruffleHog's
# heuristics would drop as likely false positives (filtered_unverified). Real false positives
# are silenced with an inline `trufflehog:ignore` comment on that line, reviewed in the PR.
results_diff=verified,unknown,unverified,filtered_unverified
results_full=verified,unknown,unverified
case "$mode" in
  diff)
    base="${2:?base commit required}"; head="${3:-HEAD}"
    [[ "$base" =~ ^[0-9a-f]{40}$ ]] || { echo "Base must be a full commit SHA" >&2; exit 2; }
    if [[ "$base" =~ ^0+$ ]] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
      # New branch (zero SHA) or unknown base: fall back to the whole history.
      echo "Base commit not available; scanning full history instead." >&2
      mode=full
    else
      args+=(--since-commit "$base" --branch "$head")
    fi
    ;;
  full) ;;
  *) echo "Unknown mode: $mode" >&2; exit 2 ;;
esac
if [[ "$mode" == diff ]]; then args+=(--results="$results_diff"); else args+=(--results="$results_full"); fi
# shellcheck disable=SC2086  # TRUFFLEHOG_EXTRA_ARGS is an optional, space-separated flag list
scan_container "$TRUFFLEHOG_IMAGE" --network -- "${args[@]}" ${TRUFFLEHOG_EXTRA_ARGS:-} 2>"$SECURITY_REPORTS/trufflehog.log" \
  | python3 "$SECURITY_ROOT/scripts/security/gate.py" --report "$SECURITY_REPORTS/secrets.json" trufflehog --mode "$mode"
status=("${PIPESTATUS[@]}")
# TruffleHog itself must have completed: a crashed scan is a failed check, never a pass.
if [[ "${status[0]}" -ne 0 ]]; then
  echo "TruffleHog did not complete (exit ${status[0]}); see trufflehog.log in the report artifact." >&2
  exit 3
fi
grep -q '"msg":"finished scanning"' "$SECURITY_REPORTS/trufflehog.log" \
  || { echo "TruffleHog did not report a finished scan." >&2; exit 3; }
exit "${status[1]}"
