# DevSecOps: presentation services

This document covers how the admin console (`admin/`, React + Vite) and the customer app (`mobile/`, Expo) are checked, gated and packaged. The API repository, `fairdeal-main-api-services`, uses the same model and tool versions. Its `docs/DEVSECOPS.md` holds the full rationale, the tool comparison and the GitHub plan limits. This page covers what is specific to the frontends.

Companion documents:

- [ENVIRONMENTS.md](ENVIRONMENTS.md): environment matrix and the secret and variable inventory.
- [security/BASELINE-2026-12-18.md](security/BASELINE-2026-12-18.md): first scan results and tracked findings.
- [../SECURITY.md](../SECURITY.md): reporting, suppression rules and rotation.

**GitHub Actions is the only CI/CD system.** Jenkins is retired.

## 1. Status at a glance (19 December 2026)

| Area | Status |
| --- | --- |
| Workflows, scanners and bundle checker | **Running on GitHub** for every PR and for pushes to `main` and `develop` |
| Scanners, run locally with pinned versions | **Run, with results** (section 6) |
| Negative tests: secret key in a bundle, `EXPO_PUBLIC_*` secret, token in `localStorage` | **Blocked or flagged as intended** |
| SonarQube Cloud | **Configured, not run** (needs `SONAR_TOKEN`) |
| GitHub Environments Development, Staging, Production | **Created** |
| Dependabot alerts and security updates | **Enabled** |
| Hosting of the admin console | **On AWS**, released from the FairDeal console ([HOSTING-AWS.md](HOSTING-AWS.md)) |
| Hosting of the customer web build | **None.** It is built and checked, but not deployed |
| Android APK/AAB | Built and signed **locally** (`scripts/build-*-android.sh`); not in CI, because the upload key must not leave the release machine |

## 2. Frontend-specific risks and controls

| Risk | Control |
| --- | --- |
| A Supabase secret or service-role key, a Brevo key, a database URL or an AWS key ends up in a shipped bundle | `scripts/security/check-bundle.py` scans every built bundle (CI and release) for secret-key prefixes, service-role JWTs, private keys, DSNs and server-only variable names. It prints only the type of match and the file. It fails if the build directory is missing or empty |
| A secret is added as an `EXPO_PUBLIC_*` variable (Expo inlines these into the app) | Semgrep rule `fairdeal-expo-public-secret` (ERROR) |
| A privileged Supabase key is used in client code | Semgrep rule `fairdeal-privileged-supabase-key-in-client` (ERROR) |
| Session tokens kept in `localStorage` | Semgrep rule `fairdeal-token-in-local-storage` (WARNING). Admin uses sessionStorage; native uses SecureStore. See F-2 for the web preview |
| Open redirect from URL parameters | Semgrep rule `fairdeal-open-redirect-from-url` (WARNING) |
| Supabase config hard-coded per environment | None needed: the apps fetch `url` and `publishableKey` from the API (`/api/v1/config`) at runtime |
| Expo SDK upgrades break native builds | Dependabot allows only **patch** updates for the Expo SDK packages, grouped; minor and major SDK moves are manual |
| Stale lockfiles give false or missed CVE results | The unused, outdated `admin/package-lock.json` was removed; the root workspace lockfile is the only source |

## 3. Workflows

| File | Trigger | Purpose |
| --- | --- | --- |
| `ci.yml` | Push (not `main`), call, manual | Typecheck, build, `check-bundle` on `admin/dist`, tests, `npm audit` (critical), audit signatures, `gates` |
| `code-quality.yml` | PR, call, manual | SonarQube Cloud with admin coverage (`admin/coverage/lcov.info`) |
| `security-sast.yml` | PR, call, Monday | Semgrep (`p/react`, `p/typescript`, `p/xss`, `p/jwt`, project rules) |
| `secret-scanning.yml` | Push, PR, call, Tuesday full | TruffleHog |
| `dependency-security.yml` | PR, call, Wednesday | OSV-Scanner (PR: new High+; weekly: Critical) |
| `workflow-security.yml` | PR (workflow changes), call, Thursday | actionlint + zizmor |
| `sbom.yml` | Call, Friday, manual | CycloneDX for `admin-console` and `customer-app`, SPDX copies, Grype |
| `dast.yml` | Saturday, manual | Passive ZAP baseline of the Staging admin and customer-web URLs. Reports **NOT RUN** when they are unset. Refuses production origins |
| `pipeline-main.yml` | Push to `main` | All gates, then `security-gate`, then publish the admin bundle. No deployment |
| `pipeline-develop.yml` | Push to `develop` | Gates, publish the admin bundle, deploy to Development |
| `publish-admin.yml` | Call | One write-once admin bundle per commit |
| `deploy-*.yml`, `deploy-aws.yml` | FairDeal console, `pipeline-develop` | Install a published bundle on one environment's host |
| `release-bundles.yml` | Call, manual | Environment bundles: build → `check-bundle` → `.tgz` + `SHA256SUMS` artifact. Production needs the `PRODUCTION_DEPLOYERS` allowlist and the typed `RELEASE <sha>` |

```mermaid
flowchart LR
  PR[Pull request] --> Q[Sonar] & S[Semgrep] & T[TruffleHog] & O[OSV] & W[actionlint/zizmor]
  D[Push to develop] --> DG{develop-gate} -- pass --> P1[publish-admin] --> DEV[(Development)]
  M[Push to main] --> G{security-gate} -- pass --> P2[publish-admin]
  G -- fail --> X[Stop]
  P2 -.-> CON[FairDeal console] -- signed approval --> ST[(Staging)]
  CON -- team admin approval, signed --> PROD[(Production)]
  MAN[Manual] --> RB[release-bundles] --> ART[Checked bundles as artifacts, not deployed]
```

## 4. Gate policy

The rules are the same as in the API repository:

- PRs are blocked only by findings they *introduce*.
- Scheduled scans cover everything.
- A scanner crash, timeout or missing report **fails** the job.
- Suppressions need a reason, an owner and a review date.

The added gate here is **`check-bundle.py`, which has no baseline**: any match fails the build.

Run locally (Docker required; output goes to `security-reports/`):

```bash
npm run build && python3 scripts/security/check-bundle.py admin/dist
bash scripts/security/secret-scan.sh full
bash scripts/security/sast-scan.sh
bash scripts/security/dependency-scan.sh --fail-on critical
bash scripts/security/workflow-scan.sh
bash scripts/security/sbom.sh
npm --workspace admin run test:coverage
```

## 5. GitHub configuration

Already done: environments created (Staging and Production limited to `main`); Dependabot alerts and security updates enabled.

To do:

1. Add the secrets and variables from [ENVIRONMENTS.md](ENVIRONMENTS.md).
2. In SonarQube Cloud, import the project as `prmr9_fairdeal-main-presentation-services`, turn off Automatic Analysis, and add `SONAR_TOKEN`.
3. In Actions settings, restrict allowed actions to GitHub, verified creators and `SonarSource/*`.
4. After a GitHub Pro or Team upgrade, make these checks required: `gates`, `sonar`, `semgrep`, `trufflehog`, `osv-scanner`.

## 6. Validation report (run locally on 18 December 2026)

| Check | Result |
| --- | --- |
| actionlint 1.7.12 | Pass, 0 errors |
| zizmor 1.33.1 (medium+) | 0 findings |
| Typecheck and admin build | Pass |
| `check-bundle.py` on `admin/dist` (3 files) and the customer web export (6 files) | Pass |
| `check-bundle.py` negative tests (fake secret key, fake service-role JWT in a bundle) | **Blocked** |
| Admin tests with coverage | Pass, **70.6 %** lines |
| TruffleHog, full history | 0 findings |
| OSV-Scanner | 2 Medium (`minimatch`, F-1); passes the Critical threshold |
| Semgrep | Pass, after inline annotations with reasons |
| Semgrep negative tests | `EXPO_PUBLIC_SUPABASE_SECRET_KEY` flagged (ERROR); `localStorage` token flagged (WARNING) |
| SBOM + Grype | `admin-console` 13 components, 0 findings; `customer-app` 430 components, 2 non-critical findings |

**Not validated:**

- SonarQube (no token yet).
- Workflow runs on GitHub.
- ZAP against Staging (no Staging URL).
- Mobile tests (there are none; see F-3).

Actions minutes for this repository are estimated at 300 to 500 a month. The API repository uses about 1,200. Both share the account's 2,000-minute Free quota.

## 7. Manual actions

1. Set up SonarQube Cloud and add `SONAR_TOKEN`.
2. Set `STAGING_CUSTOMER_WEB_URL` only if a customer web build is ever hosted.
3. Keep the Android upload keystore (`ci-output/android-signing/`) off GitHub. Back it up offline. A lost or leaked upload key needs a Play Console key reset (see SECURITY.md).
4. Decide on a domain before the production app is published ([HOSTING-AWS.md](HOSTING-AWS.md#customer-app-expo)).

No credential rotation is needed: no exposures were found.
