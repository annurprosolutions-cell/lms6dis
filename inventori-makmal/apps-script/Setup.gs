/**
 * Inventori Makmal - Setup.gs
 *
 * setupSystem(): run SEKALI dari Apps Script editor (pilih setupSystem di atas, tekan Run).
 * Selamat di-run semula: tab, data awal dan trigger yang sudah wujud tidak dicipta semula atau dipadam.
 *
 * Apa yang dibuat (BSD seksyen 6):
 *  1. Cipta 8 tab dengan header baris 1
 *  2. Jana pepper dalam Script Properties (jika belum ada)
 *  3. Akaun admin dengan PIN sementara rawak (dipaparkan sekali dalam Execution log)
 *  4. Tetapan awal
 *  5. 10 barang daripada senarai tulisan tangan, dengan transaksi BAKI_AWAL
 *  6. 18 unit FE-001 hingga FE-018 dan 3 unit FA-001 hingga FA-003 (luput 30/09/2027)
 *  7. Freeze header, dropdown untuk enum, format tarikh dd/MM/yyyy
 *  8. Folder backup dan trigger dailyJob (8 pagi) serta weeklyBackup (Ahad 2 pagi)
 */

const DEFAULT_SETTINGS = {
  nama_organisasi: 'Makmal',
  hari_amaran: '60',
  email_alert_aktif: 'TRUE',
  kategori: 'PPE, Kecemasan, Hand Tools, Meter, Belum disahkan, Lain-lain',
  backup_folder_id: ''
};

/** [kod, nama, kuantiti, ukuran, kategori, jenis, nota] - PRD seksyen 5, data awal. */
const SEED_ITEMS = [
  ['BRG-001', 'Safety helmet', 30, 'unit', 'PPE', 'PINJAM', ''],
  ['BRG-002', 'Safety goggle', 22, 'unit', 'PPE', 'PINJAM', ''],
  ['BRG-003', 'Fire extinguisher', 18, 'unit', 'Kecemasan', 'UNIT', 'No. siri, lokasi dan tarikh servis setiap unit belum diberi. Lengkapkan di skrin Unit.'],
  ['BRG-004', 'Combination spanner', 2, 'set', 'Hand Tools', 'PINJAM', ''],
  ['BRG-005', 'First aid box', 3, 'unit', 'Kecemasan', 'UNIT', 'Luput 30/09/2027 (ketiga-tiga kotak).'],
  ['BRG-006', 'TDS meter', 1, 'unit', 'Meter', 'PINJAM', ''],
  ['BRG-007', 'pH tester (pocket size)', 1, 'unit', 'Meter', 'PINJAM', ''],
  ['BRG-008', 'PMT', 9, 'unit', 'Belum disahkan', 'PINJAM', 'Maksud penuh belum disahkan. Kuantiti 9 dibaca daripada tulisan tangan; sahkan dengan kiraan fizikal.'],
  ['BRG-009', 'PMD', 1, 'unit', 'Belum disahkan', 'PINJAM', 'Maksud penuh belum disahkan.'],
  ['BRG-010', 'PMA', 1, 'unit', 'Belum disahkan', 'PINJAM', 'Maksud penuh belum disahkan.']
];

/** Unit awal: [kod barang, prefix, bilangan, tarikh_luput]. */
const SEED_UNITS = [
  ['BRG-003', 'FE', 18, ''],
  ['BRG-005', 'FA', 3, '2027-09-30']
];

function setupSystem() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('Buka Apps Script melalui Google Sheet (Extensions > Apps Script), kemudian run setupSystem semula.');
  const log = [];
  let adminPin = null;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) throw new Error('Sistem sedang sibuk. Cuba run semula selepas seminit.');
  try {
    resetMemo_();
    const ss = ss_();
    const props = PropertiesService.getScriptProperties();
    props.setProperty('SPREADSHEET_ID', ss.getId());
    ss.setSpreadsheetTimeZone(TZ);
    try {
      ss.setSpreadsheetLocale('en_GB'); // tarikh ditaip sebagai dd/mm/yyyy
    } catch (ex) {
      log.push('Nota: locale spreadsheet tidak dapat ditukar (' + ex + ').');
    }

    // 1. Tab dan header
    Object.keys(HEADERS).forEach(function (name) { ensureSheet_(ss, name, log); });

    // 2. Pepper
    if (!props.getProperty('PEPPER')) {
      props.setProperty('PEPPER', randomHex_(64));
      log.push('Pepper dijana dalam Script Properties.');
    }

    // 3. Admin
    if (!readTable_('Users').length) {
      adminPin = randomPin_();
      const salt = randomHex_(32);
      let email = '';
      try {
        email = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
      } catch (ex) {
        email = '';
      }
      appendRows_('Users', [{
        user_id: 'admin', nama: 'Pentadbir', email: email, role: ROLE_ADMIN,
        pin_hash: hashPin_(adminPin, salt), salt: salt, mesti_tukar_pin: true,
        gagal_login: 0, kunci_hingga: '', aktif: true, created_at: new Date()
      }]);
      log.push('Akaun admin dicipta' + (email ? ' (email amaran: ' + email + ')' : '') + '.');
    } else {
      log.push('Pengguna sedia ada: ' + readTable_('Users').length + '. Akaun admin tidak dicipta semula.');
    }

    // 4. Tetapan
    const existing = mapBy_(readTable_('Settings'), 'key');
    const addSettings = Object.keys(DEFAULT_SETTINGS).filter(function (k) { return !existing[k]; }).map(function (k) {
      return { key: k, value: DEFAULT_SETTINGS[k] };
    });
    if (addSettings.length) {
      appendRows_('Settings', addSettings);
      log.push('Tetapan ditambah: ' + addSettings.map(function (r) { return r.key; }).join(', ') + '.');
    }
    invalidate_('Settings');

    // 5 dan 6. Barang, transaksi baki awal, unit
    seedItems_(log);

    // 7. Format, dropdown, freeze
    formatSheets_(ss);

    // 8. Folder backup dan trigger
    const s = getSettings_();
    const folder = findOrCreateBackupFolder_(s.backup_folder_id);
    if (folder.getId() !== s.backup_folder_id) writeSettings_({ backup_folder_id: folder.getId() });
    log.push('Folder backup: "' + folder.getName() + '" di Google Drive.');
    ensureTriggers_(log);

    removeDefaultSheet_(ss, log);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  const out = ['=== SETUP SELESAI ==='].concat(log);
  out.push('Barang: ' + readTable_('Items').length + ', unit: ' + readTable_('Units').length + ', transaksi: ' + readTable_('Transactions').length + '.');
  if (adminPin) {
    out.push('');
    out.push('LOGIN ADMIN PERTAMA');
    out.push('  ID pengguna : admin');
    out.push('  PIN sementara: ' + adminPin);
    out.push('  Salin PIN ini sekarang. Ia tidak akan dipaparkan lagi. Sistem akan minta tukar PIN masa login pertama.');
  }
  out.push('');
  out.push('Langkah seterusnya: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).');
  Logger.log(out.join('\n'));
}

function ensureSheet_(ss, name, log) {
  const headers = HEADERS[name];
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    log.push('Tab dicipta: ' + name + '.');
  }
  const width = Math.max(headers.length, sh.getLastColumn(), 1);
  const first = sh.getRange(1, 1, 1, width).getValues()[0];
  const empty = first.every(function (v) { return v === '' || v === null; });
  if (empty) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    for (let i = 0; i < headers.length; i++) {
      if (String(first[i]).trim() !== headers[i]) {
        throw new Error('Header tab "' + name + '" lajur ' + (i + 1) + ' ialah "' + first[i] + '", sepatutnya "' + headers[i] +
          '". Betulkan header itu (atau padam tab kosong tersebut), kemudian run setupSystem semula.');
      }
    }
  }
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#E3EEEE');
  return sh;
}

function seedItems_(log) {
  const now = new Date();
  let items = readTable_('Items');
  const ctx = { user: { user_id: 'admin' }, requestId: '' };

  if (!items.length) {
    const rows = SEED_ITEMS.map(function (r) {
      return {
        item_id: newUuid_(), kod: r[0], nama: r[1], kategori: r[4], jenis: r[5], ukuran: r[3],
        qty_jumlah: r[2], qty_dipinjam: 0, min_stok: 0, tarikh_kalibrasi: '', lokasi_rak: '', nota: r[6],
        aktif: true, created_at: now, created_by: 'admin', updated_at: now
      };
    });
    appendRows_('Items', rows);
    log.push('10 barang awal dimasukkan.');
    items = readTable_('Items');
  } else {
    log.push('Barang sedia ada: ' + items.length + '. Barang awal tidak dimasukkan semula.');
  }

  // Transaksi BAKI_AWAL: satu untuk setiap barang awal, dikenal pasti melalui request_id "seed-<kod>".
  const trxIds = {};
  readTable_('Transactions').forEach(function (t) { trxIds[t.request_id] = true; });
  const seedTrx = [];
  SEED_ITEMS.forEach(function (r) {
    const it = items.filter(function (x) { return x.kod === r[0]; })[0];
    const rid = 'seed-' + r[0];
    if (!it || trxIds[rid]) return;
    ctx.requestId = rid;
    seedTrx.push(trxRow_(ctx, it, now, {
      jenis: 'BAKI_AWAL', qty: r[2], baki_jumlah: r[2], sebab: 'Baki awal (senarai tulisan tangan)', nota: ''
    }));
  });
  if (seedTrx.length) {
    appendRows_('Transactions', seedTrx);
    log.push('Transaksi BAKI_AWAL: ' + seedTrx.length + '.');
  }

  // Unit: hanya jika barang itu belum ada sebarang unit.
  const units = readTable_('Units');
  const newUnits = [];
  SEED_UNITS.forEach(function (r) {
    const it = items.filter(function (x) { return x.kod === r[0] && x.jenis === 'UNIT'; })[0];
    if (!it) return;
    if (units.some(function (u) { return u.item_id === it.item_id; })) return;
    const nums = [];
    for (let i = 1; i <= r[2]; i++) nums.push(i);
    makeUnits_(it, r[1], nums, { tarikh_luput: r[3] }, 'admin', now).forEach(function (u) { newUnits.push(u); });
  });
  if (newUnits.length) {
    appendRows_('Units', newUnits);
    log.push('Unit dimasukkan: ' + newUnits.length + ' (' + SEED_UNITS.map(function (r) { return r[1] + '-001 hingga ' + r[1] + '-' + pad3_(r[2]); }).join(', ') + ').');
  }
}

function formatSheets_(ss) {
  Object.keys(HEADERS).forEach(function (name) {
    const sh = ss.getSheetByName(name);
    const headers = HEADERS[name];
    const rows = Math.max(1, sh.getMaxRows() - 1);
    headers.forEach(function (h, i) {
      if (DATE_FIELDS[h]) sh.getRange(2, i + 1, rows, 1).setNumberFormat('dd/MM/yyyy');
      else if (DATETIME_FIELDS[h]) sh.getRange(2, i + 1, rows, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
      else if (BOOL_FIELDS[h]) sh.getRange(2, i + 1, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    });
  });
  const enums = [
    ['Users', 'role', ENUM.role],
    ['Items', 'jenis', ENUM.jenisItem],
    ['Units', 'status', ENUM.statusUnit],
    ['Loans', 'status', ENUM.statusLoan],
    ['Transactions', 'jenis', ENUM.jenisTrx]
  ];
  enums.forEach(function (e) {
    const sh = ss.getSheetByName(e[0]);
    const col = HEADERS[e[0]].indexOf(e[1]) + 1;
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(e[2], true).setAllowInvalid(false).build();
    sh.getRange(2, col, Math.max(1, sh.getMaxRows() - 1), 1).setDataValidation(rule);
  });
}

function ensureTriggers_(log) {
  const handlers = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (handlers.indexOf('dailyJob') < 0) {
    ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(8).inTimezone(TZ).create();
    log.push('Trigger dailyJob dicipta (setiap hari sekitar 8 pagi).');
  }
  if (handlers.indexOf('weeklyBackup') < 0) {
    ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).inTimezone(TZ).create();
    log.push('Trigger weeklyBackup dicipta (setiap Ahad sekitar 2 pagi).');
  }
}

/** Buang tab kosong lalai (Sheet1/Helaian1) supaya pengguna tidak keliru. Tab yang ada data tidak disentuh. */
function removeDefaultSheet_(ss, log) {
  ['Sheet1', 'Helaian1', 'Sheet 1', 'Helaian 1'].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh && !HEADERS[n] && ss.getSheets().length > 1 && sh.getLastRow() === 0 && sh.getLastColumn() === 0) {
      ss.deleteSheet(sh);
      log.push('Tab kosong "' + n + '" dibuang.');
    }
  });
}
