'use strict';

const XLSX = require('xlsx');

const text = value => {
  const result = String(value ?? '').trim();
  return /^(?:—|–|-|n\/a)$/i.test(result) ? '' : result;
};
const normalize = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

function readRows(sheet) {
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false });
}

function headerFor(rows, required) {
  const wanted = required.map(normalize);
  const index = rows.findIndex(row => {
    const headers = row.map(normalize);
    return wanted.every(value => headers.includes(value));
  });
  if (index < 0) throw Object.assign(new Error('Không nhận diện được tiêu đề trong file Excel.'), { status: 400, code: 'ASSET_IMPORT_BAD_TEMPLATE' });
  return { index, headers: rows[index].map(normalize) };
}

function column(headers, name, occurrence = 0) {
  const target = normalize(name);
  let seen = 0;
  for (let index = 0; index < headers.length; index += 1) {
    if (headers[index] !== target) continue;
    if (seen === occurrence) return index;
    seen += 1;
  }
  return -1;
}

function value(row, headers, name, occurrence = 0) {
  const index = column(headers, name, occurrence);
  return index < 0 ? '' : text(row[index]);
}

function rowsFrom(workbook, sheetName, required) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw Object.assign(new Error(`Thiếu sheet “${sheetName}”.`), { status: 400, code: 'ASSET_IMPORT_BAD_TEMPLATE' });
  const rows = readRows(sheet);
  const header = headerFor(rows, required);
  return { rows: rows.slice(header.index + 1), headers: header.headers, firstDataRow: header.index + 2 };
}

function parseAssetsWorkbook(buffer) {
  let workbook;
  try { workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false, bookVBA: false }); }
  catch { throw Object.assign(new Error('Không đọc được file Excel.'), { status: 400, code: 'ASSET_IMPORT_BAD_FILE' }); }

  const simSheet = rowsFrom(workbook, 'SIM DOANH NGHIỆP', ['KHU VỰC', 'SĐT', 'NGƯỜI CẦM']);
  const accountSheet = rowsFrom(workbook, 'DS TÀI KHOẢN', ['NHÓM', 'CHECK', 'NGƯỜI CẦM CHÍNH', 'EMEI ĐIỆN THOẠI']);
  const computerSheet = rowsFrom(workbook, 'DS MÁY TÍNH', ['NHÓM', 'TÊN MÁY', 'TÊN', 'CHECK']);

  const sims = simSheet.rows.map((row, index) => ({
    row: simSheet.firstDataRow + index, region: value(row, simSheet.headers, 'KHU VỰC').toUpperCase(),
    phone: value(row, simSheet.headers, 'SĐT'), holderName: value(row, simSheet.headers, 'NGƯỜI CẦM'),
    history: value(row, simSheet.headers, 'LỊCH SỬ CHUYỂN GIAO'),
    simOwner: value(row, simSheet.headers, 'CHỦ SIM'), note: value(row, simSheet.headers, 'NOTE')
  })).filter(item => item.phone);

  const accounts = accountSheet.rows.map((row, index) => ({
    row: accountSheet.firstDataRow + index, sourceCode: value(row, accountSheet.headers, 'MÃ GỐC') || value(row, accountSheet.headers, ''),
    group: value(row, accountSheet.headers, 'NHÓM'), check: value(row, accountSheet.headers, 'CHECK'),
    primaryHolder: value(row, accountSheet.headers, 'NGƯỜI CẦM CHÍNH'),
    temporaryHolder: value(row, accountSheet.headers, 'NGƯỜI CẦM TẠM'),
    history: value(row, accountSheet.headers, 'LỊCH SỬ CHUYỂN GIAO MÁY'),
    phone: value(row, accountSheet.headers, 'EMEI ĐIỆN THOẠI'),
    icloudLogin: value(row, accountSheet.headers, 'ICLOUD'),
    icloudPassword: value(row, accountSheet.headers, 'PASS ICLOUD'),
    telegramLogin: value(row, accountSheet.headers, 'TELE'),
    zaloLogin: value(row, accountSheet.headers, 'ZALO'),
    zaloPassword: value(row, accountSheet.headers, 'PASS'),
    emailLogin: value(row, accountSheet.headers, 'EMAIL'),
    emailPassword: value(row, accountSheet.headers, 'PASS', 1),
    facebookLogin: value(row, accountSheet.headers, 'FACEBOOK'),
    facebookPassword: value(row, accountSheet.headers, 'PASS', 2),
    simOwner: value(row, accountSheet.headers, 'CHỦ SIM'), note: value(row, accountSheet.headers, 'NOTE')
  })).filter(item => item.check || item.sourceCode || item.primaryHolder || item.temporaryHolder || item.phone ||
    item.icloudLogin || item.telegramLogin || item.zaloLogin || item.emailLogin || item.facebookLogin);

  const computers = computerSheet.rows.map((row, index) => ({
    row: computerSheet.firstDataRow + index, group: value(row, computerSheet.headers, 'NHÓM'),
    code: value(row, computerSheet.headers, 'TÊN MÁY'), holderName: value(row, computerSheet.headers, 'TÊN'),
    history: value(row, computerSheet.headers, 'LỊCH SỬ BÀN GIAO'),
    check: value(row, computerSheet.headers, 'CHECK'), accessory: value(row, computerSheet.headers, 'DÙNG BÀN PHÍM + CHUỘT'),
    note: value(row, computerSheet.headers, 'NOTE')
  })).filter(item => item.code || item.holderName || item.history || item.note);

  if (!sims.length && !accounts.length && !computers.length)
    throw Object.assign(new Error('File không có dữ liệu để nhập.'), { status: 400, code: 'ASSET_IMPORT_EMPTY' });
  if (sims.length + accounts.length + computers.length > 1000)
    throw Object.assign(new Error('File vượt quá giới hạn 1.000 dòng.'), { status: 413, code: 'ASSET_IMPORT_TOO_MANY_ROWS' });

  return { sims, accounts, computers };
}

module.exports = { normalize, parseAssetsWorkbook };
