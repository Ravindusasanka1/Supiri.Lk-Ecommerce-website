# Supiri.Lk-Ecommerce-website
OUSL EER4189 Course Project.-A modern responsive E-Commerce platform (Supiri.Lk) built with HTML5, CSS3, Bootstrap 5, Vanilla JS, Node.js, Express, MongoDB Atlas, Stripe API, Firebase
Supiri.Lk is a modern, responsive, and full-stack e-commerce web application developed as part of the EER4189 Software Engineering course project at the Open University of Sri Lanka. Built using Agile methodologies and CMMI assessment standards, the project features dynamic product management, AI-assisted tools, and secure online checkout.

### 🛠️ Tech Stack & Tools
- **Frontend Technologies:** HTML5, CSS3, Bootstrap 5, Vanilla JavaScript
- **Backend Technologies:** Node.js, Express.js
- **Database:** MongoDB Atlas
- **Authentication & Media Storage:** Firebase
- **Payment Gateway:** Stripe API
- **Email Delivery:** Nodemailer over SMTP
- **Development & Project Management:** Visual Studio Code, Git, GitHub, Jira (Agile/Scrum)

---

## 📧 Email notifications (EER-115)

The Express server uses **Nodemailer** to email customers about order progress and
restock alerts. Every attempt is stored in the `EmailNotification` collection so the
admin dashboard can show what was sent, skipped or failed.

### Configuration

Copy `server/.env.example` to `server/.env` and fill in the values:

| Variable | Purpose |
| :--- | :--- |
| `SMTP_HOST` | SMTP server, e.g. `smtp.gmail.com`. Leave empty to preview emails in the server log instead of sending. |
| `SMTP_PORT` | `587` (STARTTLS) or `465` (implicit TLS). |
| `SMTP_SECURE` | `true` for port 465. Also inferred automatically for 465. |
| `SMTP_USER`, `SMTP_PASS` | Mailbox credentials. Gmail requires an App Password. |
| `MAIL_FROM` | From header, e.g. `"Supiri.Lk <no-reply@supiri.lk>"`. |
| `MAIL_REPLY_TO` | Optional reply-to address. |
| `STORE_URL` | Public storefront URL used in email links. |

Without `SMTP_HOST` the service still works end to end: messages are rendered and
logged, and delivery rows are written with provider `json`. That keeps local demos
and automated checks free of mailbox credentials.

### What triggers an email

| Trigger | Recipient | Type |
| :--- | :--- | :--- |
| `PATCH /api/orders/:id/status` | `order.customerEmail` | `Order Status` |
| `PATCH /api/restocks/:id/status` → `Notified` | Alert contact (Email channel) | `Restock` |
| `PATCH /api/products/:id/stock` when stock returns from 0 | Every active Email subscriber for the product | `Restock` |

### API

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/notifications/restock-subscribe` | Public | Storefront restock form; de-duplicates active subscriptions. |
| `GET` | `/api/notifications/restock-alerts` | Admin | List subscriptions. |
| `GET` | `/api/notifications/emails` | Admin | Delivery log (`limit`, `status`, `type` filters). |
| `POST` | `/api/notifications/order-update` | Admin | Send or resend an order status email. |
| `POST` | `/api/notifications/restock-notify` | Admin | Email one alert or every active subscriber for a product. |
| `POST` | `/api/notifications/test` | Admin | Send a test message to confirm SMTP settings. |
| `GET` | `/api/notifications/status` | Admin | Report `smtp` or preview mode. |

### Verifying the service

```bash
cd server
npm install
npm run verify:mail
```

The check renders both templates, escapes customer-supplied HTML, parses SMTP
settings and sends through the preview transport without needing a database.

To send a real message with the SMTP credentials in `server/.env` (no MongoDB,
Firebase or admin token needed):

```bash
cd server
npm run test:email -- you@example.com
```

A successful run prints `{ ok: true, status: 'Sent', provider: 'smtp', ... }` and
the message arrives in the inbox. If `provider` says `json`, `SMTP_HOST` is
still empty and nothing was actually delivered.

> **Windows / antivirus note:** If SMTP fails with `SELF_SIGNED_CERT_IN_CHAIN`,
> Avast, ESET or Kaspersky is inspecting TLS. Trust the Windows certificate
> store in the same terminal before running the server or the test:
>
> ```powershell
> $env:NODE_OPTIONS="--use-system-ca"
> ```
>
> Certificate validation stays on; Node simply uses the operating system's trust
> store, which already contains the antivirus root certificate.

