'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { getPool } = require('./pool');

const FILENAME = '0150_hr_assets.sql';

async function ensureHrAssetsSchema({ pool = getPool(), logger = console } = {}) {
  const client = await pool.connect();
  let applied = false;
  try {
    await client.query('BEGIN');
    try {
      // Serialize startup across Render instances and apply only this feature's DDL.
      await client.query("SELECT pg_advisory_xact_lock(hashtext('tokosi'), hashtext('hr_assets'))");
      const existing = await client.query(
        'SELECT 1 FROM schema_migrations WHERE filename=$1', [FILENAME]
      );
      if (!existing.rowCount) {
        const sql = fs.readFileSync(path.join(__dirname, 'migrations', FILENAME), 'utf8');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [FILENAME]);
        applied = true;
      }
      await client.query('COMMIT');
      if (applied) logger.log(`[db:migrate] Applied ${FILENAME} before HTTP startup`);
      return { applied: applied ? [FILENAME] : [] };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    client.release();
  }
}

module.exports = { ensureHrAssetsSchema, FILENAME };
