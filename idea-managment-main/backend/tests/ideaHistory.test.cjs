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
