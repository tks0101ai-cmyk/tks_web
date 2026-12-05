// Ban giao VAT sang ViVu (05/12/2026). Doc /api/vat-handoff:
// - Moi chuyen nguon Sheets (sheetsSyncEnabled=false) hoac moi khoa ghi: giu trang, chen dong nhac + an nut lam moi Sheets.
// - Da chuyen han (readOnly=true VA sheetsSyncEnabled=false): thay noi dung trang bang thong bao kem duong dan ViVu.
// Trang goi: <script src="/shared/vat-moved.js" data-feature="lookup|request|draft"></script>
(function () {
  'use strict';
  var FEATURES = {
    lookup: { label: 'Tra cứu VAT', path: '/ke-toan/tra-cuu-vat' },
    request: { label: 'ORDER VAT', path: '/ke-toan/order-vat' },
    'xu-ly': { label: 'Xử lý hóa đơn', path: '/ke-toan/xu-ly-hoa-don' },
    'tao-qr': { label: 'Tạo QR', path: '/ke-toan/tao-qr' }
  };
  var script = document.currentScript;
  var page = (script && script.getAttribute('data-feature')) || '';

  function featureKey() {
    if (page !== 'draft') return page;
    // Nhap VAT co 2 tab theo hash; khong co hash thi shared-nav mo #xu-ly neu du quyen, con lai #tao-qr.
    return String(location.hash).replace('#', '') === 'tao-qr' ? 'tao-qr' : 'xu-ly';
  }

  function vivuHref(state, key) {
    if (!state || !/^https:\/\//.test(state.url || '')) return '';
    try { return new URL(FEATURES[key].path, state.url).href; } catch (_) { return ''; }
  }

  function showNote(state) {
    var href = vivuHref(state, featureKey());
    var note = document.createElement('p');
    note.setAttribute('role', 'status');
    note.textContent = 'VAT chuyển sang ViVu. Dữ liệu TKS là bản lưu; kiểm tra thời điểm cập nhật trước khi dùng. ';
    if (href) {
      var link = document.createElement('a');
      link.href = href;
      link.textContent = 'Mở trên ViVu';
      note.append(link);
    }
    document.body.prepend(note);
    if (!state.sheetsSyncEnabled) {
      document.querySelectorAll('#vdRefreshSheets').forEach(function (button) { button.hidden = true; });
    }
  }

  function renderMoved(main, state) {
    var key = featureKey();
    var feature = FEATURES[key];
    var href = vivuHref(state, key);
    var box = document.createElement('section');
    box.className = 'empty-state vat-moved';
    box.setAttribute('role', 'status');
    var title = document.createElement('h3');
    title.textContent = 'Chức năng ' + feature.label + ' đã được đẩy sang ViVu';
    var text = document.createElement('p');
    text.append('Chức năng ' + feature.label + ' đã được đẩy sang ViVu, vui lòng truy cập ');
    if (href) {
      var link = document.createElement('a');
      link.href = href;
      link.textContent = href;
      text.append(link);
    } else {
      text.append('ViVu');
    }
    text.append(' để làm việc.');
    box.append(title, text);
    main.replaceChildren(box);
  }

  function moved(state) {
    return !!state && state.readOnly === true && state.sheetsSyncEnabled === false;
  }

  fetch('/api/vat-handoff', { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (state) {
      if (!state || !FEATURES[featureKey()]) return;
      if (moved(state)) {
        var main = document.querySelector('main.content');
        if (!main) return;
        renderMoved(main, state);
        if (page === 'draft') window.addEventListener('hashchange', function () { renderMoved(main, state); });
        return;
      }
      if (state.readOnly || !state.sheetsSyncEnabled) showNote(state);
    })
    .catch(function () {});
})();
