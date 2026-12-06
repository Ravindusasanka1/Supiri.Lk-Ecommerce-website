# Supiri.Lk-Ecommerce-website
OUSL EER4189 Course Project.-A modern responsive E-Commerce platform (Supiri.Lk) built with HTML5, CSS3, Bootstrap 5, Vanilla JS, Node.js, Express, MongoDB Atlas, Stripe API, Firebase
Supiri.Lk is a modern, responsive, and full-stack e-commerce web application developed as part of the EER4189 Software Engineering course project at the Open University of Sri Lanka. Built using Agile methodologies and CMMI assessment standards, the project features dynamic product management, AI-assisted tools, and secure online checkout.

### ✨ Key Features
- Filterable product catalogue with search, category, size and price options
- Slide-out cart and secure Stripe Checkout: card details are entered only on Stripe's page, and admins see confirmed payments on `payments.html`
- **Wishlist**: save any product from the catalogue or product page, review saved pieces on `wishlist.html`, and move them straight to the cart
- Smart Size Guide and restock alerts for out-of-stock sizes
- Admin dashboard for products, orders, customers, inventory and settings

### 🛠️ Tech Stack & Tools
- **Frontend Technologies:** HTML5, CSS3, Bootstrap 5, Vanilla JavaScript
- **Backend Technologies:** Node.js, Express.js
- **Database:** MongoDB Atlas
- **Authentication & Media Storage:** Firebase
- **Payment Gateway:** Stripe API
- **Development & Project Management:** Visual Studio Code, Git, GitHub, Jira (Agile/Scrum)

### 💳 Stripe checkout setup
1. In `server/.env` set `STRIPE_SECRET_KEY` (a `sk_test_...` key) and `FRONTEND_URL` (where the storefront is served, e.g. `http://127.0.0.1:5501`, also listed in `CORS_ORIGIN`). Payments stay switched off until both are set; the rest of the API still runs.
2. Optional in test mode, required with live keys: forward Stripe events and copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`. Without it, the success page confirms the payment by asking Stripe directly.
   `stripe listen --forward-to localhost:5000/api/webhooks/stripe`
3. Pay with the test card `4242 4242 4242 4242`, any future date and any CVC.
4. Run `npm run test:checkout` in `server/` to check pricing and the payment security rules.

How it stays safe: the server sets every price from the Product collection, an order becomes **Paid** only from a signature-checked Stripe webhook whose amount matches the order, and the admin list `GET /api/payments` needs an admin Firebase login.

#### Accounts (Firebase Authentication)
- Customers sign up, log in and reset their password from the account button. A customer sees "My orders" only after verifying their email.
- Each order on My Orders has a **View details** action showing its item lines, totals, delivery address and status timeline. Details come from `GET /api/customers/me/orders/:orderRef`, scoped to the signed-in customer; another customer's reference returns `404`.
- First admin: register on the website, verify the email, put it in `FIRST_ADMIN_EMAIL` in `server/.env` and restart the server. This only applies while there is no admin. After that, add admins in the dashboard under Settings; the last admin cannot be removed there.
- Admins use `admin-login.html`. To give admin access, run in `server/`: `node scripts/set-admin.js person@example.com` (add `--remove` to take it away). Needs `firebase-service-account.json`.
- Firebase console > Authentication: enable **Email/Password** and list the site's domain under **Authorised domains**.
- Run `npm run test:auth` in `server/` to check the access rules.
- Run `node --test test/order-detail.test.js` in `server/` to check the customer order-detail DTO and the internal fields it withholds.

#### Payment API
| Endpoint | Who | What it does |
|---|---|---|
| `POST /api/checkout/session` | Customer | Starts Stripe's hosted payment page. Returns `{ url }`. |
| `POST /api/payments/create-intent` | Customer | Creates a Stripe PaymentIntent for an embedded card form (Stripe Elements). Returns `{ clientSecret, orderRef, amount, currency }`, with `amount` in cents. |
| `GET /api/checkout/status?session_id=…` or `?payment_intent=…` | Customer | Returns the order's `{ orderRef, status, totalAmount }`. |
| `POST /api/webhooks/stripe` | Stripe | Signed events that mark orders Paid or Cancelled. Listen for `checkout.session.*` and `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`. |
| `GET /api/payments` | Admin | Lists Stripe card payments and Cash on Delivery orders for `payments.html`. |

Both customer endpoints take the same body: `{ items: [{ id, size, color, qty }], customer: { name, email, phone, address, address2, city, district, postalCode } }` (`address2` is optional; `district` must be one of the 25 Sri Lankan districts, `postalCode` is 5 digits, phone must be a Sri Lankan number). Prices sent by the browser are ignored.

### 📦 Product catalogue
- **Single shared schema**: [`shared/product-schema.js`](shared/product-schema.js) defines the canonical product fields (`id`, `sku`, `name`, `category`, `description`, `price`, `stock`, `sizes`, `outOfStockSizes`, `colors`, `tag`, `active`, `look`), `CATEGORIES`, `normalizeProduct`, and `validateProductInput` for both Node (`server/`) and browser (`js/catalog.js`, `js/app.js`, `products.html`).
- **Public read / admin write**: `GET /api/products` and `GET /api/products/:id` are public and return only active products (`active: true`); admins may pass `?all=1` to view inactive products. `POST`, `PUT`, `DELETE`, and `PATCH /:id/stock` require an admin token.
- **Seed & migration**:
  - Run `npm run migrate:catalog` in `server/` to idempotently upsert the 7 canonical storefront products by `legacyId` on an existing database without touching orders, customers, or settings.
  - Run `npm run test:schema` in `server/` to verify Mongoose schema alignment, normalization, route access rules, and checkout price consistency.

### 🔔 Restock alerts
- A guest on a product page can subscribe to a sold-out size. The storefront posts to `POST /api/restocks/subscribe`.
- The endpoint is public, limited to 10 requests a minute per IP, and can only create a subscription.
- Body: `{ productId, size, color?, contact, channel? }`. The size must be one the product lists (sold-out sizes included).
- Repeating the same product, size, colour, channel and contact returns `200 { duplicate: true }` instead of creating a second active alert. Contact matching is case-insensitive.
- `GET`, `PATCH`, `POST` and `DELETE` on `/api/restocks` stay admin-only because they expose every subscriber's contact details.
- **Admin Notify (`POST /api/restocks/:id/notify`)**: sends the restock email for a single `Active` `Email` alert (`SMS` and `WhatsApp` return `400`; already `Notified` or `Cancelled` return `409`). The alert is marked `Notified` with `notifiedAt` only after `sendMail` succeeds; SMTP misconfiguration (`503`) or send failure (`502`) leaves the alert `Active`.
- **Status changes (`PATCH /api/restocks/:id/status`)**: state-only (`Active` or `Cancelled`); passing `Notified` returns `422` so email delivery can never be bypassed.
- **Automatic notify**: raising a product's stock from `<= 0` to `> 0` emails all `Active` `Email` subscribers for that product once and marks only successfully sent alerts as `Notified`.
- Run `npm run test:restocks` in `server/` to verify manual and automatic restock notification behaviour.

### Storefront images
- **WebP siblings, originals kept**: `npm run images:optimize` (repo root, uses the `sharp` devDependency) generates a `.webp` beside every catalogue and cutout photo in `assets/products/` (quality 80, alpha quality 90, long edge capped at 1000px). Source PNG/JPG files are never overwritten or deleted, and re-running the script is a no-op unless a source changed. Measured result: cutouts 7291 KB → 732 KB.
- **Logos**: `logo-on-light.png` / `logo-on-dark.png` are resized to 432×176 and recompressed as palette PNG (they render at most 88px tall, so this is still 2×); the favicon gets a palette recompress only.
- **How WebP gets served**: static references point at `.webp` directly (`js/catalog.js` cutout resolver, `js/home-hero.js`, `js/app.js`, seed data). Stored database paths are rewritten at serialisation time by `webpIfAvailable` in `server/utils/images.js` for both the main product photo and colour images, only when the `.webp` file exists; remote (Firebase) URLs pass through. Email templates intentionally keep the raster originals.
- **Loading priorities**: the home hero image is eager with `fetchpriority="high"`, explicit dimensions and a preload link; every other storefront image is lazy-loaded with `decoding="async"`, and all images declare `width`/`height`. Page design and CSS layout are unchanged.

### Performance checks (Lighthouse)
- **Harness**: `npm run perf:lighthouse` at the repo root runs `tools/run-lighthouse.js`, which serves the repo locally and runs Lighthouse 13.7.0 (performance category, mobile/simulated throttling) on `index.html`, `shop.html` and `product.html?id=1`. It needs Chrome installed; it finds the standard Windows Chrome path automatically (`CHROME_PATH` overrides).
- **Options**: `--prefix=after` (output file prefix), `--compare=before` (print a before→after median comparison, same `--outDir`), `--port=5503`, `--runs=3`, `--outDir=<dir>` (defaults to a temp `supiri-lighthouse` folder, outside the repo), `--summary-only` (re-print medians from existing JSON without re-running).
- **Method**: always compare medians of at least 3 runs taken back-to-back on an idle machine, with the backend in the same state for both sets — single runs vary by seconds on a loaded machine. The measured before/after evidence for the image work is in [`docs/perf-images.md`](docs/perf-images.md).

## Deployment (Render API + GitHub Pages frontend)

The API deploys free on Render (see `render.yaml` at the repo root); the static
frontend deploys free on GitHub Pages. MongoDB Atlas (free tier) and Firebase
(Spark) already cover the database and authentication.

1. **Render** — create a web service from this repo (or apply the Blueprint),
   root directory `server`, build `npm install`, start `npm start`, **Free**
   instance. If the service name `supiri-api` is taken, Render assigns a
   suffixed URL — update the frontend API defaults (see `js/api.js` and
   friends) to match before merging.
2. **Environment variables** (Render dashboard, values from `server/.env` —
   never commit them): `MONGO_URI`, `FIREBASE_API_KEY`, `SMTP_HOST`,
   `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and
   `CORS_ORIGIN=https://ravindusasanka1.github.io`.
3. **Firebase key** — upload `firebase-service-account.json` as a Render
   Secret File and set `FIREBASE_SERVICE_ACCOUNT=/etc/secrets/firebase-service-account.json`.
4. **Atlas** — allow network access (`0.0.0.0/0`) so Render can reach the cluster.
5. **Firebase console** — Authentication → Settings → Authorized domains:
   add `ravindusasanka1.github.io`.
6. **GitHub Pages** — repo Settings → Pages, serve from the `main` branch.

Local development still works: set `window.SUPIRI_API_BASE` before the app
scripts load (e.g. in the browser console or a local override), or point the
defaults back to `http://localhost:5000`.
