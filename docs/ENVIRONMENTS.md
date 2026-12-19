# Environments: presentation services

The frontends hold **no server credentials in any environment**. Each one learns its Supabase URL and publishable key from the API (`GET /api/v1/config`) at runtime. The admin console calls the API on the same origin (`/api`). The customer app is told the API origin at build time.

| | Development | Staging | Production |
| --- | --- | --- | --- |
| GitHub Environment | `Development` | `Staging` | `Production` |
| Admin console | https://65.1.184.156 | https://15.252.226.8 | https://3.7.203.63 |
| Deployed from | `develop`, automatically | `main`, through the FairDeal console | `main`, through the FairDeal console |
| Extra bundles (not deployed) | `pipeline-main` after every green `main` push | `release-bundles.yml`, manual | `release-bundles.yml`, manual with allowlist and typed `RELEASE <sha>` |
| Admin console API | Same origin `/api`. Locally, a Vite proxy to `http://127.0.0.1:4100` | Same origin `/api` | Same origin `/api` |
| Customer web bundle API | Local API (HTTP allowed) | `vars.CUSTOMER_API_URL` (HTTPS) | `vars.CUSTOMER_API_URL` (HTTPS) |
| Customer app profile (`mobile/eas.json`) | `development` | `staging` | `production` |
| `EXPO_PUBLIC_APP_ENV` | unset (demo) | `pilot` (requires HTTPS) | `production` (requires HTTPS) |
| Supabase project | Shared non-production project, through the API | Shared non-production project, through the API | `fairdeal-production`, through the API |
| Android build | `npm run android:apk` (demo) | `scripts/build-pilot-android.sh`, signed locally | `scripts/build-customer-android.sh`, signed locally |
| Artifact retention | 14 days | 14 days | 90 days |
| DAST | None | Passive ZAP baseline (weekly) | **Never** |

## Secret and variable inventory

No values are recorded here.

### Repository level

| Name | Type | Used by | Purpose | Required |
| --- | --- | --- | --- | --- |
| `SONAR_TOKEN` | Secret | `code-quality.yml` | SonarQube Cloud analysis | Required for the quality gate (otherwise reported as NOT RUN) |
| `SONAR_HOST_URL` | Variable | `code-quality.yml` | Only for self-hosted SonarQube | Optional |
| `PRODUCTION_DEPLOYERS` | Variable | `release-bundles.yml` | Comma-separated logins allowed to build Production bundles | Required for Production |
| `PRODUCTION_ORIGINS` | Variable | `dast.yml` | Comma-separated production origins that DAST must never scan | Recommended now |

### Environment level

| Name | Environment | Type | Purpose | Required |
| --- | --- | --- | --- | --- |
| `CUSTOMER_API_URL` | Development | Variable | API origin baked into the Development customer web bundle | Optional (falls back to `http://127.0.0.1:4100`) |
| `CUSTOMER_API_URL` | Staging | Variable | HTTPS Staging API origin | Required for Staging bundles |
| `CUSTOMER_API_URL` | Production | Variable | HTTPS Production API origin | Required for Production bundles |
| `STAGING_ADMIN_URL` | Staging | Variable | Hosted Staging admin console, for ZAP | Optional (DAST is NOT RUN without it) |
| `STAGING_CUSTOMER_WEB_URL` | Staging | Variable | Hosted Staging customer web build, for ZAP | Optional |

There are **no** GitHub secrets beyond `SONAR_TOKEN`. Never add Supabase secret keys, service-role keys, database URLs, Brevo keys or AWS keys to this repository or its environments. `check-bundle.py` and the Semgrep rules exist to catch exactly that.

### Local-only files (gitignored, never in GitHub)

| File | Contents | Sensitive |
| --- | --- | --- |
| `mobile/.env` (optional) | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_APP_ENV`: public values only | No |
| `ci-output/android-signing/` (created by `scripts/init-android-signing.py`) and `mobile/android/` | Android upload keystore and its passwords | **Yes**: back up offline; never commit or upload to CI |

## Supabase redirect URLs

The Supabase Auth redirect allowlist lives in each Supabase project. For every environment, add:

- the admin console URL (password set-up and invitation links point there);
- the customer web URL, if one is hosted.

The API's `ADMIN_APP_URL`, `CUSTOMER_APP_URL` and `CORS_ORIGINS` must match. See the API repository's `docs/ENVIRONMENTS.md`.
