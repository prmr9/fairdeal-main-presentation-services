# Hosting the admin console and building the apps

The admin console runs on FairDeal's AWS hosts, at the same address as the API. The hosts, approvals, alarms and cost are managed from the API repository (`fairdeal-main-api-services`: `infra/aws/README.md` and `docs/RUNBOOK-AWS.md`). This page covers what is specific to this repository.

| | Development | Staging | Production |
| --- | --- | --- | --- |
| Admin console | https://65.1.184.156 | https://15.252.226.8 | https://3.7.203.63 |
| What is running | `/release.json` | `/release.json` | `/release.json` |
| Branch | `develop` | `main` | `main` |
| Released by | Every green push to `develop`, or the FairDeal console | The FairDeal console only | The FairDeal console only: promotion from Staging, approved by the FairDeal team admin |

There is no domain. The addresses are Elastic IPs, and the HTTPS certificates are issued for the IP itself and renewed automatically.

## How a release travels

1. `publish-admin.yml` builds `admin/dist` once per commit, checks it for privileged credentials and uploads it as `bundles/admin/git-<sha>.tar.gz` with its SHA-256. A published bundle cannot be replaced.
2. `deploy-development.yml`, `deploy-staging.yml` or `deploy-production.yml` asks the host to install that bundle. The same bundle serves every environment, because the console calls the API on its own address (`/api`) and reads the Supabase settings from it.
3. The host checks the digest, and for Staging and Production the signed approval from the FairDeal console. It then switches to the new bundle and checks the public page. If the check fails, it switches back.

Running a Staging or Production deploy workflow by hand does not work: the host refuses it, logs it and sends an alert.

## Roll back

- **Automatic:** a bundle that fails its check is replaced by the previous one.
- **Development:** run *Deploy Development* with `action=rollback`, `commit=<the earlier commit>` and any new `deploy_id`.
- **Staging and Production:** revert on `main` and release from the console, or use a rollback approval. See "Roll back" in the API repository's `docs/RUNBOOK-AWS.md`.

## Customer app (Expo)

The API address is compiled into the app, so each environment needs its own build. The profiles are in [`mobile/eas.json`](../mobile/eas.json).

| Profile | API | `EXPO_PUBLIC_APP_ENV` | Output | Signing |
| --- | --- | --- | --- | --- |
| `development` | https://65.1.184.156 | unset (demo) | APK | EAS or debug |
| `staging` | https://15.252.226.8 | `pilot` | APK | Pilot keystore |
| `production` | https://3.7.203.63 | `production` | App bundle | Production keystore |

The signing keys stay on the release machine, so build `staging` and `production` there:

```bash
EXPO_PUBLIC_API_URL=https://15.252.226.8 bash scripts/build-pilot-android.sh
EXPO_PUBLIC_API_URL=https://3.7.203.63  bash scripts/build-customer-android.sh
```

Raise `KIRANA_ANDROID_VERSION_CODE` for every release. `eas build --local --profile <profile>` also works if the same `KIRANA_ANDROID_*` variables are set.

**Before publishing the production app:** the address inside an installed app cannot be changed later. If a domain is planned, set it up first and build with it. Otherwise the Production Elastic IP must be kept for as long as that version is in use.

The customer web export (`release-bundles.yml`) is built and checked, but it is not hosted.
