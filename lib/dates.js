// Date utilities for ShopLedger (Indian DD/MM/YYYY format)

function pad2(n) {
  return ('0' + n).slice(-2);
}

exports.today = function () {
  var d = new Date();
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
};

// Added for date-picker filtering (Vikram, Oct 2021)
// Accepts either DD/MM/YYYY (db.json, Indian format) or YYYY-MM-DD (HTML5 date
// input) and returns an ISO YYYY-MM-DD key. Only ISO keys sort and compare
// correctly as strings: DD/MM/YYYY compares by day first, so "30/01/2022"
// would sort after "15/03/2022". Returns '' for anything it can't parse.
exports.normalizeDateKey = function (str) {
  if (!str) return '';
  var s = String(str).trim();
  var y, m, d, p;

  if (s.indexOf('-') !== -1) {
    p = s.split('-');
    if (p.length !== 3) return '';
    y = p[0]; m = p[1]; d = p[2];
  } else if (s.indexOf('/') !== -1) {
    p = s.split('/');
    if (p.length !== 3) return '';
    d = p[0]; m = p[1]; y = p[2];
  } else {
    return '';
  }

  y = parseInt(y, 10); m = parseInt(m, 10); d = parseInt(d, 10);
  if (!y || !m || !d || m > 12 || d > 31) return '';
  return y + '-' + pad2(m) + '-' + pad2(d);
};

exports.getFiscalYear = function (dateStr) {
  var key = exports.normalizeDateKey(dateStr);
  if (!key) return 'FY21-22';
  var parts = key.split('-');
  var year = parseInt(parts[0], 10);
  var month = parseInt(parts[1], 10);
  if (month >= 4) {
    return 'FY' + String(year).slice(-2) + '-' + String(year + 1).slice(-2);
  }
  return 'FY' + String(year - 1).slice(-2) + '-' + String(year).slice(-2);
};
