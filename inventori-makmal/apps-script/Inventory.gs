/**
 * Inventori Makmal - Inventory.gs
 * Barang (F-03, F-04), stok masuk/keluar (F-05), pinjam dan pulang (F-06), unit (F-07),
 * dashboard dan amaran (F-02, F-08), sejarah dan CSV (F-09), tetapan dan audit (F-10),
 * label QR add-on (F-11), dailyJob dan weeklyBackup.
 *
 * Semua kiraan baki dibuat di sini (server). Frontend hanya memaparkan.
 */

const DASH_CACHE_KEY = 'dash:v1';
const BACKUP_FOLDER_NAME = 'Inventori Makmal - Backup';
const BACKUP_KEEP = 8;

// ---------------------------------------------------------------------------
// Tetapan
// ---------------------------------------------------------------------------

function getSettings_() {
  if (MEMO_.settings) return MEMO_.settings;
  const map = {};
  readTable_('Settings').forEach(function (r) { map[String(r.key).trim()] = r.value; });
  const s = {
    nama_organisasi: String(map.nama_organisasi || '').trim() || 'Makmal',
    hari_amaran: clampInt_(map.hari_amaran, 1, 365, 60),
    email_alert_aktif: (map.email_alert_aktif === undefined || String(map.email_alert_aktif).trim() === '') ? true : toBool_(map.email_alert_aktif, true),
    kategori: splitList_(map.kategori),
    backup_folder_id: String(map.backup_folder_id || '').trim()
  };
  if (!s.kategori.length) s.kategori = ['Lain-lain'];
  MEMO_.settings = s;
  return s;
}

/** Tetapan yang dihantar ke frontend. Staf: kategori dan hari_amaran (BSD seksyen 4). */
function clientSettings_(role) {
  const s = getSettings_();
  const out = {
    nama_organisasi: s.nama_organisasi,
    hari_amaran: s.hari_amaran,
    kategori: s.kategori.slice(),
    fitur: { qr: ADDON_QR }
  };
  if (role === ROLE_ADMIN) out.email_alert_aktif = s.email_alert_aktif;
  return out;
}

function splitList_(v) {
  const seen = {};
  const out = [];
  String(v === null || v === undefined ? '' : v).split(',').forEach(function (x) {
    const t = x.trim();
    if (t && !seen[t.toLowerCase()]) {
      seen[t.toLowerCase()] = true;
      out.push(t);
    }
  });
  return out;
}

function writeSettings_(obj) {
  const rows = readTable_('Settings');
  const add = [];
  Object.keys(obj).forEach(function (k) {
    const r = findBy_(rows, 'key', k);
    if (r) {
      if (String(r.value) !== String(obj[k])) updateRow_('Settings', r._row, { value: obj[k] });
    } else {
      add.push({ key: k, value: obj[k] });
    }
  });
  if (add.length) appendRows_('Settings', add);
  invalidate_('Settings');
}

function saveSettings_(data, ctx) {
  const cur = getSettings_();
  const nama = text_(data.nama_organisasi, 'Nama organisasi', { required: true, max: 80 });
  const hari = int_(data.hari_amaran, 'Tempoh amaran (hari)', 1, 365);
  const emailAktif = data.email_alert_aktif === true;
  const rawKat = Array.isArray(data.kategori) ? data.kategori : String(data.kategori || '').split(',');
  const kategori = [];
  const seen = {};
  rawKat.forEach(function (k) {
    const t = text_(k, 'Kategori', { max: 40 });
    if (!t) return;
    if (t.indexOf(',') >= 0) throw apiError_('BAD_REQUEST', 'Nama kategori tidak boleh ada koma.');
    if (seen[t.toLowerCase()]) return;
    seen[t.toLowerCase()] = true;
    kategori.push(t);
  });
  if (!kategori.length) throw apiError_('BAD_REQUEST', 'Sekurang-kurangnya satu kategori diperlukan.');
  if (kategori.length > 30) throw apiError_('BAD_REQUEST', 'Maksimum 30 kategori.');

  const used = {};
  readTable_('Items').forEach(function (it) { used[it.kategori] = true; });
  const removedInUse = cur.kategori.filter(function (k) { return kategori.indexOf(k) < 0 && used[k]; });
  if (removedInUse.length) {
    throw apiError_('BAD_REQUEST', 'Kategori masih digunakan oleh barang: ' + removedInUse.join(', ') + '. Tukar kategori barang tersebut dahulu.');
  }

  const next = {
    nama_organisasi: nama,
    hari_amaran: String(hari),
    email_alert_aktif: emailAktif ? 'TRUE' : 'FALSE',
    kategori: kategori.join(', ')
  };
  const before = {
    nama_organisasi: cur.nama_organisasi,
    hari_amaran: String(cur.hari_amaran),
    email_alert_aktif: cur.email_alert_aktif ? 'TRUE' : 'FALSE',
    kategori: cur.kategori.join(', ')
  };
  const changes = {};
  Object.keys(next).forEach(function (k) { if (next[k] !== before[k]) changes[k] = next[k]; });
  if (!Object.keys(changes).length) return { settings: clientSettings_(ROLE_ADMIN), tiada_perubahan: true };
  writeSettings_(next);
  audit_(ctx.user.user_id, 'SETTINGS_EDIT', 'Settings', describeChanges_(before, changes));
  return { settings: clientSettings_(ROLE_ADMIN) };
}

function listAudit_(data) {
  const names = userNameMap_();
  const q = String(data.q || '').trim().toLowerCase();
  let rows = readTable_('AuditLog').slice().reverse();
  if (q) {
    rows = rows.filter(function (a) {
      return (a.tindakan + ' ' + a.rujukan + ' ' + a.butiran + ' ' + a.user_id).toLowerCase().indexOf(q) >= 0;
    });
  }
  return {
    audit: rows.slice(0, 300).map(function (a) {
      return { masa: a.masa, user_id: a.user_id, user_nama: names[a.user_id] || a.user_id, tindakan: a.tindakan, rujukan: a.rujukan, butiran: a.butiran };
    })
  };
}

// ---------------------------------------------------------------------------
// Kiraan status barang, unit dan amaran
// ---------------------------------------------------------------------------

function unitsByItem_(units) {
  const m = {};
  units.forEach(function (u) { (m[u.item_id] = m[u.item_id] || []).push(u); });
  return m;
}

/** {tahap: 'bahaya'|'amaran'|'ok', hari} untuk satu tarikh, atau null jika tiada tarikh. */
function dateState_(dateStr, today, hariAmaran) {
  if (!dateStr) return null;
  const hari = daysBetween_(today, dateStr);
  if (hari <= 0) return { tahap: 'bahaya', hari: hari };
  if (hari <= hariAmaran) return { tahap: 'amaran', hari: hari };
  return { tahap: 'ok', hari: hari };
}

function dayPhrase_(hari, label) {
  if (hari < 0) return label + ' lewat ' + (-hari) + ' hari';
  if (hari === 0) return label + ' hari ini';
  return label + ' dalam ' + hari + ' hari';
}

function itemView_(it, unitsOfItem, s, today) {
  const v = {
    item_id: it.item_id, kod: it.kod, nama: it.nama, kategori: it.kategori, jenis: it.jenis, ukuran: it.ukuran,
    qty_jumlah: it.qty_jumlah, qty_dipinjam: it.qty_dipinjam, min_stok: it.min_stok,
    tarikh_kalibrasi: it.tarikh_kalibrasi, lokasi_rak: it.lokasi_rak, nota: it.nota, aktif: !!it.aktif,
    created_at: it.created_at, created_by: it.created_by, updated_at: it.updated_at
  };
  const units = unitsOfItem || [];
  if (it.jenis === 'UNIT') {
    v.unit_aktif = units.filter(function (u) { return u.status === 'AKTIF'; }).length;
    v.unit_rosak = units.filter(function (u) { return u.status === 'ROSAK'; }).length;
    v.qty_jumlah = v.unit_aktif + v.unit_rosak;
    v.qty_dipinjam = 0;
    v.tersedia = v.unit_aktif;
  } else {
    v.tersedia = Math.max(0, it.qty_jumlah - it.qty_dipinjam);
  }
  v.isu = itemIssues_(v, units, s, today);
  return v;
}

/** Lencana status untuk jadual: kosong bermaksud OK. */
function itemIssues_(v, units, s, today) {
  if (!v.aktif) return [{ kod: 'TIDAK_AKTIF', tahap: 'info', label: 'Tidak aktif' }];
  const out = [];
  if (v.min_stok > 0 && v.tersedia <= v.min_stok) {
    out.push(v.tersedia === 0
      ? { kod: 'STOK_HABIS', tahap: 'bahaya', label: 'Stok habis' }
      : { kod: 'STOK_RENDAH', tahap: 'amaran', label: 'Stok rendah' });
  }
  const k = dateState_(v.tarikh_kalibrasi, today, s.hari_amaran);
  if (k && k.tahap === 'bahaya') out.push({ kod: 'KALIBRASI_LEWAT', tahap: 'bahaya', label: 'Kalibrasi lewat' });
  else if (k && k.tahap === 'amaran') out.push({ kod: 'KALIBRASI_HAMPIR', tahap: 'amaran', label: 'Kalibrasi hampir' });
  if (v.jenis === 'UNIT') {
    let bahaya = 0;
    let amaran = 0;
    units.forEach(function (u) {
      if (u.status !== 'AKTIF') return;
      [dateState_(u.tarikh_luput, today, s.hari_amaran), dateState_(u.tarikh_servis, today, s.hari_amaran)].forEach(function (st) {
        if (st && st.tahap === 'bahaya') bahaya++;
        else if (st && st.tahap === 'amaran') amaran++;
      });
    });
    if (bahaya) out.push({ kod: 'UNIT_LUPUT', tahap: 'bahaya', label: 'Ada unit luput' });
    else if (amaran) out.push({ kod: 'UNIT_HAMPIR', tahap: 'amaran', label: 'Hampir luput' });
    if (v.unit_rosak) out.push({ kod: 'UNIT_ROSAK', tahap: 'bahaya', label: v.unit_rosak + ' rosak' });
  }
  return out;
}

function unitBucket_(u, luput, servis) {
  if (u.status === 'LUPUS') return 'lupus';
  if (u.status === 'ROSAK') return 'rosak';
  if (!luput && !servis) return 'tiada_tarikh';
  if ((luput && luput.tahap === 'bahaya') || (servis && servis.tahap === 'bahaya')) return 'luput';
  if ((luput && luput.tahap === 'amaran') || (servis && servis.tahap === 'amaran')) return 'hampir';
  return 'ok';
}

function unitView_(u, it, s, today) {
  const luput = dateState_(u.tarikh_luput, today, s.hari_amaran);
  const servis = dateState_(u.tarikh_servis, today, s.hari_amaran);
  return {
    unit_id: u.unit_id, item_id: u.item_id, kod_unit: u.kod_unit, no_siri: u.no_siri, lokasi: u.lokasi,
    tarikh_luput: u.tarikh_luput, tarikh_servis: u.tarikh_servis, status: u.status, nota: u.nota,
    updated_at: u.updated_at, updated_by: u.updated_by,
    kod: it ? it.kod : '', nama_barang: it ? it.nama : '(barang tiada)', item_aktif: it ? !!it.aktif : false,
    luput: luput, servis: servis, kumpulan: unitBucket_(u, luput, servis)
  };
}

function loadAll_() {
  return {
    items: readTable_('Items'),
    units: readTable_('Units'),
    loans: readTable_('Loans'),
    settings: getSettings_(),
    today: todayStr_()
  };
}

/** Senarai amaran F-08: stok rendah, luput, servis, kalibrasi, lewat pulang. */
function computeAlerts_(d) {
  const s = d.settings;
  const today = d.today;
  const hari = s.hari_amaran;
  const itemById = mapBy_(d.items, 'item_id');
  const byItem = unitsByItem_(d.units);
  const out = [];

  d.items.forEach(function (it) {
    if (!it.aktif) return;
    const v = itemView_(it, byItem[it.item_id], s, today);
    if (v.min_stok > 0 && v.tersedia <= v.min_stok) {
      out.push({
        jenis: 'STOK_RENDAH', tahap: v.tersedia === 0 ? 'bahaya' : 'amaran',
        item_id: it.item_id, kod: it.kod, nama: it.nama,
        tajuk: v.tersedia === 0 ? 'Stok habis' : 'Stok rendah',
        butiran: 'Tersedia ' + v.tersedia + ' ' + it.ukuran + ' (minimum ' + v.min_stok + ')'
      });
    }
    const k = dateState_(it.tarikh_kalibrasi, today, hari);
    if (k && k.tahap !== 'ok') {
      out.push({
        jenis: 'KALIBRASI', tahap: k.tahap, item_id: it.item_id, kod: it.kod, nama: it.nama,
        tarikh: it.tarikh_kalibrasi, hari: k.hari,
        tajuk: k.hari <= 0 ? 'Kalibrasi lewat' : 'Kalibrasi hampir',
        butiran: dayPhrase_(k.hari, 'Kalibrasi') + ' (' + dmy_(it.tarikh_kalibrasi) + ')'
      });
    }
  });

  d.units.forEach(function (u) {
    if (u.status !== 'AKTIF') return;
    const it = itemById[u.item_id];
    if (!it || !it.aktif) return;
    const l = dateState_(u.tarikh_luput, today, hari);
    if (l && l.tahap !== 'ok') {
      out.push({
        jenis: 'LUPUT', tahap: l.tahap, item_id: it.item_id, kod: it.kod, nama: it.nama,
        unit_id: u.unit_id, kod_unit: u.kod_unit, tarikh: u.tarikh_luput, hari: l.hari,
        tajuk: l.hari <= 0 ? 'Luput' : 'Hampir luput',
        butiran: u.kod_unit + ': ' + (l.hari < 0 ? 'luput ' + (-l.hari) + ' hari lalu' : l.hari === 0 ? 'luput hari ini' : 'luput dalam ' + l.hari + ' hari') + ' (' + dmy_(u.tarikh_luput) + ')'
      });
    }
    const sv = dateState_(u.tarikh_servis, today, hari);
    if (sv && sv.tahap !== 'ok') {
      out.push({
        jenis: 'SERVIS', tahap: sv.tahap, item_id: it.item_id, kod: it.kod, nama: it.nama,
        unit_id: u.unit_id, kod_unit: u.kod_unit, tarikh: u.tarikh_servis, hari: sv.hari,
        tajuk: sv.hari <= 0 ? 'Servis lewat' : 'Servis hampir',
        butiran: u.kod_unit + ': ' + dayPhrase_(sv.hari, 'servis') + ' (' + dmy_(u.tarikh_servis) + ')'
      });
    }
  });

  d.loans.forEach(function (l) {
    if (l.status !== 'TERBUKA' || !l.tarikh_jangka_pulang) return;
    const lewat = daysBetween_(l.tarikh_jangka_pulang, today);
    if (lewat <= 0) return;
    const it = itemById[l.item_id];
    const baki = l.qty - l.qty_baik - l.qty_rosak - l.qty_hilang;
    out.push({
      jenis: 'LEWAT_PULANG', tahap: 'bahaya', item_id: l.item_id, kod: it ? it.kod : '', nama: it ? it.nama : '',
      loan_id: l.loan_id, tarikh: l.tarikh_jangka_pulang, hari: -lewat,
      tajuk: 'Lewat pulang',
      butiran: l.peminjam_nama + ', ' + baki + ' ' + (it ? it.ukuran : '') + ', lewat ' + lewat + ' hari (jangka ' + dmy_(l.tarikh_jangka_pulang) + ')'
    });
  });

  const rank = { bahaya: 0, amaran: 1 };
  out.sort(function (a, b) {
    const r = rank[a.tahap] - rank[b.tahap];
    if (r) return r;
    const ha = a.hari === undefined ? 9999 : a.hari;
    const hb = b.hari === undefined ? 9999 : b.hari;
    return ha - hb;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Dashboard (F-02): satu panggilan, cache 20 saat, dibuang setiap kali ada tulisan
// ---------------------------------------------------------------------------

function clearDashboardCache_() {
  cacheDel_([DASH_CACHE_KEY]);
}

function getDashboard_(data, ctx) {
  let core = data && data.segar ? null : cacheGet_(DASH_CACHE_KEY);
  if (!core) {
    core = buildDashboard_();
    cachePut_(DASH_CACHE_KEY, core, 20);
  }
  core.settings = clientSettings_(ctx.user.role);
  return core;
}

function buildDashboard_() {
  const d = loadAll_();
  const byItem = unitsByItem_(d.units);
  const itemById = mapBy_(d.items, 'item_id');
  const views = d.items.filter(function (it) { return it.aktif; }).map(function (it) {
    return itemView_(it, byItem[it.item_id], d.settings, d.today);
  });
  views.sort(function (a, b) { return a.kod.localeCompare(b.kod); });
  const alerts = computeAlerts_(d);
  const openLoans = d.loans.filter(function (l) { return l.status === 'TERBUKA'; });

  const kategoriMap = {};
  views.forEach(function (v) { kategoriMap[v.kategori] = (kategoriMap[v.kategori] || 0) + 1; });
  const kategori = Object.keys(kategoriMap).map(function (k) { return { kategori: k, bilangan: kategoriMap[k] }; });
  kategori.sort(function (a, b) { return b.bilangan - a.bilangan || a.kategori.localeCompare(b.kategori); });

  const unitStatus = { ok: 0, hampir: 0, luput: 0, tiada_tarikh: 0, rosak: 0 };
  d.units.forEach(function (u) {
    const it = itemById[u.item_id];
    if (!it || !it.aktif || u.status === 'LUPUS') return;
    const b = unitBucket_(u, dateState_(u.tarikh_luput, d.today, d.settings.hari_amaran), dateState_(u.tarikh_servis, d.today, d.settings.hari_amaran));
    if (unitStatus[b] !== undefined) unitStatus[b]++;
  });

  return {
    kpi: {
      jenis_aktif: views.length,
      jumlah_kuantiti: views.reduce(function (n, v) { return n + v.qty_jumlah; }, 0),
      dipinjam: views.reduce(function (n, v) { return n + v.qty_dipinjam; }, 0),
      pinjaman_terbuka: openLoans.length,
      amaran: alerts.length,
      amaran_bahaya: alerts.filter(function (a) { return a.tahap === 'bahaya'; }).length
    },
    carta: {
      stok: views.map(function (v) {
        return {
          item_id: v.item_id, kod: v.kod, nama: v.nama, jenis: v.jenis, ukuran: v.ukuran, qty_jumlah: v.qty_jumlah,
          tersedia: v.tersedia,
          dipinjam: v.jenis === 'UNIT' ? 0 : v.qty_dipinjam,
          rosak: v.jenis === 'UNIT' ? v.unit_rosak : 0
        };
      }),
      kategori: kategori,
      bulanan: monthlyMoves_(readTable_('Transactions'), d.today, 6),
      unit_status: unitStatus
    },
    amaran: alerts,
    items: views,
    hari_ini: d.today,
    dijana: new Date().toISOString()
  };
}

/** Stok masuk vs keluar 6 bulan (MASUK dan KELUAR sahaja, BSD). */
function monthlyMoves_(trx, today, months) {
  const p = today.split('-');
  let y = +p[0];
  let m = +p[1];
  const keys = [];
  for (let i = 0; i < months; i++) {
    keys.unshift(y + '-' + pad2_(m));
    m--;
    if (m === 0) { m = 12; y--; }
  }
  const acc = {};
  keys.forEach(function (k) { acc[k] = { bulan: k, masuk: 0, keluar: 0 }; });
  trx.forEach(function (t) {
    if (t.jenis !== 'MASUK' && t.jenis !== 'KELUAR') return;
    if (!t.masa) return;
    const k = Utilities.formatDate(new Date(t.masa), TZ, 'yyyy-MM');
    if (!acc[k]) return;
    if (t.jenis === 'MASUK') acc[k].masuk += t.qty; else acc[k].keluar += t.qty;
  });
  return keys.map(function (k) { return acc[k]; });
}

// ---------------------------------------------------------------------------
// Barang (F-03, F-04)
// ---------------------------------------------------------------------------

function findItem_(data) {
  const items = readTable_('Items');
  let it = null;
  if (data.item_id) it = findBy_(items, 'item_id', String(data.item_id));
  if (!it && data.kod) {
    const kod = String(data.kod).trim().toUpperCase();
    it = items.filter(function (x) { return x.kod.toUpperCase() === kod; })[0] || null;
  }
  if (!it) throw apiError_('NOT_FOUND', 'Barang tidak dijumpai.');
  return it;
}

function listItems_(data, ctx) {
  const s = getSettings_();
  const today = todayStr_();
  const byItem = unitsByItem_(readTable_('Units'));
  const semua = ctx.user.role === ROLE_ADMIN && data.semua === true;
  const items = readTable_('Items').filter(function (it) { return semua || it.aktif; }).map(function (it) {
    return itemView_(it, byItem[it.item_id], s, today);
  });
  items.sort(function (a, b) { return a.kod.localeCompare(b.kod); });
  return { items: items, kategori: s.kategori };
}

function getItem_(data, ctx) {
  const it = findItem_(data);
  const s = getSettings_();
  const today = todayStr_();
  const names = userNameMap_();
  const units = readTable_('Units').filter(function (u) { return u.item_id === it.item_id; });
  const unitMap = mapBy_(units, 'unit_id');
  const loans = readTable_('Loans').filter(function (l) { return l.item_id === it.item_id && l.status === 'TERBUKA'; });
  loans.sort(function (a, b) { return a.tarikh_jangka_pulang.localeCompare(b.tarikh_jangka_pulang); });
  const trx = readTable_('Transactions').filter(function (t) { return t.item_id === it.item_id; }).slice(-20).reverse();
  const itemMap = {};
  itemMap[it.item_id] = it;
  return {
    item: itemView_(it, units, s, today),
    units: it.jenis === 'UNIT' ? units.map(function (u) { return unitView_(u, it, s, today); }).sort(compareUnitCode_) : [],
    pinjaman: loans.map(function (l) { return loanView_(l, it, ctx.user, today, names); }),
    transaksi: trx.map(function (t) { return trxView_(t, itemMap, unitMap, names); })
  };
}

function nextItemCode_(items) {
  let max = 0;
  items.forEach(function (it) {
    const m = String(it.kod).match(/^BRG-(\d+)$/i);
    if (m) max = Math.max(max, +m[1]);
  });
  return 'BRG-' + pad3_(max + 1);
}

function cleanPrefix_(v) {
  const s = String(v || '').trim().toUpperCase();
  if (!s) return '';
  if (!/^[A-Z][A-Z0-9]{1,4}$/.test(s)) throw apiError_('BAD_REQUEST', 'Prefix kod unit 2 hingga 5 huruf/nombor, bermula dengan huruf (contoh FE).');
  return s;
}

function prefixOf_(kodUnit) {
  return String(kodUnit).replace(/-\d+$/, '');
}

/** Prefix kod unit: ikut unit sedia ada barang ini, atau pilihan admin, atau huruf awal nama (Fire Extinguisher = FE). */
function unitPrefix_(it, units, requested) {
  const own = units.filter(function (u) { return u.item_id === it.item_id && u.kod_unit; });
  if (own.length) return prefixOf_(own[0].kod_unit);
  const usedByOthers = {};
  units.forEach(function (u) { if (u.item_id !== it.item_id) usedByOthers[prefixOf_(u.kod_unit)] = true; });
  if (requested) {
    if (usedByOthers[requested]) throw apiError_('BAD_REQUEST', 'Prefix ' + requested + ' sudah digunakan oleh barang lain.');
    return requested;
  }
  const words = String(it.nama).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return w && /^[A-Z]/.test(w); });
  let base = words.length >= 2 ? words[0].charAt(0) + words[1].charAt(0) : (words[0] || 'UN').slice(0, 2);
  if (base.length < 2) base = (base + 'U').slice(0, 2);
  let cand = base;
  let n = 2;
  while (usedByOthers[cand]) cand = base + (n++);
  return cand;
}

function nextUnitNumbers_(prefix, units, count) {
  let max = 0;
  units.forEach(function (u) {
    if (prefixOf_(u.kod_unit) === prefix) {
      const m = String(u.kod_unit).match(/-(\d+)$/);
      if (m) max = Math.max(max, +m[1]);
    }
  });
  const out = [];
  for (let i = 1; i <= count; i++) out.push(max + i);
  return out;
}

function compareUnitCode_(a, b) {
  const pa = prefixOf_(a.kod_unit);
  const pb = prefixOf_(b.kod_unit);
  if (pa !== pb) return pa.localeCompare(pb);
  const na = +(String(a.kod_unit).match(/-(\d+)$/) || [0, 0])[1];
  const nb = +(String(b.kod_unit).match(/-(\d+)$/) || [0, 0])[1];
  return na - nb;
}

function makeUnits_(it, prefix, numbers, fields, me, now) {
  return numbers.map(function (n) {
    return {
      unit_id: newUuid_(), item_id: it.item_id, kod_unit: prefix + '-' + pad3_(n),
      no_siri: fields.no_siri || '', lokasi: fields.lokasi || '', tarikh_luput: fields.tarikh_luput || '',
      tarikh_servis: fields.tarikh_servis || '', status: fields.status || 'AKTIF', nota: fields.nota || '',
      updated_at: now, updated_by: me
    };
  });
}

function trxRow_(ctx, it, now, o) {
  return {
    trx_id: newUuid_(), request_id: ctx.requestId, masa: now, item_id: it.item_id,
    unit_id: o.unit_id || '', loan_id: o.loan_id || '', jenis: o.jenis, qty: o.qty,
    baki_jumlah: o.baki_jumlah, sebab: o.sebab, nota: o.nota || '', user_id: ctx.user.user_id
  };
}

function saveItem_(data, ctx) {
  const s = getSettings_();
  const today = todayStr_();
  const now = new Date();
  const me = ctx.user.user_id;
  const items = readTable_('Items');
  const isNew = !data.item_id;

  const nama = text_(data.nama, 'Nama barang', { required: true, max: 120 });
  const kategori = text_(data.kategori, 'Kategori', { required: true, max: 40 });
  if (s.kategori.indexOf(kategori) < 0) throw apiError_('BAD_REQUEST', 'Kategori tiada dalam senarai tetapan.');
  const jenis = oneOf_(data.jenis, 'Jenis', ENUM.jenisItem);
  const ukuran = text_(data.ukuran || 'unit', 'Ukuran', { required: true, max: 20 });
  const minStok = int_(data.min_stok === undefined || data.min_stok === '' ? 0 : data.min_stok, 'Minimum stok', 0, QTY_MAX);
  const kalibrasi = date_(data.tarikh_kalibrasi, 'Tarikh kalibrasi', false);
  const lokasiRak = text_(data.lokasi_rak, 'Lokasi rak', { max: 60 });
  const nota = text_(data.nota, 'Nota', { max: 500, multiline: true });
  const prefixReq = cleanPrefix_(data.prefix_unit);

  const sameName = items.filter(function (i) {
    return i.nama.trim().toLowerCase() === nama.toLowerCase() && i.item_id !== String(data.item_id || '');
  });
  if (sameName.length && data.sahkan_nama_sama !== true) {
    throw apiError_('DUPLICATE_NAME', 'Barang bernama "' + nama + '" sudah wujud (' + sameName.map(function (i) { return i.kod; }).join(', ') + '). Teruskan juga?', { kod: sameName.map(function (i) { return i.kod; }) });
  }

  if (isNew) {
    const qtyAwal = int_(data.qty_awal === undefined || data.qty_awal === '' ? 0 : data.qty_awal, 'Kuantiti awal', 0, jenis === 'UNIT' ? 500 : QTY_MAX);
    const it = {
      item_id: newUuid_(), kod: nextItemCode_(items), nama: nama, kategori: kategori, jenis: jenis, ukuran: ukuran,
      qty_jumlah: qtyAwal, qty_dipinjam: 0, min_stok: minStok, tarikh_kalibrasi: kalibrasi, lokasi_rak: lokasiRak,
      nota: nota, aktif: true, created_at: now, created_by: me, updated_at: now
    };
    appendRows_('Items', [it]);
    let newUnits = [];
    if (jenis === 'UNIT' && qtyAwal > 0) {
      const units = readTable_('Units');
      const prefix = unitPrefix_(it, units, prefixReq);
      newUnits = makeUnits_(it, prefix, nextUnitNumbers_(prefix, units, qtyAwal), { lokasi: lokasiRak }, me, now);
      appendRows_('Units', newUnits);
    }
    if (qtyAwal > 0) {
      appendRows_('Transactions', [trxRow_(ctx, it, now, {
        jenis: 'BAKI_AWAL', qty: qtyAwal, baki_jumlah: qtyAwal, sebab: 'Barang baharu',
        nota: newUnits.length ? 'Unit dijana: ' + newUnits[0].kod_unit + ' hingga ' + newUnits[newUnits.length - 1].kod_unit : ''
      })]);
    }
    audit_(me, 'ITEM_CREATE', it.kod, nama + ' (' + jenis + ', kuantiti awal ' + qtyAwal + ')');
    const view = itemView_(it, newUnits, s, today);
    view.created_at = isoStr_(now);
    view.updated_at = isoStr_(now);
    return { item: view, unit_dijana: newUnits.length };
  }

  const it = findBy_(items, 'item_id', String(data.item_id));
  if (!it) throw apiError_('NOT_FOUND', 'Barang tidak dijumpai.');
  const changes = {};
  if (nama !== it.nama) changes.nama = nama;
  if (kategori !== it.kategori) changes.kategori = kategori;
  if (ukuran !== it.ukuran) changes.ukuran = ukuran;
  if (minStok !== it.min_stok) changes.min_stok = minStok;
  if (kalibrasi !== it.tarikh_kalibrasi) changes.tarikh_kalibrasi = kalibrasi;
  if (lokasiRak !== it.lokasi_rak) changes.lokasi_rak = lokasiRak;
  if (nota !== it.nota) changes.nota = nota;

  let units = readTable_('Units');
  let newUnits = [];
  if (jenis !== it.jenis) {
    const open = readTable_('Loans').some(function (l) { return l.item_id === it.item_id && l.status === 'TERBUKA'; });
    if (open) throw apiError_('CONFLICT', 'Jenis tidak boleh ditukar selagi ada pinjaman terbuka.');
    if (it.jenis === 'UNIT') {
      const live = units.filter(function (u) { return u.item_id === it.item_id && u.status !== 'LUPUS'; });
      if (live.length) throw apiError_('CONFLICT', 'Barang jenis UNIT yang masih ada unit aktif atau rosak tidak boleh ditukar jenis. Lupuskan unit dahulu.');
    }
    if (jenis === 'UNIT' && it.qty_jumlah > 0) {
      if (it.qty_jumlah > 500) throw apiError_('BAD_REQUEST', 'Terlalu banyak kuantiti untuk ditukar kepada unit (maksimum 500).');
      const prefix = unitPrefix_(it, units, prefixReq);
      newUnits = makeUnits_(it, prefix, nextUnitNumbers_(prefix, units, it.qty_jumlah), { lokasi: lokasiRak }, me, now);
      appendRows_('Units', newUnits);
      units = units.concat(newUnits);
    }
    changes.jenis = jenis;
    if (jenis === 'UNIT') changes.qty_dipinjam = 0;
  }
  if (!Object.keys(changes).length) {
    return { item: itemView_(it, units.filter(function (u) { return u.item_id === it.item_id; }), s, today), tiada_perubahan: true };
  }
  changes.updated_at = now;
  updateRow_('Items', it._row, changes);
  if (newUnits.length) {
    appendRows_('Transactions', [trxRow_(ctx, it, now, {
      jenis: 'UNIT_UBAH', qty: newUnits.length, baki_jumlah: it.qty_jumlah, sebab: 'Tukar jenis kepada UNIT',
      nota: 'Unit dijana: ' + newUnits[0].kod_unit + ' hingga ' + newUnits[newUnits.length - 1].kod_unit
    })]);
  }
  audit_(me, 'ITEM_EDIT', it.kod, describeChanges_(it, changes));
  const merged = Object.assign({}, it, changes);
  merged.updated_at = isoStr_(now);
  return { item: itemView_(merged, units.filter(function (u) { return u.item_id === it.item_id; }), s, today), unit_dijana: newUnits.length };
}

function deactivateItem_(data, ctx) {
  const it = findItem_(data);
  const aktif = data.aktif === true;
  const s = getSettings_();
  const units = readTable_('Units').filter(function (u) { return u.item_id === it.item_id; });
  if (!!it.aktif === aktif) return { item: itemView_(it, units, s, todayStr_()), tiada_perubahan: true };
  if (!aktif) {
    const open = readTable_('Loans').some(function (l) { return l.item_id === it.item_id && l.status === 'TERBUKA'; });
    if (open) throw apiError_('CONFLICT', 'Barang ini masih ada pinjaman terbuka. Selesaikan pemulangan dahulu.');
  }
  const now = new Date();
  updateRow_('Items', it._row, { aktif: aktif, updated_at: now });
  audit_(ctx.user.user_id, aktif ? 'ITEM_ACTIVATE' : 'ITEM_DEACTIVATE', it.kod, it.nama);
  const merged = Object.assign({}, it, { aktif: aktif, updated_at: isoStr_(now) });
  return { item: itemView_(merged, units, s, todayStr_()) };
}

// ---------------------------------------------------------------------------
// Stok masuk/keluar (F-05)
// ---------------------------------------------------------------------------

function stockMove_(data, ctx) {
  const it = findItem_(data);
  if (!it.aktif) throw apiError_('CONFLICT', 'Barang ini tidak aktif.');
  if (it.jenis === 'UNIT') throw apiError_('BAD_REQUEST', 'Barang jenis UNIT diurus di skrin Unit (tambah unit atau tukar status).');
  const arah = oneOf_(data.arah, 'Arah', ['MASUK', 'KELUAR']);
  const qty = int_(data.qty, 'Kuantiti', 1, QTY_MAX);
  const isAdmin = ctx.user.role === ROLE_ADMIN;
  const sebab = text_(data.sebab, 'Sebab', { required: true, max: 40 });
  const biasa = arah === 'MASUK' ? SEBAB.MASUK : SEBAB.KELUAR;
  const adminSahaja = arah === 'MASUK' ? SEBAB.ADMIN_MASUK : SEBAB.ADMIN_KELUAR;
  if (adminSahaja.indexOf(sebab) >= 0) {
    if (!isAdmin) throw apiError_('FORBIDDEN', 'Sebab "' + sebab + '" untuk admin sahaja.');
  } else if (biasa.indexOf(sebab) < 0) {
    throw apiError_('BAD_REQUEST', 'Sebab tidak sah.');
  }
  const nota = text_(data.nota, 'Nota', { max: 500, multiline: true });
  if (sebab === 'Lain-lain' && !nota) throw apiError_('BAD_REQUEST', 'Sila tulis nota untuk sebab Lain-lain.');

  const tersedia = it.qty_jumlah - it.qty_dipinjam;
  const jenis = sebab === 'Pelarasan' ? 'PELARASAN' : arah;
  const delta = arah === 'MASUK' ? qty : -qty;
  if (delta < 0 && qty > tersedia) {
    throw apiError_('INSUFFICIENT', 'Baki tersedia tidak cukup. Tersedia: ' + tersedia + ' ' + it.ukuran + '.', { tersedia: tersedia });
  }
  if (it.qty_jumlah + delta > 1000000) throw apiError_('BAD_REQUEST', 'Jumlah stok melebihi had sistem.');
  const baki = it.qty_jumlah + delta;
  const now = new Date();
  updateRow_('Items', it._row, { qty_jumlah: baki, updated_at: now });
  const trx = trxRow_(ctx, it, now, {
    jenis: jenis, qty: jenis === 'PELARASAN' ? delta : qty, baki_jumlah: baki, sebab: sebab, nota: nota
  });
  appendRows_('Transactions', [trx]);
  if (sebab === 'Lupus' || sebab === 'Pelarasan') {
    audit_(ctx.user.user_id, sebab === 'Lupus' ? 'STOK_LUPUS' : 'STOK_PELARASAN', it.kod, (delta > 0 ? '+' : '') + delta + ' ' + it.ukuran + ', baki ' + baki + (nota ? '. ' + nota : ''));
  }
  const merged = Object.assign({}, it, { qty_jumlah: baki, updated_at: isoStr_(now) });
  return {
    item: itemView_(merged, [], getSettings_(), todayStr_()),
    trx: { jenis: jenis, qty: trx.qty, baki_jumlah: baki, sebab: sebab }
  };
}

// ---------------------------------------------------------------------------
// Pinjam dan pulang (F-06)
// ---------------------------------------------------------------------------

function canReturn_(l, user) {
  return user.role === ROLE_ADMIN || l.created_by === user.user_id || (!!l.peminjam_user_id && l.peminjam_user_id === user.user_id);
}

function loanView_(l, it, user, today, names) {
  const baki = l.qty - l.qty_baik - l.qty_rosak - l.qty_hilang;
  const lewat = l.status === 'TERBUKA' && l.tarikh_jangka_pulang ? Math.max(0, daysBetween_(l.tarikh_jangka_pulang, today)) : 0;
  return {
    loan_id: l.loan_id, item_id: l.item_id, kod: it ? it.kod : '', nama_barang: it ? it.nama : '(barang tiada)',
    ukuran: it ? it.ukuran : '', qty: l.qty, qty_baik: l.qty_baik, qty_rosak: l.qty_rosak, qty_hilang: l.qty_hilang,
    baki: baki, peminjam_nama: l.peminjam_nama, peminjam_user_id: l.peminjam_user_id,
    tarikh_pinjam: l.tarikh_pinjam, tarikh_jangka_pulang: l.tarikh_jangka_pulang, tarikh_selesai: l.tarikh_selesai,
    tujuan: l.tujuan, status: l.status, created_by: l.created_by, created_by_nama: names[l.created_by] || l.created_by,
    lewat_hari: lewat, boleh_pulang: l.status === 'TERBUKA' && canReturn_(l, user)
  };
}

function createLoan_(data, ctx) {
  const it = findItem_(data);
  if (!it.aktif) throw apiError_('CONFLICT', 'Barang ini tidak aktif.');
  if (it.jenis !== 'PINJAM') throw apiError_('BAD_REQUEST', 'Hanya barang jenis PINJAM boleh dipinjam.');
  const qty = int_(data.qty, 'Kuantiti', 1, QTY_MAX);
  const tersedia = it.qty_jumlah - it.qty_dipinjam;
  if (qty > tersedia) {
    throw apiError_('INSUFFICIENT', 'Baki tersedia tidak cukup. Tersedia: ' + tersedia + ' ' + it.ukuran + '.', { tersedia: tersedia });
  }
  const diriSendiri = data.diri_sendiri === true;
  const peminjam = diriSendiri ? ctx.user.nama : text_(data.peminjam_nama, 'Nama peminjam', { required: true, max: 80 });
  const today = todayStr_();
  const jangka = date_(data.tarikh_jangka_pulang, 'Tarikh jangka pulang', true);
  if (jangka < today) throw apiError_('BAD_REQUEST', 'Tarikh jangka pulang tidak boleh sebelum hari ini.');
  if (daysBetween_(today, jangka) > 366) throw apiError_('BAD_REQUEST', 'Tarikh jangka pulang terlalu jauh (maksimum setahun).');
  const tujuan = text_(data.tujuan, 'Tujuan', { max: 200 });
  const now = new Date();
  const loan = {
    loan_id: newUuid_(), item_id: it.item_id, qty: qty, qty_baik: 0, qty_rosak: 0, qty_hilang: 0,
    peminjam_nama: peminjam, peminjam_user_id: diriSendiri ? ctx.user.user_id : '',
    tarikh_pinjam: now, tarikh_jangka_pulang: jangka, tarikh_selesai: '', tujuan: tujuan,
    status: 'TERBUKA', created_by: ctx.user.user_id
  };
  appendRows_('Loans', [loan]);
  updateRow_('Items', it._row, { qty_dipinjam: it.qty_dipinjam + qty, updated_at: now });
  appendRows_('Transactions', [trxRow_(ctx, it, now, {
    loan_id: loan.loan_id, jenis: 'PINJAM', qty: qty, baki_jumlah: it.qty_jumlah,
    sebab: 'Pinjam: ' + peminjam, nota: tujuan
  })]);
  const merged = Object.assign({}, it, { qty_dipinjam: it.qty_dipinjam + qty, updated_at: isoStr_(now) });
  const names = {};
  names[ctx.user.user_id] = ctx.user.nama;
  const lv = loanView_(Object.assign({}, loan, { tarikh_pinjam: isoStr_(now) }), it, ctx.user, today, names);
  return { loan: lv, item: itemView_(merged, [], getSettings_(), today) };
}

function returnLoan_(data, ctx) {
  const loanId = text_(data.loan_id, 'Pinjaman', { required: true, max: 64 });
  const l = findBy_(readTable_('Loans'), 'loan_id', loanId);
  if (!l) throw apiError_('NOT_FOUND', 'Rekod pinjaman tidak dijumpai.');
  if (l.status !== 'TERBUKA') throw apiError_('CONFLICT', 'Pinjaman ini sudah selesai.');
  if (!canReturn_(l, ctx.user)) {
    throw apiError_('FORBIDDEN', 'Anda hanya boleh memulangkan pinjaman yang anda rekod atau pinjam sendiri.');
  }
  const baik = int_(data.qty_baik === undefined || data.qty_baik === '' ? 0 : data.qty_baik, 'Kuantiti baik', 0, QTY_MAX);
  const rosak = int_(data.qty_rosak === undefined || data.qty_rosak === '' ? 0 : data.qty_rosak, 'Kuantiti rosak', 0, QTY_MAX);
  const hilang = int_(data.qty_hilang === undefined || data.qty_hilang === '' ? 0 : data.qty_hilang, 'Kuantiti hilang', 0, QTY_MAX);
  const jumlah = baik + rosak + hilang;
  const baki = l.qty - l.qty_baik - l.qty_rosak - l.qty_hilang;
  if (jumlah < 1) throw apiError_('BAD_REQUEST', 'Isi sekurang-kurangnya satu kuantiti dipulangkan.');
  if (jumlah > baki) throw apiError_('BAD_REQUEST', 'Jumlah dipulangkan (' + jumlah + ') melebihi baki pinjaman (' + baki + ').');
  const it = findBy_(readTable_('Items'), 'item_id', l.item_id);
  if (!it) throw apiError_('NOT_FOUND', 'Barang untuk pinjaman ini tidak dijumpai.');
  const nota = text_(data.nota, 'Nota', { max: 500, multiline: true });
  const now = new Date();
  const selesai = jumlah === baki;

  updateRow_('Loans', l._row, {
    qty_baik: l.qty_baik + baik, qty_rosak: l.qty_rosak + rosak, qty_hilang: l.qty_hilang + hilang,
    status: selesai ? 'SELESAI' : 'TERBUKA', tarikh_selesai: selesai ? now : ''
  });
  let total = it.qty_jumlah;
  const rows = [trxRow_(ctx, it, now, {
    loan_id: l.loan_id, jenis: 'PULANG', qty: jumlah, baki_jumlah: total,
    sebab: 'Pulang: baik ' + baik + ', rosak ' + rosak + ', hilang ' + hilang, nota: nota
  })];
  if (rosak > 0) {
    total -= rosak;
    rows.push(trxRow_(ctx, it, now, { loan_id: l.loan_id, jenis: 'KELUAR', qty: rosak, baki_jumlah: total, sebab: 'Rosak', nota: 'Rosak semasa pinjaman (' + l.peminjam_nama + ')' }));
  }
  if (hilang > 0) {
    total -= hilang;
    rows.push(trxRow_(ctx, it, now, { loan_id: l.loan_id, jenis: 'KELUAR', qty: hilang, baki_jumlah: total, sebab: 'Hilang', nota: 'Hilang semasa pinjaman (' + l.peminjam_nama + ')' }));
  }
  const dipinjam = Math.max(0, it.qty_dipinjam - jumlah);
  updateRow_('Items', it._row, { qty_dipinjam: dipinjam, qty_jumlah: Math.max(0, total), updated_at: now });
  appendRows_('Transactions', rows);

  const names = userNameMap_();
  const today = todayStr_();
  const loanAfter = Object.assign({}, l, {
    qty_baik: l.qty_baik + baik, qty_rosak: l.qty_rosak + rosak, qty_hilang: l.qty_hilang + hilang,
    status: selesai ? 'SELESAI' : 'TERBUKA', tarikh_selesai: selesai ? isoStr_(now) : ''
  });
  const itemAfter = Object.assign({}, it, { qty_dipinjam: dipinjam, qty_jumlah: Math.max(0, total), updated_at: isoStr_(now) });
  return {
    loan: loanView_(loanAfter, itemAfter, ctx.user, today, names),
    item: itemView_(itemAfter, [], getSettings_(), today),
    selesai: selesai
  };
}

function listLoans_(data, ctx) {
  const status = data.status === 'SELESAI' || data.status === 'SEMUA' ? data.status : 'TERBUKA';
  const itemMap = mapBy_(readTable_('Items'), 'item_id');
  const names = userNameMap_();
  const today = todayStr_();
  const me = ctx.user.user_id;
  let loans = readTable_('Loans').filter(function (l) { return status === 'SEMUA' || l.status === status; });
  if (data.item_id) loans = loans.filter(function (l) { return l.item_id === String(data.item_id); });
  if (data.saya === true) loans = loans.filter(function (l) { return l.created_by === me || l.peminjam_user_id === me; });
  loans.sort(function (a, b) {
    if (a.status !== b.status) return a.status === 'TERBUKA' ? -1 : 1;
    if (a.status === 'TERBUKA') return a.tarikh_jangka_pulang.localeCompare(b.tarikh_jangka_pulang);
    return String(b.tarikh_selesai).localeCompare(String(a.tarikh_selesai));
  });
  return { pinjaman: loans.slice(0, 300).map(function (l) { return loanView_(l, itemMap[l.item_id], ctx.user, today, names); }) };
}

// ---------------------------------------------------------------------------
// Unit berdaftar (F-07)
// ---------------------------------------------------------------------------

function listUnits_(data) {
  const s = getSettings_();
  const today = todayStr_();
  const items = readTable_('Items');
  const itemMap = mapBy_(items, 'item_id');
  let units = readTable_('Units');
  if (data.item_id) units = units.filter(function (u) { return u.item_id === String(data.item_id); });
  const status = String(data.status || '');
  if (status === 'LUPUS') units = units.filter(function (u) { return u.status === 'LUPUS'; });
  else if (status === 'SEMUA') units = units.slice();
  else units = units.filter(function (u) { return u.status !== 'LUPUS'; });
  const views = units.map(function (u) { return unitView_(u, itemMap[u.item_id], s, today); });
  views.sort(compareUnitCode_);
  return {
    units: views,
    barang_unit: items.filter(function (i) { return i.jenis === 'UNIT' && i.aktif; }).map(function (i) {
      return { item_id: i.item_id, kod: i.kod, nama: i.nama };
    }).sort(function (a, b) { return a.kod.localeCompare(b.kod); })
  };
}

/** Kira semula qty_jumlah barang UNIT: unit AKTIF + ROSAK. */
function recountUnitItem_(it, units, now) {
  const total = units.filter(function (u) { return u.item_id === it.item_id && (u.status === 'AKTIF' || u.status === 'ROSAK'); }).length;
  if (total !== it.qty_jumlah || it.qty_dipinjam !== 0) {
    updateRow_('Items', it._row, { qty_jumlah: total, qty_dipinjam: 0, updated_at: now });
  }
  return total;
}

function saveUnit_(data, ctx) {
  const s = getSettings_();
  const today = todayStr_();
  const now = new Date();
  const me = ctx.user.user_id;
  const items = readTable_('Items');
  const units = readTable_('Units');
  const fields = {
    no_siri: text_(data.no_siri, 'No. siri', { max: 60 }),
    lokasi: text_(data.lokasi, 'Lokasi', { max: 80 }),
    tarikh_luput: date_(data.tarikh_luput, 'Tarikh luput', false),
    tarikh_servis: date_(data.tarikh_servis, 'Tarikh servis', false),
    nota: text_(data.nota, 'Nota', { max: 500, multiline: true })
  };
  const status = oneOf_(data.status || 'AKTIF', 'Status', ENUM.statusUnit);

  if (!data.unit_id) {
    const it = findBy_(items, 'item_id', String(data.item_id || ''));
    if (!it) throw apiError_('NOT_FOUND', 'Barang tidak dijumpai.');
    if (it.jenis !== 'UNIT') throw apiError_('BAD_REQUEST', 'Unit hanya untuk barang jenis UNIT.');
    if (!it.aktif) throw apiError_('CONFLICT', 'Barang ini tidak aktif.');
    if (status === 'LUPUS') throw apiError_('BAD_REQUEST', 'Unit baharu mesti AKTIF atau ROSAK.');
    const n = int_(data.bilangan === undefined || data.bilangan === '' ? 1 : data.bilangan, 'Bilangan unit', 1, 50);
    if (n > 1 && fields.no_siri) throw apiError_('BAD_REQUEST', 'No. siri hanya boleh diisi bila tambah satu unit.');
    const prefix = unitPrefix_(it, units, null);
    fields.status = status;
    const newUnits = makeUnits_(it, prefix, nextUnitNumbers_(prefix, units, n), fields, me, now);
    appendRows_('Units', newUnits);
    const total = recountUnitItem_(it, units.concat(newUnits), now);
    appendRows_('Transactions', [trxRow_(ctx, it, now, {
      unit_id: n === 1 ? newUnits[0].unit_id : '', jenis: 'UNIT_UBAH', qty: n, baki_jumlah: total,
      sebab: 'Tambah unit', nota: n === 1 ? newUnits[0].kod_unit : newUnits[0].kod_unit + ' hingga ' + newUnits[n - 1].kod_unit
    })]);
    audit_(me, 'UNIT_CREATE', it.kod, n + ' unit: ' + newUnits.map(function (u) { return u.kod_unit; }).join(', '));
    return {
      units: newUnits.map(function (u) { return unitView_(Object.assign({}, u, { updated_at: isoStr_(now) }), it, s, today); }),
      item: itemView_(Object.assign({}, it, { qty_jumlah: total }), units.concat(newUnits).filter(function (u) { return u.item_id === it.item_id; }), s, today)
    };
  }

  const u = findBy_(units, 'unit_id', String(data.unit_id));
  if (!u) throw apiError_('NOT_FOUND', 'Unit tidak dijumpai.');
  const it = findBy_(items, 'item_id', u.item_id);
  if (!it) throw apiError_('NOT_FOUND', 'Barang untuk unit ini tidak dijumpai.');
  const changes = {};
  Object.keys(fields).forEach(function (k) { if (fields[k] !== (u[k] || '')) changes[k] = fields[k]; });
  if (status !== u.status) changes.status = status;
  if (!Object.keys(changes).length) return { unit: unitView_(u, it, s, today), tiada_perubahan: true };
  changes.updated_at = now;
  changes.updated_by = me;
  updateRow_('Units', u._row, changes);
  const merged = Object.assign({}, u, changes);
  const allUnits = units.map(function (x) { return x.unit_id === u.unit_id ? merged : x; });
  let total = it.qty_jumlah;
  if (changes.status) {
    total = recountUnitItem_(it, allUnits, now);
    const sebab = status === 'LUPUS' ? 'Lupus unit' : status === 'ROSAK' ? 'Unit rosak' : (u.status === 'LUPUS' ? 'Unit diaktifkan semula' : 'Unit dibaiki');
    appendRows_('Transactions', [trxRow_(ctx, it, now, {
      unit_id: u.unit_id, jenis: 'UNIT_UBAH', qty: 1, baki_jumlah: total, sebab: sebab,
      nota: u.kod_unit + ': ' + u.status + ' -> ' + status + (fields.nota && fields.nota !== u.nota ? '. ' + fields.nota : '')
    })]);
  }
  audit_(me, 'UNIT_EDIT', u.kod_unit, describeChanges_(u, changes));
  merged.updated_at = isoStr_(now);
  return {
    unit: unitView_(merged, it, s, today),
    item: itemView_(Object.assign({}, it, { qty_jumlah: total }), allUnits.filter(function (x) { return x.item_id === it.item_id; }), s, today)
  };
}

// ---------------------------------------------------------------------------
// Sejarah dan export CSV (F-09)
// ---------------------------------------------------------------------------

function trxView_(t, itemMap, unitMap, names) {
  const it = itemMap[t.item_id];
  const u = t.unit_id ? unitMap[t.unit_id] : null;
  return {
    trx_id: t.trx_id, masa: t.masa, item_id: t.item_id, kod: it ? it.kod : '', nama_barang: it ? it.nama : '(barang tiada)',
    ukuran: it ? it.ukuran : '', unit_id: t.unit_id, kod_unit: u ? u.kod_unit : '', loan_id: t.loan_id,
    jenis: t.jenis, qty: t.qty, baki_jumlah: t.baki_jumlah, sebab: t.sebab, nota: t.nota,
    user_id: t.user_id, user_nama: names[t.user_id] || t.user_id
  };
}

function queryTransactions_(data, limit) {
  const today = todayStr_();
  const hingga = data.hingga ? date_(data.hingga, 'Tarikh hingga', true) : today;
  const dari = data.dari ? date_(data.dari, 'Tarikh dari', true) : addDaysStr_(hingga, -29);
  if (dari > hingga) throw apiError_('BAD_REQUEST', 'Tarikh "dari" mesti sebelum atau sama dengan tarikh "hingga".');
  const itemId = String(data.item_id || '');
  const jenis = data.jenis ? oneOf_(data.jenis, 'Jenis transaksi', ENUM.jenisTrx) : '';
  const start = Utilities.parseDate(dari, TZ, 'yyyy-MM-dd').getTime();
  const end = Utilities.parseDate(addDaysStr_(hingga, 1), TZ, 'yyyy-MM-dd').getTime();
  const rows = readTable_('Transactions').filter(function (t) {
    if (!t.masa) return false;
    const ms = new Date(t.masa).getTime();
    if (ms < start || ms >= end) return false;
    if (itemId && t.item_id !== itemId) return false;
    if (jenis && t.jenis !== jenis) return false;
    return true;
  });
  rows.sort(function (a, b) { return String(b.masa).localeCompare(String(a.masa)); });
  const itemMap = mapBy_(readTable_('Items'), 'item_id');
  const unitMap = mapBy_(readTable_('Units'), 'unit_id');
  const names = userNameMap_();
  return {
    dari: dari, hingga: hingga, jumlah: rows.length, terpotong: rows.length > limit,
    rows: rows.slice(0, limit).map(function (t) { return trxView_(t, itemMap, unitMap, names); })
  };
}

function listTransactions_(data) {
  return queryTransactions_(data, 2000);
}

function csvCell_(v) {
  if (typeof v === 'number') return String(v);
  let s = String(v === null || v === undefined ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function exportCsv_(data) {
  const q = queryTransactions_(data, 50000);
  const lines = [['Tarikh', 'Masa', 'Kod barang', 'Nama barang', 'Kod unit', 'Jenis', 'Kuantiti', 'Baki jumlah', 'Ukuran', 'Sebab', 'Nota', 'Direkod oleh']
    .map(csvCell_).join(',')];
  q.rows.slice().reverse().forEach(function (r) {
    const d = new Date(r.masa);
    lines.push([
      Utilities.formatDate(d, TZ, 'dd/MM/yyyy'), Utilities.formatDate(d, TZ, 'HH:mm'), r.kod, r.nama_barang, r.kod_unit,
      r.jenis, r.qty, r.baki_jumlah, r.ukuran, r.sebab, r.nota, r.user_nama
    ].map(csvCell_).join(','));
  });
  return {
    nama_fail: 'sejarah-transaksi_' + q.dari + '_hingga_' + q.hingga + '.csv',
    csv: lines.join('\r\n'),
    bilangan: q.rows.length,
    terpotong: q.terpotong
  };
}

// ---------------------------------------------------------------------------
// Label QR (F-11, add-on)
// ---------------------------------------------------------------------------

function getQrData_(data) {
  if (!ADDON_QR) throw apiError_('FORBIDDEN', 'Ciri label QR (add-on) belum diaktifkan.');
  const it = findItem_(data);
  const units = it.jenis === 'UNIT'
    ? readTable_('Units').filter(function (u) { return u.item_id === it.item_id && u.status !== 'LUPUS'; }).sort(compareUnitCode_)
      .map(function (u) { return { kod_unit: u.kod_unit, no_siri: u.no_siri }; })
    : [];
  return { item: { kod: it.kod, nama: it.nama, jenis: it.jenis }, units: units };
}

// ---------------------------------------------------------------------------
// Tugas berjadual (trigger dicipta oleh setupSystem)
// ---------------------------------------------------------------------------

/** Setiap hari sekitar 8 pagi: buang sesi tamat, emel ringkasan amaran kepada admin (jika ada amaran). */
function dailyJob() {
  resetMemo_();
  const removed = withLock_(function () {
    const now = Date.now();
    return deleteSessions_(function (r) { return !(new Date(r.expires_at).getTime() > now); });
  });
  if (removed) console.log('Sesi tamat dibuang: ' + removed);

  resetMemo_();
  const s = getSettings_();
  if (!s.email_alert_aktif) return;
  const d = loadAll_();
  const alerts = computeAlerts_(d);
  if (!alerts.length) return;
  const to = readTable_('Users').filter(function (u) { return u.aktif && u.role === ROLE_ADMIN && u.email; }).map(function (u) { return u.email; });
  if (!to.length) return;
  if (MailApp.getRemainingDailyQuota() < to.length) {
    console.warn('Kuota email harian tidak cukup; email amaran tidak dihantar.');
    return;
  }
  MailApp.sendEmail({
    to: to.join(','),
    subject: '[' + APP_NAME + '] ' + alerts.length + ' amaran - ' + dmy_(d.today),
    body: alertsText_(alerts, s, d.today),
    htmlBody: alertsHtml_(alerts, s, d.today),
    name: APP_NAME
  });
  withLock_(function () {
    audit_('sistem', 'EMAIL_AMARAN', '', alerts.length + ' amaran dihantar kepada ' + to.length + ' admin');
  });
}

const ALERT_GROUPS_ = [
  ['STOK_RENDAH', 'Stok rendah'],
  ['LUPUT', 'Luput / hampir luput'],
  ['SERVIS', 'Servis / pemeriksaan'],
  ['KALIBRASI', 'Kalibrasi'],
  ['LEWAT_PULANG', 'Lewat pulang']
];

function alertsText_(alerts, s, today) {
  const lines = [s.nama_organisasi + ' - ringkasan amaran ' + dmy_(today), ''];
  ALERT_GROUPS_.forEach(function (g) {
    const list = alerts.filter(function (a) { return a.jenis === g[0]; });
    if (!list.length) return;
    lines.push(g[1] + ' (' + list.length + ')');
    list.forEach(function (a) { lines.push('  - ' + a.kod + ' ' + a.nama + ': ' + a.butiran); });
    lines.push('');
  });
  lines.push('Email ini dihantar automatik oleh ' + APP_NAME + '. Tutup di Pengguna & Tetapan jika tidak diperlukan.');
  return lines.join('\n');
}

function esc_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function alertsHtml_(alerts, s, today) {
  let html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#14232B">' +
    '<h2 style="font-size:18px;margin:0 0 4px">' + esc_(s.nama_organisasi) + ': ' + alerts.length + ' amaran</h2>' +
    '<p style="margin:0 0 16px;color:#52646D">' + esc_(dmy_(today)) + '</p>';
  ALERT_GROUPS_.forEach(function (g) {
    const list = alerts.filter(function (a) { return a.jenis === g[0]; });
    if (!list.length) return;
    html += '<h3 style="font-size:15px;margin:16px 0 6px">' + esc_(g[1]) + ' (' + list.length + ')</h3>' +
      '<table style="border-collapse:collapse;width:100%">';
    list.forEach(function (a) {
      const colour = a.tahap === 'bahaya' ? '#B91C1C' : '#B45309';
      html += '<tr><td style="padding:6px 8px;border-bottom:1px solid #E2E8EA;white-space:nowrap"><b>' + esc_(a.kod) + '</b></td>' +
        '<td style="padding:6px 8px;border-bottom:1px solid #E2E8EA">' + esc_(a.nama) + '</td>' +
        '<td style="padding:6px 8px;border-bottom:1px solid #E2E8EA;color:' + colour + '">' + esc_(a.tajuk) + ': ' + esc_(a.butiran) + '</td></tr>';
    });
    html += '</table>';
  });
  html += '<p style="margin-top:20px;color:#52646D;font-size:12px">Email automatik daripada ' + esc_(APP_NAME) +
    '. Boleh dimatikan di Pengguna &amp; Tetapan.</p></div>';
  return html;
}

/** Setiap minggu: salin semua tab ke spreadsheet baharu dalam folder backup, simpan 8 salinan terakhir. */
function weeklyBackup() {
  resetMemo_();
  const folder = backupFolder_();
  const src = ss_();
  let name = 'backup-' + todayStr_();
  if (folder.getFilesByName(name).hasNext()) name += '-' + Utilities.formatDate(new Date(), TZ, 'HHmm');
  const copy = SpreadsheetApp.create(name);
  copy.setSpreadsheetTimeZone(TZ);
  const blank = copy.getSheets()[0];
  src.getSheets().forEach(function (sh) {
    sh.copyTo(copy).setName(sh.getName());
  });
  copy.deleteSheet(blank);
  DriveApp.getFileById(copy.getId()).moveTo(folder);
  pruneBackups_(folder);
  console.log('Backup dicipta: ' + name);
}

/**
 * Nama yang digunakan dalam TRD. Run fungsi ini secara manual dari editor Apps Script
 * jika mahu backup serta-merta (contoh sebelum import data besar).
 */
function backupSheet() {
  return weeklyBackup();
}

function backupFolder_() {
  const s = getSettings_();
  const folder = findOrCreateBackupFolder_(s.backup_folder_id);
  const id = folder.getId();
  if (id !== s.backup_folder_id) withLock_(function () { writeSettings_({ backup_folder_id: id }); });
  return folder;
}

/** Cari folder backup (ikut id tersimpan, kemudian ikut nama), atau cipta baharu. Tidak menulis ke Sheet. */
function findOrCreateBackupFolder_(savedId) {
  if (savedId) {
    try {
      const f = DriveApp.getFolderById(savedId);
      if (!f.isTrashed()) return f;
    } catch (ex) {
      // folder dipadam atau id salah: cari ikut nama atau cipta semula
    }
  }
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  while (it.hasNext()) {
    const f = it.next();
    if (!f.isTrashed()) return f;
  }
  return DriveApp.createFolder(BACKUP_FOLDER_NAME);
}

function pruneBackups_(folder) {
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (/^backup-\d{4}-\d{2}-\d{2}/.test(f.getName())) files.push(f);
  }
  files.sort(function (a, b) { return b.getDateCreated().getTime() - a.getDateCreated().getTime(); });
  files.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
}
