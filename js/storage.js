/* Utilidades compartidas de interfaz. La persistencia de datos vive en db.js (SQLite + OPFS). */
window.SGG = window.SGG || {};
SGG.$ = function (id) { return document.getElementById(id); };
SGG.setError = function (id, msg) {
  SGG.$('err-' + id).textContent = msg || '';
  SGG.$(id).setAttribute('aria-invalid', msg ? 'true' : 'false');
  return !msg;
};
SGG.estado = function (msg, ok) {
  var e = SGG.$('message'); e.textContent = msg; e.className = ok ? 'ok' : 'error';
};
