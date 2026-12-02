'use strict';

const express = require('express');
const multer = require('multer');
const { requireAuth, requireFeature } = require('../auth/authMiddleware');
const { hasFeature } = require('../auth/featureRegistry');
const { createNotificationForUsers } = require('../notifications/notificationRepository');
const { encrypt, decrypt } = require('./hrAssetSecrets');
const { parseAssetsWorkbook, normalize: normalizeImport } = require('./hrAssetImport');

const KINDS = new Set(['computer', 'phone', 'sim', 'other']);
const STATUSES = new Set(['stock', 'assigned', 'repair', 'lost', 'retired']);
const ACCOUNT_KINDS = new Set(['icloud', 'telegram', 'zalo', 'email', 'facebook']);
const CODE_RE = /^[^\u0000-\u001f\u007f]{1,64}$/u;
const clean = value => String(value ?? '').trim();
const codeOf = value => clean(value).toUpperCase();
const DETAIL_FIELDS = ['imei', 'simOwner'];
function detailsOf(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(DETAIL_FIELDS.map(field => [field, clean(value[field]).slice(0, 200)]));
}
const publicRow = row => row && ({
  code: row.code, kind: row.kind, name: row.name, serialNumber: row.serial_number,
  branch: row.branch, conditionNote: row.condition_note, status: row.status,
  holderEmployeeId: row.holder_employee_id == null ? null : String(row.holder_employee_id),
  holderName: row.holder_name || '', version: row.version,
  updatedAt: row.updated_at, deletedAt: row.deleted_at,
  details: Object.fromEntries(DETAIL_FIELDS.map(field => [field, row.details?.[field] || '']))
});
const snapshot = row => ({ code: row.code, kind: row.kind, name: row.name,
  serialNumber: row.serial_number, branch: row.branch, conditionNote: row.condition_note,
  status: row.status, holderEmployeeId: row.holder_employee_id, deletedAt: row.deleted_at, details: row.details });
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

function createHrAssetRoutes({ pool, notify = createNotificationForUsers, logger = console } = {}) {
  const router = express.Router();
  const db = () => pool || require('../db/pool').getPool();
  const view = [requireAuth, requireFeature('hr.assets.view')];
  const manage = [requireAuth, requireFeature('hr.assets.manage'), (req, res, next) =>
    req.user.vaiTro === 'Quản lý' ? next() : res.status(403).json({
      code: 'ASSET_MANAGER_ONLY', error: 'Chỉ Quản lý được ghi nhận bàn giao thiết bị.'
    })];
  const secretsManage = [requireAuth, requireFeature('hr.assets.secrets'), (req, res, next) =>
    req.user.vaiTro === 'Quản lý' ? next() : res.status(403).json({
      code: 'ASSET_MANAGER_ONLY', error: 'Chỉ Quản lý được xem hoặc đổi mật khẩu thiết bị.'
    })];
  const importUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2 } });
  const readImportFile = (req, res, next) => importUpload.single('file')(req, res, error => {
    if (!error) return next();
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({ code: tooLarge ? 'ASSET_IMPORT_TOO_LARGE' : 'ASSET_IMPORT_UPLOAD_FAILED',
      error: tooLarge ? 'File vượt quá 10 MB.' : 'Không đọc được file tải lên.' });
  });

  async function transactional(work) {
    const client = await db().connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  const handle = fn => async (req, res) => {
    try { const result = await fn(req); res.json(result); }
    catch (error) {
      if (!error.status) logger.error('[HR assets]', error);
      res.status(error.status || 500).json({ code: error.code || 'ASSET_ERROR', error: error.status ? error.message : 'Không thể xử lý thiết bị.' });
    }
  };
  async function getLocked(client, code) {
    const { rows } = await client.query('SELECT * FROM hr_assets WHERE code=$1 FOR UPDATE', [code]);
    if (!rows.length) throw fail(404, 'ASSET_NOT_FOUND', 'Không tìm thấy thiết bị.');
    return rows[0];
  }
  async function log(client, req, action, before, after, note = '') {
    await client.query(`INSERT INTO hr_asset_events
      (asset_code, action, actor_user_id, from_employee_id, to_employee_id, from_status, to_status, note, before_data, after_data)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb)`,
    [after.code, action, req.user.id, before?.holder_employee_id || null, after.holder_employee_id || null,
      before?.status || null, after.status, note, before ? JSON.stringify(snapshot(before)) : null, JSON.stringify(snapshot(after))]);
  }
  async function holder(client, employeeId, branch) {
    if (!/^[1-9]\d*$/.test(String(employeeId))) throw fail(400, 'INVALID_EMPLOYEE', 'Chọn nhân sự hợp lệ.');
    const { rows } = await client.query(`SELECT id, ho_ten, branch FROM hr_employees
      WHERE id=$1 AND is_active AND employment_status='active'`, [employeeId]);
    if (!rows.length) throw fail(400, 'INVALID_EMPLOYEE', 'Nhân sự không còn hoạt động.');
    if (rows[0].branch !== branch) throw fail(400, 'BRANCH_MISMATCH', 'Thiết bị và nhân sự phải cùng cơ sở.');
    return rows[0];
  }
  async function notifyHolders(client, asset, fromId, toId, action) {
    const ids = [...new Set([fromId, toId].filter(Boolean).map(String))];
    if (!ids.length) return;
    const { rows } = await client.query(`SELECT id, hr_employee_id FROM app_users WHERE hr_employee_id = ANY($1::bigint[])
      AND NOT is_deleted AND trang_thai='Đang hoạt động'`, [ids]);
    if (!rows.length) return;
    const oldIds = rows.filter(row => String(row.hr_employee_id) === String(fromId)).map(row => row.id);
    const newIds = rows.filter(row => String(row.hr_employee_id) === String(toId)).map(row => row.id);
    if (oldIds.length) await notify(oldIds, { type: 'hr_asset', title: 'Thiết bị đã được thu hồi',
      message: `${asset.code} đã được thu hồi khỏi hồ sơ bàn giao của bạn.`, relatedType: 'hr_asset', relatedId: asset.code }, { db: client });
    if (newIds.length) await notify(newIds, { type: 'hr_asset', title: 'Bàn giao thiết bị',
      message: `${asset.code} đã được bàn giao cho bạn và ghi vào hồ sơ thiết bị.`, relatedType: 'hr_asset', relatedId: asset.code }, { db: client });
  }

  router.get('/api/hr/assets', ...view, handle(async req => {
    const requestedLimit = Number(req.query.limit);
    const limit = Number.isFinite(requestedLimit) ? Math.min(60, Math.max(1, Math.floor(requestedLimit))) : 30;
    const q = clean(req.query.q).slice(0, 100);
    const status = clean(req.query.status);
    const branch = clean(req.query.branch);
    const employeeId = clean(req.query.employeeId);
    const cursor = codeOf(req.query.cursor);
    const deleted = clean(req.query.deleted);
    if (status && !STATUSES.has(status)) throw fail(400, 'INVALID_FILTER', 'Trạng thái không hợp lệ.');
    if (branch && !['hanoi', 'saigon'].includes(branch)) throw fail(400, 'INVALID_FILTER', 'Cơ sở không hợp lệ.');
    if (employeeId && employeeId !== 'unassigned' && !/^[1-9]\d*$/.test(employeeId)) throw fail(400, 'INVALID_FILTER', 'Nhân sự không hợp lệ.');
    if (deleted && deleted !== 'true') throw fail(400, 'INVALID_FILTER', 'Bộ lọc thùng rác không hợp lệ.');
    const { rows } = await db().query(`SELECT a.*, e.ho_ten AS holder_name
      FROM hr_assets a LEFT JOIN hr_employees e ON e.id=a.holder_employee_id
      WHERE ($1='' OR a.code ILIKE '%' || $1 || '%' OR a.name ILIKE '%' || $1 || '%'
        OR a.serial_number ILIKE '%' || $1 || '%' OR e.ho_ten ILIKE '%' || $1 || '%'
        OR a.details->>'imei' ILIKE '%' || $1 || '%')
        AND ($2='' OR a.status=$2) AND ($3='' OR a.branch=$3) AND a.code>$4
        AND (($7='true') = (a.deleted_at IS NOT NULL))
        AND ($5='' OR ($5='unassigned' AND a.holder_employee_id IS NULL)
          OR ($5<>'unassigned' AND a.holder_employee_id::text=$5))
      ORDER BY a.code LIMIT $6`, [q, status, branch, cursor, employeeId, limit + 1, deleted]);
    return { items: rows.slice(0, limit).map(publicRow), nextCursor: rows.length > limit ? rows[limit - 1].code : null };
  }));

  router.get('/api/hr/assets/people', ...view, handle(async req => {
    const branch = clean(req.query.branch);
    if (branch && !['hanoi', 'saigon'].includes(branch)) throw fail(400, 'INVALID_FILTER', 'Cơ sở không hợp lệ.');
    const { rows } = await db().query(`SELECT e.id, e.ho_ten, e.bo_phan, e.chuc_vu, e.branch,
      (e.is_active AND e.employment_status='active') AS can_receive,
      COALESCE(counts.asset_count, 0)::int AS asset_count,
      COALESCE(counts.devices, '[]'::jsonb) AS devices,
      COALESCE(accounts.account_count, 0)::int AS account_count,
      COALESCE(accounts.account_logins, '{}'::jsonb) AS account_logins FROM hr_employees e
      LEFT JOIN (SELECT holder_employee_id, count(*) AS asset_count,
        jsonb_agg(jsonb_build_object('code',code,'kind',kind,'name',name,'serialNumber',serial_number,
          'imei',details->>'imei','simOwner',details->>'simOwner','conditionNote',condition_note) ORDER BY code) AS devices FROM hr_assets
        WHERE holder_employee_id IS NOT NULL AND deleted_at IS NULL GROUP BY holder_employee_id) counts ON counts.holder_employee_id=e.id
      LEFT JOIN (SELECT employee_id, count(*) AS account_count,
        jsonb_object_agg(kind, jsonb_build_object('login',login,'hasPassword',encrypted_password IS NOT NULL,'note',note)) AS account_logins
        FROM hr_person_accounts
        GROUP BY employee_id) accounts ON accounts.employee_id=e.id
      WHERE (e.is_active AND e.employment_status='active' OR counts.asset_count > 0 OR accounts.account_count > 0)
        AND ($1='' OR e.branch=$1)
      ORDER BY e.ho_ten, e.id LIMIT 1000`, [branch]);
    const unassigned = await db().query(`SELECT count(*)::int AS count FROM hr_assets
      WHERE holder_employee_id IS NULL AND deleted_at IS NULL AND ($1='' OR branch=$1)`, [branch]);
    return { items: rows.map(row => ({ id: String(row.id), name: row.ho_ten, department: row.bo_phan,
      jobTitle: row.chuc_vu,
      branch: row.branch, assetCount: row.asset_count, devices: row.devices,
      accountCount: row.account_count, accountLogins: row.account_logins,
      canReceive: row.can_receive })), unassignedCount: unassigned.rows[0].count };
  }));

  // Historical workbook import is preview-first and insert-only: existing records are never overwritten.
  router.post('/api/hr/assets/import', ...manage, ...secretsManage, readImportFile, handle(async req => {
    if (!req.file) throw fail(400, 'ASSET_IMPORT_MISSING', 'Chọn file Excel trước.');
    if (!/\.xlsx$/i.test(String(req.file.originalname || ''))) throw fail(400, 'ASSET_IMPORT_BAD_TYPE', 'Chỉ nhận file .xlsx.');
    const source = parseAssetsWorkbook(req.file.buffer);
    const { rows: employeeRows } = await db().query(`SELECT id,ho_ten,branch FROM hr_employees`);
    const employeesByName = new Map();
    for (const employee of employeeRows) {
      const key = normalizeImport(employee.ho_ten);
      if (!employeesByName.has(key)) employeesByName.set(key, []);
      employeesByName.get(key).push(employee);
    }
    const resolve = name => {
      const matches = employeesByName.get(normalizeImport(name)) || [];
      return matches.length === 1 ? matches[0] : null;
    };
    const simAssets = source.sims.map(item => {
      const employee = resolve(item.holderName);
      const branch = item.region === 'SG' ? 'saigon' : item.region === 'HN' ? 'hanoi' : employee?.branch;
      return { code: `SIM-${item.phone.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`.slice(0, 64), kind: 'sim',
        name: item.simOwner || 'SIM doanh nghiệp', serialNumber: item.phone, branch,
        holderEmployeeId: employee?.id || null, holderBranch: employee?.branch || null, holderName: item.holderName,
        conditionNote: [item.history, item.note].filter(Boolean).join(' · ').slice(0, 1000),
        details: { simOwner: item.simOwner || '' }, row: item.row, matched: !item.holderName || !!employee };
    });
    const computerAssets = source.computers.map(item => {
      const employee = resolve(item.holderName);
      return { code: item.code.toUpperCase().slice(0, 64), kind: 'computer', name: item.code,
        serialNumber: '', branch: employee?.branch || 'hanoi', holderEmployeeId: employee?.id || null,
        holderName: item.holderName, conditionNote: [item.history, item.accessory, item.note].filter(Boolean).join(' · ').slice(0, 1000),
        details: {}, row: item.row, matched: !item.holderName || !!employee };
    });
    const phoneAssets = source.accounts.flatMap(item => {
      const digits = item.phone.match(/\d{14,17}/)?.[0];
      if (!digits) return [];
      const employee = resolve(item.primaryHolder) || resolve(item.temporaryHolder);
      const branch = employee?.branch || 'hanoi';
      const name = item.phone.replace(/\s+/g, ' ').slice(0, 200) || 'Điện thoại';
      return [{ code: `IMEI-${digits}`, kind: 'phone', name, serialNumber: digits, branch,
        holderEmployeeId: employee?.id || null, holderName: item.primaryHolder || item.temporaryHolder,
        conditionNote: [item.history, item.note].filter(Boolean).join(' · ').slice(0, 1000), details: { imei: digits, simOwner: item.simOwner || '' },
        row: item.row, matched: !(item.primaryHolder || item.temporaryHolder) || !!employee }];
    });
    const byCode = new Map();
    const duplicateAssetCodes = new Set();
    for (const asset of [...simAssets, ...computerAssets, ...phoneAssets]) {
      if (!asset.code || !asset.branch || !['hanoi', 'saigon'].includes(asset.branch)) { asset.invalid = true; continue; }
      const key = asset.code.toUpperCase();
      if (byCode.has(key)) duplicateAssetCodes.add(key); else byCode.set(key, asset);
    }
    const accountCandidates = new Map();
    const kinds = [['icloud','icloudLogin','icloudPassword'], ['telegram','telegramLogin',null], ['zalo','zaloLogin','zaloPassword'],
      ['email','emailLogin','emailPassword'], ['facebook','facebookLogin','facebookPassword']];
    for (const item of source.accounts) for (const holderName of [item.primaryHolder, item.temporaryHolder].filter(Boolean)) {
      const employee = resolve(holderName);
      if (!employee) continue;
      for (const [kind, loginField, passwordField] of kinds) {
        const login = item[loginField];
        if (!login) continue;
        const password = passwordField ? item[passwordField] : '';
        const key = `${employee.id}:${kind}`;
        const candidate = { employeeId: String(employee.id), kind, login, password, sourceRow: item.row };
        if (!accountCandidates.has(key)) accountCandidates.set(key, candidate);
        else {
          const prior = accountCandidates.get(key);
          if (prior.login !== login || prior.password !== password) prior.conflict = true;
        }
      }
    }
    const existingAssets = await db().query(`SELECT code,kind,name,serial_number,branch,condition_note,details,
      status,holder_employee_id,version,deleted_at FROM hr_assets`);
    const existingAssetMap = new Map(existingAssets.rows.map(row => [row.code.toUpperCase(), row]));
    const existingCodes = new Set(existingAssetMap.keys());
    const existingAccounts = await db().query('SELECT employee_id,kind,login FROM hr_person_accounts');
    const existingAccountMap = new Map(existingAccounts.rows.map(row => [`${row.employee_id}:${row.kind}`, row.login]));
    const assets = [...byCode.values()];
    const plannedAssets = assets.filter(asset => !asset.invalid && !duplicateAssetCodes.has(asset.code.toUpperCase()) && !existingCodes.has(asset.code.toUpperCase()));
    const plannedReassignments = assets.filter(asset => {
      if (asset.invalid || duplicateAssetCodes.has(asset.code.toUpperCase()) || asset.kind !== 'sim' || !asset.holderEmployeeId) return false;
      const existing = existingAssetMap.get(asset.code.toUpperCase());
      return existing?.kind === 'sim' && existing.status === 'stock' && existing.holder_employee_id == null &&
        existing.deleted_at == null && existing.branch === asset.branch && existing.branch === asset.holderBranch;
    });
    const accountList = [...accountCandidates.values()];
    const plannedAccounts = accountList.filter(item => !item.conflict && !existingAccountMap.has(`${item.employeeId}:${item.kind}`));
    const sameExistingAccounts = accountList.filter(item => existingAccountMap.get(`${item.employeeId}:${item.kind}`) === item.login && !item.conflict).length;
    const unmatchedAccountHolders = source.accounts.reduce((count, item) => count +
      [item.primaryHolder, item.temporaryHolder].filter(name => name && !resolve(name)).length, 0);
    const unmatchedDeviceHolders = [...source.sims, ...source.computers].reduce((count, item) =>
      count + (item.holderName && !resolve(item.holderName) ? 1 : 0), 0);
    const summary = { assets: plannedAssets.length, reassignedAssets: plannedReassignments.length, accounts: plannedAccounts.length,
      existingAssets: assets.filter(item => existingCodes.has(item.code.toUpperCase())).length,
      existingAccounts: sameExistingAccounts,
      duplicateOrConflictingAssets: duplicateAssetCodes.size + assets.filter(item => item.invalid).length,
      accountConflicts: accountList.filter(item => item.conflict).length,
      accountAlreadyDifferent: accountList.filter(item => existingAccountMap.has(`${item.employeeId}:${item.kind}`) && existingAccountMap.get(`${item.employeeId}:${item.kind}`) !== item.login).length,
      unmatchedAccountHolders, unmatchedDeviceHolders };
    const unmatchedNames = new Map();
    const recordUnmatched = (name, row, type) => {
      if (!name || resolve(name)) return;
      const key = normalizeImport(name);
      if (!unmatchedNames.has(key)) unmatchedNames.set(key, { name, rows: [], types: [] });
      const item = unmatchedNames.get(key);
      if (!item.rows.includes(row)) item.rows.push(row);
      if (!item.types.includes(type)) item.types.push(type);
    };
    for (const item of source.sims) recordUnmatched(item.holderName, item.row, 'SIM');
    for (const item of source.computers) recordUnmatched(item.holderName, item.row, 'Máy tính');
    for (const item of source.accounts) {
      recordUnmatched(item.primaryHolder, item.row, 'Người cầm chính');
      recordUnmatched(item.temporaryHolder, item.row, 'Người cầm tạm');
    }
    const unmatched = [...unmatchedNames.values()].slice(0, 100);
    if (req.query.apply !== '1') return { preview: true, summary, unmatched };
    const result = await transactional(async client => {
      let importedAssets = 0, reassignedAssets = 0, importedAccounts = 0;
      for (const asset of plannedAssets) {
        const status = asset.holderEmployeeId ? 'assigned' : 'stock';
        const { rows } = await client.query(`INSERT INTO hr_assets(code,kind,name,serial_number,branch,condition_note,details,status,holder_employee_id)
          VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9) ON CONFLICT(code) DO NOTHING RETURNING *`,
        [asset.code, asset.kind, asset.name, asset.serialNumber, asset.branch, asset.conditionNote,
          JSON.stringify(asset.details), status, asset.holderEmployeeId]);
        if (!rows.length) continue;
        await log(client, req, 'created', null, rows[0], `Nhập Excel · dòng ${asset.row}`);
        importedAssets += 1;
      }
      for (const asset of plannedReassignments) {
        const before = existingAssetMap.get(asset.code.toUpperCase());
        const { rows } = await client.query(`UPDATE hr_assets SET holder_employee_id=$2,status='assigned',
          version=version+1,updated_at=now() WHERE code=$1 AND kind='sim' AND holder_employee_id IS NULL
          AND status='stock' AND deleted_at IS NULL AND branch=$3 AND version=$4 RETURNING *`,
        [asset.code, asset.holderEmployeeId, asset.branch, before.version]);
        if (!rows.length) continue;
        await log(client, req, 'assigned', before, rows[0], `Đối soát từ Excel · dòng ${asset.row}`);
        reassignedAssets += 1;
      }
      for (const account of plannedAccounts) {
        const encrypted = account.password ? encrypt(account.password, 'person:'+account.employeeId, account.kind) : null;
        const { rows } = await client.query(`INSERT INTO hr_person_accounts(employee_id,kind,login,note,encrypted_password,updated_by)
          VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(employee_id,kind) DO NOTHING RETURNING *`,
        [account.employeeId, account.kind, account.login, 'Nhập từ file Excel', encrypted, req.user.id]);
        if (!rows.length) continue;
        await client.query(`INSERT INTO hr_person_account_events(employee_id,kind,action,actor_user_id,new_login,note)
          VALUES($1,$2,'saved',$3,$4,$5)`, [account.employeeId, account.kind, req.user.id, account.login, 'Nhập từ file Excel']);
        importedAccounts += 1;
      }
      return { importedAssets, reassignedAssets, importedAccounts };
    });
    return { preview: false, summary, result, unmatched };
  }));

  const personId = value => {
    if (!/^[1-9]\d*$/.test(String(value))) throw fail(400, 'INVALID_EMPLOYEE', 'Nhân sự không hợp lệ.');
    return String(value);
  };
  const accountKind = value => {
    if (!ACCOUNT_KINDS.has(value)) throw fail(400, 'INVALID_ACCOUNT_KIND', 'Loại tài khoản không hợp lệ.');
    return value;
  };
  const accountRow = row => ({ kind: row.kind, login: row.login, note: row.note,
    hasPassword: Boolean(row.encrypted_password), version: row.version, updatedAt: row.updated_at });
  async function personExists(client, id) {
    const { rows } = await client.query('SELECT id FROM hr_employees WHERE id=$1', [id]);
    if (!rows.length) throw fail(404, 'EMPLOYEE_NOT_FOUND', 'Không tìm thấy nhân sự.');
  }
  router.get('/api/hr/assets/people/:id/accounts', ...view, handle(async req => {
    const id = personId(req.params.id);
    await personExists(db(), id);
    const [accounts, events] = await Promise.all([
      db().query(`SELECT kind,login,note,encrypted_password,version,updated_at FROM hr_person_accounts
        WHERE employee_id=$1 ORDER BY kind`, [id]),
      db().query(`SELECT e.id,e.kind,e.action,e.old_login,e.new_login,e.note,e.recorded_at,
        u.ho_ten AS actor FROM hr_person_account_events e JOIN app_users u ON u.id=e.actor_user_id
        WHERE e.employee_id=$1 ORDER BY e.id DESC LIMIT 50`, [id])
    ]);
    return { items: accounts.rows.map(accountRow), history: events.rows.map(row => ({
      id: String(row.id), kind: row.kind, action: row.action, oldLogin: row.old_login,
      newLogin: row.new_login, note: row.note, actor: row.actor, recordedAt: row.recorded_at
    })) };
  }));
  router.put('/api/hr/assets/people/:id/accounts/:kind', ...manage, handle(async req => {
    const id = personId(req.params.id), kind = accountKind(req.params.kind);
    const login = clean(req.body.login), note = clean(req.body.note);
    if (!login || login.length > 200 || note.length > 1000 ||
        (req.body.password !== undefined && (typeof req.body.password !== 'string' || req.body.password.length > 512)))
      throw fail(400, 'INVALID_ACCOUNT', 'Nhập tài khoản hợp lệ.');
    if (req.body.password !== undefined && !hasFeature(req.user, 'hr.assets.secrets'))
      throw fail(403, 'ACCOUNT_SECRET_FORBIDDEN', 'Bạn không có quyền đổi mật khẩu tài khoản.');
    const expected = req.body.expectedVersion == null ? null : Number(req.body.expectedVersion);
    if (expected !== null && (!Number.isSafeInteger(expected) || expected < 1))
      throw fail(400, 'INVALID_VERSION', 'Phiên bản tài khoản không hợp lệ.');
    const encrypted = req.body.password ? encrypt(req.body.password, 'person:'+id, kind) : null;
    return transactional(async client => {
      await personExists(client, id);
      const { rows } = await client.query(`SELECT * FROM hr_person_accounts
        WHERE employee_id=$1 AND kind=$2 FOR UPDATE`, [id, kind]);
      const before = rows[0];
      if ((before?.version || null) !== expected)
        throw fail(409, 'ACCOUNT_CHANGED', 'Tài khoản đã được thay đổi. Vui lòng mở lại hồ sơ.');
      const result = before ? await client.query(`UPDATE hr_person_accounts SET login=$3,note=$4,
        encrypted_password=CASE WHEN $5::boolean THEN $6 ELSE encrypted_password END,
        version=version+1,updated_by=$7,updated_at=now()
        WHERE employee_id=$1 AND kind=$2 RETURNING *`,
      [id, kind, login, note, req.body.password !== undefined, encrypted, req.user.id])
        : await client.query(`INSERT INTO hr_person_accounts
          (employee_id,kind,login,note,encrypted_password,updated_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
        [id, kind, login, note, encrypted, req.user.id]);
      await client.query(`INSERT INTO hr_person_account_events
        (employee_id,kind,action,actor_user_id,old_login,new_login,note) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [id, kind, req.body.password !== undefined ? 'password_changed' : 'saved', req.user.id,
        before?.login || '', login, note]);
      return { account: accountRow(result.rows[0]) };
    });
  }));
  router.delete('/api/hr/assets/people/:id/accounts/:kind', ...manage, handle(async req => {
    const id = personId(req.params.id), kind = accountKind(req.params.kind);
    const expected = Number(req.body.expectedVersion);
    if (!Number.isSafeInteger(expected) || expected < 1)
      throw fail(400, 'INVALID_VERSION', 'Thiếu phiên bản tài khoản.');
    return transactional(async client => {
      const { rows } = await client.query(`DELETE FROM hr_person_accounts
        WHERE employee_id=$1 AND kind=$2 AND version=$3 RETURNING login`, [id, kind, expected]);
      if (!rows.length) throw fail(409, 'ACCOUNT_CHANGED', 'Tài khoản đã được thay đổi. Vui lòng mở lại hồ sơ.');
      await client.query(`INSERT INTO hr_person_account_events
        (employee_id,kind,action,actor_user_id,old_login) VALUES($1,$2,'cleared',$3,$4)`,
      [id, kind, req.user.id, rows[0].login]);
      return { ok: true };
    });
  }));
  router.get('/api/hr/assets/people/:id/accounts/:kind/password', ...secretsManage,
    (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, handle(async req => {
      const id = personId(req.params.id), kind = accountKind(req.params.kind);
      return transactional(async client => {
        const { rows } = await client.query(`SELECT encrypted_password FROM hr_person_accounts
          WHERE employee_id=$1 AND kind=$2`, [id, kind]);
        if (!rows.length || !rows[0].encrypted_password)
          throw fail(404, 'SECRET_NOT_FOUND', 'Tài khoản này chưa có mật khẩu.');
        const value = decrypt(rows[0].encrypted_password, 'person:'+id, kind);
        await client.query(`INSERT INTO hr_person_account_events(employee_id,kind,action,actor_user_id)
          VALUES($1,$2,'revealed',$3)`, [id, kind, req.user.id]);
        return { value };
      });
    }));

  router.get('/api/hr/assets/:code/events', ...view, handle(async req => {
    const code = codeOf(req.params.code);
    const beforeId = req.query.beforeId == null ? null : Number(req.query.beforeId);
    if (beforeId !== null && (!Number.isSafeInteger(beforeId) || beforeId < 1))
      throw fail(400, 'INVALID_CURSOR', 'Mốc lịch sử không hợp lệ.');
    const { rows } = await db().query(`SELECT h.*, actor.ho_ten AS actor_name,
      old.ho_ten AS from_name, next.ho_ten AS to_name FROM hr_asset_events h
      JOIN app_users actor ON actor.id=h.actor_user_id
      LEFT JOIN hr_employees old ON old.id=h.from_employee_id
      LEFT JOIN hr_employees next ON next.id=h.to_employee_id
      WHERE h.asset_code=$1 AND ($2::bigint IS NULL OR h.id<$2)
      ORDER BY h.id DESC LIMIT 51`, [code, beforeId]);
    return { items: rows.slice(0, 50).map(eventRow), nextCursor: rows.length > 50 ? String(rows[49].id) : null };
  }));

  function eventRow(row) {
    return { id: String(row.id), action: row.action, actor: row.actor_name,
      fromName: row.from_name || '', toName: row.to_name || '', fromStatus: row.from_status,
      toStatus: row.to_status, note: row.note, before: row.before_data, after: row.after_data,
      recordedAt: row.recorded_at };
  }

  router.get('/api/hr/assets/:code', ...view, handle(async req => {
    const code = codeOf(req.params.code);
    const [asset, history] = await Promise.all([
      db().query(`SELECT a.*, e.ho_ten AS holder_name
        FROM hr_assets a LEFT JOIN hr_employees e
        ON e.id=a.holder_employee_id WHERE a.code=$1`, [code]),
      db().query(`SELECT h.*, actor.ho_ten AS actor_name, old.ho_ten AS from_name, next.ho_ten AS to_name
        FROM hr_asset_events h JOIN app_users actor ON actor.id=h.actor_user_id
        LEFT JOIN hr_employees old ON old.id=h.from_employee_id
        LEFT JOIN hr_employees next ON next.id=h.to_employee_id
        WHERE h.asset_code=$1 ORDER BY h.id DESC LIMIT 51`, [code])
    ]);
    if (!asset.rows.length) throw fail(404, 'ASSET_NOT_FOUND', 'Không tìm thấy thiết bị.');
    return { asset: publicRow(asset.rows[0]), history: history.rows.slice(0, 50).map(eventRow),
      nextEventCursor: history.rows.length > 50 ? String(history.rows[49].id) : null };
  }));

  router.post('/api/hr/assets', ...manage, handle(async req => {
    const code = codeOf(req.body.code);
    const kind = clean(req.body.kind) || 'computer';
    const branch = clean(req.body.branch);
    const name = clean(req.body.name);
    const serial = clean(req.body.serialNumber);
    if (!CODE_RE.test(code) || !KINDS.has(kind) || !['hanoi', 'saigon'].includes(branch) || !name || name.length > 200 || serial.length > 120)
      throw fail(400, 'INVALID_ASSET', 'Nhập mã máy, tên, loại và cơ sở hợp lệ.');
    try {
      const row = await transactional(async client => {
        const { rows } = await client.query(`INSERT INTO hr_assets(code,kind,name,serial_number,branch,condition_note,details)
          VALUES($1,$2,$3,$4,$5,$6,$7::jsonb) RETURNING *`, [code, kind, name, serial, branch,
          clean(req.body.conditionNote).slice(0, 1000), JSON.stringify(detailsOf(req.body.details))]);
        await log(client, req, 'created', null, rows[0]);
        return rows[0];
      });
      return { asset: publicRow(row) };
    } catch (error) {
      if (error.code === '23505') throw fail(409, 'ASSET_EXISTS', 'Mã máy đã tồn tại.');
      throw error;
    }
  }));

  async function change(req, action) {
    const code = codeOf(req.params.code);
    const expectedVersion = Number(req.body.expectedVersion);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) throw fail(400, 'INVALID_VERSION', 'Thiếu phiên bản thiết bị.');
    return transactional(async client => {
      const before = await getLocked(client, code);
      if (before.version !== expectedVersion) throw fail(409, 'ASSET_CHANGED', 'Thiết bị đã được cập nhật. Vui lòng mở lại hồ sơ.');
      if (before.deleted_at && action !== 'restore') throw fail(409, 'ASSET_ARCHIVED', 'Thiết bị đang ở thùng rác. Hãy khôi phục trước khi thao tác.');
      let after, eventAction = action;
      const note = clean(req.body.note).slice(0, 1000);
      if (action === 'archive' || action === 'restore') {
        if (action === 'archive' && before.holder_employee_id) throw fail(400, 'ASSET_ASSIGNED', 'Thu hồi thiết bị trước khi đưa vào thùng rác.');
        if (action === 'restore' && !before.deleted_at) throw fail(400, 'NO_CHANGE', 'Thiết bị chưa ở thùng rác.');
        const { rows } = await client.query(`UPDATE hr_assets SET deleted_at=$2,
          version=version+1, updated_at=now() WHERE code=$1 RETURNING *`,
        [code, action === 'archive' ? new Date() : null]);
        after = rows[0]; eventAction = action === 'archive' ? 'archived' : 'restored';
      } else if (action === 'edited') {
        const name = clean(req.body.name);
        const kind = clean(req.body.kind);
        const serial = clean(req.body.serialNumber);
        if (!name || name.length > 200 || !KINDS.has(kind) || serial.length > 120) throw fail(400, 'INVALID_ASSET', 'Thông tin thiết bị không hợp lệ.');
        const { rows } = await client.query(`UPDATE hr_assets SET name=$2, kind=$3, serial_number=$4,
          condition_note=$5, details=$6::jsonb, version=version+1, updated_at=now() WHERE code=$1 RETURNING *`,
        [code, name, kind, serial, clean(req.body.conditionNote).slice(0, 1000),
          JSON.stringify(req.body.details === undefined ? before.details : detailsOf(req.body.details))]);
        after = rows[0];
      } else if (action === 'move') {
        const toId = req.body.employeeId == null || req.body.employeeId === '' ? null : String(req.body.employeeId);
        if (toId === String(before.holder_employee_id || '')) throw fail(400, 'NO_CHANGE', 'Thiết bị đã thuộc nhân sự này.');
        if (toId) {
          if (['retired', 'lost', 'repair'].includes(before.status)) throw fail(400, 'INVALID_TRANSITION', 'Đưa thiết bị về kho trước khi bàn giao.');
          await holder(client, toId, before.branch);
        } else if (!before.holder_employee_id) throw fail(400, 'NO_CHANGE', 'Thiết bị chưa được bàn giao.');
        eventAction = toId ? (before.holder_employee_id ? 'transferred' : 'assigned') : 'returned';
        const { rows } = await client.query(`UPDATE hr_assets SET holder_employee_id=$2,
          status=$3, version=version+1, updated_at=now() WHERE code=$1 RETURNING *`,
        [code, toId, toId ? 'assigned' : 'stock']);
        after = rows[0];
      } else {
        const status = clean(req.body.status);
        if (!STATUSES.has(status) || status === 'assigned' || status === before.status)
          throw fail(400, 'INVALID_TRANSITION', 'Trạng thái mới không hợp lệ.');
        if (before.holder_employee_id) throw fail(400, 'INVALID_TRANSITION', 'Thu hồi thiết bị trước khi đổi trạng thái.');
        const { rows } = await client.query(`UPDATE hr_assets SET status=$2,
          version=version+1, updated_at=now() WHERE code=$1 RETURNING *`, [code, status]);
        after = rows[0];
        eventAction = 'status_changed';
      }
      await log(client, req, eventAction, before, after, note);
      if (action === 'move') await notifyHolders(client, after, before.holder_employee_id, after.holder_employee_id, eventAction);
      return { asset: publicRow(after) };
    });
  }
  router.patch('/api/hr/assets/:code', ...manage, handle(req => change(req, 'edited')));
  router.post('/api/hr/assets/:code/move', ...manage, handle(req => change(req, 'move')));
  router.post('/api/hr/assets/:code/status', ...manage, handle(req => change(req, 'status')));
  router.post('/api/hr/assets/:code/archive', ...manage, handle(req => change(req, 'archive')));
  router.post('/api/hr/assets/:code/restore', ...manage, handle(req => change(req, 'restore')));
  return router;
}

module.exports = createHrAssetRoutes();
module.exports.createHrAssetRoutes = createHrAssetRoutes;
