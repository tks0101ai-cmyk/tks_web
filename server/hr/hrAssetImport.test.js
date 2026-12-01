'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const { parseAssetsWorkbook } = require('./hrAssetImport');

function workbookBuffer() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['KHU VỰC', 'SĐT', 'NGƯỜI CẦM', 'LỊCH SỬ CHUYỂN GIAO', 'CHỦ SIM', 'Note'],
    ['HN', '0900000001', 'Alice', '', 'Công ty', '']
  ]), 'SIM DOANH NGHIỆP');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['', 'Nhóm', 'Check', 'NGƯỜI CẦM CHÍNH', 'NGƯỜI CẦM TẠM', 'LỊCH SỬ CHUYỂN GIAO MÁY',
      'EMEI ĐIỆN THOẠI', 'ICLOUD', 'PASS ICLOUD', 'Tele', 'ZALO', 'Pass', 'EMAIL', 'Pass', 'FACEBOOK', 'Pass', 'CHỦ SIM', 'Note'],
    ['R3', 'Media', 'ok', 'Alice', '', 'Bàn giao cũ', 'IMEI 123456789012345', 'alice@icloud', 'secret-icloud',
      '@alice', 'alice-zalo', 'secret-zalo', 'alice@example.test', 'secret-email', '', '', '', '']
  ]), 'DS TÀI KHOẢN');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['TT', 'NHÓM', 'TÊN MÁY', 'TÊN', 'Lịch sử bàn giao', 'Check', 'Dùng bàn phím + chuột', 'NOTE', 'Ngày mua', 'Giá trị mua ban đầu'],
    ['', 'Phòng mua', 'M45', 'Alice', 'Bàn giao cũ', 'ok', 'Có', '', '', '']
  ]), 'DS MÁY TÍNH');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

test('parses the three asset workbook sheets and keeps repeated password columns aligned', () => {
  const parsed = parseAssetsWorkbook(workbookBuffer());
  assert.equal(parsed.sims.length, 1);
  assert.equal(parsed.accounts.length, 1);
  assert.equal(parsed.accounts[0].sourceCode, 'R3');
  assert.equal(parsed.computers.length, 1);
  assert.equal(parsed.accounts[0].icloudPassword, 'secret-icloud');
  assert.equal(parsed.accounts[0].zaloPassword, 'secret-zalo');
  assert.equal(parsed.accounts[0].emailPassword, 'secret-email');
  assert.equal(parsed.computers[0].code, 'M45');
  assert.equal(parsed.computers[0].holderName, 'Alice');
});

test('rejects a workbook missing an expected sheet without exposing cell contents', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['sensitive-value']]), 'Other');
  assert.throws(() => parseAssetsWorkbook(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })),
    error => error.code === 'ASSET_IMPORT_BAD_TEMPLATE' && !error.message.includes('sensitive-value'));
});
