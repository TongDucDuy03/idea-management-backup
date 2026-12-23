const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.RATE_LIMIT_STORE = 'mongo';
const password = 'Strong-test-password!';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
let mongo, server, base, dir;

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'seal-'));
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require('../dist/models/User').default;
  await User.init();
  await User.create({ username: 'viewer', password, role: 'viewer' });
  const app = require('../dist/app').default;
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = 'http://127.0.0.1:' + server.address().port;
}, { timeout: 180000 });

after(async () => {
  delete process.env.COMPANY_SEAL_PATH;
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
  await fs.rm(dir, { recursive: true });
});

test('company seal: only for logged-in users, never cached, missing file is a clear 404', async () => {
  process.env.COMPANY_SEAL_PATH = path.join(dir, 'seal.png');
  await fs.writeFile(process.env.COMPANY_SEAL_PATH, png);
  const url = base + '/api/company-seal';
  assert.equal((await fetch(url)).status, 401);
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: process.env.CORS_ORIGIN },
    body: JSON.stringify({ username: 'viewer', password }),
  });
  const headers = { Cookie: login.headers.get('set-cookie').split(';')[0] };
  const ok = await fetch(url, { headers });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/png');
  assert.match(ok.headers.get('cache-control'), /no-store/);
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), png);
  process.env.COMPANY_SEAL_PATH = path.join(dir, 'missing.png');
  const missing = await fetch(url, { headers });
  assert.equal(missing.status, 404);
  assert.match((await missing.json()).message, /con dấu/);
});
