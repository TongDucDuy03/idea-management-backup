const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const XLSX = require('xlsx');

process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.RATE_LIMIT_STORE = 'mongo';
process.env.PUBLIC_ASSET_BASE_URL = 'https://idea.example.com';
process.env.EMAIL_TO = 'admin@example.test';
const sentMail = [];
require('nodemailer').createTransport = () => ({ sendMail: async mail => { sentMail.push(mail); } });

let mongo, server, base, uploadDir, User, Session, Idea, RateBucket;
const password = 'Strong-test-password!';
before(async () => {
  // Disposable database only; never load .env or connect to a deployed database.
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'idea-security-'));
  process.env.UPLOAD_DIR = uploadDir;
  User = require('../dist/models/User').default;
  Session = require('../dist/models/Session').default;
  Idea = require('../dist/models/Idea').default;
  RateBucket = require('../dist/models/RateBucket').default;
  await Promise.all([User.init(), Session.init(), Idea.init(), RateBucket.init()]);
  const app = require('../dist/app').default;
  server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  base = 'http://127.0.0.1:' + server.address().port;
}, { timeout: 180000 });

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  // Remove only this test's known file and empty temporary directory.
  if (uploadDir) {
    await fs.unlink(path.join(uploadDir, 'private.png')).catch(() => {});
    await fs.rmdir(uploadDir);
  }
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Session.deleteMany({}), Idea.deleteMany({}), RateBucket.deleteMany({})]);
  await User.create([{ username: 'admin', password, role: 'admin' }, { username: 'viewer', password, role: 'viewer' }]);
  sentMail.length = 0;
});

async function request(url, { method = 'GET', body, cookie, csrf, headers = {} } = {}) {
  return fetch(base + url, { method, headers: {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(cookie ? { Cookie: cookie } : {}), ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...headers,
  }, body: body ? JSON.stringify(body) : undefined });
}
async function login(username = 'admin') {
  const response = await request('/api/auth/login', { method: 'POST', body: { username, password }, headers: { Origin: process.env.CORS_ORIGIN } });
  assert.equal(response.status, 200);
  const data = await response.json();
  return { cookie: response.headers.get('set-cookie').split(';')[0], csrf: data.csrfToken, response, data };
}
async function idea() {
  return Idea.create({ fullName: 'Private Name', department: 'Engineering', idea: 'Internal plan', ideaCode: 'TEST-SECRET',
    benefitValue: 1000000, rewardAmount: 200000, note: 'private note', beforeImagePath: '/uploads/private.png' });
}

test('anonymous requests cannot read private records or uploads; lookup only exposes progress', async () => {
  await idea();
  for (const url of ['/api/ideas', '/api/ideas/detail/code/TEST-SECRET', '/uploads/private.png']) {
    assert.equal((await request(url)).status, 401, url);
  }
  for (const url of ['/api/ideas/code/TEST-SECRET', '/api/ideas/search?ideaCode=TEST-SECRET']) {
    const response = await request(url);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(Object.keys(data).sort(), ['ideaCode', 'status', 'submissionDate']);
  }
  assert.equal((await request('/api/ideas/search?ideaCode[$ne]=x')).status, 400);
});

test('anonymous dashboard exposes only its intentional public whitelist, never private fields', async () => {
  await idea();
  const response = await request('/api/ideas/public');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const rows = await response.json();
  assert.equal(rows.length, 1);
  const allowed = ['_id', 'ideaCode', 'fullName', 'department', 'idea', 'status', 'rewardStatuses', 'submissionDate'];
  for (const row of rows) {
    assert.ok(Object.keys(row).every(key => allowed.includes(key)), JSON.stringify(Object.keys(row)));
    assert.equal(row.ideaCode, 'TEST-SECRET');
    assert.equal(row.fullName, 'Private Name');
    assert.equal(row.idea, 'Internal plan');
    for (const key of ['note', 'rewardAmount', 'benefitValue', 'beforeImagePath', 'beforeImageUrl', 'solution', 'benefit']) {
      assert.equal(Object.hasOwn(row, key), false, key);
    }
  }
});

test('public submission cannot set approval, rewards, internal notes or role; email escapes all fields', async () => {
  const payload = '<img src=x onerror="window.pwned=1"> & Việt Nam';
  const response = await request('/api/ideas', { method: 'POST', body: { fullName: payload, department: payload, idea: payload,
    status: 'DONE', rewardAmount: 999999, benefitValue: 1234, implementationStatus: 'Đã khen thưởng', note: 'injected', role: 'admin' } });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.deepEqual(Object.keys(result).sort(), ['ideaCode', 'status', 'submissionDate']);
  const stored = await Idea.findOne({ ideaCode: result.ideaCode }).lean();
  assert.equal(stored.status, 'DE_NGHI_MOI');
  assert.equal(stored.rewardAmount, null);
  assert.equal(stored.benefitValue, null);
  assert.equal(stored.note, undefined);
  assert.equal(stored.implementationStatus, undefined);
  assert.equal(sentMail.length, 1);
  assert.ok(!sentMail[0].html.includes('<img'));
  assert.ok(sentMail[0].html.includes('&lt;img'));
  assert.ok(sentMail[0].text.includes(payload));
});

test('public submission rejects active or invalid image data', async () => {
  for (const image of ['data:image/svg+xml;base64,PHN2Zy8+', 'data:image/png;base64,PGh0bWw+', 'https://evil.example/image.png']) {
    const response = await request('/api/ideas', { method: 'POST', body: { department: 'Engineering', idea: 'Test', beforeImage: image } });
    assert.equal(response.status, 400);
  }
  assert.equal(await Idea.countDocuments({}), 0);
});

test('login uses HttpOnly sessions, rejects login CSRF and object credentials', async () => {
  const body = { username: 'admin', password };
  for (const origin of [undefined, 'https://evil.example']) {
    assert.equal((await request('/api/auth/login', { method: 'POST', body, headers: origin ? { Origin: origin } : {} })).status, 403);
  }
  assert.equal((await request('/api/auth/login', { method: 'POST', body: { username: { $ne: '' }, password }, headers: { Origin: process.env.CORS_ORIGIN } })).status, 400);
  const auth = await login();
  assert.match(auth.response.headers.get('set-cookie'), /HttpOnly/);
  assert.match(auth.response.headers.get('set-cookie'), /SameSite=Strict/);
  assert.equal(auth.data.token, undefined);
  const saved = await Session.findOne({}).lean();
  assert.notEqual(saved.tokenHash, auth.cookie.split('=')[1]);
  assert.equal((await request('/api/auth/session', auth)).status, 200);
  assert.equal((await request('/api/ideas', { headers: { Authorization: 'Bearer old-jwt' } })).status, 401);
});

test('mutations require CSRF and viewer cannot write, delete or import', async () => {
  const record = await idea();
  const admin = await login();
  const viewer = await login('viewer');
  assert.equal((await request('/api/ideas', viewer)).status, 403);
  assert.equal((await request('/api/ideas/public', viewer)).status, 200);
  assert.equal((await request('/api/ideas', admin)).status, 200);
  assert.equal((await request('/api/ideas/' + record._id, { method: 'PUT', cookie: admin.cookie, body: { note: 'x' } })).status, 403);
  for (const [method, url] of [['PUT', '/api/ideas/' + record._id], ['DELETE', '/api/ideas/' + record._id],
    ['POST', '/api/ideas/admin'], ['POST', '/api/imports/preview'], ['POST', '/api/a3-reports']]) {
    assert.equal((await request(url, { ...viewer, method, body: { note: 'blocked' } })).status, 403, url);
  }
  assert.equal((await request('/api/ideas/' + record._id, { ...admin, method: 'PUT', body: { note: 'authorized' } })).status, 200);
  assert.equal((await Idea.findById(record._id)).note, 'authorized');
});

test('logout revokes the session on the server', async () => {
  const auth = await login();
  assert.equal((await request('/api/auth/logout', { ...auth, method: 'POST', headers: { Origin: process.env.CORS_ORIGIN } })).status, 204);
  assert.equal((await request('/api/ideas', auth)).status, 401);
});

test('legacy users default to viewer and password changes invalidate existing sessions', async () => {
  await User.collection.updateOne({ username: 'viewer' }, { $unset: { role: '' } });
  const viewer = await login('viewer');
  assert.equal(viewer.data.user.role, 'viewer');
  assert.equal((await request('/api/auth/session', viewer)).status, 200);
  assert.equal((await request('/api/ideas', viewer)).status, 403);
  assert.equal((await request('/api/ideas/public', viewer)).status, 200);
  assert.equal((await request('/api/ideas/admin', { ...viewer, method: 'POST', body: { department: 'x' } })).status, 403);
  const user = await User.findOne({ username: 'viewer' });
  user.password = 'Changed-strong-password!';
  await user.save();
  assert.equal((await request('/api/ideas', viewer)).status, 401);
});

test('expired, disabled, version-revoked and deleted users lose access immediately', async () => {
  for (const change of ['expired', 'disabled', 'version', 'deleted']) {
    await User.updateOne({ username: 'admin' }, { $set: { isActive: true } });
    const auth = await login();
    if (change === 'expired') await Session.updateMany({}, { $set: { expiresAt: new Date(0) } });
    if (change === 'disabled') await User.updateOne({ username: 'admin' }, { $set: { isActive: false } });
    if (change === 'version') await User.updateOne({ username: 'admin' }, { $inc: { sessionVersion: 1 } });
    if (change === 'deleted') await User.deleteOne({ username: 'admin' });
    assert.equal((await request('/api/ideas', auth)).status, 401, change);
  }
});

test('asset URLs ignore client Host headers; private uploads and health headers are protected', async () => {
  await idea();
  await fs.writeFile(path.join(uploadDir, 'private.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  const auth = await login();
  const response = await request('/api/ideas', { ...auth, headers: { 'X-Forwarded-Host': 'evil.example', Host: 'evil.example' } });
  const data = await response.json();
  const records = Array.isArray(data) ? data : data.ideas;
  assert.equal(records[0].beforeImageUrl, 'https://idea.example.com/uploads/private.png');
  const media = await request('/uploads/private.png', auth);
  assert.equal(media.status, 200);
  assert.equal(media.headers.get('cache-control'), 'no-store');
  const health = await request('/api/health');
  assert.deepEqual(await health.json(), { status: 'ok' });
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
});

test('account rate limit applies across different client IP addresses', async () => {
  for (let i = 0; i < 21; i++) {
    const response = await request('/api/auth/login', { method: 'POST', body: { username: 'admin', password: 'incorrect' },
      headers: { Origin: process.env.CORS_ORIGIN, 'X-Forwarded-For': '192.0.2.' + (i + 1) } });
    assert.equal(response.status, i < 20 ? 401 : 429);
  }
});

test('independent limiter instances share atomic counters', async () => {
  const { rateLimit } = require('../dist/middleware/rateLimit');
  const a = rateLimit({ scope: 'shared-test', max: 3, windowMs: 60000 });
  const b = rateLimit({ scope: 'shared-test', max: 3, windowMs: 60000 });
  const statuses = await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise(resolve => {
    const res = { setHeader() {}, status(status) { this.code = status; return this; }, json() { resolve(this.code); } };
    (i % 2 ? a : b)({ ip: '192.0.2.1' }, res, () => resolve(200));
  })));
  assert.equal(statuses.filter(status => status === 200).length, 3);
  assert.equal(statuses.filter(status => status === 429).length, 5);
});

test('patched Excel parser supports XLS/XLSX and exports formula-looking text as strings', async () => {
  const { parseExcel } = require('../dist/services/excelParser');
  assert.equal(XLSX.version, '0.20.3');
  for (const bookType of ['xlsx', 'xls']) {
    const rows = [{ name: '=HYPERLINK("https://example.test")', amount: -12 }, { name: '+SUM(1,2)', amount: 5 },
      { name: '@SUM(A1)', amount: 0 }, { name: '-text', amount: 1 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Data');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType });
    assert.deepEqual(await parseExcel(buffer), rows);
    const read = XLSX.read(buffer, { type: 'buffer' }).Sheets.Data;
    assert.equal(read.A2.t, 's');
    assert.equal(read.A2.f, undefined);
    assert.equal(read.B2.t, 'n');
  }
});

test('parser rejects malformed files and excessive worksheet dimensions', async () => {
  const { parseExcel } = require('../dist/services/excelParser');
  await assert.rejects(parseExcel(Buffer.from('not an Excel file')));
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['header']]);
  sheet.A5002 = { t: 's', v: 'too far' }; sheet['!ref'] = 'A1:A5002';
  XLSX.utils.book_append_sheet(wb, sheet, 'Data');
  await assert.rejects(parseExcel(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })), /5000/);
});

test('BE-12: parseSheetIsoDate converts ISO+Z to Vietnam day and rejects trailing garbage; formatVietnamIsoDate rejects 2026-02-31', () => {
  const { parseSheetIsoDate, formatVietnamIsoDate } = require('../dist/services/raceDataService');
  assert.equal(parseSheetIsoDate('2026-12-19T20:00:00.000Z'), '2026-12-20');
  assert.equal(parseSheetIsoDate('2026-12-19T16:59:59.999Z'), '2026-12-19');
  assert.equal(parseSheetIsoDate('2026-12-19T17:00:00.000Z'), '2026-12-20');
  assert.equal(parseSheetIsoDate('2026-12-20T01:00:00+07:00'), '2026-12-20');
  assert.equal(parseSheetIsoDate('2026-12-10 garbage'), '');
  assert.equal(parseSheetIsoDate('10/12/2026 14:30 garbage', 'DMY'), '');
  assert.equal(parseSheetIsoDate('10/12/2026 99:99', 'DMY'), '');
  assert.equal(parseSheetIsoDate('05/11/2026', 'DMY'), '2026-11-05');
  assert.equal(formatVietnamIsoDate('2026-02-31'), '');
  assert.equal(formatVietnamIsoDate('2026-12-19T20:00:00.000Z'), '2026-12-20');
});

test('BE-14: exportErrors neutralizes real formulas while keeping Vietnamese bullet text intact', async () => {
  const ImportSession = require('../dist/models/ImportSession').default;
  const session = await ImportSession.create({
    fileName: 'err.xlsx',
    rows: [
      { rowIndex: 2, ideaCode: '=HYPERLINK("https://evil.test","click")', status: 'ERROR', payload: {}, messages: ['+cmd|"/C calc"!A0'] },
      { rowIndex: 3, ideaCode: ' =1+1', status: 'ERROR', payload: {}, messages: ['- Giảm thời gian thao tác'] },
    ],
  });
  const auth = await login('admin');
  const res = await request('/api/imports/' + session._id + '/export-errors', auth);
  assert.equal(res.status, 200);
  const buf = Buffer.from(await res.arrayBuffer());
  const wb = XLSX.read(buf, { type: 'buffer' });
  const ws = wb.Sheets['Lỗi'];
  assert.equal(ws.B2.t, 's');
  assert.equal(ws.B2.f, undefined);
  assert.equal(ws.B2.v, '\'=HYPERLINK("https://evil.test","click")');
  assert.equal(ws.C2.v, '\'+cmd|"/C calc"!A0');
  assert.equal(ws.B3.v, '\' =1+1');
  assert.equal(ws.C3.v, '- Giảm thời gian thao tác');
});

test('image storage rejects active formats and mismatched raster signatures', () => {
  const { parseDataUrl } = require('../dist/services/imageStorageService');
  assert.equal(parseDataUrl('data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"/>').toString('base64')), null);
  assert.equal(parseDataUrl('data:image/png;base64,' + Buffer.from('<html>not png</html>').toString('base64')), null);
  assert.equal(parseDataUrl('data:image/png;base64,iVBORw0KGgo=').ext, '.png');
});

test('production cookie is Secure, HttpOnly and host-only', () => {
  const config = require('../dist/config/security');
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.equal(config.sessionCookieName(), '__Host-idea-session');
    assert.deepEqual(config.sessionCookieOptions(), { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
  } finally { process.env.NODE_ENV = previous; }
});

test('development proxy preserves Origin and forwards both API and protected uploads', async () => {
  const express = require('express');
  const proxyApp = express();
  const previous = process.env.DEV_API_TARGET;
  process.env.DEV_API_TARGET = base;
  require('../../src/setupProxy')(proxyApp);
  if (previous === undefined) delete process.env.DEV_API_TARGET; else process.env.DEV_API_TARGET = previous;
  const proxy = await new Promise(resolve => { const listener = proxyApp.listen(0, '127.0.0.1', () => resolve(listener)); });
  try {
    const url = 'http://127.0.0.1:' + proxy.address().port;
    for (const [origin, expected] of [[process.env.CORS_ORIGIN, 200], ['https://evil.example', 403]]) {
      const response = await fetch(url + '/api/auth/login', { method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password }) });
      assert.equal(response.status, expected);
      await response.text();
    }
    assert.equal((await fetch(url + '/uploads/private.png')).status, 401);
  } finally { await new Promise(resolve => proxy.close(resolve)); }
});

test('responses include X-Robots-Tag anti-indexing header across health, public API and protected uploads', async () => {
  await idea();
  await fs.writeFile(path.join(uploadDir, 'private.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  const auth = await login();
  const expected = 'noindex, nofollow, noarchive, noai, noimageai';
  for (const [url, options] of [['/api/health', {}], ['/api/ideas/public', {}], ['/uploads/private.png', auth]]) {
    const response = await request(url, options);
    assert.equal(response.status, 200, url);
    assert.equal(response.headers.get('x-robots-tag'), expected, url);
  }
});

test('AI crawler User-Agents are blocked with 403 while /api/health and normal browsers remain accessible', async () => {
  await idea();
  await fs.writeFile(path.join(uploadDir, 'private.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  const auth = await login();
  for (const botUa of ['GPTBot/1.0', 'ChatGPT-User/1.0', 'ClaudeBot/1.0', 'PerplexityBot/1.0']) {
    for (const [url, options] of [
      ['/api/ideas/public', {}],
      ['/api/ideas/code/TEST-SECRET', {}],
      ['/uploads/private.png', auth],
    ]) {
      const response = await request(url, {
        ...options,
        headers: { ...(options.headers || {}), 'User-Agent': botUa },
      });
      assert.equal(response.status, 403, `${botUa} -> ${url}`);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive, noai, noimageai');
    }
    const health = await request('/api/health', { headers: { 'User-Agent': botUa } });
    assert.equal(health.status, 200, `${botUa} -> /api/health`);
  }
  const browser = await request('/api/ideas/public', {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36' },
  });
  assert.equal(browser.status, 200);
});

test('static robots, HTML meta and nginx configs enforce AI crawler blocking and noindex', async () => {
  const projectRoot = path.resolve(__dirname, '../..');
  const [robotsTxt, indexHtml, secHeaders, nginxConf] = await Promise.all([
    fs.readFile(path.join(projectRoot, 'public/robots.txt'), 'utf8'),
    fs.readFile(path.join(projectRoot, 'public/index.html'), 'utf8'),
    fs.readFile(path.join(projectRoot, 'nginx-security-headers.conf'), 'utf8'),
    fs.readFile(path.join(projectRoot, 'nginx.conf'), 'utf8'),
  ]);
  assert.match(robotsTxt, /User-agent:\s*GPTBot[\s\S]*Disallow:\s*\//);
  assert.match(robotsTxt, /User-agent:\s*\*[\s\S]*Disallow:\s*\//);
  assert.match(indexHtml, /<meta\s+name="robots"\s+content="noindex,\s*nofollow,\s*noarchive,\s*noai,\s*noimageai"\s*\/>/);
  assert.match(secHeaders, /add_header\s+X-Robots-Tag\s+"noindex,\s*nofollow,\s*noarchive,\s*noai,\s*noimageai"\s+always;/);
  assert.match(nginxConf, /\$http_user_agent\s+~\*\s+".*GPTBot.*ClaudeBot.*"/);
  assert.match(nginxConf, /\$uri\s*=\s*\/robots\.txt/);
  assert.match(nginxConf, /return\s+403;/);
});

test('public race-data endpoint returns normalized CT.QD.01 payload without private fields', async () => {
  await Idea.create([
    {
      ideaCode: 'RACE-001',
      fullName: 'Tuấn Tú',
      department: 'PX Đúc 2',
      idea: 'Sensitive detail text',
      note: 'Internal admin note',
      rewardAmount: 500000,
      benefitValue: 2000000,
      status: 'DONE',
      submissionDate: new Date('2026-11-10T02:00:00.000Z'),
    },
    {
      ideaCode: 'RACE-002',
      fullName: 'Nguyễn Văn A',
      department: 'Tổ liệu',
      idea: 'Another detail',
      status: 'KHONG_PHU_HOP',
      submissionDate: new Date('2026-11-11T10:00:00.000Z'),
    },
    {
      ideaCode: 'RACE-003',
      fullName: 'Trần Thị B',
      department: 'Ban Giám đốc',
      idea: 'Excluded non-KPI unit',
      status: 'TRIEN_KHAI',
      submissionDate: new Date('2026-11-12T05:00:00.000Z'),
    },
  ]);

  const response = await request('/api/ideas/race-data');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const payload = await response.json();
  const rawText = JSON.stringify(payload);

  assert.equal(payload.units.length, 18);
  assert.equal(payload.total_ideas, 2);
  assert.equal(payload.max_idea_date, '2026-11-11');
  assert.equal(payload.ideas.length, 2);

  // Tuple: [date, unit_idx, author, is_kpi, is_ht]
  assert.deepEqual(payload.ideas[0], ['2026-11-10', 0, 'Nguyễn Tuấn Tú', 1, 1]);
  assert.deepEqual(payload.ideas[1], ['2026-11-11', 11, 'Nguyễn Văn A', 0, 0]);

  assert.equal(rawText.includes('Sensitive detail text'), false);
  assert.equal(rawText.includes('Internal admin note'), false);
  assert.equal(rawText.includes('500000'), false);
  assert.equal(rawText.includes('2000000'), false);
});

test('public race-data endpoint parses Google Sheet CSV with caching and manual refresh', async () => {
  const http = require('node:http');
  const { clearRaceDataCache } = require('../dist/services/raceDataService');

  let fetchCount = 0;
  let currentCsv = [
    '\uFEFF"Mã ý tưởng","Ngày gửi","Đơn vị","Họ và tên","Trạng thái"',
    '"GS-001","11/10/2026 08:30:00","PX Đúc 2","Tuấn Tú","Hoàn thành"',
    '"GS-002","25/11/2026","Tổ liệu","Mai Hòa, Đoàn Văn Ân","Không phù hợp"',
    '"GS-003","11/12/2026","Ban Giám đốc","Lãnh đạo","Triển khai"',
  ].join('\r\n');

  const sheetServer = await new Promise((resolve) => {
    const srv = http.createServer((_req, res) => {
      fetchCount += 1;
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8' });
      res.end(currentCsv);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const prevUrl = process.env.RACE_GSHEET_CSV_URL;
  const prevTtl = process.env.RACE_GSHEET_CACHE_TTL_MS;
  clearRaceDataCache();

  try {
    process.env.RACE_GSHEET_CSV_URL = `http://127.0.0.1:${sheetServer.address().port}/sheet.csv`;
    process.env.RACE_GSHEET_CACHE_TTL_MS = '60000';

    const r1 = await request('/api/ideas/race-data');
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('cache-control'), 'no-store');
    const p1 = await r1.json();
    assert.equal(p1.source, 'gsheet');
    assert.equal(p1.total_ideas, 2);
    assert.deepEqual(p1.ideas[0], ['2026-11-10', 0, 'Nguyễn Tuấn Tú', 1, 1]);
    assert.deepEqual(p1.ideas[1], ['2026-11-25', 11, 'Mai Hòa, Đoàn Văn Ân', 0, 0]);
    assert.equal(fetchCount, 1);

    // Second request uses in-memory cache
    const r2 = await request('/api/ideas/race-data');
    assert.equal(r2.status, 200);
    assert.equal(fetchCount, 1);

    // Manual refresh (?refresh=1) bypasses cache and sees updated CSV
    currentCsv += '\r\n"GS-004","11/28/2026","Phòng Kế hoạch","Trần C","Triển khai"';
    const r3 = await request('/api/ideas/race-data?refresh=1');
    assert.equal(r3.status, 200);
    const p3 = await r3.json();
    assert.equal(p3.total_ideas, 3);
    assert.equal(fetchCount, 2);
  } finally {
    clearRaceDataCache();
    if (prevUrl === undefined) delete process.env.RACE_GSHEET_CSV_URL;
    else process.env.RACE_GSHEET_CSV_URL = prevUrl;
    if (prevTtl === undefined) delete process.env.RACE_GSHEET_CACHE_TTL_MS;
    else process.env.RACE_GSHEET_CACHE_TTL_MS = prevTtl;
    await new Promise((resolve) => sheetServer.close(resolve));
  }
});

test('public view and lookup return only their intended fields even when optional progress fields exist', async () => {
  const item = await idea();
  await Idea.updateOne({ _id: item._id }, { $set: {
    implementationStatus: 'Đang triển khai', implementationDepartment: 'QA',
    rewardApprovalDate: new Date(), expectedCompletionDate: new Date(),
    signedDate: new Date(), fbPosted: true, fbPostUrl: 'https://example.test/post',
    isPaid: true, updatedBy: 'test', laborType: 'Lao động trực tiếp',
  } });
  const progress = ['ideaCode', 'status', 'submissionDate', 'implementationStatus', 'expectedCompletionDate'];
  const visible = [...progress, '_id', 'fullName', 'department', 'idea', 'implementationDepartment', 'rewardStatuses', 'rewardApprovalDate'];
  for (const path of ['/api/ideas/public','/api/ideas/public?cursor=start']) {
    const response = await request(path);
    assert.equal(response.status, 200);
    const data = await response.json();
    const rows = Array.isArray(data) ? data : data.ideas;
    assert.deepEqual(Object.keys(rows[0]).sort(), [...visible].sort());
  }
  for (const path of ['/api/ideas/code/TEST-SECRET', '/api/ideas/search?ideaCode=TEST-SECRET']) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(await response.json()).sort(), [...progress].sort());
  }
});

test('sheet dates with Vietnamese SA/CH markers or a spaced offset keep their day, and unreadable dates are logged', t => {
  const { parseSheetIsoDate, parseRaceRowsFromCsv } = require('../dist/services/raceDataService');
  assert.equal(parseSheetIsoDate('13/12/2026 10:30:00 SA', 'DMY'), '2026-12-13');
  assert.equal(parseSheetIsoDate('13/12/2026 10:30 ch', 'DMY'), '2026-12-13');
  assert.equal(parseSheetIsoDate('2026-12-13 10:30:00 +0700'), '2026-12-13');
  assert.equal(parseSheetIsoDate('2026-12-13 20:30:00 +00:00'), '2026-12-14');
  assert.equal(parseSheetIsoDate('2026-12-13 10:30:00+07'), '2026-12-13');
  assert.equal(parseSheetIsoDate('13/12/2026 10:30 XX', 'DMY'), '');
  const warn = t.mock.method(console, 'warn', () => {});
  const rows = parseRaceRowsFromCsv('Mã ý tưởng,Ngày gửi,Đơn vị\nA,2026-12-13,QA\nB,không rõ,QA\nC,,QA');
  assert.deepEqual(rows.map(r => r.ideaCode), ['A']);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments.join(' '), /1 .*B/);
});
