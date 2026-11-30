'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { ensureHrAssetsSchema, FILENAME } = require('./ensureHrAssetsSchema');

test('ensureHrAssetsSchema applies only 0150 once and records it atomically', async () => {
  const db = new PGlite();
  const query = async (sql, params) => {
    if (String(sql).startsWith('-- Tai san nhan su:')) {
      await db.exec(sql);
      return { rows: [], rowCount: 0 };
    }
    return db.query(sql, params);
  };
  const pool = {
    query,
    connect: async () => ({ query, release() {} })
  };
  await db.exec(`CREATE TABLE schema_migrations(filename TEXT PRIMARY KEY);
    CREATE TABLE hr_employees(id BIGINT PRIMARY KEY);
    CREATE TABLE app_users(id UUID PRIMARY KEY);`);
  const logs = [];
  try {
    assert.deepEqual(await ensureHrAssetsSchema({ pool, logger: { log: value => logs.push(value) } }), {
      applied: [FILENAME]
    });
    assert.deepEqual(await ensureHrAssetsSchema({ pool, logger: { log: value => logs.push(value) } }), {
      applied: []
    });
    assert.equal((await db.query('SELECT count(*)::int AS n FROM schema_migrations WHERE filename=$1', [FILENAME])).rows[0].n, 1);
    assert.equal((await db.query("SELECT to_regclass('hr_assets') IS NOT NULL AS ok")).rows[0].ok, true);
    assert.equal(logs.length, 1);
  } finally {
    await db.close();
  }
});
