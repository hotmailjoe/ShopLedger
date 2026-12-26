# ShopLedger

ShopLedger is a small billing, inventory and credit ledger app for a wholesale and retail kirana shop ("Corner Shop Kirana & Wholesale", Pune). It is a **practice codebase**: it works end to end, but it shipped with deliberate bugs to understand, test and fix. All three practice tickets are now fixed; see the [Fix log](#fix-log).

## Features

- **Sales and stock:** create orders, apply coupons, track physical and reserved stock, and cancel orders.
- **GST invoices:** printable tax invoices with HSN-based GST slabs (5%, 12%, 18%) split into CGST and SGST.
- **Customer Khata:** record customer credit, settlements and outstanding balances.
- **Reports:** a dashboard and a GST Audit that reconciles invoices against the order ledger.

## Quick start

Requires Node.js 18 or newer.

```bash
npm install
npm start        # http://localhost:3000  (set PORT to change it)
npm test         # runs the tests in test/ with Node's built-in runner
```

Data lives in `data/db.json` (12 products, 5 customers, 8 sample orders). The app reads and writes this file directly, so make a copy before experimenting if you want to reset later.

## Rootless container pilot

For a disposable, localhost-only Podman demo on Fedora 45, see [the container pilot guide](docs/container-pilot.md). Use the bundled practice fixture, not real customer data.

## Project layout

```
server.js            Express app: static UI, /api routes, /orders/:id/invoice
config.js            Shop details, GST slabs by HSN code, coupons, inventory settings
lib/
  pricing.js         Checkout totals: subtotal, coupon discount, GST on the taxable value
  tax.js             GST rate lookup by HSN slab, CGST/SGST split
  coupons.js         Coupon validation (minOrder, maxDiscount cap, active flag)
  invoice.js         Accountant invoice figures and HTML (reuses pricing.js)
  orders.js          Order listing, lookup and cancellation
  inventory.js       Stock checks, reservations and stock release
  ledger.js          Customer Khata balances and settlements
  dates.js           Date parsing and range filters
  reports.js         Dashboard and GST Audit (reconciliation)
  store.js           Reads and writes data/db.json
routes/              REST endpoints for products, orders, customers, reports
public/              Browser UI (index.html, css, js)
test/                Automated tests
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/products` | Products with stock levels |
| GET | `/api/coupons` | Active coupons |
| GET | `/api/orders` | Order history (supports date-range filters) |
| GET | `/api/orders/:id` | One order |
| POST | `/api/orders` | Create an order |
| POST | `/api/orders/:id/cancel` | Cancel an order |
| GET | `/api/customers` | Customers and Khata balances |
| POST | `/api/customers/:id/settle` | Record a settlement |
| POST | `/api/pricing/preview` | Price a cart before checkout |
| GET | `/api/reports/dashboard` | Dashboard figures |
| GET | `/api/reports/gst-reconciliation` | GST Audit: invoice vs ledger |
| GET | `/orders/:id/invoice` | Printable tax invoice |

## Tests

`npm test` runs every `*.test.js` file in `test/` one file at a time with Node's built-in runner (no extra dependencies). Files run sequentially because the API tests temporarily write `data/db.json`. Tests that need data load a fresh in-memory copy of `data/db.json`; the API tests restore the file afterwards.

| File | Covers |
| --- | --- |
| `test/invoice.test.js` | Ticket 1: invoice figures match checkout (HSN slabs, coupon cap, discount before GST) |
| `test/orders-khata.test.js` | Ticket 2: newest-first order history, date-range filters, Khata settlement amounts |
| `test/inventory-cancel.test.js` | Ticket 3: selling the last sellable unit, cancelled orders returning stock exactly once |

## Practice tickets

| Ticket | Area | Files | Status |
| --- | --- | --- | --- |
| 1 | Invoice and GST mismatch | `lib/invoice.js` | Fixed: invoice now reuses `pricing.computeTotals`; GST Audit 8/8 |
| 2 | Order History sort, date filters, Khata settlement | `lib/orders.js` (list), `lib/dates.js`, `lib/ledger.js`, `routes/customers.js` | Fixed: dates compared as ISO keys; settlement amounts converted to numbers |
| 3 | Last sellable unit, cancelled stock not returned | `lib/inventory.js`, `lib/orders.js` (cancel) | Fixed: last sellable unit allowed; cancel restocks physical stock |

## Fix log

Every ticket followed the same workflow: reproduce the bug against a temporary copy of the app (never the real `data/db.json`), pin the current behaviour with characterization tests, add failing tests for the correct behaviour, make the smallest fix inside the ticket's files, then re-run all tests and re-verify in the running app.

### Ticket 1: Invoice and GST mismatch ([PR #1](https://github.com/hotmailjoe/ShopLedger/pull/1))

**Symptoms.** The GST Audit flagged 7 of 8 orders (₹612.01 total difference). #1002 (SAVE10) was billed ₹963.90 with ₹45.90 GST, but its invoice showed ₹1,083.24 with ₹183.60 GST. #1004 ignored the ₹150 coupon cap. #1001 and #1007 were taxed at 18% on the invoice. Only #1008 matched, because every item in it really is 18%.

**Root cause.** `computeInvoiceFigures` in `lib/invoice.js` kept its own copy of the pricing maths:
1. It read only `item.gstRate`, which order lines never have, so every line fell back to the 18% default instead of its HSN slab.
2. It read `config.coupons` directly, skipping `maxDiscount`, `minOrder` and `active`.
3. It charged GST on the full price and took the discount off afterwards, with percent coupons applied to subtotal + tax.

**Fix.** `computeInvoiceFigures` now calls `pricing.computeTotals(order.items, order.coupon)`, the same function checkout uses, and maps its per-line results onto the invoice rows. The invoice totals now show Discount, Taxable Value, CGST, SGST and Total GST. `lib/tax.js` was not changed.

**Verification.** GST Audit: 0 of 8 mismatched. `/orders/1002/invoice` shows ₹963.90 with no reconciliation warning. `test/invoice.test.js`: 8 of 9 tests fail on the old code, and all pass after the fix.

### Ticket 2: Order History and Customer Khata ([PR #2](https://github.com/hotmailjoe/ShopLedger/pull/2))

**Symptoms.** Order History listed #1004 (30/01/2022) and #1001 (28/12/2021) above #1008 (15/03/2022). Every date-range filter returned all 8 orders. Recording a ₹500 settlement for Meera Joshi (owing ₹1,232.01, settled ₹1,200) made Total Settled `1200500` and Balance Due -₹1,198,067.99.

**Root cause.**
1. Dates are stored as DD/MM/YYYY. `dates.normalizeDateKey` converted the date picker's YYYY-MM-DD *into* DD/MM/YYYY, and `orders.list` sorted the raw strings. Text comparison of DD/MM/YYYY goes day first, so "30/01/2022" > "15/03/2022", and almost every date passes a from/to check.
2. The settlement amount arrives from the form as a string (`"500"`). `ledger.recordSettlement` did `totalSettled + amount`, and JavaScript joins a number and a string: `1200 + "500"` = `"1200500"`. Non-numeric amounts such as `"abc"` were accepted too.

**Fix.**
- `lib/dates.js`: `normalizeDateKey` returns a sortable ISO YYYY-MM-DD key from either format (or `''` if it can't parse one). `getFiscalYear` reads the new format.
- `lib/orders.js` (list only): sorts newest first by that key, with ties broken by newest order id. The filters compare ISO keys.
- `lib/ledger.js`: converts the amount with `Number()`, rejects anything that isn't a positive number, and rounds to paise.
- `routes/customers.js`: converts the posted amount and logs the parsed value in the audit trail.

**Verification.** `/api/orders` returns #1008 down to #1001. January 2022 returns only #1004, #1003 and #1002. Meera's ₹500 gives Settled ₹1,700 and Balance ₹732.01, and `"abc"` returns HTTP 400. `test/orders-khata.test.js`: 7 of 8 tests fail on the old code, and all pass after the fix.

### Ticket 3: Stock and cancellation ([PR #3](https://github.com/hotmailjoe/ShopLedger/pull/3))

**Symptoms.** A2 Gir Cow Ghee (DRY-001, 1 sellable) and Byadgi Chilli Powder (SPC-001, physical 4, reserved 3) could not be sold at qty 1: "is out of stock (1 sellable available)". Cancelling pending #1007 set it to CANCELLED, but ghee stayed at 1 and sunflower oil at 22.

**Root cause.**
1. `inventory.check` rejected when `qty >= sellable`. `getSellableStock` already subtracts reserved units, so the extra "safety buffer" blocked the last sellable unit of every product.
2. `orders.cancel` called `inventory.release`, a wholesale-quote helper. It looked products up by `productId`, which order lines don't have (they store `id`), so nothing changed. Even if it had found them, it lowers `reserved` instead of adding back to `stock`, which is where `inventory.reserve` took the units from.

**Fix.**
- `lib/inventory.js`: `check` allows `qty <= sellable` and totals qty per product, so one product split over two lines can't oversell. The new `restock(products, items)` adds units back to `stock`, the exact reverse of `reserve`. `release` keeps its quote role and also accepts `id`.
- `lib/orders.js` (cancel only): calls `inventory.restock` instead of `inventory.release`. The existing double-cancel guard means stock returns exactly once.

**Verification.** The last ghee and the last chilli now sell, and the next unit gets HTTP 409. Cancelling #1007 takes ghee 1 → 3 and oil 22 → 24, with reserved untouched, and a second cancel is refused. `test/inventory-cancel.test.js`: 6 of 8 tests fail on the old code, and all pass after the fix.

### Test suite

`npm test` runs 25 tests across the three files, and all pass. Files run one at a time because the Ticket 2 and Ticket 3 API tests both write `data/db.json`, and running them in parallel could race.

## Contributing

1. Fork the repository and create a branch per ticket, for example `fix/ticket-2-order-history`.
2. Reproduce the bug first and write a failing test in `test/`.
3. Make the smallest fix inside the ticket's files, then run `npm test`.
4. Open a pull request that explains the root cause, the fix and how you verified it.

## License

ISC
