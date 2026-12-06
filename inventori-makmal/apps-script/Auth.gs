/**
 * Inventori Makmal - Auth.gs
 * Login ID + PIN 6 digit, sesi 8 jam, kunci akaun selepas 5 PIN salah, tukar PIN,
 * urus pengguna (admin) dan resetAdminPin() untuk dijalankan dari editor.
 *
 * PIN disimpan sebagai SHA-256(PIN + salt unik + pepper). Pepper disimpan dalam
 * Script Properties (bukan dalam Sheet), jadi salinan Sheet sahaja tidak cukup untuk meneka PIN.
 */

function login_(data) {
  const generic = 'ID atau PIN salah.';
  const userId = String(data.user_id || '').trim().toLowerCase();
  const pin = String(data.pin || '').trim();
  if (!userId || userId.length > 40 || !/^\d{6}$/.test(pin)) throw apiError_('AUTH_FAILED', generic);

  const user = findBy_(readTable_('Users'), 'user_id', userId);
  const now = new Date();
  if (!user) {
    sha256Hex_(pin + userId); // masa respons lebih kurang sama dengan ID yang wujud
    throw apiError_('AUTH_FAILED', generic);
  }
  if (isLocked_(user, now)) throw apiError_('LOCKED', lockedMessage_(user.kunci_hingga));

  if (!verifyPin_(user, pin)) {
    const fails = (user.gagal_login || 0) + 1;
    if (fails >= MAX_FAILED_LOGIN) {
      updateRow_('Users', user._row, { gagal_login: 0, kunci_hingga: new Date(now.getTime() + LOCK_MINUTES * 60000) });
      audit_('sistem', 'USER_LOCKED', user.user_id, MAX_FAILED_LOGIN + ' kali PIN salah semasa login. Dikunci ' + LOCK_MINUTES + ' minit.');
      throw apiError_('LOCKED', 'PIN salah ' + MAX_FAILED_LOGIN + ' kali. Akaun dikunci ' + LOCK_MINUTES + ' minit.');
    }
    updateRow_('Users', user._row, { gagal_login: fails });
    throw apiError_('AUTH_FAILED', generic);
  }
  if (!user.aktif) throw apiError_('INACTIVE', 'Akaun anda tidak aktif. Sila hubungi admin.');

  if (user.gagal_login || user.kunci_hingga) updateRow_('Users', user._row, { gagal_login: 0, kunci_hingga: '' });
  const token = randomHex_(64);
  const expires = new Date(now.getTime() + SESSION_HOURS * 3600000);
  appendRows_('Sessions', [{ token_hash: sha256Hex_(token), user_id: user.user_id, expires_at: expires, created_at: now }]);
  return {
    token: token,
    expires_at: expires.toISOString(),
    user: publicUser_(user),
    settings: clientSettings_(user.role)
  };
}

function isLocked_(user, now) {
  return !!user.kunci_hingga && new Date(user.kunci_hingga).getTime() > now.getTime();
}

function lockedMessage_(untilIso) {
  const t = Utilities.formatDate(new Date(untilIso), TZ, 'HH:mm');
  return 'Akaun dikunci kerana terlalu banyak cubaan salah. Cuba lagi selepas ' + t + '.';
}

function pepper_() {
  if (MEMO_.pepper) return MEMO_.pepper;
  const p = PropertiesService.getScriptProperties().getProperty('PEPPER');
  if (!p) throw apiError_('SERVER_ERROR', 'Sistem belum disediakan. Run setupSystem() dalam Apps Script dahulu.');
  MEMO_.pepper = p;
  return p;
}

function hashPin_(pin, salt) {
  return sha256Hex_(pin + salt + pepper_());
}

function verifyPin_(user, pin) {
  if (!user.pin_hash || !user.salt) return false;
  return safeEqual_(hashPin_(pin, user.salt), user.pin_hash);
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function publicUser_(u) {
  return { user_id: u.user_id, nama: u.nama, email: u.email, role: u.role, mesti_tukar_pin: !!u.mesti_tukar_pin };
}

/** Semak token setiap panggilan. Role diambil dari Sheet Users, bukan dari permintaan. */
function requireSession_(token) {
  const t = String(token || '');
  if (!/^[a-f0-9]{64}$/.test(t)) throw apiError_('AUTH_REQUIRED', 'Sila log masuk.');
  const tokenHash = sha256Hex_(t);
  const cacheKey = 'sess:' + tokenHash;
  let s = cacheGet_(cacheKey);
  if (!s) {
    const row = findBy_(readTable_('Sessions'), 'token_hash', tokenHash);
    if (!row) throw apiError_('AUTH_REQUIRED', 'Sesi tamat. Sila log masuk semula.');
    s = { u: row.user_id, e: new Date(row.expires_at).getTime() };
    const ttl = Math.min(21600, Math.floor((s.e - Date.now()) / 1000));
    if (ttl > 60) cachePut_(cacheKey, s, ttl);
  }
  if (!(s.e > Date.now())) throw apiError_('SESSION_EXPIRED', 'Sesi tamat. Sila log masuk semula.');
  const user = findBy_(readTable_('Users'), 'user_id', s.u);
  if (!user || !user.aktif) throw apiError_('AUTH_REQUIRED', 'Sesi tamat. Sila log masuk semula.');
  return { user: user, tokenHash: tokenHash };
}

function deleteSessions_(predicate) {
  const rows = readTable_('Sessions').filter(predicate);
  if (!rows.length) return 0;
  deleteRows_('Sessions', rows.map(function (r) { return r._row; }));
  cacheDel_(rows.map(function (r) { return 'sess:' + r.token_hash; }));
  return rows.length;
}

function deleteSessionsOf_(userId, exceptHash) {
  return deleteSessions_(function (r) { return r.user_id === userId && r.token_hash !== exceptHash; });
}

function logout_(data, ctx) {
  deleteSessions_(function (r) { return r.token_hash === ctx.tokenHash; });
  return { keluar: true };
}

function changePin_(data, ctx) {
  const user = ctx.user;
  const pinLama = String(data.pin_lama || '').trim();
  const pinBaru = String(data.pin_baru || '').trim();
  if (!/^\d{6}$/.test(pinLama) || !verifyPin_(user, pinLama)) {
    const fails = (user.gagal_login || 0) + 1;
    if (fails >= MAX_FAILED_LOGIN) {
      updateRow_('Users', user._row, { gagal_login: 0, kunci_hingga: new Date(Date.now() + LOCK_MINUTES * 60000) });
      deleteSessionsOf_(user.user_id);
      audit_('sistem', 'USER_LOCKED', user.user_id, 'PIN semasa salah ' + MAX_FAILED_LOGIN + ' kali semasa tukar PIN.');
      throw apiError_('LOCKED', 'PIN semasa salah ' + MAX_FAILED_LOGIN + ' kali. Akaun dikunci ' + LOCK_MINUTES + ' minit.');
    }
    updateRow_('Users', user._row, { gagal_login: fails });
    throw apiError_('BAD_REQUEST', 'PIN semasa salah.');
  }
  validateNewPin_(pinBaru, pinLama);
  const salt = randomHex_(32);
  updateRow_('Users', user._row, {
    pin_hash: hashPin_(pinBaru, salt),
    salt: salt,
    mesti_tukar_pin: false,
    gagal_login: 0,
    kunci_hingga: ''
  });
  deleteSessionsOf_(user.user_id, ctx.tokenHash); // sesi lain (peranti lain) dilog keluar
  audit_(user.user_id, 'USER_CHANGE_PIN', user.user_id, 'Tukar PIN sendiri');
  user.mesti_tukar_pin = false;
  return { user: publicUser_(user) };
}

function validateNewPin_(pin, oldPin) {
  if (!/^\d{6}$/.test(pin)) throw apiError_('BAD_REQUEST', 'PIN baharu mesti 6 digit nombor.');
  if (pin === oldPin) throw apiError_('BAD_REQUEST', 'PIN baharu mesti berbeza daripada PIN semasa.');
  if (isWeakPin_(pin)) throw apiError_('BAD_REQUEST', 'PIN terlalu mudah diteka. Elak nombor sama atau berturutan seperti 111111 atau 123456.');
}

// ---------------------------------------------------------------------------
// Urus pengguna (R-01 sahaja; semakan role dalam routes_)
// ---------------------------------------------------------------------------

function cleanUserId_(v) {
  const s = String(v || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(s)) {
    throw apiError_('BAD_REQUEST', 'ID pengguna 3 hingga 30 aksara: huruf kecil, nombor, titik, sempang atau garis bawah.');
  }
  return s;
}

function cleanEmail_(v) {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return '';
  if (s.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw apiError_('BAD_REQUEST', 'Format email tidak sah.');
  return s;
}

function userView_(u) {
  const now = Date.now();
  return {
    user_id: u.user_id,
    nama: u.nama,
    email: u.email,
    role: u.role,
    aktif: !!u.aktif,
    mesti_tukar_pin: !!u.mesti_tukar_pin,
    dikunci: !!u.kunci_hingga && new Date(u.kunci_hingga).getTime() > now,
    kunci_hingga: u.kunci_hingga,
    created_at: u.created_at
  };
}

function listUsers_() {
  const users = readTable_('Users').map(userView_);
  users.sort(function (a, b) {
    if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;
    if (a.role !== b.role) return a.role === ROLE_ADMIN ? -1 : 1;
    return a.nama.localeCompare(b.nama);
  });
  return { users: users };
}

function saveUser_(data, ctx) {
  const isNew = data.baru === true;
  const userId = cleanUserId_(data.user_id);
  const nama = text_(data.nama, 'Nama', { required: true, max: 80 });
  const email = cleanEmail_(data.email);
  const role = oneOf_(data.role || ROLE_STAF, 'Role', ENUM.role);
  const users = readTable_('Users');
  if (email && users.some(function (u) { return u.email && u.email.toLowerCase() === email && u.user_id !== userId; })) {
    throw apiError_('BAD_REQUEST', 'Email ini sudah digunakan oleh pengguna lain.');
  }

  if (isNew) {
    if (findBy_(users, 'user_id', userId)) throw apiError_('BAD_REQUEST', 'ID pengguna "' + userId + '" sudah wujud.');
    const pin = randomPin_();
    const salt = randomHex_(32);
    const row = {
      user_id: userId, nama: nama, email: email, role: role,
      pin_hash: hashPin_(pin, salt), salt: salt, mesti_tukar_pin: true,
      gagal_login: 0, kunci_hingga: '', aktif: true, created_at: new Date()
    };
    appendRows_('Users', [row]);
    audit_(ctx.user.user_id, 'USER_CREATE', userId, 'Nama: ' + nama + ', role: ' + role);
    const view = userView_(row);
    view.created_at = isoStr_(row.created_at);
    return { user: view, pin_sementara: pin };
  }

  const u = findBy_(users, 'user_id', userId);
  if (!u) throw apiError_('NOT_FOUND', 'Pengguna tidak dijumpai.');
  const aktif = data.aktif === undefined ? !!u.aktif : data.aktif === true;
  if (u.user_id === ctx.user.user_id && (role !== ROLE_ADMIN || !aktif)) {
    throw apiError_('BAD_REQUEST', 'Anda tidak boleh membuang role admin atau menyahaktifkan akaun sendiri.');
  }
  const changes = {};
  if (nama !== u.nama) changes.nama = nama;
  if (email !== (u.email || '')) changes.email = email;
  if (role !== u.role) changes.role = role;
  if (aktif !== !!u.aktif) changes.aktif = aktif;
  if (!Object.keys(changes).length) return { user: userView_(u), tiada_perubahan: true };

  updateRow_('Users', u._row, changes);
  if (changes.aktif === false || changes.role) deleteSessionsOf_(u.user_id);
  audit_(ctx.user.user_id, 'USER_EDIT', u.user_id, describeChanges_(u, changes));
  return { user: userView_(Object.assign({}, u, changes)) };
}

function resetPin_(data, ctx) {
  const userId = cleanUserId_(data.user_id);
  if (userId === ctx.user.user_id) throw apiError_('BAD_REQUEST', 'Untuk akaun sendiri, guna menu Tukar PIN.');
  const u = findBy_(readTable_('Users'), 'user_id', userId);
  if (!u) throw apiError_('NOT_FOUND', 'Pengguna tidak dijumpai.');
  const pin = randomPin_();
  const salt = randomHex_(32);
  updateRow_('Users', u._row, {
    pin_hash: hashPin_(pin, salt), salt: salt, mesti_tukar_pin: true, gagal_login: 0, kunci_hingga: ''
  });
  deleteSessionsOf_(u.user_id);
  audit_(ctx.user.user_id, 'USER_RESET_PIN', u.user_id, 'PIN sementara baharu dijana; akaun dibuka kunci');
  return { user_id: u.user_id, nama: u.nama, pin_sementara: pin };
}

function describeChanges_(before, changes) {
  return Object.keys(changes).filter(function (k) { return k !== 'updated_at' && k !== 'updated_by'; }).map(function (k) {
    const a = before[k] === undefined || before[k] === '' ? '-' : before[k];
    const b = changes[k] === '' ? '-' : (isDate_(changes[k]) ? isoStr_(changes[k]) : changes[k]);
    return k + ': ' + a + ' -> ' + b;
  }).join('; ');
}

/**
 * Run dari Apps Script editor jika admin terlupa PIN.
 * Pilih resetAdminPin di bahagian atas editor, tekan Run, buka Execution log untuk PIN sementara.
 */
function resetAdminPin() {
  resetMemo_();
  const result = withLock_(function () {
    const users = readTable_('Users');
    let u = findBy_(users, 'user_id', 'admin');
    if (!u) u = users.filter(function (x) { return x.role === ROLE_ADMIN; })[0] || null;
    const pin = randomPin_();
    const salt = randomHex_(32);
    if (!u) {
      appendRows_('Users', [{
        user_id: 'admin', nama: 'Pentadbir', email: '', role: ROLE_ADMIN,
        pin_hash: hashPin_(pin, salt), salt: salt, mesti_tukar_pin: true,
        gagal_login: 0, kunci_hingga: '', aktif: true, created_at: new Date()
      }]);
      u = { user_id: 'admin' };
    } else {
      updateRow_('Users', u._row, {
        pin_hash: hashPin_(pin, salt), salt: salt, mesti_tukar_pin: true,
        gagal_login: 0, kunci_hingga: '', aktif: true, role: ROLE_ADMIN
      });
      deleteSessionsOf_(u.user_id);
    }
    audit_('editor', 'ADMIN_RESET_PIN', u.user_id, 'Reset melalui Apps Script editor');
    return { userId: u.user_id, pin: pin };
  });
  Logger.log('PIN admin telah direset.\n  ID: ' + result.userId + '\n  PIN sementara: ' + result.pin +
    '\nLog masuk dan tukar PIN segera. PIN ini tidak dipaparkan lagi.');
}
