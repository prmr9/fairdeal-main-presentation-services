# shellcheck shell=bash
# Shared helpers for scripts/security/*.sh. Source it; do not execute it.
# Loads pinned tool images from tools.env and provides a hardened `scan_container`.
set -euo pipefail

SECURITY_ROOT="$(git rev-parse --show-toplevel)"
SECURITY_REPORTS="${SECURITY_REPORTS:-$SECURITY_ROOT/security-reports}"
mkdir -p "$SECURITY_REPORTS"

while IFS='=' read -r key value; do
  [[ "$key" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue
  [[ "$value" =~ ^[A-Za-z0-9._/:@-]+$ ]] || { echo "Invalid pinned value for $key" >&2; exit 2; }
  if [[ -z "${!key:-}" ]]; then export "$key=$value"; fi
done < "$SECURITY_ROOT/scripts/security/tools.env"

# Run a pinned scanner image: no network unless asked, repository mounted read-only,
# reports directory writable, git told the mounted checkout is safe.
#   scan_container <image> [--network] [--rw] [docker args --] <command...>
scan_container() {
  local image="$1"; shift
  local network=(--network none) mode=ro
  if [[ "${1:-}" == "--network" ]]; then network=(); shift; fi
  # --rw: the tool must modify the checkout (Semgrep's baseline mode checks out the base
  # commit and restores HEAD afterwards). Use only on a clean, disposable checkout (CI).
  if [[ "${1:-}" == "--rw" ]]; then mode=rw; shift; fi
  local extra=()
  while [[ $# -gt 0 && "$1" != "--" ]]; do extra+=("$1"); shift; done
  [[ "${1:-}" == "--" ]] && shift
  docker run --rm ${network[@]+"${network[@]}"} \
    --user "$(id -u):$(id -g)" \
    -e HOME=/tmp \
    -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' \
    -v "$SECURITY_ROOT:/src:$mode" \
    -v "$SECURITY_REPORTS:/reports" \
    -w /src ${extra[@]+"${extra[@]}"} "$image" "$@"
}

# Syft / Grype run as non-root in minimal images: give them a writable in-memory /tmp, no
# update checks, and (Grype) a persistent vulnerability-database cache under the reports dir.
#   anchore_run <syft|grype> <host dir mounted at /work> <args...>
anchore_run() {
  local tool="$1" work="$2"; shift 2
  local image="$SYFT_IMAGE" extra=(--network none)
  if [[ "$tool" == grype ]]; then
    image="$GRYPE_IMAGE"; extra=()
    mkdir -p "$SECURITY_REPORTS/.grype-db"
    extra+=(-v "$SECURITY_REPORTS/.grype-db:/grype-db" -e GRYPE_DB_CACHE_DIR=/grype-db
            -v "$SECURITY_ROOT/.grype.yaml:/grype.yaml:ro")
  fi
  docker run --rm ${extra[@]+"${extra[@]}"} --user "$(id -u):$(id -g)" -e HOME=/tmp \
    --tmpfs /tmp:rw,exec,size=3g,mode=1777 -e SYFT_CHECK_FOR_APP_UPDATE=false -e GRYPE_CHECK_FOR_APP_UPDATE=false \
    -v "$work:/work" "$image" "$@"
}
