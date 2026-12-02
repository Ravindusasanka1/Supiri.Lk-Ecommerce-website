# EER-123: Manual Test Cases — Supiri.Lk

| TC ID | Jira Key | Test Case | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | EER-113 | Get & update customer profile | 1. Call `GET /api/profile?email=...`<br>2. Call `PUT /api/profile` with name, phone, address | Customer profile saved and returned from MongoDB Atlas |
| TC-02 | EER-113 | Create & fetch past orders | 1. Call `POST /api/orders` with customer & items<br>2. Call `GET /api/orders?email=...` | Order created in MongoDB and listed in past orders |
| TC-03 | EER-115 | Restock alert subscription | 1. Call `POST /api/notifications/restock-subscribe`<br>2. Call `GET /api/notifications/restock-alerts` | Subscription saved with status `Active` |
| TC-04 | EER-115 | Order & restock email notification record | 1. Call `POST /api/notifications/order-update` or `/restock-notify`<br>2. Call `GET /api/notifications/emails` | Notification record stored in MongoDB |
| TC-05 | EER-123 | Storefront & admin UI checks | 1. Open storefront & admin pages<br>2. Test cart, size options, and modals | UI renders cleanly without errors |
| TC-10 | EER-115 | Automatic order status email | 1. `PATCH /api/orders/:id/status` to `Shipped`<br>2. `GET /api/notifications/emails?type=Order Status` | Email sent to the order's customer email and logged with status `Sent` (or `Skipped` when the order has no email) |
| TC-11 | EER-115 | Restock triggers subscriber email | 1. `POST /api/notifications/restock-subscribe` for an out-of-stock size<br>2. `PATCH /api/products/:id/stock` from `0` to `10`<br>3. `GET /api/notifications/emails?type=Restock` | Subscriber receives the restock email, the alert status becomes `Notified`, and the delivery is logged |
| TC-12 | EER-115 | SMTP test and preview mode | 1. With `SMTP_HOST` empty, call `POST /api/notifications/test`<br>2. Set SMTP credentials and repeat | Preview mode returns provider `json`; with credentials the message is delivered over SMTP and logged as `Sent` |