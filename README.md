# ShopLedger

ShopLedger is a small billing, inventory and credit ledger app for a wholesale and retail kirana shop ("Corner Shop Kirana & Wholesale", Pune). It is a **practice codebase**: it works end to end, but it ships with deliberate bugs to understand, test and fix.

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

## Contributing

1. Fork the repository and create a branch per ticket, for example `fix/ticket-2-order-history`.
2. Reproduce the bug first and write a failing test in `test/`.
3. Make the smallest fix inside the ticket's files, then run `npm test`.
4. Open a pull request that explains the root cause, the fix and how you verified it.

## License

ISC
