# EER-123: Manual Test Cases - Supiri.Lk

All API cases run against the merged `main` branch with the server on
`http://localhost:5000`. Admin routes need a Firebase admin ID token;
customer routes need a customer ID token.

## A. API test cases

| TC ID | Jira Key | Test Case | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | EER-62 | Admin gate rejects anonymous calls | 1. `GET /api/products` with no Authorization header | `401 {"error":"Authentication required"}` |
| TC-02 | EER-62 | Admin gate rejects a customer token | 1. Sign in as a customer<br>2. `GET /api/orders` with that token | `403` - admin claim required |
| TC-03 | EER-71 | List and search products | 1. `GET /api/products`<br>2. `GET /api/products?q=ring` | Product array; filtered result; empty array for a non-matching `q` |
| TC-04 | EER-71 | Create, update, delete a product | 1. `POST /api/products`<br>2. `PUT /api/products/:id`<br>3. `DELETE /api/products/:id`<br>4. `GET /api/products` | Each step returns the expected object; the deleted product is gone |
| TC-05 | EER-74 | Update stock level | 1. `PATCH /api/products/:id/stock` with `{ "stock": 10 }` | Stock updated and returned; invalid values rejected with `400` |
| TC-06 | EER-75 | Orders list and status change | 1. `GET /api/orders`<br>2. `PATCH /api/orders/:id/status` to `Shipped`<br>3. `GET /api/orders` | Status persists; invalid id returns `400`, missing order `404` |
| TC-07 | EER-87 | Customer sees only their own orders | 1. `GET /api/customers/me/orders` with customer token A<br>2. Repeat with token B | Only that customer's orders; no cross-customer leakage |
| TC-08 | EER-92 | Customer routes require a token | 1. `GET /api/customers/me/orders` with no token | `401` |
| TC-09 | EER-98 | Server errors never leak internals | 1. Force a database error on `GET /api/products`<br>2. Inspect the 500 body | Generic message only - no stack trace, Mongo text or OpenSSL text |
| TC-10 | EER-61 | Restock lifecycle | 1. `POST /api/restocks`<br>2. `PATCH /api/restocks/:id/status` with `{ "status": "Cancelled" }`<br>3. `DELETE /api/restocks/:id` | Created, status updated to `Cancelled` (with `cancelledAt`), then removed (`PATCH` with `Notified` returns `422`) |
| TC-11 | EER-61 | Restock validation | 1. `POST /api/restocks` with a missing product<br>2. `GET /api/restocks?status=Bogus` | `400` on both - no unhandled crash |
| TC-12 | EER-62 | Settings read and update | 1. `GET /api/settings`<br>2. `PUT /api/settings` with a changed value<br>3. `GET /api/settings` | Value persists; invalid body returns `400` |
| TC-13 | EER-62 | Dashboard and stats | 1. `GET /api/dashboard`<br>2. `GET /api/stats` | Aggregate counts returned, no `500` |

## B. UI test cases

| TC ID | Jira Key | Test Case | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-14 | EER-123 | Storefront renders | 1. Open `index.html`<br>2. Open the console | Page renders, custom CSS loads, no console errors |
| TC-15 | EER-123 | Cart, size options and modals | 1. Add an item with a size<br>2. Open and close each modal | Cart total correct; size carried through; modals open and close cleanly |
| TC-16 | EER-114 | Add a product to the wishlist | 1. Click the heart on a card<br>2. Open `wishlist.html` | Item saved, header count increments, item appears |
| TC-17 | EER-114 | Remove a wishlist item | 1. Click the filled heart or `x` | Item leaves the grid, count decrements |
| TC-18 | EER-114 | Move a wishlist item to the cart | 1. Click `Move to Cart` | Leaves the wishlist, added to cart, drawer opens |
| TC-19 | EER-114 | Wishlist persists | 1. Save two products<br>2. Reload, browse another page | Items and count stay consistent, no duplicates |
| TC-20 | EER-102 | Shop filters by `?size=M` | 1. Open `shop.html?size=M` | Only products with size `M` render; `M` pill is active (`aria-pressed="true"`); count reads `Showing N items` |
| TC-21 | EER-102 | Shop normalises lowercase `?size=m` | 1. Open `shop.html?size=m` | Same filtered grid and active `M` pill as `?size=M` |
| TC-22 | EER-102 | Shop filters by numeric `?size=32` | 1. Open `shop.html?size=32` | Only products with size `32` (trousers/chinos) render; `32` pill is active |
| TC-23 | EER-102 | Invalid `?size=XXL` falls back to `All` | 1. Open `shop.html?size=XXL` | Full product grid renders; `All` pill is active (`aria-pressed="true"`); non-blocking toast notice shown |
| TC-24 | EER-102 | Empty `?size=` or `?size=all` shows `All` | 1. Open `shop.html?size=`<br>2. Open `shop.html?size=all` | Full product grid renders; `All` pill is active |
| TC-25 | EER-102 | Size Finder links into filtered shop | 1. Open `size-finder.html`<br>2. Submit measurements<br>3. Click `Shop Items in Size X` | Navigates to `shop.html?size=X` with size `X` pre-selected and grid filtered |
| TC-26 | EER-102 | Pill click syncs URL without adding history | 1. Open `shop.html`<br>2. Click `L`, then reload<br>3. Press browser Back | URL updates via `history.replaceState` to `?size=L`; reload keeps `L` selected; Back leaves shop rather than stepping through pill clicks |
| TC-27 | EER-102 | Category `?cat=` preserved with size filter | 1. Open `shop.html?cat=Trousers`<br>2. Click `32` | Grid filters to Trousers in size `32`; URL becomes `?cat=Trousers&size=32` |
| TC-28 | EER-102 | Homepage `#productGrid` unaffected | 1. Open `index.html` | Full product grid renders without errors despite having no size pills |
| TC-29 | EER-102 | Size pill `aria-pressed` accessibility | 1. Inspect `.size-pill-filter` buttons before and after clicking a pill | Active pill has `aria-pressed="true"`, all other pills have `aria-pressed="false"` |
| TC-30 | EER-104 | Account page loads profile & addresses | 1. Log in as a verified customer<br>2. Open `account.html` (or click `View My Account` in `#authModal`) | Profile shows name, email with `Verified` badge, phone, `Member since`, order history, and saved addresses |
| TC-31 | EER-104 | Edit profile name and phone | 1. Click `Edit Profile`<br>2. Update name and phone (e.g. `077 123 4567`)<br>3. Save and reload | Toast confirms update; updated name and `+94...` phone persist after reload |
| TC-32 | EER-106 | Add two addresses (first becomes default) | 1. Click `+ Add Address` and save Home address<br>2. Add Work address without `Set as default` | First address shows `Default` badge; second does not |
| TC-33 | EER-106 | Edit, set default, and delete address | 1. Edit second address<br>2. Click `Set as default` on second<br>3. Delete second address | Updates persist; deleting the default promotes the remaining address to `Default` |
| TC-34 | EER-106 | Address validation & isolation | 1. Enter invalid phone/postal code<br>2. Request another customer's address ID | Inline 400 validation error shown; cross-account address edit/delete returns `404` |
| TC-35 | EER-104 | Signed-out & unverified states | 1. Visit `account.html` signed out<br>2. Sign in as an unverified user | Signed-out shows login prompt button without errors; unverified shows verify banner, resend button, and disables profile/address edits |
| TC-40 | EER-105 | Signed-out visit to My Orders | 1. Open `my-orders.html` while signed out | Shows "Please log in to see your orders" prompt with button opening `#authModal`; no redirect loop or console errors |
| TC-41 | EER-105 | Unverified user on My Orders | 1. Log in with an unverified email<br>2. Open `my-orders.html` | Shows verify-email alert with "Send the link again" button; no orders listed |
| TC-42 | EER-105 | Verified user with no orders | 1. Log in as a verified customer with 0 orders<br>2. Open `my-orders.html` | Shows "You haven't placed any orders yet." empty state with "Start shopping" button linking to `shop.html` |
| TC-43 | EER-105 | Verified user order list | 1. Log in as a verified customer with seeded orders<br>2. Open `my-orders.html` | Orders appear newest first with Order ref, Date (`YYYY-MM-DD`), Total (`Rs.`), and Status badge |
| TC-44 | EER-105 | Status badges for all 5 statuses | 1. Inspect orders across `Pending`, `Paid`, `Shipped`, `Delivered`, `Cancelled` | Each displays distinct Bootstrap badge styling and clear status text |
| TC-45 | EER-105 | Navigation from account card and modal | 1. Click `View all orders →` on `account.html`<br>2. Click `My Orders` in `#authModal` | Both navigate to `my-orders.html` |
| TC-46 | EER-105 | Error state & Retry | 1. Stop API server and open `my-orders.html`<br>2. Start API server and click `Retry` | Shows error alert; clicking `Retry` loads and renders orders |
| TC-47 | EER-105 | Mobile layout (375px) | 1. Resize viewport to 375px width on `my-orders.html` | Stacked order cards render cleanly with zero horizontal overflow |
| TC-50 | Shop Pagination | First page renders 6 items + pager | 1. Ensure >= 10 active products<br>2. Open `shop.html` | Shows first 6 products, `#productCount` reads `Showing 1–6 of 10`, Previous disabled, page 1 has `aria-current="page"`, Next enabled |
| TC-51 | Shop Pagination | Next / Previous & scroll focus | 1. Click page `2` or `Next` on `shop.html` | Shows remaining 4 items, `#productCount` reads `Showing 7–10 of 10`, URL updates to `?page=2`, grid scrolls/focuses to top, Next disabled |
| TC-52 | Shop Pagination | Deep link `?page=2` & reload persistence | 1. Open `shop.html?page=2`<br>2. Reload the page | Restores page 2 (items 7–10) after reload with page 2 active |
| TC-53 | Shop Pagination | Filter changes reset to page 1 | 1. Navigate to `shop.html?page=2`<br>2. Change search, category, price, sort, or size pill | Resets to page 1, removes `?page=` from URL, preserves `?size=` / `?cat=` |
| TC-54 | Shop Pagination | Invalid `?page=` clamping | 1. Open `shop.html?page=999`, `?page=0`, `?page=-3`, `?page=abc` | Clamps to valid page (last page for 999, page 1 for 0/-3/abc); never renders empty grid |
| TC-55 | Shop Pagination | Single-page filtered view hides pager | 1. Open `shop.html?size=M` (5 items) | Renders 5 items, `#productCount` reads `Showing 5 items`, `#shopPager` is hidden |
| TC-56 | Shop Pagination | Category + page composition | 1. Open `shop.html?cat=Trousers&page=2` | Shows page 2 when Trousers > 6 items, or clamps to page 1 and keeps `?cat=Trousers` when <= 6 items |
| TC-57 | Shop Pagination | Error / empty / homepage unaffected | 1. Stop API and open `shop.html`<br>2. Open `index.html` and `product.html` | Error shows `Catalogue unavailable` with no pager; `index.html` and `product.html` render normally with no console errors |
| TC-58 | Shop Pagination | Mobile layout (375px) | 1. Resize `shop.html` to 375px width with pager visible | Pager wraps cleanly with no horizontal overflow |
| TC-60 | Related Products | Section visible with 3 cards | 1. Open `product.html?id=1` | `Related Products` section is visible below `Shop the Look` with 3 product cards; id `1` is excluded |
| TC-61 | Related Products | Same-category ranks first | 1. Open `product.html?id=1` (Shirt) and `product.html?id=3` (Trouser) | `Linen Shirt` appears first for id `1`; `Smart Trouser` appears first for id `3` |
| TC-62 | Related Products | Cross-category fallback for accessories | 1. Open `product.html?id=7` (Belt) | Shows 3 non-accessory recommendations scored by shared size/price |
| TC-63 | Related Products | Deterministic order across reloads | 1. Note the 3 card titles and order on `product.html?id=1`<br>2. Reload the page | Exact same 3 cards appear in the exact same order; clicking a card opens its `product.html?id=N` |
| TC-64 | Related Products | Hidden when no candidates or API fails | 1. Load with only 1 active product or stop API | `#relatedProductsSection` remains hidden (`d-none`) and grid is empty |
| TC-65 | Related Products | Mobile layout (375px) | 1. Resize `product.html?id=1` to 375px width | Related product cards stack in a single column with zero horizontal overflow |
| TC-70 | EER-79 | COD order shows the confirmation screen | 1. Add items to the cart<br>2. Check out with Cash on Delivery | Redirects to `checkout-success.html?order=...`; shows the order reference, "Cash on Delivery", total, item lines and delivery address |
| TC-71 | EER-79 | Cart is cleared after a COD order | 1. Place a COD order<br>2. Check the header badge and `cart.html` | Badge reads 0 and the cart page is empty; the order still exists in admin Orders |
| TC-72 | EER-79 | Refreshing the confirmation keeps the details | 1. Place a COD order<br>2. Refresh the confirmation page | Same reference, total, items and address remain visible |
| TC-73 | EER-79 | Confirmation link opened in a new tab | 1. Copy the confirmation URL<br>2. Open it in a new tab | Shows the order reference and "Cash on Delivery"; no item or address data is exposed |
| TC-74 | EER-79 | Stripe confirmation still works | 1. Complete a Stripe test payment<br>2. Return to `checkout-success.html?session_id=...` | Shows the paid receipt and clears the cart, unchanged from A2 |
| TC-75 | EER-79 | Confirmation layout and accessibility | 1. Open a COD confirmation at 320px and 1440px<br>2. Inspect `#checkoutResult` | No horizontal overflow at either width; `#checkoutResult` keeps `aria-live="polite"` |
| TC-80 | EER-80 | Guest subscribes to a restock alert | 1. Open `product.html?id=1`, select an out-of-stock size<br>2. Enter a valid email and submit<br>3. Open `inventory.html` as an admin | `POST /api/restocks/subscribe` returns `201 { ok: true, status: "Active", duplicate: false }`; modal closes, toast confirms registration, and the row appears in `inventory.html` after reload |
| TC-81 | EER-80 | Duplicate restock subscription is idempotent | 1. Submit the same product, size, colour, channel and email (including mixed case) twice | Second request returns `200 { ok: true, status: "Active", duplicate: true }`; toast says "You're already on the list" and only one `Active` row exists in MongoDB / `inventory.html` |
| TC-82 | EER-80 | Restock form inline validation | 1. Submit an invalid email (e.g. `notanemail`)<br>2. Uncheck consent and submit | Modal stays open, inline error renders in `#restockFormError` (`role="alert"`), no `alert()` dialog, no API row created |
| TC-83 | EER-80 | Unknown product and offline API errors | 1. `POST /api/restocks/subscribe` with an unknown `productId`<br>2. Stop the API and submit the storefront modal | Unknown product returns `404 {"error":"Product not found"}`; offline storefront shows "The restock service is unreachable. Please try again shortly." inline and keeps modal open without claiming success |
| TC-84 | EER-80 | Admin-only restock routes remain protected | 1. `GET /api/restocks` without a token<br>2. `DELETE /api/restocks` without a token | Both return `401 {"error":"Authentication required"}`; `POST /api/restocks/subscribe` never exposes `_id`, contact, or other subscribers |
| TC-85 | EER-80 | Admin Clear All deletes from MongoDB | 1. Click `Clear All` on `inventory.html` as an admin<br>2. Reload `inventory.html` | Sends `DELETE /api/restocks`, clears the table and sets the active Restock Alerts stat to `0`, persisting after reload |
| TC-86 | EER-80 | Restock subscription rejects an unknown size | 1. `POST /api/restocks/subscribe` with `productId: 1` and `size: "XXXL"` | Returns `400 {"error":"This size is not available for the selected product."}` and creates no alert |
| TC-87 | EER-80 | Restock subscription is rate limited | 1. Send 11 requests from the same IP within one minute | The 11th returns `429 {"error":"Too many requests. Please slow down."}`; the earlier requests still succeed or report duplicates |
| TC-90 | EER-81 | View own order details on My Orders | 1. Sign in as a verified customer with a real checkout order<br>2. Open `my-orders.html` and click `View details` | Opens `#orderDetailModal` showing status badge, placed date, payment method, item lines (`qty x price` + line total), subtotal/delivery/total, delivery address, and status timeline with newest marked `Current`; reopening uses the per-page cache |
| TC-91 | EER-81 | Seeded order with missing items/address | 1. Click `View details` on a seeded order (`SUP-1021`..`SUP-1024`) | Shows `"Item details are not available for this order."`, `"No delivery address recorded."`, and a single-entry timeline for the current status at `createdAt` |
| TC-92 | EER-81 | Order detail endpoint enforces ownership and hides internals | 1. `GET /api/customers/me/orders/:orderRef` with no token<br>2. Request another customer's `orderRef` or a missing `SUP-9999`<br>3. Request an invalid format like `not-a-ref`<br>4. Inspect a 200 response | Returns `401` with no token, `404 {"error":"Order not found"}` for both unowned and missing orders (never `403`), `400` for invalid format, and omits `customerEmail`, `notes`, `_id`, `customer`, `stripeSessionId`, `stripePaymentIntentId`, and `paymentIssue` |
| TC-93 | EER-81 | Compact order lists stay unchanged | 1. Open `#authModal` and `account.html` while signed in | Compact order summaries remain unchanged with no `View details` button |
| TC-94 | EER-81 | Order detail error, Retry, and 401 handling | 1. Stop API and click `View details`<br>2. Start API and click `Retry` | Shows inline error with `role="alert"` and `Retry` button; clicking `Retry` bypasses cache and loads details; a `401` closes the modal and switches page to signed-out |
| TC-95 | EER-81 | Order detail keyboard & 320px accessibility | 1. Open modal with Tab/Enter, close with Escape<br>2. Inspect modal at 320px viewport width | Focus returns to the triggering `View details` button on close; `#orderDetailBody` toggles `aria-busy` inside `aria-live="polite"`; items stack as cards with zero horizontal overflow at 320px |
| TC-96 | EER-81 | Admin status change appears in the customer timeline | 1. As an admin, change a COD order from `Paid` to `Shipped`<br>2. As that customer, open the order's `View details` | `statusHistory` gains a `Shipped` step with its time, the timeline marks it `Current`, and the header badge also reads `Shipped` |
| TC-97 | Restock Notify | Admin manual Notify success | 1. With valid SMTP settings, open `inventory.html` as admin<br>2. Click `Notify` on an `Active` `Email` alert and confirm | `POST /api/restocks/:id/notify` returns `200`; row shows `Notified` badge + `Sent` timestamp, success toast appears, and email is delivered |
| TC-98 | Restock Notify | Send failure stays Active | 1. Force SMTP failure (e.g. unreachable SMTP host)<br>2. Click `Notify` and confirm | API returns `502`; danger toast shows "still Active" message; alert remains `Active` with no `notifiedAt` |
| TC-99 | Restock Notify | SMTP unset stays Active | 1. Clear `SMTP_HOST` in `server/.env`<br>2. Click `Notify` and confirm | API returns `503` with explicit "Email is not configured" message; danger toast appears; alert remains `Active` |
| TC-100 | Restock Notify | SMS / WhatsApp Notify rejected | 1. Inspect an `Active` `SMS` or `WhatsApp` row on `inventory.html`<br>2. Call `POST /api/restocks/:id/notify` directly | `Notify` button is disabled with `title`/`aria-label` "Only Email alerts can be notified"; direct API call returns `400` and alert stays `Active` |
| TC-101 | Restock Notify | Already Notified duplicate guard | 1. Inspect a `Notified` row on `inventory.html`<br>2. Call `POST /api/restocks/:id/notify` directly | `Notify` button is disabled ("Only active alerts can be notified"); direct API call returns `409` and sends nothing |
| TC-102 | Restock Notify | Admin Cancel alert | 1. Click `Cancel` on an `Active` row and confirm | `PATCH /api/restocks/:id/status` sends `{ "status": "Cancelled" }`; badge becomes `Cancelled` with `Cancelled` timestamp; `Cancel` button disappears; 0 emails sent |
| TC-103 | Restock Notify | Admin Delete alert & Clear All | 1. Click `Delete` on a row and confirm<br>2. Click `Clear All` when alerts exist vs when empty | `Delete` removes only that row; `Clear All` warns with alert count, deletes all rows, and disables when table is empty |
| TC-104 | Restock Notify | Status filter & pagination reset | 1. Switch `#restockStatusFilter` between `All statuses`, `Active`, `Notified`, `Cancelled` | Rows filter client-side, `restockPage` resets to 1, and top "Restock Alerts" stat continues to count all `Active` alerts |
| TC-105 | Restock Notify | Automatic `0 -> >0` stock notify | 1. Have product stock `0` with Active Email + Active SMS + Notified Email alerts<br>2. Update stock to `5`, then update to `6` | First save sends once per Active Email alert and marks them `Notified`; SMS stays `Active`; second save sends nothing |
| TC-106 | Restock Notify | Desktop (1440px) & mobile (320px) layout | 1. View `inventory.html` restock card at 1440px and 320px | At 320px table scrolls inside `.table-responsive` with no page-level horizontal overflow; action buttons wrap cleanly and no `alert()` dialogs appear for API errors |
| TC-107 | Payments COD | Payments page lists COD alongside Stripe | 1. Open `payments.html` as admin with both Stripe and COD orders | Subtitle mentions Stripe card payments and Cash on Delivery orders; headers show `Payment Method` after `Amount`; stats show `Paid total (shown)`, `Paid orders (shown)`, `Need review` |
| TC-108 | Payments COD | COD row formatting | 1. Inspect a COD order row on `payments.html` | `Payment Method` displays `Cash on Delivery`; `Paid at` and `Stripe ref` both show `—` even if order is manually marked `Paid` |
| TC-109 | Payments COD | Stripe row formatting | 1. Inspect a Stripe PaymentIntent order and a hosted-session Stripe order on `payments.html` | `Payment Method` displays `Card`; PaymentIntent row shows formatted `Paid at` and `pi_...`; hosted-session-only row shows `—` under `Stripe ref` |
| TC-110 | Payments COD | Status filter & stats update | 1. Filter by `All statuses`, `Pending`, and `Paid` on `payments.html` | `Pending` shows pending COD and Stripe rows; `Paid` shows paid rows (including COD marked `Paid`); stats reflect only the shown rows |
| TC-111 | Payments COD | Checkout -> Orders -> Payments COD flow | 1. Place a COD order through checkout<br>2. Open `payments.html`, then mark it `Paid` in `orders.html` and refresh `payments.html` | Appears initially as `Pending` / `Cash on Delivery` (`—` / `—`); after marking `Paid` remains listed with `—` / `—` and counts toward `Paid total (shown)` / `Paid orders (shown)` |
| TC-112 | Payments COD | Mobile 320px & auth guard | 1. Call `GET /api/payments` anonymously and as non-admin<br>2. View `payments.html` at 320px | Anonymous returns `401`, non-admin `403`; at 320px stat cards stack and table scrolls inside `.table-responsive` with no page overflow |

## C. Automated suites

| API smoke | `cd server` then `node scripts/smoke-api.js` | `65 passed, 0 failed` |
| Error leak | `cd server` then `node scripts/verify-errors.js` | `12 passed, 0 failed` |
| Account unit | `cd server` then `npm run test:account` | `9 passed, 0 failed` |
| Email service | `cd server` then `node scripts/test-email.js` | Prints an Ethereal preview URL |

## D. Not implemented - excluded on purpose

These were removed because the feature does not exist in `main`. Re-add a case
only when the ticket ships.

| Removed case | Feature | Status |
| :--- | :--- | :--- |
| old TC-01 | `GET/PUT /api/profile` | EER-113 superseded - no profile route |
| old TC-02 | public `POST /api/orders` | EER-99 / EER-78 pending |
| old TC-03, TC-04 | `/api/notifications/*` | EER-115 duplicate - superseded by EER-117 |
| old TC-10, TC-11, TC-12 | order/restock emails | EER-118-121, not started |
