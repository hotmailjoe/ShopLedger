# ShopLedger contributor notes

## Project shape

- This is a CommonJS Node.js/Express app. `server.js` serves `public/`, mounts routers from `routes/` under `/api`, and serves printable invoices at `/orders/:id/invoice`.
- Keep request handlers in `routes/` and reusable business logic in `lib/`. Shared shop, tax, coupon, and inventory settings live in `config.js`.
- `lib/store.js` reads and synchronously rewrites `data/db.json`; this file is the app's data store, not a disposable fixture. Preserve existing records when changing data-related behavior.
- Checkout totals are computed in `lib/pricing.js` with coupon rules from `lib/coupons.js` and rates from `lib/tax.js`. Invoice totals are independently computed in `lib/invoice.js`; verify both paths when changing tax, discounts, or order fields.

## Working conventions

- Follow the existing JavaScript style: CommonJS, `var`, and the current module export patterns.
- Keep route input validation and error responses explicit. Do not trust quantities, product IDs, customer IDs, coupons, or payment modes supplied by the browser.
- Treat customer, sales, and ledger data as sensitive. Do not expose or replace contents of `data/db.json` in logs, examples, or generated files.
- `config.js` currently contains a hardcoded admin key. Do not copy it into docs or add new secrets; use environment-based configuration for any future secret handling.
- `package.json` has no real test command (its `test` script exits with “no test specified”). Do not claim tests passed unless a meaningful check was actually run. Avoid installing dependencies or starting the server unless the task calls for it.

## Useful entry points

- POS and browser API calls: `public/index.html`, `public/js/app.js`
- Product and coupon endpoints: `routes/products.js`
- Order placement and cancellation: `routes/orders.js`
- Customer settlements: `routes/customers.js`
- Dashboard, GST reconciliation, pricing preview, admin export: `routes/reports.js`
- Persistent data: `data/db.json`
