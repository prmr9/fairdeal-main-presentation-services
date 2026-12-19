# FairDeal · Kirana Quick — presentation services

Frontends for **Kirana Quick**, a B2B wholesale ordering platform for kirana shops (COD pilot). The API they talk to lives in the companion repository **[fairdeal-main-api-services](https://github.com/prmr9/fairdeal-main-api-services)**.

| App | Folder | Stack | Dev URL |
| --- | --- | --- | --- |
| **Admin / business console** | `admin/` | React 19, Vite 7, TypeScript, lucide-react | http://127.0.0.1:5173 |
| **Customer app** | `mobile/` | Expo SDK 57, React Native 0.86 (Android + web via react-native-web) | http://localhost:8081 |

Both apps use **Supabase Auth** (`@supabase/supabase-js`) for identity. They read the Supabase URL and the public publishable key from the API's `GET /api/v1/config`, so no secret ships in either bundle.

## Features

**Customer app**
- Sign up (name, shop, mobile, email, password) with email confirmation; sign in; forgot and reset password; change password; sign out
- Home, categories, search, product details, cart, coupons, saved addresses, COD checkout, order tracking, reorder
- Support chat, product requests, shop verification, notifications, policies
- Sessions stored in the encrypted SecureStore on Android and in localStorage on web; links from emails also open in the app

**Admin console**
- Sign in, forgot/reset password, invitation landing ("create your admin password"), TOTP two-step sign-in
- Dashboard with sales chart and notifications; orders and status workflow; products with **image upload to Supabase Storage**; categories, coupons, banners, warehouses, content pages
- Customers (block or unblock), support tickets, product requests, shop verification, audit log, launch-readiness checks
- Settings → Staff & roles: **invite admins by email** (they choose their own password), resend or deactivate
- Settings → Authentication: change password, set up or remove an authenticator, sign out of all devices

## Getting started

Prerequisites: Node.js 24 and npm. Start the API first (see the API repository).

```bash
npm ci
npm run dev          # admin (5173) + customer web (8081)
```

Other entry points:

```bash
npm run admin        # admin console only
npm run web          # customer app in the browser only
npm run mobile       # Expo dev server for a device or emulator (Expo Go SDK 57)
```

### Configuration

| App | Setting | Default |
| --- | --- | --- |
| Admin | API proxy in `admin/vite.config.ts` (`/api` → API) | `http://127.0.0.1:4100` |
| Customer | `EXPO_PUBLIC_API_URL` (see `mobile/.env.example`) | `http://127.0.0.1:4100` |
| Customer | `EXPO_PUBLIC_APP_ENV=pilot\|production` locks the endpoint to HTTPS | unset (dev) |

Auth redirect URLs (`http://127.0.0.1:5173`, `http://localhost:8081`, `kiranaquickdemo://`) are allowlisted in Supabase by the API repository's setup script.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Admin + customer web dev servers |
| `npm run typecheck` | TypeScript checks for both apps |
| `npm test` | Admin unit tests (account menu, settings, notifications, design tokens, charts) and customer-app unit tests (cart quantity rules) |
| `npm run build` | Production admin bundle → `admin/dist` |
| `npm run android:apk` | Build the Android APK (see below) |

## Project structure

```
admin/
  src/main.tsx          console shell, pages, forms
  src/supabaseAuth.tsx  Supabase sign-in, reset, invitation, MFA, account security
  src/settings.tsx      settings page sections
  src/style.css         design tokens + styles (raw hex guarded by tests)
mobile/
  App.tsx               navigation, home, catalogue, cart, checkout
  src/SupabaseAuth.tsx  sign in / sign up / forgot / reset / change password
  src/supabase.ts       Supabase client, encrypted session storage, deep links
  src/api.ts            API client (fresh access token per request)
  src/screens.tsx       orders, addresses, support, profile, …
scripts/                Android build and signing helpers
docs/                   project guide, parity report, API notes
```

## Building for production

CI/CD runs on GitHub Actions. The admin console runs on AWS: `develop` deploys to Development, and Staging and Production are released only from the FairDeal console ([docs/HOSTING-AWS.md](docs/HOSTING-AWS.md)). The checks are described in [docs/DEVSECOPS.md](docs/DEVSECOPS.md).

- **Admin**: `npm run build`, then host `admin/dist` on HTTPS behind the same origin as the API (`/api`), or let the API serve it with `ADMIN_DIST=/path/to/admin/dist`. Add the production URL to the Supabase redirect allowlist.
- **Android**: install Java 17 and Android SDK 36, then run `npm run android:apk` (output `dist/Kirana-Quick-Demo.apk`). Signed pilot and production builds use `scripts/build-pilot-android.sh` / `scripts/build-customer-android.sh` with `EXPO_PUBLIC_API_URL` set to the HTTPS API. Full notes are in [docs/PROJECT-GUIDE.md](docs/PROJECT-GUIDE.md).

## Security notes

- The frontends only ever hold the Supabase **publishable** key and user session tokens. Roles and permissions are enforced by the API.
- Admin sessions are scoped to the browser tab (sessionStorage). Customer sessions use the encrypted SecureStore on Android.
- Never add `.env` files with secrets to the repository (gitignored).
- Every push and PR runs secret, dependency, SAST and workflow scans. Every build is checked by `scripts/security/check-bundle.py` so that no privileged key ships in a bundle. See [docs/DEVSECOPS.md](docs/DEVSECOPS.md), [docs/ENVIRONMENTS.md](docs/ENVIRONMENTS.md) and [SECURITY.md](SECURITY.md).

## License

Private and proprietary. All rights reserved.
