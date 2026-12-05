/**
 * Unit tests for js/csv.js (RFC 4180 escaping, CRLF rows, formula guard, UTF-8 BOM).
 * Run from server/: node --test test/csv.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CSV_PATH = path.join(__dirname, '..', '..', 'js', 'csv.js');
const csvSource = fs.readFileSync(CSV_PATH, 'utf8');

function loadCsvHelper() {
  let lastBlobParts = null;
  let lastBlobOpts = null;
  let clicked = false;
  let removed = false;
  let revokedUrl = null;

  const linkStub = {
    style: {},
    parentNode: {
      removeChild: () => {
        removed = true;
      },
    },
    click: () => {
      clicked = true;
    },
  };

  const sandbox = {
    window: {},
    Blob: function (parts, opts) {
      lastBlobParts = parts;
      lastBlobOpts = opts;
    },
    URL: {
      createObjectURL: () => 'blob:mock-url',
      revokeObjectURL: (u) => {
        revokedUrl = u;
      },
    },
    document: {
      createElement: () => linkStub,
      body: {
        appendChild: () => {},
      },
    },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(csvSource, sandbox);

  return {
    toCsv: sandbox.toCsv,
    downloadCsv: sandbox.downloadCsv,
    getDownloadState: () => ({ lastBlobParts, lastBlobOpts, clicked, removed, revokedUrl, linkStub }),
  };
}

const ORDER_COLUMNS = [
  { key: 'orderRef', label: 'Order Ref' },
  { key: 'customer', label: 'Customer' },
  { key: 'date', label: 'Date' },
  { key: 'amount', label: 'Amount' },
  { key: 'status', label: 'Status' },
  { key: 'paymentMethod', label: 'Payment Method' },
];

test('outputs exact 6-column header order and uses CRLF row separators', () => {
  const { toCsv } = loadCsvHelper();
  const csv = toCsv(
    [
      {
        orderRef: 'SUP-1001',
        customer: 'Kamal Perera',
        date: '2026-10-01',
        amount: 4990,
        status: 'Paid',
        paymentMethod: 'Card',
      },
      {
        orderRef: 'SUP-1002',
        customer: 'Nimal Fernando',
        date: '2026-10-02',
        amount: 6990,
        status: 'Pending',
        paymentMethod: 'Cash on Delivery',
      },
    ],
    ORDER_COLUMNS
  );

  const rows = csv.split('\r\n');
  assert.strictEqual(rows.length, 3);
  assert.strictEqual(rows[0], 'Order Ref,Customer,Date,Amount,Status,Payment Method');
  assert.strictEqual(rows[1], 'SUP-1001,Kamal Perera,2026-10-01,4990,Paid,Card');
  assert.strictEqual(rows[2], 'SUP-1002,Nimal Fernando,2026-10-02,6990,Pending,Cash on Delivery');
});

test('quotes customer values containing commas and preserves numeric amounts', () => {
  const { toCsv } = loadCsvHelper();
  const csv = toCsv(
    [
      {
        orderRef: 'SUP-1003',
        customer: 'Perera, Kamal',
        date: '2026-10-03',
        amount: 12500,
        status: 'Shipped',
        paymentMethod: 'Bank Transfer',
      },
    ],
    ORDER_COLUMNS
  );

  const [, dataRow] = csv.split('\r\n');
  assert.strictEqual(dataRow, 'SUP-1003,"Perera, Kamal",2026-10-03,12500,Shipped,Bank Transfer');
  assert.strictEqual(dataRow.includes('Rs.'), false);
});

test('wraps values containing double quotes and doubles internal quotes', () => {
  const { toCsv } = loadCsvHelper();
  const csv = toCsv(
    [
      {
        orderRef: 'SUP-1004',
        customer: 'Kamal "Chief" Perera',
        date: '2026-10-04',
        amount: 3500,
        status: 'Pending',
        paymentMethod: 'Cash on Delivery',
      },
    ],
    ORDER_COLUMNS
  );

  const [, dataRow] = csv.split('\r\n');
  assert.strictEqual(
    dataRow,
    'SUP-1004,"Kamal ""Chief"" Perera",2026-10-04,3500,Pending,Cash on Delivery'
  );
});

test('keeps values containing LF or CRLF inside a single quoted CSV field', () => {
  const { toCsv } = loadCsvHelper();
  const csv = toCsv(
    [
      {
        orderRef: 'SUP-1005',
        customer: 'Line1\nLine2',
        date: '2026-10-05',
        amount: 2000,
        status: 'Paid',
        paymentMethod: 'Card',
      },
      {
        orderRef: 'SUP-1006',
        customer: 'PartA\r\nPartB',
        date: '2026-10-06',
        amount: 2500,
        status: 'Paid',
        paymentMethod: 'Card',
      },
    ],
    ORDER_COLUMNS
  );

  assert.ok(csv.includes('"Line1\nLine2"'));
  assert.ok(csv.includes('"PartA\r\nPartB"'));
});

test('guards formula-like prefixes (=, +, -, @) with a leading single quote', () => {
  const { toCsv } = loadCsvHelper();
  const csv = toCsv(
    [
      { orderRef: '=SUM(A1)', customer: '+1234', date: '-2026', amount: '@cmd', status: 'Pending', paymentMethod: 'Cash on Delivery' },
    ],
    ORDER_COLUMNS
  );

  const [, dataRow] = csv.split('\r\n');
  assert.strictEqual(dataRow, "'=SUM(A1),'+1234,'-2026,'@cmd,Pending,Cash on Delivery");
});

test('converts null and undefined values to empty fields', () => {
  const { toCsv } = loadCsvHelper();
  const csv = toCsv(
    [
      {
        orderRef: 'SUP-1007',
        customer: null,
        date: undefined,
        amount: '',
        status: 'Pending',
        paymentMethod: undefined,
      },
    ],
    ORDER_COLUMNS
  );

  const [, dataRow] = csv.split('\r\n');
  assert.strictEqual(dataRow, 'SUP-1007,,,,Pending,');
});

test('downloadCsv prepends UTF-8 BOM and triggers download cleanup', () => {
  const { downloadCsv, getDownloadState } = loadCsvHelper();
  downloadCsv('supiri-orders-2026-12-05.csv', 'Order Ref\r\nSUP-1');
  const st = getDownloadState();

  assert.strictEqual(st.lastBlobParts[0], '\uFEFFOrder Ref\r\nSUP-1');
  assert.strictEqual(st.lastBlobOpts.type, 'text/csv;charset=utf-8;');
  assert.strictEqual(st.linkStub.download, 'supiri-orders-2026-12-05.csv');
  assert.strictEqual(st.clicked, true);
  assert.strictEqual(st.removed, true);
  assert.strictEqual(st.revokedUrl, 'blob:mock-url');
});
