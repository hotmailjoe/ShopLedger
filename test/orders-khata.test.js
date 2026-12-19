// Ticket 2: Order History sort, date-range filters, and Khata settlements.
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var dates = require('../lib/dates');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

var DB_FILE = path.join(__dirname, '..', 'data', 'db.json');
function freshDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function ids(list) {
  return list.map(function (o) { return o.id; });
}

test('normalizeDateKey returns sortable ISO keys from both formats', function () {
  assert.equal(dates.normalizeDateKey('30/01/2022'), '2022-01-30');
  assert.equal(dates.normalizeDateKey('2022-01-30'), '2022-01-30');
  assert.equal(dates.normalizeDateKey('5/1/2022'), '2022-01-05');
  assert.equal(dates.normalizeDateKey(''), '');
  assert.equal(dates.normalizeDateKey('not a date'), '');
  assert.equal(dates.getFiscalYear('15/03/2022'), 'FY21-22');
  assert.equal(dates.getFiscalYear('01/04/2022'), 'FY22-23');
});

test('Order History is newest first', function () {
  assert.deepEqual(ids(orders.list(freshDb(), {})),
    [1008, 1007, 1006, 1005, 1004, 1003, 1002, 1001]);
});

test('same-day orders fall back to newest id first', function () {
  var db = { orders: [
    { id: 1, date: '01/01/2022' }, { id: 3, date: '01/01/2022' }, { id: 2, date: '02/01/2022' }
  ] };
  assert.deepEqual(ids(orders.list(db, {})), [2, 3, 1]);
});

test('date-range filter from the date picker (YYYY-MM-DD)', function () {
  var db = freshDb();
  assert.deepEqual(ids(orders.list(db, { from: '2022-01-01', to: '2022-01-31' })), [1004, 1003, 1002]);
  assert.deepEqual(ids(orders.list(db, { from: '2022-02-01' })), [1008, 1007, 1006, 1005]);
  assert.deepEqual(ids(orders.list(db, { to: '2021-12-31' })), [1001]);
  assert.deepEqual(ids(orders.list(db, { from: '2022-03-15', to: '2022-03-15' })), [1008]);
});

test('date-range filter also accepts DD/MM/YYYY', function () {
  assert.deepEqual(ids(orders.list(freshDb(), { from: '01/02/2022', to: '28/02/2022' })), [1006, 1005]);
});

test('Meera Joshi: ₹500 settlement sent as a string adds, not concatenates', function () {
  var db = freshDb();
  var r = ledger.recordSettlement(db, '1', '500', 'cash', '');
  assert.equal(r.ok, true);
  assert.equal(r.customer.totalSettled, 1700);
  assert.equal(r.customer.balance, 732.01);
  assert.equal(r.settlement.amount, 500);
  var listed = ledger.listCustomers(db).find(function (c) { return c.id === 1; });
  assert.equal(listed.totalSettled, 1700);
  assert.equal(listed.balance, 732.01);
});

test('invalid settlement amounts are rejected and change nothing', function () {
  ['abc', '', 0, -50, null].forEach(function (bad) {
    var db = freshDb();
    var r = ledger.recordSettlement(db, 1, bad, 'cash', '');
    assert.equal(r.ok, false, String(bad));
    assert.equal(db.customers[0].totalSettled, 1200);
  });
});

test('POST /api/customers/:id/settle with a string amount', async function (t) {
  var original = fs.readFileSync(DB_FILE, 'utf8');
  t.after(function () { fs.writeFileSync(DB_FILE, original); });

  var app = require('../server');
  var server = app.listen(0);
  t.after(function () { server.close(); });
  var base = 'http://127.0.0.1:' + server.address().port;

  var res = await fetch(base + '/api/customers/1/settle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: '500', mode: 'cash' })
  });
  assert.equal(res.status, 201);
  var body = await res.json();
  assert.equal(body.customer.totalSettled, 1700);
  assert.equal(body.customer.balance, 732.01);

  var bad = await fetch(base + '/api/customers/1/settle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 'abc' })
  });
  assert.equal(bad.status, 400);
});
