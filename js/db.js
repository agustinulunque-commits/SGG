/* Persistencia relacional: SQLite en el cliente (sql.js / WebAssembly) guardado en OPFS.
   Un archivo .sqlite por cuenta, dentro del Origin Private File System:
   navigator.storage.getDirectory(). No se usa localStorage ni sessionStorage para datos. */
window.SGG = window.SGG || {};
(function () {
  var SQL = null, bd = null, archivo = null, cola = Promise.resolve();

  var ESQUEMA =
    'CREATE TABLE IF NOT EXISTS usuarios (' +
    ' id INTEGER PRIMARY KEY AUTOINCREMENT,' +
    ' nombre TEXT NOT NULL, apellido TEXT NOT NULL, fecha_nacimiento TEXT NOT NULL,' +
    ' email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL,' +
    ' activo INTEGER NOT NULL DEFAULT 1,' +
    ' fecha_creacion TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);' +
    'CREATE TABLE IF NOT EXISTS movimientos (' +
    ' id INTEGER PRIMARY KEY AUTOINCREMENT,' +
    ' usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,' +
    " tipo_movimiento TEXT NOT NULL CHECK (tipo_movimiento IN ('ingreso','egreso'))," +
    ' monto REAL NOT NULL CHECK (monto > 0 AND monto <= 1000000000),' +
    ' fecha TEXT NOT NULL, categoria TEXT NOT NULL, descripcion TEXT NOT NULL,' +
    ' url_comprobante TEXT,' +
    ' activo INTEGER NOT NULL DEFAULT 1,' +
    ' fecha_creacion TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);' +
    'CREATE INDEX IF NOT EXISTS idx_mov_usuario ON movimientos (usuario_id, activo);';

  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function bytesDeHex(h) {
    var a = new Uint8Array(h.length / 2);
    for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16);
    return a;
  }
  async function nombreArchivo(email) {
    var d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
    return 'sgg_' + hex(d).slice(0, 24) + '.sqlite';
  }
  async function motor() {
    if (!SQL) SQL = await initSqlJs({ locateFile: function (f) { return 'vendor/' + f; } });
    return SQL;
  }
  async function leerOPFS(nombre) {
    var raiz = await navigator.storage.getDirectory();
    try {
      var f = await (await raiz.getFileHandle(nombre)).getFile();
      return new Uint8Array(await f.arrayBuffer());
    } catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
  }
  async function escribirOPFS(nombre, bytes) {
    var raiz = await navigator.storage.getDirectory();
    var h = await raiz.getFileHandle(nombre, { create: true });
    var w = await h.createWritable();
    await w.write(bytes); await w.close();
  }
  function claves() { bd.run('PRAGMA foreign_keys = ON;'); }
  async function abrirBytes(nombre, bytes) {
    var S = await motor(), nueva = bytes ? new S.Database(bytes) : new S.Database();
    if (bd) bd.close();
    bd = nueva; archivo = nombre; bd.exec(ESQUEMA); claves();
  }

  SGG.db = {
    soportado: function () { return !!(navigator.storage && navigator.storage.getDirectory); },
    existe: async function (email) { return (await leerOPFS(await nombreArchivo(email))) !== null; },
    /* Abre la base ya guardada en OPFS (null si esa cuenta no existe en este dispositivo). */
    abrir: async function (email) {
      var n = await nombreArchivo(email), b = await leerOPFS(n);
      if (!b) return false;
      await abrirBytes(n, b); return true;
    },
    crear: async function (email) {
      await abrirBytes(await nombreArchivo(email), null); await this.persistir();
    },
    /* Instala en OPFS un binario .sqlite descargado de la nube y lo abre. */
    instalar: async function (email, bytes) {
      var S = await motor(), n = await nombreArchivo(email);
      try { var t = new S.Database(bytes); t.exec('SELECT 1 FROM usuarios LIMIT 1;'); t.close(); }
      catch (e) { throw new Error('El respaldo descargado no es una base SQLite válida.'); }
      await escribirOPFS(n, bytes); await abrirBytes(n, bytes);
    },
    bytes: function () { var b = bd.export(); claves(); return b; },
    persistir: function () {
      cola = cola.then(function () { return escribirOPFS(archivo, SGG.db.bytes()); });
      return cola;
    },
    cerrar: function () { if (bd) { bd.close(); bd = null; archivo = null; } },
    /* SELECT parametrizado → arreglo de objetos. */
    filas: function (sql, params) {
      var st = bd.prepare(sql), r = [];
      st.bind(params || []);
      while (st.step()) r.push(st.getAsObject());
      st.free(); return r;
    },
    /* INSERT / UPDATE parametrizado, y se guarda el archivo binario en OPFS. */
    ejecutar: async function (sql, params) {
      bd.run(sql, params || []);
      var id = bd.exec('SELECT last_insert_rowid()')[0].values[0][0], n = bd.getRowsModified();
      await this.persistir();
      return { id: id, cambios: n };
    }
  };

  /* Contraseñas: PBKDF2-SHA256 con sal propia (nunca se guarda en texto plano). */
  async function derivar(pass, saltHex) {
    var k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: bytesDeHex(saltHex), iterations: 100000 }, k, 256));
  }
  async function credenciales(pass) {
    var salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    return { salt: salt, hash: await derivar(pass, salt) };
  }

  SGG.cuentas = {
    registrar: async function (d) {
      await SGG.db.crear(d.email);
      var c = await credenciales(d.password);
      await SGG.db.ejecutar('INSERT INTO usuarios (nombre, apellido, fecha_nacimiento, email, password_hash, password_salt) VALUES (?,?,?,?,?,?)',
        [d.nombre, d.apellido, d.nacimiento, d.email, c.hash, c.salt]);
    },
    /* Con la base de la cuenta abierta: devuelve el usuario si la contraseña es correcta. */
    validar: async function (email, pass) {
      var u = SGG.db.filas('SELECT * FROM usuarios WHERE email = ? AND activo = 1', [email])[0];
      if (!u) return null;
      return (await derivar(pass, u.password_salt)) === u.password_hash ? u : null;
    },
    porEmail: function (email) { return SGG.db.filas('SELECT * FROM usuarios WHERE email = ? AND activo = 1', [email])[0] || null; },
    mismaPassword: async function (u, pass) { return (await derivar(pass, u.password_salt)) === u.password_hash; },
    cambiarPassword: async function (email, pass) {
      var c = await credenciales(pass);
      await SGG.db.ejecutar('UPDATE usuarios SET password_hash = ?, password_salt = ? WHERE email = ?', [c.hash, c.salt, email]);
    },
    /* Usuarios de prueba (solo si todavía no existen en este navegador). */
    sembrarDemo: function () {
      if (!SGG.cuentas._demo) SGG.cuentas._demo = (async function () {
        var lista = [
          { nombre: 'Ana', apellido: 'Pérez', nacimiento: '1998-04-12', email: 'ana@sgg.com', password: 'Clave#2026' },
          { nombre: 'Luis', apellido: 'Gómez', nacimiento: '1995-09-30', email: 'luis@sgg.com', password: 'Gasto$2026' }
        ];
        for (var i = 0; i < lista.length; i++) {
          if (!(await SGG.db.existe(lista[i].email))) { await SGG.cuentas.registrar(lista[i]); SGG.db.cerrar(); }
        }
      })();
      return SGG.cuentas._demo;
    }
  };
})();
