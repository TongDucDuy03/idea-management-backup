const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Idea = require('../dist/models/Idea').default;
const { getAllIdeas, getPublicIdeas } = require('../dist/controllers/ideaController');
const ImportSession = require('../dist/models/ImportSession').default;
const { fetchRealtimeData } = require('../dist/services/makeRealtimeService');

async function read(handler, query) {
  const response = {
    code: 200,
    status(code) { this.code = code; return this; },
    setHeader() {},
    json(body) { this.body = JSON.parse(JSON.stringify(body)); },
  };
  await handler({ query }, response);
  return response;
}

test('dashboard pages cover tied dates and older years without repeating rows after a concurrent insert', async () => {
  const db = await MongoMemoryServer.create();
  try {
    await mongoose.connect(db.getUri());
    const make = i => ({
      ideaCode: 'PAGE-' + i,
      department: 'QA',
      idea: 'Test',
      note: 'Internal',
      rewardAmount: 50000,
      submissionDate: new Date(i === 0 ? '2025-12-31' : '2026-01-01'),
    });
    await Idea.insertMany(Array.from({ length: 1001 }, (_, i) => make(i)));
    const legacy = await read(getPublicIdeas, {});
    assert.ok(Array.isArray(legacy.body));
    const first = await read(getPublicIdeas, { cursor: 'start' });
    assert.equal(first.code, 200);
    assert.ok(Array.isArray(first.body.ideas), 'cursor requests must include a continuation page');
    assert.equal(first.body.ideas.length, 1000);
    assert.ok(first.body.nextCursor);
    await Idea.create(make(1001));
    const last = await read(getPublicIdeas, { cursor: first.body.nextCursor });
    assert.equal(last.body.nextCursor, null);
    const rows = first.body.ideas.concat(last.body.ideas);
    assert.equal(rows.length, 1001);
    assert.equal(new Set(rows.map(row => row._id)).size, 1001);
    assert.ok(rows.some(row => row.ideaCode === 'PAGE-0'));
    assert.ok(rows.every(row => !('note' in row) && !('rewardAmount' in row)));
    assert.equal((await read(getPublicIdeas, { cursor: 'bad' })).code, 400);
    const admin = await read(getAllIdeas, { cursor: 'start' });
    assert.equal(admin.body.ideas.length, 1000);
    assert.equal(admin.body.ideas[0].rewardAmount, 50000);
    assert.equal((await read(getAllIdeas, { cursor: admin.body.nextCursor })).body.ideas.length, 2);
    assert.equal((await read(getAllIdeas, { page: '1', limit: '1' })).body.total, 1002);
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
});

test('Make import continuation respects timestamp ties, inclusive bounds and malformed cursors', async () => {
  const db = await MongoMemoryServer.create();
  try {
    await mongoose.connect(db.getUri());
    const date = new Date('2026-12-19T12:00:00.000Z');
    await ImportSession.insertMany(['a.xlsx', 'b.xlsx', 'c.xlsx'].map((fileName, i) => ({
      fileName, createdAt: i < 2 ? date : new Date(+date + 1000),
    })));
    const page = options => fetchRealtimeData({ source: 'imports', limit: 1, baseUrl: '', ...options });
    const first = await page({ from: date });
    const second = await page({ after: first.nextCursor, to: date });
    assert.equal(first.cursor, date.toISOString());
    assert.equal(first.data[0].fileName, 'a.xlsx');
    assert.equal(second.data[0].fileName, 'b.xlsx');
    assert.equal((await page({ after: second.nextCursor, to: date })).data.length, 0);
    assert.equal((await page({ since: date })).data[0].fileName, first.data[0].fileName);
    assert.equal((await page({ after: second.nextCursor })).data[0].fileName, 'c.xlsx');
    await assert.rejects(page({ after: 'bad' }), /invalid_after/);
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
});
