/*
 * Inventori Makmal - config.js
 * SATU-SATUNYA tetapan frontend: URL Web App Google Apps Script.
 *
 * Cara isi:
 * 1. Dalam Apps Script: Deploy > New deployment (atau Manage deployments), salin "Web app URL".
 *    URL itu bermula https://script.google.com/ dan berakhir dengan /exec
 *    (akaun Google Workspace: https://script.google.com/a/macros/<domain>/s/.../exec, pun boleh)
 * 2. Tampal di antara dua tanda petik di bawah. Contoh:
 *    API_URL: 'https://script.google.com/macros/s/AKfycbx...abc/exec'
 *
 * Jangan letak password, PIN atau ID Sheet dalam fail ini.
 */
window.APP_CONFIG = {
  API_URL: ''
};
