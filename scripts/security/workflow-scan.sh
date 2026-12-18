#!/usr/bin/env bash
# GitHub Actions workflow checks (pinned images):
#   * actionlint - syntax, expressions, shellcheck of run: blocks
#   * zizmor     - workflow security: template injection, excessive permissions, unpinned
#                  actions, credential persistence, dangerous triggers, cache poisoning ...
# zizmor's online audits (e.g. impostor commits) use GH_TOKEN when it is set; offline otherwise.
source "$(dirname "$0")/lib.sh"
status=0
scan_container "$ACTIONLINT_IMAGE" -- -color || status=1
docker_args=() zizmor_args=(--min-severity medium)
if [[ -n "${GH_TOKEN:-}" ]]; then docker_args=(--network -e GH_TOKEN); else zizmor_args+=(--offline); fi
scan_container "$ZIZMOR_IMAGE" ${docker_args[@]+"${docker_args[@]}"} -- \
  "${zizmor_args[@]}" --format plain .github/workflows || status=1
scan_container "$ZIZMOR_IMAGE" ${docker_args[@]+"${docker_args[@]}"} -- \
  "${zizmor_args[@]}" --format sarif .github/workflows > "$SECURITY_REPORTS/zizmor.sarif" || true
exit "$status"
