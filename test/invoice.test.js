'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

// Saved order line fields: invoice reads gstRate as a percentage, while checkout
// can resolve the HSN slab when gstRate is absent. Use null to model that absence.
function line(name, price, qty, hsn) {
  return { name: name, sku: name, price: price, qty: qty, hsn: hsn, gstRate: null };
}

function checkCurrent(orderId, items, coupon, expected) {
  var order = { id: orderId, items: items, coupon: coupon };
  var invoiceFigures = invoice.computeInvoiceFigures(order);
  var checkoutFigures = pricing.computeTotals(items, coupon);

  assert.deepEqual({
    subtotal: invoiceFigures.subtotal,
    discount: invoiceFigures.discount,
    tax: invoiceFigures.tax,
    cgst: invoiceFigures.cgst,
    sgst: invoiceFigures.sgst,
    total: invoiceFigures.total,
    rowGst: invoiceFigures.rows.map(function (row) { return row.gstPercent; })
  }, expected.invoice);

  assert.deepEqual({
    subtotal: checkoutFigures.subtotal,
    discount: checkoutFigures.discount,
    tax: checkoutFigures.tax,
    cgst: checkoutFigures.cgst,
    sgst: checkoutFigures.sgst,
    total: checkoutFigures.total,
    rowGst: checkoutFigures.lines.map(function (row) { return row.gstPercent; })
  }, expected.checkout);
}

function checkInvoiceMatchesCheckout(orderId, items, coupon) {
  var invoiceFigures = invoice.computeInvoiceFigures({ id: orderId, items: items, coupon: coupon });
  var checkoutFigures = pricing.computeTotals(items, coupon);

  assert.deepEqual({
    subtotal: invoiceFigures.subtotal,
    discount: invoiceFigures.discount,
    tax: invoiceFigures.tax,
    cgst: invoiceFigures.cgst,
    sgst: invoiceFigures.sgst,
    total: invoiceFigures.total,
    lines: invoiceFigures.rows.map(function (row) {
      return { gstPercent: row.gstPercent, gross: row.line, tax: row.lineTax };
    })
  }, {
    subtotal: checkoutFigures.subtotal,
    discount: checkoutFigures.discount,
    tax: checkoutFigures.tax,
    cgst: checkoutFigures.cgst,
    sgst: checkoutFigures.sgst,
    total: checkoutFigures.total,
    lines: checkoutFigures.lines.map(function (line) {
      return { gstPercent: line.gstPercent, gross: line.gross, tax: line.tax };
    })
  });
}

test('CURRENT BEHAVIOUR: order #1001 mixed 5% and 12% slabs, no coupon', function () {
  checkCurrent(1001, [
    line('Rice', 640, 1, '1006'),
    line('Ghee', 450, 1, '0405')
  ], '', {
    invoice: { subtotal: 1090, discount: 0, tax: 196.2, cgst: 98.1, sgst: 98.1, total: 1286.2, rowGst: [18, 18] },
    checkout: { subtotal: 1090, discount: 0, tax: 86, cgst: 43, sgst: 43, total: 1176, rowGst: [5, 12] }
  });
});

test('CURRENT BEHAVIOUR: order #1002 SAVE10 coupon is recomputed on invoice', function () {
  checkCurrent(1002, [
    line('Rice', 640, 1, '1006'),
    line('Ghee', 450, 1, '0405')
  ], 'SAVE10', {
    invoice: { subtotal: 1090, discount: 128.62, tax: 196.2, cgst: 98.1, sgst: 98.1, total: 1157.58, rowGst: [18, 18] },
    checkout: { subtotal: 1090, discount: 109, tax: 77.4, cgst: 38.7, sgst: 38.7, total: 1058.4, rowGst: [5, 12] }
  });
});

test('CURRENT BEHAVIOUR: order #1004 SAVE10 cap applies only in checkout', function () {
  checkCurrent(1004, [
    line('Groundnut oil A', 1120, 1, '1508'),
    line('Groundnut oil B', 1120, 1, '1508')
  ], 'SAVE10', {
    invoice: { subtotal: 2240, discount: 264.32, tax: 403.2, cgst: 201.6, sgst: 201.6, total: 2378.88, rowGst: [18, 18] },
    checkout: { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5, rowGst: [5, 5] }
  });
});

test('CURRENT BEHAVIOUR: order #1008 all 18% slabs, no coupon', function () {
  checkCurrent(1008, [
    line('Coffee', 500, 1, '0901')
  ], '', {
    invoice: { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590, rowGst: [18] },
    checkout: { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590, rowGst: [18] }
  });
});

test('REGRESSION: invoice matches checkout for order #1001 mixed GST slabs', function () {
  checkInvoiceMatchesCheckout(1001, [
    line('Rice', 640, 1, '1006'),
    line('Ghee', 450, 1, '0405')
  ], '');
});

test('REGRESSION: invoice matches checkout for order #1002 SAVE10', function () {
  checkInvoiceMatchesCheckout(1002, [
    line('Rice', 640, 1, '1006'),
    line('Ghee', 450, 1, '0405')
  ], 'SAVE10');
});

test('REGRESSION: invoice matches checkout for order #1004 capped SAVE10', function () {
  checkInvoiceMatchesCheckout(1004, [
    line('Groundnut oil A', 1120, 1, '1508'),
    line('Groundnut oil B', 1120, 1, '1508')
  ], 'SAVE10');
});

test('REGRESSION: invoice matches checkout for order #1008 18% GST', function () {
  checkInvoiceMatchesCheckout(1008, [
    line('Coffee', 500, 1, '0901')
  ], '');
});
