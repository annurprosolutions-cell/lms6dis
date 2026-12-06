// Harness ujian pelayar: hos folder public/ dengan header yang sama seperti netlify.toml,
// dan sambungkan panggilan Apps Script kepada runtime palsu (gas-fake.mjs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createGas, pinFromLogs } from './gas-fake.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(DIR, '..');
const PUBLIC = path.join(ROOT, 'public');
export const API_URL = 'https://script.google.com/macros/s/AKfycbUJIAN_palsu_123/exec';
const CHART_URL = 'https://cdn.jsdelivr.net/npm/chart.js@4.5.1/dist/chart.umd.min.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

/** Baca header daripada netlify.toml (bahagian [[headers]] for = "/*"). */
export function netlifyHeaders() {
  const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  const out = {};
  let inValues = false;
  for (const line of toml.split('\n')) {
    const t = line.trim();
    if (t.startsWith('[')) { inValues = t === '[headers.values]'; continue; }
    const m = inValues && t.match(/^([A-Za-z-]+)\s*=\s*"(.*)"$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export function startServer() {
  const headers = netlifyHeaders();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(PUBLIC, path.normalize(p));
    if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
    let body;
    if (p === '/js/config.js') {
      body = Buffer.from("window.APP_CONFIG = { API_URL: '" + API_URL + "' };\n");
    } else if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      body = fs.readFileSync(file);
    } else {
      res.writeHead(404, headers); res.end('not found'); return;
    }
    res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }, headers));
    res.end(body);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + server.address().port })));
}

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  return require('playwright');
}

/** Fail Chart.js 4.5.1 tempatan (sama seperti di CDN) untuk ujian luar talian. */
export function chartFile() {
  const f = process.env.CHARTJS_FILE;
  return f && fs.existsSync(f) ? f : null;
}

/**
 * Sambungkan satu page kepada fake Apps Script.
 * opts.failNext: fungsi untuk paksa ralat rangkaian sekali (uji "Cuba lagi").
 */
export async function wirePage(page, gas, state = {}) {
  state.calls = state.calls || [];
  state.csp = state.csp || [];
  state.consoleErrors = state.consoleErrors || [];
  page.on('console', (m) => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => state.consoleErrors.push('pageerror: ' + e.message));
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  await page.route(API_URL, async (route) => {
    const req = route.request();
    const body = JSON.parse(req.postData() || '{}');
    state.calls.push(body.action);
    if (state.dropNext && state.dropNext(body)) {
      state.dropNext = null;
      // Server proses permintaan tetapi respons hilang di rangkaian
      gas.post(body);
      await route.abort('failed');
      return;
    }
    const out = gas.post(body);
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(out) });
  });
  await page.route(CHART_URL, async (route) => {
    const f = chartFile();
    if (!f) { await route.abort('failed'); return; }
    await route.fulfill({ status: 200, contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) });
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  return state;
}

export function freshGas() {
  const gas = createGas();
  gas.run('setupSystem');
  const pin = pinFromLogs(gas.app.logs);
  return { gas, adminPin: pin };
}
