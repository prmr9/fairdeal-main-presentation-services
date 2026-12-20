# Kirana Quick: complete code and production guide

> **18 September pilot update:** [Accepted configuration](PILOT-CONFIGURATION.md) now supersedes the earlier wallet/online-payment examples and initial coverage/catalog counts in this document. Use [owner account setup](ACCOUNT-SETUP.md) for the individual-owner onboarding steps. The project remains a local demo.


Reviewed against the delivered source on 16 September 2026. This guide explains the implementation that exists, its important limitations, and the proposed work needed for production. Proposed components are marked as future work; they are not already installed or deployed.

## Contents

1. [What you have](#1-what-you-have)
2. [Architecture and vocabulary](#2-architecture-and-vocabulary)
3. [Directory map](#3-directory-map)
4. [Dependencies and commands](#4-dependencies-and-commands)
5. [Mobile app walkthrough](#5-mobile-app-walkthrough)
6. [Admin walkthrough](#6-admin-walkthrough)
7. [Backend walkthrough](#7-backend-walkthrough)
8. [Database model](#8-database-model)
9. [Authentication](#9-authentication)
10. [Shopping and checkout](#10-shopping-and-checkout)
11. [Other business features](#11-other-business-features)
12. [Configuration and networking](#12-configuration-and-networking)
13. [Editing the project](#13-editing-the-project)
14. [Testing and troubleshooting](#14-testing-and-troubleshooting)
15. [Android builds and updates](#15-android-builds-and-updates)
16. [Production blockers](#16-production-blockers)
17. [Recommended production design](#17-recommended-production-design)
18. [Database migration](#18-database-migration)
19. [Real authentication and payments](#19-real-authentication-and-payments)
20. [Hosting and deployment](#20-hosting-and-deployment)
21. [Operations, backups and releases](#21-operations-backups-and-releases)
22. [Implementation order and acceptance checklist](#22-implementation-order-and-acceptance-checklist)
23. [Suggested reading order](#23-suggested-reading-order)

## 1. What you have

This is a new, editable wholesale shopping application named Kirana Quick. It was recreated from selected observations of the Fairdeal APK/app. It is not the original developer's recovered source. Its API and admin were implemented independently. Exact original visuals, hidden business rules, complete feature coverage and original API compatibility are not established. See [PARITY.md](PARITY.md) for the specific differences.

There are four important things to distinguish:

| Item | Purpose | Where it runs |
| --- | --- | --- |
| Customer app | Shopping screens and customer interactions | Android phone; also browser preview |
| Admin website | Staff manage products, customers, orders and settings | Web browser |
| API server | Validates requests, enforces business rules, reads/writes data | Your Mac now; a hosted server later |
| Database | Stores products, orders, accounts and other records | A SQLite file on the API server |

The source ZIP is a snapshot. The editable directory is your working project. An APK is a compiled snapshot of the mobile code, not the editable source and not the backend. The earlier decompiled project and rebranded APK are separate artifacts; this guide concerns **Kirana-Quick-editable** and package **com.kiranaquick.editable**.

## 2. Architecture and vocabulary

```mermaid
flowchart LR
    Phone[Android app] -->|JSON HTTP requests| API[Fastify API :4100]
    Preview[Customer web preview :8081] -->|JSON HTTP requests| API
    Admin[Admin browser :5173] -->|Vite forwards /api| API
    API --> DB[(SQLite database)]
```

Only the backend accesses the database. The phone does not contain the product/order database. This is why the installed APK still needs a reachable server.

- **Frontend:** screens, forms and buttons. The mobile app and admin are frontends.
- **Backend:** the server that decides whether an action is valid and saves its result.
- **API endpoint:** a URL and HTTP method representing an operation, such as `PUT /api/v1/cart/items`.
- **JSON:** the structured text format used in requests and responses.
- **React component:** a function describing a reusable piece of interface.
- **State:** values the interface currently remembers, such as the selected screen or cart.
- **TypeScript:** JavaScript with development-time type checks. Types do not validate incoming network data by themselves.
- **Zod schema:** runtime validation of data arriving at the backend.
- **Authentication:** establishing which account sent a request.
- **Authorization:** checking what that account is allowed to do.
- **Migration:** a controlled change to the stored database structure/data.
- **Build:** converting source into runnable/distributable output.
- **Deployment:** putting a build and its configuration on a server/device.
- **Environment:** an isolated installation, typically development, staging or production.

The repository is an npm **workspace/monorepo**: several related applications live in one folder and share a dependency lockfile. It is one backend application, not a microservice system.

## 3. Directory map

Paths in this guide are relative to the editable project root unless marked otherwise.

```text
Kirana-Quick-editable/
├── package.json                 Root workspace definitions and commands
├── package-lock.json            Exact resolved dependency versions
├── README.md                    Quick start
├── .gitignore                   Files to keep out of source control
├── .dockerignore                Files excluded from a Docker build context
├── Dockerfile                   API/admin container recipe
├── compose.yaml                 Local container and persistent volume configuration
├── mobile/
│   ├── package.json             Mobile dependencies and scripts
│   ├── index.ts                 Registers the React Native root component
│   ├── App.tsx                  App state, navigation, home, catalog and checkout
│   ├── app.json                 App name, identifiers, version, icons and plugins
│   ├── tsconfig.json            Mobile TypeScript configuration
│   ├── .env.example             Example API address
│   ├── src/
│   │   ├── api.ts               HTTP client, endpoint, session storage, helpers
│   │   ├── ui.tsx               Reusable visual components
│   │   └── screens.tsx          Orders, addresses, wallet, account and support screens
│   ├── assets/                 Icons and licensed Inter fonts
│   ├── plugins/withLocalDemo.js Local HTTP permission in Android manifest
│   └── android/                Generated native Android/Gradle project
├── admin/
│   ├── index.html              Root HTML document
│   ├── package.json            Admin dependencies/scripts
│   ├── vite.config.ts          React plugin and development API proxy
│   ├── tsconfig.json           Admin TypeScript configuration
│   └── src/
│       ├── main.tsx            Admin pages, data loading, tables and forms
│       ├── style.css           Admin visual styling
│       ├── symbols.ts          Icon exports
│       └── vite-env.d.ts       Vite/CSS type declarations
├── server/
│   ├── package.json            API dependencies/scripts
│   ├── tsconfig.json           TypeScript compilation to dist/
│   ├── .env.example            Example backend configuration
│   ├── src/
│   │   ├── index.ts            Process startup and shutdown
│   │   ├── app.ts              API routes, validation, permissions and business rules
│   │   └── db.ts               SQLite wrapper, password hashing and initial seed
│   ├── test/commerce.test.ts    API integration tests
│   └── data/                   Runtime database; created on first start
├── shared/                     Currently empty; not a shared-types implementation
├── scripts/
│   ├── run-local.sh            Installs dependencies if needed, then starts dev
│   ├── build-android.sh        Builds and copies a demo APK
│   ├── backup-db.ts            Creates a SQLite backup
│   └── export-api.mts          Generates the route/security inventory
└── docs/
    ├── PROJECT-GUIDE.md         This guide
    ├── API.md                   Request examples and API rules
    ├── routes.json             Registered route inventory
    ├── openapi.json            OpenAPI route/security inventory
    ├── PARITY.md               What differs from the original app
    ├── HOSTING.md              Short hosting overview
    └── TESTING.md              Previously executed validation and its limits
```

Generated directories are not places to make source changes:

- `node_modules/`: installed dependencies; changes are lost during reinstall.
- `admin/dist/`: built browser assets.
- `server/dist/`: compiled server JavaScript.
- `mobile/android/**/build/`: intermediate native build products.
- `mobile/.expo/`: local Expo development state.
- Root `dist/`: APK output from the build script.
- `backups/`: generated database backups.

`mobile/android/app/build.gradle` defines Android variants/signing; `AndroidManifest.xml` declares app components/permissions; `MainActivity` and `MainApplication` connect Android to React Native; `gradlew` runs the project's Gradle version. `local.properties` contains a machine-specific SDK path and should not be committed.

## 4. Dependencies and commands

The current lockfile resolves Expo 57.0.23, React Native 0.86.3, React 19.2.3, Fastify 5.12.4, Vite 7.3.6 and Zod 4.6.5. Package manifests permit version ranges; `package-lock.json` records the actual resolved versions.

The project declares Node >=22.13; its Docker recipe uses Node 24. The original local checks used Node 26.8.1. Pin and test one supported Node version in development, CI and hosting before release. Expo SDK 57 has a coordinated React/React Native dependency set, so use `npx expo install` for Expo-native dependencies instead of upgrading React Native independently. [Expo SDK reference](https://docs.expo.dev/versions/v57.0.0/).

| Command, from project root | What actually happens |
| --- | --- |
| `npm ci` | Reinstalls dependencies exactly from the lockfile; it does not seed the database |
| `npm run dev` | Runs API watch mode and Vite admin together |
| `npm run web` | Starts the mobile browser preview through Expo/Metro |
| `npm run mobile` | Starts Expo/Metro for mobile development |
| `npm run android -w mobile` | Runs Expo's native Android debug build/install workflow; needs SDK and device/emulator |
| `npm run typecheck` | Runs each workspace's TypeScript check without building an APK |
| `npm test` | Runs the admin unit tests and the customer app's cart quantity unit tests (`npm run test -w mobile` runs only the latter), not automated mobile/browser UI tests |
| `npm run build` | Builds the admin and compiles the API; does not build Android |
| `npm start` | Runs compiled API JavaScript; can serve the built admin |
| `npm run android:apk` | Builds a standalone demo APK through Gradle |
| `npm run backup` | Backs up the selected SQLite database |
| `npm run api:docs` | Regenerates API inventory files using an in-memory database |
| `npm run format` | Reformats matched source files with Prettier |

Keep `package-lock.json` in source control. Prefer `npm ci` for reproducible setup/builds. Add dependencies using npm workspace commands and commit both manifest and lockfile changes.

## 5. Mobile app walkthrough

### Entry and initialization

`mobile/index.ts` registers `App`. `App` supplies a safe-area provider, which keeps content away from status bars and screen cutouts. `Main` loads fonts, restores the saved API endpoint/token, and tries to load the signed-in customer's data.

`refresh()` requests home content, configuration, profile, cart, addresses and wallet in parallel with `Promise.all`. Responses are placed in React state. Because this is one combined operation, a failed request can prevent the overall refresh from completing. More independent loading/error states would improve production resilience.

### Navigation

Navigation is currently implemented with `route` and `history` state plus `go()` and `back()`. The app renders different components depending on the screen name. It is not using Expo Router or React Navigation. The Android back button is handled; that listener is skipped in the browser.

This is easy to inspect, but a larger app should use typed navigation with predictable deep links, restored screen state and per-screen lifecycles.

### Screen responsibilities

- `App.tsx`: login/OTP, home campaign, categories, search/product listing, product detail, cart/checkout, profile menu and bottom tabs.
- `screens.tsx`: address forms, order history/detail/reorder, wallet, support conversations, profile editing, product requests, content pages, sample shop review, referrals and notification list.
- `ui.tsx`: `T` for consistent text/fonts, `Button`, `Input`, `Empty`, `Busy`, `Art`, `Quantity`, `ProductCard`, and shared colors/styles.

`Art` uses a product image URL if provided. Otherwise it draws a colored pack with the product brand, emoji and DEMO PACK label. The artwork is not the original catalog photography.

Only the first active/sorted home banner is used by the main hero. Adding multiple banners in admin does not create a carousel. Some category promotional text and brand labels remain hardcoded. Theme colors affect some rendered controls, but there is not yet one fully centralized dynamic theme. These are specific places to improve if all branding must come from admin settings.

### HTTP client and token storage

`mobile/src/api.ts` owns the API base URL and token. `api('/cart')` produces a request to `BASE_URL/api/v1/cart`. It adds JSON headers and the bearer token, applies a 15-second timeout, unwraps `data`, and throws an error for failed requests.

Native Android uses Expo SecureStore for the token and configured endpoint. The browser preview uses `localStorage`. The app keeps business data in memory; the persistent business records are on the server. It does not implement offline ordering or an offline catalog database.

Endpoint selection is important:

1. A previously saved server address wins.
2. Otherwise `EXPO_PUBLIC_API_URL` is used.
3. Otherwise it falls back to `http://127.0.0.1:4100`.

Therefore rebuilding with a different environment URL might still leave an existing installation pointing at its previously saved local server. A production build needs an explicit endpoint policy/migration, and should remove or restrict the manual server picker. Never embed a backend secret in `EXPO_PUBLIC_*`: these values are compiled into client code. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/).

### Loading and refreshing

The app uses `useState`, `useEffect` and `useRef`; no Redux or query-cache library is installed. A `run()` helper displays busy/errors around operations. The app does not receive real-time database events. Updated server records appear when the relevant screen fetches them again. The shared pull-to-refresh reloads common data; individual screen data such as order detail may require reopening that screen.

The product API supports pagination, but the current mobile listing fetches a default page rather than implementing full infinite scrolling. Large catalogs need paginated queries and virtualized lists.

## 6. Admin walkthrough

`admin/index.html` loads `src/main.tsx`, which mounts React into the root element. `main.tsx` currently contains most of the administration interface.

Important pieces:

- `menu`: sidebar sections.
- `fields`: field definitions for reusable edit forms.
- `defaults`: values for new records.
- `Editor`: turns field definitions into inputs, selects, checkboxes and textareas.
- `table()`: renders rows and record actions.
- `load()`: fetches the selected admin page plus category and customer lists.
- `save()`: creates/updates records, reloads data and displays a message.
- Detail panels: order transitions, customer status, support replies, verification and referrals.

The admin token is stored in browser `sessionStorage` under `kq-admin`. Requests use `/api/admin/...` through a relative `/api` prefix. A 401 clears the admin session.

During development Vite receives browser requests on port 5173 and proxies `/api` to `http://127.0.0.1:4100`. In a built deployment the API can serve `admin/dist` itself, giving the browser one origin for both the UI and `/api`.

Deploying `admin/dist` to a separate static host requires adding a matching `/api` reverse proxy or changing the admin client to use a configured API URL. Vite's development proxy does not get embedded into the built JavaScript. Vite documents static build/deployment separately from its development server. [Vite deployment guide](https://vite.dev/guide/static-deploy.html).

Currently one admin role can access all admin features. There are no separate warehouse/support/finance roles, MFA, staff invitations, password recovery or detailed permission policies. The interface also loads complete record collections and searches them in the browser; production needs server pagination and narrower queries.

## 7. Backend walkthrough

### Startup

`server/src/index.ts` loads environment configuration, calls `createApp()`, listens on the configured host/port, and closes on SIGINT/SIGTERM. `npm` workspace commands run it from `server/`, which matters for relative database and admin build paths.

`createApp()` in `server/src/app.ts`:

1. Checks demo mode.
2. Opens SQLite and seeds an empty installation.
3. Creates Fastify with a 1 MB request-body limit.
4. Registers browser CORS rules and rate limiting.
5. Defines session, validation, ownership and audit helpers.
6. Registers routes and business operations.
7. Registers a unified error handler and database cleanup.
8. Serves built admin files if the expected directory exists.

### Route wrapper

Most endpoints use `register(method, path, access, handler)`. This wrapper records the route in the inventory, attaches authentication when needed, and returns `{ "data": result }`.

`/health` is registered separately and returns an unwrapped health object. The saved inventory has **85 registered routes: 11 public, 32 customer and 42 admin**, plus that health route. This counts endpoint/method pairs, not screens or original Fairdeal API compatibility.

`public` routes include catalog/configuration and login. `customer` means a valid active session is required; it is not currently an explicit customer-only role check for every such route. Admin routes additionally require `role === 'admin'`. Owned resources such as orders/addresses/tickets check `userId` before being returned/changed. Production should define the intended role policy explicitly for every route.

### Validation, errors and logs

Zod validates incoming bodies and query parameters. Validation is required even if the frontend has matching checks, because another client can call the API directly.

| HTTP status | Meaning here |
| --- | --- |
| 400 | Invalid data or failed business requirement |
| 401 | Missing, expired or unavailable session/account |
| 403 | Insufficient role/access |
| 404 | Missing resource or resource owned by another customer |
| 409 | State conflict, unavailable stock, stale product revision or reused idempotency key |
| 429 | Rate limit exceeded |
| 500 | Unexpected backend failure; detailed error stays in server logs |

Global rate limiting is 200 requests/minute; auth/login routes have a 20/minute route limit. Counters and OTP challenges live in process memory. Multi-instance production needs shared limits/challenge storage and trusted client-IP handling behind a proxy. Configure Fastify `trustProxy` to trust only the actual proxy path; forwarded headers should not be blindly trusted from arbitrary clients. [Fastify server reference](https://fastify.dev/docs/v5.6.x/Reference/Server/).

`audit()` records actor, action, entity ID and time for selected admin actions. This is a useful starting log, but it is not an immutable, exhaustive financial audit trail.

## 8. Database model

The database file normally lives at `server/data/kirana.sqlite`. It has two main SQL tables:

```text
records(kind, id, data)
  primary key: (kind, id)
  data: JSON text

sessions(hash, user_id, expires)
  primary key: token hash
```

Most business entities are JSON records in the first table; there are not separate SQL product/order/customer tables yet. A unique index enforces customer/admin phone uniqueness across `users` records. Although foreign-key checking is enabled, references inside JSON are not declared SQL foreign keys. The code performs some relationship checks itself.

| Record kind | Information stored |
| --- | --- |
| users | Customers/admin, role, phone, profile; password hash for admin |
| products | Name, category, unit, prices, stock, quantity limits and revision |
| categories | Category label, art metadata, ordering, active state |
| carts | Product IDs and quantities, keyed by customer ID |
| orders | Snapshot of purchased items, prices, address, totals and timeline |
| addresses | Customer-owned delivery addresses |
| ledger | Signed wallet movements |
| coupons | Discount rules, threshold, cap and expiry |
| banners | Campaign copy/category/color/order |
| wishlists | Saved product IDs by customer |
| tickets | Customer/support conversation messages |
| product-requests | Requested product, quantity, notes and status |
| verifications | Sample shop review submission and decision |
| referrals | Invited/referring users, reward and status |
| warehouses | Warehouse metadata; no independent stock allocation |
| settings | Company/contact, delivery and style configuration |
| pages | Terms/privacy/content text |
| audit | Selected admin actions |
| idempotency | Checkout key digest and resulting order ID |

`Store` in `db.ts` provides `get`, `list`, `put`, `remove`, `tx`, and `close`. `put` is an upsert: it inserts a new record or replaces the existing JSON for that key. `list` loads the full record collection into memory. Many endpoints then filter/sort that array.

`tx()` wraps synchronous operations in `BEGIN IMMEDIATE`, `COMMIT`, and `ROLLBACK`. If checkout fails, its stock, wallet, order and cart writes roll back together. **Do not pass an asynchronous callback into this existing helper**: it is written for synchronous SQLite operations and would not wait correctly for an async database workflow.

SQLite is suitable for local use and can support a carefully scoped single-server application. It permits only one writer at a time per database file. My recommendation for this project's intended production growth is a relational PostgreSQL design, rather than extending the current JSON/full-scan approach indefinitely. That is an architectural recommendation, not a claim that SQLite cannot be used in production. [SQLite usage guidance](https://www.sqlite.org/whentouse.html).

### Initial seed

`seed()` returns immediately if the general settings record already exists. Otherwise it creates 24 demo products, 8 categories, campaigns, coupons, an admin, a demo customer/address, a sample delivered order and wallet credit.

Editing the seed does **not** update an existing database. Use admin for business data, and migrations for controlled structural/data changes. Never reset a production database to apply a seed edit.

Money is stored as integer paise: `48100` means ₹481. Wallet debits are negative values. Percentage coupon `value` is a percent; fixed coupon `value` is paise. Admin money fields convert entered rupees to paise. Shipping thresholds and minimum order checks currently use the item subtotal before discounts.

## 9. Authentication

### Customer sign-in, step by step

1. The phone submits its number to `POST /api/v1/auth/request-otp`.
2. The server validates the format and creates a challenge ID.
3. In this demo, the challenge expects `123456`, expires after five minutes, and allows five incorrect attempts.
4. The server returns `demoCode` directly. No SMS provider is called.
5. The phone submits challenge ID/code to `/auth/verify-otp`.
6. The server creates a customer if needed, or loads the existing active customer.
7. It generates a random session token and stores its SHA-256 hash with user ID/expiry in SQL.
8. The raw token is returned once to the client and saved in its local token storage.
9. Future requests carry `Authorization: Bearer TOKEN`.
10. The server hashes the presented token, checks its session and loads the account.

These are opaque random tokens, not JWTs. Customer sessions last seven days; admin sessions last eight hours. Logout removes the current token record. Deactivating an account removes its sessions. Expired sessions are rejected, but a scheduled cleanup process is not implemented.

Customer OTP requests use memory-only challenges. Restarting the API loses pending challenges, so users must request another code. Restarting the API does not normally lose SQL-backed sessions or orders if the same database is used.

### Admin sign-in

`POST /api/admin/login` checks email and password. Passwords are stored with a random salt and scrypt-derived hash, then compared using a timing-safe comparison. `safeUser()` omits the password hash from responses.

The default demo credentials are `admin@kiranaquick.local` / `KiranaDemo123!`. `ADMIN_PASSWORD` is a **first-seed setting**, not a live password-reset feature. Changing it after seeding does not replace the saved hash. Do not delete a real database to change an admin password; implement a controlled account-management/reset flow.

Fixed OTPs, returned demo codes, sample accounts and default passwords are explicit production blockers.

## 10. Shopping and checkout

### A cart update traced across the files

Example: a customer taps ADD for Lay’s.

1. `ProductCard` / `Quantity` in `mobile/src/ui.tsx` calls its `onChange` callback.
2. `quantity()` in `mobile/App.tsx` calls `api('/cart/items', 'PUT', {productId:'lays', quantity:1})`.
3. `mobile/src/api.ts` constructs the HTTP request and adds the token.
4. Fastify's route wrapper authenticates it.
5. The handler in `server/src/app.ts` validates the product and quantity against active state, min/max and stock.
6. The cart record is saved as product ID/quantity lines.
7. `quote()` joins those lines to current product records and calculates totals.
8. The response returns through the API helper.
9. `setCart()` updates React state and the cart count/total rerender.

The client does not submit an authoritative product price. Backend prices decide the amount. Adding something to a cart does not reserve stock, so another order can change availability before checkout.

### Removing or fixing a cart line

`mobile/src/cartQuantity.ts` decides the next quantity for ADD, + and −, and why a line is unavailable. Product cards, the product page and the cart all use it through `Quantity`.

- **Remove** is on every cart line, including sold-out and switched-off products. It sends quantity `0` and shows "<product> removed from your cart".
- **ADD** sends the product's minimum quantity.
- **−** at the minimum removes the line. Above the cap (the lower of the maximum and the stock) it drops to the cap, so 12 in the cart with 5 in stock becomes 5. If the product is sold out, no longer sold, or has less stock than its minimum, − removes the line.
- **+** is disabled at the cap. − and Remove still work.
- **If the API refuses a change** because stock or limits moved while the cart was open, the app shows the error and reloads the cart, so the line gives its reason and the next − works.
- **An unavailable line gives its specific reason**, such as "Only 5 available", "Sold out" or "No longer sold".
- **Above Place order**, "Update or remove the marked items to place your order." appears while any line is unavailable. The server's `available` flag decides what blocks checkout; the helper only explains it. The address and minimum-order rules still apply.

### Quote calculation

`quote()` computes:

```text
line total = current unit price × quantity
subtotal = sum of line totals
discount = valid coupon result, bounded by cap and subtotal
delivery fee = configured fee unless free-delivery threshold is reached
total = subtotal − discount + delivery fee
```

It also returns item availability, minimum order, free-delivery threshold and wallet balance. A coupon must be active, unexpired and meet its threshold. The implementation allows one use per customer across non-cancelled orders; it does not yet have an admin-configurable campaign-wide redemption budget or sophisticated eligibility engine.

### Checkout transaction

`POST /api/v1/orders` receives owned address ID, payment method, optional coupon, and an `Idempotency-Key` header. It:

1. Validates the request.
2. Checks whether this account/key already created an order.
3. Checks address ownership and delivery pincode.
4. Recalculates the quote using current prices.
5. Enforces nonempty cart, minimum value, availability and wallet balance.
6. Decrements inventory and increases product revisions.
7. Writes a wallet debit if payment method is wallet.
8. Saves an order snapshot, payment state and initial timeline.
9. Saves the idempotency record.
10. Clears the cart and commits.

A transaction gives all-or-nothing database changes. Idempotency handles the different problem of a client retrying after a lost response: the same key/body returns the existing order instead of buying twice. The mobile key is currently kept in a React ref, so it is not durable across app restarts. Before production, persist pending-checkout identity and tie it to a versioned/frozen cart quote. Also handle the case where the order succeeds but the following frontend refresh fails.

The backend recalculates prices, but the request does not include an agreed quote version/expected total. A price change between preview and checkout needs explicit reconfirmation in a production implementation.

### Payment and order status are separate concepts

Current payment behavior:

| Method | Demo behavior |
| --- | --- |
| `cod` | Creates order with payment pending |
| `wallet` | Debits demo wallet and marks paid |
| `demo-online` | Immediately marks paid; no provider confirmation |

Fulfilment progresses:

```text
placed → confirmed → packed → out-for-delivery → delivered
```

Only the next transition is allowed. Admin marking delivered currently also marks payment paid. In production, delivery completion and actual payment collection/reconciliation must be separate rules.

Cancellation is allowed for placed/confirmed/packed orders. It restores inventory and adds one wallet refund if the order was paid. A second cancellation is rejected. A real card/UPI refund needs an actual provider refund workflow; a local wallet credit is not evidence that a payment provider returned money.

Orders retain item/address snapshots. Editing a product or address later should not rewrite the historical sale. Existing snapshots also include extra product metadata; a production schema should define exactly which immutable commercial fields are retained.

## 11. Other business features

| Feature | How it currently works | Important limit |
| --- | --- | --- |
| Inventory | Single stock count per product, decremented at checkout | No reservations, batches, purchase orders or per-warehouse stock |
| Product revision | Rejects stale PUT edits after stock/product changes | Not every write path has a complete concurrency/version policy |
| Wallet | Balance is the sum of ledger entries | Demo top-up grants credit without payment; no production accounting reconciliation |
| Reorder | Copies currently available old items into cart | Replaces current cart after UI confirmation; checkout revalidates limits |
| Saved addresses | Customer ownership and optional primary flag | Pincode coverage is a static settings list |
| Support | Ticket contains an array of customer/support messages | No socket push; refresh to fetch replies |
| Notifications | Welcome entry and order-derived notification list | No push delivery or durable per-user read state |
| Verification | Stores sample document reference and review decision | No document upload, validation provider or secure document lifecycle |
| Referral | Code application plus ₹50 demo reward per party after a delivered order and admin action | No full fraud controls, attribution program or collision strategy |
| Warehouse | Editable name/address/pincode | Metadata does not route or reserve stock |
| Content pages | Admin-managed terms/privacy text | Demo copy needs replacement with actual business content |
| Account deactivation | API disables account and removes sessions | Not a complete deletion/export/retention workflow |
| Dashboard | Sums non-cancelled order totals and counts; Order value chart offers 7 days / Monthly / Yearly views | Order value is not settled revenue or profit; daily, monthly and yearly buckets all use UTC |

For Indian daily reports, deliberately choose the business reporting timezone and test midnight boundaries. Do not label totals as settled sales until refunds, taxes, failed payments and settlement timing are properly defined.

## 12. Configuration and networking

### Backend variables

`server/.env.example` is a template. Copy it to `server/.env` when you need local overrides; do not overwrite an existing `.env` blindly.

| Variable | Current meaning | Production note |
| --- | --- | --- |
| `PORT` | API port, default 4100 | Keep internal behind HTTPS proxy |
| `HOST` | Bind address, default 0.0.0.0 | Controls listening interface, not the URL users type |
| `DATABASE_PATH` | SQLite file path | Must point to persistent storage; not a PostgreSQL URL |
| `DEMO_MODE` | `false` deliberately prevents startup | No live mode exists yet |
| `ADMIN_PASSWORD` | Password used on initial seed | Existing accounts do not rotate automatically |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | Use exact trusted origins; not an authentication substitute |

`DATABASE_URL`, `SMS_API_KEY`, `PAYMENT_SECRET`, and object-storage settings are **not implemented variables**. Adding them to `.env` alone will not create those integrations.

`NODE_ENV=production` can affect dependency behavior, but the current code does not use it to remove demo login/top-up features. A production-named environment does not make demo logic safe.

### Mobile and addresses

The API helper appends `/api/v1`, so configure only a base origin such as `https://service.your-domain.example`, not an address ending in `/api/v1`.

| Address | Meaning |
| --- | --- |
| `127.0.0.1` / `localhost` on the Mac | The Mac itself |
| `127.0.0.1` on a phone | The phone itself; reaches Mac only when an ADB reverse tunnel is active |
| Mac Wi-Fi IP, for example `192.168.1.2` | Mac on the local network; can change with Wi-Fi/router |
| `10.0.2.2` in the standard Android emulator | Emulator's route to the host machine |
| `0.0.0.0` in server configuration | Listen on all local interfaces; not the address to enter on a phone |

Open `http://MAC_IP:4100/health` on the phone to test network reachability before debugging the app. A valid health response does not prove login or checkout correctness, only that this server endpoint answered.

With ADB connected, `adb reverse tcp:4100 tcp:4100` forwards the phone's local port to the Mac. Reconnection/reboot can require restoring it. Wireless debugging's pairing port, connection port and the API's 4100 are different ports serving different purposes.

A changed backend `PORT` requires coordinating the admin proxy and mobile address. Vite may move from 5173 to 5174 if its port is occupied; Fastify does not automatically move the API. This explains the earlier `EADDRINUSE` error. Keep one intended stack running and inspect processes before stopping anything.

## 13. Editing the project

### Everyday workflow

1. Open the editable project root in your editor.
2. Track your changes in a Git repository you control. Review files before committing; exclude credentials, runtime databases and build artifacts.
3. Keep one `npm run dev` terminal running.
4. Run `npm run web` in a second terminal for fast screen development.
5. Edit source files, then run type checks and relevant tests.
6. Test the result on a real phone when it changes native behavior, layout, network access or keyboard handling.
7. Rebuild/reinstall the standalone APK for a release-style test.

### Where a requested change belongs

| Desired change | Where to work | Does existing APK need replacement? |
| --- | --- | --- |
| Product price/name/stock/photo URL | Admin Products | No; fetch updated data |
| New category | Admin Categories | No, within existing layout capabilities |
| Delivery fee/minimum/pincodes | Admin Settings | No; refresh |
| Campaign hero text | Admin Banners, first active banner | No; refresh |
| Layout, tab, font size, button behavior | Mobile TSX/style files | Yes for standalone APK |
| Launcher icon, app label, package ID | `mobile/app.json`, assets, native config | Yes |
| New product field | Backend schema/storage, admin form, mobile type/UI | Depends whether mobile displays/uses it |
| New checkout eligibility rule | Backend first, then frontend explanation | Backend deploy; app update if new UI required |
| Admin table or dashboard | Admin source | Rebuild/redeploy admin only |
| Provider integration | Backend adapters + any required mobile SDK | Usually backend and app updates |

Example: adding an `expiryDate` to products requires more than adding a text box. Define whether it belongs to a product or inventory batch, validate dates, update storage/migration, add an admin input, expose the API field, display it where relevant, and test old records without the field. Business rules belong on the server even when the app also checks them for a better experience.

### Suggested source refactoring before major expansion

The current large files deliberately collect related demo features together. For production maintenance, split them into modules without changing behavior first:

```text
mobile/src/screens/       one screen per file
mobile/src/navigation/    typed navigation
mobile/src/components/    reusable UI
mobile/src/services/      HTTP/auth client
admin/src/pages/          one admin area per file
admin/src/components/     tables/forms/detail panels
server/src/routes/        HTTP handling by feature
server/src/services/      checkout, payments, inventory, auth
server/src/repositories/  database access
server/src/integrations/  SMS, payments, storage
server/migrations/        versioned schema changes
shared/                  actual validated contracts/types
```

This is a proposed layout, not the current tree. Replace broad `any` types with explicit Product, Order, CartQuote, Session and API response types. Preserve current tests while moving code. Do not add every abstraction at once.

## 14. Testing and troubleshooting

### Existing checks

Run from the root:

```bash
npm run typecheck
npm test
npm run build
```

The seven API test groups create isolated in-memory SQLite databases and call Fastify through `app.inject`. They do not hit Fairdeal, send SMS, charge money or use your live demo database. The groups cover access isolation, checkout/prices/idempotency/refunds, stock/serviceability failures, coupons/order transitions/catalog validation, support, CORS/stale inventory edits, and verification/referral limits.

Type checks catch many coding mistakes; they do not prove business correctness. API tests do not prove visual correctness. Browser preview does not prove native permissions, keyboard behavior or Android lifecycle behavior. The previous build and phone checks are recorded in TESTING.md; they do not automatically cover your subsequent edits.

### A practical acceptance run

1. Sign in as the demo customer, browse/search and add items.
2. Change quantity, apply eligible/ineligible coupons and inspect the bill.
3. Add a supported address and an unsupported pincode; verify checkout gating.
4. Place a COD order and confirm it appears in admin.
5. Progress the order through valid statuses; reject skipped states.
6. Create a paid demo-wallet order, cancel it, and check one stock restoration/refund.
7. Attempt another customer's address/order using a separate test account; expect rejection.
8. Change stock in admin while a cart is open, then check checkout conflict behavior.
9. Send a support message and reply from admin.
10. Close/reopen the app to check saved session/endpoint behavior.
11. Stop network access briefly and verify useful errors and safe checkout retry behavior.

### Common failures

| Symptom | Likely cause/check |
| --- | --- |
| `EADDRINUSE ...4100` | Another API owns the port; use the existing stack or stop its owning terminal |
| Admin switches to 5174 | 5173 is already occupied; API may still have failed separately |
| Phone cannot reach server | Wrong Mac IP, backend stopped, different Wi-Fi, absent ADB reverse, firewall/VPN |
| New APK still uses old backend | Saved endpoint overrides compiled environment default |
| Login stops after restart | Pending OTP challenge was in memory; request a fresh code |
| All saved sessions suddenly fail | Wrong/replaced database, token expired, or account deactivated |
| Changed seed has no effect | Seed only runs for an uninitialized database |
| Production startup with `DEMO_MODE=false` fails | Expected: live adapters do not exist yet |
| Admin fails on a static host | `/api` proxy/routing was never configured there |
| Product save reports conflict | Another edit or order changed revision; reload before editing |
| Installed app ignores TSX edits | Installed standalone bundle needs rebuild/install |
| Build cannot find SDK/Java | Configure `ANDROID_HOME`/`JAVA_HOME`; current helper's task-local fallback is not portable |
| APK update signature mismatch | Existing app used a different signing key; plan signing before production distribution |

Do not solve a real database/credential problem by deleting production data. Backup, identify the cause, and make a controlled change.

## 15. Android builds and updates

### What the build does

`npm run android:apk` runs `scripts/build-android.sh`. It finds your Android SDK/Java (with this Mac's task-local fallback), generates Android if missing, writes the SDK path, runs Gradle `assembleRelease`, and copies the output to root `dist/Kirana-Quick-Demo.apk`.

The bundle contains mobile JavaScript/assets and native dependencies. It does not include the Fastify server or SQLite business database. The release-style bundle can start without Metro, but its online features still need the API.

Default build architecture is ARM64, matching the tested phone. Additional architectures are configurable with `KIRANA_ANDROID_ARCHS`. The built app has minimum API 24 and target API 36. Device coverage and current distribution-store requirements still need verification before publishing.

### App configuration versus generated Android

Changes to `app.json` do not automatically rewrite an already-generated Android directory when you invoke Gradle directly. Regenerate native config when changing identifiers, version metadata, icons or plugins, then inspect the diff.

Expo Prebuild can recreate native files, especially with `--clean`. Keep persistent native customizations in config plugins, or intentionally maintain the native project and stop regenerating it. This applies to signing changes too; a manual Gradle signing edit can be lost during regeneration. [Expo native generation](https://docs.expo.dev/workflow/continuous-native-generation/).

### Signing and identifiers

The included release build currently uses `signingConfigs.debug`. A successful `assembleRelease` does not mean production signing is configured. Choose the final package ID before the first public release, create/manage release credentials, and keep backups of the appropriate signing/upload keys. Updates need compatible app identity/signing and an increased Android `versionCode`; the visible `version` is a separate label. APKs support direct installation, while an AAB is a publishing bundle rather than a directly installable APK. Follow the official signing workflow for direct distribution or Play App Signing. [Android signing documentation](https://developer.android.com/studio/publish/app-signing).

### Update matrix

| What changed | How users receive it |
| --- | --- |
| Product/order/settings records | App's next relevant API fetch |
| Backend logic | Deploy the new API, retaining old-client compatibility |
| Admin interface | Deploy new built browser assets and reload |
| Mobile JS/layout in a standalone app | Install a newly built/signed APK or store update |
| Native permissions/libraries | New native build/install |
| Database structure | Explicit migration, independent of installing an APK |

No over-the-air JavaScript update system is configured. Hosting a new APK does not automatically install it on existing phones. Older APKs can remain in use after the backend changes, so keep API changes backward compatible or introduce a supported version/migration policy.

## 16. Production blockers

The existing project is a functional demo. **Uploading the current server and APK does not make it production-ready.** These are observed implementation gaps, not merely optional infrastructure improvements.

| Area | Current behavior | Required before real customer use |
| --- | --- | --- |
| Customer login | Fixed demo OTP, returned in the response | Real OTP provider, abuse controls, remove demo bypass |
| Admin access | Seeded demo credential and one admin role | Secure provisioning, credential rotation, session revocation, appropriate staff permissions |
| Payment | `demo-online` becomes paid without a payment provider | Remove it server-side or implement verified payment processing |
| Wallet | Demo top-up creates credit without collecting money | Disable demo credits server-side; implement funded, auditable ledger operations if needed |
| Startup | `DEMO_MODE=false` deliberately throws | Implement and validate a supported live startup path |
| Data | Demo catalog/accounts, generic JSON records, no migrations | Separate production initialization, real catalog, schema and integrity plan |
| Checkout | Demo transaction works, but no durable mobile retry key or quote version | Recovery after network failure and clear handling of changed totals |
| Order identifiers | Short UUID prefix; generic save can overwrite an ID | Collision-safe IDs, unique constraints, insert-only creation semantics |
| Inventory | Shared product stock; limited warehouse modeling | Define actual stock/reservation/fulfilment rules and concurrent update handling |
| Network | Local HTTP allowed, editable backend address | HTTPS, production endpoint policy, safe migration of saved demo endpoints |
| Android | Release task uses debug signing | Production app identity, signing and versioning |
| Operations | No deployed monitoring, restore process or CI | Alerts, backups, tested recovery and repeatable releases |
| Business processes | Simulated payment/refund behavior, partial tax/verification flows | Implement the processes actually promised to customers |

A hidden button is not a security boundary. For example, removing “demo top-up” from the phone while leaving its API available still permits requests to create credit. Disable or replace demo operations in the backend too.

Exact visual parity is a separate question. Completing production work does not establish that every Fairdeal screen, integration or business rule was reproduced. Continue maintaining `docs/PARITY.md` as features are verified.

## 17. Recommended production design

Keep the existing main technologies: React Native/Expo for mobile, React for admin, and a single modular Fastify backend. My recommendation is managed PostgreSQL for the production database, HTTPS in front of the API, and managed storage for product images. This is a proposed design; these components are not configured in this project.

```mermaid
flowchart TB
    Phone[Customer Android app] -->|HTTPS| Edge[Domain and TLS endpoint]
    Staff[Staff browser] -->|HTTPS| Edge
    Provider[Payment provider webhook] -->|Verified HTTPS event| Edge
    Edge --> App[Fastify API and built admin]
    App --> PG[(Managed PostgreSQL)]
    App --> SMS[SMS OTP provider]
    App --> Pay[Payment provider]
    App --> Images[Object storage for images]
    App --> Jobs[Background jobs when required]
    App --> Observe[Logs, errors and alerts]
```

Why these choices:

- Keeping one backend makes development and operations simpler than immediately splitting services.
- PostgreSQL provides a practical path to explicit relational constraints and concurrent commerce operations. SQLite can serve production workloads; its single-writer design and this project's whole-collection JSON scans are reasons to plan a different storage implementation as the workload grows, not proof that SQLite is universally unsuitable. [SQLite deployment guidance](https://www.sqlite.org/whentouse.html).
- Managed database hosting reduces the amount of database administration you must perform, while you still need to verify backup retention and recovery.
- Object storage separates uploaded images from disposable application containers. Store an image URL/key in a product record, not an uploaded file only on a temporary container disk.
- A worker/job mechanism handles retries, reservation expiry and reconciliation without depending on a customer's phone remaining open. Add Redis or another queue only when the selected job/rate-limit design requires it.

A small initial launch can support COD only. That reduces payment-integration scope, but still requires real authentication, inventory correctness, production data, delivery/collection procedures, secure access and operational readiness. Disable unsupported wallet/payment/referral features in the API and interface consistently.

Use three isolated environments:

| Environment | Purpose | Data and providers |
| --- | --- | --- |
| Development | Your everyday local changes | Disposable demo/test data |
| Staging | Test a production-like deployment | Separate database, payment test mode, approved test phone numbers |
| Production | Real customer orders | Real credentials, real data, controlled access |

Never use the production database as your normal development database. Use separate application IDs if you want staging and production Android apps installed side by side.

## 18. Database migration

Setting `DATABASE_URL` will not switch this application to PostgreSQL. The current code reads `DATABASE_PATH` and uses synchronous SQLite methods. A PostgreSQL migration requires new database access code and changes to handlers that currently expect synchronous `Store` results.

A reasonable target schema includes:

- `users`, `admin_roles`, `sessions` and OTP challenges;
- `products`, `categories`, `brands`, `warehouses`, `inventory` and stock movements;
- `carts`, `cart_items`, `addresses` and serviceable pincodes;
- `orders`, `order_items`, order timelines and idempotency records;
- `payments`, provider events, refunds and wallet ledger entries;
- coupons and coupon redemptions;
- support tickets/messages, settings, content and audit events.

This is a design starting point, not an existing schema. Only build features your launch actually needs. Make ownership and relations explicit through foreign keys and validate uniqueness in the database: phone/account rules, SKU rules, provider event IDs, provider payment IDs and per-customer checkout idempotency keys.

Use full collision-safe internal IDs and separate readable order numbers. An order-creation operation should fail on an unexpected duplicate ID rather than overwrite an older order. Keep monetary values as integer minor units, such as paise, with an explicit currency. Preserve item price/name/address snapshots so later catalog edits do not rewrite order history.

### Safe transaction design

For checkout, reserve/deduct stock and create the order atomically. Use conditional updates or row locking, verify affected rows and roll back the entire operation if an item is unavailable. When locking several products, use a consistent ordering and handle transaction retry conditions. PostgreSQL row locks can prevent competing transactions from changing the same selected rows until the transaction ends. [PostgreSQL locking documentation](https://www.postgresql.org/docs/17/explicit-locking.html).

Do not translate `Store.tx(() => ...)` into an asynchronous callback without replacing the transaction helper. The existing helper commits when its synchronous callback returns; a returned Promise is not equivalent to a completed transaction.

### Migration sequence

1. Design the schema and create versioned migration files.
2. Implement the data access layer and update handlers to await it.
3. Split demo seeding from first production administrator provisioning.
4. Run the integration suite against an isolated PostgreSQL test database.
5. Add tests for simultaneous checkout, retries, duplicate events and ledger consistency.
6. If preserving useful existing data, export records and transform them into the new schema. Do not import demo wallet balances as real funds.
7. Check record counts, totals, foreign keys, stock quantities and ownership after import.
8. Rehearse migration and rollback/recovery in staging before scheduling production changes.

Keep application behavior stable during the storage migration. Combining a database replacement, a UI redesign and new payment logic in one release makes failures harder to isolate.

## 19. Real authentication and payments

### Customer OTP

A live flow should generate an unpredictable code, send it through your chosen provider, store only the verification material needed with a short expiry, and enforce attempt/resend limits. Use a keyed hash or another suitable protected verification design for low-entropy codes. Apply limits by phone/account as well as IP; a single shared office/mobile-network IP should not be your only identity signal.

Never return the live code in an API response or write it into ordinary logs. Store provider credentials only on the backend. Handle delivery failure, expiry, retries and account enumeration consistently. Use shared challenge/rate-limit storage if multiple API instances must agree on state.

Keep secure session tokens, add a way to revoke sessions, and define what happens after account suspension, password changes and suspected compromise. Staff access should support the roles actually needed—for example order fulfilment versus refunds—and stronger authentication for sensitive actions. Audit actor, action and result without logging secrets.

### Online payment

Choose a payment provider after checking your business eligibility, needed payment methods and integration requirements. Razorpay is one example of a provider with server notifications; this project does not currently integrate it.

A typical payment flow is:

1. Backend validates the cart and creates a pending order/payment attempt.
2. Backend creates a provider order for the exact server-calculated amount/currency.
3. Phone opens the provider's approved checkout flow using public/client-safe identifiers.
4. Provider sends its result and server notification.
5. Backend verifies authenticity, provider identifiers, amount, currency and expected order association.
6. Backend applies a valid transition once and records the verified provider evidence.
7. The app fetches the final server state; a closed app must not lose a successful payment.

Do not accept a client-supplied `paid: true`. Verify webhook signatures according to the provider's exact algorithm and body requirements. Make event processing idempotent and resilient to retries or unexpected event order. [Razorpay webhook validation](https://razorpay.com/docs/webhooks/validate-test/).

Avoid keeping a database transaction open while calling an external payment API. Use explicit states, durable jobs/outbox records where necessary, retries and reconciliation. Define when inventory is reserved, when an unpaid reservation expires, and how to handle a payment that succeeds after a reservation expires.

Refunds require their own states and provider references. A cancellation request is not proof that money was returned. The current wallet-credit cancellation behavior does not perform a bank/card/UPI refund. COD also needs recorded collection and reconciliation; changing delivery status alone should not establish that cash reached your business.

Before enabling real payments, test provider timeouts, duplicate callbacks, app closure, retries, amount mismatches, delayed success, cancellation races, refund failures and reconciliation against provider records.

## 20. Hosting and deployment

### What you actually host

There are separate delivery jobs:

1. **API/admin deployment:** keeps your business service running on the internet.
2. **Database/storage provisioning:** keeps business records and uploads persistent.
3. **Android distribution:** gives customers the signed app through an APK download or app store.

Uploading only the APK leaves the backend on your Mac. If the Mac is asleep or unreachable, the app cannot shop normally. A production app needs a hosted HTTPS API that runs independently of your computer.

### Recommended first deployment layout

Serve the built admin and API from one HTTPS origin, such as `https://service.example.com`. This is a placeholder domain. The admin uses relative `/api/...` requests, so one origin avoids adding separate browser cross-origin routing. If admin is hosted separately, configure its API destination/proxy deliberately; Vite's development proxy is not transferred to a static hosting service.

Place TLS termination/reverse proxy or your hosting platform's HTTPS ingress in front of the internal API port. Keep the database private. Configure only the proxy trust appropriate to the hosting path, API limits and allowed browser origins. CORS is a browser policy, not authentication or a firewall. Native apps and command-line clients can still reach public endpoints.

Staff restrictions can protect admin routes. Payment webhook routes need an intentional provider-accessible route with signature verification; do not accidentally put the entire API behind a staff login gate that blocks phones or providers.

### Existing build commands

From the project root:

```bash
npm ci
npm test
npm run typecheck
npm run build
```

These install locked dependencies, run backend tests, check types and build admin/server output. They do not create a production-safe payment/authentication system and do not build the APK. The built server starts with:

```bash
npm start
```

The root script starts the server workspace with the expected working directory. Preserve the expected database and admin asset paths when packaging it. Use explicit absolute data paths in a hosted installation.

### Current Docker files

The repository includes a Dockerfile and Compose configuration, but this container path has not been validated here. Treat it as a starting point for staging verification.

The current Compose setup binds the API to host `127.0.0.1:4100`, uses a named database volume and sets demo mode. A reverse proxy on the host can reach that local listener; remote phones cannot reach it directly through the server's public IP. Demo mode and seeded credentials must be replaced through actual implementation/provisioning before public customer use.

A named volume survives ordinary container replacement, but is not an off-server backup. A command such as `docker compose down -v` can remove the associated database volume. [Docker volumes](https://docs.docker.com/engine/storage/volumes/).

Before adopting the image for production:

- Review `.dockerignore` for nested `.env` files, credentials, keystores and local data. The existing patterns should not be assumed to exclude every workspace secret file.
- Keep secrets out of image layers; inject them at runtime using your hosting platform's secret mechanism.
- Reduce the runtime dependencies: the current image copies the full installed dependency tree, including development/mobile dependencies.
- Verify filesystem permissions and persistent storage under the non-root runtime user.
- Add meaningful readiness/liveness behavior. Current `/health` reports a simple status; it does not prove SMS, payments or database writes are functioning.
- Test build, startup, restart, backup and restore before relying on this container path.

### Deployment sequence after production code exists

1. Provision an isolated staging environment, database and image storage.
2. Configure staging secrets, domain and HTTPS.
3. Build an immutable server/admin artifact from a tagged commit.
4. Back up any existing staging data and apply versioned migrations.
5. Start the API, check logs and test actual login/catalog/checkout/admin paths.
6. Build a staging Android app with its staging HTTPS default endpoint.
7. Test on physical phones using mobile data, not only your home Wi-Fi.
8. Rehearse deployment recovery and database restore.
9. Provision separate production resources and credentials.
10. Deploy a reviewed release, migrate carefully and run smoke checks.
11. Distribute the production-signed Android build and monitor real traffic.

For the phone, `EXPO_PUBLIC_API_URL` is a build-time public default. Existing installations may still use a previously saved endpoint. Implement an explicit production policy/migration for this before distribution. Remove the broad local-cleartext allowance from the production build and use HTTPS.

Current source cannot complete this sequence unchanged: `DEMO_MODE=false` still exits by design. Deleting that guard without implementing live behavior would simply expose demo behavior under a misleading configuration.

## 21. Operations, backups and releases

### Backups today

From the project root, the existing helper is:

```bash
npm run backup
```

It reads `DATABASE_PATH` from the shell environment, defaulting to `server/data/kirana.sqlite`, and creates a timestamped snapshot under `backups/` using SQLite `VACUUM INTO`.

**Important:** this script does not load `server/.env`. If your running API uses a custom database path from that file, supply the same absolute path explicitly when running the backup helper. Otherwise you may back up the wrong database.

The helper creates a local snapshot. It does not schedule backups, encrypt them, upload them off the machine, apply retention rules or test recovery. Copying just a live SQLite main file while ignoring its WAL can miss recent changes; use the provided snapshot method or another supported backup mechanism.

For a SQLite restore rehearsal, stop the server, preserve the existing database and related WAL/SHM files together, restore the chosen snapshot into a clean intended location, start the server and check orders, balances, stock and login. Rehearse on a disposable environment first. Avoid overwriting your only copy of current business data.

For managed PostgreSQL, configure backup retention and, where available, point-in-time recovery. Regularly restore to a separate database and verify it. Decide:

- **Recovery point objective:** how much recent data loss is acceptable.
- **Recovery time objective:** how long an outage can last while restoring service.

Keep copies outside the application's failure boundary and control access to customer information in backups. Product uploads and essential configuration/key recovery also need a plan.

### Monitoring

Track API errors/latency, application restarts, database connectivity/capacity, failed logins, OTP delivery errors, payment/refund failures, queue age and failed orders. Alert on actionable failures. Avoid raw tokens, OTPs, provider secrets or full sensitive payloads in logs. Mobile crash/error reporting is additional work; it is not configured here.

A successful `/health` response does not prove that a customer can finish checkout. Add a safe synthetic/readiness check and business-level monitoring without generating unintended live charges or orders.

### Repeatable releases

A future CI pipeline should install with `npm ci`, run relevant tests/types/builds, create identifiable artifacts and record which commit was deployed. Android signing credentials belong in protected secret storage, not the repository. Review dependency changes and keep a reproducible lockfile.

Use backward-compatible API/schema changes while older APKs remain installed. For example, add a nullable field and support both old/new clients before making a new field mandatory. Plan database rollback separately from application rollback: an older server image cannot necessarily understand a new schema or undo changed business records.

Database snapshots are recovery tools, not a routine way to roll back a small UI release, because restoring an old snapshot can discard new customer orders. Prefer compatible migrations and explicit corrective migrations where possible.

Keep a release checklist, change log, deployed version and incident contact. For public distribution, prepare accurate support/contact details, privacy/data-use information, store assets and any declarations required by the chosen distribution channel. Review the current official store requirements when you are ready to submit; this repository has not completed store submission.

## 22. Implementation order and acceptance checklist

This order gives you a useful staging milestone without trying to launch every demo feature at once.

### Phase 1: Establish a maintainable development baseline

- Put the source in a private version-controlled repository and confirm ignored secrets/data.
- Preserve the lockfile and document the supported Node/Java/Android toolchain.
- Confirm the existing test/typecheck/build commands on a fresh checkout.
- Break large mobile/admin/API files into modules as changes justify it; keep behavior stable.
- Add shared API contracts or generated client types without mistaking types for runtime validation.
- Decide the launch scope, catalog, delivery areas, minimum order, shipping and cancellation policy.

### Phase 2: Make the backend suitable for real records

- Implement the chosen database schema/access layer and migrations.
- Replace fixed OTP and provision staff accounts securely.
- Separate production bootstrap from demo seeding.
- Enforce stock, ownership, monetary and identifier constraints.
- Disable demo payments/credits and unsupported features at the server.
- Make checkout retry/recovery and changed-price behavior explicit.
- Define COD fulfilment, cash collection and cancellation operations.

### Phase 3: Create production-like staging

- Deploy HTTPS API/admin with a persistent database and safe secret handling.
- Load a test catalog and use test provider credentials.
- Build a separate signed staging app and test over mobile data.
- Set up logs, alerts, backups and a successful restore rehearsal.
- Verify staff roles, access boundaries and concurrent ordering behavior.

### Phase 4: Add online payments if included in launch

- Implement provider orders, verification, durable event handling and reconciliation.
- Add reservation expiry, refund and retry behavior.
- Complete negative-path tests with the provider's test environment.
- Confirm accounting/operations can reconcile provider transactions with orders.

### Phase 5: Release a controlled first version

- Finalize package identity, production signing and version policy.
- Remove/migrate demo endpoints, account data and cleartext configuration.
- Deploy a reviewed production build and run smoke checks.
- Release to a small intended group, observe actual fulfilment and support outcomes, then expand.

### Acceptance checklist

Before calling the app production-ready, all launch-relevant items should have evidence:

- [ ] No fixed OTP, response-exposed OTP or known demo admin login remains.
- [ ] Demo top-up/payment endpoints cannot generate real-looking funds/payment states.
- [ ] Phone, admin and backend all use the intended production environment.
- [ ] No client artifact or image contains server credentials.
- [ ] Another customer cannot read/change someone else's orders, addresses or tickets.
- [ ] Staff permissions match their responsibilities.
- [ ] Simultaneous buyers cannot oversell stock under the chosen reservation policy.
- [ ] Network retries cannot create duplicate orders or credits.
- [ ] A completed order remains discoverable if the app loses the response.
- [ ] Totals are calculated and validated by the backend; changed totals are handled clearly.
- [ ] Payment success/refunds, if enabled, are based on verified provider state.
- [ ] COD delivery and cash collection have separate auditable procedures.
- [ ] Real stock, catalog, shipping areas and business content have been loaded.
- [ ] Migrations and a database restore have succeeded in a rehearsal.
- [ ] Restarting/replacing the server preserves records and uploads.
- [ ] Phones outside the office Wi-Fi can complete the intended journey.
- [ ] Signed app updates preserve expected data/session behavior and use increasing version codes.
- [ ] Older supported APKs still work with the deployed API.
- [ ] Error monitoring, operational ownership and customer support are ready.
- [ ] Remaining gaps are explicitly recorded in `PARITY.md` and the launch scope.

## 23. Suggested reading order

Read these files in this order to connect the screens to their saved data:

1. [README.md](../README.md): commands and local setup.
2. [package.json](../package.json): the three workspaces and root scripts.
3. [mobile/src/api.ts](../mobile/src/api.ts): how a phone request reaches the backend.
4. [mobile/App.tsx](../mobile/App.tsx): app state, navigation, catalog and checkout.
5. [mobile/src/ui.tsx](../mobile/src/ui.tsx) and [screens.tsx](../mobile/src/screens.tsx): reusable components and secondary screens.
6. [server/src/index.ts](../server/src/index.ts): configuration, server startup and listening.
7. [server/src/app.ts](../server/src/app.ts): API validation, authorization and commerce behavior.
8. [server/src/db.ts](../server/src/db.ts): persisted records, sessions, transactions and demo seed.
9. [admin/src/main.tsx](../admin/src/main.tsx): staff views and mutations using the same API/database.
10. [server/test/commerce.test.ts](../server/test/commerce.test.ts): executable examples of intended backend behavior.
11. [mobile/app.json](../mobile/app.json) and [scripts/build-android.sh](../scripts/build-android.sh): mobile identity and APK build.
12. [PARITY.md](PARITY.md): what remains different or unverified.

For your first learning exercise, choose one product, change its name through admin and observe it in the customer app. Then trace the product-list request in `api.ts`, its route in `app.ts` and its stored record in `db.ts`. Next change a UI label and rebuild the phone app. These two exercises demonstrate the distinction between changing server data and changing code packaged inside an APK.

For your first development milestone, aim for **production-like staging with real OTP, your own catalog and tested COD ordering**. Add online payments and the broader wallet/referral workflows only after their server-side rules and operational processes are implemented and verified.
