const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.RATE_LIMIT_STORE = 'mongo';
process.env.GSHEET_SYNC_RETRY_BASE_MS = '1';
process.env.GSHEET_SYNC_MAX_RETRIES = '0';
delete process.env.GSHEET_SYNC_SPREADSHEET_ID;
delete process.env.GSHEET_DECISION_SHEET_NAME;

const password = 'Strong-test-password!';
let mongo, server, base, User, setTransport;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  User = require('../dist/models/User').default;
  ({ setGoogleSheetsTransportForTesting: setTransport } = require('../dist/services/googleSheetsClient'));
  await User.init();
  await User.create({ username: 'viewer', password, role: 'viewer' });
  const app = require('../dist/app').default;
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = 'http://127.0.0.1:' + server.address().port;
}, { timeout: 180000 });

after(async () => {
  setTransport(null);
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(() => setTransport(null));

/** Sheet giả: mỗi vùng "J2:J" trả về đúng cột như Google (bỏ các ô trống ở cuối). */
function mockSheet(rows, calls = []) {
  setTransport({
    isConfigured: () => true, getSheetName: () => 'Data', getSpreadsheetId: () => 'mock',
    readSheetRows: async () => { throw new Error('không được đọc tab Data'); },
    batchUpdateCells: async () => { throw new Error('không được ghi'); },
    appendSheetRows: async () => { throw new Error('không được ghi'); },
    readSheetRanges: async (sheetName, ranges) => {
      calls.push([sheetName, ranges]);
      return ranges.map((range) => {
        if (range === '1:1') return [rows[0]];
        const col = range.charCodeAt(0) - 65;
        const values = rows.slice(1).map((r) => (r[col] ? [r[col]] : []));
        while (values.length && !values[values.length - 1].length) values.pop();
        return values;
      });
    },
  });
  return calls;
}
async function login() {
  const res = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: process.env.CORS_ORIGIN },
    body: JSON.stringify({ username: 'viewer', password }),
  });
  assert.equal(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
}
async function lookup(code) {
  const res = await fetch(base + '/api/sync/decision-number/' + encodeURIComponent(code), { headers: { Cookie: await login() } });
  return { status: res.status, body: await res.json() };
}

test('decision number: found by header name in the QĐ-CT tab, never by position', async () => {
  const calls = mockSheet([
    ['', 'Mã QĐ', 'Tên', ' Mã ý tưởng '],
    ['1', 'CT26.303', 'A', 'XYz98765'],
    ['2', '', 'B', 'no-number'],
    ['3', 'CT26.304', 'C', 'ABcdef12'],
  ]);
  assert.deepEqual(await lookup('ABcdef12'), { status: 200, body: { decisionNumber: 'CT26.304' } });
  assert.equal(calls[0][0], 'QĐ-CT');
  // Mã ý tưởng phân biệt hoa thường
  assert.equal((await lookup('abcdef12')).body.decisionNumber, null);
  const blank = await lookup('no-number');
  assert.equal(blank.status, 200);
  assert.equal(blank.body.decisionNumber, null);
  assert.ok(blank.body.message);
});

test('decision number: two different numbers for one idea are never guessed', async () => {
  mockSheet([['Mã ý tưởng', 'Mã QĐ'], ['X1', 'CT26.001'], ['X1', 'CT26.002'], ['X2', 'CT26.003'], ['X2', 'CT26.003']]);
  const res = await lookup('X1');
  assert.equal(res.body.decisionNumber, null);
  assert.match(res.body.message, /CT26\.001.*CT26\.002/);
  assert.equal((await lookup('X2')).body.decisionNumber, 'CT26.003');
});

test('decision number: missing column, sheet failure, missing setup and anonymous access are reported', async (t) => {
  t.mock.method(console, 'error', () => {});
  mockSheet([['Mã ý tưởng', 'Số'], ['X1', 'CT26.001']]);
  const missing = await lookup('X1');
  assert.equal(missing.status, 502);
  assert.match(missing.body.message, /Mã QĐ/);
  setTransport({ isConfigured: () => true, getSheetName: () => '', getSpreadsheetId: () => '',
    readSheetRanges: async () => { throw new Error('secret-detail'); } });
  const failed = await lookup('X1');
  assert.equal(failed.status, 502);
  assert.doesNotMatch(failed.body.message, /secret-detail/);
  setTransport(null);
  assert.equal((await lookup('X1')).status, 503);
  assert.equal((await fetch(base + '/api/sync/decision-number/X1')).status, 401);
});
