// Runtime Google Apps Script palsu untuk menguji fail .gs dalam Node.
// Meniru perangai Google Sheets yang penting: teks berprefix ' disimpan sebagai teks,
// teks bermula = dianggap formula, nombor/tarikh/TRUE ditukar automatik, had baris maksimum.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const GS_DIR = path.join(DIR, '..', 'apps-script');
const GS_FILES = ['Code.gs', 'Auth.gs', 'Inventory.gs', 'Setup.gs'];
const KL_OFFSET = 8 * 3600000;

function pad(n, w = 2) { return String(n).padStart(w, '0'); }

export function formatDate(d, tz, pattern) {
  if (tz !== 'Asia/Kuala_Lumpur') throw new Error('Zon masa tidak disokong dalam fake: ' + tz);
  const k = new Date(d.getTime() + KL_OFFSET);
  return pattern
    .replace(/yyyy/g, k.getUTCFullYear())
    .replace(/MM/g, pad(k.getUTCMonth() + 1))
    .replace(/dd/g, pad(k.getUTCDate()))
    .replace(/HH/g, pad(k.getUTCHours()))
    .replace(/mm/g, pad(k.getUTCMinutes()))
    .replace(/ss/g, pad(k.getUTCSeconds()));
}

function makeClock() {
  let offset = 0;
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...args);
    }
    static now() { return RealDate.now() + offset; }
  }
  return {
    Date: FakeDate,
    advance(ms) { offset += ms; },
    set(iso) { offset = new RealDate(iso).getTime() - RealDate.now(); },
    now() { return RealDate.now() + offset; }
  };
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------

const FORMULA = Symbol('formula');

function isDateObj(v) { return Object.prototype.toString.call(v) === '[object Date]'; }

/** Simpan nilai seperti Google Sheets bila skrip memanggil setValue/setValues. */
function coerceWrite(v) {
  if (v === null || v === undefined) return '';
  if (isDateObj(v)) return new Date(v.getTime());
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (s === '') return '';
  if (s.startsWith("'")) return s.slice(1);
  if (s.startsWith('=')) return { [FORMULA]: s };
  if (/^[-+]?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]) - KL_OFFSET);
  return s;
}

function readValue(v) {
  if (v && typeof v === 'object' && v[FORMULA]) return '#FORMULA ' + v[FORMULA];
  if (isDateObj(v)) return new Date(v.getTime());
  return v;
}

function displayValue(v) {
  if (v && typeof v === 'object' && v[FORMULA]) return v[FORMULA];
  if (isDateObj(v)) return v.toISOString();
  return String(v);
}

class FakeRange {
  constructor(sheet, row, col, rows, cols) {
    if (row < 1 || col < 1 || rows < 1 || cols < 1) throw new Error(`Julat tidak sah ${row},${col},${rows},${cols}`);
    if (row + rows - 1 > sheet.maxRows || col + cols - 1 > sheet.maxCols) {
      throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
    }
    Object.assign(this, { sheet, row, col, rows, cols });
  }
  getValues() {
    const out = [];
    for (let r = 0; r < this.rows; r++) {
      const line = [];
      for (let c = 0; c < this.cols; c++) line.push(readValue(this.sheet.cell(this.row + r, this.col + c)));
      out.push(line);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(vals) {
    if (vals.length !== this.rows || vals.some((l) => l.length !== this.cols)) throw new Error('Saiz setValues tidak sepadan dengan julat');
    vals.forEach((line, r) => line.forEach((v, c) => this.sheet.setCell(this.row + r, this.col + c, coerceWrite(v))));
    this.sheet.ss.app.writes++;
    return this;
  }
  setValue(v) {
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) this.sheet.setCell(this.row + r, this.col + c, coerceWrite(v));
    this.sheet.ss.app.writes++;
    return this;
  }
  setNumberFormat(f) { this.sheet.formats.push({ row: this.row, col: this.col, rows: this.rows, f }); return this; }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setDataValidation(rule) {
    this.sheet.validations.push({ col: this.col, rule });
    // Google Sheets: sel kosong yang diberi kotak semak bernilai FALSE (dan dikira sebagai kandungan oleh getLastRow)
    if (rule && rule.checkbox) {
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
        if (this.sheet.cell(this.row + r, this.col + c) === '') this.sheet.setCell(this.row + r, this.col + c, false);
      }
    }
    return this;
  }
  createTextFinder(text) {
    const range = this;
    let entire = false;
    return {
      matchEntireCell(b) { entire = b; return this; },
      findNext() {
        for (let r = 0; r < range.rows; r++) {
          for (let c = 0; c < range.cols; c++) {
            const d = displayValue(range.sheet.cell(range.row + r, range.col + c));
            if (entire ? d === text : d.includes(text)) return new FakeRange(range.sheet, range.row + r, range.col + c, 1, 1);
          }
        }
        return null;
      }
    };
  }
}

class FakeSheet {
  constructor(ss, name) {
    this.ss = ss;
    this.name = name;
    this.data = [];
    this.maxRows = 1000;
    this.maxCols = 26;
    this.frozen = 0;
    this.formats = [];
    this.validations = [];
  }
  cell(r, c) { const row = this.data[r - 1]; return row && row[c - 1] !== undefined ? row[c - 1] : ''; }
  setCell(r, c, v) {
    while (this.data.length < r) this.data.push([]);
    const row = this.data[r - 1];
    while (row.length < c) row.push('');
    row[c - 1] = v;
    if (c > this.maxCols) this.maxCols = c;
  }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  getLastRow() {
    for (let r = this.data.length; r >= 1; r--) if (this.data[r - 1].some((v) => v !== '')) return r;
    return 0;
  }
  getLastColumn() {
    let max = 0;
    this.data.forEach((row) => row.forEach((v, i) => { if (v !== '' && i + 1 > max) max = i + 1; }));
    return max;
  }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxCols; }
  insertRowsAfter(after, n) { this.maxRows += n; return this; }
  deleteRow(r) { this.data.splice(r - 1, 1); this.maxRows--; return this; }
  getRange(row, col, rows = 1, cols = 1) { return new FakeRange(this, row, col, rows, cols); }
  setFrozenRows(n) { this.frozen = n; return this; }
  copyTo(ss) {
    const s = ss.insertSheet('Copy of ' + this.name);
    s.data = this.data.map((r) => r.map((v) => (isDateObj(v) ? new Date(v.getTime()) : v)));
    return s;
  }
  /** Untuk ujian: baris data sebagai objek ikut header baris 1. */
  rows() {
    const h = this.data[0] || [];
    return this.data.slice(1).filter((r) => r[0] !== undefined && r[0] !== '').map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] === undefined ? '' : r[i]])));
  }
}

class FakeSpreadsheet {
  constructor(app, name) {
    this.app = app;
    this.id = 'ss-' + crypto.randomUUID();
    this.name = name;
    this.sheets = [new FakeSheet(this, 'Sheet1')];
    this.tz = 'America/Los_Angeles';
    this.locale = 'en_US';
  }
  getId() { return this.id; }
  getName() { return this.name; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  getSheets() { return this.sheets.slice(); }
  insertSheet(n) {
    if (this.getSheetByName(n)) throw new Error('Sheet sudah wujud: ' + n);
    const s = new FakeSheet(this, n);
    this.sheets.push(s);
    return s;
  }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
  setSpreadsheetTimeZone(tz) { this.tz = tz; }
  setSpreadsheetLocale(l) { this.locale = l; }
}

// ---------------------------------------------------------------------------
// Drive, mail, trigger, cache, lock
// ---------------------------------------------------------------------------

function iterator(list) {
  let i = 0;
  return { hasNext: () => i < list.length, next: () => list[i++] };
}

function makeDrive(app) {
  const folders = [];
  const files = [];
  function folder(name) {
    const f = {
      id: 'folder-' + crypto.randomUUID(), name, trashed: false,
      getId: () => f.id, getName: () => f.name, isTrashed: () => f.trashed,
      getFiles: () => iterator(files.filter((x) => x.parent === f && !x.trashed)),
      getFilesByName: (n) => iterator(files.filter((x) => x.parent === f && !x.trashed && x.name === n))
    };
    folders.push(f);
    return f;
  }
  return {
    folders, files,
    api: {
      createFolder: (n) => folder(n),
      getFolderById: (id) => { const f = folders.find((x) => x.id === id); if (!f) throw new Error('Tiada folder'); return f; },
      getFoldersByName: (n) => iterator(folders.filter((x) => x.name === n)),
      getFileById: (id) => {
        let f = files.find((x) => x.id === id);
        if (!f) {
          const ss = app.created.find((s) => s.id === id);
          if (!ss) throw new Error('Tiada fail ' + id);
          f = {
            id, name: ss.name, parent: null, trashed: false, created: app.clock.now(), ss,
            getName: () => f.name, getDateCreated: () => new Date(f.created), setTrashed: (b) => { f.trashed = b; },
            isTrashed: () => f.trashed, moveTo: (folder) => { f.parent = folder; return f; }
          };
          files.push(f);
        }
        return f;
      }
    }
  };
}

function makeCache(app) {
  const store = new Map();
  return {
    store,
    api: {
      get(k) {
        if (!app.cacheEnabled) return null;
        const e = store.get(k);
        if (!e) return null;
        if (e.exp <= app.clock.now()) { store.delete(k); return null; }
        return e.v;
      },
      put(k, v, ttl = 600) {
        if (!app.cacheEnabled) return;
        if (typeof v !== 'string') throw new Error('Cache hanya terima string');
        if (v.length > 100000) throw new Error('Nilai cache terlalu besar');
        store.set(k, { v, exp: app.clock.now() + Math.min(ttl, 21600) * 1000 });
      },
      remove(k) { store.delete(k); },
      removeAll(keys) { keys.forEach((k) => store.delete(k)); }
    }
  };
}

export function createGas(opts = {}) {
  const clock = makeClock();
  const app = {
    clock, writes: 0, cacheEnabled: opts.cache !== false, created: [],
    logs: [], errors: [], mails: [], triggers: [], props: new Map(), lockHeld: false, lockCalls: 0
  };
  const ss = new FakeSpreadsheet(app, 'Inventori Makmal DB');
  const drive = makeDrive(app);
  const cache = makeCache(app);

  const Utilities = {
    DigestAlgorithm: { SHA_256: 'sha256' },
    Charset: { UTF_8: 'utf8' },
    computeDigest(alg, s) {
      return Array.from(crypto.createHash(alg).update(String(s), 'utf8').digest()).map((b) => (b > 127 ? b - 256 : b));
    },
    getUuid: () => crypto.randomUUID(),
    formatDate,
    parseDate(s, tz, pattern) {
      if (pattern !== 'yyyy-MM-dd' || tz !== 'Asia/Kuala_Lumpur') throw new Error('parseDate fake: corak tidak disokong');
      const [y, m, d] = s.split('-').map(Number);
      return new clock.Date(Date.UTC(y, m - 1, d) - KL_OFFSET);
    },
    sleep() {}
  };

  const SpreadsheetApp = {
    getActiveSpreadsheet: () => ss,
    openById: (id) => (id === ss.id ? ss : app.created.find((s) => s.id === id)),
    flush() {},
    create(name) { const s = new FakeSpreadsheet(app, name); app.created.push(s); return s; },
    newDataValidation() {
      const rule = {};
      const b = {
        requireValueInList(list) { rule.list = list; return b; },
        requireCheckbox() { rule.checkbox = true; return b; },
        setAllowInvalid(x) { rule.allowInvalid = x; return b; },
        build: () => rule
      };
      return b;
    }
  };

  const LockService = {
    getScriptLock() {
      let mine = false;
      return {
        tryLock() {
          app.lockCalls++;
          if (app.lockHeld) return false; // kunci bersarang = sibuk (kesan pepijat)
          app.lockHeld = true; mine = true; return true;
        },
        waitLock(ms) { if (!this.tryLock(ms)) throw new Error('Lock timeout'); },
        releaseLock() { if (mine) { app.lockHeld = false; mine = false; } },
        hasLock: () => mine
      };
    }
  };

  const triggerBuilder = (fn) => {
    const t = { fn, spec: [] };
    const b = new Proxy({}, {
      get(_, prop) {
        if (prop === 'create') return () => { app.triggers.push(t); return { getHandlerFunction: () => fn }; };
        return (...args) => { t.spec.push([prop, ...args]); return b; };
      }
    });
    return b;
  };

  const sandbox = {
    Date: clock.Date,
    console: {
      log: (...a) => app.logs.push(a.join(' ')),
      warn: (...a) => app.logs.push('WARN ' + a.join(' ')),
      error: (...a) => app.errors.push(a.join(' '))
    },
    Logger: { log: (s) => app.logs.push(String(s)) },
    Utilities,
    SpreadsheetApp,
    LockService,
    CacheService: { getScriptCache: () => cache.api },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (app.props.has(k) ? app.props.get(k) : null),
        setProperty: (k, v) => { app.props.set(k, String(v)); },
        deleteProperty: (k) => { app.props.delete(k); }
      })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(s) {
        const o = { content: s, mime: 'text/plain', setMimeType(m) { o.mime = m; return o; }, getContent: () => o.content };
        return o;
      }
    },
    MailApp: {
      sendEmail(o) { app.mails.push(o); },
      getRemainingDailyQuota: () => 100
    },
    DriveApp: drive.api,
    ScriptApp: {
      WeekDay: { SUNDAY: 'SUNDAY' },
      getProjectTriggers: () => app.triggers.map((t) => ({ getHandlerFunction: () => t.fn })),
      newTrigger: (fn) => triggerBuilder(fn)
    },
    Session: {
      getEffectiveUser: () => ({ getEmail: () => 'pemilik@contoh.my' }),
      getScriptTimeZone: () => 'Asia/Kuala_Lumpur'
    }
  };
  const context = vm.createContext(sandbox);
  for (const f of GS_FILES) {
    vm.runInContext(fs.readFileSync(path.join(GS_DIR, f), 'utf8'), context, { filename: f });
  }

  function post(body) {
    if (app.lockHeld) throw new Error('Kunci tidak dilepaskan oleh panggilan sebelum ini');
    const out = context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } });
    if (app.lockHeld) throw new Error('Kunci tidak dilepaskan selepas ' + (body && body.action));
    return JSON.parse(out.getContent());
  }

  let seq = 0;
  return {
    app, ss, drive, cache, clock, context,
    post,
    /** Panggil satu action. requestId dijana automatik untuk setiap panggilan kecuali diberi. */
    call(action, data = {}, token = '', requestId) {
      return post({ action, token, requestId: requestId || 'req-' + (++seq) + '-' + crypto.randomUUID().slice(0, 8), data });
    },
    run(fnName) { return context[fnName](); },
    evalGs(expr) { return vm.runInContext(expr, context); },
    sheet(name) { return ss.getSheetByName(name); },
    rows(name) { return ss.getSheetByName(name).rows(); }
  };
}

/** Ambil PIN sementara daripada log setupSystem. */
export function pinFromLogs(logs) {
  const all = logs.join('\n');
  const m = all.match(/PIN sementara\s*:\s*(\d{6})/);
  return m ? m[1] : null;
}
