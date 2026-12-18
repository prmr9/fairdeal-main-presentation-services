# Security policy

## Reporting a vulnerability

Do not open a public issue. Email the repository owner, or use GitHub's private vulnerability
reporting if it is enabled. Include steps to reproduce. **Never include a live credential.**

## Security gates

The same policy applies in both FairDeal repositories. CI enforces it through
`scripts/security/gate.py` and the scanner configurations in this repository.

| Severity | Pull request / push to a branch | Main pipeline / Staging release | Production release |
|---|---|---|---|
| **Verified or unverifiable credential** | Blocks (any secret-like candidate in new commits blocks) | Blocks | Blocks; rotate the credential first |
| **Critical vulnerability** (CVSS ≥ 9) | Blocks when introduced by the change | Blocks (SBOM, image, dependency gates) | Blocks |
| **High** (CVSS 7–8.9) | Blocks when introduced (dependencies, Semgrep `ERROR`) | Blocks if new | Blocks unless formally accepted (below) |
| **Medium / low** | Reported in the job summary | Tracked | Tracked |
| SonarQube Cloud quality gate ("Sonar way", new code) | Fails the job | Fails the pipeline | Prerequisite |
| ZAP rule marked `FAIL` in `.zap/rules.tsv` | n/a (DAST does not run on PRs) | Fails the DAST run | Prerequisite (Staging must be clean) |
| Privileged credential in a built client bundle (`check-bundle.py`) | Blocks | Blocks | Blocks |
| Build or test failure | Blocks | Blocks | Blocks |

Existing findings were recorded before enforcement in
[docs/security/BASELINE-2026-12-18.md](docs/security/BASELINE-2026-12-18.md). Gates compare
against the base commit so that existing debt does not block unrelated work.

**A scanner that crashes, times out or cannot read its input fails the check. It is never
treated as a pass.** If a tool is not configured (for example SonarQube Cloud without
`SONAR_TOKEN`), the job summary says **NOT RUN** in bold.

## Accepting a risk (suppressions)

A suppression is only valid when it records **what, why, who and until when**, and is reviewed
in a pull request like any other change:

| Tool | Where | Required content |
|---|---|---|
| OSV-Scanner | `osv-scanner.toml` `[[IgnoredVulns]]` | `id`, `reason` (with owner), `ignoreUntil` ≤ 90 days. It expires automatically. |
| Grype | `.grype.yaml` `ignore:` | Comment line above: reason, owner, review-by date ≤ 90 days |
| Semgrep | `// nosemgrep: <rule-id> -- <reason>` on the line above the finding | Rule id and reason; long-lived ones are listed in the baseline document |
| TruffleHog | `trufflehog:ignore` comment on the line, or a path in `.github/secret-scan-exclude.txt` | Only for proven non-secrets (test fixtures, public certificates) |
| ZAP | `.zap/rules.tsv` `IGNORE` / `WARN` | Reason in the third column |

Never disable a scanner, delete its workflow or widen an exclusion to make CI pass.

## Credential exposure

If a scanner, review or anyone else finds a real credential in code, history, logs or an artifact:

1. **Rotate it first**, at the issuer. Removing it from the code does not invalidate it.
   - Supabase secret key / JWT secret: Dashboard → Project Settings → API keys. Create a new secret key, roll it out to `/opt/kirana/kirana.env` on each host, then revoke the old key.
   - Supabase database password: Dashboard → Database → Reset password; update `DATABASE_URL` on the hosts.
   - Brevo SMTP key / API key: Brevo → SMTP & API → generate a new key, delete the old one.
   - GitHub token: Settings → Developer settings → revoke.
   - Android signing key: a leaked upload key must be reset through Google Play (upload-key reset). A leaked APK signing key for a sideloaded app cannot be revoked, so treat it as a re-issue of the app.
2. Remove it from the code. If it was pushed, rewrite history only after rotation, and only in coordination with every clone.
3. Check the issuer's logs for use between exposure and revocation.
4. Record the incident (date, credential type, location, rotation time) in the pull request that removes it. Never record the value.

Scanner reports, CI logs and artifacts contain the credential *type and location* only.

## Secrets handling rules

- This repository builds public client code. It must never contain or receive privileged credentials (Supabase secret/service_role key, database URL, Brevo/SMTP credentials). Those exist only in the API's runtime configuration.
- The admin console and customer app get the Supabase URL and **publishable** key at runtime from the API's `/api/v1/config`. `EXPO_PUBLIC_*` values are compiled into the app and are public by definition.
- Every build is checked by `scripts/security/check-bundle.py` before it is published as an artifact.
- Android signing keys stay on the release workstation (`scripts/init-android-signing.py`) and are never given to CI.
- Pull-request workflows never receive deployment credentials. Staging and Production environments accept only the `main` branch.
