#!/usr/bin/env bash
# Software Bill of Materials + vulnerability assessment for the two client applications:
#   admin-console  - npm workspace `admin` (React/Vite SPA), runtime dependencies
#   customer-app   - npm workspace `mobile` (Expo React Native + web), runtime dependencies
# CycloneDX 1.6 JSON (purls, licenses, dependency graph) from the installed npm tree, an SPDX
# 2.3 copy via Syft, and a Grype assessment of each. Policy: critical blocks (default).
# Native Android libraries resolved by Gradle at `expo prebuild` time are not in the npm
# tree; scan a generated android/ project separately if you ship a release APK.
# Requires `npm ci` to have run.
#   sbom.sh [--fail-on critical|high|none]
source "$(dirname "$0")/lib.sh"
fail_on="critical"
[[ "${1:-}" == "--fail-on" ]] && fail_on="$2"
out="$SECURITY_ROOT/sbom"
rm -rf "$out"; mkdir -p "$out"
cd "$SECURITY_ROOT"
status=0
for pair in admin:admin-console mobile:customer-app; do
  workspace="${pair%%:*}" name="${pair#*:}"
  npx --yes "@cyclonedx/cyclonedx-npm@${CYCLONEDX_NPM_VERSION}" \
    --workspace "$workspace" --omit dev --spec-version 1.6 --output-reproducible \
    --output-format JSON --output-file "$out/$name.cdx.json"
  anchore_run syft "$out" convert "/work/$name.cdx.json" -o "spdx-json=/work/$name.spdx.json"
  anchore_run grype "$out" "sbom:/work/$name.cdx.json" -c /grype.yaml -o json --file "/work/$name.grype.json" --quiet
  python3 scripts/security/gate.py --report "$SECURITY_REPORTS/sbom-$name.json" \
    grype --input "$out/$name.grype.json" --label "$name" --fail-on "$fail_on" || status=1
done
python3 - "$out" <<'EOF'
import json, sys, pathlib
for f in sorted(pathlib.Path(sys.argv[1]).glob("*.cdx.json")):
    d = json.loads(f.read_text())
    comps = d.get("components", [])
    print(f"{f.name}: {len(comps)} components, {len(d.get('dependencies', []))} dependency entries, "
          f"{sum(1 for c in comps if c.get('licenses'))} with license data")
EOF
exit "$status"
