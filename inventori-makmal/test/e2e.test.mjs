// Ujian hujung-ke-hujung dalam Chromium: frontend sebenar (public/) + Apps Script palsu (gas-fake.mjs).
// Header keselamatan dan CSP diambil terus daripada netlify.toml, jadi pelanggaran CSP akan dikesan.
// Jalankan: node --test test/e2e.test.mjs   (pilihan: CHARTJS_FILE=/laluan/chart.umd.min.js SHOT_DIR=/folder)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, loadPlaywright, wirePage, freshGas, chartFile } from './e2e-harness.mjs';

const SHOT_DIR = process.env.SHOT_DIR || '';
const ADMIN_PIN = '482915';
const STAF_PIN = '730461';
const DAY = 86400000;

let srv, browser, gas, tempAdminPin, tempStafPin;
let desk, deskState, phone, phoneState;
const ids = {};

function rows(name) { return gas.rows(name); }
function item(kod) {
  const r = rows('Items').find((x) => String(x.kod).replace(/^'/, '') === kod);
  assert.ok(r, 'barang ' + kod + ' wujud dalam sheet Items');
  return r;
}
function ymd(ms) {
  const d = new Date(ms + 8 * 3600000);
  return d.toISOString().slice(0, 10);
}
async function shot(page, name, full) {
  if (!SHOT_DIR) return;
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOT_DIR, name + '.png'), fullPage: !!full });
}
async function toast(page, re) {
  const t = page.locator('.toast .msg').filter({ hasText: re });
  await t.first().waitFor({ timeout: 10000 });
  return t.first().textContent();
}
async function login(page, id, pin) {
  await page.waitForSelector('#login-id');
  await page.fill('#login-id', id);
  await page.fill('#login-pin', pin);
  await page.click('form button[type=submit]');
}
async function goto(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForFunction((h) => location.hash.indexOf(h.split('?')[0]) === 0, hash);
  await page.waitForSelector('#main h1');
  await page.waitForFunction(() => !document.querySelector('#main [aria-busy="true"]'));
}
async function noHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

before(async () => {
  const f = freshGas();
  gas = f.gas;
  tempAdminPin = f.adminPin;
  srv = await startServer();
  const { chromium } = loadPlaywright();
  browser = await chromium.launch();
  const dpr = SHOT_DIR ? 2 : 1;
  desk = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: dpr, acceptDownloads: true, timezoneId: 'Asia/Kuala_Lumpur' })).newPage();
  deskState = await wirePage(desk, gas);
  phone = await (await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kuala_Lumpur' })).newPage();
  phoneState = await wirePage(phone, gas);
  desk.setDefaultTimeout(10000);
  phone.setDefaultTimeout(10000);
});

after(async () => {
  if (browser) await browser.close();
  if (srv) srv.server.close();
});

test('S-01: login admin pertama wajib tukar PIN, PIN lemah ditolak, kemudian dashboard', async () => {
  assert.match(tempAdminPin, /^\d{6}$/);
  await desk.goto(srv.origin + '/');
  await shot(desk, '01-login-desktop');
  await login(desk, 'admin', '000000');
  await desk.locator('.form-error').filter({ hasText: 'ID atau PIN salah' }).waitFor();
  await login(desk, 'admin', tempAdminPin);
  await desk.waitForSelector('#pin-baru');
  assert.equal(await desk.locator('#pin-lama').count(), 0, 'PIN sementara diguna semula, tidak perlu taip lagi');
  assert.equal(await desk.locator('#sidebar').isHidden(), true, 'tiada menu semasa wajib tukar PIN');
  await desk.fill('#pin-baru', '123456');
  await desk.fill('#pin-sah', '123456');
  await desk.click('form button[type=submit]');
  await desk.locator('.error').filter({ hasText: 'terlalu mudah' }).waitFor();
  await desk.fill('#pin-baru', ADMIN_PIN);
  await desk.fill('#pin-sah', ADMIN_PIN);
  await desk.click('form button[type=submit]');
  await desk.waitForSelector('.kpi-grid');
  assert.deepEqual(await desk.$$eval('.kpi-value', (e) => e.map((x) => x.textContent)), ['10', '88', '0', '0']);
  const side = await desk.locator('#sidebar').textContent();
  assert.match(side, /Pengguna & Tetapan/);
  assert.match(side, /Barang Baharu/);
});

test('S-02: dashboard ada 4 KPI, carta (atau jadual), amaran dan jadual stok', async () => {
  await goto(desk, '#/dashboard');
  await desk.waitForSelector('.dt tbody tr');
  assert.equal(await desk.locator('.dt tbody tr').count(), 10);
  assert.equal(await desk.locator('.chart-card').count(), 4);
  if (chartFile()) {
    await desk.waitForFunction(() => document.querySelectorAll('.chart-card canvas').length === 3 && !!window.Chart);
  }
  // Togol jadual untuk carta pertama
  await desk.locator('.chart-card').first().locator('button', { hasText: 'Jadual' }).click();
  await desk.locator('.chart-card').first().locator('.chart-table td', { hasText: 'BRG-001 Safety helmet' }).waitFor();
  await desk.locator('.chart-card').first().locator('button', { hasText: 'Carta' }).click();
  // Carian jadual stok
  await desk.fill('.section .search input', 'goggle');
  await desk.waitForFunction(() => document.querySelectorAll('.section .dt tbody tr').length === 1);
  await desk.fill('.section .search input', '');
});

test('S-10: admin tambah staf, PIN sementara dipaparkan sekali', async () => {
  await goto(desk, '#/admin');
  await desk.click('button:has-text("Tambah pengguna")');
  const dlg = desk.locator('dialog.modal');
  await dlg.locator('label:has-text("Nama penuh") + input').fill('Siti Aminah');
  await dlg.locator('label:has-text("ID pengguna") + input').fill('siti');
  await dlg.locator('button:has-text("Cipta akaun")').click();
  await desk.locator('dialog.modal .pin-reveal').waitFor();
  tempStafPin = (await desk.locator('dialog.modal .pin-reveal').textContent()).trim();
  assert.match(tempStafPin, /^\d{6}$/);
  await shot(desk, '10-pin-sementara');
  await desk.locator('dialog.modal button:has-text("Selesai")').click();
  await desk.locator('.list-item', { hasText: 'Siti Aminah' }).locator('.badge', { hasText: 'Belum tukar PIN' }).waitFor();
});

test('S-05: barang baharu GUNA_HABIS, dan amaran nama sama boleh dibatalkan', async () => {
  await goto(desk, '#/barang-baharu');
  await desk.locator('label:has-text("Nama barang") + input').fill('Glove nitrile');
  await desk.locator('label:has-text("Kategori") + select').selectOption('PPE');
  await desk.locator('label.choice', { hasText: 'Guna habis' }).click();
  await desk.locator('label:has-text("Ukuran") + input').fill('kotak');
  await desk.locator('.qty input').fill('100');
  await desk.locator('label:has-text("Minimum stok") + input').fill('20');
  await desk.click('form button[type=submit]');
  const msg = await toast(desk, /Barang didaftar/);
  assert.match(msg, /BRG-011 Glove nitrile/);
  await desk.waitForFunction(() => /^#\/barang\//.test(location.hash));
  await desk.locator('h1', { hasText: 'Glove nitrile' }).waitFor();
  ids.glove = item('BRG-011').item_id;
  assert.equal(item('BRG-011').qty_jumlah, 100);

  await goto(desk, '#/barang-baharu');
  await desk.locator('label:has-text("Nama barang") + input').fill('safety helmet');
  await desk.locator('label:has-text("Kategori") + select').selectOption('PPE');
  await desk.click('form button[type=submit]');
  await desk.locator('dialog.modal', { hasText: 'Nama sama sudah wujud' }).waitFor();
  await desk.locator('dialog.modal button:has-text("Batal")').click();
  assert.equal(rows('Items').length, 11, 'tiada barang pendua dicipta');
});

test('S-06: stok keluar dikira betul, lebih baki ditolak, amaran stok rendah muncul', async () => {
  await goto(desk, '#/stok?item=' + ids.glove + '&arah=KELUAR');
  await desk.locator('.stat-value', { hasText: '100' }).first().waitFor();
  await desk.locator('.qty input').fill('85');
  await desk.locator('label.chip', { hasText: 'Digunakan' }).click();
  await shot(desk, '06-stok-keluar');
  await desk.click('form button[type=submit]');
  const msg = await toast(desk, /Stok keluar/);
  assert.match(msg, /Baki: 15 kotak/);
  assert.equal(item('BRG-011').qty_jumlah, 15);

  await desk.locator('.qty input').fill('20');
  await desk.locator('label.chip', { hasText: 'Digunakan' }).click();
  await desk.click('form button[type=submit]');
  await desk.locator('.form-error', { hasText: 'Baki tersedia tidak cukup' }).waitFor();
  assert.equal(item('BRG-011').qty_jumlah, 15, 'baki kekal');
  assert.equal(rows('Transactions').filter((r) => r.jenis === 'KELUAR').length, 1);

  await goto(desk, '#/dashboard');
  await desk.locator('#amaran .alert-row', { hasText: 'Glove nitrile' }).waitFor();
  assert.match(await desk.locator('#amaran .alert-row').first().textContent(), /Stok rendah/);
});

test('S-01/F-01: staf (telefon) tukar PIN, tiada menu admin, panggilan admin ditolak server', async () => {
  await phone.goto(srv.origin + '/');
  await shot(phone, '01-login-telefon');
  await login(phone, 'siti', tempStafPin);
  await phone.waitForSelector('#pin-baru');
  await phone.fill('#pin-baru', STAF_PIN);
  await phone.fill('#pin-sah', STAF_PIN);
  await phone.click('form button[type=submit]');
  await phone.waitForSelector('.kpi-grid');
  assert.equal(await phone.locator('#bottomnav a').count(), 5);
  assert.equal(await phone.locator('.quick-actions a', { hasText: 'Barang baharu' }).count(), 0);
  await shot(phone, '02-dashboard-telefon', true);
  await goto(phone, '#/lagi');
  assert.equal(await phone.locator('.menu-list a', { hasText: 'Pengguna' }).count(), 0);
  await phone.evaluate(() => { location.hash = '#/admin'; });
  await phone.locator('.state-error', { hasText: 'Anda tiada akses' }).waitFor();
  const code = await phone.evaluate(() => Api.write('saveItem', { nama: 'Cubaan', kategori: 'PPE', jenis: 'PINJAM' }).then(() => 'ok', (e) => e.code));
  assert.equal(code, 'FORBIDDEN');
});

test('S-07: pinjam 5 helmet, pulang 3 baik + 1 rosak (pulang sebahagian)', async () => {
  const helmet = item('BRG-001').item_id;
  ids.helmet = helmet;
  await goto(phone, '#/pinjam');
  await phone.selectOption('#pinjam-barang', helmet);
  await phone.locator('.qty input').fill('5');
  await phone.click('form button[type=submit]');
  const msg = await toast(phone, /dipinjam oleh/);
  assert.match(msg, /Siti Aminah/);
  assert.match(msg, /Tersedia: 25/);

  await phone.click('#tab-pulang');
  await phone.locator('.list-item', { hasText: 'Safety helmet' }).waitFor();
  await phone.locator('.list-item', { hasText: 'Safety helmet' }).locator('button:has-text("Pulang")').click();
  const dlg = phone.locator('dialog.modal');
  await dlg.waitFor();
  const steppers = dlg.locator('.qty input');
  await steppers.nth(0).fill('3');
  await steppers.nth(1).fill('1');
  await steppers.nth(1).blur();
  await dlg.locator('.preview', { hasText: 'Baki pinjaman selepas ini: 1' }).waitFor();
  await shot(phone, '07-pulang-telefon');
  await dlg.locator('button:has-text("Sahkan pemulangan")').click();
  const msg2 = await toast(phone, /Pemulangan direkod/);
  assert.match(msg2, /Baki pinjaman: 1/);
  const h = item('BRG-001');
  assert.equal(h.qty_jumlah, 29, 'rosak ditolak daripada jumlah');
  assert.equal(h.qty_dipinjam, 1, 'baki belum pulang kekal');
});

test('S-08: staf lihat unit sahaja; admin edit tarikh servis dan lupus unit', async () => {
  await goto(phone, '#/unit');
  await phone.locator('.dt tbody tr').first().waitFor();
  assert.equal(await phone.locator('button:has-text("Tambah unit")').count(), 0);
  assert.equal(await phone.locator('button:has-text("Edit")').count(), 0);

  const fe = item('BRG-003').item_id;
  await goto(desk, '#/unit?item=' + fe);
  await desk.locator('.dt tbody tr').first().waitFor();
  assert.equal(await desk.locator('.dt tbody tr').count(), 18);
  await desk.locator('button[aria-label="Edit unit FE-001"]').click();
  const dlg = desk.locator('dialog.modal');
  await dlg.locator('label:has-text("Tarikh servis seterusnya") + input').fill(ymd(Date.now() + 10 * DAY));
  await dlg.locator('label:has-text("No. siri") + input').fill('SN-2026-001');
  await dlg.locator('button:has-text("Simpan")').click();
  await toast(desk, /FE-001 dikemas kini/);

  await desk.locator('button[aria-label="Edit unit FE-018"]').click();
  await desk.locator('dialog.modal label:has-text("Status") + select').selectOption('LUPUS');
  await desk.locator('dialog.modal button:has-text("Simpan")').click();
  await desk.locator('dialog.modal', { hasText: 'Lupus unit FE-018?' }).waitFor();
  await desk.locator('dialog.modal button.btn-danger:has-text("Lupus")').click();
  await toast(desk, /FE-018 dikemas kini/);
  assert.equal(item('BRG-003').qty_jumlah, 17);
  await shot(desk, '08-unit-desktop');

  await goto(desk, '#/dashboard');
  await desk.locator('#amaran .alert-row', { hasText: 'FE-001' }).waitFor();
  assert.match(await desk.locator('#amaran .alert-row', { hasText: 'FE-001' }).textContent(), /dalam 10 hari/);
  await shot(desk, '02-dashboard-desktop', true);
});

test('S-09: sejarah dipapar dan CSV boleh dimuat turun (BOM, header)', async () => {
  await goto(desk, '#/sejarah');
  await desk.locator('.dt tbody tr').first().waitFor();
  assert.ok(await desk.locator('.dt tbody tr').count() >= 4);
  const [dl] = await Promise.all([desk.waitForEvent('download'), desk.click('button:has-text("Muat turun CSV")')]);
  assert.match(dl.suggestedFilename(), /^sejarah-transaksi_\d{4}-\d{2}-\d{2}_hingga_\d{4}-\d{2}-\d{2}\.csv$/);
  const buf = fs.readFileSync(await dl.path());
  assert.equal(buf.slice(0, 3).toString('hex'), 'efbbbf', 'ada BOM supaya Excel baca UTF-8');
  assert.match(buf.toString('utf8'), /"Tarikh","Masa","Kod barang"/);
});

test('Ralat rangkaian: "Cuba lagi" guna requestId sama, tiada rekod pendua', async () => {
  await goto(desk, '#/stok?item=' + ids.glove);
  await desk.locator('.qty input').fill('5');
  await desk.locator('label.chip', { hasText: 'Belian' }).click();
  deskState.dropNext = (b) => b.action === 'stockMove';
  await desk.click('form button[type=submit]');
  const retry = desk.locator('.form-error button:has-text("Cuba lagi")');
  await retry.waitFor();
  assert.equal(rows('Transactions').filter((r) => r.jenis === 'MASUK').length, 1, 'server sudah rekod sekali');
  await retry.click();
  await toast(desk, /Stok masuk 5 kotak/);
  assert.equal(rows('Transactions').filter((r) => r.jenis === 'MASUK').length, 1, 'masih satu rekod sahaja');
  assert.equal(item('BRG-011').qty_jumlah, 20);
});

test('S-10: tetapan nama organisasi dikemas kini di header', async () => {
  await goto(desk, '#/admin?tab=tetapan');
  await desk.locator('label:has-text("Nama organisasi") + input').fill('Makmal Sains SMK Contoh');
  await desk.click('form button[type=submit]');
  await toast(desk, /Tetapan disimpan/);
  assert.equal((await desk.locator('#sidebar .brand-org').textContent()).trim(), 'Makmal Sains SMK Contoh');
  await goto(desk, '#/admin?tab=audit');
  await desk.locator('.dt tbody tr', { hasText: 'Ubah tetapan' }).first().waitFor();
});

test('Telefon 360px: tiada skrol mendatar di semua skrin (staf dan admin)', async () => {
  const stafRoutes = ['#/dashboard', '#/inventori', '#/stok', '#/pinjam', '#/pinjam?tab=pulang', '#/pinjam?tab=selesai', '#/unit', '#/sejarah', '#/lagi', '#/tukar-pin', '#/barang/' + ids.helmet];
  for (const r of stafRoutes) {
    await goto(phone, r);
    await phone.waitForTimeout(150);
    assert.ok(await noHorizontalScroll(phone), 'skrol mendatar di ' + r);
  }
  await goto(phone, '#/inventori');
  await shot(phone, '03-inventori-telefon', true);
  await goto(phone, '#/stok?item=' + ids.glove + '&arah=KELUAR');
  await shot(phone, '04-stok-telefon', true);

  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kuala_Lumpur' });
  const p = await ctx.newPage();
  const st = await wirePage(p, gas);
  await p.goto(srv.origin + '/');
  await login(p, 'admin', ADMIN_PIN);
  await p.waitForSelector('.kpi-grid');
  for (const r of ['#/admin', '#/admin?tab=tetapan', '#/admin?tab=audit', '#/barang-baharu', '#/barang/' + ids.glove + '/edit', '#/unit']) {
    await goto(p, r);
    await p.waitForTimeout(150);
    assert.ok(await noHorizontalScroll(p), 'skrol mendatar di ' + r);
  }
  assert.deepEqual(await p.evaluate(() => window.__csp), []);
  assert.deepEqual(st.consoleErrors, []);
  await ctx.close();
});

test('Keselamatan: tiada pelanggaran CSP; ralat konsol hanya daripada ujian rangkaian', async () => {
  assert.deepEqual(await desk.evaluate(() => window.__csp), []);
  assert.deepEqual(await phone.evaluate(() => window.__csp), []);
  const unexpected = deskState.consoleErrors.filter((m) => !/Failed to load resource|ERR_FAILED/.test(m));
  assert.deepEqual(unexpected, []);
  assert.deepEqual(phoneState.consoleErrors, []);
  const txt = fs.readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../public/js/api.js', import.meta.url), 'utf8');
  assert.ok(!/\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/.test(txt), 'tiada innerHTML');
});

test('Sesi tamat (8 jam): server tolak token lama, pengguna kembali ke login dengan mesej', async () => {
  gas.clock.advance(9 * 3600000);
  // Sejarah sentiasa ambil data baharu (tiada cache), jadi server akan semak token
  await phone.evaluate(() => { location.hash = '#/sejarah'; });
  await phone.waitForSelector('#login-id');
  await phone.locator('.form-error', { hasText: 'Sesi tamat' }).waitFor();
  assert.equal(await phone.evaluate(() => sessionStorage.getItem('im.sesi')), null, 'token dibuang dari pelayar');
});

test('Sesi tamat di pelayar: muat semula selepas 8 jam terus ke login', async () => {
  await desk.evaluate(() => {
    const o = JSON.parse(sessionStorage.getItem('im.sesi'));
    o.exp = Date.now() - 1000;
    sessionStorage.setItem('im.sesi', JSON.stringify(o));
  });
  await desk.reload();
  await desk.waitForSelector('#login-id');
  await desk.locator('.form-error', { hasText: 'Sesi tamat' }).waitFor();
});
