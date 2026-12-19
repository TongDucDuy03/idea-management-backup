const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.RATE_LIMIT_STORE = 'mongo';
process.env.PUBLIC_ASSET_BASE_URL = 'https://idea.example.com';
process.env.EMAIL_TO = 'admin@example.test';
process.env.GSHEET_SYNC_RETRY_BASE_MS = '1';
require('nodemailer').createTransport = () => ({ sendMail: async () => {} });

let mongo, server, base, uploadDir, User, Session, Idea, IdeaHistory, RateBucket;
let setGoogleSheetsTransportForTesting, deleteSheetRows, waitForPushQueueIdle;
const password = 'Strong-test-password!';

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'idea-sheet-sync-'));
  process.env.UPLOAD_DIR = uploadDir;
  User = require('../dist/models/User').default;
  Session = require('../dist/models/Session').default;
  Idea = require('../dist/models/Idea').default;
  IdeaHistory = require('../dist/models/IdeaHistory').default;
  RateBucket = require('../dist/models/RateBucket').default;
  ({ setGoogleSheetsTransportForTesting, deleteSheetRows } = require('../dist/services/googleSheetsClient'));
  ({ waitForPushQueueIdle } = require('../dist/services/sheetSyncService'));

  await Promise.all([
    User.init(),
    Session.init(),
    Idea.init(),
    IdeaHistory.init(),
    RateBucket.init(),
  ]);
  const app = require('../dist/app').default;
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = 'http://127.0.0.1:' + server.address().port;
}, { timeout: 180000 });

after(async () => {
  setGoogleSheetsTransportForTesting(null);
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
  await fs.rm(uploadDir, { recursive: true, force: true });
});

beforeEach(async () => {
  delete process.env.GSHEET_SYNC_SECRET;
  setGoogleSheetsTransportForTesting(null);
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Idea.deleteMany({}),
    IdeaHistory.deleteMany({}),
    RateBucket.deleteMany({}),
    mongoose.connection.collection('sheetpendingdeletes').deleteMany({}),
  ]);
  await User.create([
    { username: 'admin', password, role: 'admin' },
    { username: 'viewer', password, role: 'viewer' },
  ]);
});

async function request(url, { method = 'GET', body, cookie, csrf, headers = {} } = {}) {
  return fetch(base + url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function login(username = 'admin') {
  const response = await request('/api/auth/login', {
    method: 'POST',
    body: { username, password },
    headers: { Origin: process.env.CORS_ORIGIN },
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  return { cookie: response.headers.get('set-cookie').split(';')[0], csrf: data.csrfToken };
}

test('sheet-to-web webhook validates secret, filters garbage dates, logs gsheet_sync history, and locks immutable fields', async () => {
  const originalSubmission = new Date('2026-10-01T00:00:00.000Z');
  const existing = await Idea.create({
    ideaCode: 'SYNC-001',
    fullName: 'Nguyễn Văn A',
    department: 'PX Hoàn thiện',
    idea: 'Cải tiến bàn thao tác',
    status: 'DE_NGHI_MOI',
    submissionDate: originalSubmission,
    expectedCompletionDate: new Date('2026-12-20T00:00:00.000Z'),
  });

  // 503 when GSHEET_SYNC_SECRET is unset
  const res503 = await request('/api/sync/sheet-to-web', {
    method: 'POST',
    body: { ideaCode: 'SYNC-001', fields: { 'Trạng thái': 'Hoàn thành' } },
  });
  assert.equal(res503.status, 503);

  process.env.GSHEET_SYNC_SECRET = 'super-secret-sync-token';

  // 401 on wrong secret
  const res401 = await request('/api/sync/sheet-to-web', {
    method: 'POST',
    headers: { 'X-SYNC-SECRET': 'wrong-secret' },
    body: { ideaCode: 'SYNC-001', fields: { 'Trạng thái': 'Hoàn thành' } },
  });
  assert.equal(res401.status, 401);

  // 200 on valid secret: updates valid fields, ignores garbage date 'Đã xong' & '*empty*', preserves submissionDate
  const res200 = await request('/api/sync/sheet-to-web', {
    method: 'POST',
    headers: { 'X-SYNC-SECRET': 'super-secret-sync-token' },
    body: {
      editor: 'sheet-staff@vico.vn',
      ideaCode: 'SYNC-001',
      fields: {
        'Mã ý tưởng': 'HACKED-CODE',
        'Ngày gửi': '1999-01-01',
        'Trạng thái': 'Hoàn thành',
        'Phân loại lao động': 'Lao động trực tiếp',
        'Ngày ký duyệt': '10/12/2026',
        'Đã đăng FB': 'Đã đăng',
        'Ngày đăng FB': '11/12/2026',
        'Link bài FB': 'https://facebook.com/vico/posts/12345',
        'Hạn định hoàn thành (dự kiến)': 'Đã xong',
        'Ghi chú lý do Dừng/Hủy': '*empty*',
      },
    },
  });
  assert.equal(res200.status, 200);
  const body = await res200.json();
  assert.equal(body.result.status, 'updated');
  assert.equal(body.result.warnings.length, 1); // 'Đã xong' invalid date warning

  const updated = await Idea.findById(existing._id).lean();
  assert.equal(updated.ideaCode, 'SYNC-001'); // immutable
  assert.equal(updated.submissionDate.toISOString(), originalSubmission.toISOString()); // immutable
  assert.equal(updated.status, 'DONE');
  assert.equal(updated.laborType, 'Lao động trực tiếp');
  assert.equal(updated.signedDate.toISOString().slice(0, 10), '2026-12-10');
  assert.equal(updated.fbPosted, true);
  assert.equal(updated.fbPostedDate.toISOString().slice(0, 10), '2026-12-11');
  assert.equal(updated.fbPostUrl, 'https://facebook.com/vico/posts/12345');
  assert.equal(updated.expectedCompletionDate.toISOString().slice(0, 10), '2026-12-20'); // preserved!

  const history = await IdeaHistory.find({ ideaId: existing._id }).lean();
  assert.equal(history.length, 1);
  assert.equal(history[0].action, 'gsheet_sync');
  assert.equal(history[0].source, 'gsheet_sync');
  assert.equal(history[0].actor.username, 'sheet-staff@vico.vn');
});

test('web-to-sheet push appends new ideas, sparsely updates existing rows without touching formula columns, and admin RBAC works', async () => {
  const sheetRows = [
    ['Mã ý tưởng', 'Họ và tên', 'Đơn vị', 'Ý tưởng', 'Trạng thái', '50/20', 'Ngày ký duyệt', 'Đã đăng FB', 'Link bài FB', 'Trạng thái đồng bộ'],
  ];
  const recordedBatchUpdates = [];
  const recordedAppends = [];

  setGoogleSheetsTransportForTesting({
    isConfigured: () => true,
    getSpreadsheetId: () => '1AbCdefGhIjKlMnOpQrStUvWxYz',
    getSheetName: () => 'Trang tính1',
    readSheetRows: async () => sheetRows.map((r) => [...r]),
    batchUpdateCells: async (updates) => {
      recordedBatchUpdates.push(...updates);
      for (const u of updates) {
        const m = u.range.match(/!([A-Z]+)(\d+)$/);
        if (m) {
          // Minimal simulation for row 2 updates
          const rowIdx = Number(m[2]) - 1;
          const colLetters = m[1];
          let colIdx = 0;
          for (let i = 0; i < colLetters.length; i++) {
            colIdx = colIdx * 26 + (colLetters.charCodeAt(i) - 64);
          }
          colIdx -= 1;
          if (sheetRows[rowIdx]) sheetRows[rowIdx][colIdx] = u.values[0][0];
        }
      }
    },
    appendSheetRows: async (rows) => {
      recordedAppends.push(...rows);
      sheetRows.push(...rows);
    },
  });

  // RBAC checks
  assert.equal((await request('/api/sync/status')).status, 401);
  const viewer = await login('viewer');
  assert.equal((await request('/api/sync/status', { cookie: viewer.cookie })).status, 403);
  assert.equal(
    (await request('/api/sync/pull-from-sheet', {
      method: 'POST',
      cookie: viewer.cookie,
      csrf: viewer.csrf,
      headers: { Origin: process.env.CORS_ORIGIN },
      body: { dryRun: true },
    })).status,
    403
  );

  const admin = await login('admin');
  const statusRes = await request('/api/sync/status', { cookie: admin.cookie });
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.webToSheetConfigured, true);

  // Admin creates idea -> triggers background append to mocked sheet
  const createRes = await request('/api/ideas/admin', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: {
      fullName: 'Trần Thị C',
      department: 'Phòng Kế hoạch',
      idea: 'Tự động hóa báo cáo',
      status: 'TRIEN_KHAI',
      signedDate: '2026-12-10',
      fbPosted: true,
      fbPostUrl: 'https://facebook.com/vico/posts/999',
    },
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  await waitForPushQueueIdle();

  assert.equal(recordedAppends.length, 1);
  assert.equal(recordedAppends[0][0], created.ideaCode);
  assert.equal(recordedAppends[0][4], 'Triển khai');
  assert.equal(recordedAppends[0][5], null); // unmapped formula col '50/20' untouched (null keeps cell blank)
  assert.equal(recordedAppends[0][7], 'Đã đăng');

  // Seed a formula string into '50/20' (col F = index 5) and simulate Admin edit
  sheetRows[1][5] = '=IF(E2="Hoàn thành","OK","")';
  const updateRes = await request(`/api/ideas/${created._id}`, {
    method: 'PUT',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: { status: 'DONE' },
  });
  assert.equal(updateRes.status, 200);
  await waitForPushQueueIdle();

  // Verify sparse update wrote col E ('Trạng thái') = 'Hoàn thành', never touched col F ('50/20')
  assert.ok(recordedBatchUpdates.some((u) => u.range.endsWith('!E2') && u.values[0][0] === 'Hoàn thành'));
  assert.equal(recordedBatchUpdates.some((u) => u.range.endsWith('!F2')), false);
  assert.equal(sheetRows[1][5], '=IF(E2="Hoàn thành","OK","")');

  // Simulate manual Sheet edit to row 2 (col H 'Đã đăng FB' -> 'Chưa đăng'), test dryRun vs actual pull
  sheetRows[1][7] = 'Chưa đăng';
  const dryRes = await request('/api/sync/pull-from-sheet', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: { dryRun: true },
  });
  assert.equal(dryRes.status, 200);
  const dryJson = await dryRes.json();
  assert.equal(dryJson.summary.dryRun, true);
  assert.equal(dryJson.summary.updated, 1);
  assert.equal((await Idea.findById(created._id).lean()).fbPosted, true); // untouched in dryRun

  const pullRes = await request('/api/sync/pull-from-sheet', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: { dryRun: false },
  });
  assert.equal(pullRes.status, 200);
  const pullJson = await pullRes.json();
  assert.equal(pullJson.summary.updated, 1);
  assert.equal((await Idea.findById(created._id).lean()).fbPosted, false);
});

// ---------- Regression: 5 lỗi đồng bộ ----------

function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * In-memory Google Sheet. Records every API call so tests can count them, applies
 * writes to `rows`, and lets a test make the next calls fail with `failNext`.
 */
function fakeSheet(rows, headerFormulas = []) {
  const sheet = {
    rows,
    headerFormulas,
    appends: [],
    updates: [],
    deletedRows: [],
    calls: { read: 0, batchUpdate: 0, append: 0, delete: 0 },
    failures: { read: [], batchUpdate: [], append: [], delete: [], formulas: [] },
    // hooks[op](sheet) runs at the start of a call: lets a test play a person editing the sheet meanwhile
    hooks: {},
    failNext(op, ...errors) { sheet.failures[op].push(...errors); },
  };
  const maybeFail = async (op) => {
    if (op in sheet.calls) sheet.calls[op] += 1;
    if (sheet.hooks[op]) await sheet.hooks[op](sheet);
    const err = sheet.failures[op].shift();
    if (err) throw err;
  };
  setGoogleSheetsTransportForTesting({
    isConfigured: () => true,
    getSpreadsheetId: () => '1AbCdefGhIjKlMnOpQrStUvWxYz',
    getSheetName: () => 'Trang tính1',
    readSheetRows: async () => {
      await maybeFail('read');
      return sheet.rows.map((r) => [...r]);
    },
    readHeaderFormulas: async () => {
      await maybeFail('formulas');
      return [...sheet.headerFormulas];
    },
    batchUpdateCells: async (updates) => {
      await maybeFail('batchUpdate');
      sheet.updates.push(...updates);
      for (const u of updates) {
        const m = u.range.match(/!([A-Z]+)(\d+)$/);
        const row = sheet.rows[Number(m[2]) - 1];
        if (row) row[colIndex(m[1])] = u.values[0][0];
      }
    },
    appendSheetRows: async (newRows) => {
      await maybeFail('append');
      sheet.appends.push(...newRows);
      sheet.rows.push(...newRows.map((r) => [...r]));
    },
    deleteSheetRows: async (rowNums) => {
      await maybeFail('delete');
      sheet.deletedRows.push(...rowNums);
      for (const rn of rowNums) {
        if (rn >= 2 && rn <= sheet.rows.length) {
          sheet.rows.splice(rn - 1, 1);
        }
      }
    },
  });
  return sheet;
}

const httpError = (status) => Object.assign(new Error('HTTP ' + status), { response: { status, headers: {} } });

const makeIdea = (ideaCode, extra = {}) => Idea.create({
  ideaCode,
  fullName: 'Nguyễn Văn A',
  department: 'PX Hoàn thiện',
  idea: 'Cải tiến bàn thao tác',
  status: 'DE_NGHI_MOI',
  submissionDate: new Date('2026-10-01T00:00:00.000Z'),
  ...extra,
});

const adminHeaders = (admin, extra = {}) => ({
  cookie: admin.cookie,
  csrf: admin.csrf,
  headers: { Origin: process.env.CORS_ORIGIN },
  ...extra,
});

test('sheet preview: a changed source or changed web record requires review before any write', async () => {
  const idea = await makeIdea('PREVIEW-A', { rewardAmount: 50000 });
  await makeIdea('PREVIEW-B', { rewardAmount: 60000 });
  const sheet = fakeSheet([['Mã ý tưởng', 'Tiền thưởng (VND)'], ['PREVIEW-A', '80000']]);
  const admin = await login();
  const pull = body => request('/api/sync/pull-from-sheet', adminHeaders(admin, { method: 'POST', body }));
  const preview = async () => (await (await pull({ dryRun: true })).json()).summary;
  const first = await preview();
  assert.ok(first.previewId);
  sheet.rows.push(['PREVIEW-B', '90000']);
  assert.equal((await pull({ dryRun: false, previewId: first.previewId })).status, 409);
  assert.equal(await IdeaHistory.countDocuments(), 0);
  const second = await preview();
  await Idea.updateOne({ ideaCode: 'PREVIEW-B' }, { $set: { rewardAmount: 70000 }, $inc: { __v: 1 } });
  assert.equal((await pull({ dryRun: false, previewId: second.previewId })).status, 409);
  assert.equal((await Idea.findById(idea._id)).rewardAmount, 50000);
  assert.equal((await Idea.findOne({ ideaCode: 'PREVIEW-B' })).rewardAmount, 70000);
  const third = await preview();
  assert.equal((await pull({ dryRun: false, previewId: third.previewId })).status, 200);
  assert.equal((await Idea.findById(idea._id)).rewardAmount, 80000);
  assert.equal((await Idea.findById(idea._id)).__v, 1);
  assert.equal((await pull({ dryRun: false, previewId: third.previewId })).status, 409);
});

test('sheet sync: duplicate codes block pull and push before the first write', async () => {
  const { syncSheetToWebBatch, pushAllIdeasToSheet } = require('../dist/services/sheetSyncService');
  const idea = await makeIdea('DUPLICATE', { note: 'original' });
  const sheet = fakeSheet([['Mã ý tưởng', 'Ghi chú'], ['DUPLICATE', 'one'], [' DUPLICATE ', 'two']]);
  await assert.rejects(syncSheetToWebBatch({ dryRun: true }), /trùng.*2.*3/i);
  await assert.rejects(syncSheetToWebBatch(), /trùng.*2.*3/i);
  await assert.rejects(pushAllIdeasToSheet(), /trùng.*2.*3/i);
  assert.equal((await Idea.findById(idea._id)).note, 'original');
  assert.equal(sheet.calls.batchUpdate, 0);
  assert.equal(sheet.calls.append, 0);
});

test('sheet preview detects legacy changes without version increments and races while saving', async () => {
  const { applySheetRowToIdea, syncSheetToWebBatch } = require('../dist/services/sheetSyncService');
  const idea = await makeIdea('LATE-WRITE', { note: 'initial' });
  fakeSheet([['Mã ý tưởng', 'Ghi chú'], ['LATE-WRITE', 'sheet']]);
  const { previewId } = await syncSheetToWebBatch({ dryRun: true });
  await Idea.updateOne({ _id: idea._id }, { $set: { note: 'legacy edit' } });
  await assert.rejects(syncSheetToWebBatch({ previewId }), /đã thay đổi/);
  const snapshot = await Idea.findById(idea._id);
  await Idea.updateOne({ _id: idea._id }, { $set: { note: 'new edit' }, $inc: { __v: 1 } });
  const result = await applySheetRowToIdea({ ideaCode: idea.ideaCode, fields: { note: 'sheet' } }, snapshot);
  assert.equal(result.status, 'invalid');
  assert.equal((await Idea.findById(idea._id)).note, 'new edit');
  assert.equal(await IdeaHistory.countDocuments(), 0);
});

test('sheet batch reports a concurrent write separately from unchanged rows', async t => {
  const { syncSheetToWebBatch } = require('../dist/services/sheetSyncService');
  const idea = await makeIdea('RACE', { note: 'initial' });
  await makeIdea('SAME', { note: 'same' });
  fakeSheet([['Mã ý tưởng', 'Ghi chú'], ['RACE', 'sheet'], ['SAME', 'same']]);
  const { previewId } = await syncSheetToWebBatch({ dryRun: true });
  const save = Idea.findOneAndUpdate.bind(Idea);
  t.mock.method(Idea, 'findOneAndUpdate', async (...args) => {
    await Idea.updateOne({ _id: idea._id }, { $set: { note: 'web' }, $inc: { __v: 1 } });
    return save(...args);
  });
  const summary = await syncSheetToWebBatch({ previewId });
  assert.equal(summary.skippedConflict, 1);
  assert.equal(summary.unchanged, 1);
  assert.equal(summary.updated, 0);
  assert.equal(summary.warningCount, 0);
  assert.deepEqual(summary.conflictSample, ['RACE']);
  assert.equal((await Idea.findById(idea._id)).note, 'web');
  assert.equal(await IdeaHistory.countDocuments(), 0);
});

test('sheet rewards reject conflicting labels, partial lists and fractional or unsafe payouts', async () => {
  const { applySheetRowToIdea } = require('../dist/services/sheetSyncService');
  const stored = ['DA_KHEN_THUONG_20'];
  const idea = await makeIdea('BAD-PAYOUT', { rewardStatuses: stored, rewardAmount: 50000 });
  for (const fields of [
    { rewardStatuses: 'Chờ khen thưởng 50.000đ, Đã khen thưởng 50.000đ' },
    { rewardStatuses: 'Chờ khen thưởng 20%, không hợp lệ' },
    { rewardAmount: '5,5' }, { rewardAmount: 1.125 }, { rewardAmount: '9007199254740992' },
  ]) {
    const result = await applySheetRowToIdea({ ideaCode: idea.ideaCode, fields });
    assert.equal(result.status, 'unchanged');
    assert.ok(result.warnings.length);
  }
  const after = await Idea.findById(idea._id).lean();
  assert.equal(after.rewardAmount, 50000);
  assert.deepEqual(after.rewardStatuses, stored);
});

test('configured sheet dates use one order in the race CSV and sync, with ISO unaffected', async t => {
  const { applySheetRowToIdea } = require('../dist/services/sheetSyncService');
  const { parseSheetIsoDate } = require('../dist/services/raceDataService');
  const old = process.env.GSHEET_DATE_ORDER;
  t.after(() => {
    if (old === undefined) delete process.env.GSHEET_DATE_ORDER;
    else process.env.GSHEET_DATE_ORDER = old;
  });
  const idea = await makeIdea('DATE-ORDER');
  for (const [order, expected] of [['DMY', '2026-11-05'], ['MDY', '2026-05-11']]) {
    process.env.GSHEET_DATE_ORDER = order;
    assert.equal(parseSheetIsoDate('05/11/2026'), expected);
    assert.equal(parseSheetIsoDate('2026-11-05'), '2026-11-05');
    assert.equal(parseSheetIsoDate('2026-02-29'), '');
    await applySheetRowToIdea({ ideaCode: idea.ideaCode, fields: { signedDate: '05/11/2026' } });
    assert.equal((await Idea.findById(idea._id)).signedDate.toISOString().slice(0, 10), expected);
  }
});

test('bug 1: text from the public form is never sent to the sheet as a formula', async () => {
  const sheet = fakeSheet([['Mã ý tưởng', 'Họ và tên', 'Đơn vị', 'Ý tưởng']]);
  const res = await request('/api/ideas', {
    method: 'POST',
    body: { fullName: '=1+1', department: '+PX', idea: '=IMPORTXML("https://evil.example","//a")' },
  });
  assert.equal(res.status, 201);
  await waitForPushQueueIdle();
  assert.deepEqual(sheet.appends[0].slice(1), ["'=1+1", "'+PX", '\'=IMPORTXML("https://evil.example","//a")']);

  // Cập nhật dòng đã có cũng phải được vô hiệu hoá
  const created = await Idea.findOne({}).lean();
  // fakeSheet.appendSheetRows đã ghi dòng đó, không chèn thêm mã trùng.
  assert.equal(sheet.rows.length, 2);
  assert.equal(sheet.rows[1][0], created.ideaCode);
  const admin = await login('admin');
  await request(`/api/ideas/${created._id}`, adminHeaders(admin, { method: 'PUT', body: { idea: '@SUM(A1)' } }));
  await waitForPushQueueIdle();
  assert.ok(sheet.updates.some((u) => u.values[0][0] === "'@SUM(A1)"));
});

test('bug 2: batch pull does not wipe web data with blank sheet cells', async () => {
  const idea = await makeIdea('BLANK-1', {
    signedDate: new Date('2026-12-01T00:00:00.000Z'),
    fbPosted: true,
    fbPostUrl: 'https://facebook.com/1',
    note: 'ghi chú trên web',
    rewardAmount: 50000,
  });
  fakeSheet([
    ['Mã ý tưởng', 'Ngày ký duyệt', 'Đã đăng FB', 'Link bài FB', 'Ghi chú', 'Tiền thưởng (VND)'],
    ['BLANK-1', '', '', '', '*empty*', ''],
  ]);
  const admin = await login('admin');
  const res = await request('/api/sync/pull-from-sheet', adminHeaders(admin, { method: 'POST', body: { dryRun: false } }));
  assert.equal(res.status, 200);
  const after = await Idea.findById(idea._id).lean();
  assert.equal(after.signedDate.toISOString().slice(0, 10), '2026-12-01');
  assert.equal(after.fbPosted, true);
  assert.equal(after.fbPostUrl, 'https://facebook.com/1');
  assert.equal(after.note, 'ghi chú trên web');
  assert.equal(after.rewardAmount, 50000);
});

test('bug 2: Apps Script bulk sync does not send blank cells', async () => {
  const admin = await login('admin');
  const status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  const grid = [
    ['Mã ý tưởng', 'Ghi chú', 'Tiền thưởng (VND)', 'Họ và tên'],
    ['BLANK-2', '', '', 'Trần B'],
  ];
  const sent = [];
  const sheet = {
    getLastColumn: () => grid[0].length,
    getLastRow: () => grid.length,
    getRange: (row, col, numRows = 1, numCols = 1) => {
      const slice = () => grid.slice(row - 1, row - 1 + numRows).map((r) => r.slice(col - 1, col - 1 + numCols));
      return { getValues: slice, getDisplayValues: slice, setValue: () => {} };
    },
  };
  const context = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'x' }) },
    UrlFetchApp: {
      fetch: (_url, options) => {
        sent.push(JSON.parse(options.payload));
        return { getContentText: () => '{}', getResponseCode: () => 200 };
      },
    },
  };
  const fileScript = await fs.readFile(path.join(__dirname, '../scripts/googleAppsScriptTwoWaySync.gs'), 'utf8');
  for (const code of [status.appsScriptCode, fileScript]) {
    sent.length = 0;
    require('node:vm').runInNewContext(code + '\nsyncAllRows();', { ...context });
    assert.deepEqual(sent[0].rows[0].fields, { 'Họ và tên': 'Trần B' });
  }
});

test('bug 3: name, department and idea cannot be blanked from the sheet', async () => {
  const idea = await makeIdea('REQ-1');
  process.env.GSHEET_SYNC_SECRET = 'super-secret-sync-token';
  const res = await request('/api/sync/sheet-to-web', {
    method: 'POST',
    headers: { 'X-SYNC-SECRET': 'super-secret-sync-token' },
    body: { ideaCode: 'REQ-1', fields: { 'Họ và tên': '', 'Đơn vị': '  ', 'Ý tưởng': '#REF!' } },
  });
  assert.equal(res.status, 200);
  const { result } = await res.json();
  assert.equal(result.warnings.length, 3);
  const after = await Idea.findById(idea._id).lean();
  assert.equal(after.fullName, 'Nguyễn Văn A');
  assert.equal(after.department, 'PX Hoàn thiện');
  assert.equal(after.idea, 'Cải tiến bàn thao tác');
});

test('bug 4: Vietnamese and US number formats are read correctly, ambiguous ones are rejected', async () => {
  const { applySheetRowToIdea } = require('../dist/services/sheetSyncService');
  const cases = [
    ['1500000', 1500000],
    ['1.500.000', 1500000],
    ['1,500,000', 1500000],
    ['1 500 000', 1500000],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['1.500.000,50', 1500000.5],
    ['1,500,000.50', 1500000.5],
  ];
  for (const [index, [input, expected]] of cases.entries()) {
    const idea = await makeIdea('NUM-' + index);
    await applySheetRowToIdea({ ideaCode: idea.ideaCode, fields: { 'Giá trị làm lợi (VND)': input } });
    assert.equal((await Idea.findById(idea._id).lean()).benefitValue, expected, input);
  }
  for (const [index, input] of ['1.50.000', '1,5,0', '50.000 đ', '-5', '1e6'].entries()) {
    const idea = await makeIdea('BAD-' + index, { benefitValue: 7 });
    const result = await applySheetRowToIdea({ ideaCode: idea.ideaCode, fields: { 'Giá trị làm lợi (VND)': input } });
    assert.equal(result.warnings.length, 1, input);
    assert.equal((await Idea.findById(idea._id).lean()).benefitValue, 7, input);
  }
});

test('bug 5: Excel import pushes the updated ideas to the sheet', async () => {
  await makeIdea('IMP-1');
  await makeIdea('IMP-2');
  const sheet = fakeSheet([['Mã ý tưởng', 'Ghi chú'], ['IMP-1', 'cũ']]);
  const admin = await login('admin');
  const XLSX = require('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([
    { 'Mã ý tưởng': 'IMP-1', 'Ghi chú': 'mới 1' },
    { 'Mã ý tưởng': 'IMP-2', 'Ghi chú': 'mới 2' },
  ]), 'Sheet1');
  const form = new FormData();
  form.append('file', new Blob([XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })]), 'import.xlsx');
  const upload = await fetch(base + '/api/imports/preview', {
    method: 'POST',
    headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf, Origin: process.env.CORS_ORIGIN },
    body: form,
  });
  const uploaded = await upload.json();
  assert.equal(upload.status, 200, JSON.stringify(uploaded));
  const commit = await request(`/api/imports/${uploaded.importSessionId}/commit`, adminHeaders(admin, {
    method: 'POST',
    body: { mode: 'patch', selectedRowIndices: [0, 1] },
  }));
  assert.equal(commit.status, 200, await commit.clone().text());
  await waitForPushQueueIdle();

  assert.ok(sheet.updates.some((u) => u.range.endsWith('!B2') && u.values[0][0] === 'mới 1'));
  assert.equal(sheet.appends.length, 1);
  assert.deepEqual(sheet.appends[0], ['IMP-2', 'mới 2']);
});

// ---------- Giới hạn API, xác nhận kéo, chống ghi đè, xoá ý tưởng ----------

async function importNotes(admin, notes) {
  const XLSX = require('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(
    notes.map(([code, note]) => ({ 'Mã ý tưởng': code, 'Ghi chú': note }))
  ), 'Sheet1');
  const form = new FormData();
  form.append('file', new Blob([XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })]), 'import.xlsx');
  const upload = await fetch(base + '/api/imports/preview', {
    method: 'POST',
    headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf, Origin: process.env.CORS_ORIGIN },
    body: form,
  });
  const uploaded = await upload.json();
  assert.equal(upload.status, 200, JSON.stringify(uploaded));
  const commit = await request(`/api/imports/${uploaded.importSessionId}/commit`, adminHeaders(admin, {
    method: 'POST',
    body: { mode: 'patch', selectedRowIndices: notes.map((_, i) => i) },
  }));
  assert.equal(commit.status, 200, await commit.clone().text());
}

test('rate limit: push-all writes every new row in one append call and every existing row in one update call', async () => {
  const header = ['Mã ý tưởng', 'Họ và tên', 'Ghi chú', 'Trạng thái đồng bộ'];
  const sheet = fakeSheet([header]);
  for (let i = 0; i < 120; i += 1) {
    const code = 'BULK-' + String(i).padStart(3, '0');
    await makeIdea(code, { note: 'web ' + i, submissionDate: new Date(Date.UTC(2026, 0, 1) + i * 60000) });
    if (i < 40) sheet.rows.push([code, 'cũ', 'cũ', '']);
  }
  const admin = await login('admin');
  const res = await request('/api/sync/push-all-to-sheet', adminHeaders(admin, { method: 'POST' }));
  assert.equal(res.status, 200, await res.clone().text());
  const { result } = await res.json();
  assert.equal(result.updatedRows, 40);
  assert.equal(result.appendedRows, 80);
  assert.deepEqual(sheet.calls, { read: 1, batchUpdate: 1, append: 1, delete: 0 });
  assert.equal(sheet.appends.length, 80);
  assert.equal(sheet.rows.length, 121);
});

test('rate limit: a large Excel import reads the sheet once and writes in batched calls', async () => {
  const sheet = fakeSheet([['Mã ý tưởng', 'Ghi chú']]);
  const notes = [];
  for (let i = 0; i < 70; i += 1) {
    const code = 'IMPB-' + String(i).padStart(3, '0');
    await makeIdea(code);
    if (i < 35) sheet.rows.push([code, 'cũ']);
    notes.push([code, 'mới ' + i]);
  }
  const admin = await login('admin');
  await importNotes(admin, notes);
  await waitForPushQueueIdle();
  assert.deepEqual(sheet.calls, { read: 1, batchUpdate: 1, append: 1, delete: 0 });
  assert.equal(sheet.rows[1][1], 'mới 0');
  assert.equal(sheet.appends.length, 35);
});

test('rate limit: HTTP 429 from Google is retried with backoff until it succeeds', async () => {
  const idea = await makeIdea('RETRY-1');
  const sheet = fakeSheet([['Mã ý tưởng', 'Ghi chú'], ['RETRY-1', 'cũ']]);
  sheet.failNext('read', httpError(429));
  sheet.failNext('batchUpdate', httpError(429), httpError(503));
  const admin = await login('admin');
  const res = await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'mới' } }));
  assert.equal(res.status, 200);
  await waitForPushQueueIdle();
  assert.deepEqual(sheet.calls, { read: 2, batchUpdate: 3, append: 0, delete: 0 });
  assert.equal(sheet.rows[1][1], 'mới');
  assert.equal((await Idea.findById(idea._id).lean()).sheetPushPendingAt, undefined);
  const status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.equal(status.runtime.lastPushError, undefined);
});

test('rate limit: errors that are not temporary are not retried, and an append is never retried after a network error', async () => {
  const sheet = fakeSheet([['Mã ý tưởng', 'Ghi chú']]);
  const admin = await login('admin');

  sheet.failNext('read', httpError(403));
  const a = await makeIdea('NORETRY-1');
  await request(`/api/ideas/${a._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'x' } }));
  await waitForPushQueueIdle();
  assert.equal(sheet.calls.read, 1);

  // Network error on append: Google may already have written the row, so retrying could duplicate it.
  sheet.failNext('append', Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }));
  const b = await makeIdea('NORETRY-2');
  await request(`/api/ideas/${b._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'y' } }));
  await waitForPushQueueIdle();
  assert.equal(sheet.calls.append, 1);
  assert.equal(sheet.appends.length, 0);

  const status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.match(status.runtime.lastPushError, /socket hang up/);
});

test('conflict: ideas whose web changes failed to reach the sheet are skipped by pull and webhook until push-all succeeds', async () => {
  const idea = await makeIdea('CONFLICT-1', { note: 'cũ' });
  await makeIdea('CONFLICT-2', { note: 'cũ' });
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Ghi chú'],
    ['CONFLICT-1', 'cũ'],
    ['CONFLICT-2', 'sửa trên sheet'],
  ]);
  const admin = await login('admin');

  // Web edit whose push fails with a non-retryable error
  sheet.failNext('read', httpError(403));
  await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'mới trên web' } }));
  await waitForPushQueueIdle();
  assert.ok((await Idea.findById(idea._id).lean()).sheetPushPendingAt);

  let status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.equal(status.pendingPushCount, 1);

  // Batch pull: the stale sheet value must not overwrite the newer web value
  const pull = await request('/api/sync/pull-from-sheet', adminHeaders(admin, { method: 'POST', body: { dryRun: false } }));
  const { summary } = await pull.json();
  assert.equal(summary.skippedPendingPush, 1);
  assert.deepEqual(summary.pendingPushSample, ['CONFLICT-1']);
  assert.equal(summary.updated, 1);
  assert.equal((await Idea.findById(idea._id).lean()).note, 'mới trên web');
  assert.equal((await Idea.findOne({ ideaCode: 'CONFLICT-2' }).lean()).note, 'sửa trên sheet');

  // Apps Script webhook is guarded too
  process.env.GSHEET_SYNC_SECRET = 'super-secret-sync-token';
  const hook = await request('/api/sync/sheet-to-web', {
    method: 'POST',
    headers: { 'X-SYNC-SECRET': 'super-secret-sync-token' },
    body: { ideaCode: 'CONFLICT-1', fields: { 'Ghi chú': 'cũ' } },
  });
  assert.equal((await hook.json()).result.status, 'pending_push');
  assert.equal((await Idea.findById(idea._id).lean()).note, 'mới trên web');

  // Push-all succeeds -> flag cleared, sheet now has the web value
  const push = await request('/api/sync/push-all-to-sheet', adminHeaders(admin, { method: 'POST' }));
  assert.equal(push.status, 200);
  assert.equal((await Idea.findById(idea._id).lean()).sheetPushPendingAt, undefined);
  assert.equal(sheet.rows[1][1], 'mới trên web');
  status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.equal(status.pendingPushCount, 0);
});

test('conflict: a successful push clears the pending flag, and the flag never leaks to the public API', async () => {
  const idea = await makeIdea('CONFLICT-3');
  fakeSheet([['Mã ý tưởng', 'Ghi chú'], ['CONFLICT-3', '']]);
  const admin = await login('admin');
  await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'ok' } }));
  await waitForPushQueueIdle();
  assert.equal((await Idea.findById(idea._id).lean()).sheetPushPendingAt, undefined);

  await Idea.updateOne({ _id: idea._id }, { $set: { sheetPushPendingAt: new Date() } });
  const rows = await (await request('/api/ideas/public')).json();
  assert.equal(Object.hasOwn(rows[0], 'sheetPushPendingAt'), false);
});

test('delete: deleting an idea on the web deletes its row on the sheet even without sync status column', async () => {
  const idea = await makeIdea('DEL-1');
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Họ và tên'],
    ['DEL-0', 'Khác'],
    ['DEL-1', 'Nguyễn Văn A'],
    ['DEL-2', 'Trần Thị B'],
  ]);
  const admin = await login('admin');
  const res = await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'DELETE' }));
  assert.equal(res.status, 200);
  await waitForPushQueueIdle();
  assert.equal(sheet.calls.delete, 1);
  assert.deepEqual(sheet.deletedRows, [3]);
  assert.deepEqual(sheet.rows, [
    ['Mã ý tưởng', 'Họ và tên'],
    ['DEL-0', 'Khác'],
    ['DEL-2', 'Trần Thị B'],
  ]);
  assert.equal(sheet.calls.batchUpdate + sheet.calls.append, 0);
});

test('delete: deleting multiple ideas and batch row deletion preserve row 1 and remaining rows without index shift', async () => {
  const a = await makeIdea('DEL-A');
  const b = await makeIdea('DEL-B');
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Họ và tên', 'Trạng thái đồng bộ'],
    ['DEL-A', 'Người A', ''],
    ['KEEP-1', 'Người Giữ', ''],
    ['DEL-B', 'Người B', ''],
  ]);
  const admin = await login('admin');
  const [resA, resB] = await Promise.all([
    request(`/api/ideas/${a._id}`, adminHeaders(admin, { method: 'DELETE' })),
    request(`/api/ideas/${b._id}`, adminHeaders(admin, { method: 'DELETE' })),
  ]);
  assert.equal(resA.status, 200);
  assert.equal(resB.status, 200);
  await waitForPushQueueIdle();
  assert.deepEqual(sheet.rows, [
    ['Mã ý tưởng', 'Họ và tên', 'Trạng thái đồng bộ'],
    ['KEEP-1', 'Người Giữ', ''],
  ]);

  // Direct batch deletion: deduplicates, ignores row <= 1, deletes in descending order
  const batchSheet = fakeSheet([
    ['Mã ý tưởng', 'Họ và tên'],
    ['ROW-2', 'A'],
    ['ROW-3', 'B'],
    ['ROW-4', 'C'],
  ]);
  assert.equal(await deleteSheetRows(async () => [0, 1, 2, 4, 2]), 2);
  assert.deepEqual(batchSheet.deletedRows, [4, 2]);
  assert.deepEqual(batchSheet.rows, [
    ['Mã ý tưởng', 'Họ và tên'],
    ['ROW-3', 'B'],
  ]);
});

test('delete: deleting an idea absent from the sheet makes no write or delete calls', async () => {
  const idea = await makeIdea('DEL-MISSING');
  const sheet = fakeSheet([['Mã ý tưởng', 'Họ và tên'], ['OTHER-1', 'Nguyễn Văn A']]);
  const admin = await login('admin');
  const res = await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'DELETE' }));
  assert.equal(res.status, 200);
  await waitForPushQueueIdle();
  assert.equal(sheet.calls.batchUpdate + sheet.calls.append + sheet.calls.delete, 0);
  const status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.equal(status.runtime.lastPushError, undefined);
});

test('formula protection: array-formula columns in row 1 (like Phân loại lao động) are never overwritten or non-null on append', async () => {
  await makeIdea('FM-1', { laborType: 'Lao động trực tiếp', note: 'cập nhật 1' });
  await makeIdea('FM-2', { laborType: 'Lao động gián tiếp', note: 'mới 2' });
  const sheet = fakeSheet(
    [
      ['Mã ý tưởng', 'Ghi chú', 'Phân loại lao động'],
      ['FM-1', 'cũ', 'Lao động trực tiếp'],
    ],
    ['Mã ý tưởng', 'Ghi chú', '=VSTACK("Phân loại lao động", ARRAYFORMULA(A2:A))']
  );

  const admin = await login('admin');
  const pushRes = await request('/api/sync/push-all-to-sheet', adminHeaders(admin, { method: 'POST' }));
  assert.equal(pushRes.status, 200);

  // Column C (Phân loại lao động) has array formula in header -> skipped in batchUpdate for FM-1
  assert.equal(sheet.updates.some((u) => u.range.includes('!C')), false);
  assert.ok(sheet.updates.some((u) => u.range === "'Trang tính1'!B2" && u.values[0][0] === 'cập nhật 1'));

  // Appended row FM-2 puts null (never overwriting ARRAYFORMULA expansion) in column C
  assert.equal(sheet.appends.length, 1);
  assert.equal(sheet.appends[0][0], 'FM-2');
  assert.equal(sheet.appends[0][1], 'mới 2');
  assert.equal(sheet.appends[0][2], null);
});

// ---------- Xoá dòng an toàn, lệnh xoá bền vững, cột công thức, webhook ----------

const pendingDeletes = () => mongoose.connection.collection('sheetpendingdeletes');

test('delete: row numbers are re-read right before deleting, so a row inserted on the sheet meanwhile never causes a wrong delete', async () => {
  const blocker = await makeIdea('STALE-BLOCK', { note: 'cũ' });
  const fresh = await makeIdea('STALE-NEW');
  const gone = await makeIdea('STALE-DEL');
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Ghi chú'],
    ['STALE-A', 'giữ lại'],
    ['STALE-DEL', 'bị xoá trên web'],
    ['STALE-BLOCK', 'cũ'],
  ]);
  const admin = await login('admin');

  // Hold the first sync so the next push and the delete land in the same sync
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  sheet.hooks.read = async () => { delete sheet.hooks.read; await gate; };
  await request(`/api/ideas/${blocker._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'mới' } }));
  await request(`/api/ideas/${fresh._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'dòng mới' } }));
  await request(`/api/ideas/${gone._id}`, adminHeaders(admin, { method: 'DELETE' }));
  // While the server appends the new row, someone inserts a row at the top of the sheet
  sheet.hooks.append = (s) => { delete s.hooks.append; s.rows.splice(1, 0, ['STALE-INSERTED', 'chèn tay']); };
  release();
  await waitForPushQueueIdle();

  assert.deepEqual(sheet.rows.map((r) => r[0]), ['Mã ý tưởng', 'STALE-INSERTED', 'STALE-A', 'STALE-BLOCK', 'STALE-NEW']);
});

test('delete: when Google answers 429, row numbers are re-read before the retry instead of reusing stale ones', async () => {
  const idea = await makeIdea('RETRYDEL-B');
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Ghi chú'],
    ['RETRYDEL-A', 'a'],
    ['RETRYDEL-B', 'bị xoá trên web'],
    ['RETRYDEL-C', 'c'],
    ['RETRYDEL-D', 'd'],
  ]);
  sheet.failNext('delete', httpError(429));
  // Someone sorts the sheet Z -> A between the rejected attempt and the retry
  sheet.hooks.delete = (s) => {
    delete s.hooks.delete;
    const body = s.rows.slice(1).sort((a, b) => b[0].localeCompare(a[0]));
    s.rows.splice(1, s.rows.length - 1, ...body);
  };
  const admin = await login('admin');
  await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'DELETE' }));
  await waitForPushQueueIdle();
  assert.deepEqual(sheet.rows.map((r) => r[0]), ['Mã ý tưởng', 'RETRYDEL-D', 'RETRYDEL-C', 'RETRYDEL-A']);
});

test('delete: a failed row deletion is stored in the database and retried by the next sync', async () => {
  const gone = await makeIdea('PERSIST-DEL');
  const other = await makeIdea('PERSIST-OTHER', { note: 'cũ' });
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Ghi chú'],
    ['PERSIST-DEL', 'x'],
    ['PERSIST-OTHER', 'cũ'],
  ]);
  const admin = await login('admin');

  sheet.failNext('read', httpError(403));
  await request(`/api/ideas/${gone._id}`, adminHeaders(admin, { method: 'DELETE' }));
  await waitForPushQueueIdle();
  assert.equal(sheet.calls.delete, 0);
  assert.equal(await pendingDeletes().countDocuments({ ideaCode: 'PERSIST-DEL' }), 1);
  let status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.equal(status.pendingDeleteCount, 1);

  // Any later web change triggers a sync, which also finishes the pending deletion
  await request(`/api/ideas/${other._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'mới' } }));
  await waitForPushQueueIdle();
  assert.deepEqual(sheet.rows, [['Mã ý tưởng', 'Ghi chú'], ['PERSIST-OTHER', 'mới']]);
  status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.equal(status.pendingDeleteCount, 0);
  assert.equal(status.runtime.lastPushError, undefined);
});

test('delete: push-all removes rows of ideas deleted before a server restart, and a failing delete does not block other pushes', async () => {
  await makeIdea('RESTART-KEEP', { note: 'web' });
  const sheet = fakeSheet([
    ['Mã ý tưởng', 'Ghi chú'],
    ['RESTART-DEL', 'x'],
    ['RESTART-KEEP', 'cũ'],
  ]);
  // Left in the database by an earlier server process that never got to delete the row
  await pendingDeletes().insertOne({ ideaCode: 'RESTART-DEL', createdAt: new Date() });
  const admin = await login('admin');
  const res = await request('/api/sync/push-all-to-sheet', adminHeaders(admin, { method: 'POST' }));
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal((await res.json()).result.deletedRows, 1);
  assert.deepEqual(sheet.rows, [['Mã ý tưởng', 'Ghi chú'], ['RESTART-KEEP', 'web']]);
  assert.equal(await pendingDeletes().countDocuments(), 0);

  // A delete that keeps failing must not stop normal edits from reaching the sheet
  await pendingDeletes().insertOne({ ideaCode: 'RESTART-KEEP-GONE', createdAt: new Date() });
  sheet.rows.push(['RESTART-KEEP-GONE', 'y']);
  sheet.failNext('delete', httpError(403));
  const keep = await Idea.findOne({ ideaCode: 'RESTART-KEEP' });
  await request(`/api/ideas/${keep._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'sửa tiếp' } }));
  await waitForPushQueueIdle();
  assert.equal(sheet.rows[1][1], 'sửa tiếp');
  assert.equal((await Idea.findById(keep._id).lean()).sheetPushPendingAt, undefined);
  assert.equal(await pendingDeletes().countDocuments({ ideaCode: 'RESTART-KEEP-GONE' }), 1);
});

test('delete: the tab id is looked up on every delete, so renaming tabs never deletes rows in the wrong tab', async () => {
  const axios = require('axios');
  const { generateKeyPairSync } = require('node:crypto');
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const envKeys = ['GSHEET_SYNC_SPREADSHEET_ID', 'GSHEET_SYNC_SHEET_NAME', 'GSHEET_SERVICE_ACCOUNT_EMAIL', 'GSHEET_SERVICE_ACCOUNT_PRIVATE_KEY'];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));
  const savedAxios = { get: axios.get, post: axios.post };
  let tabs = [{ properties: { sheetId: 111, title: 'Data' } }];
  const deletedInTab = [];
  axios.get = async (url) => {
    if (url.includes('fields=sheets')) return { data: { sheets: tabs } };
    throw new Error('unexpected GET ' + url);
  };
  axios.post = async (url, body) => {
    if (url.startsWith('https://oauth2.googleapis.com/token')) return { data: { access_token: 'test-token', expires_in: 3600 } };
    if (url.endsWith(':batchUpdate')) {
      deletedInTab.push(body.requests.map((r) => r.deleteDimension.range.sheetId));
      return { data: {} };
    }
    throw new Error('unexpected POST ' + url);
  };
  Object.assign(process.env, {
    GSHEET_SYNC_SPREADSHEET_ID: 'spreadsheet-for-test',
    GSHEET_SYNC_SHEET_NAME: 'Data',
    GSHEET_SERVICE_ACCOUNT_EMAIL: 'sa@test.iam.gserviceaccount.com',
    GSHEET_SERVICE_ACCOUNT_PRIVATE_KEY: privateKey,
  });
  try {
    await deleteSheetRows(async () => [5]);
    // Admin renames the old tab and creates a new "Data" tab, without restarting the server
    tabs = [{ properties: { sheetId: 111, title: 'Data_old' } }, { properties: { sheetId: 222, title: 'Data' } }];
    await deleteSheetRows(async () => [5]);
    assert.deepEqual(deletedInTab, [[111], [222]]);
  } finally {
    Object.assign(axios, savedAxios);
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  }
});

test('formula protection: if row-1 formulas cannot be read, nothing is written to the sheet', async () => {
  const idea = await makeIdea('FMERR-1', { note: 'cũ' });
  const sheet = fakeSheet(
    [['Mã ý tưởng', 'Ghi chú', 'Phân loại lao động'], ['FMERR-1', 'cũ', 'Lao động trực tiếp']],
    ['Mã ý tưởng', 'Ghi chú', '=VSTACK("Phân loại lao động", ARRAYFORMULA(A2:A))']
  );
  sheet.failNext('formulas', httpError(403));
  const admin = await login('admin');
  await request(`/api/ideas/${idea._id}`, adminHeaders(admin, { method: 'PUT', body: { note: 'mới' } }));
  await waitForPushQueueIdle();
  assert.equal(sheet.calls.batchUpdate + sheet.calls.append, 0);
  assert.ok((await Idea.findById(idea._id).lean()).sheetPushPendingAt);
  const status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  assert.match(status.runtime.lastPushError, /403/);
});

test('webhook: requests with a wrong secret count against the rate limit too', async t => {
  // Keep every request in the same fixed minute even across a wall-clock boundary.
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  process.env.GSHEET_SYNC_SECRET = 'super-secret-sync-token';
  const max = Number(process.env.GSHEET_SYNC_RATE_LIMIT_PER_MINUTE || 120);
  let last;
  for (let i = 0; i <= max; i += 1) {
    last = await request('/api/sync/sheet-to-web', {
      method: 'POST',
      headers: { 'X-SYNC-SECRET': 'wrong-' + i },
      body: { ideaCode: 'X', fields: {} },
    });
  }
  assert.equal(last.status, 429);
});

test('QĐ-CT: dates shown as 6-Jan-2026 are accepted, and fillIfEmpty never overwrites a date the web already has', async () => {
  process.env.GSHEET_SYNC_SECRET = 'super-secret-sync-token';
  const hasDate = await makeIdea('QD-HAS', { signedDate: new Date('2026-01-05T00:00:00.000Z') });
  const noDate = await makeIdea('QD-NONE');
  const badDate = await makeIdea('QD-BAD');
  const res = await request('/api/sync/sheet-to-web', {
    method: 'POST',
    headers: { 'X-SYNC-SECRET': 'super-secret-sync-token' },
    body: {
      rows: [
        { ideaCode: 'QD-HAS', fields: { 'Ngày đăng FB': '6-Jan-2026' }, fillIfEmpty: { 'Ngày ký duyệt': '2026-12-12' } },
        { ideaCode: 'QD-NONE', fields: {}, fillIfEmpty: { 'Ngày ký duyệt': '2026-12-12' } },
        { ideaCode: 'QD-BAD', fields: { 'Ngày đăng FB': '31-Feb-2026' } },
      ],
    },
  });
  assert.equal(res.status, 200);
  const { results } = await res.json();
  assert.deepEqual(results.map((r) => r.warnings.length), [0, 0, 1]);

  const has = await Idea.findById(hasDate._id).lean();
  assert.equal(has.signedDate.toISOString().slice(0, 10), '2026-01-05');
  assert.equal(has.fbPostedDate.toISOString().slice(0, 10), '2026-01-06');
  assert.equal((await Idea.findById(noDate._id).lean()).signedDate.toISOString().slice(0, 10), '2026-12-12');
  assert.equal((await Idea.findById(badDate._id).lean()).fbPostedDate, undefined);
});

// ---------- Apps Script chạy trong node:vm với Google Sheet giả ----------

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const vnDate = (ymd) => new Date(ymd + 'T00:00:00+07:00');
const vnParts = (d) => new Date(d.getTime() + 7 * 3600 * 1000);

/** One tab of a fake spreadsheet. Date cells display like Google Sheets' d-mmm-yyyy format. */
function fakeTab(name, grid) {
  const display = (v) => {
    if (v instanceof Date) {
      const p = vnParts(v);
      return `${p.getUTCDate()}-${MONTH_ABBR[p.getUTCMonth()]}-${p.getUTCFullYear()}`;
    }
    return String(v ?? '');
  };
  const tab = {
    grid,
    notes: {},
    writes: [],
    reads: 0,
    getName: () => name,
    getLastColumn: () => grid[0].length,
    getLastRow: () => grid.length,
    getRange: (row, col, numRows = 1, numCols = 1) => {
      const cells = () => {
        tab.reads += 1;
        return grid.slice(row - 1, row - 1 + numRows).map((r) => {
          const out = [];
          for (let c = col; c < col + numCols; c += 1) out.push(r[c - 1] ?? '');
          return out;
        });
      };
      return {
        getValues: cells,
        getDisplayValues: () => cells().map((r) => r.map(display)),
        getValue: () => cells()[0][0],
        getDisplayValue: () => display(cells()[0][0]),
        setValue: (v) => { tab.writes.push({ row, col, v }); grid[row - 1][col - 1] = v; },
        getNote: () => tab.notes[`${row}:${col}`] || '',
        setNote: (n) => { tab.notes[`${row}:${col}`] = n; },
      };
    },
  };
  return tab;
}

async function appsScriptVariants() {
  const admin = await login('admin');
  const status = await (await request('/api/sync/status', { cookie: admin.cookie })).json();
  const fileScript = await fs.readFile(path.join(__dirname, '../scripts/googleAppsScriptTwoWaySync.gs'), 'utf8');
  return [['template', status.appsScriptCode], ['file', fileScript]];
}

/** Runs onEditSync for an edit of the given block. respond(payload) builds the web's JSON answer. */
function runOnEdit(code, tab, { row, col, numRows = 1, numCols = 1 }, respond = () => ({})) {
  const sent = [];
  const context = {
    SpreadsheetApp: {
      getActive: () => ({ getSpreadsheetTimeZone: () => 'Asia/Ho_Chi_Minh' }),
      getActiveSpreadsheet: () => ({ getSheetByName: () => tab, getSpreadsheetTimeZone: () => 'Asia/Ho_Chi_Minh' }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'x' }) },
    Utilities: {
      formatDate: (d, _tz, fmt) => {
        assert.equal(fmt, 'yyyy-MM-dd');
        return vnParts(d).toISOString().slice(0, 10);
      },
    },
    UrlFetchApp: {
      fetch: (_url, options) => {
        const payload = JSON.parse(options.payload);
        sent.push(payload);
        const body = respond(payload);
        return { getContentText: () => JSON.stringify(body), getResponseCode: () => 200 };
      },
    },
    __event: {
      range: {
        getSheet: () => tab,
        getRow: () => row,
        getNumRows: () => numRows,
        getColumn: () => col,
        getNumColumns: () => numCols,
      },
      user: { getEmail: () => 'staff@example.test' },
    },
  };
  require('node:vm').runInNewContext(code + '\nonEditSync(__event);', context);
  return sent;
}

// Một cột đã được chèn thêm ở đầu: các cột không còn ở vị trí B, L, Q, U, V
const QDCT_HEADER = ['Cột chèn thêm', 'STT', 'Mã ý tưởng', 'Họ và tên', 'Tình trạng', 'Tình trạng đăng bài', 'Ngày Ký thưởng', 'Ngày Đăng bài'];
const todayVn = () => vnParts(new Date()).toISOString().slice(0, 10);

test('QĐ-CT Apps Script: columns are found by header name, and editing the sign-date column sends its real date', async () => {
  for (const [label, code] of await appsScriptVariants()) {
    const tab = fakeTab('QĐ-CT', [QDCT_HEADER, ['', '1', 'QD-1', 'A', 'Đã ký', 'Chưa đăng', vnDate('2026-01-05'), '']]);
    const sent = runOnEdit(code, tab, { row: 2, col: 7 });
    assert.deepEqual(sent[0].rows, [{ ideaCode: 'QD-1', fields: { 'Ngày ký duyệt': '2026-01-05' } }], label);
  }
});

test('QĐ-CT Apps Script: pasting over the status columns keeps real dates; today is only a fallback for an empty web date', async () => {
  for (const [label, code] of await appsScriptVariants()) {
    const tab = fakeTab('QĐ-CT', [
      QDCT_HEADER,
      ['', '1', 'QD-1', 'A', 'Đã ký', 'Đã đăng', vnDate('2026-01-05'), vnDate('2026-01-06')],
      ['', '2', 'QD-2', 'B', 'Đã ký', 'Đã đăng', '', ''],
    ]);
    // A paste covering "Họ và tên", "Tình trạng" and "Tình trạng đăng bài" but not the date columns
    const sent = runOnEdit(code, tab, { row: 2, col: 4, numRows: 2, numCols: 3 });
    assert.deepEqual(sent[0].rows, [
      { ideaCode: 'QD-1', fields: { 'Ngày ký duyệt': '2026-01-05', 'Đã đăng FB': 'Đã đăng', 'Ngày đăng FB': '2026-01-06' } },
      { ideaCode: 'QD-2', fields: { 'Đã đăng FB': 'Đã đăng' }, fillIfEmpty: { 'Ngày ký duyệt': todayVn(), 'Ngày đăng FB': todayVn() } },
    ], label);
    assert.ok(tab.reads <= 3, `${label}: ${tab.reads} reads`);
  }
});

test('QĐ-CT Apps Script: results go to a "Trạng thái đồng bộ" column if there is one, otherwise failures become a note that never replaces a user note', async () => {
  const respond = (payload) => ({
    results: payload.rows.map((r) => (r.ideaCode === 'QD-2'
      ? { ideaCode: r.ideaCode, status: 'updated', warnings: [], message: '✓ Đã đồng bộ (1 trường)' }
      : { ideaCode: r.ideaCode, status: 'not_found', warnings: [], message: `Không tìm thấy ý tưởng mã ${r.ideaCode} trên Web` })),
  });
  for (const [label, code] of await appsScriptVariants()) {
    const rows = () => [
      ['', '1', 'QD-1', 'A', '', '', vnDate('2026-01-05'), ''],
      ['', '2', 'QD-2', 'B', '', '', vnDate('2026-01-05'), ''],
      ['', '3', 'QD-3', 'C', '', '', vnDate('2026-01-05'), ''],
    ];
    const tab = fakeTab('QĐ-CT', [QDCT_HEADER, ...rows()]);
    tab.notes['3:3'] = '[Đồng bộ Web] lỗi lần trước';
    tab.notes['4:3'] = 'ghi chú của người dùng';
    runOnEdit(code, tab, { row: 2, col: 7, numRows: 3 }, respond);
    assert.match(tab.notes['2:3'], /^\[Đồng bộ Web\] Không tìm thấy ý tưởng mã QD-1/, label);
    assert.equal(tab.notes['3:3'], '', label);
    assert.equal(tab.notes['4:3'], 'ghi chú của người dùng', label);

    const withStatus = fakeTab('QĐ-CT', [[...QDCT_HEADER, 'Trạng thái đồng bộ'], ...rows().map((r) => [...r, ''])]);
    runOnEdit(code, withStatus, { row: 2, col: 7, numRows: 3 }, respond);
    assert.deepEqual(withStatus.grid.slice(1).map((r) => r[8]), [
      'Không tìm thấy ý tưởng mã QD-1 trên Web',
      '✓ Đã đồng bộ (1 trường)',
      'Không tìm thấy ý tưởng mã QD-3 trên Web',
    ], label);
    assert.deepEqual(withStatus.notes, {}, label);
  }
});

test('QĐ-CT Apps Script: a missing header column stops the sync with a clear error instead of reading the wrong column', async () => {
  for (const [label, code] of await appsScriptVariants()) {
    const header = QDCT_HEADER.map((h) => (h === 'Ngày Đăng bài' ? 'Ngày đăng (đổi tên)' : h));
    const tab = fakeTab('QĐ-CT', [header, ['', '1', 'QD-1', 'A', 'Đã ký', '', vnDate('2026-01-05'), '']]);
    let sent = [];
    assert.throws(() => { sent = runOnEdit(code, tab, { row: 2, col: 7 }); }, /Ngày Đăng bài/, label);
    assert.equal(sent.length, 0, label);
  }
});

test('Data tab Apps Script: a large paste is read in one block and sent in chunks of 50 rows', async () => {
  for (const [label, code] of await appsScriptVariants()) {
    const grid = [['Mã ý tưởng', 'Họ và tên', 'Ghi chú', 'Trạng thái đồng bộ']];
    for (let i = 0; i < 60; i += 1) grid.push(['PASTE-' + i, 'Người ' + i, 'ghi chú ' + i, '']);
    const tab = fakeTab('Data', grid);
    const sent = runOnEdit(code, tab, { row: 2, col: 2, numRows: 60, numCols: 2 }, (payload) => ({
      results: payload.rows.map((r) => ({ ideaCode: r.ideaCode, status: 'unchanged', warnings: [], message: 'Không có thay đổi' })),
    }));
    assert.deepEqual(sent.map((p) => p.rows.length), [50, 10], label);
    assert.deepEqual(sent[0].rows[0], { ideaCode: 'PASTE-0', fields: { 'Họ và tên': 'Người 0', 'Ghi chú': 'ghi chú 0' } }, label);
    assert.ok(tab.reads <= 3, `${label}: ${tab.reads} reads`);
    assert.equal(tab.grid[60][3], 'Không có thay đổi', label);
  }
});
