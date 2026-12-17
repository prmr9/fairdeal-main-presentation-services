# API usage

Base URL: `http://localhost:4100`. Success responses use `{ "data": ... }`; errors use `{ "error": { "message": "..." } }`. `/health` is a small unwrapped health response. `/api/spec` lists all registered routes and their access level. `openapi.json` is a route/security inventory, not a complete request-schema specification; runtime validation lives in `server/src/app.ts`.

## Authentication

```http
POST /api/v1/auth/request-otp
Content-Type: application/json

{"phone":"9999999999"}
```

Read `data.challengeId`, then:

```http
POST /api/v1/auth/verify-otp
Content-Type: application/json

{"challengeId":"THE_RETURNED_ID","code":"123456"}
```

Pass `data.token` as `Authorization: Bearer TOKEN` on customer routes. It is stored hashed on the server. Demo OTP challenges expire after 5 minutes and allow five guesses. Customer sessions expire after seven days; admin sessions expire after eight hours.

Admin login: `POST /api/admin/login` with `{ "email": "admin@kiranaquick.local", "password": "KiranaDemo123!" }`. Customer tokens cannot call admin routes.

## Catalog and cart

`GET /api/v1/products?q=rice&sort=price-asc&limit=40&page=1` returns `{items,total,page}`. Optional `category` filters by category ID.

```http
PUT /api/v1/cart/items
Authorization: Bearer TOKEN
Content-Type: application/json

{"productId":"lays","quantity":2}
```

Quantity zero removes a line. Prices come from the database, not the request. Minimum/maximum pack limits and stock are enforced. `GET /api/v1/cart` returns items and totals.

`POST /api/v1/cart/quote` with `{ "couponCode": "WELCOME100" }` calculates discounts. Coupon usage is once per customer excluding cancelled orders. All monetary values are integer paise. Delivery and order minimums come from admin settings.

## Checkout and order transitions

```http
POST /api/v1/orders
Authorization: Bearer TOKEN
Idempotency-Key: unique-key-for-this-checkout
Content-Type: application/json

{"addressId":"demo-address","paymentMethod":"cod"}
```

Payment method: **`cod` only**. Optional `couponCode`. A transaction validates owned/serviceable address, minimum order, available stock and coupon. It decrements stock, creates the order with `paymentStatus: "pending"`, `deliveryDueAt` (placement + 24 hours), and `cancellationPolicy`, then clears the cart atomically. Unsupported payment methods return 400 before mutations.

Retry a failed/uncertain network request with the **same idempotency key and body**. This returns the original order without decrementing stock again. Reusing the key with a different body gives 409.

Admin: `PATCH /api/admin/orders/:id` with `{ "status": "confirmed" }`. Normal transitions are placed → confirmed → packed → out-for-delivery → delivered. Cancelling is allowed through packed. Cancellation restores inventory once. Historical paid demo cancellations can credit the demo wallet; new COD orders never debit it. Marking delivery complete does not confirm cash collection.

Customer: `POST /api/v1/orders/:id/cancel` with `{ "reason": "Changed requirements" }`. Reorder replaces the existing cart with available items; the app asks first.

## Admin writes

`GET/POST /api/admin/products` and `PUT/DELETE /api/admin/products/:id` manage the catalog. A complete product body contains `name`, `brand`, `categoryId`, `unit`, `price`, `mrp`, `stock`, `minQty`, `maxQty`, `color`, `icon`, `image`, `description`, `gst`, `active`, `featured`, and the current `revision` when editing. The revision prevents old forms from overwriting stock changed by checkout.

Categories, coupons, banners, warehouses and pages have similar CRUD routes. Products and other records with an `active` flag are deactivated on DELETE. A category cannot be removed while active products use it. See the forms in `admin/src/main.tsx` and Zod schemas in `server/src/app.ts` for every field.

## Support and account

- `GET/PATCH /api/v1/me`
- `GET/POST /api/v1/addresses`, `PUT/DELETE /api/v1/addresses/:id`
- `GET /api/v1/wallet`: historical read-only balance/transactions, `enabled: false`. `POST /api/v1/wallet/demo-topup` and `POST /api/admin/wallet` return 403 during the COD pilot.
- `GET/POST /api/v1/tickets`; creation uses `subject`, `message`, optional owned `orderId`
- `POST /api/v1/tickets/:id/messages` with `message`
- `POST /api/admin/tickets/:id/reply` with `message` and `status` (`open` or `resolved`)
- `GET/POST /api/v1/verification`; submission uses business name, shop address, optional GST number and sample document reference
- `GET /api/v1/referrals`: historical records, `enabled: false`, reward 0. Customer referral POST and admin reward POST return 403 during the COD pilot.

See `routes.json` for all 85 routes. The route inventory can be regenerated with `npm run api:docs` whenever routes change.
