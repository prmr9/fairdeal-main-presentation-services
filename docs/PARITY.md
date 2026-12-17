# Scope, evidence and remaining parity work

**Current pilot:** COD only, 24-hour promise, cancellation before dispatch, expanded sample catalog and Delhi/Gurugram delivery list. See [pilot configuration](PILOT-CONFIGURATION.md). This intentionally changes the earlier cashback/wallet UI.

## What this project is

A new independently editable implementation of the observed wholesale shopping flows. It uses its own local API and data. It contains no original Hermes bundle, original backend credentials, or customer records copied from the phone.

The supplied APK contains compiled React Native/Hermes code, native libraries and bundled assets. It does not contain the server implementation or the web admin source. Decompiled Java/smali is not equivalent to the original TypeScript repository.

## Evidence used

- The supplied APK and installed app's resource/string/function inventory.
- Read-only inspection of the logged-in original app on the connected phone.
- Home: purple Snack Bazaar campaign, search, wallet/profile shortcuts, horizontal trending product cards and bottom tabs.
- Categories: campaign banner and three-column category grid.
- Profile: account, orders, saved address, shop verification, referral, support and information links.
- Decompiled login, OTP, cart, address and order-detail function references, with incomplete Hermes decompilation.

No original admin login or admin screenshots were supplied. No private production endpoint was probed or modified. A small set of endpoint strings found in the APK is recorded below; it does not prove complete API discovery or request/response compatibility.

## Delivered local capabilities

| Area | Implementation |
| --- | --- |
| Customer authentication | Demo OTP challenges, attempt limit, expiring bearer sessions, secure native token storage |
| Catalog | Categories, search, sorting, products, details, related items, saved products, product requests |
| Home campaigns | Admin-managed banner text/category and featured products |
| Cart | Quantity limits, stock checks, current server prices, coupon quotes, fee/minimum calculations |
| Checkout | Owned delivery address, pincode checks, COD only, idempotency, 24-hour delivery deadline |
| Orders | History, status timeline, detail, reorder, cancellation, inventory restoration and wallet refund |
| Wallet | Historical ledger retained; new wallet payments, top-ups and adjustments disabled |
| Customer account | Profile edit, saved addresses, support conversations, notification list |
| Shop review | Sample document reference form, pending/approved/rejected admin review |
| Referrals | Historical records retained; new referral applications and rewards disabled |
| Admin | Dashboard, catalog/inventory, categories, orders, customers, coupons, campaigns, wallet, support, requests, verification, referrals, warehouses, content pages, settings, activity log |
| Local development | Editable TypeScript, web preview, Android project, build scripts, SQLite seed, tests, backup script |

## Differences and unverified features

- **Not an exact clone:** only the inspected screens' general layout, colors and shopping structure have been reproduced. Many other screens were inferred rather than visually verified. Product photos, exact banners, category set, icons, animations, spacing and all edge states differ.
- **Admin is newly designed.** Original roles, reports, settings and screens cannot be verified without access to that admin.
- **API is new, not wire compatible.** Routes are `/api/v1/...` and `/api/admin/...`; original request schemas and hidden business rules have not been recovered. Do not point the original APK at this API and expect it to work.
- OTP is fixed demo code. Online payments, wallet top-up and cashback are disabled for the COD pilot. No provider or webhook is connected.
- Shop review uses a sample reference, not a document upload, KYC provider or automatic compliance check.
- Warehouse records are editable metadata. There is one stock count per product; no warehouse allocation/routing logic.
- Delivery is a pincode list and fee rule. No rider app, maps, GPS tracking, route planning, delivery slots or external logistics integration.
- No voice search/AI agent, barcode scanning, shared carts, fleet-deal marketplace, credit/BNPL, GST invoice generation, returns workflow, push notifications, live support provider, app-update service or remote-code update setup.
- Account deactivation is available in the API; full account deletion/export and retention rules remain to be designed.
- GST is catalog metadata. Seed prices are demo inclusive prices; a production tax calculation/invoice system is not included.
- SQLite and JSON records are convenient for a single-instance demo. Production capacity, migrations, structured reporting and multi-instance concurrency require additional design and load testing.
- Hosting artifacts are provided, but no external hosting account has been selected or deployed.

## Original strings and local equivalents

The original APK contains strings such as `auth/customer/`, `auth/v2/customer/`, `buyer/cart`, `cart/update`, `cart/update-cart-item-quantity`, `cart/update-coupon`, `cart/clear`, `/product/search-filter?storeId=`, `/product/available-quantity?storeId=`, `/order/place-V3`, `/order/place-V4`, `/order/v3/create`, `/order/v4/create`, `buyer/check-payment-status/`, and `buyer/topup-orders`.

| Original capability inferred from strings | New API |
| --- | --- |
| Customer authentication | `/api/v1/auth/request-otp`, `/api/v1/auth/verify-otp` |
| Buyer cart / update quantity / clear | `/api/v1/cart`, `/api/v1/cart/items` |
| Coupon | `/api/v1/cart/quote` |
| Categories / product search / detail / stock | `/api/v1/categories`, `/api/v1/products`, `/api/v1/products/:id` |
| Place/create order | `/api/v1/orders` |
| Payment status | Included in `/api/v1/orders/:id`; new COD payments stay pending until a collection workflow is implemented |
| Wallet top-up | `/api/v1/wallet/demo-topup` (disabled: 403) |
| Shared cart / voice / external sandbox / AI | Not implemented |

The inventory is not exhaustive. Exact parity requires a screen-by-screen acceptance checklist, original API traffic/contracts where authorized, and access to the original admin. This report prevents those unknowns from being mistaken for completed replication.
