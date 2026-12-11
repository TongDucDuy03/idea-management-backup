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

let mongo, server, base, uploadDir, User, Session, Idea, RaceConfig, RateBucket;
const password = 'Strong-test-password!';

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'idea-race-config-'));
  process.env.UPLOAD_DIR = uploadDir;
  User = require('../dist/models/User').default;
  Session = require('../dist/models/Session').default;
  Idea = require('../dist/models/Idea').default;
  RaceConfig = require('../dist/models/RaceConfig').default;
  RateBucket = require('../dist/models/RateBucket').default;
  await Promise.all([
    User.init(),
    Session.init(),
    Idea.init(),
    RaceConfig.init(),
    RateBucket.init(),
  ]);
  const app = require('../dist/app').default;
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = 'http://127.0.0.1:' + server.address().port;
}, { timeout: 180000 });

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
  await fs.rm(uploadDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Idea.deleteMany({}),
    RaceConfig.deleteMany({}),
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

test('enforces admin-only RBAC on race-config endpoints and SSRF guard on Google Sheet URL', async () => {
  // Anonymous blocked
  const anonRes = await request('/api/ideas/race-config');
  assert.equal(anonRes.status, 401);

  const anonReset = await request('/api/ideas/race-config/reset', {
    method: 'POST',
    headers: { Origin: process.env.CORS_ORIGIN },
  });
  assert.equal(anonReset.status, 401);

  // Viewer blocked (403)
  const viewer = await login('viewer');
  const viewerGet = await request('/api/ideas/race-config', { cookie: viewer.cookie });
  assert.equal(viewerGet.status, 403);

  const viewerPut = await request('/api/ideas/race-config', {
    method: 'PUT',
    cookie: viewer.cookie,
    csrf: viewer.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: {},
  });
  assert.equal(viewerPut.status, 403);

  // Admin allowed
  const admin = await login('admin');
  const adminGet = await request('/api/ideas/race-config', { cookie: admin.cookie });
  assert.equal(adminGet.status, 200);
  const initialData = await adminGet.json();
  assert.equal(initialData.config.units.length, 18);
  assert.equal(initialData.config.cutoffDay, 6);

  // SSRF URL guards
  for (const badUrl of ['http://127.0.0.1:8080/secret', 'https://evil.example/sheet.csv']) {
    const ssrfRes = await request('/api/ideas/race-config', {
      method: 'PUT',
      cookie: admin.cookie,
      csrf: admin.csrf,
      headers: { Origin: process.env.CORS_ORIGIN },
      body: { ...initialData.config, gsheetCsvUrl: badUrl },
    });
    assert.equal(ssrfRes.status, 400);
  }
});

test('admin race-config updates, diagnostics, laborType encoding, and reset flow immediately affect race-data', async () => {
  const admin = await login('admin');
  const now = new Date();

  await Idea.create([
    {
      ideaCode: 'RC-001',
      fullName: 'Tuấn Tú',
      department: 'Thư ký An toàn 5S',
      idea: 'Cải tiến 5S xưởng',
      status: 'DE_NGHI_MOI',
      laborType: 'Trực tiếp',
      submissionDate: now,
    },
    {
      ideaCode: 'RC-002',
      fullName: 'Nguyễn Tuấn Tú',
      department: 'Phòng Kế hoạch',
      idea: 'Tối ưu lịch sản xuất',
      status: 'REJECTED',
      laborType: 'Lao động gián tiếp',
      submissionDate: now,
    },
  ]).catch(async () => {
    // Direct Mongo insert bypasses strict enum validation on laborType so test admin API create below too
  });

  // Ensure via Idea collection/API that valid records exist
  await Idea.deleteMany({});
  const createRes = await request('/api/ideas/admin', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: {
      fullName: 'Tuấn Tú',
      department: 'Thư ký An toàn 5S',
      idea: 'Cải tiến 5S xưởng',
      status: 'DE_NGHI_MOI',
      laborType: 'Trực tiếp',
    },
  });
  assert.equal(createRes.status, 201);
  const created1 = await createRes.json();
  assert.equal(created1.laborType, 'Lao động trực tiếp');

  const createRes2 = await request('/api/ideas/admin', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: {
      fullName: 'Nguyễn Tuấn Tú',
      department: 'Phòng Kế hoạch',
      idea: 'Tối ưu lịch sản xuất',
      status: 'REJECTED',
      laborType: 'Lao động gián tiếp',
    },
  });
  assert.equal(createRes2.status, 201);

  // Before mapping 'Thư ký An toàn 5S', diagnostics reports 1 unmapped department
  const cfgBeforeRes = await request('/api/ideas/race-config', { cookie: admin.cookie });
  assert.equal(cfgBeforeRes.status, 200);
  const cfgBefore = await cfgBeforeRes.json();
  assert.equal(cfgBefore.diagnostics.totalMongoIdeas, 2);
  assert.deepEqual(cfgBefore.diagnostics.unmappedDepartments, [{ name: 'Thư ký An toàn 5S', count: 1 }]);

  // Default race-data excludes unmapped 'Thư ký An toàn 5S', includes REJECTED as KPI
  const raceBeforeRes = await request('/api/ideas/race-data');
  assert.equal(raceBeforeRes.status, 200);
  const raceBefore = await raceBeforeRes.json();
  assert.equal(raceBefore.source, 'mongodb');
  assert.equal(raceBefore.total_ideas, 1);
  assert.equal(raceBefore.ideas[0][2], 'Nguyễn Tuấn Tú');
  assert.equal(raceBefore.ideas[0][3], 1); // REJECTED not excluded by default
  assert.equal(raceBefore.laborCodes[0], 2); // Lao động gián tiếp -> 2

  // Update config: map 'Thư ký An toàn 5S' into 'Phòng Kế hoạch', set hc=8, exclude REJECTED, change cutoffDay & prize
  const nextUnits = cfgBefore.config.units.map((u) => {
    if (u.name !== 'Phòng Kế hoạch') return u;
    return {
      ...u,
      hc: 8,
      aliases: [...u.aliases, 'Thư ký An toàn 5S'],
    };
  });

  const updateRes = await request('/api/ideas/race-config', {
    method: 'PUT',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
    body: {
      ...cfgBefore.config,
      dataSource: 'mongodb',
      cutoffDay: 10,
      refreshIntervalSeconds: 30,
      excludedKpiStatuses: ['KHONG_PHU_HOP', 'REJECTED'],
      prizes: {
        ...cfgBefore.config.prizes,
        month: { unit: 1500000, ind: 700000, indMin: 300000 },
      },
      units: nextUnits,
    },
  });
  assert.equal(updateRes.status, 200);
  const updatedJson = await updateRes.json();
  assert.equal(updatedJson.diagnostics.unmappedDepartments.length, 0);

  // Verify race-data reflects all updates immediately
  const raceAfterRes = await request('/api/ideas/race-data');
  assert.equal(raceAfterRes.status, 200);
  const raceAfter = await raceAfterRes.json();
  assert.equal(raceAfter.total_ideas, 2);
  assert.equal(raceAfter.config.cutoffDay, 10);
  assert.equal(raceAfter.config.refreshIntervalSeconds, 30);
  assert.equal(raceAfter.config.prizesK.month.unit, 1500);
  assert.deepEqual([...raceAfter.laborCodes].sort(), [1, 2]);
  const keHoach = raceAfter.units.find((u) => u.name === 'Phòng Kế hoạch');
  assert.equal(keHoach.hc, 8);
  assert.equal(keHoach.sf, 0.6);
  // RC-001 (Tuấn Tú -> Nguyễn Tuấn Tú, labor 1, KPI 1) and RC-002 (REJECTED -> KPI 0, labor 2)
  const kpiVals = raceAfter.ideas.map((x) => x[3]).sort();
  assert.deepEqual(kpiVals, [0, 1]);
  assert.ok(raceAfter.ideas.every((x) => x[2] === 'Nguyễn Tuấn Tú'));

  // Reset restores defaults
  const resetRes = await request('/api/ideas/race-config/reset', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    headers: { Origin: process.env.CORS_ORIGIN },
  });
  assert.equal(resetRes.status, 200);
  const resetJson = await resetRes.json();
  assert.equal(resetJson.config.cutoffDay, 6);
  assert.deepEqual(resetJson.config.excludedKpiStatuses, ['KHONG_PHU_HOP']);
});
