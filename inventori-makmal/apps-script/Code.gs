/**
 * Inventori Makmal - Code.gs
 * Pintu masuk API (doPost), pembantu Sheet, validasi, kunci tulis dan cache.
 *
 * Fail dalam projek Apps Script ini:
 *   Code.gs       router, pembantu umum (fail ini)
 *   Auth.gs       login, sesi, PIN, urus pengguna, resetAdminPin()
 *   Inventory.gs  barang, stok, pinjaman, unit, dashboard, amaran, sejarah, tetapan, backup
 *   Setup.gs      setupSystem(): run SEKALI untuk cipta tab dan data awal
 *
 * Semua panggilan: POST body {action, token, requestId, data}.
 * Respons: {ok:true, data} atau {ok:false, error, code}.
 */

const APP_NAME = 'Inventori Makmal';
const TZ = 'Asia/Kuala_Lumpur';
const SESSION_HOURS = 8;
const MAX_FAILED_LOGIN = 5;
const LOCK_MINUTES = 15;
const QTY_MAX = 10000;

/** Add-on F-11 (label QR). Tukar kepada true hanya selepas client setuju, kemudian deploy versi baharu. */
const ADDON_QR = false;

const ROLE_ADMIN = 'ADMIN';
const ROLE_STAF = 'STAF';

/** Header setiap tab, ikut BSD seksyen 6. Jangan ubah susunan tanpa kemas kini BSD. */
const HEADERS = {
  Users: ['user_id', 'nama', 'email', 'role', 'pin_hash', 'salt', 'mesti_tukar_pin', 'gagal_login', 'kunci_hingga', 'aktif', 'created_at'],
  Sessions: ['token_hash', 'user_id', 'expires_at', 'created_at'],
  Items: ['item_id', 'kod', 'nama', 'kategori', 'jenis', 'ukuran', 'qty_jumlah', 'qty_dipinjam', 'min_stok', 'tarikh_kalibrasi', 'lokasi_rak', 'nota', 'aktif', 'created_at', 'created_by', 'updated_at'],
  Units: ['unit_id', 'item_id', 'kod_unit', 'no_siri', 'lokasi', 'tarikh_luput', 'tarikh_servis', 'status', 'nota', 'updated_at', 'updated_by'],
  Loans: ['loan_id', 'item_id', 'qty', 'qty_baik', 'qty_rosak', 'qty_hilang', 'peminjam_nama', 'peminjam_user_id', 'tarikh_pinjam', 'tarikh_jangka_pulang', 'tarikh_selesai', 'tujuan', 'status', 'created_by'],
  Transactions: ['trx_id', 'request_id', 'masa', 'item_id', 'unit_id', 'loan_id', 'jenis', 'qty', 'baki_jumlah', 'sebab', 'nota', 'user_id'],
  Settings: ['key', 'value'],
  AuditLog: ['masa', 'user_id', 'tindakan', 'rujukan', 'butiran']
};

const DATE_FIELDS = { tarikh_kalibrasi: 1, tarikh_luput: 1, tarikh_servis: 1, tarikh_jangka_pulang: 1 };
const DATETIME_FIELDS = { created_at: 1, updated_at: 1, expires_at: 1, kunci_hingga: 1, tarikh_pinjam: 1, tarikh_selesai: 1, masa: 1 };
const BOOL_FIELDS = { mesti_tukar_pin: 1, aktif: 1 };
const INT_FIELDS = { gagal_login: 1, qty_jumlah: 1, qty_dipinjam: 1, min_stok: 1, qty: 1, qty_baik: 1, qty_rosak: 1, qty_hilang: 1, baki_jumlah: 1 };

const ENUM = {
  role: [ROLE_ADMIN, ROLE_STAF],
  jenisItem: ['GUNA_HABIS', 'PINJAM', 'UNIT'],
  statusUnit: ['AKTIF', 'ROSAK', 'LUPUS'],
  statusLoan: ['TERBUKA', 'SELESAI'],
  jenisTrx: ['BAKI_AWAL', 'MASUK', 'KELUAR', 'PINJAM', 'PULANG', 'UNIT_UBAH', 'PELARASAN']
};

/** Sebab stok masuk/keluar (AFD). Lupus dan Pelarasan untuk admin sahaja. */
const SEBAB = {
  MASUK: ['Belian', 'Sumbangan', 'Lain-lain'],
  KELUAR: ['Digunakan', 'Rosak', 'Hilang', 'Lain-lain'],
  ADMIN_MASUK: ['Pelarasan'],
  ADMIN_KELUAR: ['Lupus', 'Pelarasan']
};

class ApiError_ extends Error {
  constructor(code, message, extra) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.extra = extra || null;
  }
}

function apiError_(code, message, extra) {
  return new ApiError_(code, message, extra);
}

// ---------------------------------------------------------------------------
// Pintu masuk web app
// ---------------------------------------------------------------------------

function doPost(e) {
  let out;
  try {
    resetMemo_();
    out = handleRequest_(parseBody_(e));
  } catch (ex) {
    out = errorResponse_(ex);
  }
  return jsonOut_(out);
}

/** Buka URL /exec dalam pelayar untuk semak web app hidup. Tiada data didedahkan. */
function doGet() {
  return jsonOut_({ ok: true, data: { sistem: APP_NAME, mesej: 'API berjalan. Sistem menggunakan POST.' } });
}

function routes_() {
  const AS = [ROLE_ADMIN, ROLE_STAF];
  const A = [ROLE_ADMIN];
  return {
    login: { roles: [] },
    logout: { roles: AS, write: true, allowMustChange: true, fn: logout_ },
    changePin: { roles: AS, write: true, allowMustChange: true, fn: changePin_ },
    getDashboard: { roles: AS, fn: getDashboard_ },
    listItems: { roles: AS, fn: listItems_ },
    getItem: { roles: AS, fn: getItem_ },
    saveItem: { roles: A, write: true, trx: true, fn: saveItem_ },
    deactivateItem: { roles: A, write: true, fn: deactivateItem_ },
    stockMove: { roles: AS, write: true, trx: true, fn: stockMove_ },
    createLoan: { roles: AS, write: true, trx: true, fn: createLoan_ },
    returnLoan: { roles: AS, write: true, trx: true, fn: returnLoan_ },
    listLoans: { roles: AS, fn: listLoans_ },
    listUnits: { roles: AS, fn: listUnits_ },
    saveUnit: { roles: A, write: true, trx: true, fn: saveUnit_ },
    listTransactions: { roles: AS, fn: listTransactions_ },
    exportCsv: { roles: AS, fn: exportCsv_ },
    listUsers: { roles: A, fn: listUsers_ },
    saveUser: { roles: A, write: true, fn: saveUser_ },
    resetPin: { roles: A, write: true, fn: resetPin_ },
    saveSettings: { roles: A, write: true, fn: saveSettings_ },
    listAudit: { roles: A, fn: listAudit_ },
    getQrData: { roles: A, fn: getQrData_ }
  };
}

function handleRequest_(body) {
  const action = String(body.action || '');
  const routes = routes_();
  if (!Object.prototype.hasOwnProperty.call(routes, action)) {
    throw apiError_('BAD_REQUEST', 'Tindakan tidak dikenali.');
  }
  const route = routes[action];
  const data = (body.data && typeof body.data === 'object' && !Array.isArray(body.data)) ? body.data : {};

  if (action === 'login') {
    return { ok: true, data: withLock_(function () { return login_(data); }) };
  }

  if (!route.write) {
    const ctx = authorize_(body.token, route);
    return { ok: true, data: route.fn(data, ctx) };
  }

  const requestId = cleanRequestId_(body.requestId);
  return withLock_(function () {
    const ctx = authorize_(body.token, route);
    const cacheKey = 'req:' + ctx.user.user_id + ':' + requestId;
    const cached = cacheGet_(cacheKey);
    if (cached) return cached;
    if (route.trx && requestIdExists_(requestId)) {
      return { ok: true, data: { duplikat: true } };
    }
    ctx.requestId = requestId;
    const res = { ok: true, data: route.fn(data, ctx) };
    cachePut_(cacheKey, res, 21600);
    clearDashboardCache_();
    return res;
  });
}

/** Token, akaun aktif, wajib tukar PIN dan role: semuanya disemak di server. */
function authorize_(token, route) {
  const ctx = requireSession_(token);
  if (ctx.user.mesti_tukar_pin && !route.allowMustChange) {
    throw apiError_('MUST_CHANGE_PIN', 'Sila tukar PIN sementara dahulu.');
  }
  if (route.roles.indexOf(ctx.user.role) < 0) {
    throw apiError_('FORBIDDEN', 'Anda tiada akses.');
  }
  return ctx;
}

function parseBody_(e) {
  const raw = e && e.postData && e.postData.contents;
  if (!raw) throw apiError_('BAD_REQUEST', 'Permintaan kosong.');
  if (raw.length > 200000) throw apiError_('BAD_REQUEST', 'Permintaan terlalu besar.');
  let body;
  try {
    body = JSON.parse(raw);
  } catch (ex) {
    throw apiError_('BAD_REQUEST', 'Format permintaan tidak sah.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw apiError_('BAD_REQUEST', 'Format permintaan tidak sah.');
  }
  return body;
}

function errorResponse_(ex) {
  if (ex instanceof ApiError_) {
    const r = { ok: false, code: ex.code, error: ex.message };
    if (ex.extra) r.extra = ex.extra;
    return r;
  }
  // Log ralat tanpa isi permintaan (PIN dan token tidak pernah dilog).
  console.error('Ralat pelayan: ' + (ex && ex.stack ? ex.stack : ex));
  return { ok: false, code: 'SERVER_ERROR', error: 'Ralat pelayan. Sila cuba lagi.' };
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Semua operasi tulis melalui sini: satu penulis pada satu masa, data dibaca semula selepas dapat kunci. */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw apiError_('BUSY', 'Sistem sedang sibuk. Sila cuba lagi sebentar.');
  }
  try {
    resetMemo_();
    return fn();
  } finally {
    try {
      SpreadsheetApp.flush();
    } catch (ex) {
      console.error('flush gagal: ' + ex);
    }
    lock.releaseLock();
  }
}

function cleanRequestId_(v) {
  const s = String(v || '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(s)) throw apiError_('BAD_REQUEST', 'requestId tidak sah.');
  return s;
}

/** requestId yang sudah ada dalam Transactions bermaksud permintaan ini pernah diproses (double submit). */
function requestIdExists_(requestId) {
  const sh = sheet_('Transactions');
  const last = sh.getLastRow();
  if (last < 2) return false;
  const col = HEADERS.Transactions.indexOf('request_id') + 1;
  const found = sh.getRange(2, col, last - 1, 1).createTextFinder(requestId).matchEntireCell(true).findNext();
  return !!found;
}

// ---------------------------------------------------------------------------
// Akses Sheet
// ---------------------------------------------------------------------------

let MEMO_ = {};

function resetMemo_() {
  MEMO_ = {};
}

function ss_() {
  if (MEMO_.ss) return MEMO_.ss;
  let ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (ex) {
    ss = null;
  }
  if (!ss) {
    const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (id) ss = SpreadsheetApp.openById(id);
  }
  if (!ss) throw new Error('Spreadsheet tidak dijumpai. Buka Apps Script melalui Google Sheet (Extensions > Apps Script) dan run setupSystem().');
  MEMO_.ss = ss;
  return ss;
}

function sheet_(name) {
  const key = 'sh:' + name;
  if (MEMO_[key]) return MEMO_[key];
  const sh = ss_().getSheetByName(name);
  if (!sh) throw apiError_('SERVER_ERROR', 'Tab "' + name + '" tiada. Run setupSystem() dahulu.');
  MEMO_[key] = sh;
  return sh;
}

function invalidate_(name) {
  delete MEMO_['tb:' + name];
  if (name === 'Settings') delete MEMO_.settings;
}

/** Baca semua baris data sebagai objek. Setiap objek ada _row (nombor baris dalam Sheet). */
function readTable_(name) {
  const key = 'tb:' + name;
  if (MEMO_[key]) return MEMO_[key];
  const headers = HEADERS[name];
  const sh = sheet_(name);
  const last = lastDataRow_(sh);
  const out = [];
  if (last >= 2) {
    const values = sh.getRange(2, 1, last - 1, headers.length).getValues();
    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      // Lajur pertama (ID/kunci) wajib ada. Kotak semak kosong bernilai FALSE, jadi tidak boleh guna semua lajur.
      if (row[0] === '' || row[0] === null) continue;
      const o = { _row: i + 2 };
      for (let j = 0; j < headers.length; j++) o[headers[j]] = fromCell_(headers[j], row[j]);
      out.push(o);
    }
  }
  MEMO_[key] = out;
  return out;
}

/**
 * Baris data terakhir berdasarkan lajur pertama (ID/kunci). getLastRow() tidak boleh dipercayai
 * kerana kotak semak/dropdown pada baris kosong dikira sebagai kandungan oleh Google Sheets.
 */
function lastDataRow_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return Math.max(last, 1);
  const col = sh.getRange(1, 1, last, 1).getValues();
  for (let i = col.length - 1; i >= 1; i--) {
    if (col[i][0] !== '' && col[i][0] !== null) return i + 1;
  }
  return 1;
}

function appendRows_(name, objs) {
  if (!objs || !objs.length) return;
  const headers = HEADERS[name];
  const sh = sheet_(name);
  const rows = objs.map(function (o) {
    return headers.map(function (h) { return toCell_(h, o[h]); });
  });
  const start = lastDataRow_(sh) + 1;
  const need = start + rows.length - 1 - sh.getMaxRows();
  if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 100);
  sh.getRange(start, 1, rows.length, headers.length).setValues(rows);
  invalidate_(name);
}

/** Kemas kini medan tertentu sahaja pada satu baris. */
function updateRow_(name, rowNum, changes) {
  const headers = HEADERS[name];
  const sh = sheet_(name);
  Object.keys(changes).forEach(function (k) {
    const c = headers.indexOf(k);
    if (c < 0) throw new Error('Medan tidak wujud: ' + name + '.' + k);
    sh.getRange(rowNum, c + 1).setValue(toCell_(k, changes[k]));
  });
  invalidate_(name);
}

function deleteRows_(name, rowNums) {
  const sh = sheet_(name);
  rowNums.slice().sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
  invalidate_(name);
}

function findBy_(rows, field, value) {
  for (let i = 0; i < rows.length; i++) if (rows[i][field] === value) return rows[i];
  return null;
}

function mapBy_(rows, field) {
  const m = {};
  rows.forEach(function (r) { m[r[field]] = r; });
  return m;
}

/** Nilai dari Sheet kepada nilai API. Tarikh: 'yyyy-MM-dd'. Masa: ISO. */
function fromCell_(field, v) {
  if (DATE_FIELDS[field]) return dateStr_(v);
  if (DATETIME_FIELDS[field]) return isoStr_(v);
  if (BOOL_FIELDS[field]) return toBool_(v, field === 'aktif');
  if (INT_FIELDS[field]) {
    const n = Number(v);
    return isFinite(n) ? Math.round(n) : 0;
  }
  if (v === null || v === undefined) return '';
  if (isDate_(v)) return isoStr_(v);
  return String(v);
}

/**
 * Nilai API kepada nilai Sheet. Teks sentiasa diberi prefix ' supaya Sheet simpan sebagai teks:
 * elak formula injection (=, +, -, @) dan elak Sheet menukar "00123" atau "1/2" secara automatik.
 */
function toCell_(field, v) {
  if (v === null || v === undefined || v === '') return '';
  if (DATE_FIELDS[field]) {
    const s = dateStr_(v);
    return s ? Utilities.parseDate(s, TZ, 'yyyy-MM-dd') : '';
  }
  if (DATETIME_FIELDS[field]) {
    const d = isDate_(v) ? v : new Date(v);
    return isNaN(d.getTime()) ? '' : d;
  }
  if (BOOL_FIELDS[field]) return v === true || String(v).toUpperCase() === 'TRUE';
  if (INT_FIELDS[field]) return Number(v) || 0;
  return "'" + String(v);
}

// ---------------------------------------------------------------------------
// Tarikh (zon masa Asia/Kuala_Lumpur)
// ---------------------------------------------------------------------------

function isDate_(v) {
  return Object.prototype.toString.call(v) === '[object Date]';
}

function pad2_(n) {
  return (n < 10 ? '0' : '') + n;
}

function pad3_(n) {
  const s = String(n);
  return s.length >= 3 ? s : ('000' + s).slice(-3);
}

function todayStr_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function validYmd_(y, m, d) {
  if (y < 1900 || y > 2200) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return '';
  return y + '-' + pad2_(m) + '-' + pad2_(d);
}

/** Terima Date, 'yyyy-MM-dd' atau 'dd/MM/yyyy'. Pulang 'yyyy-MM-dd' atau ''. */
function dateStr_(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (isDate_(v)) return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return validYmd_(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  if (m) return validYmd_(+m[3], +m[2], +m[1]);
  return '';
}

function isoStr_(v) {
  if (v === '' || v === null || v === undefined) return '';
  const d = isDate_(v) ? v : new Date(v);
  return isNaN(d.getTime()) ? '' : d.toISOString();
}

/** Bilangan hari dari a ke b (kedua-dua 'yyyy-MM-dd'). Positif jika b selepas a. */
function daysBetween_(a, b) {
  const pa = a.split('-');
  const pb = b.split('-');
  const ta = Date.UTC(+pa[0], +pa[1] - 1, +pa[2]);
  const tb = Date.UTC(+pb[0], +pb[1] - 1, +pb[2]);
  return Math.round((tb - ta) / 86400000);
}

function addDaysStr_(s, n) {
  const p = s.split('-');
  const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
}

function dmy_(s) {
  if (!s) return '';
  const p = s.split('-');
  return p[2] + '/' + p[1] + '/' + p[0];
}

function dmyHm_(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, TZ, 'dd/MM/yyyy HH:mm');
}

function toBool_(v, blankDefault) {
  if (v === true) return true;
  if (v === false) return false;
  const s = String(v === null || v === undefined ? '' : v).trim().toUpperCase();
  if (s === '') return !!blankDefault;
  return s === 'TRUE' || s === 'YA' || s === '1';
}

// ---------------------------------------------------------------------------
// Validasi input (semua input daripada frontend dianggap tidak dipercayai)
// ---------------------------------------------------------------------------

function text_(v, label, opt) {
  opt = opt || {};
  let s = (v === null || v === undefined) ? '' : String(v);
  if (opt.multiline) {
    s = s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
  } else {
    s = s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (!s && opt.required) throw apiError_('BAD_REQUEST', label + ' wajib diisi.');
  if (opt.max && s.length > opt.max) {
    throw apiError_('BAD_REQUEST', label + ' terlalu panjang (maksimum ' + opt.max + ' aksara).');
  }
  return s;
}

function int_(v, label, min, max) {
  if (v === '' || v === null || v === undefined || typeof v === 'boolean') {
    throw apiError_('BAD_REQUEST', label + ' wajib diisi dengan nombor.');
  }
  const n = Number(v);
  if (!isFinite(n) || Math.floor(n) !== n) throw apiError_('BAD_REQUEST', label + ' mesti nombor bulat.');
  if (n < min || n > max) throw apiError_('BAD_REQUEST', label + ' mesti antara ' + min + ' hingga ' + max + '.');
  return n;
}

function oneOf_(v, label, list) {
  const s = String(v === null || v === undefined ? '' : v);
  if (list.indexOf(s) < 0) throw apiError_('BAD_REQUEST', label + ' tidak sah.');
  return s;
}

function date_(v, label, required) {
  if (v === '' || v === null || v === undefined) {
    if (required) throw apiError_('BAD_REQUEST', label + ' wajib diisi.');
    return '';
  }
  const s = dateStr_(String(v));
  if (!s) throw apiError_('BAD_REQUEST', label + ' tidak sah.');
  return s;
}

function clampInt_(v, min, max, dflt) {
  const n = parseInt(String(v === null || v === undefined ? '' : v), 10);
  if (!isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}

// ---------------------------------------------------------------------------
// Cache, hash, rawak
// ---------------------------------------------------------------------------

function cacheGet_(key) {
  try {
    const v = CacheService.getScriptCache().get(key);
    return v ? JSON.parse(v) : null;
  } catch (ex) {
    return null;
  }
}

function cachePut_(key, obj, seconds) {
  try {
    const s = JSON.stringify(obj);
    if (s.length < 95000) CacheService.getScriptCache().put(key, s, seconds);
  } catch (ex) {
    // cache hanya mempercepat; gagal simpan tidak menjejaskan data
  }
}

function cacheDel_(keys) {
  if (!keys.length) return;
  try {
    CacheService.getScriptCache().removeAll(keys);
  } catch (ex) {
    // abaikan
  }
}

function sha256Hex_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] & 0xff;
    out += (b < 16 ? '0' : '') + b.toString(16);
  }
  return out;
}

/** Heks rawak daripada Utilities.getUuid() (penjana rawak selamat di pelayan Google). */
function randomHex_(n) {
  let s = '';
  while (s.length < n) s += Utilities.getUuid().replace(/-/g, '').toLowerCase();
  return s.slice(0, n);
}

function newUuid_() {
  return Utilities.getUuid();
}

/** PIN 6 digit rawak (seragam), bukan corak mudah seperti 111111 atau 123456. */
function randomPin_() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8);
    const n = ((b[0] & 0xff) * 16777216) + ((b[1] & 0xff) * 65536) + ((b[2] & 0xff) * 256) + (b[3] & 0xff);
    if (n >= 4294000000) continue;
    const pin = ('000000' + (n % 1000000)).slice(-6);
    if (!isWeakPin_(pin)) return pin;
  }
  throw new Error('Gagal menjana PIN');
}

function isWeakPin_(pin) {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  return '0123456789012345'.indexOf(pin) >= 0 || '9876543210987654'.indexOf(pin) >= 0;
}

/** Log audit: tanpa PIN atau token. */
function audit_(userId, tindakan, rujukan, butiran) {
  appendRows_('AuditLog', [{
    masa: new Date(),
    user_id: userId,
    tindakan: tindakan,
    rujukan: rujukan || '',
    butiran: String(butiran || '').slice(0, 1000)
  }]);
}

function userNameMap_() {
  const m = {};
  readTable_('Users').forEach(function (u) { m[u.user_id] = u.nama; });
  return m;
}
