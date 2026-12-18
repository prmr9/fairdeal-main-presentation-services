#!/usr/bin/env bash
# PASSIVE OWASP ZAP baseline of a deployed client (admin console or customer web app) on
# STAGING: spider + passive rules only (headers, CSP, cookies, mixed content, information
# disclosure). No attack payloads; never point it at production.
# Active API testing belongs to the API repository (its dast.yml), which owns the endpoints.
#   dast-baseline.sh <label> <https://staging-origin>
source "$(dirname "$0")/lib.sh"
label="${1:?usage: dast-baseline.sh <label> <origin>}" target="${2:?origin required}"
[[ "$label" =~ ^[a-z0-9-]+$ ]] || { echo "Invalid label" >&2; exit 2; }
[[ "$target" =~ ^https?://[A-Za-z0-9.-]+(:[0-9]{2,5})?$ ]] || { echo "Target must be a bare origin" >&2; exit 2; }
if [[ -n "${PRODUCTION_ORIGINS:-}" ]]; then
  IFS=',' read -ra prod <<< "$PRODUCTION_ORIGINS"
  for p in "${prod[@]}"; do [[ "${target%/}" == "${p%/}" ]] && { echo "Refusing to scan production." >&2; exit 2; }; done
fi
zapdir="$SECURITY_REPORTS/zap"
mkdir -p "$zapdir"; chmod 0777 "$zapdir"
cp "$SECURITY_ROOT/.zap/rules.tsv" "$zapdir/rules.tsv"
code=0
docker run --rm -v "$zapdir:/zap/wrk:rw" "$ZAP_IMAGE" zap-baseline.py -t "$target/" -j -m 3 \
  -c rules.tsv -I -J "$label.json" -r "$label.html" || code=$?
python3 "$SECURITY_ROOT/scripts/security/gate.py" --report "$SECURITY_REPORTS/dast-$label.json" \
  zap --input "$zapdir/$label.json" --label "$label ($target)" || true
case "$code" in 0|2) exit 0 ;; 1) echo "ZAP: FAIL rule triggered" >&2; exit 1 ;; *) echo "ZAP error ($code)" >&2; exit 3 ;; esac
