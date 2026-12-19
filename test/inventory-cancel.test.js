// Ticket 3: last sellable unit, and cancelled orders returning stock.
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

var DB_FILE = path.join(__dirname, '..', 'data', 'db.json');
function freshDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function product(db, id) {
  return db.products.find(function (p) { return p.id === id; });
}

test('the last sellable unit can be sold (DRY-001 ghee, 1 in stock)', function () {
  var db = freshDb();
  assert.deepEqual(inventory.check(db.products, [{ id: 6, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(db.products, [{ id: 6, qty: 2 }]).ok, false);
});

test('reserved units stay protected (SPC-001 chilli: physical 4, reserved 3)', function () {
  var db = freshDb();
  assert.deepEqual(inventory.check(db.products, [{ id: 11, qty: 1 }]), { ok: true });
  var r = inventory.check(db.products, [{ id: 11, qty: 2 }]);
  assert.equal(r.ok, false);
  assert.match(r.msg, /1 sellable available/);
});

test('exactly all sellable units can be sold, one more cannot', function () {
  var db = freshDb(); // rice: stock 18, reserved 2 -> 16 sellable
  assert.equal(inventory.check(db.products, [{ id: 1, qty: 16 }]).ok, true);
  assert.equal(inventory.check(db.products, [{ id: 1, qty: 17 }]).ok, false);
});

test('the same product split over two lines is checked as one total', function () {
  var db = freshDb();
  assert.equal(inventory.check(db.products, [{ id: 6, qty: 1 }, { id: 6, qty: 1 }]).ok, false);
});

test('out-of-stock and unknown products are still rejected', function () {
  var db = freshDb();
  assert.equal(inventory.check(db.products, [{ id: 10, qty: 1 }]).ok, false); // jaggery, 0 stock
  assert.equal(inventory.check(db.products, [{ id: 999, qty: 1 }]).ok, false);
});

test('cancelling pending #1007 returns its items to physical stock', function () {
  var db = freshDb();
  var r = orders.cancel(db, 1007, 'test');
  assert.equal(r.ok, true);
  assert.equal(r.order.status, 'cancelled');
  assert.equal(product(db, 6).stock, 3);     // ghee 1 + 2
  assert.equal(product(db, 4).stock, 24);    // sunflower oil 22 + 2
  assert.equal(product(db, 4).reserved, 4);  // wholesale reservations untouched
});

test('cancelling twice does not restock twice', function () {
  var db = freshDb();
  orders.cancel(db, 1007, 'first');
  var again = orders.cancel(db, 1007, 'second');
  assert.equal(again.ok, false);
  assert.equal(product(db, 6).stock, 3);
});

test('sell the last ghee, cancel it, sell it again (through the API)', async function (t) {
  var original = fs.readFileSync(DB_FILE, 'utf8');
  t.after(function () { fs.writeFileSync(DB_FILE, original); });

  var app = require('../server');
  var server = app.listen(0);
  t.after(function () { server.close(); });
  var base = 'http://127.0.0.1:' + server.address().port;
  function post(p, body) {
    return fetch(base + p, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
  }

  var sold = await post('/api/orders', { items: [{ id: 6, qty: 1 }] });
  assert.equal(sold.status, 201);
  var order = await sold.json();

  var none = await post('/api/orders', { items: [{ id: 6, qty: 1 }] });
  assert.equal(none.status, 409);

  var cancelled = await post('/api/orders/' + order.id + '/cancel');
  assert.equal(cancelled.status, 200);

  var again = await post('/api/orders', { items: [{ id: 6, qty: 1 }] });
  assert.equal(again.status, 201);
});
