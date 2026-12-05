'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const publicDir = path.join(__dirname, '../../public');
const code = fs.readFileSync(path.join(publicDir, 'shared/vat-moved.js'), 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

async function load(t, { feature, state, hash = '' }) {
  const dom = new JSDOM('<!doctype html><body><main class="content"><div id="old">Bảng cũ</div><button id="vdRefreshSheets">Làm mới</button></main></body>',
    { url: 'https://tokosi.test/page/' + hash, runScripts: 'dangerously' });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.fetch = async () => ({ ok: true, json: async () => state });
  const script = window.document.createElement('script');
  script.setAttribute('data-feature', feature);
  script.textContent = code;
  window.document.body.append(script);
  await tick(); await tick(); await tick();
  return window;
}

const MOVED = { readOnly: true, sheetsSyncEnabled: false, url: 'https://vivu.click' };

test('sau khi chuyển hẳn, ORDER VAT thay nội dung trang bằng thông báo kèm đường dẫn ViVu', async t => {
  const window = await load(t, { feature: 'request', state: MOVED });
  const main = window.document.querySelector('main.content');
  assert.equal(main.querySelector('#old'), null);
  assert.match(main.textContent, /Chức năng ORDER VAT đã được đẩy sang ViVu, vui lòng truy cập https:\/\/vivu\.click\/ke-toan\/order-vat để làm việc\./);
  assert.equal(main.querySelector('a').href, 'https://vivu.click/ke-toan/order-vat');
});

test('Tra cứu VAT dẫn tới trang tra cứu của ViVu', async t => {
  const window = await load(t, { feature: 'lookup', state: MOVED });
  assert.equal(window.document.querySelector('main.content a').href, 'https://vivu.click/ke-toan/tra-cuu-vat');
  assert.match(window.document.querySelector('main.content h3').textContent, /Tra cứu VAT/);
});

test('Nháp VAT theo tab: Xử lý hóa đơn và Tạo QR, đổi tab thì đổi thông báo', async t => {
  const window = await load(t, { feature: 'draft', state: MOVED, hash: '#xu-ly' });
  const main = window.document.querySelector('main.content');
  assert.equal(main.querySelector('a').href, 'https://vivu.click/ke-toan/xu-ly-hoa-don');
  assert.match(main.textContent, /Chức năng Xử lý hóa đơn/);
  window.location.hash = '#tao-qr';
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(main.querySelector('a').href, 'https://vivu.click/ke-toan/tao-qr');
  assert.match(main.textContent, /Chức năng Tạo QR/);
});

test('mới chuyển nguồn Sheets (ORDER VAT còn ghi ở TKS): giữ trang, chỉ chèn dòng nhắc và ẩn nút làm mới', async t => {
  const window = await load(t, { feature: 'request', state: { readOnly: false, sheetsSyncEnabled: false, url: 'https://vivu.click' } });
  assert.ok(window.document.querySelector('#old'));
  assert.match(window.document.querySelector('[role="status"]').textContent, /VAT chuyển sang ViVu/);
  assert.equal(window.document.querySelector('#vdRefreshSheets').hidden, true);
});

test('chưa chuyển: không đổi gì; thiếu URL ViVu thì thông báo không có liên kết hỏng', async t => {
  const untouched = await load(t, { feature: 'lookup', state: { readOnly: false, sheetsSyncEnabled: true, url: '' } });
  assert.ok(untouched.document.querySelector('#old'));
  assert.equal(untouched.document.querySelector('[role="status"]'), null);
  const noUrl = await load(t, { feature: 'lookup', state: { readOnly: true, sheetsSyncEnabled: false, url: '' } });
  const main = noUrl.document.querySelector('main.content');
  assert.equal(main.querySelector('a'), null);
  assert.match(main.textContent, /vui lòng truy cập ViVu để làm việc\./);
});
