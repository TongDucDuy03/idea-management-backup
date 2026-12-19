const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const XLSX = require('xlsx');
const { previewImport, commitImport } = require('../dist/controllers/importController');
const Idea = require('../dist/models/Idea').default;
const ImportSession = require('../dist/models/ImportSession').default;
const IdeaHistory = require('../dist/models/IdeaHistory').default;

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

async function invoke(handler, input) {
  const res = {
    code: 200,
    status(n) { this.code = n; return this; },
    json(data) { this.data = data; },
  };
  await handler({ user: { username: 'test', role: 'admin', userId: String(new mongoose.Types.ObjectId()) }, ...input }, res);
  assert.equal(res.code, 200, res.data?.message);
  return res.data;
}

async function preview(rows) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Import');
  const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
  const { importSessionId } = await invoke(previewImport, { file: { buffer, originalname: 'test.xlsx' } });
  return ImportSession.findById(importSessionId).lean();
}

async function commit(session, mode = 'patch') {
  return invoke(commitImport, {
    params: { id: session._id },
    body: { selectedRowIndices: session.rows.map((_, i) => i), mode },
  });
}

const seed = (ideaCode, extra) => Idea.create({ ideaCode, department: 'QA', idea: 'Test', ...extra });

test('legacy Vietnamese money and approval time round-trip without changing submission time or writing history', async () => {
  const idea = await seed('ROUND', {
    submissionDate: new Date('2026-12-10T20:30:00Z'),
    rewardApprovalDate: new Date('2026-12-11T07:30:00.123Z'),
    expectedCompletionDate: new Date('2026-12-16T17:00:00Z'),
    rewardAmount: 50000, benefitValue: 5000000,
  });
  const session = await preview([{
    'Mã ý tưởng': 'ROUND', 'Ngày gửi': '11/12/2026', 'Ngày duyệt khen thưởng': '14:30:00 11/12/2026',
    'Hạn dự kiến hoàn thành': '17/12/2026', 'Tiền thưởng (VND)': '50.000', 'Giá trị làm lợi (VND)': '5.000.000',
  }]);
  assert.equal(session.rows[0].status, 'OK');
  assert.equal(session.rows[0].selected, true);
  assert.deepEqual(session.rows[0].payload || {}, {});
  await commit(session, 'overwrite');
  assert.deepEqual(await Idea.findById(idea._id).lean(), idea.toObject());
  assert.equal(await IdeaHistory.countDocuments({ ideaId: idea._id }), 0);
});

test('rejects negative/fractional rewards, invalid slash grouping and duplicate codes before commit', async () => {
  const values = [-1000, 5.5, '1,2,3', '123abc', '5,50', '9007199254740992', 50000, 80000];
  const rows = values.map((v, i) => ({ 'Mã ý tưởng': 'INVALID-' + Math.min(i, 6), 'Tiền thưởng (VND)': v }));
  await Promise.all(rows.slice(0, 7).map(row => seed(row['Mã ý tưởng'])));
  const session = await preview(rows);
  for (const row of session.rows) assert.equal(row.status, 'ERROR', row.ideaCode);
  assert.match(session.rows[6].messages.join(' '), /trùng/i);
  assert.match(session.rows[7].messages.join(' '), /trùng/i);
});

test('writes only changed values, preserves zero, parses local timestamp and never changes submission date', async () => {
  const idea = await seed('EDIT', { rewardAmount: 50000, submissionDate: new Date(), fbPosted: true });
  const session = await preview([{
    'Mã ý tưởng': 'EDIT', 'Ngày gửi': '01/01/2000', 'Tiền thưởng (VND)': 0,
    'Ngày duyệt khen thưởng': '14:30:00 11/12/2026', 'Đã đăng FB': '',
  }]);
  assert.equal(session.rows[0].status, 'WARNING');
  await commit(session);
  const changed = await Idea.findById(idea._id).lean();
  assert.equal(changed.rewardAmount, 0);
  assert.equal(changed.fbPosted, true);
  assert.equal(changed.rewardApprovalDate.toISOString(), '2026-12-11T07:30:00.000Z');
  assert.deepEqual(changed.submissionDate, idea.submissionDate);
  assert.equal(changed.__v, 1);
});

test('an old preview cannot overwrite later changes even in patch mode', async () => {
  const idea = await seed('STALE', { rewardAmount: 50000 });
  const old = await preview([{ 'Mã ý tưởng': 'STALE', 'Tiền thưởng (VND)': 50000 }]);
  const pending = await preview([{ 'Mã ý tưởng': 'STALE', 'Tiền thưởng (VND)': 70000 }]);
  await Idea.updateOne({ _id: idea._id }, { $set: { rewardAmount: 90000 }, $inc: { __v: 1 } });
  await commit(old);
  const result = await commit(pending);
  assert.equal(result.summary.error, 1);
  assert.equal((await Idea.findById(idea._id)).rewardAmount, 90000);
});

test('simultaneous competing imports cannot both win', async () => {
  await seed('RACE', { rewardAmount: 50000 });
  const sessions = await Promise.all([80000, 90000].map(amount =>
    preview([{ 'Mã ý tưởng': 'RACE', 'Tiền thưởng (VND)': amount }])
  ));
  const results = await Promise.all(sessions.map(session => commit(session)));
  assert.equal(results.reduce((n, r) => n + r.summary.success, 0), 1);
  assert.equal(results.reduce((n, r) => n + r.summary.error, 0), 1);
});

test('changing only an Excel note preserves the exact original multiline text', async () => {
  const text = '  Đề xuất\n\nGiải pháp: làm thử\n';
  const idea = await seed('TEXT', { idea: text });
  const session = await preview([{ 'Mã ý tưởng': 'TEXT', 'Ý tưởng': text, 'Ghi chú': 'Đã xem' }]);
  await commit(session, 'overwrite');
  const after = await Idea.findById(idea._id).lean();
  assert.equal(after.note, 'Đã xem');
  assert.equal(after.idea, text);
  assert.deepEqual(session.rows[0].payload, { note: 'Đã xem' });
});
