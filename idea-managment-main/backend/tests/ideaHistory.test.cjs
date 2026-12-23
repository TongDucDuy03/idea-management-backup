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
require('nodemailer').createTransport = () => ({ sendMail: async () => {} });

let mongo, server, base, uploadDir, User, Session, Idea, IdeaHistory, A3Report, RateBucket;
const password = 'Strong-test-password!';

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'idea-history-'));
  process.env.UPLOAD_DIR = uploadDir;
  User = require('../dist/models/User').default;
  Session = require('../dist/models/Session').default;
  Idea = require('../dist/models/Idea').default;
  IdeaHistory = require('../dist/models/IdeaHistory').default;
  A3Report = require('../dist/models/A3Report').default;
  RateBucket = require('../dist/models/RateBucket').default;
  await Promise.all([
    User.init(),
    Session.init(),
    Idea.init(),
    IdeaHistory.init(),
    A3Report.init(),
    RateBucket.init(),
  ]);
  const app = require('../dist/app').default;
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = 'http://127.0.0.1:' + server.address().port;
}, { timeout: 180000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (uploadDir) {
    await fs.rm(uploadDir, { recursive: true, force: true }).catch(() => {});
  }
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Idea.deleteMany({}),
    IdeaHistory.deleteMany({}),
    A3Report.deleteMany({}),
    RateBucket.deleteMany({}),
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

test('tracks create, update (skipping no-op saves), payment toggle, A3 updates and delete with sanitized snapshot', async () => {
  const admin = await login('admin');

  // 1. Public submit creates initial history entry
  const submitRes = await request('/api/ideas', {
    method: 'POST',
    body: {
      fullName: 'Nguyễn Văn A',
      department: 'Phân xưởng Đúc 1',
      idea: 'Cải tiến khuôn rót',
      solution: 'Tốn thời gian tháo lắp',
      benefit: 'Lắp chốt định vị nhanh',
    },
  });
  assert.equal(submitRes.status, 201);
  const { ideaCode } = await submitRes.json();
  const created = await Idea.findOne({ ideaCode }).lean();
  assert.ok(created);

  // Attach a legacy base64 image directly in DB to verify delete snapshot strips it
  await Idea.collection.updateOne(
    { _id: created._id },
    { $set: { beforeImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' } }
  );

  // 2. Admin edits status, rewardAmount, note, rewardStatuses
  const editRes = await request(`/api/ideas/${created._id}`, {
    ...admin,
    method: 'PUT',
    body: {
      status: 'TRIEN_KHAI',
      rewardAmount: 500000,
      note: 'Đã duyệt triển khai',
      rewardStatuses: ['DA_KHEN_THUONG_50K', 'CHO_KHEN_THUONG_20'],
    },
  });
  assert.equal(editRes.status, 200);
  const edited = await editRes.json();
  assert.equal(edited.updatedBy, 'admin');
  assert.ok(edited.updatedAt);

  // 3. No-op save (same values, reversed rewardStatuses order) must NOT create a junk history entry
  const noopRes = await request(`/api/ideas/${created._id}`, {
    ...admin,
    method: 'PUT',
    body: {
      status: 'TRIEN_KHAI',
      rewardAmount: 500000,
      note: '  Đã duyệt triển khai  ',
      rewardStatuses: ['CHO_KHEN_THUONG_20', 'DA_KHEN_THUONG_50K'],
    },
  });
  assert.equal(noopRes.status, 200);

  // 4. Payment toggle records payment_update; repeating same value skips
  const payRes1 = await request(`/api/ideas/${created._id}/payment`, {
    ...admin,
    method: 'PATCH',
    body: { isPaid: true },
  });
  assert.equal(payRes1.status, 200);
  const payRes2 = await request(`/api/ideas/${created._id}/payment`, {
    ...admin,
    method: 'PATCH',
    body: { isPaid: true },
  });
  assert.equal(payRes2.status, 200);

  // 5. A3 report create + update records a3_update on the same idea timeline
  const a3CreateRes = await request('/api/a3-reports', {
    ...admin,
    method: 'POST',
    body: {
      ideaId: String(created._id),
      ideaCode,
      fullName: 'Nguyễn Văn A',
      department: 'Phân xưởng Đúc 1',
      topicTitle: 'Đề tài khuôn rót',
      submissionDate: new Date().toISOString(),
      problemDescription: 'Mất 15 phút mỗi ca',
      currentSituation: 'Tháo lắp thủ công',
      rootCause: 'Thiếu chốt định vị',
      targetSituation: 'Giảm xuống 3 phút',
      solution: 'Lắp chốt định vị nhanh',
      implementationPlan: 'Gia công và lắp thử',
      resources: 'Xưởng cơ khí nội bộ',
      timeline: '2 tuần',
      responsiblePerson: 'Tổ trưởng đúc',
      expectedResult: 'Tiết kiệm 12 phút/ca',
      actualResult: 'Tiết kiệm 12 phút/ca',
      benefit: 'Tăng năng suất 5%',
      cost: '200.000đ',
      risk: 'Không có',
      followUpAction: 'Theo dõi 1 tháng',
      lessonsLearned: 'Chuẩn hóa thao tác',
      scalingOpportunity: 'Áp dụng cho PX Đúc 2',
    },
  });
  assert.equal(a3CreateRes.status, 201);
  const a3Doc = await a3CreateRes.json();

  const a3UpdateRes = await request(`/api/a3-reports/${a3Doc._id}`, {
    ...admin,
    method: 'PUT',
    body: { topicTitle: 'Đề tài khuôn rót v2' },
  });
  assert.equal(a3UpdateRes.status, 200);

  // Verify history before delete: create + update + payment_update + a3 create + a3 update = 5
  const histRes = await request(`/api/ideas/${created._id}/history`, admin);
  assert.equal(histRes.status, 200);
  assert.equal(histRes.headers.get('cache-control'), 'no-store');
  const histData = await histRes.json();
  assert.equal(histData.total, 5);
  assert.deepEqual(
    histData.items.map((i) => i.action),
    ['a3_update', 'a3_update', 'payment_update', 'update', 'create']
  );

  const editEntry = histData.items.find((i) => i.action === 'update');
  assert.equal(editEntry.actor.username, 'admin');
  assert.deepEqual(
    editEntry.changes.map((c) => c.field).sort(),
    ['note', 'rewardAmount', 'rewardStatuses', 'status']
  );

  // 6. Public endpoint never exposes updatedBy
  const publicRes = await request('/api/ideas/public');
  assert.equal(publicRes.status, 200);
  const publicRows = await publicRes.json();
  assert.equal(Object.hasOwn(publicRows[0], 'updatedBy'), false);
  assert.equal(Object.hasOwn(publicRows[0], 'updatedAt'), false);

  // 7. Delete preserves history and strips base64 from snapshot
  const delRes = await request(`/api/ideas/${created._id}`, { ...admin, method: 'DELETE' });
  assert.equal(delRes.status, 200);

  const recentRes = await request(`/api/ideas/history/recent?action=delete&ideaCode=${ideaCode}`, admin);
  assert.equal(recentRes.status, 200);
  const recentData = await recentRes.json();
  assert.equal(recentData.total, 1);
  assert.equal(recentData.items[0].action, 'delete');
  assert.equal(recentData.items[0].metadata.snapshot.ideaCode, ideaCode);
  assert.equal(recentData.items[0].metadata.snapshot.beforeImage, undefined);
});

test('history endpoints require admin role and validate ObjectId', async () => {
  const admin = await login('admin');
  const viewer = await login('viewer');
  const fakeId = new mongoose.Types.ObjectId().toString();

  // Anonymous -> 401
  assert.equal((await request(`/api/ideas/${fakeId}/history`)).status, 401);
  assert.equal((await request('/api/ideas/history/recent')).status, 401);

  // Viewer -> 403
  assert.equal((await request(`/api/ideas/${fakeId}/history`, viewer)).status, 403);
  assert.equal((await request('/api/ideas/history/recent', viewer)).status, 403);

  // Admin invalid ObjectId -> 400
  assert.equal((await request('/api/ideas/not-an-id/history', admin)).status, 400);

  // Admin valid ObjectId -> 200 empty list
  const okRes = await request(`/api/ideas/${fakeId}/history`, admin);
  assert.equal(okRes.status, 200);
  const data = await okRes.json();
  assert.equal(data.total, 0);
  assert.deepEqual(data.items, []);
});

test('admin validates content and money, rejects stale writes and tracks real approval time', async () => {
  const admin = await login();
  const create = body => request('/api/ideas/admin', { ...admin, method: 'POST', body: { department: 'QA', idea: 'Demo', ...body } });
  for (const invalid of [{idea:'  '}, {department:' '}, {rewardAmount:-1}, {rewardAmount:0.5},
    {rewardStatuses:['CHO_KHEN_THUONG_20', 'DA_KHEN_THUONG_20']}]) {
    assert.equal((await create(invalid)).status, 400);
  }
  const original = await (await create({ rewardAmount:50000, signedDate:'2026-12-16T17:00:00.000Z',
    rewardApprovalDate:'2026-12-17T01:00:00Z' })).json();
  const edit = body => request('/api/ideas/'+original._id, { ...admin, method:'PUT', body });
  assert.equal((await edit({ idea:' ' })).status, 400);
  assert.equal((await edit({ rewardAmount:-10 })).status, 400);
  const results = await Promise.all([80000,90000].map(rewardAmount => edit({__v:original.__v,rewardAmount})));
  assert.deepEqual(results.map(r=>r.status).sort(), [200,409]);
  assert.equal((await edit({__v:original.__v, note:'old', rewardAmount:50000})).status, 409);
  const staleDelete = await request('/api/ideas/'+original._id,{...admin,method:'DELETE',body:{__v:0}});
  assert.equal(staleDelete.status,409);
  const saved = await Idea.findById(original._id);
  assert.ok([80000,90000].includes(saved.rewardAmount));
  const res = await edit({signedDate:'2026-12-17', rewardApprovalDate:'2026-12-17T03:00:00Z'});
  assert.equal(res.status, 200);
  const last = await IdeaHistory.findOne({ideaCode:original.ideaCode,action:'update'}).sort({_id:-1});
  assert.deepEqual(last.changes.map(c=>c.field), ['rewardApprovalDate']);
  assert.equal(last.changes[0].newValue, '2026-12-17T03:00:00.000Z');
});

test('storage failure rejects the idea instead of losing the attachment', async t => {
  const storage = require('../dist/services/imageStorageService');
  t.mock.method(storage,'saveBase64ToFile',async()=>{ throw new Error('simulated write failure'); });
  const response=await request('/api/ideas',{method:'POST',body:{department:'QA',idea:'Test',beforeImage:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='}});
  assert.equal(response.status,500);
  assert.equal(await Idea.countDocuments(),0);
});

test('Make continues past tied timestamps without repeating a page', async () => {
  const {fetchRealtimeData}=require('../dist/services/makeRealtimeService');
  const date = new Date('2026-12-01T00:00:00Z');
  for(const [i,ideaCode] of ['A','B','C'].entries()) {
    await Idea.create({department:'QA',ideaCode,idea:'Demo',submissionDate:new Date(+date+(i===2?1000:0))});
  }
  const page=options=>fetchRealtimeData({source:'ideas',limit:1,baseUrl:'',...options});
  const first=await page({});
  const second=await page({after:first.nextCursor});
  const third=await page({after:second.nextCursor});
  assert.deepEqual([first,second,third].map(p=>p.data[0].ideaCode),['A','B','C']);
  assert.equal((await page({since:new Date(first.cursor)})).data[0].ideaCode,'A');
  assert.equal((await page({after:third.nextCursor})).data.length,0);
});

test('a no-op save does not invalidate another editor; impossible ISO dates are rejected', async () => {
  const admin = await login();
  const original = await Idea.create({ideaCode:'VERSION', department:'QA', idea:'Keep'});
  const update = body => request('/api/ideas/' + original._id,{...admin,method:'PUT',body});
  const saved = await update({__v:0});
  assert.equal((await saved.json()).__v,0);
  assert.equal((await update({signedDate:'2026-02-31T00:00:00Z'})).status,400);
});

test('BE-01 & BE-02: clearing rewardCalculationMethod unsets on PUT, omits on POST /admin, and rejects invalid enum', async () => {
  const admin = await login();
  const create = body => request('/api/ideas/admin', { ...admin, method: 'POST', body: { department: 'QA', idea: 'Method Test', ...body } });

  const cNull = await create({ rewardCalculationMethod: null });
  assert.equal(cNull.status, 201);
  const cNullDoc = await Idea.findById((await cNull.json())._id).lean();
  assert.equal(cNullDoc.rewardCalculationMethod, undefined);

  const cEmpty = await create({ rewardCalculationMethod: '' });
  assert.equal(cEmpty.status, 201);
  const cEmptyDoc = await Idea.findById((await cEmpty.json())._id).lean();
  assert.equal(cEmptyDoc.rewardCalculationMethod, undefined);

  assert.equal((await create({ rewardCalculationMethod: 'INVALID_METHOD' })).status, 400);

  const withMethod = await (await create({ rewardCalculationMethod: 'PERCENT_20' })).json();
  const putNull = await request('/api/ideas/' + withMethod._id, {
    ...admin, method: 'PUT', body: { __v: withMethod.__v, rewardCalculationMethod: null },
  });
  assert.equal(putNull.status, 200);
  const afterNull = await Idea.findById(withMethod._id).lean();
  assert.equal(afterNull.rewardCalculationMethod, undefined);
  assert.equal(afterNull.__v, 1);

  const lastHist = await IdeaHistory.findOne({ ideaId: withMethod._id, action: 'update' }).sort({ _id: -1 }).lean();
  assert.equal(lastHist.changes[0].field, 'rewardCalculationMethod');
  assert.equal(lastHist.changes[0].oldValue, 'PERCENT_20');
  assert.equal(lastHist.changes[0].newValue, null);

  // Repeat clear when already absent -> no-op, __v stays 1
  const repeat = await request('/api/ideas/' + withMethod._id, {
    ...admin, method: 'PUT', body: { __v: 1, rewardCalculationMethod: '' },
  });
  assert.equal(repeat.status, 200);
  assert.equal((await repeat.json()).__v, 1);
  assert.equal(await IdeaHistory.countDocuments({ ideaId: withMethod._id, action: 'update' }), 1);
});

test('BE-04, BE-05 & BE-08: no-op edits with unchanged fields, images or fbPosted do not bump __v; stale __v returns 409 with latest', async () => {
  const admin = await login();
  const doc = await Idea.collection.insertOne({
    ideaCode: 'NOOP-LEGACY',
    department: 'QA',
    idea: 'Keep',
    note: 'same',
    status: 'TRIEN_KHAI',
    rewardAmount: 50000,
    beforeImagePath: '/uploads/existing.png',
    submissionDate: new Date('2026-12-01T00:00:00Z'),
    __v: 0,
  });
  const id = String(doc.insertedId);
  const update = body => request('/api/ideas/' + id, { ...admin, method: 'PUT', body });

  // Editor A sends unchanged fields + existing URL + afterImage: null (none exists) + fbPosted: false (legacy undefined)
  const noopRes = await update({
    __v: 0,
    note: '  same  ',
    status: 'TRIEN_KHAI',
    rewardAmount: 50000,
    beforeImage: 'https://idea.example.com/uploads/existing.png',
    afterImage: null,
    fbPosted: false,
  });
  assert.equal(noopRes.status, 200);
  assert.equal((await noopRes.json()).__v, 0);
  assert.equal((await Idea.findById(id).lean()).__v, 0);
  assert.equal(await IdeaHistory.countDocuments({ ideaId: id }), 0);

  // Concurrent Editor B with __v: 0 still succeeds (no false 409)
  const realEdit = await update({ __v: 0, note: 'real edit' });
  assert.equal(realEdit.status, 200);
  assert.equal((await realEdit.json()).__v, 1);

  // Stale no-op with __v: 0 returns 409 with latest (including image URL)
  const staleRes = await update({ __v: 0, note: 'real edit' });
  assert.equal(staleRes.status, 409);
  const staleBody = await staleRes.json();
  assert.equal(staleBody.latest.__v, 1);
  assert.equal(staleBody.latest.note, 'real edit');
  assert.equal(staleBody.latest.beforeImageUrl, 'https://idea.example.com/uploads/existing.png');

  // Detail by code also transforms image URLs and sets Cache-Control: no-store
  const detailRes = await request('/api/ideas/detail/code/NOOP-LEGACY', admin);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.headers.get('cache-control'), 'no-store');
  assert.equal((await detailRes.json()).beforeImageUrl, 'https://idea.example.com/uploads/existing.png');

  // Legacy doc with fbPosted: true and no fbPostedDate does not invent fbPostedDate
  const fbDoc = await Idea.collection.insertOne({
    ideaCode: 'FB-LEGACY',
    department: 'QA',
    idea: 'FB Keep',
    fbPosted: true,
    submissionDate: new Date('2026-12-01T00:00:00Z'),
    __v: 0,
  });
  const fbRes = await request('/api/ideas/' + String(fbDoc.insertedId), {
    ...admin, method: 'PUT', body: { __v: 0, fbPosted: true },
  });
  assert.equal(fbRes.status, 200);
  const fbAfter = await Idea.findById(fbDoc.insertedId).lean();
  assert.equal(fbAfter.__v, 0);
  assert.equal(fbAfter.fbPostedDate, undefined);
  assert.equal(await IdeaHistory.countDocuments({ ideaId: fbDoc.insertedId }), 0);
});

test('BE-06: impossible calendar dates are rejected for rewardApprovalDate and all date fields', async () => {
  const admin = await login();
  const baseBody = { department: 'QA', idea: 'Date Validation' };
  for (const field of ['rewardApprovalDate', 'signedDate', 'fbPostedDate', 'expectedCompletionDate']) {
    const postBad = await request('/api/ideas/admin', {
      ...admin, method: 'POST', body: { ...baseBody, [field]: '2026-02-31T00:00:00Z' },
    });
    assert.equal(postBad.status, 400, `POST ${field} should reject 2026-02-31`);
  }
  const created = await (await request('/api/ideas/admin', {
    ...admin, method: 'POST', body: { ...baseBody, rewardApprovalDate: '2026-12-17T01:00:00.123456+07:00' },
  })).json();
  assert.ok(created._id);
  assert.equal(created.rewardApprovalDate, '2026-12-16T18:00:00.123Z');

  for (const field of ['rewardApprovalDate', 'signedDate', 'fbPostedDate', 'expectedCompletionDate']) {
    const putBad = await request('/api/ideas/' + created._id, {
      ...admin, method: 'PUT', body: { __v: 0, [field]: '2026-02-31T00:00:00Z' },
    });
    assert.equal(putBad.status, 400, `PUT ${field} should reject 2026-02-31`);
  }
  assert.equal((await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 0, rewardApprovalDate: '2026-04-31T08:00:00Z' },
  })).status, 400);
  const okLeap = await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 0, rewardApprovalDate: '2024-02-29T14:30:00+07:00' },
  });
  assert.equal(okLeap.status, 200);
  assert.equal((await okLeap.json()).rewardApprovalDate, '2024-02-29T07:30:00.000Z');
});

test('BE-07: clearing benefitValue/rewardAmount stores explicit null distinct from 0, and an unstated amount is never recorded as 0', async () => {
  const admin = await login();
  const pubRes = await request('/api/ideas', { method: 'POST', body: { department: 'QA', idea: 'Public blank' } });
  assert.equal(pubRes.status, 201);
  const pubDoc = await Idea.findOne({ ideaCode: (await pubRes.json()).ideaCode }).lean();
  assert.equal(pubDoc.benefitValue, null);
  assert.equal(pubDoc.rewardAmount, null);
  const omitted = await (await request('/api/ideas/admin', {
    ...admin, method: 'POST', body: { department: 'QA', idea: 'Admin omits money' },
  })).json();
  assert.equal(omitted.benefitValue, null);
  assert.equal(omitted.rewardAmount, null);
  const zero = await (await request('/api/ideas/admin', {
    ...admin, method: 'POST', body: { department: 'QA', idea: 'Real zero', benefitValue: 0, rewardAmount: 0 },
  })).json();
  assert.equal(zero.benefitValue, 0);
  assert.equal(zero.rewardAmount, 0);

  const created = await (await request('/api/ideas/admin', {
    ...admin, method: 'POST', body: { department: 'QA', idea: 'Money Test', benefitValue: 1500000.5, rewardAmount: 50000 },
  })).json();
  assert.equal(created.benefitValue, 1500000.5);
  assert.equal(created.rewardAmount, 50000);

  // Fractional rewardAmount / negative / non-numeric -> 400
  for (const bad of [{ rewardAmount: 50000.5 }, { rewardAmount: -1 }, { rewardAmount: '123abc' }, { benefitValue: -5 }]) {
    assert.equal((await request('/api/ideas/' + created._id, { ...admin, method: 'PUT', body: { __v: 0, ...bad } })).status, 400);
  }

  // Admin POST with empty string / null money persists explicit null (not default 0)
  const adminNullCreated = await (await request('/api/ideas/admin', {
    ...admin,
    method: 'POST',
    body: {
      fullName: 'Null Money Admin',
      department: 'QA',
      idea: 'Empty money on admin create',
      benefitValue: '',
      rewardAmount: null,
    },
  })).json();
  const adminNullInDb = await Idea.findById(adminNullCreated._id).lean();
  assert.equal(adminNullInDb.benefitValue, null);
  assert.equal(adminNullInDb.rewardAmount, null);

  // Clear via empty string -> explicit null (logged as diff)
  const clr1 = await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 0, benefitValue: '', rewardAmount: '' },
  });
  assert.equal(clr1.status, 200);
  const afterClr1 = await Idea.findById(created._id).lean();
  assert.equal(afterClr1.benefitValue, null);
  assert.equal(afterClr1.rewardAmount, null);
  assert.equal(afterClr1.__v, 1);

  // Repeat clear with null -> no-op
  const clrRepeat = await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 1, benefitValue: null, rewardAmount: null },
  });
  assert.equal(clrRepeat.status, 200);
  assert.equal((await clrRepeat.json()).__v, 1);

  // 0 -> null MUST record a history diff
  await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 1, rewardAmount: 0 },
  });
  const zeroToNull = await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 2, rewardAmount: null },
  });
  assert.equal(zeroToNull.status, 200);
  const lastHist = await IdeaHistory.findOne({ ideaId: created._id, action: 'update' }).sort({ _id: -1 }).lean();
  assert.equal(lastHist.changes[0].field, 'rewardAmount');
  assert.equal(lastHist.changes[0].oldValue, 0);
  assert.equal(lastHist.changes[0].newValue, null);
});

test('entering 0 on a legacy idea without a stored amount is saved and recorded', async () => {
  const admin = await login();
  const { insertedId } = await Idea.collection.insertOne({ ideaCode: 'LEGACY-ZERO', department: 'QA', idea: 'Old', submissionDate: new Date() });
  const res = await request('/api/ideas/' + insertedId, { ...admin, method: 'PUT', body: { __v: 0, benefitValue: 0 } });
  assert.equal(res.status, 200);
  const saved = await Idea.collection.findOne({ _id: insertedId });
  assert.equal(saved.benefitValue, 0);
  assert.equal(saved.__v, 1);
  assert.equal('rewardAmount' in saved, false);
  const hist = await IdeaHistory.findOne({ ideaId: insertedId, action: 'update' }).lean();
  assert.deepEqual(hist.changes.map(c => [c.field, c.oldValue, c.newValue]), [['benefitValue', null, 0]]);
});

test('BE-13: updateIdea cleans up first saved image when second image upload fails', async t => {
  const admin = await login();
  const created = await Idea.create({ ideaCode: 'IMG-ROLLBACK', department: 'QA', idea: 'Test' });
  const storage = require('../dist/services/imageStorageService');
  const fsMod = require('fs/promises');
  const pathMod = require('path');
  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  let calls = 0;
  let firstSaved = null;
  const origSave = storage.saveBase64ToFile;
  t.mock.method(storage, 'saveBase64ToFile', async (...args) => {
    calls += 1;
    if (calls === 1) {
      firstSaved = await origSave(...args);
      return firstSaved;
    }
    throw new Error('simulated second upload failure');
  });

  const res = await request('/api/ideas/' + created._id, {
    ...admin, method: 'PUT', body: { __v: 0, beforeImage: validPng, afterImage: validPng },
  });
  assert.equal(res.status, 500);
  assert.ok(firstSaved);
  await assert.rejects(fsMod.access(pathMod.join(process.env.UPLOAD_DIR, pathMod.basename(firstSaved))));
});

test('concurrent image writes in the same millisecond use distinct files', async t => {
  const {saveBase64ToFile}=require('../dist/services/imageStorageService');
  t.mock.method(Date,'now',()=>123456789);
  const save = () => saveBase64ToFile('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==','SAME','before');
  const [a,b]=await Promise.all([save(),save()]);
  assert.notEqual(a,b);
});
