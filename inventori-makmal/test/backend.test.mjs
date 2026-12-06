// Ujian backend Apps Script (fail .gs sebenar) pada runtime palsu. Jalankan: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGas, pinFromLogs, formatDate } from './gas-fake.mjs';

const PIN_ADMIN = '482915';

function todayKL(g, plusDays = 0) {
  return formatDate(new Date(g.clock.now() + plusDays * 86400000), 'Asia/Kuala_Lumpur', 'yyyy-MM-dd');
}

/** Sistem siap setup, admin dah tukar PIN. Pulang {g, admin}. */
function ready(opts) {
  const g = createGas(opts);
  g.run('setupSystem');
  const temp = pinFromLogs(g.app.logs);
  const login = g.call('login', { user_id: 'admin', pin: temp });
  assert.equal(login.ok, true, JSON.stringify(login));
  const ch = g.call('changePin', { pin_lama: temp, pin_baru: PIN_ADMIN }, login.data.token);
  assert.equal(ch.ok, true, JSON.stringify(ch));
  return { g, admin: login.data.token };
}

function addStaff(g, admin, userId = 'siti', nama = 'Siti Aminah') {
  const r = g.call('saveUser', { baru: true, user_id: userId, nama, email: userId + '@contoh.my', role: 'STAF' }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  const login = g.call('login', { user_id: userId, pin: r.data.pin_sementara });
  assert.equal(login.ok, true);
  const ch = g.call('changePin', { pin_lama: r.data.pin_sementara, pin_baru: '730461' }, login.data.token);
  assert.equal(ch.ok, true, JSON.stringify(ch));
  return login.data.token;
}

function item(g, token, kod) {
  const r = g.call('listItems', {}, token);
  assert.equal(r.ok, true);
  return r.data.items.find((i) => i.kod === kod);
}

function noServerErrors(g) {
  assert.deepEqual(g.app.errors, [], 'ralat pelayan tidak dijangka: ' + g.app.errors.join('\n'));
}

// ---------------------------------------------------------------------------
// Fasa 0: setup
// ---------------------------------------------------------------------------

test('setupSystem: 8 tab, header, 10 barang, 21 unit, admin, tetapan, trigger, folder backup', () => {
  const g = createGas();
  g.run('setupSystem');
  assert.deepEqual(g.ss.getSheets().map((s) => s.name), ['Users', 'Sessions', 'Items', 'Units', 'Loans', 'Transactions', 'Settings', 'AuditLog']);
  assert.deepEqual(g.sheet('Transactions').data[0], ['trx_id', 'request_id', 'masa', 'item_id', 'unit_id', 'loan_id', 'jenis', 'qty', 'baki_jumlah', 'sebab', 'nota', 'user_id']);
  const items = g.rows('Items');
  assert.equal(items.length, 10);
  assert.deepEqual(items.map((i) => i.kod), ['BRG-001', 'BRG-002', 'BRG-003', 'BRG-004', 'BRG-005', 'BRG-006', 'BRG-007', 'BRG-008', 'BRG-009', 'BRG-010']);
  assert.equal(items.find((i) => i.kod === 'BRG-008').qty_jumlah, 9);
  assert.equal(items.find((i) => i.kod === 'BRG-004').ukuran, 'set');
  const units = g.rows('Units');
  assert.equal(units.length, 21);
  assert.equal(units.filter((u) => /^FE-0(0[1-9]|1[0-8])$/.test(u.kod_unit)).length, 18);
  const fa = units.filter((u) => u.kod_unit.startsWith('FA-'));
  assert.equal(fa.length, 3);
  fa.forEach((u) => assert.equal(formatDate(u.tarikh_luput, 'Asia/Kuala_Lumpur', 'dd/MM/yyyy'), '30/09/2027'));
  units.filter((u) => u.kod_unit.startsWith('FE-')).forEach((u) => assert.equal(u.tarikh_luput, ''));
  const trx = g.rows('Transactions');
  assert.equal(trx.length, 10);
  assert.ok(trx.every((t) => t.jenis === 'BAKI_AWAL'));
  const users = g.rows('Users');
  assert.equal(users.length, 1);
  assert.equal(users[0].user_id, 'admin');
  assert.equal(users[0].role, 'ADMIN');
  assert.equal(users[0].mesti_tukar_pin, true);
  assert.match(users[0].pin_hash, /^[a-f0-9]{64}$/);
  const pin = pinFromLogs(g.app.logs);
  assert.match(pin, /^\d{6}$/);
  assert.ok(!JSON.stringify(g.sheet('Users').data).includes(pin), 'PIN tidak boleh disimpan dalam Sheet');
  const settings = Object.fromEntries(g.rows('Settings').map((r) => [r.key, r.value]));
  assert.equal(settings.hari_amaran, '60');
  assert.equal(settings.kategori, 'PPE, Kecemasan, Hand Tools, Meter, Belum disahkan, Lain-lain');
  assert.ok(settings.backup_folder_id.startsWith('folder-'));
  assert.deepEqual(g.app.triggers.map((t) => t.fn).sort(), ['dailyJob', 'weeklyBackup']);
  assert.ok(g.app.props.get('PEPPER').length >= 32);
  assert.equal(g.ss.tz, 'Asia/Kuala_Lumpur');
  assert.equal(g.sheet('Items').frozen, 1);
  noServerErrors(g);
});

test('Setup ulang: run setupSystem() kali kedua tiada data pendua', () => {
  const g = createGas();
  g.run('setupSystem');
  const before = ['Users', 'Items', 'Units', 'Transactions', 'Settings'].map((n) => g.rows(n).length);
  const pepper = g.app.props.get('PEPPER');
  g.app.logs.length = 0;
  g.run('setupSystem');
  const after = ['Users', 'Items', 'Units', 'Transactions', 'Settings'].map((n) => g.rows(n).length);
  assert.deepEqual(after, before);
  assert.equal(g.app.triggers.length, 2);
  assert.equal(g.drive.folders.length, 1);
  assert.equal(g.app.props.get('PEPPER'), pepper);
  assert.equal(pinFromLogs(g.app.logs), null, 'PIN tidak dipaparkan semula');
  noServerErrors(g);
});

test('doGet memulangkan status tanpa data', () => {
  const g = createGas();
  const out = JSON.parse(g.context.doGet().getContent());
  assert.equal(out.ok, true);
  assert.equal(out.data.sistem, 'Inventori Makmal');
});

// ---------------------------------------------------------------------------
// Fasa 1: auth
// ---------------------------------------------------------------------------

test('Login setiap role dan wajib tukar PIN', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const a = g.call('getDashboard', {}, admin);
  const s = g.call('getDashboard', {}, staf);
  assert.equal(a.ok, true);
  assert.equal(s.ok, true);
  assert.equal(a.data.settings.email_alert_aktif, true, 'admin nampak tetapan email');
  assert.equal(s.data.settings.email_alert_aktif, undefined, 'staf tidak nampak tetapan email');
  noServerErrors(g);
});

test('Brute force: 5 PIN salah mengunci 15 minit', () => {
  const { g } = ready();
  for (let i = 1; i <= 4; i++) {
    const r = g.call('login', { user_id: 'admin', pin: '000001' });
    assert.equal(r.code, 'AUTH_FAILED');
    assert.equal(r.error, 'ID atau PIN salah.');
  }
  const fifth = g.call('login', { user_id: 'admin', pin: '000001' });
  assert.equal(fifth.code, 'LOCKED');
  const correctButLocked = g.call('login', { user_id: 'admin', pin: PIN_ADMIN });
  assert.equal(correctButLocked.code, 'LOCKED');
  g.clock.advance(14 * 60000);
  assert.equal(g.call('login', { user_id: 'admin', pin: PIN_ADMIN }).code, 'LOCKED');
  g.clock.advance(2 * 60000);
  const ok = g.call('login', { user_id: 'admin', pin: PIN_ADMIN });
  assert.equal(ok.ok, true);
  assert.ok(g.rows('AuditLog').some((a) => a.tindakan === 'USER_LOCKED'));
  noServerErrors(g);
});

test('ID tidak wujud dan PIN format salah memberi mesej generik', () => {
  const { g } = ready();
  assert.equal(g.call('login', { user_id: 'tiada', pin: '123456' }).error, 'ID atau PIN salah.');
  assert.equal(g.call('login', { user_id: 'admin', pin: '12ab' }).error, 'ID atau PIN salah.');
});

test('Akses tanpa kebenaran: token staf ke saveItem, tanpa token ke getDashboard', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const r1 = g.call('saveItem', { nama: 'Glove', kategori: 'PPE', jenis: 'GUNA_HABIS', ukuran: 'kotak', qty_awal: 5 }, staf);
  assert.equal(r1.code, 'FORBIDDEN');
  assert.equal(g.rows('Items').length, 10);
  assert.equal(g.call('getDashboard', {}, '').code, 'AUTH_REQUIRED');
  assert.equal(g.call('getDashboard', {}, 'a'.repeat(64)).code, 'AUTH_REQUIRED');
  for (const act of ['listUsers', 'saveUser', 'resetPin', 'saveSettings', 'listAudit', 'saveUnit', 'deactivateItem', 'getQrData']) {
    assert.equal(g.call(act, { user_id: 'admin' }, staf).code, 'FORBIDDEN', act);
  }
  assert.equal(g.call('tindakanPelik', {}, admin).code, 'BAD_REQUEST');
  assert.equal(g.post('bukan json').code, 'BAD_REQUEST');
  noServerErrors(g);
});

test('Sesi tamat selepas 8 jam; logout memadam sesi', () => {
  const { g, admin } = ready();
  g.clock.advance(7 * 3600000);
  assert.equal(g.call('listItems', {}, admin).ok, true);
  g.clock.advance(1.1 * 3600000);
  assert.equal(g.call('listItems', {}, admin).code, 'SESSION_EXPIRED');
  const fresh = g.call('login', { user_id: 'admin', pin: PIN_ADMIN }).data.token;
  assert.equal(g.call('logout', {}, fresh).ok, true);
  assert.equal(g.call('listItems', {}, fresh).code, 'AUTH_REQUIRED');
});

test('changePin: PIN lemah ditolak, PIN semasa salah dikira', () => {
  const g = createGas();
  g.run('setupSystem');
  const temp = pinFromLogs(g.app.logs);
  const tok = g.call('login', { user_id: 'admin', pin: temp }).data.token;
  assert.equal(g.call('changePin', { pin_lama: temp, pin_baru: '111111' }, tok).code, 'BAD_REQUEST');
  assert.equal(g.call('changePin', { pin_lama: temp, pin_baru: '123456' }, tok).code, 'BAD_REQUEST');
  assert.equal(g.call('changePin', { pin_lama: temp, pin_baru: temp }, tok).code, 'BAD_REQUEST');
  assert.equal(g.call('changePin', { pin_lama: '000000', pin_baru: '582017' }, tok).error, 'PIN semasa salah.');
  assert.equal(g.call('changePin', { pin_lama: temp, pin_baru: '582017' }, tok).ok, true);
  assert.equal(g.call('login', { user_id: 'admin', pin: temp }).code, 'AUTH_FAILED');
  assert.equal(g.call('login', { user_id: 'admin', pin: '582017' }).ok, true);
});

test('resetAdminPin() dari editor memberi PIN sementara baharu', () => {
  const { g } = ready();
  g.app.logs.length = 0;
  g.run('resetAdminPin');
  const pin = pinFromLogs(g.app.logs);
  assert.match(pin, /^\d{6}$/);
  assert.equal(g.call('login', { user_id: 'admin', pin: PIN_ADMIN }).code, 'AUTH_FAILED');
  const r = g.call('login', { user_id: 'admin', pin });
  assert.equal(r.ok, true);
  assert.equal(r.data.user.mesti_tukar_pin, true);
});

// ---------------------------------------------------------------------------
// Fasa 2: inventori dan barang baharu
// ---------------------------------------------------------------------------

test('Barang baharu: kod auto, nama sama diberi amaran, terus muncul di dashboard', () => {
  const { g, admin } = ready();
  const r = g.call('saveItem', { nama: 'Nitrile glove', kategori: 'PPE', jenis: 'GUNA_HABIS', ukuran: 'kotak', qty_awal: 12, min_stok: 5 }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.item.kod, 'BRG-011');
  assert.equal(r.data.item.tersedia, 12);
  const dup = g.call('saveItem', { nama: 'nitrile GLOVE', kategori: 'PPE', jenis: 'GUNA_HABIS', ukuran: 'kotak', qty_awal: 1 }, admin);
  assert.equal(dup.code, 'DUPLICATE_NAME');
  const confirmed = g.call('saveItem', { nama: 'nitrile GLOVE', kategori: 'PPE', jenis: 'GUNA_HABIS', ukuran: 'kotak', qty_awal: 1, sahkan_nama_sama: true }, admin);
  assert.equal(confirmed.data.item.kod, 'BRG-012');
  const dash = g.call('getDashboard', {}, admin);
  assert.equal(dash.data.kpi.jenis_aktif, 12);
  assert.ok(dash.data.items.some((i) => i.kod === 'BRG-011'));
  const t = g.rows('Transactions').filter((x) => x.jenis === 'BAKI_AWAL');
  assert.equal(t.length, 12);
  assert.ok(g.rows('AuditLog').some((a) => a.tindakan === 'ITEM_CREATE' && a.rujukan === 'BRG-011'));
  assert.equal(g.call('saveItem', { nama: 'X', kategori: 'Tiada', jenis: 'PINJAM' }, admin).code, 'BAD_REQUEST');
  noServerErrors(g);
});

test('Barang baharu jenis UNIT menjana unit ikut kuantiti awal', () => {
  const { g, admin } = ready();
  const r = g.call('saveItem', { nama: 'Eye wash station', kategori: 'Kecemasan', jenis: 'UNIT', ukuran: 'unit', qty_awal: 2 }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.unit_dijana, 2);
  const units = g.call('listUnits', { item_id: r.data.item.item_id }, admin).data.units;
  assert.deepEqual(units.map((u) => u.kod_unit), ['EW-001', 'EW-002']);
  // Prefix yang bertembung dengan barang lain diberi nombor (First Aid = FA sudah diguna)
  const r2 = g.call('saveItem', { nama: 'Fire alarm', kategori: 'Kecemasan', jenis: 'UNIT', ukuran: 'unit', qty_awal: 1 }, admin);
  const u2 = g.call('listUnits', { item_id: r2.data.item.item_id }, admin).data.units;
  assert.deepEqual(u2.map((u) => u.kod_unit), ['FA2-001']);
});

test('Formula injection: nama bermula = disimpan sebagai teks, CSV disanitize', () => {
  const { g, admin } = ready();
  const r = g.call('saveItem', { nama: '=HYPERLINK("http://jahat")', kategori: 'PPE', jenis: 'GUNA_HABIS', ukuran: 'unit', qty_awal: 1, nota: '+cmd|calc', lokasi_rak: '00123' }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  const row = g.rows('Items').find((i) => i.kod === r.data.item.kod);
  assert.equal(row.nama, '=HYPERLINK("http://jahat")');
  assert.equal(typeof row.nama, 'string');
  assert.equal(row.nota, '+cmd|calc');
  assert.equal(row.lokasi_rak, '00123', 'teks bernombor tidak ditukar kepada nombor');
  assert.ok(!JSON.stringify(g.sheet('Items').data).includes('#FORMULA'));
  const csv = g.call('exportCsv', { dari: todayKL(g, -1), hingga: todayKL(g) }, admin);
  assert.equal(csv.ok, true);
  assert.ok(csv.data.csv.includes('"\'=HYPERLINK(""http://jahat"")"'), csv.data.csv);
  noServerErrors(g);
});

test('Edit barang dan tukar jenis PINJAM ke UNIT (PMT)', () => {
  const { g, admin } = ready();
  const pmt = item(g, admin, 'BRG-008');
  const r = g.call('saveItem', { item_id: pmt.item_id, nama: 'PMT', kategori: 'Meter', jenis: 'UNIT', ukuran: 'unit', min_stok: 2 }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.unit_dijana, 9);
  assert.equal(r.data.item.jenis, 'UNIT');
  assert.equal(r.data.item.qty_jumlah, 9);
  const units = g.call('listUnits', { item_id: pmt.item_id }, admin).data.units;
  assert.equal(units.length, 9);
  assert.equal(units[0].kod_unit, 'PM-001');
  // UNIT ke PINJAM ditolak selagi ada unit
  assert.equal(g.call('saveItem', { item_id: pmt.item_id, nama: 'PMT', kategori: 'Meter', jenis: 'PINJAM', ukuran: 'unit' }, admin).code, 'CONFLICT');
  // Jenis tidak boleh tukar bila ada pinjaman terbuka
  const helmet = item(g, admin, 'BRG-001');
  g.call('createLoan', { item_id: helmet.item_id, qty: 1, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 1) }, admin);
  assert.equal(g.call('saveItem', { item_id: helmet.item_id, nama: 'Safety helmet', kategori: 'PPE', jenis: 'GUNA_HABIS', ukuran: 'unit' }, admin).code, 'CONFLICT');
});

test('Nyahaktif barang: ditolak jika ada pinjaman terbuka, barang tidak aktif hilang dari dashboard', () => {
  const { g, admin } = ready();
  const goggle = item(g, admin, 'BRG-002');
  const loan = g.call('createLoan', { item_id: goggle.item_id, qty: 2, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 2) }, admin);
  assert.equal(g.call('deactivateItem', { item_id: goggle.item_id, aktif: false }, admin).code, 'CONFLICT');
  g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_baik: 2 }, admin);
  assert.equal(g.call('deactivateItem', { item_id: goggle.item_id, aktif: false }, admin).ok, true);
  const dash = g.call('getDashboard', {}, admin);
  assert.equal(dash.data.kpi.jenis_aktif, 9);
  assert.ok(!dash.data.items.some((i) => i.kod === 'BRG-002'));
  assert.equal(g.call('listItems', { semua: true }, admin).data.items.length, 10);
  assert.equal(g.call('stockMove', { item_id: goggle.item_id, arah: 'MASUK', qty: 1, sebab: 'Belian' }, admin).code, 'CONFLICT');
  assert.equal(g.call('deactivateItem', { item_id: goggle.item_id, aktif: true }, admin).ok, true);
});

// ---------------------------------------------------------------------------
// Fasa 3: stok, pinjam, unit
// ---------------------------------------------------------------------------

test('Stok berlebihan: keluar lebih daripada tersedia ditolak, baki kekal', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const goggle = item(g, staf, 'BRG-002');
  const r = g.call('stockMove', { item_id: goggle.item_id, arah: 'KELUAR', qty: 23, sebab: 'Digunakan' }, staf);
  assert.equal(r.code, 'INSUFFICIENT');
  assert.equal(item(g, staf, 'BRG-002').qty_jumlah, 22);
  assert.equal(g.rows('Transactions').length, 10);
  const ok = g.call('stockMove', { item_id: goggle.item_id, arah: 'KELUAR', qty: 2, sebab: 'Rosak' }, staf);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.item.tersedia, 20);
  const masuk = g.call('stockMove', { item_id: goggle.item_id, arah: 'MASUK', qty: 5, sebab: 'Belian' }, staf);
  assert.equal(masuk.data.item.qty_jumlah, 25);
  const t = g.rows('Transactions');
  assert.equal(t.at(-1).jenis, 'MASUK');
  assert.equal(t.at(-1).baki_jumlah, 25);
  assert.equal(t.at(-1).user_id, 'siti');
  noServerErrors(g);
});

test('Sebab Lupus/Pelarasan untuk admin sahaja; Lain-lain perlu nota; UNIT ditolak', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const helmet = item(g, admin, 'BRG-001');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'KELUAR', qty: 1, sebab: 'Lupus' }, staf).code, 'FORBIDDEN');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'MASUK', qty: 1, sebab: 'Pelarasan' }, staf).code, 'FORBIDDEN');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'MASUK', qty: 1, sebab: 'Lain-lain' }, staf).code, 'BAD_REQUEST');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'MASUK', qty: 1, sebab: 'Curi' }, staf).code, 'BAD_REQUEST');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'MASUK', qty: 0, sebab: 'Belian' }, staf).code, 'BAD_REQUEST');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'MASUK', qty: 10001, sebab: 'Belian' }, staf).code, 'BAD_REQUEST');
  assert.equal(g.call('stockMove', { item_id: helmet.item_id, arah: 'MASUK', qty: 1.5, sebab: 'Belian' }, staf).code, 'BAD_REQUEST');
  const adj = g.call('stockMove', { item_id: helmet.item_id, arah: 'KELUAR', qty: 3, sebab: 'Pelarasan', nota: 'Kiraan fizikal 27' }, admin);
  assert.equal(adj.ok, true);
  const last = g.rows('Transactions').at(-1);
  assert.equal(last.jenis, 'PELARASAN');
  assert.equal(last.qty, -3);
  assert.equal(last.baki_jumlah, 27);
  const fe = item(g, admin, 'BRG-003');
  assert.equal(g.call('stockMove', { item_id: fe.item_id, arah: 'MASUK', qty: 1, sebab: 'Belian' }, admin).code, 'BAD_REQUEST');
});

test('Serentak: dua tolakan berturut pada barang sama, baki tepat', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const goggle = item(g, admin, 'BRG-002');
  const a = g.call('stockMove', { item_id: goggle.item_id, arah: 'KELUAR', qty: 15, sebab: 'Digunakan' }, admin);
  const b = g.call('stockMove', { item_id: goggle.item_id, arah: 'KELUAR', qty: 15, sebab: 'Digunakan' }, staf);
  assert.equal(a.ok, true);
  assert.equal(b.code, 'INSUFFICIENT');
  assert.equal(item(g, admin, 'BRG-002').qty_jumlah, 7);
  assert.ok(g.app.lockCalls > 0);
});

test('Double submit: requestId sama dua kali hanya satu rekod (cache dan tanpa cache)', () => {
  for (const cache of [true, false]) {
    const { g, admin } = ready({ cache });
    const goggle = item(g, admin, 'BRG-002');
    const data = { item_id: goggle.item_id, arah: 'KELUAR', qty: 2, sebab: 'Digunakan' };
    const r1 = g.call('stockMove', data, admin, 'rid-sama-12345');
    const r2 = g.call('stockMove', data, admin, 'rid-sama-12345');
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(g.rows('Transactions').filter((t) => t.request_id === 'rid-sama-12345').length, 1, 'cache=' + cache);
    assert.equal(item(g, admin, 'BRG-002').qty_jumlah, 20);
    assert.equal(g.call('stockMove', data, admin, 'x').code, 'BAD_REQUEST', 'requestId pendek ditolak');
  }
});

test('Pulang sebahagian: pinjam 5, pulang 3 baik 1 rosak, baki pinjaman 1, jumlah kurang 1', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const helmet = item(g, staf, 'BRG-001');
  const loan = g.call('createLoan', { item_id: helmet.item_id, qty: 5, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 3), tujuan: 'Kerja lapangan' }, staf);
  assert.equal(loan.ok, true, JSON.stringify(loan));
  assert.equal(loan.data.item.tersedia, 25);
  assert.equal(loan.data.loan.peminjam_nama, 'Siti Aminah');
  const ret = g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_baik: 3, qty_rosak: 1, qty_hilang: 0 }, staf);
  assert.equal(ret.ok, true, JSON.stringify(ret));
  assert.equal(ret.data.loan.baki, 1);
  assert.equal(ret.data.loan.status, 'TERBUKA');
  assert.equal(ret.data.item.qty_jumlah, 29);
  assert.equal(ret.data.item.qty_dipinjam, 1);
  assert.equal(ret.data.item.tersedia, 28);
  const t = g.rows('Transactions').slice(-3).map((x) => [x.jenis, x.qty, x.baki_jumlah, x.sebab]);
  assert.deepEqual(t, [['PINJAM', 5, 30, 'Pinjam: Siti Aminah'], ['PULANG', 4, 30, 'Pulang: baik 3, rosak 1, hilang 0'], ['KELUAR', 1, 29, 'Rosak']]);
  assert.equal(g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_baik: 2 }, staf).code, 'BAD_REQUEST');
  const fin = g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_hilang: 1 }, staf);
  assert.equal(fin.data.loan.status, 'SELESAI');
  assert.equal(fin.data.item.qty_jumlah, 28);
  assert.equal(fin.data.item.qty_dipinjam, 0);
  assert.equal(g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_baik: 1 }, staf).code, 'CONFLICT');
  noServerErrors(g);
});

test('Pinjaman: had tersedia, tarikh lepas ditolak, pemilikan pulang', () => {
  const { g, admin } = ready();
  const siti = addStaff(g, admin, 'siti', 'Siti');
  const ali = addStaff(g, admin, 'ali', 'Ali');
  const tds = item(g, siti, 'BRG-006');
  assert.equal(g.call('createLoan', { item_id: tds.item_id, qty: 2, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 1) }, siti).code, 'INSUFFICIENT');
  assert.equal(g.call('createLoan', { item_id: tds.item_id, qty: 1, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, -1) }, siti).code, 'BAD_REQUEST');
  assert.equal(g.call('createLoan', { item_id: tds.item_id, qty: 1, diri_sendiri: false, peminjam_nama: '', tarikh_jangka_pulang: todayKL(g, 1) }, siti).code, 'BAD_REQUEST');
  const fe = item(g, siti, 'BRG-003');
  assert.equal(g.call('createLoan', { item_id: fe.item_id, qty: 1, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 1) }, siti).code, 'BAD_REQUEST');
  const loan = g.call('createLoan', { item_id: tds.item_id, qty: 1, diri_sendiri: false, peminjam_nama: 'Pelajar Ahmad', tarikh_jangka_pulang: todayKL(g) }, siti);
  assert.equal(loan.ok, true);
  const list = g.call('listLoans', {}, ali).data.pinjaman;
  assert.equal(list.length, 1, 'staf boleh baca semua pinjaman');
  assert.equal(list[0].boleh_pulang, false);
  assert.equal(g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_baik: 1 }, ali).code, 'FORBIDDEN');
  assert.equal(g.call('listLoans', { saya: true }, ali).data.pinjaman.length, 0);
  assert.equal(g.call('returnLoan', { loan_id: loan.data.loan.loan_id, qty_baik: 1 }, admin).ok, true, 'admin boleh pulang semua');
});

test('Unit: 18 FE dan 3 FA berasingan; tukar status mengemas kini jumlah; tambah unit', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin);
  const all = g.call('listUnits', {}, staf);
  assert.equal(all.ok, true);
  assert.equal(all.data.units.length, 21);
  const fe1 = all.data.units.find((u) => u.kod_unit === 'FE-001');
  assert.equal(fe1.kumpulan, 'tiada_tarikh');
  assert.equal(g.call('saveUnit', { unit_id: fe1.unit_id, status: 'ROSAK' }, staf).code, 'FORBIDDEN');
  const rosak = g.call('saveUnit', { unit_id: fe1.unit_id, status: 'ROSAK', no_siri: 'SN-0099', lokasi: 'Koridor A' }, admin);
  assert.equal(rosak.ok, true, JSON.stringify(rosak));
  assert.equal(rosak.data.item.qty_jumlah, 18);
  assert.equal(rosak.data.item.tersedia, 17);
  const fe2 = all.data.units.find((u) => u.kod_unit === 'FE-002');
  const lupus = g.call('saveUnit', { unit_id: fe2.unit_id, status: 'LUPUS' }, admin);
  assert.equal(lupus.data.item.qty_jumlah, 17);
  assert.equal(item(g, admin, 'BRG-003').qty_jumlah, 17);
  assert.equal(g.rows('Items').find((i) => i.kod === 'BRG-003').qty_jumlah, 17, 'jumlah dalam Sheet dikemas kini');
  const fe = item(g, admin, 'BRG-003');
  const add = g.call('saveUnit', { item_id: fe.item_id, lokasi: 'Stor', tarikh_servis: todayKL(g, 200) }, admin);
  assert.equal(add.ok, true, JSON.stringify(add));
  assert.equal(add.data.units[0].kod_unit, 'FE-019');
  assert.equal(add.data.item.qty_jumlah, 18);
  const many = g.call('saveUnit', { item_id: fe.item_id, bilangan: 3 }, admin);
  assert.deepEqual(many.data.units.map((u) => u.kod_unit), ['FE-020', 'FE-021', 'FE-022']);
  const unitTrx = g.rows('Transactions').filter((t) => t.jenis === 'UNIT_UBAH');
  assert.equal(unitTrx.length, 4);
  assert.equal(g.call('listUnits', { status: 'LUPUS' }, admin).data.units.length, 1);
  const detail = g.call('saveUnit', { unit_id: fe1.unit_id, status: 'ROSAK', no_siri: 'SN-0100', lokasi: 'Koridor A' }, admin);
  assert.equal(detail.ok, true);
  assert.equal(g.rows('Transactions').filter((t) => t.jenis === 'UNIT_UBAH').length, 4, 'edit butiran tidak buat transaksi');
  noServerErrors(g);
});

// ---------------------------------------------------------------------------
// Fasa 4: dashboard, amaran, sejarah
// ---------------------------------------------------------------------------

test('Alert: tarikh luput 10 hari lagi muncul di dashboard dan email', () => {
  const { g, admin } = ready();
  const fa1 = g.call('listUnits', {}, admin).data.units.find((u) => u.kod_unit === 'FA-001');
  assert.equal(g.call('saveUnit', { unit_id: fa1.unit_id, status: 'AKTIF', tarikh_luput: todayKL(g, 10) }, admin).ok, true);
  const dash = g.call('getDashboard', {}, admin);
  const a = dash.data.amaran.find((x) => x.kod_unit === 'FA-001');
  assert.ok(a, JSON.stringify(dash.data.amaran));
  assert.equal(a.jenis, 'LUPUT');
  assert.equal(a.tahap, 'amaran');
  assert.equal(a.hari, 10);
  assert.equal(dash.data.kpi.amaran, 1);
  assert.equal(dash.data.carta.unit_status.hampir, 1);
  assert.equal(dash.data.carta.unit_status.tiada_tarikh, 18);
  assert.equal(dash.data.carta.unit_status.ok, 2);
  g.run('dailyJob');
  assert.equal(g.app.mails.length, 1);
  assert.equal(g.app.mails[0].to, 'pemilik@contoh.my');
  assert.match(g.app.mails[0].subject, /1 amaran/);
  assert.match(g.app.mails[0].htmlBody, /FA-001/);
  noServerErrors(g);
});

test('Amaran: stok rendah, kalibrasi, servis lewat, lewat pulang; email tidak dihantar jika tiada amaran', () => {
  const { g, admin } = ready();
  g.run('dailyJob');
  assert.equal(g.app.mails.length, 0, 'tiada amaran, tiada email');
  const helmet = item(g, admin, 'BRG-001');
  g.call('saveItem', { item_id: helmet.item_id, nama: 'Safety helmet', kategori: 'PPE', jenis: 'PINJAM', ukuran: 'unit', min_stok: 30 }, admin);
  const tds = item(g, admin, 'BRG-006');
  g.call('saveItem', { item_id: tds.item_id, nama: 'TDS meter', kategori: 'Meter', jenis: 'PINJAM', ukuran: 'unit', tarikh_kalibrasi: todayKL(g, -2) }, admin);
  const fe1 = g.call('listUnits', {}, admin).data.units.find((u) => u.kod_unit === 'FE-001');
  g.call('saveUnit', { unit_id: fe1.unit_id, status: 'AKTIF', tarikh_servis: todayKL(g, 30) }, admin);
  const goggle = item(g, admin, 'BRG-002');
  g.call('createLoan', { item_id: goggle.item_id, qty: 1, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 1) }, admin);
  g.clock.advance(3 * 86400000);
  const admin2 = g.call('login', { user_id: 'admin', pin: PIN_ADMIN }).data.token;
  const dash = g.call('getDashboard', { segar: true }, admin2);
  const kinds = dash.data.amaran.map((a) => a.jenis + ':' + a.tahap).sort();
  assert.deepEqual(kinds, ['KALIBRASI:bahaya', 'LEWAT_PULANG:bahaya', 'SERVIS:amaran', 'STOK_RENDAH:amaran']);
  assert.equal(dash.data.amaran[0].tahap, 'bahaya', 'bahaya disusun dahulu');
  const lewat = dash.data.amaran.find((a) => a.jenis === 'LEWAT_PULANG');
  assert.equal(lewat.hari, -2);
  const helmetView = dash.data.items.find((i) => i.kod === 'BRG-001');
  assert.equal(helmetView.isu[0].kod, 'STOK_RENDAH');
  // Email boleh dimatikan di tetapan
  g.call('saveSettings', { nama_organisasi: 'Makmal', hari_amaran: 60, email_alert_aktif: false, kategori: ['PPE', 'Kecemasan', 'Hand Tools', 'Meter', 'Belum disahkan', 'Lain-lain'] }, admin2);
  g.app.mails.length = 0;
  g.run('dailyJob');
  assert.equal(g.app.mails.length, 0);
  noServerErrors(g);
});

test('Dashboard: KPI, 4 data carta dan bulanan MASUK/KELUAR sahaja', () => {
  const { g, admin } = ready();
  const goggle = item(g, admin, 'BRG-002');
  g.call('stockMove', { item_id: goggle.item_id, arah: 'MASUK', qty: 4, sebab: 'Belian' }, admin);
  g.call('stockMove', { item_id: goggle.item_id, arah: 'KELUAR', qty: 1, sebab: 'Hilang' }, admin);
  g.call('stockMove', { item_id: goggle.item_id, arah: 'MASUK', qty: 2, sebab: 'Pelarasan' }, admin);
  const helmet = item(g, admin, 'BRG-001');
  g.call('createLoan', { item_id: helmet.item_id, qty: 5, diri_sendiri: true, tarikh_jangka_pulang: todayKL(g, 5) }, admin);
  const d = g.call('getDashboard', {}, admin).data;
  assert.equal(d.kpi.jenis_aktif, 10);
  assert.equal(d.kpi.jumlah_kuantiti, 88 + 4 - 1 + 2);
  assert.equal(d.kpi.dipinjam, 5);
  assert.equal(d.kpi.pinjaman_terbuka, 1);
  assert.equal(d.carta.bulanan.length, 6);
  const thisMonth = d.carta.bulanan.at(-1);
  assert.equal(thisMonth.bulan, todayKL(g).slice(0, 7));
  assert.equal(thisMonth.masuk, 4);
  assert.equal(thisMonth.keluar, 1);
  const kat = Object.fromEntries(d.carta.kategori.map((k) => [k.kategori, k.bilangan]));
  assert.deepEqual(kat, { PPE: 2, Kecemasan: 2, 'Hand Tools': 1, Meter: 2, 'Belum disahkan': 3 });
  const fe = d.carta.stok.find((s) => s.kod === 'BRG-003');
  assert.equal(fe.tersedia, 18);
  const h = d.carta.stok.find((s) => s.kod === 'BRG-001');
  assert.equal(h.tersedia, 25);
  assert.equal(h.dipinjam, 5);
  noServerErrors(g);
});

test('Sejarah: tapis tarikh/barang/jenis, nama pengguna dipaparkan, CSV ikut julat', () => {
  const { g, admin } = ready();
  let staf = addStaff(g, admin);
  const goggle = item(g, staf, 'BRG-002');
  g.call('stockMove', { item_id: goggle.item_id, arah: 'KELUAR', qty: 1, sebab: 'Digunakan' }, staf);
  g.clock.advance(40 * 86400000);
  staf = g.call('login', { user_id: 'siti', pin: '730461' }).data.token;
  g.call('stockMove', { item_id: goggle.item_id, arah: 'MASUK', qty: 3, sebab: 'Sumbangan', nota: 'Dari PIBG, "baru"' }, staf);
  const def = g.call('listTransactions', {}, staf).data;
  assert.equal(def.rows.length, 1, 'lalai 30 hari');
  assert.equal(def.rows[0].user_nama, 'Siti Aminah');
  assert.equal(def.rows[0].kod, 'BRG-002');
  const all = g.call('listTransactions', { dari: todayKL(g, -60), hingga: todayKL(g) }, staf).data;
  assert.equal(all.rows.length, 12);
  assert.equal(all.rows[0].jenis, 'MASUK', 'terbaru dahulu');
  assert.equal(g.call('listTransactions', { dari: todayKL(g, -60), hingga: todayKL(g), item_id: goggle.item_id }, staf).data.rows.length, 3);
  assert.equal(g.call('listTransactions', { dari: todayKL(g, -60), hingga: todayKL(g), jenis: 'KELUAR' }, staf).data.rows.length, 1);
  assert.equal(g.call('listTransactions', { dari: todayKL(g), hingga: todayKL(g, -1) }, staf).code, 'BAD_REQUEST');
  const csv = g.call('exportCsv', { dari: todayKL(g, -60), hingga: todayKL(g) }, staf).data;
  const lines = csv.csv.split('\r\n');
  assert.equal(lines.length, 13);
  assert.equal(lines[0], '"Tarikh","Masa","Kod barang","Nama barang","Kod unit","Jenis","Kuantiti","Baki jumlah","Ukuran","Sebab","Nota","Direkod oleh"');
  assert.match(lines.at(-1), /^"\d{2}\/\d{2}\/\d{4}","\d{2}:\d{2}","BRG-002","Safety goggle","","MASUK",3,24,"unit","Sumbangan","Dari PIBG, ""baru""","Siti Aminah"$/);
  assert.match(csv.nama_fail, /^sejarah-transaksi_\d{4}-\d{2}-\d{2}_hingga_\d{4}-\d{2}-\d{2}\.csv$/);
  noServerErrors(g);
});

// ---------------------------------------------------------------------------
// Fasa 5: pengguna, tetapan, audit, backup
// ---------------------------------------------------------------------------

test('Pengguna: tambah, PIN sementara sekali, reset PIN, nyahaktif memutus sesi', () => {
  const { g, admin } = ready();
  const staf = addStaff(g, admin, 'ali', 'Ali Bakar');
  const users = g.call('listUsers', {}, admin).data.users;
  assert.equal(users.length, 2);
  assert.ok(users.every((u) => !('pin_hash' in u) && !('salt' in u)), 'hash tidak dihantar ke frontend');
  assert.equal(g.call('saveUser', { baru: true, user_id: 'ali', nama: 'Ali 2', role: 'STAF' }, admin).code, 'BAD_REQUEST');
  assert.equal(g.call('saveUser', { baru: true, user_id: 'A B', nama: 'X', role: 'STAF' }, admin).code, 'BAD_REQUEST');
  assert.equal(g.call('saveUser', { baru: true, user_id: 'abu', nama: 'Abu', email: 'ali@contoh.my', role: 'STAF' }, admin).code, 'BAD_REQUEST', 'email unik');
  const reset = g.call('resetPin', { user_id: 'ali' }, admin);
  assert.equal(reset.ok, true);
  assert.match(reset.data.pin_sementara, /^\d{6}$/);
  assert.equal(g.call('listItems', {}, staf).code, 'AUTH_REQUIRED', 'sesi lama dibuang');
  const relog = g.call('login', { user_id: 'ali', pin: reset.data.pin_sementara });
  assert.equal(relog.data.user.mesti_tukar_pin, true);
  assert.equal(g.call('listItems', {}, relog.data.token).code, 'MUST_CHANGE_PIN');
  const off = g.call('saveUser', { user_id: 'ali', nama: 'Ali Bakar', email: 'ali@contoh.my', role: 'STAF', aktif: false }, admin);
  assert.equal(off.ok, true);
  assert.equal(g.call('logout', {}, relog.data.token).code, 'AUTH_REQUIRED');
  assert.equal(g.call('login', { user_id: 'ali', pin: reset.data.pin_sementara }).code, 'INACTIVE');
  assert.equal(g.call('saveUser', { user_id: 'admin', nama: 'Pentadbir', role: 'STAF' }, admin).code, 'BAD_REQUEST', 'tidak boleh turun role sendiri');
  assert.equal(g.call('resetPin', { user_id: 'admin' }, admin).code, 'BAD_REQUEST');
  const audit = g.call('listAudit', {}, admin).data.audit.map((a) => a.tindakan);
  for (const t of ['USER_CREATE', 'USER_RESET_PIN', 'USER_EDIT', 'USER_CHANGE_PIN']) assert.ok(audit.includes(t), t);
  assert.ok(!JSON.stringify(g.sheet('AuditLog').data).includes(reset.data.pin_sementara), 'PIN tidak masuk audit');
  noServerErrors(g);
});

test('Tetapan: hari amaran, kategori dalam guna tidak boleh dibuang', () => {
  const { g, admin } = ready();
  const bad = g.call('saveSettings', { nama_organisasi: 'Makmal Kimia', hari_amaran: 90, email_alert_aktif: true, kategori: ['PPE', 'Meter'] }, admin);
  assert.equal(bad.code, 'BAD_REQUEST');
  assert.match(bad.error, /Kecemasan/);
  const ok = g.call('saveSettings', { nama_organisasi: 'Makmal Kimia', hari_amaran: 90, email_alert_aktif: true, kategori: ['PPE', 'Kecemasan', 'Hand Tools', 'Meter', 'Belum disahkan', 'Lain-lain', 'Kimia'] }, admin);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.data.settings.hari_amaran, 90);
  assert.equal(ok.data.settings.nama_organisasi, 'Makmal Kimia');
  assert.ok(ok.data.settings.kategori.includes('Kimia'));
  assert.equal(g.call('saveSettings', { nama_organisasi: 'X', hari_amaran: 0, kategori: ['PPE'] }, admin).code, 'BAD_REQUEST');
  const fa1 = g.call('listUnits', {}, admin).data.units.find((u) => u.kod_unit === 'FA-001');
  g.call('saveUnit', { unit_id: fa1.unit_id, status: 'AKTIF', tarikh_luput: todayKL(g, 80) }, admin);
  assert.equal(g.call('getDashboard', {}, admin).data.amaran.length, 1, '80 hari masuk dalam tempoh amaran 90');
  noServerErrors(g);
});

test('weeklyBackup: salinan dalam folder backup, simpan 8 terakhir', () => {
  const { g } = ready();
  for (let i = 0; i < 10; i++) {
    g.run('weeklyBackup');
    g.clock.advance(7 * 86400000);
  }
  const live = g.drive.files.filter((f) => !f.trashed);
  assert.equal(live.length, 8);
  const copy = live[0].ss;
  assert.deepEqual(copy.getSheets().map((s) => s.name), ['Users', 'Sessions', 'Items', 'Units', 'Loans', 'Transactions', 'Settings', 'AuditLog']);
  assert.equal(copy.getSheetByName('Items').rows().length, 10);
  assert.ok(live.every((f) => /^backup-\d{4}-\d{2}-\d{2}$/.test(f.name)));
  noServerErrors(g);
});

test('backupSheet (nama dalam TRD) buat backup serta-merta, nama tidak bertembung', () => {
  const { g } = ready();
  g.run('backupSheet');
  g.run('backupSheet');
  const live = g.drive.files.filter((f) => !f.trashed);
  assert.equal(live.length, 2);
  assert.match(live[0].name, /^backup-\d{4}-\d{2}-\d{2}$/);
  assert.match(live[1].name, /^backup-\d{4}-\d{2}-\d{2}-\d{4}$/);
  noServerErrors(g);
});

test('dailyJob membuang sesi tamat', () => {
  const { g } = ready();
  g.call('login', { user_id: 'admin', pin: PIN_ADMIN });
  assert.equal(g.rows('Sessions').length, 2);
  g.clock.advance(9 * 3600000);
  g.run('dailyJob');
  assert.equal(g.rows('Sessions').length, 0);
});

test('getQrData (add-on) ditutup secara lalai', () => {
  const { g, admin } = ready();
  const helmet = item(g, admin, 'BRG-001');
  const r = g.call('getQrData', { item_id: helmet.item_id }, admin);
  assert.equal(r.code, 'FORBIDDEN');
  assert.equal(g.call('getDashboard', {}, admin).data.settings.fitur.qr, false);
});

test('getItem: butiran, unit, pinjaman terbuka dan sejarah barang', () => {
  const { g, admin } = ready();
  const fa = g.call('getItem', { kod: 'brg-005' }, admin);
  assert.equal(fa.ok, true);
  assert.equal(fa.data.item.nama, 'First aid box');
  assert.equal(fa.data.units.length, 3);
  assert.equal(fa.data.units[0].tarikh_luput, '2027-09-30');
  assert.equal(fa.data.transaksi.length, 1);
  const helmet = item(g, admin, 'BRG-001');
  g.call('createLoan', { item_id: helmet.item_id, qty: 2, diri_sendiri: false, peminjam_nama: 'Pelajar', tarikh_jangka_pulang: todayKL(g, 1) }, admin);
  const h = g.call('getItem', { item_id: helmet.item_id }, admin).data;
  assert.equal(h.pinjaman.length, 1);
  assert.equal(h.pinjaman[0].boleh_pulang, true);
  assert.equal(h.transaksi[0].jenis, 'PINJAM');
  assert.equal(g.call('getItem', { kod: 'BRG-999' }, admin).code, 'NOT_FOUND');
});

test('Kotak semak pada baris kosong tidak dikira sebagai pengguna atau data (regresi 999 akaun)', () => {
  const { g, admin } = ready();
  const sh = g.sheet('Users');
  assert.equal(sh.getLastRow(), sh.getMaxRows(), 'kotak semak FALSE memenuhi lajur seperti dalam Google Sheets');
  const list = g.call('listUsers', {}, admin);
  assert.equal(list.data.users.length, 1);
  const r = g.call('saveUser', { baru: true, user_id: 'siti', nama: 'Siti', role: 'STAF' }, admin);
  assert.ok(r.ok, r.error);
  assert.equal(g.call('listUsers', {}, admin).data.users.length, 2);
  assert.equal(sh.cell(3, 1), 'siti', 'pengguna baharu di baris 3, bukan di hujung Sheet');
  noServerErrors(g);
});
