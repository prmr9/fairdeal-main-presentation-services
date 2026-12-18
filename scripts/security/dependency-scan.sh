#!/usr/bin/env bash
# Known-vulnerability scan of lockfiles with OSV-Scanner (pinned image), then the policy gate.
#
#   dependency-scan.sh [--base <commit>] [--fail-on critical|high|none]
#
# With --base, the same scan runs on a worktree of <commit> and only vulnerabilities
# the change introduces can block (pull requests and pushes). Without it, every
# finding at or above --fail-on blocks (releases and scheduled scans).
# Accepted risks live in osv-scanner.toml ([[IgnoredVulns]] with reason + ignoreUntil).
source "$(dirname "$0")/lib.sh"
base="" fail_on="high"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --base) base="$2"; shift 2 ;;
    --fail-on) fail_on="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

osv() { # <mounted dir> <output json>
  local dir="$1" out="$2" code=0
  docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$dir:/src:ro" -v "$SECURITY_REPORTS:/reports" \
    "$OSV_SCANNER_IMAGE" scan source --recursive --config=/src/osv-scanner.toml \
    --format json --output-file "/reports/$out" /src 2>>"$SECURITY_REPORTS/osv-scanner.log" || code=$?
  # 0 = clean, 1 = vulnerabilities found, 128 = no packages found; anything else is a scanner failure.
  case "$code" in 0|1) ;; 128) echo '{"results":[]}' > "$SECURITY_REPORTS/$out" ;;
    *) echo "OSV-Scanner failed (exit $code); see osv-scanner.log" >&2; exit 3 ;; esac
}

osv "$SECURITY_ROOT" osv-head.json
gate=(python3 "$SECURITY_ROOT/scripts/security/gate.py" --report "$SECURITY_REPORTS/dependencies.json"
      osv --head "$SECURITY_REPORTS/osv-head.json" --fail-on "$fail_on")
if [[ -n "$base" && ! "$base" =~ ^0+$ ]] && git cat-file -e "$base^{commit}" 2>/dev/null; then
  # Under the reports directory (not /tmp) so container runtimes that only share the home
  # folder (Colima, Docker Desktop defaults) can mount it.
  worktree="$(mktemp -d "$SECURITY_REPORTS/base-worktree.XXXXXX")"
  trap 'git -C "$SECURITY_ROOT" worktree remove --force "$worktree" >/dev/null 2>&1 || true' EXIT
  git -C "$SECURITY_ROOT" worktree add --detach "$worktree" "$base" >/dev/null 2>&1
  [[ -f "$worktree/osv-scanner.toml" ]] || cp "$SECURITY_ROOT/osv-scanner.toml" "$worktree/osv-scanner.toml"
  osv "$worktree" osv-base.json
  gate+=(--base "$SECURITY_REPORTS/osv-base.json")
fi
"${gate[@]}"
