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

test('BE-11: Make realtime paginates legacy ideas missing submissionDate with and without upper bound', async () => {
  const db = await MongoMemoryServer.create();
  try {
    await mongoose.connect(db.getUri());
    const d1 = new Date('2026-12-10T00:00:00.000Z');
    const d2 = new Date('2026-12-15T00:00:00.000Z');
    await Idea.collection.insertMany([
      { ideaCode: 'NULL-1', department: 'QA', idea: 'No date 1' },
      { ideaCode: 'NULL-2', department: 'QA', idea: 'No date 2', submissionDate: null },
      { ideaCode: 'DATE-1', department: 'QA', idea: 'Has date 1', submissionDate: d1 },
      { ideaCode: 'DATE-2', department: 'QA', idea: 'Has date 2', submissionDate: d2 },
    ]);

    const page = options => fetchRealtimeData({ source: 'ideas', limit: 1, baseUrl: '', ...options });

    // Without `to` bound: walks all 4 docs without crashing or repeating
    const allCodes = [];
    let after;
    for (let i = 0; i < 6; i++) {
      const res = await page(after ? { after } : {});
      if (res.data.length === 0) break;
      allCodes.push(res.data[0].ideaCode);
      after = res.nextCursor;
    }
    assert.deepEqual(allCodes, ['NULL-1', 'NULL-2', 'DATE-1', 'DATE-2']);

    // A client that only stores the older ISO `cursor` must move past undated rows
    const legacyCodes = [];
    let since;
    for (let i = 0; i < 3; i++) {
      const res = await page(since ? { since: new Date(since), limit: 2 } : { limit: 2 });
      legacyCodes.push(res.data.map(row => row.ideaCode));
      assert.ok(res.cursor, 'legacy cursor is always returned');
      since = res.cursor;
    }
    assert.deepEqual(legacyCodes[0], ['NULL-1', 'NULL-2']);
    assert.deepEqual(legacyCodes[1], ['DATE-1', 'DATE-2']);

    // With `to=d1`: initial page with outer `$lte` excludes null submissionDates;
    // when starting from `after=null.<id>` with `to=d1`, finishes remaining nulls then dated rows <= d1
    const firstAll = await page({});
    assert.equal(firstAll.data[0].ideaCode, 'NULL-1');
    const boundedFromNull = await page({ after: firstAll.nextCursor, to: d1 });
    assert.equal(boundedFromNull.data[0].ideaCode, 'NULL-2');
    const boundedToDate = await page({ after: boundedFromNull.nextCursor, to: d1 });
    assert.equal(boundedToDate.data[0].ideaCode, 'DATE-1');
    const boundedEnd = await page({ after: boundedToDate.nextCursor, to: d1 });
    assert.equal(boundedEnd.data.length, 0);
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
});
