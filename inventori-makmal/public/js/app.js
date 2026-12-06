/*
 * Inventori Makmal - app.js
 * Satu halaman (SPA) tanpa build step: hash router, paparan dibina dengan DOM (textContent sahaja, tiada innerHTML).
 * Skrin ikut AFD: S-01 login/tukar PIN, S-02 dashboard, S-03 inventori, S-04 butiran barang,
 * S-05 barang baharu/edit, S-06 stok masuk/keluar, S-07 pinjam & pulang, S-08 unit,
 * S-09 sejarah & export, S-10 pengguna & tetapan.
 * Semua kiraan baki dan semakan role dibuat di server. Frontend hanya memaparkan.
 */
(function () {
  'use strict';

  // =========================================================================
  // Pemalar
  // =========================================================================

  var APP_NAME = 'Inventori Makmal';
  var TZ = 'Asia/Kuala_Lumpur';
  var PAGE_SIZE = 25;
  var QTY_MAX = 10000;

  var SEBAB = {
    MASUK: ['Belian', 'Sumbangan', 'Lain-lain'],
    KELUAR: ['Digunakan', 'Rosak', 'Hilang', 'Lain-lain'],
    ADMIN_MASUK: ['Pelarasan'],
    ADMIN_KELUAR: ['Lupus', 'Pelarasan']
  };
  var JENIS = { GUNA_HABIS: 'Guna habis', PINJAM: 'Pinjam', UNIT: 'Unit' };
  var JENIS_DESC = {
    GUNA_HABIS: 'Masuk dan keluar sahaja. Contoh: glove, bahan guna habis.',
    PINJAM: 'Masuk/keluar, dan boleh dipinjam serta dipulangkan. Contoh: helmet, meter.',
    UNIT: 'Setiap unit direkod satu-satu (no. siri, luput, servis). Contoh: fire extinguisher.'
  };
  var TRX = { BAKI_AWAL: 'Baki awal', MASUK: 'Masuk', KELUAR: 'Keluar', PINJAM: 'Pinjam', PULANG: 'Pulang', UNIT_UBAH: 'Unit', PELARASAN: 'Pelarasan' };
  var TRX_CLASS = { MASUK: 'masuk', KELUAR: 'keluar', BAKI_AWAL: 'info', PULANG: 'info' };
  var AUDIT = {
    ITEM_CREATE: 'Barang baharu', ITEM_EDIT: 'Edit barang', ITEM_ACTIVATE: 'Aktifkan barang', ITEM_DEACTIVATE: 'Nyahaktif barang',
    STOK_LUPUS: 'Lupus stok', STOK_PELARASAN: 'Pelarasan stok', UNIT_CREATE: 'Tambah unit', UNIT_EDIT: 'Edit unit',
    USER_CREATE: 'Pengguna baharu', USER_EDIT: 'Edit pengguna', USER_RESET_PIN: 'Reset PIN', USER_CHANGE_PIN: 'Tukar PIN',
    USER_LOCKED: 'Akaun dikunci', ADMIN_RESET_PIN: 'Reset PIN admin (editor)', SETTINGS_EDIT: 'Ubah tetapan', EMAIL_AMARAN: 'Email amaran'
  };
  var MONTHS = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
  var UKURAN = ['unit', 'set', 'pasang', 'kotak', 'pek', 'botol', 'helai', 'gulung', 'liter', 'kg', 'meter'];

  // Warna carta: disemak dengan validator palet (buta warna dan kontras). Warna ikut entiti, bukan kedudukan.
  var CAT_COLORS = ['#009490', '#E8692C', '#257DE0', '#D99A06', '#E0679A', '#6A4CE2'];
  var COL = {
    tersedia: '#009490', dipinjam: '#257DE0', rosak: '#EE7F4A',
    masuk: '#009490', keluar: '#E8692C',
    ok: '#15803D', hampir: '#D99A06', luput: '#C42B2B', tiada: '#8A9AA3', lain: '#8A9AA3',
    grid: '#E3E8EA', surface: '#FFFFFF'
  };

  // =========================================================================
  // Pembantu DOM (tiada innerHTML: semua teks melalui textContent / text node)
  // =========================================================================

  var NS = 'http://www.w3.org/2000/svg';
  var uidSeq = 0;
  function uid(p) { uidSeq += 1; return (p || 'id') + '-' + uidSeq; }
  function $(sel, root) { return (root || document).querySelector(sel); }

  function add(parent, kids) {
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k === null || k === undefined || k === false || k === '') continue;
      if (Array.isArray(k)) add(parent, k);
      else if (k instanceof Node) parent.appendChild(k);
      else parent.appendChild(document.createTextNode(String(k)));
    }
    return parent;
  }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    var value;
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = String(v);
        else if (k === 'value') value = v;
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      });
    }
    add(el, Array.prototype.slice.call(arguments, 2));
    if (value !== undefined) el.value = String(value);
    return el;
  }

  // Ikon gaya outline (set Lucide), dilukis dengan createElementNS.
  var ICONS = {
    dashboard: ['r 3 3 7 9 1', 'r 14 3 7 5 1', 'r 14 12 7 9 1', 'r 3 16 7 5 1'],
    box: ['M21 8l-9-5-9 5v8l9 5 9-5z', 'M3 8l9 5 9-5', 'M12 13v8'],
    updown: ['M7 20V4', 'M3 8l4-4 4 4', 'M17 4v16', 'M21 16l-4 4-4-4'],
    swap: ['M16 3l4 4-4 4', 'M20 7H4', 'M8 21l-4-4 4-4', 'M4 17h16'],
    tag: ['M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z', 'c 7.5 7.5 1.5'],
    history: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v5l4 2'],
    plus: ['M12 5v14', 'M5 12h14'],
    minus: ['M5 12h14'],
    users: ['c 9 8 4', 'M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1', 'M16 3.5a4 4 0 0 1 0 7.5', 'M22 21v-1a6 6 0 0 0-4-5.6'],
    menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
    logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
    key: ['c 7.5 15.5 4.5', 'M10.7 12.3L21 2', 'M16 7l3 3', 'M19 4l2 2'],
    search: ['c 11 11 7', 'M21 21l-4.3-4.3'],
    left: ['M15 18l-6-6 6-6'],
    right: ['M9 18l6-6-6-6'],
    check: ['M20 6L9 17l-5-5'],
    x: ['M18 6L6 18', 'M6 6l12 12'],
    alert: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
    info: ['c 12 12 9', 'M12 16v-4', 'M12 8h.01'],
    clock: ['c 12 12 9', 'M12 7v5l3 2'],
    download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
    refresh: ['M21 12a9 9 0 1 1-2.6-6.4', 'M21 3v6h-6'],
    edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
    table: ['r 3 3 18 18 2', 'M3 9h18', 'M3 15h18', 'M9 3v18'],
    chart: ['M3 3v18h18', 'M8 17v-5', 'M13 17V8', 'M18 17V9'],
    down: ['M12 5v14', 'M19 12l-7 7-7-7'],
    up: ['M12 19V5', 'M5 12l7-7 7 7'],
    lock: ['r 4 11 16 10 2', 'M8 11V7a4 4 0 0 1 8 0v4'],
    copy: ['r 9 9 12 12 2', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    power: ['M12 2v10', 'M18.4 6.6a9 9 0 1 1-12.8 0'],
    undo: ['M9 14L4 9l5-5', 'M4 9h11a5 5 0 0 1 0 10h-3'],
    settings: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
    shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z']
  };

  function icon(name, cls) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    (ICONS[name] || []).forEach(function (spec) {
      var n;
      var p = spec.split(' ');
      if (p[0] === 'c') {
        n = document.createElementNS(NS, 'circle');
        n.setAttribute('cx', p[1]); n.setAttribute('cy', p[2]); n.setAttribute('r', p[3]);
      } else if (p[0] === 'r') {
        n = document.createElementNS(NS, 'rect');
        n.setAttribute('x', p[1]); n.setAttribute('y', p[2]); n.setAttribute('width', p[3]); n.setAttribute('height', p[4]);
        if (p[5]) n.setAttribute('rx', p[5]);
      } else {
        n = document.createElementNS(NS, 'path');
        n.setAttribute('d', spec);
      }
      svg.appendChild(n);
    });
    return svg;
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(null, args); }, ms);
    };
  }

  // =========================================================================
  // Format tarikh dan nombor (DD/MM/YYYY, zon masa Asia/Kuala_Lumpur)
  // =========================================================================

  var nf = new Intl.NumberFormat('en-GB');
  var dtf = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  function fmtNum(n) { return nf.format(Number(n) || 0); }
  function partsOf(d) {
    var o = {};
    dtf.formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    if (o.hour === '24') o.hour = '00';
    return o;
  }
  function dmy(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '-';
  }
  function dmyHm(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    var p = partsOf(d);
    return p.day + '/' + p.month + '/' + p.year + ' ' + p.hour + ':' + p.minute;
  }
  function dmyOf(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    var p = partsOf(d);
    return p.day + '/' + p.month + '/' + p.year;
  }
  function todayKL() {
    var p = partsOf(new Date());
    return p.year + '-' + p.month + '-' + p.day;
  }
  function addDays(ymd, n) {
    var a = ymd.split('-').map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2] + n)).toISOString().slice(0, 10);
  }
  function daysFromToday(ymd) {
    var a = todayKL().split('-').map(Number);
    var b = String(ymd).split('-').map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  function dayPhrase(hari) {
    if (hari < 0) return 'lewat ' + (-hari) + ' hari';
    if (hari === 0) return 'hari ini';
    return 'dalam ' + hari + ' hari';
  }
  function monthLabel(ym) {
    var p = String(ym).split('-');
    return MONTHS[Number(p[1]) - 1] + ' ' + p[0].slice(2);
  }
  function short(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function initials(name) {
    var w = String(name || '').trim().split(/\s+/).filter(Boolean);
    return (w.slice(0, 2).map(function (x) { return x.charAt(0); }).join('') || '?').toUpperCase();
  }
  function qtyText(n, ukuran) { return fmtNum(n) + (ukuran ? ' ' + ukuran : ''); }
  function roleLabel(r) { return r === 'ADMIN' ? 'Admin' : 'Staf'; }

  // =========================================================================
  // Sesi (sessionStorage, TRD seksyen 5) dan cache ringkas dalam memori
  // =========================================================================

  var S = { token: null, user: null, settings: null, exp: 0, tempPin: null, flash: null, after: null };
  var SESSION_KEY = 'im.sesi';

  function saveSession() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: S.token, user: S.user, settings: S.settings, exp: S.exp }));
    } catch (e) { /* storan disekat: sesi kekal dalam memori sahaja */ }
  }
  function loadSession() {
    try {
      var o = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (o && o.token && o.user && o.exp > Date.now()) {
        S.token = o.token; S.user = o.user; S.settings = o.settings || {}; S.exp = o.exp;
        Api.setToken(o.token);
      } else if (o) {
        sessionStorage.removeItem(SESSION_KEY);
        if (o.token) S.flash = { type: 'error', text: 'Sesi tamat. Sila log masuk semula.' };
      }
    } catch (e) { /* abaikan */ }
  }
  function clearSession() {
    S.token = null; S.user = null; S.exp = 0; S.tempPin = null;
    Api.setToken(null);
    Api.clearPending();
    cache.clear();
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* abaikan */ }
  }
  function isAdmin() { return !!S.user && S.user.role === 'ADMIN'; }
  function orgName() { return (S.settings && S.settings.nama_organisasi) || ''; }
  function setSettings(s) {
    if (!s) return;
    S.settings = s;
    saveSession();
    try { localStorage.setItem('im.org', s.nama_organisasi || ''); } catch (e) { /* abaikan */ }
    document.querySelectorAll('[data-org]').forEach(function (el) { el.textContent = s.nama_organisasi || ''; });
  }

  var cache = new Map();
  function cached(key, ttl, loader) {
    var hit = cache.get(key);
    if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.v);
    return loader().then(function (v) { cache.set(key, { t: Date.now(), v: v }); return v; });
  }
  /** Semua tulisan melalui sini: requestId dijana oleh Api.write, cache dikosongkan selepas berjaya. */
  function write(action, data) {
    return Api.write(action, data).then(function (out) { cache.clear(); return out; });
  }
  function loadItems() {
    var admin = isAdmin();
    return cached(admin ? 'items:semua' : 'items', 30000, function () {
      return Api.call('listItems', admin ? { semua: true } : {});
    });
  }
  function isSessionError(e) {
    return !!e && (e.code === 'AUTH_REQUIRED' || e.code === 'SESSION_EXPIRED' || e.code === 'MUST_CHANGE_PIN');
  }

  // =========================================================================
  // Komponen UI: toast, modal, butang sibuk, keadaan kosong/ralat, skeleton
  // =========================================================================

  function toast(msg, type, opts) {
    type = type || 'ok';
    opts = opts || {};
    var box = $('#toasts');
    var el = h('div', { class: 'toast ' + type, role: type === 'error' ? 'alert' : 'status' });
    function close() { if (el.parentNode) el.parentNode.removeChild(el); }
    add(el, [
      icon(type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check', 'lead'),
      h('div', { class: 'msg', text: msg }),
      opts.action ? h('button', { type: 'button', class: 'act', text: opts.action.label, onclick: function () { close(); opts.action.fn(); } }) : null,
      h('button', { type: 'button', 'aria-label': 'Tutup mesej', onclick: close }, icon('x', 'icon-sm'))
    ]);
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    // DBD: toast 3 saat; ralat kekal sampai ditutup
    if (type !== 'error') setTimeout(close, opts.duration || 3000);
    return close;
  }

  function openModal(o) {
    var titleId = uid('mt');
    var dlg = h('dialog', { class: 'modal', 'aria-labelledby': titleId });
    var closeBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-icon', 'aria-label': 'Tutup' }, icon('x'));
    var body = h('div', { class: 'modal-body' }, o.body);
    var foot = o.actions ? h('div', { class: 'modal-foot' }, o.actions) : null;
    add(dlg, [h('div', { class: 'modal-head' }, h('h2', { id: titleId, text: o.title }), closeBtn), body, foot]);
    var api = {
      el: dlg, body: body, foot: foot,
      busy: false,
      close: function () { if (dlg.open) dlg.close(); }
    };
    closeBtn.addEventListener('click', function () { if (!api.busy) api.close(); });
    dlg.addEventListener('cancel', function (e) { if (api.busy) e.preventDefault(); });
    dlg.addEventListener('close', function () {
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      if (o.onClose) o.onClose();
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    var first = dlg.querySelector('[autofocus]') || body.querySelector('input:not([type=hidden]):not([disabled]), select, textarea');
    if (first) first.focus();
    return api;
  }

  function closeAllModals() {
    document.querySelectorAll('dialog.modal').forEach(function (d) { if (d.open) d.close(); });
  }

  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var ok = false;
      var m = openModal({
        title: o.title,
        body: [h('p', { text: o.message }), o.details || null],
        actions: [
          h('button', { type: 'button', class: 'btn btn-ghost', text: o.cancelLabel || 'Batal', onclick: function () { m.close(); } }),
          h('button', { type: 'button', class: 'btn ' + (o.danger ? 'btn-danger' : ''), text: o.confirmLabel || 'Teruskan', onclick: function () { ok = true; m.close(); } })
        ],
        onClose: function () { resolve(ok); }
      });
    });
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      if (btn.dataset.busy) return;
      btn.dataset.busy = '1';
      btn._kids = Array.prototype.slice.call(btn.childNodes);
      btn.textContent = '';
      add(btn, [h('span', { class: 'spinner', 'aria-hidden': 'true' }), label || 'Menyimpan...']);
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
    } else if (btn.dataset.busy) {
      delete btn.dataset.busy;
      btn.textContent = '';
      add(btn, btn._kids || []);
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  }

  function errorBox() { return h('div', { class: 'form-error', role: 'alert', tabindex: '-1', hidden: true }); }
  function hideError(box) { box.hidden = true; box.textContent = ''; }
  /** Papar ralat borang. Ralat rangkaian: butang "Cuba lagi" (hantar semula dengan requestId sama). */
  function showError(box, err, retry) {
    if (isSessionError(err)) return;
    box.textContent = '';
    add(box, [
      icon('alert'),
      h('div', { text: (err && err.message) || 'Ralat tidak dijangka. Sila cuba lagi.' }),
      err && err.retryable && retry ? h('button', { type: 'button', class: 'btn btn-sm btn-secondary', onclick: retry }, icon('refresh', 'icon-sm'), 'Cuba lagi') : null
    ]);
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest' });
  }

  function emptyState(text, action, ok) {
    return h('div', { class: 'empty' + (ok ? ' ok' : '') }, icon(ok ? 'check' : 'box'), h('p', { text: text }), action || null);
  }
  function errorState(err, retry) {
    if (err && err.code === 'FORBIDDEN') return forbidden(err.message);
    return h('div', { class: 'state-error', role: 'alert' },
      icon('alert'),
      h('p', { text: (err && err.message) || 'Ralat tidak dijangka.' }),
      retry ? h('button', { type: 'button', class: 'btn btn-secondary', onclick: retry }, icon('refresh'), 'Cuba lagi') : null);
  }
  function forbidden(msg) {
    return h('div', { class: 'state-error', role: 'alert' },
      icon('lock'),
      h('p', { text: msg || 'Anda tiada akses.' }),
      h('a', { class: 'btn btn-secondary', href: '#/dashboard' }, 'Ke dashboard'));
  }
  function notFound() {
    return h('div', { class: 'state-error' }, icon('info'), h('p', { text: 'Halaman tidak dijumpai.' }), h('a', { class: 'btn btn-secondary', href: '#/dashboard' }, 'Ke dashboard'));
  }
  /** Ralat semasa memuat skrin: jangan tunjuk apa-apa jika sesi tamat (pengguna dihantar ke login). */
  function loadFailed(ctx, container, err, retry) {
    if (!ctx.alive() || isSessionError(err)) return;
    container.textContent = '';
    container.appendChild(errorState(err, retry));
  }

  function sk(cls) { return h('span', { class: 'sk ' + cls, 'aria-hidden': 'true' }); }
  function listSkeleton(n) {
    var w = h('div', { 'aria-busy': 'true' }, h('span', { class: 'sr-only', text: 'Memuatkan...' }));
    for (var i = 0; i < (n || 5); i++) w.appendChild(sk('sk-row'));
    return w;
  }
  function dashSkeleton() {
    var kp = h('div', { class: 'kpi-grid' });
    for (var i = 0; i < 4; i++) kp.appendChild(sk('sk-kpi'));
    var ch = h('div', { class: 'chart-grid' });
    for (var j = 0; j < 4; j++) ch.appendChild(sk('sk-chart'));
    return h('div', { 'aria-busy': 'true' }, h('span', { class: 'sr-only', text: 'Memuatkan dashboard...' }), kp, ch);
  }
  function detailSkeleton() {
    return h('div', { 'aria-busy': 'true' }, sk('sk-title'), h('div', { class: 'card' }, sk('sk-line w-60'), sk('sk-line w-80'), sk('sk-line w-60')), h('div', { class: 'card' }, sk('sk-line w-80'), sk('sk-line w-60')));
  }

  function badge(text, kind) {
    return h('span', { class: 'badge' + (kind ? ' badge-' + kind : ''), text: text });
  }
  function issueBadges(isu) {
    var w = h('span', { class: 'badges' });
    if (!isu || !isu.length) w.appendChild(badge('OK', 'ok'));
    else isu.forEach(function (i) { w.appendChild(badge(i.label, i.tahap === 'info' ? '' : i.tahap)); });
    return w;
  }
  function issueScore(isu) {
    return (isu || []).reduce(function (n, i) { return n + (i.tahap === 'bahaya' ? 100 : i.tahap === 'amaran' ? 10 : 1); }, 0);
  }
  function unitBadge(u) {
    if (u.status === 'LUPUS') return badge('Lupus', '');
    if (u.status === 'ROSAK') return badge('Rosak', 'bahaya');
    var l = u.luput;
    var s = u.servis;
    if (l && l.tahap === 'bahaya') return badge('Luput', 'bahaya');
    if (s && s.tahap === 'bahaya') return badge('Servis lewat', 'bahaya');
    if (l && l.tahap === 'amaran') return badge('Hampir luput', 'amaran');
    if (s && s.tahap === 'amaran') return badge('Servis hampir', 'amaran');
    if (!l && !s) return badge('Tiada tarikh', '');
    return badge('OK', 'ok');
  }
  function dateCell(ymd, state) {
    if (!ymd) return '-';
    var hari = state ? state.hari : daysFromToday(ymd);
    return h('span', null, dmy(ymd), h('span', { class: 'sub', text: dayPhrase(hari) }));
  }

  function pageHead(title, sub, actions) {
    return h('div', { class: 'page-head' },
      h('div', { class: 'titles' }, h('h1', { text: title }), sub ? (sub instanceof Node ? sub : h('p', { class: 'sub', text: sub })) : null),
      actions && actions.length ? h('div', { class: 'actions' }, actions) : null);
  }
  function backLink(href, label) {
    return h('a', { class: 'back-link', href: href }, icon('left', 'icon-sm'), label);
  }

  // ---------------------------------------------------------------- Borang

  function field(label, control, o) {
    o = o || {};
    var id = control.id || (control.id = uid('f'));
    var hint = o.hint ? h('div', { class: 'hint', id: id + '-hint', text: o.hint }) : null;
    var err = h('div', { class: 'error', id: id + '-err', hidden: true });
    if (hint) control.setAttribute('aria-describedby', id + '-hint');
    var wrap = h('div', { class: 'field' },
      h('label', { for: id }, label, o.required ? h('span', { class: 'req', 'aria-hidden': 'true', text: ' *' }) : null),
      control, o.extra || null, hint, err);
    wrap.setError = function (msg) {
      err.textContent = msg || '';
      err.hidden = !msg;
      control.setAttribute('aria-invalid', msg ? 'true' : 'false');
      control.setAttribute('aria-describedby', [hint ? id + '-hint' : '', msg ? id + '-err' : ''].join(' ').trim());
      if (msg) control.focus();
    };
    wrap.labelEl = wrap.querySelector('label');
    return wrap;
  }
  function fieldset(legend, content, o) {
    o = o || {};
    return h('fieldset', { class: 'field' }, h('legend', null, legend, o.required ? h('span', { class: 'req', 'aria-hidden': 'true', text: ' *' }) : null), content, o.hint ? h('div', { class: 'hint', text: o.hint }) : null);
  }
  function input(attrs) { return h('input', Object.assign({ class: 'input' }, attrs)); }
  function textarea(attrs) { return h('textarea', Object.assign({ class: 'input', rows: 3 }, attrs)); }
  function selectEl(options, attrs) {
    var s = h('select', Object.assign({ class: 'input' }, attrs || {}));
    options.forEach(function (o) { s.appendChild(h('option', { value: o.value, text: o.label })); });
    if (attrs && attrs.value !== undefined) s.value = attrs.value;
    return s;
  }
  /** Teks DD/MM/YYYY di bawah input tarikh (input tarikh asli ikut format telefon). */
  function dateEcho(inp) {
    var el = h('div', { class: 'hint', 'aria-hidden': 'true' });
    function sync() { el.textContent = inp.value ? 'Dipilih: ' + dmy(inp.value) : ''; el.hidden = !inp.value; }
    inp.addEventListener('input', sync);
    inp.addEventListener('change', sync);
    sync();
    return el;
  }
  function pinInput(id, autocomplete) {
    return input({ id: id, type: 'password', inputmode: 'numeric', autocomplete: autocomplete, maxlength: 6, pattern: '[0-9]{6}', class: 'input input-pin', required: true });
  }

  function qtyStepper(o) {
    var min = o.min === undefined ? 1 : o.min;
    var max = o.max === undefined ? QTY_MAX : o.max;
    var inp = h('input', { type: 'number', inputmode: 'numeric', min: min, max: max, step: 1, value: o.value === undefined ? min : o.value, id: o.id || uid('qty'), 'aria-label': o.label || 'Kuantiti' });
    var minus = h('button', { type: 'button', 'aria-label': 'Kurangkan ' + (o.label || 'kuantiti') }, icon('minus'));
    var plus = h('button', { type: 'button', 'aria-label': 'Tambah ' + (o.label || 'kuantiti') }, icon('plus'));
    var wrap = h('div', { class: 'qty' + (o.small ? ' qty-sm' : '') }, minus, inp, plus);
    function get() {
      var n = parseInt(inp.value, 10);
      return isFinite(n) ? n : 0;
    }
    function sync() {
      var n = get();
      minus.disabled = n <= min;
      plus.disabled = n >= max;
    }
    function set(n, silent) {
      n = Math.max(min, Math.min(max, n));
      inp.value = String(n);
      sync();
      if (!silent && o.onChange) o.onChange(n);
    }
    minus.addEventListener('click', function () { set(get() - 1); });
    plus.addEventListener('click', function () { set(get() + 1); });
    inp.addEventListener('input', function () { sync(); if (o.onChange) o.onChange(get()); });
    // Bila keluar dari kotak: kosong atau bawah minimum jadi minimum. Melebihi maksimum TIDAK diubah
    // senyap-senyap; semakan borang akan beri mesej yang jelas.
    inp.addEventListener('blur', function () {
      var n = parseInt(inp.value, 10);
      if (!isFinite(n) || n < min) { set(min); return; }
      if (String(n) !== inp.value) { inp.value = String(n); if (o.onChange) o.onChange(n); }
      sync();
    });
    sync();
    return {
      el: wrap, input: inp, get: get, set: set,
      setMax: function (m) {
        max = Math.max(min, m);
        inp.max = String(max);
        if (get() > max) set(max, true);
        sync();
      },
      max: function () { return max; }
    };
  }

  /** Pilih barang: kotak carian (jika senarai panjang) + select asli (mudah di telefon). */
  function itemPicker(o) {
    var current = o.value || '';
    var sel = h('select', { class: 'input', id: o.id || uid('barang') });
    var search = o.items.length > 10 ? input({ type: 'search', placeholder: 'Cari kod atau nama barang', 'aria-label': 'Cari barang', autocomplete: 'off' }) : null;
    function fill(q) {
      var qq = String(q || '').trim().toLowerCase();
      sel.textContent = '';
      sel.appendChild(h('option', { value: '', text: o.placeholder || '- Pilih barang -' }));
      o.items.forEach(function (it) {
        if (qq && it.item_id !== current && (it.kod + ' ' + it.nama).toLowerCase().indexOf(qq) < 0) return;
        sel.appendChild(h('option', { value: it.item_id, text: o.describe ? o.describe(it) : it.kod + ' · ' + it.nama }));
      });
      sel.value = current;
    }
    fill('');
    sel.addEventListener('change', function () {
      current = sel.value;
      o.onChange(o.items.filter(function (i) { return i.item_id === current; })[0] || null);
    });
    if (search) {
      search.addEventListener('input', debounce(function () {
        fill(search.value);
        var opts = sel.querySelectorAll('option');
        if (opts.length === 2 && !current) { sel.value = opts[1].value; sel.dispatchEvent(new Event('change')); }
      }, 120));
    }
    return {
      select: sel,
      el: search ? h('div', { class: 'stack' }, search, sel) : sel,
      refreshLabels: function () { fill(search ? search.value : ''); },
      set: function (id) { current = id || ''; fill(search ? search.value : ''); }
    };
  }

  function tabBar(items, active, onSelect) {
    var bar = h('div', { class: 'tabs', role: 'tablist' });
    var btns = items.map(function (t) {
      return h('button', {
        type: 'button', role: 'tab', class: 'tab', id: 'tab-' + t.id,
        'aria-selected': String(t.id === active), tabindex: t.id === active ? '0' : '-1',
        onclick: function () { select(t.id); }
      }, t.label);
    });
    function select(id) {
      btns.forEach(function (b, i) {
        var on = items[i].id === id;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      onSelect(id);
    }
    bar.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      var n = (i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
      btns[n].focus();
      select(items[n].id);
    });
    add(bar, btns);
    return { el: bar, select: select };
  }

  function searchBox(placeholder, value, onInput) {
    var inp = input({ type: 'search', placeholder: placeholder, 'aria-label': placeholder, value: value || '', autocomplete: 'off' });
    inp.addEventListener('input', debounce(function () { onInput(inp.value); }, 150));
    return { el: h('div', { class: 'search' }, icon('search'), inp), input: inp };
  }

  // ---------------------------------------------------------------- Jadual data

  /**
   * Jadual dengan susun (klik header), 25 baris sehalaman, dan mod kad di telefon (DBD).
   * columns: {id, label, key, render(row), sortValue(row), num, primary, lg, desk, sort:false}
   */
  function dataTable(o) {
    var cols = o.columns.map(function (c) { return Object.assign({ id: c.id || c.key }, c); });
    var st = { key: o.sortKey || null, dir: o.sortDir || 'asc', page: 0, rows: o.rows || [] };
    var size = o.pageSize || PAGE_SIZE;
    var sortable = cols.filter(function (c) { return c.sort !== false; });
    var colById = function (id) { return cols.filter(function (c) { return c.id === id; })[0]; };

    var sortSel = h('select', { class: 'input', 'aria-label': 'Susun ikut' }, sortable.map(function (c) { return h('option', { value: c.id, text: c.label }); }));
    var dirBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-icon', 'aria-label': 'Tukar arah susunan' }, icon('updown'));
    var mobileSort = h('div', { class: 'dt-sort-mobile' }, h('span', { class: 'caption', text: 'Susun' }), sortSel, dirBtn);

    var table = h('table', { class: 'dt' });
    if (o.caption) table.appendChild(h('caption', { class: 'sr-only', text: o.caption }));
    var headRow = h('tr');
    var ths = {};
    cols.forEach(function (c) {
      var cls = [c.num ? 'num' : '', c.lg ? 'col-lg' : ''].join(' ').trim();
      var th = h('th', { scope: 'col', class: cls || null });
      if (c.sort !== false) {
        var ind = h('span', { class: 'sort-ind', 'aria-hidden': 'true' });
        th.appendChild(h('button', { type: 'button', onclick: function () { sortBy(c.id); } }, c.label, ind));
        th.setAttribute('aria-sort', 'none');
        ths[c.id] = { th: th, ind: ind };
      } else {
        th.textContent = c.label;
      }
      headRow.appendChild(th);
    });
    table.appendChild(h('thead', null, headRow));
    var tbody = h('tbody');
    table.appendChild(tbody);

    var info = h('span', { class: 'num' });
    var prev = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { st.page -= 1; draw(); toTop(); } }, icon('left', 'icon-sm'), 'Sebelum');
    var next = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { st.page += 1; draw(); toTop(); } }, 'Seterusnya', icon('right', 'icon-sm'));
    var pagerBtns = h('div', { class: 'btn-row' }, prev, next);
    var pager = h('div', { class: 'pager' }, info, pagerBtns);
    var card = h('div', { class: 'card dt-card' }, table, pager);
    var emptyBox = h('div', { hidden: true });
    var wrap = h('div', { class: 'dt-wrap' }, mobileSort, card, emptyBox);

    function toTop() {
      var y = wrap.getBoundingClientRect().top + window.pageYOffset - 72;
      if (y < window.pageYOffset) window.scrollTo(0, Math.max(0, y));
    }
    function val(c, r) { return c.sortValue ? c.sortValue(r) : r[c.key]; }
    function cmp(a, b) {
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      return String(a === undefined || a === null ? '' : a).localeCompare(String(b === undefined || b === null ? '' : b), 'ms', { numeric: true, sensitivity: 'base' });
    }
    function current() {
      var rows = o.filter ? st.rows.filter(o.filter) : st.rows.slice();
      if (st.key) {
        var c = colById(st.key);
        var f = st.dir === 'asc' ? 1 : -1;
        rows.sort(function (x, y) { return f * cmp(val(c, x), val(c, y)); });
      }
      return rows;
    }
    function isBlank(v) { return v === null || v === undefined || v === '' || v === '-'; }
    function draw() {
      var rows = current();
      var total = rows.length;
      var pages = Math.max(1, Math.ceil(total / size));
      st.page = Math.min(Math.max(0, st.page), pages - 1);
      tbody.textContent = '';
      rows.slice(st.page * size, (st.page + 1) * size).forEach(function (r) {
        var rc = [o.rowHref ? 'clickable' : '', o.rowClass ? o.rowClass(r) : ''].join(' ').trim();
        var tr = h('tr', { class: rc || null });
        cols.forEach(function (c) {
          var content = c.render ? c.render(r) : r[c.key];
          var cls = [c.num ? 'num' : '', c.primary ? 'dt-primary' : '', c.lg ? 'col-lg' : '', c.desk ? 'col-desk' : '', c.wide ? 'dt-wide' : '', (!c.primary && isBlank(content)) ? 'dt-empty-cell' : ''].join(' ').trim();
          tr.appendChild(h('td', { 'data-label': c.label, class: cls || null }, isBlank(content) ? '-' : content));
        });
        if (o.rowHref) {
          tr.addEventListener('click', function (e) {
            if (e.target.closest('a, button, input, select, label, textarea')) return;
            location.hash = o.rowHref(r);
          });
        }
        tbody.appendChild(tr);
      });
      card.hidden = total === 0;
      mobileSort.hidden = total < 2 || !sortable.length;
      emptyBox.hidden = total !== 0;
      if (total === 0) {
        emptyBox.textContent = '';
        emptyBox.appendChild(o.empty ? o.empty(st.rows.length) : emptyState('Belum ada rekod.'));
      }
      info.textContent = total ? (st.page * size + 1) + '–' + Math.min(total, (st.page + 1) * size) + ' daripada ' + fmtNum(total) : '';
      prev.disabled = st.page === 0;
      next.disabled = st.page >= pages - 1;
      pagerBtns.hidden = pages <= 1;
      Object.keys(ths).forEach(function (id) {
        var on = id === st.key;
        ths[id].th.setAttribute('aria-sort', on ? (st.dir === 'asc' ? 'ascending' : 'descending') : 'none');
        ths[id].ind.textContent = on ? (st.dir === 'asc' ? '▲' : '▼') : '';
      });
      if (st.key) sortSel.value = st.key;
      if (o.onDraw) o.onDraw(total);
    }
    function sortBy(id) {
      if (st.key === id) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
      else { st.key = id; st.dir = colById(id).num ? 'desc' : 'asc'; }
      st.page = 0;
      draw();
    }
    sortSel.addEventListener('change', function () { st.key = sortSel.value; st.page = 0; draw(); });
    dirBtn.addEventListener('click', function () { st.dir = st.dir === 'asc' ? 'desc' : 'asc'; st.page = 0; draw(); });
    draw();
    return {
      el: wrap,
      refresh: function () { st.page = 0; draw(); },
      setRows: function (rows) { st.rows = rows; draw(); }
    };
  }

  // =========================================================================
  // Navigasi (AFD seksyen 5): bottom nav di telefon, sidebar di desktop
  // =========================================================================

  var NAV = [
    { key: 'dashboard', href: '#/dashboard', label: 'Dashboard', icon: 'dashboard' },
    { key: 'inventori', href: '#/inventori', label: 'Inventori', icon: 'box' },
    { key: 'stok', href: '#/stok', label: 'Masuk/Keluar', icon: 'updown' },
    { key: 'pinjam', href: '#/pinjam', label: 'Pinjam', side: 'Pinjam & Pulang', icon: 'swap' },
    { key: 'unit', href: '#/unit', label: 'Unit', side: 'Unit Berdaftar', icon: 'tag' },
    { key: 'sejarah', href: '#/sejarah', label: 'Sejarah', side: 'Sejarah & Export', icon: 'history' },
    { key: 'baharu', href: '#/barang-baharu', label: 'Barang Baharu', icon: 'plus', admin: true },
    { key: 'admin', href: '#/admin', label: 'Pengguna & Tetapan', icon: 'users', admin: true }
  ];
  var MORE_KEYS = ['unit', 'sejarah', 'baharu', 'admin', 'tukar-pin', 'lagi'];
  var shellFor = '';

  function brand(withLink) {
    return h(withLink ? 'a' : 'div', { class: 'brand', href: withLink ? '#/dashboard' : null },
      h('span', { class: 'brand-mark', 'aria-hidden': 'true', text: 'IM' }),
      h('span', { class: 'brand-text' }, h('span', { class: 'brand-name', text: APP_NAME }), h('span', { class: 'brand-org', 'data-org': '1', text: orgName() })));
  }

  function buildShell() {
    var sb = $('#sidebar');
    sb.textContent = '';
    sb.appendChild(brand(true));
    sb.appendChild(h('div', { class: 'side-group', text: 'Menu' }));
    NAV.filter(function (n) { return !n.admin; }).forEach(function (n) {
      sb.appendChild(h('a', { class: 'side-link', href: n.href, dataset: { nav: n.key } }, icon(n.icon), n.side || n.label));
    });
    if (isAdmin()) {
      sb.appendChild(h('div', { class: 'side-group', text: 'Admin' }));
      NAV.filter(function (n) { return n.admin; }).forEach(function (n) {
        sb.appendChild(h('a', { class: 'side-link', href: n.href, dataset: { nav: n.key } }, icon(n.icon), n.label));
      });
    }
    sb.appendChild(h('div', { class: 'side-foot' },
      h('div', { class: 'side-user' },
        h('span', { class: 'avatar', 'aria-hidden': 'true', text: initials(S.user.nama) }),
        h('div', null, h('strong', { text: S.user.nama }), h('span', { class: 'caption', text: roleLabel(S.user.role) + ' · ' + S.user.user_id }))),
      h('a', { class: 'side-link', href: '#/tukar-pin', dataset: { nav: 'tukar-pin' } }, icon('key'), 'Tukar PIN'),
      h('button', { type: 'button', class: 'side-link', onclick: logout }, icon('logout'), 'Log keluar')));

    var tb = $('#topbar');
    tb.textContent = '';
    add(tb, [brand(true), h('a', { class: 'topbar-user', href: '#/lagi', 'aria-label': 'Akaun dan menu lain' },
      h('span', { class: 'nowrap', text: S.user.nama.split(' ')[0] }), h('span', { class: 'avatar', 'aria-hidden': 'true', text: initials(S.user.nama) }))]);

    var bn = $('#bottomnav');
    bn.textContent = '';
    NAV.slice(0, 4).forEach(function (n) {
      bn.appendChild(h('a', { href: n.href, dataset: { nav: n.key } }, icon(n.icon), h('span', { text: n.label })));
    });
    bn.appendChild(h('a', { href: '#/lagi', dataset: { nav: 'lagi' } }, icon('menu'), h('span', { text: 'Lagi' })));
    shellFor = S.user.user_id + ':' + S.user.role + ':' + S.user.nama;
  }

  function applyShell(showNav, navKey) {
    document.body.classList.toggle('has-nav', showNav);
    ['#sidebar', '#topbar', '#bottomnav'].forEach(function (s) { $(s).hidden = !showNav; });
    if (!showNav) return;
    if (shellFor !== S.user.user_id + ':' + S.user.role + ':' + S.user.nama) buildShell();
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      var nav = a.dataset.nav;
      var on = nav === navKey || (nav === 'lagi' && MORE_KEYS.indexOf(navKey) >= 0);
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  // =========================================================================
  // Router
  // =========================================================================

  var ROUTES = [
    { re: /^\/login$/, view: function (c, m) { return viewLogin(c, m); }, bare: true, title: 'Log masuk' },
    { re: /^\/tukar-pin$/, view: function (c, m) { return viewChangePin(c, m); }, nav: 'tukar-pin', title: 'Tukar PIN' },
    { re: /^\/dashboard$/, view: function (c, m) { return viewDashboard(c, m); }, nav: 'dashboard', title: 'Dashboard' },
    { re: /^\/inventori$/, view: function (c, m) { return viewInventory(c, m); }, nav: 'inventori', title: 'Inventori' },
    { re: /^\/barang-baharu$/, view: function (c, m) { return viewItemForm(c, m); }, nav: 'baharu', admin: true, title: 'Barang baharu' },
    { re: /^\/barang\/([^/]+)\/edit$/, view: function (c, m) { return viewItemForm(c, m); }, nav: 'inventori', admin: true, title: 'Edit barang' },
    { re: /^\/barang\/([^/]+)$/, view: function (c, m) { return viewItem(c, m); }, nav: 'inventori', title: 'Butiran barang' },
    { re: /^\/stok$/, view: function (c, m) { return viewStock(c, m); }, nav: 'stok', title: 'Stok masuk/keluar' },
    { re: /^\/pinjam$/, view: function (c, m) { return viewLoans(c, m); }, nav: 'pinjam', title: 'Pinjam & pulang' },
    { re: /^\/unit$/, view: function (c, m) { return viewUnits(c, m); }, nav: 'unit', title: 'Unit berdaftar' },
    { re: /^\/sejarah$/, view: function (c, m) { return viewHistory(c, m); }, nav: 'sejarah', title: 'Sejarah & export' },
    { re: /^\/admin$/, view: function (c, m) { return viewAdmin(c, m); }, nav: 'admin', admin: true, title: 'Pengguna & tetapan' },
    { re: /^\/lagi$/, view: function (c, m) { return viewMore(c, m); }, nav: 'lagi', title: 'Lagi' }
  ];

  var renderSeq = 0;
  var currentCtx = null;
  var firstRender = true;

  function parseHash() {
    var raw = location.hash.replace(/^#/, '') || '/';
    var i = raw.indexOf('?');
    return { path: i >= 0 ? raw.slice(0, i) : raw, query: new URLSearchParams(i >= 0 ? raw.slice(i + 1) : '') };
  }
  function go(path, replace) {
    var target = '#' + path;
    if (location.hash === target) { render(); return; }
    if (replace) location.replace(target);
    else location.hash = target;
  }
  /** Kemas kini query dalam URL tanpa render semula (penapis, tab). */
  function replaceQuery(path, params) {
    var qs = new URLSearchParams();
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v !== '' && v !== null && v !== undefined && v !== false) qs.set(k, v);
    });
    var s = qs.toString();
    history.replaceState(null, '', '#' + path + (s ? '?' + s : ''));
  }

  function render() {
    var seq = ++renderSeq;
    if (currentCtx) currentCtx.cleanup();
    currentCtx = null;
    closeAllModals();
    var loc = parseHash();
    var path = loc.path;

    if (S.token && S.exp && Date.now() > S.exp) {
      clearSession();
      S.flash = { type: 'error', text: 'Sesi tamat. Sila log masuk semula.' };
    }
    if (!S.token) {
      if (path !== '/login') {
        if (path !== '/' && path !== '/tukar-pin') S.after = location.hash.slice(1);
        go('/login', true);
        return;
      }
    } else if (S.user.mesti_tukar_pin) {
      if (path !== '/tukar-pin') { go('/tukar-pin', true); return; }
    } else if (path === '/login' || path === '/') {
      go('/dashboard', true);
      return;
    }

    var route = null;
    var params = [];
    for (var i = 0; i < ROUTES.length; i++) {
      var m = ROUTES[i].re.exec(path);
      if (m) { route = ROUTES[i]; params = m.slice(1).map(decodeURIComponent); break; }
    }
    var forcedPin = !!S.user && !!S.user.mesti_tukar_pin;
    var showNav = !!S.token && !forcedPin && !(route && route.bare);
    applyShell(showNav, route ? route.nav : null);

    var main = $('#main');
    main.textContent = '';
    document.title = (route ? route.title + ' · ' : '') + APP_NAME;
    if (!firstRender) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
    firstRender = false;
    if (!route) { main.appendChild(notFound()); return; }
    if (route.admin && !isAdmin()) { main.appendChild(forbidden()); return; }

    var cleanups = [];
    var ctx = {
      params: params,
      query: loc.query,
      alive: function () { return seq === renderSeq; },
      onCleanup: function (fn) { cleanups.push(fn); },
      cleanup: function () { cleanups.forEach(function (f) { try { f(); } catch (e) { /* abaikan */ } }); }
    };
    currentCtx = ctx;
    Promise.resolve().then(function () { return route.view(ctx, main); }).catch(function (e) {
      if (!ctx.alive() || isSessionError(e)) return;
      if (window.console) console.error(e);
      main.textContent = '';
      main.appendChild(errorState(e, function () { render(); }));
    });
  }

  // =========================================================================
  // Login, log keluar dan tukar PIN (S-01, F-01)
  // =========================================================================

  function onLoggedIn(res, pin) {
    S.token = res.token;
    S.user = res.user;
    S.exp = Date.parse(res.expires_at) || (Date.now() + 8 * 3600000);
    Api.setToken(res.token);
    setSettings(res.settings || {});
    saveSession();
    if (res.user.mesti_tukar_pin) {
      S.tempPin = pin; // dalam memori sahaja, untuk tukar PIN sementara tanpa taip semula
      go('/tukar-pin', true);
      return;
    }
    var after = S.after;
    S.after = null;
    go(after && after.indexOf('/login') !== 0 ? after : '/dashboard', true);
  }

  function logout() {
    var req = Api.write('logout', {}).catch(function () { /* sesi di server akan tamat sendiri */ });
    clearSession();
    S.flash = { type: 'info', text: 'Anda telah log keluar.' };
    go('/login', true);
    return req;
  }

  function viewLogin(ctx, main) {
    var savedOrg = '';
    try { savedOrg = localStorage.getItem('im.org') || ''; } catch (e) { /* abaikan */ }
    var problem = Api.configProblem();
    var err = errorBox();
    var idIn = input({ id: 'login-id', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 40, required: true });
    var pinIn = pinInput('login-pin', 'current-password');
    var btn = h('button', { class: 'btn btn-block', type: 'submit' }, 'Log masuk');
    var flash = S.flash;
    S.flash = null;

    var form = h('form', { novalidate: true },
      flash ? h('div', { class: flash.type === 'error' ? 'form-error' : 'form-note', role: 'status' }, icon(flash.type === 'error' ? 'alert' : 'info'), h('div', { text: flash.text })) : null,
      problem ? h('div', { class: 'config-warn', role: 'alert' }, h('strong', { text: 'Tetapan belum lengkap. ' }), problem) : null,
      err,
      field('ID pengguna', idIn),
      field('PIN (6 digit)', pinIn),
      btn,
      h('p', { class: 'caption', text: 'Lupa PIN? Minta admin reset PIN anda.' }));

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      hideError(err);
      var id = idIn.value.trim().toLowerCase();
      var pin = pinIn.value.trim();
      if (!id) { showError(err, { message: 'Sila isi ID pengguna.' }); idIn.focus(); return; }
      if (!/^\d{6}$/.test(pin)) { showError(err, { message: 'PIN mesti 6 digit nombor.' }); pinIn.focus(); return; }
      busy(btn, true, 'Menyemak...');
      Api.login(id, pin).then(function (res) {
        busy(btn, false);
        onLoggedIn(res, pin);
      }).catch(function (ex) {
        busy(btn, false);
        showError(err, ex, function () { form.requestSubmit(); });
        pinIn.value = '';
        pinIn.focus();
      });
    });

    main.appendChild(h('div', { class: 'login-wrap' },
      h('div', { class: 'login-card' },
        h('div', { class: 'login-brand' },
          h('span', { class: 'brand-mark', 'aria-hidden': 'true', text: 'IM' }),
          h('h1', { text: APP_NAME }),
          savedOrg ? h('p', { text: savedOrg }) : h('p', { text: 'Log masuk dengan ID dan PIN anda.' })),
        h('div', { class: 'card' }, form,
          h('p', { class: 'privacy' }, icon('shield', 'icon-sm'),
            h('span', { text: 'Notis privasi: sistem ini menyimpan nama, ID dan email (jika ada) pengguna serta nama peminjam, untuk rekod inventori sahaja. Data disimpan dalam Google Sheet organisasi dan hanya boleh dilihat oleh pengguna berdaftar.' }))))));
    if (!problem) idIn.focus();
  }

  function isWeakPin(pin) {
    if (/^(\d)\1{5}$/.test(pin)) return true;
    return '0123456789012345'.indexOf(pin) >= 0 || '9876543210987654'.indexOf(pin) >= 0;
  }

  function viewChangePin(ctx, main) {
    var forced = !!S.user.mesti_tukar_pin;
    var useTemp = forced && !!S.tempPin;
    var err = errorBox();
    var oldIn = useTemp ? null : pinInput('pin-lama', 'current-password');
    var newIn = pinInput('pin-baru', 'new-password');
    var confIn = pinInput('pin-sah', 'new-password');
    var fOld = oldIn ? field(forced ? 'PIN sementara' : 'PIN semasa', oldIn) : null;
    var fNew = field('PIN baharu (6 digit)', newIn, { hint: 'Elak nombor mudah seperti 123456 atau 111111.' });
    var fConf = field('Sahkan PIN baharu', confIn);
    var btn = h('button', { class: 'btn btn-block', type: 'submit' }, 'Simpan PIN baharu');

    var form = h('form', { novalidate: true }, err, fOld, fNew, fConf, btn);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      hideError(err);
      [fOld, fNew, fConf].forEach(function (f) { if (f) f.setError(''); });
      var lama = useTemp ? S.tempPin : oldIn.value.trim();
      var baru = newIn.value.trim();
      if (!useTemp && !/^\d{6}$/.test(lama)) { fOld.setError('PIN mesti 6 digit nombor.'); return; }
      if (!/^\d{6}$/.test(baru)) { fNew.setError('PIN baharu mesti 6 digit nombor.'); return; }
      if (baru === lama) { fNew.setError('PIN baharu mesti berbeza daripada PIN semasa.'); return; }
      if (isWeakPin(baru)) { fNew.setError('PIN terlalu mudah diteka. Elak nombor sama atau berturutan.'); return; }
      if (confIn.value.trim() !== baru) { fConf.setError('PIN tidak sama. Taip semula.'); return; }
      busy(btn, true);
      write('changePin', { pin_lama: lama, pin_baru: baru }).then(function (res) {
        busy(btn, false);
        S.user = res.user;
        S.tempPin = null;
        saveSession();
        shellFor = '';
        toast('PIN berjaya ditukar.');
        go('/dashboard', forced);
      }).catch(function (ex) {
        busy(btn, false);
        if (useTemp && ex.code === 'BAD_REQUEST' && /PIN semasa/.test(ex.message)) {
          S.tempPin = null; // minta PIN sementara ditaip semula
          render();
          return;
        }
        showError(err, ex, function () { form.requestSubmit(); });
      });
    });

    if (forced) {
      main.appendChild(h('div', { class: 'login-wrap' },
        h('div', { class: 'login-card' },
          h('div', { class: 'login-brand' },
            h('span', { class: 'brand-mark', 'aria-hidden': 'true', text: 'IM' }),
            h('h1', { text: 'Tetapkan PIN baharu' }),
            h('p', { text: 'Hai ' + S.user.nama + '. Untuk keselamatan, tukar PIN sementara kepada PIN 6 digit anda sendiri.' })),
          h('div', { class: 'card' }, form),
          h('p', { class: 'right' }, h('button', { type: 'button', class: 'btn btn-link', onclick: logout }, 'Log keluar')))));
      (oldIn || newIn).focus();
    } else {
      main.appendChild(pageHead('Tukar PIN', 'PIN 6 digit untuk log masuk. Sesi di peranti lain akan dilog keluar.'));
      main.appendChild(h('div', { class: 'card form' }, form));
    }
  }

  function resubmit(form) {
    if (form.requestSubmit) form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { cancelable: true }));
  }

  /** Radio bergaya cip/segmen: kelas .checked untuk pelayar tanpa sokongan :has(). */
  function radioGroup(container) {
    function sync() {
      container.querySelectorAll('label').forEach(function (l) {
        var r = l.querySelector('input');
        l.classList.toggle('checked', !!(r && r.checked));
      });
    }
    container.addEventListener('change', sync);
    sync();
    return sync;
  }

  // =========================================================================
  // Carta (Chart.js, CDN dengan SRI). Jika gagal dimuat: paparan jadual.
  // =========================================================================

  var chartPromise = null;
  function chartReady() {
    if (window.Chart) { setupChartDefaults(); return Promise.resolve(true); }
    if (chartPromise) return chartPromise;
    chartPromise = new Promise(function (resolve) {
      var el = document.getElementById('chartjs');
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        if (window.Chart) setupChartDefaults();
        resolve(!!window.Chart);
      }
      if (!el) { finish(); return; }
      el.addEventListener('load', finish);
      el.addEventListener('error', finish);
      setTimeout(finish, 10000);
      try {
        if (performance.getEntriesByName(el.src).length) setTimeout(finish, 500);
      } catch (e) { /* abaikan */ }
    });
    return chartPromise;
  }

  var chartDefaultsDone = false;
  function setupChartDefaults() {
    if (chartDefaultsDone || !window.Chart) return;
    chartDefaultsDone = true;
    var d = window.Chart.defaults;
    d.font.family = getComputedStyle(document.body).fontFamily;
    d.font.size = 12;
    d.color = '#52646D';
    d.maintainAspectRatio = false;
    d.plugins.legend.position = 'bottom';
    d.plugins.legend.labels.usePointStyle = true;
    d.plugins.legend.labels.pointStyle = 'rectRounded';
    d.plugins.legend.labels.boxWidth = 10;
    d.plugins.legend.labels.boxHeight = 10;
    d.plugins.legend.labels.padding = 14;
    d.plugins.tooltip.backgroundColor = '#14232B';
    d.plugins.tooltip.padding = 10;
    d.plugins.tooltip.cornerRadius = 6;
    d.plugins.tooltip.boxPadding = 4;
    d.plugins.tooltip.titleFont = { weight: '600' };
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) d.animation = false;
    else d.animation.duration = 400;
  }

  /** Kad carta: tajuk, carta, butang tukar ke jadual (alternatif boleh akses, DBD). */
  function chartCard(o) {
    var toggle = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' });
    var box = h('div', { class: 'chart-box' });
    var canvas = h('canvas', { role: 'img', 'aria-label': o.aria || o.title });
    box.appendChild(canvas);
    if (o.center) box.appendChild(o.center);
    if (o.height) box.style.height = o.height + 'px';
    var plot = o.scroll ? h('div', { class: 'chart-scroll' }, box) : box;
    var tableBox = h('div', { class: 'chart-table', hidden: true }, o.table());
    var note = h('p', { class: 'chart-note', hidden: true });
    var card = h('section', { class: 'card chart-card', 'aria-label': o.title },
      h('div', { class: 'chart-head' }, h('div', null, h('h2', { text: o.title }), o.sub ? h('p', { text: o.sub }) : null), o.empty ? null : toggle),
      o.empty ? h('div', { class: 'chart-empty' }, h('p', { text: o.emptyText || 'Belum ada data.' })) : [plot, tableBox, note]);
    var chart = null;
    var asTable = false;
    function setMode(t) {
      asTable = t;
      plot.hidden = t;
      tableBox.hidden = !t;
      toggle.textContent = '';
      add(toggle, t ? [icon('chart', 'icon-sm'), 'Carta'] : [icon('table', 'icon-sm'), 'Jadual']);
      toggle.setAttribute('aria-pressed', String(t));
      toggle.setAttribute('aria-label', (t ? 'Tunjuk carta: ' : 'Tunjuk jadual: ') + o.title);
    }
    toggle.addEventListener('click', function () { setMode(!asTable); });
    setMode(false);
    return {
      el: card,
      mount: function (ok) {
        if (o.empty) return null;
        if (!ok) {
          setMode(true);
          toggle.hidden = true;
          note.hidden = false;
          note.textContent = 'Carta tidak dapat dimuatkan (semak internet). Data dipaparkan sebagai jadual.';
          return null;
        }
        chart = new window.Chart(canvas, o.config());
        return chart;
      }
    };
  }

  function swatch(color) {
    var s = h('span', { class: 'swatch', 'aria-hidden': 'true' });
    s.style.background = color;
    return s;
  }
  function miniTable(headers, rows) {
    return h('table', null,
      h('thead', null, h('tr', null, headers.map(function (x, i) { return h('th', { scope: 'col', class: i > 0 ? 'num' : null, text: x }); }))),
      h('tbody', null, rows.map(function (r) {
        return h('tr', null, r.map(function (c, i) { return h('td', { class: i > 0 ? 'num' : null }, c); }));
      })));
  }
  function categoryColor(name) {
    var list = (S.settings && S.settings.kategori) || [];
    var i = list.indexOf(name);
    return i >= 0 && i < CAT_COLORS.length ? CAT_COLORS[i] : null;
  }

  // =========================================================================
  // S-02 Dashboard (F-02, F-08)
  // =========================================================================

  function viewDashboard(ctx, main) {
    var sub = h('p', { class: 'sub', text: orgName() });
    var refreshBtn = h('button', { type: 'button', class: 'btn btn-ghost', 'aria-label': 'Muat semula' }, icon('refresh'), h('span', { class: 'hide-sm', text: 'Muat semula' }));
    var head = pageHead('Dashboard', sub, [refreshBtn]);
    head.classList.add('inline');
    main.appendChild(head);
    main.appendChild(h('div', { class: 'quick-actions' },
      h('a', { class: 'btn', href: '#/stok' }, icon('updown'), 'Masuk/Keluar'),
      h('a', { class: 'btn btn-secondary', href: '#/pinjam' }, icon('swap'), 'Pinjam / Pulang'),
      isAdmin() ? h('a', { class: 'btn btn-secondary', href: '#/barang-baharu' }, icon('plus'), 'Barang baharu') : null));
    var body = h('div');
    main.appendChild(body);
    body.appendChild(dashSkeleton());
    var charts = [];
    ctx.onCleanup(function () { charts.forEach(function (c) { c.destroy(); }); charts = []; });

    function load(force) {
      busy(refreshBtn, true, 'Memuat...');
      var p = force
        ? Api.call('getDashboard', { segar: true }).then(function (d) { cache.set('dash', { t: Date.now(), v: d }); return d; })
        : cached('dash', 15000, function () { return Api.call('getDashboard', {}); });
      return p.then(function (d) {
        busy(refreshBtn, false);
        if (!ctx.alive()) return;
        setSettings(d.settings);
        charts.forEach(function (c) { c.destroy(); });
        charts = [];
        body.textContent = '';
        sub.textContent = [orgName(), 'Dikemas kini ' + dmyHm(d.dijana)].filter(Boolean).join(' · ');
        renderDashboard(d);
      }).catch(function (e) {
        busy(refreshBtn, false);
        if (!ctx.alive() || isSessionError(e)) return;
        if (force && body.querySelector('.kpi-grid')) { toast(e.message, 'error'); return; }
        loadFailed(ctx, body, e, function () { body.textContent = ''; body.appendChild(dashSkeleton()); load(true); });
      });
    }
    refreshBtn.addEventListener('click', function () { load(true); });

    function renderDashboard(d) {
      var k = d.kpi;
      var alertsCard = h('section', { class: 'card section', id: 'amaran', tabindex: '-1', 'aria-labelledby': 'h-amaran' });
      var alertCls = k.amaran_bahaya ? 'alert-bahaya' : k.amaran ? 'alert-amaran' : 'alert-ok';
      var kpis = h('div', { class: 'kpi-grid' },
        kpiCard({ label: 'Jenis barang aktif', value: k.jenis_aktif, note: 'Lihat senarai inventori', href: '#/inventori' }),
        kpiCard({ label: 'Jumlah kuantiti', value: k.jumlah_kuantiti, note: 'Semua ukuran (unit, set)' }),
        kpiCard({ label: 'Sedang dipinjam', value: k.dipinjam, note: k.pinjaman_terbuka + ' pinjaman terbuka', href: '#/pinjam?tab=pulang' }),
        kpiCard({
          label: 'Amaran', value: k.amaran, cls: alertCls,
          note: k.amaran ? (k.amaran_bahaya ? k.amaran_bahaya + ' perlu tindakan segera' : 'Perlu perhatian') : 'Semua dalam keadaan baik',
          onclick: function () { alertsCard.scrollIntoView({ block: 'start' }); alertsCard.focus({ preventScroll: true }); }
        }));

      // Panel amaran
      var list = d.amaran || [];
      add(alertsCard, [h('div', { class: 'section-head' },
        h('h2', { id: 'h-amaran', text: 'Amaran' }),
        list.length ? badge(list.length + ' isu', k.amaran_bahaya ? 'bahaya' : 'amaran') : null)]);
      if (!list.length) {
        alertsCard.appendChild(emptyState('Tiada amaran. Stok, tarikh luput, kalibrasi dan pinjaman semuanya dalam keadaan baik.', null, true));
      } else {
        var LIMIT = 6;
        var box = h('div', { class: 'alerts' });
        var moreBtn = list.length > LIMIT ? h('button', { type: 'button', class: 'btn btn-link' }) : null;
        var expanded = false;
        var drawAlerts = function () {
          box.textContent = '';
          (expanded ? list : list.slice(0, LIMIT)).forEach(function (a) { box.appendChild(alertRow(a)); });
          if (moreBtn) moreBtn.textContent = expanded ? 'Tunjuk kurang' : 'Tunjuk semua (' + list.length + ')';
        };
        if (moreBtn) moreBtn.addEventListener('click', function () { expanded = !expanded; drawAlerts(); });
        drawAlerts();
        add(alertsCard, [box, moreBtn]);
      }

      // Carta
      var c = d.carta;
      var grid = h('div', { class: 'chart-grid' });
      var cards = [stockChart(c.stok), categoryChart(c.kategori), monthlyChart(c.bulanan), unitChart(c.unit_status)];
      cards.forEach(function (x) { grid.appendChild(x.el); });

      // Jadual stok
      var q = '';
      var search = searchBox('Cari kod, nama atau kategori', '', function (v) { q = v.trim().toLowerCase(); table.refresh(); });
      var table = dataTable({
        caption: 'Jadual stok semua barang aktif',
        rows: d.items, sortKey: 'kod',
        filter: function (r) { return !q || (r.kod + ' ' + r.nama + ' ' + r.kategori).toLowerCase().indexOf(q) >= 0; },
        rowHref: function (r) { return '#/barang/' + encodeURIComponent(r.item_id); },
        columns: [
          { key: 'kod', label: 'Kod', desk: true },
          { key: 'nama', label: 'Nama', primary: true, render: function (r) { return h('span', null, h('a', { class: 'row-link', href: '#/barang/' + encodeURIComponent(r.item_id), text: r.nama }), h('span', { class: 'sub m-only', text: r.kod + (r.jenis === 'UNIT' ? ' · Unit' : '') })); } },
          { key: 'kategori', label: 'Kategori' },
          { key: 'qty_jumlah', label: 'Jumlah', num: true, render: function (r) { return qtyText(r.qty_jumlah, r.ukuran); } , sortValue: function (r) { return r.qty_jumlah; } },
          { key: 'qty_dipinjam', label: 'Dipinjam', num: true, render: function (r) { return r.jenis === 'PINJAM' ? fmtNum(r.qty_dipinjam) : '-'; }, sortValue: function (r) { return r.qty_dipinjam; } },
          { key: 'tersedia', label: 'Tersedia', num: true, render: function (r) { return fmtNum(r.tersedia); }, sortValue: function (r) { return r.tersedia; } },
          { id: 'status', label: 'Status', render: function (r) { return issueBadges(r.isu); }, sortValue: function (r) { return issueScore(r.isu); } }
        ],
        empty: function (n) { return n ? emptyState('Tiada barang sepadan dengan carian.') : emptyState('Belum ada rekod barang.', isAdmin() ? h('a', { class: 'btn', href: '#/barang-baharu' }, icon('plus'), 'Barang baharu') : null); }
      });
      var stockSection = h('section', { class: 'section', 'aria-labelledby': 'h-stok' },
        h('div', { class: 'section-head' }, h('h2', { id: 'h-stok', text: 'Jadual stok' }), h('a', { class: 'btn btn-link', href: '#/inventori' }, 'Buka inventori')),
        h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search.el)),
        table.el);

      add(body, [kpis, alertsCard, grid, stockSection]);
      chartReady().then(function (ok) {
        if (!ctx.alive()) return;
        cards.forEach(function (x) { var ch = x.mount(ok); if (ch) charts.push(ch); });
      });
    }

    function kpiCard(o) {
      var tag = o.href ? 'a' : o.onclick ? 'button' : 'div';
      var el = h(tag, { class: 'kpi' + (o.cls ? ' ' + o.cls : ''), href: o.href || null, type: tag === 'button' ? 'button' : null, onclick: o.onclick || null },
        h('div', { class: 'kpi-label', text: o.label }),
        h('div', { class: 'kpi-value', text: fmtNum(o.value) }),
        o.note ? h('div', { class: 'kpi-note', text: o.note }) : null);
      return el;
    }

    function alertRow(a) {
      var href = a.jenis === 'LEWAT_PULANG' ? '#/pinjam?tab=pulang&loan=' + encodeURIComponent(a.loan_id)
        : (a.jenis === 'LUPUT' || a.jenis === 'SERVIS') ? '#/unit?item=' + encodeURIComponent(a.item_id)
          : '#/barang/' + encodeURIComponent(a.item_id);
      return h('a', { class: 'alert-row', href: href },
        h('span', { class: 'ico ' + a.tahap, 'aria-hidden': 'true' }, icon(a.tahap === 'bahaya' ? 'alert' : 'clock', 'icon-sm')),
        h('div', { class: 'body' },
          h('div', { class: 'title' }, a.tajuk + ': ' + (a.kod ? a.kod + ' ' : '') + (a.nama || '')),
          h('div', { class: 'desc', text: a.butiran })),
        badge(a.tahap === 'bahaya' ? 'Segera' : 'Perhatian', a.tahap));
    }

    // Carta 1: stacked bar mendatar, tersedia vs dipinjam (UNIT: aktif vs rosak)
    function stockChart(rows) {
      var labels = rows.map(function (r) { return short(r.kod + ' ' + r.nama, 24); });
      var sets = [
        { label: 'Tersedia', key: 'tersedia', color: COL.tersedia },
        { label: 'Dipinjam', key: 'dipinjam', color: COL.dipinjam },
        { label: 'Rosak (unit)', key: 'rosak', color: COL.rosak }
      ];
      return chartCard({
        title: 'Stok setiap barang',
        sub: 'Tersedia, dipinjam dan unit rosak',
        aria: 'Carta bar stok setiap barang: tersedia, dipinjam dan rosak',
        empty: !rows.length, emptyText: 'Belum ada barang aktif.',
        height: Math.max(220, rows.length * 30 + 70),
        scroll: rows.length > 10,
        table: function () {
          return miniTable(['Barang', 'Tersedia', 'Dipinjam', 'Rosak'], rows.map(function (r) {
            return [r.kod + ' ' + r.nama, fmtNum(r.tersedia), r.jenis === 'PINJAM' ? fmtNum(r.dipinjam) : '-', r.jenis === 'UNIT' ? fmtNum(r.rosak) : '-'];
          }));
        },
        config: function () {
          return {
            type: 'bar',
            data: {
              labels: labels,
              datasets: sets.map(function (s) {
                return {
                  label: s.label, data: rows.map(function (r) { return r[s.key]; }),
                  backgroundColor: s.color, hoverBackgroundColor: s.color,
                  borderColor: COL.surface, borderWidth: { right: 2, left: 0, top: 0, bottom: 0 },
                  borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24
                };
              })
            },
            options: {
              indexAxis: 'y',
              interaction: { mode: 'index', axis: 'y', intersect: false },
              scales: {
                x: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: COL.grid }, border: { display: false } },
                y: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { autoSkip: false } }
              },
              plugins: {
                tooltip: {
                  callbacks: {
                    title: function (it) { var r = rows[it[0].dataIndex]; return r.kod + ' · ' + r.nama; },
                    label: function (it) { var r = rows[it.dataIndex]; return ' ' + it.dataset.label + ': ' + qtyText(it.parsed.x, r.ukuran); }
                  }
                }
              },
              onClick: function (evt, els) { if (els && els.length) location.hash = '#/barang/' + encodeURIComponent(rows[els[0].index].item_id); },
              onHover: function (evt, els) { if (evt.native && evt.native.target) evt.native.target.style.cursor = els && els.length ? 'pointer' : 'default'; }
            }
          };
        }
      });
    }

    // Carta 2: donut jenis barang ikut kategori (warna ikut kedudukan kategori dalam tetapan)
    function categoryChart(rows) {
      var named = [];
      var lain = 0;
      rows.forEach(function (r) {
        var col = categoryColor(r.kategori);
        if (col) named.push({ label: r.kategori, n: r.bilangan, color: col });
        else lain += r.bilangan;
      });
      var order = (S.settings && S.settings.kategori) || [];
      named.sort(function (a, b) { return order.indexOf(a.label) - order.indexOf(b.label); });
      if (lain) named.push({ label: 'Kategori lain', n: lain, color: COL.lain });
      var total = named.reduce(function (s, x) { return s + x.n; }, 0);
      return chartCard({
        title: 'Jenis barang ikut kategori',
        sub: 'Bilangan jenis barang, bukan kuantiti',
        aria: 'Carta donut bilangan jenis barang ikut kategori',
        empty: !total, emptyText: 'Belum ada barang aktif.',
        center: h('div', { class: 'chart-center', 'aria-hidden': 'true' }, h('strong', { text: fmtNum(total) }), h('span', { text: 'jenis barang' })),
        table: function () {
          return miniTable(['Kategori', 'Jenis barang'], named.map(function (x) { return [h('span', null, swatch(x.color), x.label), fmtNum(x.n)]; }));
        },
        config: function () {
          return {
            type: 'doughnut',
            data: {
              labels: named.map(function (x) { return x.label; }),
              datasets: [{ data: named.map(function (x) { return x.n; }), backgroundColor: named.map(function (x) { return x.color; }), borderColor: COL.surface, borderWidth: 2, hoverOffset: 4 }]
            },
            options: {
              cutout: '62%',
              plugins: {
                legend: { labels: { generateLabels: legendWithCounts } },
                tooltip: { callbacks: { label: function (it) { return ' ' + it.label + ': ' + it.parsed + ' jenis'; } } }
              }
            }
          };
        }
      });
    }

    // Carta 3: bar bulanan masuk vs keluar, 6 bulan
    function monthlyChart(rows) {
      var any = rows.some(function (r) { return r.masuk || r.keluar; });
      return chartCard({
        title: 'Stok masuk vs keluar',
        sub: '6 bulan terakhir (kuantiti)',
        aria: 'Carta bar kuantiti stok masuk dan keluar setiap bulan, 6 bulan',
        empty: !any, emptyText: 'Belum ada stok masuk atau keluar dalam 6 bulan terakhir.',
        table: function () {
          return miniTable(['Bulan', 'Masuk', 'Keluar'], rows.map(function (r) { return [monthLabel(r.bulan), fmtNum(r.masuk), fmtNum(r.keluar)]; }));
        },
        config: function () {
          return {
            type: 'bar',
            data: {
              labels: rows.map(function (r) { return monthLabel(r.bulan); }),
              datasets: [
                { label: 'Masuk', data: rows.map(function (r) { return r.masuk; }), backgroundColor: COL.masuk, hoverBackgroundColor: COL.masuk, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24 },
                { label: 'Keluar', data: rows.map(function (r) { return r.keluar; }), backgroundColor: COL.keluar, hoverBackgroundColor: COL.keluar, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24 }
              ]
            },
            options: {
              interaction: { mode: 'index', intersect: false },
              datasets: { bar: { categoryPercentage: 0.7, barPercentage: 0.9 } },
              scales: {
                y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: COL.grid }, border: { display: false } },
                x: { grid: { display: false }, border: { display: false } }
              }
            }
          };
        }
      });
    }

    // Carta 4: donut status unit
    function unitChart(st) {
      var parts = [
        { label: 'OK', n: st.ok, color: COL.ok },
        { label: 'Hampir luput', n: st.hampir, color: COL.hampir },
        { label: 'Luput', n: st.luput, color: COL.luput },
        { label: 'Tiada tarikh', n: st.tiada_tarikh, color: COL.tiada },
        { label: 'Rosak', n: st.rosak, color: COL.rosak }
      ];
      var total = parts.reduce(function (s, x) { return s + (x.n || 0); }, 0);
      return chartCard({
        title: 'Status unit',
        sub: 'Ikut tarikh luput atau servis terdekat',
        aria: 'Carta donut status unit berdaftar',
        empty: !total, emptyText: 'Belum ada unit berdaftar.',
        center: h('div', { class: 'chart-center', 'aria-hidden': 'true' }, h('strong', { text: fmtNum(total) }), h('span', { text: 'unit' })),
        table: function () {
          return miniTable(['Status', 'Unit'], parts.map(function (x) { return [h('span', null, swatch(x.color), x.label), fmtNum(x.n)]; }));
        },
        config: function () {
          return {
            type: 'doughnut',
            data: {
              labels: parts.map(function (x) { return x.label; }),
              datasets: [{ data: parts.map(function (x) { return x.n; }), backgroundColor: parts.map(function (x) { return x.color; }), borderColor: COL.surface, borderWidth: 2, hoverOffset: 4 }]
            },
            options: {
              cutout: '62%',
              plugins: {
                legend: { labels: { generateLabels: legendWithCounts } },
                tooltip: { callbacks: { label: function (it) { return ' ' + it.label + ': ' + it.parsed + ' unit'; } } }
              },
              onClick: function () { location.hash = '#/unit'; }
            }
          };
        }
      });
    }

    function legendWithCounts(chart) {
      var base = window.Chart.overrides.doughnut.plugins.legend.labels.generateLabels(chart);
      var data = chart.data.datasets[0].data;
      return base.map(function (l, i) { l.text = l.text + ' (' + data[i] + ')'; return l; });
    }

    return load(false);
  }

  // =========================================================================
  // S-03 Senarai inventori (F-03)
  // =========================================================================

  function viewInventory(ctx, main) {
    var q = ctx.query;
    var f = { q: q.get('q') || '', kategori: q.get('kategori') || '', jenis: q.get('jenis') || '', status: q.get('status') || '' };
    main.appendChild(pageHead('Inventori', 'Cari barang, tapis ikut kategori atau jenis, dan lihat baki.',
      isAdmin() ? [h('a', { class: 'btn', href: '#/barang-baharu' }, icon('plus'), 'Barang baharu')] : []));
    var body = h('div');
    main.appendChild(body);
    body.appendChild(listSkeleton());

    return loadItems().then(function (data) {
      if (!ctx.alive()) return;
      body.textContent = '';
      var kategori = data.kategori || (S.settings && S.settings.kategori) || [];
      var count = h('p', { class: 'result-count', 'aria-live': 'polite' });
      var search = searchBox('Cari kod, nama atau lokasi', f.q, function (v) { f.q = v; update(); });
      var selKat = selectEl([{ value: '', label: 'Semua kategori' }].concat(kategori.map(function (k) { return { value: k, label: k }; })), { 'aria-label': 'Tapis kategori', value: f.kategori });
      var selJenis = selectEl([{ value: '', label: 'Semua jenis' }, { value: 'GUNA_HABIS', label: 'Guna habis' }, { value: 'PINJAM', label: 'Pinjam' }, { value: 'UNIT', label: 'Unit' }], { 'aria-label': 'Tapis jenis', value: f.jenis });
      var statusOpts = [{ value: '', label: 'Semua status' }, { value: 'isu', label: 'Ada amaran' }, { value: 'ok', label: 'OK' }];
      if (isAdmin()) statusOpts.push({ value: 'tidak_aktif', label: 'Tidak aktif' });
      var selStatus = selectEl(statusOpts, { 'aria-label': 'Tapis status', value: f.status });
      selKat.addEventListener('change', function () { f.kategori = selKat.value; update(); });
      selJenis.addEventListener('change', function () { f.jenis = selJenis.value; update(); });
      selStatus.addEventListener('change', function () { f.status = selStatus.value; update(); });

      function match(r) {
        if (f.status === 'tidak_aktif') { if (r.aktif) return false; }
        else if (!r.aktif) return false;
        if (f.kategori && r.kategori !== f.kategori) return false;
        if (f.jenis && r.jenis !== f.jenis) return false;
        if (f.status === 'isu' && !(r.isu || []).length) return false;
        if (f.status === 'ok' && (r.isu || []).length) return false;
        var qq = f.q.trim().toLowerCase();
        if (qq && (r.kod + ' ' + r.nama + ' ' + (r.lokasi_rak || '') + ' ' + r.kategori).toLowerCase().indexOf(qq) < 0) return false;
        return true;
      }
      function clearFilters() {
        f = { q: '', kategori: '', jenis: '', status: '' };
        search.input.value = ''; selKat.value = ''; selJenis.value = ''; selStatus.value = '';
        update();
      }
      var table = dataTable({
        caption: 'Senarai inventori',
        rows: data.items, sortKey: 'kod', filter: match,
        rowHref: function (r) { return '#/barang/' + encodeURIComponent(r.item_id); },
        rowClass: function (r) { return r.aktif ? '' : 'inactive'; },
        onDraw: function (n) { count.textContent = fmtNum(n) + ' barang'; },
        columns: [
          { key: 'kod', label: 'Kod', desk: true },
          { key: 'nama', label: 'Nama', primary: true, render: function (r) {
            return h('span', null, h('a', { class: 'row-link', href: '#/barang/' + encodeURIComponent(r.item_id), text: r.nama }),
              h('span', { class: 'sub' }, h('span', { class: 'm-only', text: r.kod + (r.lokasi_rak ? ' · ' : '') }), r.lokasi_rak || ''));
          } },
          { key: 'kategori', label: 'Kategori' },
          { key: 'jenis', label: 'Jenis', render: function (r) { return JENIS[r.jenis] || r.jenis; } },
          { key: 'tersedia', label: 'Tersedia', num: true, render: function (r) { return fmtNum(r.tersedia) + ' / ' + qtyText(r.qty_jumlah, r.ukuran); }, sortValue: function (r) { return r.tersedia; } },
          { id: 'status', label: 'Status', render: function (r) { return issueBadges(r.isu); }, sortValue: function (r) { return issueScore(r.isu); } }
        ],
        empty: function (n) {
          return n ? emptyState('Tiada barang sepadan dengan tapisan.', h('button', { type: 'button', class: 'btn btn-secondary', onclick: clearFilters }, 'Kosongkan tapisan'))
            : emptyState('Belum ada rekod barang.', isAdmin() ? h('a', { class: 'btn', href: '#/barang-baharu' }, icon('plus'), 'Barang baharu') : null);
        }
      });
      function update() { replaceQuery('/inventori', f); table.refresh(); }
      add(body, [
        h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search.el),
          h('div', { class: 'field narrow wide-sm' }, selKat), h('div', { class: 'field narrow' }, selJenis), h('div', { class: 'field narrow' }, selStatus)),
        count, table.el]);
    }).catch(function (e) { loadFailed(ctx, body, e, function () { render(); }); });
  }

  // =========================================================================
  // S-04 Butiran barang (F-03, F-05, F-06, F-07, F-09)
  // =========================================================================

  function viewItem(ctx, main) {
    var ref = ctx.params[0];
    main.appendChild(backLink('#/inventori', 'Inventori'));
    var body = h('div');
    main.appendChild(body);
    body.appendChild(detailSkeleton());
    var key = /^BRG-\d+$/i.test(ref) ? { kod: ref } : { item_id: ref };

    return Api.call('getItem', key).then(function (d) {
      if (!ctx.alive()) return;
      body.textContent = '';
      renderItem(d);
    }).catch(function (e) {
      if (e && e.code === 'NOT_FOUND' && ctx.alive()) {
        body.textContent = '';
        body.appendChild(emptyState('Barang tidak dijumpai.', h('a', { class: 'btn btn-secondary', href: '#/inventori' }, 'Kembali ke inventori')));
        return;
      }
      loadFailed(ctx, body, e, function () { render(); });
    });

    function renderItem(d) {
      var it = d.item;
      var id = encodeURIComponent(it.item_id);
      document.title = it.nama + ' · ' + APP_NAME;
      var badges = h('div', { class: 'badges' }, badge(JENIS[it.jenis] || it.jenis, 'info'), badge(it.kategori, ''));
      if (!it.aktif) badges.appendChild(badge('Tidak aktif', ''));
      else (it.isu || []).forEach(function (i) { badges.appendChild(badge(i.label, i.tahap === 'info' ? '' : i.tahap)); });

      var actions = [];
      if (it.aktif && it.jenis !== 'UNIT') actions.push(h('a', { class: 'btn', href: '#/stok?item=' + id }, icon('updown'), 'Masuk/Keluar'));
      if (it.aktif && it.jenis === 'PINJAM') actions.push(h('a', { class: 'btn btn-secondary', href: '#/pinjam?tab=pinjam&item=' + id }, icon('swap'), 'Pinjam'));
      if (it.jenis === 'UNIT') {
        actions.push(h('a', { class: 'btn', href: '#/unit?item=' + id }, icon('tag'), 'Lihat unit'));
        if (isAdmin() && it.aktif) actions.push(h('a', { class: 'btn btn-secondary', href: '#/unit?item=' + id + '&tambah=1' }, icon('plus'), 'Tambah unit'));
      }
      if (isAdmin()) {
        actions.push(h('a', { class: 'btn btn-ghost', href: '#/barang/' + id + '/edit' }, icon('edit'), 'Edit'));
        actions.push(h('button', { type: 'button', class: 'btn btn-ghost', onclick: toggleActive }, icon('power'), it.aktif ? 'Nyahaktif' : 'Aktifkan semula'));
      }

      var head = h('div', { class: 'page-head' },
        h('div', { class: 'titles' }, h('p', { class: 'caption', text: it.kod }), h('h1', { text: it.nama }), h('div', { class: 'section-head' }, badges)),
        actions.length ? h('div', { class: 'actions' }, actions) : null);

      var stats = it.jenis === 'UNIT'
        ? [['Unit aktif', it.unit_aktif], ['Unit rosak', it.unit_rosak], ['Jumlah', it.qty_jumlah]]
        : it.jenis === 'PINJAM'
          ? [['Jumlah', it.qty_jumlah], ['Dipinjam', it.qty_dipinjam], ['Tersedia', it.tersedia]]
          : [['Jumlah', it.qty_jumlah], ['Minimum', it.min_stok], ['Tersedia', it.tersedia]];
      var statRow = h('div', { class: 'stat-row' }, stats.map(function (s) {
        return h('div', { class: 'stat' }, h('div', { class: 'stat-label', text: s[0] }), h('div', { class: 'stat-value' }, fmtNum(s[1]), ' ', h('small', { text: it.ukuran })));
      }));

      var kal = it.tarikh_kalibrasi ? h('span', null, dmy(it.tarikh_kalibrasi), ' ', h('span', { class: 'caption', text: '(' + dayPhrase(daysFromToday(it.tarikh_kalibrasi)) + ')' })) : 'Tiada';
      var info = h('dl', { class: 'info-list' },
        dtdd('Kategori', it.kategori),
        dtdd('Jenis', (JENIS[it.jenis] || it.jenis) + '. ' + (JENIS_DESC[it.jenis] || '')),
        dtdd('Ukuran', it.ukuran),
        dtdd('Minimum stok', it.min_stok ? qtyText(it.min_stok, it.ukuran) : 'Tiada (amaran stok rendah dimatikan)'),
        dtdd('Lokasi rak', it.lokasi_rak || '-'),
        dtdd('Tarikh kalibrasi', kal),
        dtdd('Nota', it.nota || '-'),
        dtdd('Didaftar', dmyHm(it.created_at) + (it.created_by ? ' oleh ' + it.created_by : '')),
        dtdd('Dikemas kini', dmyHm(it.updated_at)));

      add(body, [head, h('div', { class: 'grid-2' },
        h('section', { class: 'card', 'aria-label': 'Baki' }, h('h2', { class: 'card-title', text: 'Baki' }), h('p', { class: 'card-sub', text: it.jenis === 'UNIT' ? 'Jumlah = unit aktif + unit rosak. Unit lupus tidak dikira.' : 'Tersedia = jumlah tolak yang sedang dipinjam.' }), statRow),
        h('section', { class: 'card', 'aria-label': 'Maklumat' }, h('h2', { class: 'card-title', text: 'Maklumat' }), info))]);

      if (it.jenis === 'PINJAM' || d.pinjaman.length) body.appendChild(loansSection(d.pinjaman, it));
      if (it.jenis === 'UNIT') body.appendChild(unitsSection(d.units, it));
      body.appendChild(trxSection(d.transaksi, it));

      function toggleActive() {
        var nyah = it.aktif;
        confirmDialog({
          title: nyah ? 'Nyahaktif barang?' : 'Aktifkan semula barang?',
          message: nyah ? it.kod + ' ' + it.nama + ' tidak akan muncul dalam senarai, dashboard dan amaran. Sejarah transaksi kekal. Boleh diaktifkan semula bila-bila masa.'
            : it.kod + ' ' + it.nama + ' akan muncul semula dalam senarai dan dashboard.',
          confirmLabel: nyah ? 'Nyahaktif' : 'Aktifkan', danger: nyah
        }).then(function (ok) {
          if (!ok) return;
          write('deactivateItem', { item_id: it.item_id, aktif: !nyah }).then(function () {
            toast(nyah ? 'Barang dinyahaktif.' : 'Barang diaktifkan semula.');
            if (ctx.alive()) render();
          }).catch(function (e) { if (!isSessionError(e)) toast(e.message, 'error'); });
        });
      }
    }

    function dtdd(k, v) { return [h('dt', { text: k }), h('dd', null, v)]; }

    function loansSection(loans, it) {
      var sec = h('section', { class: 'section', 'aria-labelledby': 'h-pinjaman' },
        h('div', { class: 'section-head' }, h('h2', { id: 'h-pinjaman', text: 'Pinjaman terbuka' }), loans.length ? badge(loans.length + ' terbuka', '') : null));
      if (!loans.length) { sec.appendChild(emptyState('Tiada pinjaman terbuka untuk barang ini.')); return sec; }
      sec.appendChild(h('div', { class: 'list-grid' }, loans.map(function (l) { return loanCard(l, function () { render(); }); })));
      return sec;
    }

    function unitsSection(units, it) {
      var live = units.filter(function (u) { return u.status !== 'LUPUS'; });
      var sec = h('section', { class: 'section', 'aria-labelledby': 'h-unit' },
        h('div', { class: 'section-head' }, h('h2', { id: 'h-unit', text: 'Unit (' + live.length + ')' }),
          h('a', { class: 'btn btn-link', href: '#/unit?item=' + encodeURIComponent(it.item_id) }, 'Lihat semua unit')));
      if (!live.length) { sec.appendChild(emptyState('Belum ada unit aktif.')); return sec; }
      sec.appendChild(dataTable({
        caption: 'Unit ' + it.nama, rows: live, pageSize: 10, sortKey: 'kod_unit',
        columns: [
          { key: 'kod_unit', label: 'Kod unit', primary: true, render: function (u) { return h('strong', { text: u.kod_unit }); } },
          { key: 'no_siri', label: 'No. siri' },
          { key: 'lokasi', label: 'Lokasi' },
          { key: 'tarikh_luput', label: 'Luput', render: function (u) { return dateCell(u.tarikh_luput, u.luput); } },
          { key: 'tarikh_servis', label: 'Servis', render: function (u) { return dateCell(u.tarikh_servis, u.servis); } },
          { id: 'st', label: 'Status', render: unitBadge, sortValue: function (u) { return u.kumpulan; } }
        ]
      }).el);
      return sec;
    }

    function trxSection(trx, it) {
      var sec = h('section', { class: 'section', 'aria-labelledby': 'h-trx' },
        h('div', { class: 'section-head' }, h('h2', { id: 'h-trx', text: 'Transaksi terkini' }),
          h('a', { class: 'btn btn-link', href: '#/sejarah?item=' + encodeURIComponent(it.item_id) }, 'Sejarah penuh')));
      if (!trx.length) { sec.appendChild(emptyState('Belum ada transaksi.')); return sec; }
      sec.appendChild(dataTable({
        caption: 'Transaksi terkini ' + it.nama, rows: trx, pageSize: 10, sortKey: 'masa', sortDir: 'desc',
        columns: trxColumns(false)
      }).el);
      return sec;
    }
  }

  /** Lajur sejarah transaksi (S-04 ringkas, S-09 penuh). */
  function trxColumns(withItem) {
    var cols = [{ key: 'masa', label: 'Masa', desk: withItem, primary: !withItem, render: function (t) { return dmyHm(t.masa); } }];
    if (withItem) {
      cols.push({ id: 'barang', label: 'Barang', primary: true, sortValue: function (t) { return t.kod; }, render: function (t) {
        return h('span', null, h('a', { class: 'row-link', href: '#/barang/' + encodeURIComponent(t.item_id), text: t.nama_barang }),
          h('span', { class: 'sub', text: [t.kod, t.kod_unit, dmyHm(t.masa)].filter(Boolean).join(' · ') }));
      } });
    }
    cols.push(
      { key: 'jenis', label: 'Jenis', render: function (t) { return badge(TRX[t.jenis] || t.jenis, TRX_CLASS[t.jenis] || ''); } },
      { key: 'qty', label: 'Kuantiti', num: true, render: function (t) { return (t.jenis === 'PELARASAN' && t.qty > 0 ? '+' : '') + qtyText(t.qty, t.ukuran); } },
      { key: 'baki_jumlah', label: 'Baki', num: true, render: function (t) { return fmtNum(t.baki_jumlah); } },
      { key: 'sebab', label: 'Sebab' },
      { key: 'nota', label: 'Nota', lg: true, wide: true, sort: false },
      { key: 'user_nama', label: 'Oleh' }
    );
    return cols;
  }

  /** Kad pinjaman (S-04 dan S-07). */
  function loanCard(l, onReturned) {
    var lewat = l.lewat_hari > 0;
    var card = h('div', { class: 'list-item' + (lewat ? ' danger' : '') },
      h('div', { class: 'li-top' },
        h('div', { class: 'li-title' },
          h('a', { href: '#/barang/' + encodeURIComponent(l.item_id), text: l.kod + ' ' + l.nama_barang }),
          h('div', { class: 'li-meta' }, h('span', { text: 'Peminjam: ' + l.peminjam_nama }), h('span', { text: 'Direkod oleh ' + l.created_by_nama }))),
        lewat ? badge('Lewat ' + l.lewat_hari + ' hari', 'bahaya') : badge(l.status === 'SELESAI' ? 'Selesai' : 'Terbuka', l.status === 'SELESAI' ? 'ok' : '')),
      h('div', { class: 'li-meta' },
        h('span', { text: 'Belum pulang: ' + qtyText(l.baki, l.ukuran) + ' daripada ' + fmtNum(l.qty) }),
        h('span', { text: 'Pinjam ' + dmyOf(l.tarikh_pinjam) }),
        h('span', { text: 'Jangka pulang ' + dmy(l.tarikh_jangka_pulang) })),
      l.tujuan ? h('div', { class: 'li-meta', text: 'Tujuan: ' + l.tujuan }) : null,
      (l.qty_baik || l.qty_rosak || l.qty_hilang) ? h('div', { class: 'li-meta', text: 'Sudah pulang: baik ' + l.qty_baik + ', rosak ' + l.qty_rosak + ', hilang ' + l.qty_hilang }) : null);
    if (l.status === 'TERBUKA') {
      card.appendChild(h('div', { class: 'li-actions' }, l.boleh_pulang
        ? h('button', { type: 'button', class: 'btn btn-sm', onclick: function () { openReturnModal(l, onReturned); } }, icon('undo', 'icon-sm'), 'Pulang')
        : h('span', { class: 'caption', text: 'Hanya perekod, peminjam atau admin boleh rekod pemulangan.' })));
    }
    return card;
  }

  function openReturnModal(l, onDone) {
    var baki = l.baki;
    var err = errorBox();
    var summary = h('div', { class: 'preview col', 'aria-live': 'polite' });
    var submit = h('button', { type: 'button', class: 'btn' }, 'Sahkan pemulangan');
    var baik = qtyStepper({ value: baki, min: 0, max: baki, small: true, label: 'baik', onChange: sync });
    var rosak = qtyStepper({ value: 0, min: 0, max: baki, small: true, label: 'rosak', onChange: sync });
    var hilang = qtyStepper({ value: 0, min: 0, max: baki, small: true, label: 'hilang', onChange: sync });
    var nota = textarea({ id: uid('nota'), maxlength: 500, rows: 2 });
    function row(label, hint, st) {
      return h('div', { class: 'return-row' }, h('div', null, h('strong', { text: label }), h('div', { class: 'caption', text: hint })), st.el);
    }
    function sync() {
      var b = baik.get();
      var r = rosak.get();
      var x = hilang.get();
      var total = b + r + x;
      summary.textContent = '';
      if (total > baki) {
        add(summary, [h('span', { text: 'Jumlah ' + total + ' melebihi baki pinjaman (' + baki + ').' })]);
        summary.classList.add('bad');
      } else {
        summary.classList.remove('bad');
        add(summary, [h('span', { text: 'Dipulangkan ' + total + ' daripada ' + baki + '. Baki pinjaman selepas ini: ' + (baki - total) + '.' }),
          (r + x) ? h('span', { class: 'caption', text: 'Rosak dan hilang (' + (r + x) + ') akan ditolak daripada jumlah stok.' }) : null]);
      }
      submit.disabled = total < 1 || total > baki;
    }
    var m = openModal({
      title: 'Pulang: ' + l.kod + ' ' + l.nama_barang,
      body: [
        h('p', { class: 'caption', text: 'Peminjam: ' + l.peminjam_nama + '. Belum pulang: ' + qtyText(baki, l.ukuran) + '.' }),
        err,
        row('Baik', 'Kembali ke stok tersedia', baik),
        row('Rosak', 'Ditolak daripada jumlah', rosak),
        row('Hilang', 'Ditolak daripada jumlah', hilang),
        h('div', { class: 'field' }, h('label', { for: nota.id, text: 'Nota (pilihan)' }), nota),
        summary
      ],
      actions: [h('button', { type: 'button', class: 'btn btn-ghost', text: 'Batal', onclick: function () { m.close(); } }), submit]
    });
    sync();
    submit.addEventListener('click', function doSubmit() {
      hideError(err);
      busy(submit, true);
      m.busy = true;
      write('returnLoan', { loan_id: l.loan_id, qty_baik: baik.get(), qty_rosak: rosak.get(), qty_hilang: hilang.get(), nota: nota.value.trim() }).then(function (res) {
        m.busy = false;
        busy(submit, false);
        m.close();
        if (res && res.duplikat) toast('Pemulangan ini sudah direkod sebelum ini.', 'info');
        else toast(res.selesai ? 'Pinjaman selesai. Semua barang sudah dipulangkan.' : 'Pemulangan direkod. Baki pinjaman: ' + res.loan.baki + '.');
        if (onDone) onDone(res);
      }).catch(function (e) {
        m.busy = false;
        busy(submit, false);
        if (isSessionError(e)) { m.close(); return; }
        showError(err, e, doSubmit);
        sync();
      });
    });
  }

  // =========================================================================
  // S-05 Barang baharu / edit (F-04), admin sahaja
  // =========================================================================

  function viewItemForm(ctx, main) {
    var editId = ctx.params[0] || null;
    main.appendChild(backLink(editId ? '#/barang/' + encodeURIComponent(editId) : '#/inventori', editId ? 'Butiran barang' : 'Inventori'));
    main.appendChild(pageHead(editId ? 'Edit barang' : 'Barang baharu', editId ? 'Kemas kini maklumat barang. Kuantiti diubah melalui Masuk/Keluar atau Unit.' : 'Daftar barang baharu. Kod barang (BRG-xxx) dijana automatik.'));
    var body = h('div');
    main.appendChild(body);
    if (!editId) { buildForm(null); return Promise.resolve(); }
    body.appendChild(detailSkeleton());
    return Api.call('getItem', { item_id: editId }).then(function (d) {
      if (!ctx.alive()) return;
      body.textContent = '';
      buildForm(d.item);
    }).catch(function (e) { loadFailed(ctx, body, e, function () { render(); }); });

    function buildForm(it) {
      var kategori = ((S.settings && S.settings.kategori) || []).slice();
      if (it && kategori.indexOf(it.kategori) < 0) kategori.push(it.kategori);
      var err = errorBox();
      var nama = input({ maxlength: 120, value: it ? it.nama : '', autocomplete: 'off' });
      var kat = selectEl([{ value: '', label: '- Pilih kategori -' }].concat(kategori.map(function (k) { return { value: k, label: k }; })), { value: it ? it.kategori : '' });
      var jenisVal = it ? it.jenis : 'PINJAM';
      var jenisBox = h('div', { class: 'choice-grid', role: 'radiogroup' });
      var radioName = uid('jenis');
      ['GUNA_HABIS', 'PINJAM', 'UNIT'].forEach(function (j) {
        jenisBox.appendChild(h('label', { class: 'choice' },
          h('input', { type: 'radio', name: radioName, value: j, checked: j === jenisVal }),
          h('strong', { text: JENIS[j] }), h('span', { text: JENIS_DESC[j] })));
      });
      var ukuran = input({ maxlength: 20, value: it ? it.ukuran : 'unit', list: 'senarai-ukuran', autocomplete: 'off' });
      var ukuranList = h('datalist', { id: 'senarai-ukuran' }, UKURAN.map(function (u) { return h('option', { value: u }); }));
      var qty = qtyStepper({ value: 0, min: 0, max: QTY_MAX, label: 'kuantiti awal' });
      var prefix = input({ maxlength: 5, placeholder: 'Auto, contoh FE', autocapitalize: 'characters', autocomplete: 'off' });
      var minStok = input({ type: 'number', inputmode: 'numeric', min: 0, max: QTY_MAX, step: 1, value: it ? it.min_stok : 0 });
      var kal = input({ type: 'date', value: it ? it.tarikh_kalibrasi : '' });
      var rak = input({ maxlength: 60, value: it ? it.lokasi_rak : '', autocomplete: 'off' });
      var nota = textarea({ maxlength: 500, value: it ? it.nota : '' });

      var fNama = field('Nama barang', nama, { required: true });
      var fKat = field('Kategori', kat, { required: true, hint: 'Senarai kategori boleh diubah di Pengguna & Tetapan.' });
      var fJenis = fieldset('Jenis', jenisBox, { required: true });
      var jenisWarn = h('div', { class: 'form-note warn', hidden: true });
      var fUkuran = field('Ukuran', ukuran, { required: true, hint: 'Contoh: unit, set, kotak, pasang.' });
      var fQty = h('div', { class: 'field' }, h('label', { for: qty.input.id, text: 'Kuantiti awal' }), qty.el, h('div', { class: 'hint' }));
      var fPrefix = field('Prefix kod unit (pilihan)', prefix, { hint: '2 hingga 5 huruf/nombor. Kosongkan untuk auto ikut nama (Fire Extinguisher = FE).' });
      var fMin = field('Minimum stok', minStok, { hint: 'Amaran stok rendah bila tersedia sama atau kurang daripada nombor ini. 0 = tiada amaran.' });
      var fKal = field('Tarikh kalibrasi seterusnya (pilihan)', kal, { extra: dateEcho(kal), hint: 'Isi untuk barang yang perlu kalibrasi (contoh meter). Amaran muncul ' + ((S.settings && S.settings.hari_amaran) || 60) + ' hari lebih awal.' });
      var fRak = field('Lokasi rak (pilihan)', rak);
      var fNota = field('Nota (pilihan)', nota);
      var btn = h('button', { type: 'submit', class: 'btn' }, icon('check'), editId ? 'Simpan perubahan' : 'Simpan barang');

      function syncJenis() {
        var j = jenisBox.querySelector('input:checked').value;
        jenisVal = j;
        var isUnit = j === 'UNIT';
        if (!it) {
          fQty.querySelector('label').textContent = isUnit ? 'Bilangan unit' : 'Kuantiti awal';
          fQty.querySelector('.hint').textContent = isUnit ? 'Maksimum 500. Sistem jana kod unit (contoh FE-001) ikut bilangan ini; lengkapkan butiran di skrin Unit.' : 'Baki semasa barang ini. Boleh 0.';
          qty.setMax(isUnit ? 500 : QTY_MAX);
        }
        var convertingToUnit = isUnit && (!it || it.jenis !== 'UNIT');
        fPrefix.hidden = !convertingToUnit;
        if (it && j !== it.jenis) {
          jenisWarn.hidden = false;
          jenisWarn.textContent = '';
          add(jenisWarn, [icon('alert'), h('div', { text: j === 'UNIT'
            ? 'Tukar kepada Unit akan menjana ' + it.qty_jumlah + ' unit ikut jumlah semasa. Hanya boleh jika tiada pinjaman terbuka.'
            : it.jenis === 'UNIT' ? 'Tukar daripada Unit hanya boleh jika semua unit sudah dilupuskan.' : 'Tukar jenis hanya boleh jika tiada pinjaman terbuka.' })]);
        } else {
          jenisWarn.hidden = true;
        }
      }
      jenisBox.addEventListener('change', syncJenis);
      radioGroup(jenisBox);

      var form = h('form', { class: 'card form', novalidate: true },
        err, fNama, fKat, fJenis, jenisWarn,
        h('div', { class: 'form-row two' }, fUkuran, fMin),
        it ? null : fQty, fPrefix, fKal, fRak, fNota, ukuranList,
        h('div', { class: 'form-actions' }, btn, h('a', { class: 'btn btn-ghost', href: editId ? '#/barang/' + encodeURIComponent(editId) : '#/inventori' }, 'Batal')));
      syncJenis();
      body.appendChild(form);
      if (!it) nama.focus();

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        hideError(err);
        [fNama, fKat, fUkuran, fMin, fPrefix].forEach(function (f) { f.setError(''); });
        var payload = {
          nama: nama.value.trim(), kategori: kat.value, jenis: jenisVal, ukuran: ukuran.value.trim(),
          min_stok: minStok.value === '' ? 0 : Number(minStok.value), tarikh_kalibrasi: kal.value, lokasi_rak: rak.value.trim(), nota: nota.value.trim()
        };
        if (!payload.nama) { fNama.setError('Nama barang wajib diisi.'); return; }
        if (!payload.kategori) { fKat.setError('Sila pilih kategori.'); return; }
        if (!payload.ukuran) { fUkuran.setError('Ukuran wajib diisi.'); return; }
        if (!Number.isInteger(payload.min_stok) || payload.min_stok < 0 || payload.min_stok > QTY_MAX) { fMin.setError('Minimum stok mesti nombor bulat 0 hingga ' + QTY_MAX + '.'); return; }
        var pf = prefix.value.trim().toUpperCase();
        if (!fPrefix.hidden && pf) {
          if (!/^[A-Z][A-Z0-9]{1,4}$/.test(pf)) { fPrefix.setError('Prefix 2 hingga 5 huruf/nombor, bermula dengan huruf.'); return; }
          payload.prefix_unit = pf;
        }
        if (it) payload.item_id = it.item_id;
        else payload.qty_awal = qty.get();
        save(payload);
      });

      function save(payload) {
        busy(btn, true);
        write('saveItem', payload).then(function (res) {
          busy(btn, false);
          if (res && res.duplikat) { toast('Barang ini sudah disimpan sebelum ini.', 'info'); go('/inventori'); return; }
          if (res.tiada_perubahan) toast('Tiada perubahan untuk disimpan.', 'info');
          else toast((it ? 'Perubahan disimpan: ' : 'Barang didaftar: ') + res.item.kod + ' ' + res.item.nama + (res.unit_dijana ? '. ' + res.unit_dijana + ' unit dijana.' : '.'));
          go('/barang/' + encodeURIComponent(res.item.item_id));
        }).catch(function (e) {
          busy(btn, false);
          if (e.code === 'DUPLICATE_NAME') {
            confirmDialog({ title: 'Nama sama sudah wujud', message: e.message, confirmLabel: 'Ya, simpan juga' }).then(function (ok) {
              if (ok) save(Object.assign({}, payload, { sahkan_nama_sama: true }));
            });
            return;
          }
          showError(err, e, function () { save(payload); });
        });
      }
    }
  }

  // =========================================================================
  // S-06 Stok masuk/keluar (F-05)
  // =========================================================================

  function viewStock(ctx, main) {
    var q = ctx.query;
    main.appendChild(pageHead('Stok masuk / keluar', 'Tambah atau tolak kuantiti dengan sebab. Barang jenis Unit diurus di skrin Unit.'));
    var body = h('div');
    main.appendChild(body);
    body.appendChild(listSkeleton(3));

    return loadItems().then(function (data) {
      if (!ctx.alive()) return;
      body.textContent = '';
      var items = data.items.filter(function (i) { return i.aktif && i.jenis !== 'UNIT'; });
      if (!items.length) {
        body.appendChild(emptyState('Belum ada barang jenis Guna habis atau Pinjam.', isAdmin() ? h('a', { class: 'btn', href: '#/barang-baharu' }, icon('plus'), 'Barang baharu') : null));
        return;
      }
      var st = {
        item: items.filter(function (i) { return i.item_id === q.get('item'); })[0] || null,
        arah: q.get('arah') === 'KELUAR' ? 'KELUAR' : 'MASUK',
        sebab: ''
      };
      var err = errorBox();
      var picker = itemPicker({
        id: 'stok-barang', items: items, value: st.item ? st.item.item_id : '',
        describe: function (i) { return i.kod + ' · ' + i.nama + ' (tersedia ' + qtyText(i.tersedia, i.ukuran) + ')'; },
        onChange: function (it) { st.item = it; syncAll(); }
      });
      var infoBox = h('div', { class: 'field', 'aria-live': 'polite' });
      var segName = uid('arah');
      var seg = h('div', { class: 'seg' },
        h('label', { class: 'masuk' }, h('input', { type: 'radio', name: segName, value: 'MASUK', checked: st.arah === 'MASUK' }), icon('down'), 'Masuk'),
        h('label', { class: 'keluar' }, h('input', { type: 'radio', name: segName, value: 'KELUAR', checked: st.arah === 'KELUAR' }), icon('up'), 'Keluar'));
      var syncSeg = radioGroup(seg);
      var qty = qtyStepper({ value: 1, min: 1, max: QTY_MAX, label: 'kuantiti', onChange: function () { syncPreview(); } });
      var chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Sebab' });
      var nota = textarea({ maxlength: 500, rows: 2 });
      var fNota = field('Nota (pilihan)', nota);
      var preview = h('div', { class: 'preview', 'aria-live': 'polite' });
      var btn = h('button', { type: 'submit', class: 'btn btn-block' });

      seg.addEventListener('change', function () {
        st.arah = seg.querySelector('input:checked').value;
        syncSeg();
        syncAll();
      });

      function sebabList() {
        var base = st.arah === 'MASUK' ? SEBAB.MASUK : SEBAB.KELUAR;
        var adm = st.arah === 'MASUK' ? SEBAB.ADMIN_MASUK : SEBAB.ADMIN_KELUAR;
        return base.map(function (s) { return { s: s, admin: false }; }).concat(isAdmin() ? adm.map(function (s) { return { s: s, admin: true }; }) : []);
      }
      function drawChips() {
        var list = sebabList();
        if (!list.some(function (x) { return x.s === st.sebab; })) st.sebab = '';
        chips.textContent = '';
        var name = uid('sebab');
        list.forEach(function (x) {
          chips.appendChild(h('label', { class: 'chip' + (x.admin ? ' chip-admin' : '') },
            h('input', { type: 'radio', name: name, value: x.s, checked: x.s === st.sebab }), x.s));
        });
        radioGroup(chips);
      }
      chips.addEventListener('change', function () {
        var r = chips.querySelector('input:checked');
        st.sebab = r ? r.value : '';
        syncNota();
      });
      function syncNota() {
        fNota.labelEl.textContent = st.sebab === 'Lain-lain' ? 'Nota (wajib untuk Lain-lain)' : 'Nota (pilihan)';
      }
      function syncInfo() {
        infoBox.textContent = '';
        if (!st.item) return;
        var it = st.item;
        infoBox.appendChild(h('div', { class: 'stat-row' },
          [['Jumlah', it.qty_jumlah], ['Dipinjam', it.qty_dipinjam], ['Tersedia', it.tersedia]].map(function (s) {
            return h('div', { class: 'stat' }, h('div', { class: 'stat-label', text: s[0] }), h('div', { class: 'stat-value' }, fmtNum(s[1]), ' ', h('small', { text: it.ukuran })));
          })));
      }
      function syncPreview() {
        preview.textContent = '';
        var it = st.item;
        if (!it) { preview.hidden = true; return; }
        preview.hidden = false;
        var n = qty.get();
        var after = st.arah === 'MASUK' ? it.qty_jumlah + n : it.qty_jumlah - n;
        add(preview, [h('span', { text: 'Jumlah selepas ini' }), h('strong', { text: fmtNum(it.qty_jumlah) + ' → ' + fmtNum(after) + ' ' + it.ukuran })]);
      }
      function syncButton() {
        btn.className = 'btn btn-block ' + (st.arah === 'MASUK' ? 'btn-success' : 'btn-danger');
        btn.textContent = '';
        add(btn, [icon(st.arah === 'MASUK' ? 'down' : 'up'), st.arah === 'MASUK' ? 'Sahkan stok masuk' : 'Sahkan stok keluar']);
        btn.disabled = !st.item || (st.arah === 'KELUAR' && st.item.tersedia < 1);
      }
      function syncAll() {
        var it = st.item;
        qty.setMax(it && st.arah === 'KELUAR' ? Math.max(1, it.tersedia) : QTY_MAX);
        drawChips();
        syncNota();
        syncInfo();
        syncPreview();
        syncButton();
        if (it && st.arah === 'KELUAR' && it.tersedia < 1) {
          showError(err, { message: 'Tiada baki tersedia untuk dikeluarkan (' + (it.qty_dipinjam ? it.qty_dipinjam + ' sedang dipinjam' : 'stok habis') + ').' });
        } else hideError(err);
        replaceQuery('/stok', { item: it ? it.item_id : '', arah: st.arah === 'KELUAR' ? 'KELUAR' : '' });
      }

      var fItem = h('div', { class: 'field' }, h('label', { for: picker.select.id, text: 'Barang' }), picker.el);
      var form = h('form', { class: 'card form', novalidate: true },
        err, fItem, infoBox,
        fieldset('Jenis pergerakan', seg),
        h('div', { class: 'field' }, h('label', { for: qty.input.id, text: 'Kuantiti' }), qty.el),
        fieldset('Sebab', chips, { required: true }),
        fNota, preview, btn);
      body.appendChild(form);
      syncAll();

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        hideError(err);
        var it = st.item;
        if (!it) { showError(err, { message: 'Sila pilih barang.' }); picker.select.focus(); return; }
        var n = qty.get();
        if (n < 1) { showError(err, { message: 'Kuantiti mesti sekurang-kurangnya 1.' }); qty.input.focus(); return; }
        if (st.arah === 'KELUAR' && n > it.tersedia) { showError(err, { message: 'Baki tersedia tidak cukup. Tersedia: ' + qtyText(it.tersedia, it.ukuran) + '.' }); qty.input.focus(); return; }
        if (!st.sebab) { showError(err, { message: 'Sila pilih sebab.' }); var c = chips.querySelector('input'); if (c) c.focus(); return; }
        if (st.sebab === 'Lain-lain' && !nota.value.trim()) { showError(err, { message: 'Sila tulis nota untuk sebab Lain-lain.' }); nota.focus(); return; }
        var payload = { item_id: it.item_id, arah: st.arah, qty: n, sebab: st.sebab, nota: nota.value.trim() };
        var confirmFirst = st.sebab === 'Lupus'
          ? confirmDialog({ title: 'Lupus stok?', message: 'Lupus ' + qtyText(n, it.ukuran) + ' ' + it.nama + '. Jumlah akan berkurang dan rekod ini dilog dalam audit.', confirmLabel: 'Lupus', danger: true })
          : Promise.resolve(true);
        confirmFirst.then(function (ok) { if (ok) send(payload); });
      });

      function send(payload) {
        busy(btn, true);
        write('stockMove', payload).then(function (res) {
          busy(btn, false);
          if (res && res.duplikat) { toast('Transaksi ini sudah direkod sebelum ini.', 'info'); return; }
          var it = res.item;
          var idx = items.findIndex(function (x) { return x.item_id === it.item_id; });
          if (idx >= 0) items[idx] = it;
          st.item = it;
          toast('Stok ' + (payload.arah === 'MASUK' ? 'masuk' : 'keluar') + ' ' + qtyText(payload.qty, it.ukuran) + ': ' + it.nama + '. Baki: ' + qtyText(it.qty_jumlah, it.ukuran) + '.');
          qty.set(1, true);
          nota.value = '';
          st.sebab = '';
          picker.refreshLabels();
          syncAll();
        }).catch(function (e) {
          busy(btn, false);
          syncButton();
          if (e.code === 'INSUFFICIENT' && e.extra && st.item) {
            st.item = Object.assign({}, st.item, { tersedia: e.extra.tersedia });
            syncInfo();
          }
          showError(err, e, function () { send(payload); });
        });
      }
    }).catch(function (e) { loadFailed(ctx, body, e, function () { render(); }); });
  }

  // =========================================================================
  // S-07 Pinjam & pulang (F-06)
  // =========================================================================

  function viewLoans(ctx, main) {
    var q = ctx.query;
    var tab = q.get('tab') || (q.get('loan') ? 'pulang' : 'pinjam');
    if (['pinjam', 'pulang', 'selesai'].indexOf(tab) < 0) tab = 'pinjam';
    main.appendChild(pageHead('Pinjam & pulang', 'Rekod pinjaman barang jenis Pinjam dan pemulangannya.'));
    var panel = h('div', { role: 'tabpanel' });
    var tabs = tabBar([{ id: 'pinjam', label: 'Pinjam' }, { id: 'pulang', label: 'Pulang' }, { id: 'selesai', label: 'Selesai' }], tab, function (id) {
      replaceQuery('/pinjam', { tab: id });
      show(id, {});
    });
    main.appendChild(tabs.el);
    main.appendChild(panel);
    var gen = 0;
    function show(id, opts) {
      gen += 1;
      var my = gen;
      var alive = function () { return ctx.alive() && my === gen; };
      panel.textContent = '';
      panel.setAttribute('aria-labelledby', 'tab-' + id);
      if (id === 'pinjam') return borrowPanel(alive, opts);
      if (id === 'pulang') return returnPanel(alive, opts);
      return donePanel(alive);
    }

    function borrowPanel(alive, opts) {
      panel.appendChild(listSkeleton(3));
      return loadItems().then(function (data) {
        if (!alive()) return;
        panel.textContent = '';
        var items = data.items.filter(function (i) { return i.aktif && i.jenis === 'PINJAM'; });
        if (!items.length) { panel.appendChild(emptyState('Belum ada barang jenis Pinjam.')); return; }
        var wanted = opts.item || q.get('item');
        var st = { item: items.filter(function (i) { return i.item_id === wanted; })[0] || null };
        var err = errorBox();
        var picker = itemPicker({
          id: 'pinjam-barang', items: items, value: st.item ? st.item.item_id : '',
          describe: function (i) { return i.kod + ' · ' + i.nama + ' (tersedia ' + qtyText(i.tersedia, i.ukuran) + ')'; },
          onChange: function (it) { st.item = it; sync(); }
        });
        var info = h('div', { class: 'field', 'aria-live': 'polite' });
        var qty = qtyStepper({ value: 1, min: 1, max: QTY_MAX, label: 'kuantiti' });
        var who = uid('peminjam');
        var whoBox = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Peminjam' },
          h('label', { class: 'chip' }, h('input', { type: 'radio', name: who, value: 'saya', checked: true }), 'Saya sendiri (' + S.user.nama + ')'),
          h('label', { class: 'chip' }, h('input', { type: 'radio', name: who, value: 'lain' }), 'Orang lain'));
        radioGroup(whoBox);
        var namaLain = input({ maxlength: 80, autocomplete: 'off', placeholder: 'Nama penuh peminjam' });
        var fNama = field('Nama peminjam', namaLain, { required: true, hint: 'Contoh pelajar atau pelawat. Anda direkod sebagai perekod pinjaman.' });
        fNama.hidden = true;
        var today = todayKL();
        var tarikh = input({ type: 'date', min: today, max: addDays(today, 366), value: addDays(today, 7) });
        var fTarikh = field('Tarikh jangka pulang', tarikh, { required: true, extra: dateEcho(tarikh) });
        var tujuan = input({ maxlength: 200, autocomplete: 'off', placeholder: 'Contoh: amali Tingkatan 4' });
        var btn = h('button', { type: 'submit', class: 'btn btn-block' }, icon('check'), 'Sahkan pinjaman');
        whoBox.addEventListener('change', function () {
          var lain = whoBox.querySelector('input:checked').value === 'lain';
          fNama.hidden = !lain;
          if (lain) namaLain.focus();
        });
        function sync() {
          info.textContent = '';
          var it = st.item;
          qty.setMax(it ? Math.max(1, it.tersedia) : QTY_MAX);
          btn.disabled = !it || it.tersedia < 1;
          if (it) {
            info.appendChild(h('div', { class: 'stat-row' },
              [['Jumlah', it.qty_jumlah], ['Dipinjam', it.qty_dipinjam], ['Tersedia', it.tersedia]].map(function (s) {
                return h('div', { class: 'stat' }, h('div', { class: 'stat-label', text: s[0] }), h('div', { class: 'stat-value' }, fmtNum(s[1]), ' ', h('small', { text: it.ukuran })));
              })));
            if (it.tersedia < 1) showError(err, { message: 'Semua ' + it.nama + ' sedang dipinjam atau habis.' });
            else hideError(err);
          }
          replaceQuery('/pinjam', { tab: 'pinjam', item: it ? it.item_id : '' });
        }
        var form = h('form', { class: 'card form', novalidate: true },
          err,
          h('div', { class: 'field' }, h('label', { for: picker.select.id, text: 'Barang' }), picker.el),
          info,
          h('div', { class: 'field' }, h('label', { for: qty.input.id, text: 'Kuantiti' }), qty.el),
          fieldset('Peminjam', whoBox),
          fNama, fTarikh,
          field('Tujuan (pilihan)', tujuan),
          btn);
        panel.appendChild(form);
        sync();

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          hideError(err);
          fNama.setError(''); fTarikh.setError('');
          var it = st.item;
          if (!it) { showError(err, { message: 'Sila pilih barang.' }); picker.select.focus(); return; }
          var n = qty.get();
          if (n < 1 || n > it.tersedia) { showError(err, { message: 'Kuantiti mesti 1 hingga ' + it.tersedia + '.' }); qty.input.focus(); return; }
          var diri = whoBox.querySelector('input:checked').value === 'saya';
          if (!diri && !namaLain.value.trim()) { fNama.setError('Sila isi nama peminjam.'); return; }
          if (!tarikh.value) { fTarikh.setError('Sila pilih tarikh jangka pulang.'); return; }
          if (tarikh.value < todayKL()) { fTarikh.setError('Tarikh tidak boleh sebelum hari ini.'); return; }
          send({ item_id: it.item_id, qty: n, diri_sendiri: diri, peminjam_nama: diri ? '' : namaLain.value.trim(), tarikh_jangka_pulang: tarikh.value, tujuan: tujuan.value.trim() });
        });
        function send(payload) {
          busy(btn, true);
          write('createLoan', payload).then(function (res) {
            busy(btn, false);
            if (res && res.duplikat) { toast('Pinjaman ini sudah direkod sebelum ini.', 'info'); return; }
            var it = res.item;
            var idx = items.findIndex(function (x) { return x.item_id === it.item_id; });
            if (idx >= 0) items[idx] = it;
            st.item = it;
            toast(qtyText(payload.qty, it.ukuran) + ' ' + it.nama + ' dipinjam oleh ' + res.loan.peminjam_nama + '. Tersedia: ' + fmtNum(it.tersedia) + '.', 'ok', {
              action: { label: 'Lihat', fn: function () { tabs.select('pulang'); } }
            });
            qty.set(1, true);
            tujuan.value = '';
            namaLain.value = '';
            picker.refreshLabels();
            sync();
          }).catch(function (e) {
            busy(btn, false);
            if (e.code === 'INSUFFICIENT' && e.extra && st.item) { st.item = Object.assign({}, st.item, { tersedia: e.extra.tersedia }); }
            showError(err, e, function () { send(payload); });
          });
        }
      }).catch(function (e) { if (alive()) loadFailed(ctx, panel, e, function () { show('pinjam', opts); }); });
    }

    function returnPanel(alive, opts) {
      panel.appendChild(listSkeleton(4));
      return Api.call('listLoans', { status: 'TERBUKA' }).then(function (res) {
        if (!alive()) return;
        panel.textContent = '';
        var loans = res.pinjaman;
        var f = { q: '', saya: false, item: q.get('item') || '' };
        var count = h('p', { class: 'result-count', 'aria-live': 'polite' });
        var list = h('div', { class: 'list-grid' });
        var search = searchBox('Cari barang atau peminjam', '', function (v) { f.q = v.trim().toLowerCase(); draw(); });
        var mine = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, 'Pinjaman saya sahaja');
        mine.addEventListener('click', function () { f.saya = !f.saya; mine.setAttribute('aria-pressed', String(f.saya)); draw(); });
        var itemChip = null;
        if (f.item) {
          var nm = (loans.filter(function (l) { return l.item_id === f.item; })[0] || {}).nama_barang || 'barang dipilih';
          itemChip = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', 'aria-label': 'Buang tapisan barang ' + nm }, 'Barang: ' + nm, icon('x', 'icon-sm'));
          itemChip.addEventListener('click', function () { f.item = ''; itemChip.remove(); replaceQuery('/pinjam', { tab: 'pulang' }); draw(); });
        }
        function draw() {
          var rows = loans.filter(function (l) {
            if (f.item && l.item_id !== f.item) return false;
            if (f.saya && !(l.created_by === S.user.user_id || l.peminjam_user_id === S.user.user_id)) return false;
            if (f.q && (l.kod + ' ' + l.nama_barang + ' ' + l.peminjam_nama).toLowerCase().indexOf(f.q) < 0) return false;
            return true;
          });
          list.textContent = '';
          count.textContent = rows.length + ' pinjaman terbuka';
          if (!rows.length) {
            list.appendChild(emptyState(loans.length ? 'Tiada pinjaman sepadan.' : 'Tiada pinjaman terbuka. Semua barang sudah dipulangkan.', h('button', { type: 'button', class: 'btn btn-secondary', onclick: function () { tabs.select('pinjam'); } }, 'Rekod pinjaman'), !loans.length));
            return;
          }
          rows.forEach(function (l) { list.appendChild(loanCard(l, function () { show('pulang', {}); })); });
        }
        add(panel, [h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search.el), h('div', { class: 'chips' }, mine, itemChip)), count, list]);
        draw();
        var loanId = opts.loan || q.get('loan');
        if (loanId) {
          var target = loans.filter(function (l) { return l.loan_id === loanId; })[0];
          replaceQuery('/pinjam', { tab: 'pulang', item: f.item });
          if (target && target.boleh_pulang) openReturnModal(target, function () { show('pulang', {}); });
          else if (target) toast('Hanya perekod, peminjam atau admin boleh rekod pemulangan ini.', 'info');
        }
      }).catch(function (e) { if (alive()) loadFailed(ctx, panel, e, function () { show('pulang', opts); }); });
    }

    function donePanel(alive) {
      panel.appendChild(listSkeleton(4));
      return Api.call('listLoans', { status: 'SELESAI' }).then(function (res) {
        if (!alive()) return;
        panel.textContent = '';
        var qq = '';
        var search = searchBox('Cari barang atau peminjam', '', function (v) { qq = v.trim().toLowerCase(); table.refresh(); });
        var table = dataTable({
          caption: 'Pinjaman selesai', rows: res.pinjaman, sortKey: 'tarikh_selesai', sortDir: 'desc',
          filter: function (l) { return !qq || (l.kod + ' ' + l.nama_barang + ' ' + l.peminjam_nama).toLowerCase().indexOf(qq) >= 0; },
          columns: [
            { id: 'barang', label: 'Barang', primary: true, sortValue: function (l) { return l.kod; }, render: function (l) {
              return h('span', null, h('a', { class: 'row-link', href: '#/barang/' + encodeURIComponent(l.item_id), text: l.nama_barang }), h('span', { class: 'sub', text: l.kod }));
            } },
            { key: 'peminjam_nama', label: 'Peminjam' },
            { key: 'qty', label: 'Kuantiti', num: true, render: function (l) { return qtyText(l.qty, l.ukuran); } },
            { id: 'keadaan', label: 'Keadaan pulang', sort: false, render: function (l) { return 'Baik ' + l.qty_baik + ', rosak ' + l.qty_rosak + ', hilang ' + l.qty_hilang; } },
            { key: 'tarikh_pinjam', label: 'Pinjam', render: function (l) { return dmyOf(l.tarikh_pinjam); } },
            { key: 'tarikh_selesai', label: 'Selesai', render: function (l) { return dmyOf(l.tarikh_selesai); } },
            { key: 'created_by_nama', label: 'Direkod oleh', lg: true }
          ],
          empty: function (n) { return emptyState(n ? 'Tiada pinjaman sepadan.' : 'Belum ada pinjaman yang selesai.'); }
        });
        add(panel, [h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search.el)), table.el]);
      }).catch(function (e) { if (alive()) loadFailed(ctx, panel, e, function () { show('selesai', {}); }); });
    }

    return show(tab, {});
  }

  // =========================================================================
  // S-08 Unit berdaftar (F-07, F-08): admin urus, staf lihat
  // =========================================================================

  function viewUnits(ctx, main) {
    var q = ctx.query;
    var f = { item: q.get('item') || '', status: q.get('status') || '', q: q.get('q') || '', kumpulan: q.get('kumpulan') || '' };
    var addBtn = isAdmin() ? h('button', { type: 'button', class: 'btn' }, icon('plus'), 'Tambah unit') : null;
    main.appendChild(pageHead('Unit berdaftar', 'Setiap unit direkod satu-satu: no. siri, lokasi, tarikh luput dan servis.', addBtn ? [addBtn] : []));
    var body = h('div');
    main.appendChild(body);
    var barang = [];
    var openedAdd = false;
    if (addBtn) addBtn.addEventListener('click', function () { openUnitModal(null, barang, f.item, reload); });

    function reload() {
      body.textContent = '';
      body.appendChild(listSkeleton(5));
      return Api.call('listUnits', { item_id: f.item, status: f.status }).then(function (res) {
        if (!ctx.alive()) return;
        body.textContent = '';
        barang = res.barang_unit;
        draw(res.units);
        if (!openedAdd && isAdmin() && q.get('tambah') === '1') {
          openedAdd = true;
          replaceQuery('/unit', { item: f.item, status: f.status });
          openUnitModal(null, barang, f.item, reload);
        }
      }).catch(function (e) { loadFailed(ctx, body, e, reload); });
    }

    function draw(units) {
      var selItem = selectEl([{ value: '', label: 'Semua barang unit' }].concat(barang.map(function (b) { return { value: b.item_id, label: b.kod + ' · ' + b.nama }; })), { 'aria-label': 'Tapis barang', value: f.item });
      var selStatus = selectEl([{ value: '', label: 'Aktif dan rosak' }, { value: 'LUPUS', label: 'Lupus' }, { value: 'SEMUA', label: 'Semua status' }], { 'aria-label': 'Tapis status', value: f.status });
      selItem.addEventListener('change', function () { f.item = selItem.value; sync(); reload(); });
      selStatus.addEventListener('change', function () { f.status = selStatus.value; sync(); reload(); });
      var search = searchBox('Cari kod unit, no. siri atau lokasi', f.q, function (v) { f.q = v; sync(); table.refresh(); });

      var groups = [
        { id: '', label: 'Semua' }, { id: 'ok', label: 'OK' }, { id: 'hampir', label: 'Hampir luput' },
        { id: 'luput', label: 'Luput' }, { id: 'tiada_tarikh', label: 'Tiada tarikh' }, { id: 'rosak', label: 'Rosak' }
      ];
      var counts = {};
      units.forEach(function (u) { counts[u.kumpulan] = (counts[u.kumpulan] || 0) + 1; });
      var chipBox = h('div', { class: 'chips', role: 'group', 'aria-label': 'Tapis ikut keadaan' });
      groups.forEach(function (g) {
        var n = g.id ? (counts[g.id] || 0) : units.length;
        if (g.id && !n && f.kumpulan !== g.id) return;
        var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(f.kumpulan === g.id) }, g.label, h('span', { class: 'count', text: '(' + n + ')' }));
        b.addEventListener('click', function () {
          f.kumpulan = g.id;
          chipBox.querySelectorAll('.chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c === b)); });
          sync();
          table.refresh();
        });
        chipBox.appendChild(b);
      });

      var cols = [
        { key: 'kod_unit', label: 'Kod unit', primary: true, sortValue: function (u) { return u.kod_unit; }, render: function (u) {
          return h('span', null, h('strong', { text: u.kod_unit }), h('span', { class: 'sub' }, h('a', { href: '#/barang/' + encodeURIComponent(u.item_id), text: u.nama_barang })));
        } },
        { key: 'no_siri', label: 'No. siri' },
        { key: 'lokasi', label: 'Lokasi' },
        { key: 'tarikh_luput', label: 'Tarikh luput', render: function (u) { return dateCell(u.tarikh_luput, u.luput); } },
        { key: 'tarikh_servis', label: 'Servis seterusnya', render: function (u) { return dateCell(u.tarikh_servis, u.servis); } },
        { id: 'st', label: 'Status', render: unitBadge, sortValue: function (u) { return ['luput', 'rosak', 'hampir', 'tiada_tarikh', 'ok', 'lupus'].indexOf(u.kumpulan); } }
      ];
      if (isAdmin()) {
        cols.push({ id: 'aksi', label: 'Tindakan', wide: true, sort: false, render: function (u) {
          return h('button', { type: 'button', class: 'btn btn-secondary btn-sm', 'aria-label': 'Edit unit ' + u.kod_unit, onclick: function () { openUnitModal(u, barang, '', reload); } }, icon('edit', 'icon-sm'), 'Edit');
        } });
      }
      var table = dataTable({
        caption: 'Senarai unit', rows: units, sortKey: 'kod_unit', columns: cols,
        filter: function (u) {
          if (f.kumpulan && u.kumpulan !== f.kumpulan) return false;
          var qq = f.q.trim().toLowerCase();
          return !qq || (u.kod_unit + ' ' + u.no_siri + ' ' + u.lokasi + ' ' + u.nama_barang).toLowerCase().indexOf(qq) >= 0;
        },
        rowClass: function (u) { return u.status === 'LUPUS' ? 'inactive' : ''; },
        empty: function (n) {
          return n ? emptyState('Tiada unit sepadan dengan tapisan.')
            : emptyState('Belum ada rekod unit.', isAdmin() && barang.length ? h('button', { type: 'button', class: 'btn', onclick: function () { openUnitModal(null, barang, f.item, reload); } }, icon('plus'), 'Tambah unit') : null);
        }
      });
      function sync() { replaceQuery('/unit', f); }
      add(body, [
        h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search.el), h('div', { class: 'field narrow wide-sm' }, selItem), h('div', { class: 'field narrow' }, selStatus)),
        h('div', { class: 'field' }, chipBox),
        isAdmin() ? null : h('p', { class: 'caption', text: 'Hanya admin boleh mengubah unit. Lapor kepada admin jika ada unit rosak atau hilang.' }),
        table.el]);
    }

    return reload();
  }

  function openUnitModal(u, barang, itemId, onSaved) {
    var isNew = !u;
    var err = errorBox();
    var selBarang = isNew ? selectEl([{ value: '', label: '- Pilih barang -' }].concat(barang.map(function (b) { return { value: b.item_id, label: b.kod + ' · ' + b.nama }; })), { value: itemId || '' }) : null;
    var bil = isNew ? qtyStepper({ value: 1, min: 1, max: 50, small: true, label: 'bilangan unit', onChange: function (n) { siri.disabled = n > 1; if (n > 1) siri.value = ''; } }) : null;
    var siri = input({ maxlength: 60, value: u ? u.no_siri : '', autocomplete: 'off' });
    var lokasi = input({ maxlength: 80, value: u ? u.lokasi : '', autocomplete: 'off' });
    var luput = input({ type: 'date', value: u ? u.tarikh_luput : '' });
    var servis = input({ type: 'date', value: u ? u.tarikh_servis : '' });
    var statusOpts = [{ value: 'AKTIF', label: 'Aktif' }, { value: 'ROSAK', label: 'Rosak' }];
    if (!isNew) statusOpts.push({ value: 'LUPUS', label: 'Lupus (keluar daripada jumlah)' });
    var status = selectEl(statusOpts, { value: u ? u.status : 'AKTIF' });
    var nota = textarea({ maxlength: 500, rows: 2, value: u ? u.nota : '' });
    var btn = h('button', { type: 'button', class: 'btn' }, icon('check'), isNew ? 'Tambah' : 'Simpan');
    var fBarang = isNew ? field('Barang', selBarang, { required: true }) : null;
    var m = openModal({
      title: isNew ? 'Tambah unit' : 'Edit unit ' + u.kod_unit,
      body: [
        isNew ? null : h('p', { class: 'caption', text: u.nama_barang + ' (' + u.kod + ')' }),
        err,
        fBarang,
        isNew ? h('div', { class: 'field' }, h('label', { for: bil.input.id, text: 'Bilangan unit' }), bil.el, h('div', { class: 'hint', text: 'Kod unit dijana automatik. Jumlah barang bertambah ikut bilangan ini.' })) : null,
        field('No. siri', siri, { hint: isNew ? 'Hanya bila tambah satu unit.' : null }),
        field('Lokasi', lokasi),
        h('div', { class: 'form-row two' },
          field('Tarikh luput', luput, { extra: dateEcho(luput) }),
          field('Tarikh servis seterusnya', servis, { extra: dateEcho(servis) })),
        field('Status', status, { hint: 'Lupus menolak jumlah barang. Unit rosak masih dikira dalam jumlah.' }),
        field('Nota', nota)
      ],
      actions: [h('button', { type: 'button', class: 'btn btn-ghost', text: 'Batal', onclick: function () { m.close(); } }), btn]
    });

    btn.addEventListener('click', function () {
      hideError(err);
      var payload = {
        no_siri: siri.value.trim(), lokasi: lokasi.value.trim(), tarikh_luput: luput.value, tarikh_servis: servis.value,
        status: status.value, nota: nota.value.trim()
      };
      if (isNew) {
        if (!selBarang.value) { fBarang.setError('Sila pilih barang.'); return; }
        payload.item_id = selBarang.value;
        payload.bilangan = bil.get();
      } else {
        payload.unit_id = u.unit_id;
      }
      var check = !isNew && payload.status === 'LUPUS' && u.status !== 'LUPUS'
        ? confirmDialog({ title: 'Lupus unit ' + u.kod_unit + '?', message: 'Unit ini akan dikeluarkan daripada jumlah ' + u.nama_barang + '. Rekod dan sejarah kekal.', confirmLabel: 'Lupus', danger: true })
        : Promise.resolve(true);
      check.then(function (ok) { if (ok) send(payload); });
    });

    function send(payload) {
      busy(btn, true);
      m.busy = true;
      write('saveUnit', payload).then(function (res) {
        m.busy = false;
        busy(btn, false);
        m.close();
        if (res && res.duplikat) toast('Perubahan ini sudah direkod sebelum ini.', 'info');
        else if (res.tiada_perubahan) toast('Tiada perubahan untuk disimpan.', 'info');
        else if (isNew) toast(res.units.length + ' unit ditambah: ' + res.units.map(function (x) { return x.kod_unit; }).join(', ') + '.');
        else toast('Unit ' + res.unit.kod_unit + ' dikemas kini.');
        if (onSaved) onSaved();
      }).catch(function (e) {
        m.busy = false;
        busy(btn, false);
        if (isSessionError(e)) { m.close(); return; }
        showError(err, e, function () { send(payload); });
      });
    }
  }

  // =========================================================================
  // S-09 Sejarah & export CSV (F-09)
  // =========================================================================

  function viewHistory(ctx, main) {
    var q = ctx.query;
    var today = todayKL();
    var f = { dari: q.get('dari') || addDays(today, -29), hingga: q.get('hingga') || today, item: q.get('item') || '', jenis: q.get('jenis') || '' };
    main.appendChild(pageHead('Sejarah & export', 'Semua pergerakan barang dengan tarikh, sebab dan nama perekod.'));
    var err = errorBox();
    var dari = input({ type: 'date', value: f.dari, max: today });
    var hingga = input({ type: 'date', value: f.hingga, max: today });
    var selItem = selectEl([{ value: '', label: 'Semua barang' }], { 'aria-label': 'Barang' });
    var selJenis = selectEl([{ value: '', label: 'Semua jenis' }].concat(Object.keys(TRX).map(function (k) { return { value: k, label: TRX[k] }; })), { value: f.jenis });
    var btnTapis = h('button', { type: 'submit', class: 'btn' }, icon('search'), 'Tapis');
    var btnCsv = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('download'), 'Muat turun CSV');
    var quick = h('div', { class: 'chips' }, [7, 30, 90].map(function (n) {
      return h('button', { type: 'button', class: 'chip', onclick: function () { dari.value = addDays(todayKL(), -(n - 1)); hingga.value = todayKL(); resubmit(form); } }, n + ' hari');
    }));
    var form = h('form', { class: 'card', novalidate: true },
      err,
      h('div', { class: 'toolbar' },
        field('Dari', dari, { extra: dateEcho(dari) }), field('Hingga', hingga, { extra: dateEcho(hingga) }),
        field('Barang', selItem), field('Jenis', selJenis)),
      h('div', { class: 'btn-row' }, btnTapis, btnCsv, quick));
    var results = h('div', { class: 'section' });
    main.appendChild(form);
    main.appendChild(results);

    loadItems().then(function (data) {
      if (!ctx.alive()) return;
      data.items.forEach(function (i) { selItem.appendChild(h('option', { value: i.item_id, text: i.kod + ' · ' + i.nama + (i.aktif ? '' : ' (tidak aktif)') })); });
      selItem.value = f.item;
    }).catch(function () { /* senarai barang pilihan sahaja */ });

    function readFilters() {
      var x = { dari: dari.value, hingga: hingga.value, item_id: selItem.value || f.item, jenis: selJenis.value };
      if (!x.dari || !x.hingga) { showError(err, { message: 'Sila isi kedua-dua tarikh.' }); return null; }
      if (x.dari > x.hingga) { showError(err, { message: 'Tarikh "Dari" mesti sebelum atau sama dengan tarikh "Hingga".' }); return null; }
      return x;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      hideError(err);
      var x = readFilters();
      if (!x) return;
      f = { dari: x.dari, hingga: x.hingga, item: x.item_id, jenis: x.jenis };
      replaceQuery('/sejarah', f);
      load(x);
    });

    btnCsv.addEventListener('click', function () {
      hideError(err);
      var x = readFilters();
      if (!x) return;
      busy(btnCsv, true, 'Menyediakan...');
      Api.call('exportCsv', x).then(function (res) {
        busy(btnCsv, false);
        var blob = new Blob(['﻿' + res.csv], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = h('a', { href: url, download: res.nama_fail });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        toast('CSV dimuat turun: ' + res.bilangan + ' rekod.' + (res.terpotong ? ' Julat terlalu besar, sebahagian rekod tidak dimasukkan.' : ''));
      }).catch(function (e) {
        busy(btnCsv, false);
        showError(err, e, function () { btnCsv.click(); });
      });
    });

    function load(x) {
      results.textContent = '';
      results.appendChild(listSkeleton(5));
      busy(btnTapis, true, 'Memuat...');
      return Api.call('listTransactions', x).then(function (res) {
        busy(btnTapis, false);
        if (!ctx.alive()) return;
        results.textContent = '';
        var head = h('p', { class: 'result-count', text: fmtNum(res.jumlah) + ' rekod dari ' + dmy(res.dari) + ' hingga ' + dmy(res.hingga) + (res.terpotong ? '. Hanya 2,000 terbaru dipaparkan; kecilkan julat tarikh atau muat turun CSV.' : '') });
        var table = dataTable({
          caption: 'Sejarah transaksi', rows: res.rows, sortKey: 'masa', sortDir: 'desc',
          columns: trxColumns(true),
          empty: function () { return emptyState('Belum ada rekod dalam julat ini.'); }
        });
        add(results, [head, table.el]);
      }).catch(function (e) {
        busy(btnTapis, false);
        loadFailed(ctx, results, e, function () { load(x); });
      });
    }

    var first = readFilters();
    return first ? load({ dari: f.dari, hingga: f.hingga, item_id: f.item, jenis: f.jenis }) : null;
  }

  // =========================================================================
  // S-10 Pengguna, tetapan dan audit (F-10, F-08), admin sahaja
  // =========================================================================

  function viewAdmin(ctx, main) {
    var tab = ctx.query.get('tab') || 'pengguna';
    if (['pengguna', 'tetapan', 'audit'].indexOf(tab) < 0) tab = 'pengguna';
    main.appendChild(pageHead('Pengguna & tetapan', 'Urus akaun staf, tempoh amaran, kategori dan semak log audit.'));
    var panel = h('div', { role: 'tabpanel' });
    var tabs = tabBar([{ id: 'pengguna', label: 'Pengguna' }, { id: 'tetapan', label: 'Tetapan' }, { id: 'audit', label: 'Audit' }], tab, function (id) {
      replaceQuery('/admin', { tab: id });
      show(id);
    });
    add(main, [tabs.el, panel]);
    var gen = 0;
    function show(id) {
      gen += 1;
      var my = gen;
      var alive = function () { return ctx.alive() && my === gen; };
      panel.textContent = '';
      panel.setAttribute('aria-labelledby', 'tab-' + id);
      if (id === 'pengguna') return usersPanel(alive);
      if (id === 'tetapan') return settingsPanel();
      return auditPanel(alive);
    }

    function usersPanel(alive) {
      panel.appendChild(listSkeleton(4));
      return Api.call('listUsers', {}).then(function (res) {
        if (!alive()) return;
        panel.textContent = '';
        var addBtn = h('button', { type: 'button', class: 'btn', onclick: function () { openUserModal(null, function () { show('pengguna'); }); } }, icon('plus'), 'Tambah pengguna');
        var list = h('div', { class: 'list-grid' }, res.users.map(userCard));
        add(panel, [h('div', { class: 'section-head' }, h('p', { class: 'caption', text: res.users.length + ' akaun. PIN tidak pernah dipaparkan selepas diberi.' }), addBtn), list]);
      }).catch(function (e) { if (alive()) loadFailed(ctx, panel, e, function () { show('pengguna'); }); });
    }

    function userCard(u) {
      var self = u.user_id === S.user.user_id;
      var badges = h('div', { class: 'badges' }, badge(roleLabel(u.role), u.role === 'ADMIN' ? 'info' : ''));
      if (!u.aktif) badges.appendChild(badge('Tidak aktif', ''));
      if (u.dikunci) badges.appendChild(badge('Dikunci', 'bahaya'));
      if (u.mesti_tukar_pin && u.aktif) badges.appendChild(badge('Belum tukar PIN', 'amaran'));
      var actions = h('div', { class: 'li-actions' },
        h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: function () { openUserModal(u, function () { show('pengguna'); }); } }, icon('edit', 'icon-sm'), 'Edit'));
      if (!self) {
        actions.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { resetPin(u); } }, icon('key', 'icon-sm'), 'Reset PIN'));
        actions.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { toggleUser(u); } }, icon('power', 'icon-sm'), u.aktif ? 'Nyahaktif' : 'Aktifkan'));
      }
      return h('div', { class: 'list-item' },
        h('div', { class: 'li-top' },
          h('div', { class: 'li-title' }, u.nama, self ? h('span', { class: 'caption', text: ' (anda)' }) : null,
            h('div', { class: 'li-meta' }, h('span', { text: 'ID: ' + u.user_id }), h('span', { text: u.email || 'tiada email' }))),
          badges),
        actions);
    }

    function resetPin(u) {
      confirmDialog({
        title: 'Reset PIN ' + u.nama + '?',
        message: 'PIN lama tidak boleh digunakan lagi. Pengguna akan dilog keluar dan wajib tukar PIN sementara yang baharu. Akaun yang dikunci juga dibuka.',
        confirmLabel: 'Reset PIN', danger: true
      }).then(function (ok) {
        if (!ok) return;
        write('resetPin', { user_id: u.user_id }).then(function (res) {
          showPinModal('PIN baharu untuk ' + res.nama, res.nama, res.user_id, res.pin_sementara);
          show('pengguna');
        }).catch(function (e) { if (!isSessionError(e)) toast(e.message, 'error'); });
      });
    }

    function toggleUser(u) {
      var nyah = u.aktif;
      confirmDialog({
        title: (nyah ? 'Nyahaktif ' : 'Aktifkan ') + u.nama + '?',
        message: nyah ? 'Pengguna ini akan dilog keluar dan tidak boleh log masuk. Rekod lama kekal.' : 'Pengguna ini boleh log masuk semula dengan PIN sedia ada.',
        confirmLabel: nyah ? 'Nyahaktif' : 'Aktifkan', danger: nyah
      }).then(function (ok) {
        if (!ok) return;
        write('saveUser', { baru: false, user_id: u.user_id, nama: u.nama, email: u.email, role: u.role, aktif: !nyah }).then(function () {
          toast(nyah ? 'Pengguna dinyahaktif.' : 'Pengguna diaktifkan.');
          show('pengguna');
        }).catch(function (e) { if (!isSessionError(e)) toast(e.message, 'error'); });
      });
    }

    function settingsPanel() {
      var s = S.settings || {};
      var err = errorBox();
      var nama = input({ maxlength: 80, value: s.nama_organisasi || '' });
      var hari = input({ type: 'number', inputmode: 'numeric', min: 1, max: 365, step: 1, value: s.hari_amaran || 60 });
      var emailOn = h('input', { type: 'checkbox', checked: s.email_alert_aktif !== false });
      var cats = (s.kategori || []).slice();
      var catBox = h('div', { class: 'cat-editor', 'aria-live': 'polite' });
      var catIn = input({ maxlength: 40, placeholder: 'Kategori baharu', 'aria-label': 'Nama kategori baharu', autocomplete: 'off' });
      var catErr = h('div', { class: 'error', hidden: true });
      function drawCats() {
        catBox.textContent = '';
        cats.forEach(function (c, i) {
          catBox.appendChild(h('span', { class: 'cat-pill' }, c, h('button', { type: 'button', 'aria-label': 'Buang kategori ' + c, onclick: function () { cats.splice(i, 1); drawCats(); } }, icon('x', 'icon-sm'))));
        });
      }
      function addCat() {
        var v = catIn.value.trim();
        catErr.hidden = true;
        if (!v) return;
        if (v.indexOf(',') >= 0) { catErr.textContent = 'Nama kategori tidak boleh ada koma.'; catErr.hidden = false; return; }
        if (cats.some(function (c) { return c.toLowerCase() === v.toLowerCase(); })) { catErr.textContent = 'Kategori ini sudah ada.'; catErr.hidden = false; return; }
        cats.push(v);
        catIn.value = '';
        drawCats();
        catIn.focus();
      }
      catIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addCat(); } });
      drawCats();
      var btn = h('button', { type: 'submit', class: 'btn' }, icon('check'), 'Simpan tetapan');
      var fNama = field('Nama organisasi', nama, { required: true, hint: 'Dipaparkan di skrin login, dashboard dan email.' });
      var fHari = field('Tempoh amaran (hari)', hari, { required: true, hint: 'Amaran luput, servis dan kalibrasi muncul sekian hari lebih awal. Cadangan: 60.' });
      var form = h('form', { class: 'card form', novalidate: true },
        err, fNama, fHari,
        h('label', { class: 'check' }, emailOn, h('span', null, 'Hantar email ringkasan amaran setiap pagi (sekitar 8.00) kepada admin yang ada email. Email hanya dihantar jika ada amaran.')),
        h('div', { class: 'field' }, h('div', { class: 'label', text: 'Kategori barang' }), catBox,
          h('div', { class: 'inline-add' }, catIn, h('button', { type: 'button', class: 'btn btn-secondary', onclick: addCat }, icon('plus'), 'Tambah')),
          catErr,
          h('div', { class: 'hint', text: 'Kategori yang masih digunakan oleh barang tidak boleh dibuang. Susunan menentukan warna dalam carta (6 pertama).' })),
        h('div', { class: 'form-actions' }, btn));
      panel.appendChild(form);

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        hideError(err);
        fNama.setError(''); fHari.setError('');
        var payload = { nama_organisasi: nama.value.trim(), hari_amaran: Number(hari.value), email_alert_aktif: emailOn.checked, kategori: cats.slice() };
        if (!payload.nama_organisasi) { fNama.setError('Nama organisasi wajib diisi.'); return; }
        if (!Number.isInteger(payload.hari_amaran) || payload.hari_amaran < 1 || payload.hari_amaran > 365) { fHari.setError('Masukkan nombor bulat 1 hingga 365.'); return; }
        if (!payload.kategori.length) { showError(err, { message: 'Sekurang-kurangnya satu kategori diperlukan.' }); return; }
        send(payload);
      });
      function send(payload) {
        busy(btn, true);
        write('saveSettings', payload).then(function (res) {
          busy(btn, false);
          if (res.settings) setSettings(res.settings);
          toast(res.tiada_perubahan ? 'Tiada perubahan untuk disimpan.' : 'Tetapan disimpan.', res.tiada_perubahan ? 'info' : 'ok');
        }).catch(function (e) {
          busy(btn, false);
          showError(err, e, function () { send(payload); });
        });
      }
    }

    function auditPanel(alive) {
      panel.appendChild(listSkeleton(5));
      return Api.call('listAudit', {}).then(function (res) {
        if (!alive()) return;
        panel.textContent = '';
        var qq = '';
        var search = searchBox('Cari tindakan, rujukan atau pengguna', '', function (v) { qq = v.trim().toLowerCase(); table.refresh(); });
        var table = dataTable({
          caption: 'Log audit', rows: res.audit, sortKey: 'masa', sortDir: 'desc',
          filter: function (a) { return !qq || ((AUDIT[a.tindakan] || a.tindakan) + ' ' + a.rujukan + ' ' + a.butiran + ' ' + a.user_nama).toLowerCase().indexOf(qq) >= 0; },
          columns: [
            { key: 'masa', label: 'Masa', render: function (a) { return dmyHm(a.masa); } },
            { key: 'tindakan', label: 'Tindakan', primary: true, render: function (a) { return h('strong', { text: AUDIT[a.tindakan] || a.tindakan }); } },
            { key: 'rujukan', label: 'Rujukan' },
            { key: 'butiran', label: 'Butiran', wide: true, sort: false },
            { key: 'user_nama', label: 'Oleh' }
          ],
          empty: function () { return emptyState('Belum ada rekod audit.'); }
        });
        add(panel, [h('p', { class: 'caption', text: '300 rekod terbaru: barang, unit, pengguna, tetapan, pelupusan dan pelarasan.' }),
          h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search.el)), table.el]);
      }).catch(function (e) { if (alive()) loadFailed(ctx, panel, e, function () { show('audit'); }); });
    }

    return show(tab);
  }

  function openUserModal(u, onSaved) {
    var isNew = !u;
    var err = errorBox();
    var nama = input({ maxlength: 80, value: u ? u.nama : '', autocomplete: 'off' });
    var uidIn = input({ maxlength: 30, value: u ? u.user_id : '', autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off', disabled: !isNew });
    var email = input({ type: 'email', maxlength: 120, value: u ? u.email : '', autocomplete: 'off', inputmode: 'email' });
    var role = selectEl([{ value: 'STAF', label: 'Staf' }, { value: 'ADMIN', label: 'Admin' }], { value: u ? u.role : 'STAF' });
    var self = u && u.user_id === S.user.user_id;
    if (self) role.disabled = true;
    var aktif = h('input', { type: 'checkbox', checked: u ? u.aktif : true, disabled: self || isNew });
    var btn = h('button', { type: 'button', class: 'btn' }, icon('check'), isNew ? 'Cipta akaun' : 'Simpan');
    var fNama = field('Nama penuh', nama, { required: true });
    var fId = field('ID pengguna', uidIn, { required: true, hint: isNew ? '3 hingga 30 aksara: huruf kecil, nombor, titik, sempang atau garis bawah. Contoh: siti.aminah' : 'ID tidak boleh ditukar.' });
    var fEmail = field('Email (pilihan)', email, { hint: 'Admin yang ada email akan terima ringkasan amaran harian.' });
    var m = openModal({
      title: isNew ? 'Tambah pengguna' : 'Edit ' + u.nama,
      body: [err, fNama, fId, fEmail, field('Role', role, { hint: self ? 'Anda tidak boleh membuang role admin sendiri.' : 'Staf: lihat stok, masuk/keluar, pinjam dan pulang. Admin: semua fungsi.' }),
        isNew ? null : h('label', { class: 'check' }, aktif, h('span', { text: 'Akaun aktif (boleh log masuk)' }))],
      actions: [h('button', { type: 'button', class: 'btn btn-ghost', text: 'Batal', onclick: function () { m.close(); } }), btn]
    });
    btn.addEventListener('click', function () {
      hideError(err);
      fNama.setError(''); fId.setError(''); fEmail.setError('');
      var payload = { baru: isNew, user_id: uidIn.value.trim().toLowerCase(), nama: nama.value.trim(), email: email.value.trim(), role: role.value };
      if (!isNew) payload.aktif = aktif.checked;
      if (!payload.nama) { fNama.setError('Nama wajib diisi.'); return; }
      if (!/^[a-z0-9._-]{3,30}$/.test(payload.user_id)) { fId.setError('ID 3 hingga 30 aksara: huruf kecil, nombor, titik, sempang atau garis bawah.'); return; }
      if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) { fEmail.setError('Format email tidak sah.'); return; }
      send(payload);
    });
    function send(payload) {
      busy(btn, true);
      m.busy = true;
      write('saveUser', payload).then(function (res) {
        m.busy = false;
        busy(btn, false);
        m.close();
        if (isNew && res.pin_sementara) {
          showPinModal('Akaun dicipta', res.user.nama, res.user.user_id, res.pin_sementara);
        } else {
          toast(res.tiada_perubahan ? 'Tiada perubahan untuk disimpan.' : 'Maklumat pengguna disimpan.', res.tiada_perubahan ? 'info' : 'ok');
          if (res.user && res.user.user_id === S.user.user_id) {
            S.user = Object.assign({}, S.user, { nama: res.user.nama, email: res.user.email });
            saveSession();
            shellFor = '';
          }
        }
        if (onSaved) onSaved();
      }).catch(function (e) {
        m.busy = false;
        busy(btn, false);
        if (isSessionError(e)) { m.close(); return; }
        showError(err, e, function () { send(payload); });
      });
    }
  }

  /** PIN sementara dipaparkan sekali sahaja (AFD, journey Pengguna). */
  function showPinModal(title, nama, userId, pin) {
    var copyBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('copy'), 'Salin PIN');
    copyBtn.addEventListener('click', function () {
      if (!navigator.clipboard) { toast('Salin tidak disokong pelayar ini. Sila catat PIN secara manual.', 'error'); return; }
      navigator.clipboard.writeText(pin).then(function () { toast('PIN disalin.'); }, function () { toast('Tidak dapat salin. Sila catat PIN secara manual.', 'error'); });
    });
    var m = openModal({
      title: title,
      body: [
        h('p', null, 'Berikan PIN sementara ini kepada ', h('strong', { text: nama }), ' secara peribadi. ID pengguna: ', h('strong', { text: userId }), '.'),
        h('div', { class: 'pin-reveal', 'aria-label': 'PIN sementara ' + pin.split('').join(' ') }, pin),
        h('div', { class: 'form-note warn' }, icon('alert'), h('div', { text: 'PIN ini dipaparkan sekali sahaja dan tidak boleh dilihat semula. Pengguna wajib tukar PIN semasa log masuk pertama.' }))
      ],
      actions: [copyBtn, h('button', { type: 'button', class: 'btn', text: 'Selesai', onclick: function () { m.close(); } })]
    });
  }

  // =========================================================================
  // Menu "Lagi" (telefon)
  // =========================================================================

  function viewMore(ctx, main) {
    main.appendChild(pageHead('Lagi', null));
    var links = [
      { href: '#/unit', icon: 'tag', label: 'Unit berdaftar' },
      { href: '#/sejarah', icon: 'history', label: 'Sejarah & export' }
    ];
    if (isAdmin()) {
      links.push({ href: '#/barang-baharu', icon: 'plus', label: 'Barang baharu' });
      links.push({ href: '#/admin', icon: 'users', label: 'Pengguna & tetapan' });
    }
    links.push({ href: '#/tukar-pin', icon: 'key', label: 'Tukar PIN' });
    add(main, [
      h('div', { class: 'card' },
        h('div', { class: 'side-user' },
          h('span', { class: 'avatar', 'aria-hidden': 'true', text: initials(S.user.nama) }),
          h('div', null, h('strong', { text: S.user.nama }), h('span', { class: 'caption', text: roleLabel(S.user.role) + ' · ' + S.user.user_id })))),
      h('nav', { class: 'card section', 'aria-label': 'Menu lain' },
        h('div', { class: 'menu-list' },
          links.map(function (l) { return h('a', { href: l.href }, icon(l.icon), l.label, icon('right', 'chev')); }),
          h('button', { type: 'button', class: 'danger', onclick: logout }, icon('logout'), 'Log keluar'))),
      h('p', { class: 'caption section', text: [orgName(), APP_NAME + ' versi 1.0'].filter(Boolean).join(' · ') })
    ]);
  }

  // =========================================================================
  // Mula
  // =========================================================================

  function boot() {
    Api.hooks.onAuthEnd = function (err) {
      if (!S.token) return;
      clearSession();
      S.flash = { type: 'error', text: (err && err.message) || 'Sesi tamat. Sila log masuk semula.' };
      go('/login', true);
    };
    Api.hooks.onMustChangePin = function () {
      if (!S.user) return;
      S.user.mesti_tukar_pin = true;
      saveSession();
      go('/tukar-pin', true);
    };
    loadSession();
    window.addEventListener('hashchange', render);
    render();
  }

  boot();
})();
