// Ticket 1: invoice figures must match what checkout billed.
// Run with: npm test   (uses Node's built-in test runner, Node 18+)
var test = require('node:test');
var assert = require('node:assert/strict');

var db = require('../data/db.json');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function order(id) {
  return db.orders.find(function (o) { return o.id === id; });
}

test('GST Audit: every invoice matches the checkout ledger', function () {
  var r = reports.getGstReconciliation(db);
  assert.equal(r.totalChecked, 8);
  assert.equal(r.mismatchCount, 0);
  assert.equal(r.totalDelta, 0);
});

test('every invoice equals the stored checkout figures', function () {
  db.orders.forEach(function (o) {
    var inv = invoice.computeInvoiceFigures(o);
    assert.equal(inv.subtotal, o.subtotal, '#' + o.id + ' subtotal');
    assert.equal(inv.discount, o.discount, '#' + o.id + ' discount');
    assert.equal(inv.tax, o.tax, '#' + o.id + ' tax');
    assert.equal(inv.total, o.total, '#' + o.id + ' total');
  });
});

test('#1002 SAVE10: discount before GST, billed ₹963.90 with ₹45.90 GST', function () {
  var inv = invoice.computeInvoiceFigures(order(1002));
  assert.equal(inv.subtotal, 1020);
  assert.equal(inv.discount, 102);
  assert.equal(inv.taxable, 918);
  assert.equal(inv.tax, 45.9);
  assert.equal(inv.cgst + inv.sgst, inv.tax);
  assert.equal(inv.total, 963.9);
});

test('#1004 SAVE10: discount is capped at ₹150', function () {
  var inv = invoice.computeInvoiceFigures(order(1004));
  assert.equal(inv.subtotal, 2240);
  assert.equal(inv.discount, 150);
  assert.equal(inv.total, 2194.5);
});

test('#1001 and #1007: items use their HSN slab, not 18%', function () {
  var r1 = invoice.computeInvoiceFigures(order(1001)).rows;
  assert.deepEqual(r1.map(function (r) { return r.gstPercent; }), [18, 5]); // tea, dal
  var r7 = invoice.computeInvoiceFigures(order(1007)).rows;
  assert.deepEqual(r7.map(function (r) { return r.gstPercent; }), [12, 5]); // ghee, oil
  assert.equal(invoice.computeInvoiceFigures(order(1001)).tax, 66.9);
  assert.equal(invoice.computeInvoiceFigures(order(1007)).tax, 127);
});

test('#1008 (all 18% items) still matches', function () {
  var inv = invoice.computeInvoiceFigures(order(1008));
  assert.equal(inv.tax, 90);
  assert.equal(inv.total, 590);
});

test('coupon rules: below minOrder, expired, and lowercase codes', function () {
  var small = [{ name: 'Tea', hsn: '0902', qty: 1, price: 140 }];
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: 'SAVE10' }).discount, 0);

  var big = [{ name: 'Ghee', hsn: '0405', qty: 4, price: 450 }];
  assert.equal(invoice.computeInvoiceFigures({ items: big, coupon: 'DIWALI20' }).discount, 0);
  assert.equal(invoice.computeInvoiceFigures({ items: big, coupon: 'save10' }).discount, 150);
});

test('invoice always agrees with checkout for any cart', function () {
  var carts = [
    [{ hsn: '1006', qty: 3, price: 640 }, { hsn: '0904', qty: 2, price: 95 }],
    [{ hsn: '2106', qty: 1, price: 180 }],
    [{ hsn: '9999', qty: 2, price: 333.33 }] // unknown HSN falls back to default rate
  ];
  ['', 'SAVE10', 'FLAT50', 'WELCOME', 'WHOLESALE15'].forEach(function (code) {
    carts.forEach(function (items) {
      var inv = invoice.computeInvoiceFigures({ items: items, coupon: code });
      var chk = pricing.computeTotals(items, code);
      assert.equal(inv.total, chk.total);
      assert.equal(inv.tax, chk.tax);
      assert.equal(inv.discount, chk.discount);
    });
  });
});

test('rendered invoices show no reconciliation warning', function () {
  db.orders.forEach(function (o) {
    var html = invoice.render(o);
    assert.ok(html.indexOf('Accountant Reconciliation Notice') === -1, '#' + o.id);
  });
  assert.match(invoice.render(order(1002)), /Invoice Total<\/td><td class="r">₹963\.90/);
});
