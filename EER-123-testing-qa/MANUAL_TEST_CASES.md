# EER-123: Manual Test Cases — Supiri.Lk

| TC ID | Jira Key | Test Case | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | EER-113 | Get & update customer profile | 1. Call `GET /api/profile?email=...`<br>2. Call `PUT /api/profile` with name, phone, address | Customer profile saved and returned from MongoDB Atlas |
| TC-02 | EER-113 | Create & fetch past orders | 1. Call `POST /api/orders` with customer & items<br>2. Call `GET /api/orders?email=...` | Order created in MongoDB and listed in past orders |
| TC-03 | EER-115 | Restock alert subscription | 1. Call `POST /api/notifications/restock-subscribe`<br>2. Call `GET /api/notifications/restock-alerts` | Subscription saved with status `Active` |
| TC-04 | EER-115 | Order & restock email notification record | 1. Call `POST /api/notifications/order-update` or `/restock-notify`<br>2. Call `GET /api/notifications/emails` | Notification record stored in MongoDB |
| TC-05 | EER-123 | Storefront & admin UI checks | 1. Open storefront & admin pages<br>2. Test cart, size options, and modals | UI renders cleanly without errors |
| TC-06 | EER-114 | Add a product to the wishlist | 1. Click the heart on a product card or the product detail page<br>2. Open `wishlist.html` | Product is saved, the header count increments, and the item appears on the wishlist page |
| TC-07 | EER-114 | Remove a wishlist item | 1. On `wishlist.html`, click the filled heart or the `✕` button | Item leaves the grid and the header count decrements |
| TC-08 | EER-114 | Move a wishlist item to the cart | 1. Click `Move to Cart` on a saved product | Item leaves the wishlist, is added to the cart, and the cart drawer opens |
| TC-09 | EER-114 | Wishlist persists across pages | 1. Save two products<br>2. Reload the page and browse to another storefront page | Saved items and the header count remain consistent; no duplicates are created |