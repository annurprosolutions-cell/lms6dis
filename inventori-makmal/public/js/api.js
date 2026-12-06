/*
 * Inventori Makmal - api.js
 * Satu-satunya tempat yang bercakap dengan Google Apps Script.
 * Kontrak (TRD seksyen 4): POST {action, token, requestId, data}, Content-Type text/plain.
 * Respons: {ok:true, data} atau {ok:false, error, code}.
 */
(function () {
  'use strict';

  var TIMEOUT_MS = 45000;
  var RETRYABLE = { NETWORK: true, BUSY: true, SERVER_ERROR: true };

  // Permintaan tulis yang gagal kerana rangkaian: hantar semula guna requestId yang sama
  // supaya server tidak merekod dua kali (AFD seksyen 6).
  var pendingWrites = new Map();

  class ApiError extends Error {
    constructor(code, message, extra) {
      super(message);
      this.name = 'ApiError';
      this.code = code || 'SERVER_ERROR';
      this.extra = extra || null;
      this.retryable = !!RETRYABLE[this.code];
    }
  }

  function newRequestId() {
    var bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function stableKey(action, data) {
    var keys = Object.keys(data || {}).sort();
    return action + '|' + JSON.stringify(data || {}, keys.length ? keys : null);
  }

  function apiUrl() {
    var c = window.APP_CONFIG || {};
    return String(c.API_URL || '').trim();
  }

  /** Mesej yang mudah difahami jika config.js belum diisi dengan betul. */
  function configProblem() {
    var url = apiUrl();
    if (!url) return 'URL API belum diisi. Buka fail public/js/config.js dan tampal URL Web App Apps Script (hujungnya /exec).';
    if (!/^https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) {
      if (/\/dev$/.test(url)) return 'URL dalam config.js berakhir dengan /dev. Guna URL deployment yang berakhir dengan /exec.';
      return 'URL dalam config.js tidak dikenali. Ia mesti bermula https://script.google.com/ dan berakhir dengan /exec.';
    }
    return null;
  }

  var hooks = { onAuthEnd: null, onMustChangePin: null };
  var session = { token: null };

  async function send(body) {
    var problem = configProblem();
    if (problem) throw new ApiError('CONFIG', problem);

    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS);
    var res;
    try {
      res = await fetch(apiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'follow'
      });
    } catch (e) {
      if (e && e.name === 'AbortError') {
        throw new ApiError('NETWORK', 'Pelayan lambat menjawab. Semak internet dan cuba lagi.');
      }
      throw new ApiError('NETWORK', 'Tidak dapat hubungi pelayan. Semak internet dan cuba lagi. Jika berterusan, minta admin semak URL API dan tetapan deploy (Who has access: Anyone).');
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      throw new ApiError('NETWORK', 'Pelayan tidak dapat dihubungi (kod ' + res.status + '). Cuba lagi sebentar.');
    }
    var json;
    try {
      json = await res.json();
    } catch (e) {
      throw new ApiError('NETWORK', 'Respons pelayan tidak sah. Minta admin semak URL API dan deployment Apps Script.');
    }
    if (!json || typeof json !== 'object') {
      throw new ApiError('NETWORK', 'Respons pelayan tidak sah.');
    }
    if (json.ok !== true) {
      var err = new ApiError(json.code || 'SERVER_ERROR', json.error || 'Ralat pelayan. Sila cuba lagi.', json.extra);
      if ((err.code === 'AUTH_REQUIRED' || err.code === 'SESSION_EXPIRED') && body.action !== 'login' && hooks.onAuthEnd) {
        hooks.onAuthEnd(err);
      } else if (err.code === 'MUST_CHANGE_PIN' && hooks.onMustChangePin) {
        hooks.onMustChangePin(err);
      }
      throw err;
    }
    return json.data;
  }

  var Api = {
    ApiError: ApiError,
    newRequestId: newRequestId,
    configProblem: configProblem,
    hooks: hooks,

    setToken: function (t) { session.token = t || null; },
    hasToken: function () { return !!session.token; },

    login: function (userId, pin) {
      return send({ action: 'login', data: { user_id: userId, pin: pin } });
    },

    /** Panggilan baca. */
    call: function (action, data) {
      return send({ action: action, token: session.token, data: data || {} });
    },

    /** Panggilan tulis: ada requestId. Data sama selepas ralat rangkaian = requestId sama. */
    write: async function (action, data) {
      var key = stableKey(action, data);
      var rid = pendingWrites.get(key) || newRequestId();
      try {
        var out = await send({ action: action, token: session.token, requestId: rid, data: data || {} });
        pendingWrites.delete(key);
        return out;
      } catch (e) {
        if (e && e.retryable) pendingWrites.set(key, rid);
        else pendingWrites.delete(key);
        throw e;
      }
    },

    clearPending: function () { pendingWrites.clear(); }
  };

  window.Api = Api;
})();
