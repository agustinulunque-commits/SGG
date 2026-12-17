/* Servicios externos por fetch/async-await:
   - Supabase (Auth + Storage): respaldo y restauración del archivo binario .sqlite.
   - ImgBB: subida de comprobantes (solo se guarda la URL pública en SQLite). */
window.SGG = window.SGG || {};
(function () {
  var CLAVE_SESION = 'sgg_nube', RUTA = 'sgg.sqlite', temporizador = null;

  function cfg() { return SGG.config; }
  async function pedir(url, opciones, ms) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 15000);
    try { opciones.signal = ctl.signal; return await fetch(url, opciones); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'Se agotó el tiempo de espera.' : 'Sin conexión con el servicio.'); }
    finally { clearTimeout(t); }
  }
  function cab(extra, token) {
    /* Las claves nuevas de Supabase (sb_publishable_...) no son JWT: solo van en "apikey". */
    var h = { apikey: cfg().supabaseKey };
    if (token) h.Authorization = 'Bearer ' + token;
    else if (/^eyJ/.test(cfg().supabaseKey)) h.Authorization = 'Bearer ' + cfg().supabaseKey;
    for (var k in extra) h[k] = extra[k];
    return h;
  }
  /* El token de la nube dura poco y no es un dato de la app: vive solo en la pestaña. */
  function guardarSesion(r, email) {
    var s = { token: r.access_token, uid: r.user.id, email: email, vence: Date.now() + (r.expires_in || 3600) * 1000 };
    try { sessionStorage.setItem(CLAVE_SESION, JSON.stringify(s)); } catch (e) {}
    return s;
  }
  async function iniciar(email, pass) {
    var r = await pedir(cfg().supabaseUrl + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: cab({ 'Content-Type': 'application/json' }), body: JSON.stringify({ email: email, password: pass })
    });
    var j = await r.json().catch(function () { return {}; });
    return r.ok && j.access_token ? guardarSesion(j, email) : null;
  }
  async function crearCuenta(email, pass) {
    var r = await pedir(cfg().supabaseUrl + '/auth/v1/signup', {
      method: 'POST', headers: cab({ 'Content-Type': 'application/json' }), body: JSON.stringify({ email: email, password: pass })
    });
    var j = await r.json().catch(function () { return {}; });
    return r.ok && j.access_token ? guardarSesion(j, email) : null;
  }
  function url(s) { return cfg().supabaseUrl + '/storage/v1/object/' + cfg().bucket + '/' + s.uid + '/' + RUTA; }

  SGG.cloud = {
    configurado: function () { return !!(cfg().supabaseUrl && cfg().supabaseKey); },
    sesion: function () {
      try {
        var s = JSON.parse(sessionStorage.getItem(CLAVE_SESION));
        return s && s.vence > Date.now() ? s : null;
      } catch (e) { return null; }
    },
    cerrarSesion: function () { try { sessionStorage.removeItem(CLAVE_SESION); } catch (e) {} },

    /* Tras un login local correcto: abre sesión en la nube (la crea si todavía no existe). */
    acceder: async function (email, pass) {
      if (!this.configurado() || !navigator.onLine) return null;
      try { return (await iniciar(email, pass)) || (await crearCuenta(email, pass)); } catch (e) { return null; }
    },
    /* Dispositivo nuevo: autentica en la nube, descarga el .sqlite y lo instala en OPFS. */
    restaurarEnDispositivoNuevo: async function (email, pass) {
      if (!this.configurado() || !navigator.onLine) return false;
      var s = await iniciar(email, pass);
      if (!s) return false;
      var bytes = await this.descargar(s);
      if (!bytes) return false;
      await SGG.db.instalar(email, bytes);
      return true;
    },
    respaldar: async function () {
      var s = this.sesion();
      if (!s) throw new Error('No hay sesión en la nube. Volvé a iniciar sesión estando conectado.');
      var r = await pedir(url(s), {
        method: 'POST', headers: cab({ 'Content-Type': 'application/octet-stream', 'x-upsert': 'true' }, s.token),
        body: new Blob([SGG.db.bytes()])
      }, 30000);
      if (!r.ok) throw new Error('El servicio rechazó el respaldo (' + r.status + ').');
    },
    descargar: async function (s) {
      var r = await pedir(url(s).replace('/object/', '/object/authenticated/'), { method: 'GET', headers: cab({}, s.token) }, 30000);
      if (r.status === 400 || r.status === 404) return null;
      if (!r.ok) throw new Error('El servicio rechazó la descarga (' + r.status + ').');
      return new Uint8Array(await r.arrayBuffer());
    },
    restaurar: async function (email) {
      var s = this.sesion();
      if (!s) throw new Error('No hay sesión en la nube. Volvé a iniciar sesión estando conectado.');
      var bytes = await this.descargar(s);
      if (!bytes) throw new Error('Todavía no hay un respaldo en la nube para esta cuenta.');
      await SGG.db.instalar(email, bytes);
    },
    /* Respaldo automático: espera 2,5 s sin cambios y sube el archivo si hay sesión y red. */
    respaldoAuto: function (aviso) {
      if (!this.sesion() || !navigator.onLine) return;
      clearTimeout(temporizador);
      temporizador = setTimeout(async function () {
        try { await SGG.cloud.respaldar(); aviso('Respaldo en la nube actualizado.', true); }
        catch (e) { aviso('No se pudo respaldar: ' + e.message, false); }
      }, 2500);
    },

    /* Comprobante: FormData → ImgBB. Devuelve solo la URL pública. Lanza Error si falla. */
    subirComprobante: async function (archivo) {
      if (!cfg().imgbbKey) throw new Error('El servicio de imágenes no está configurado.');
      if (!/^image\//.test(archivo.type)) throw new Error('El archivo debe ser una imagen.');
      if (archivo.size > 5 * 1024 * 1024) throw new Error('La imagen supera los 5 MB.');
      var fd = new FormData(); fd.append('image', archivo);
      var r = await pedir('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(cfg().imgbbKey), { method: 'POST', body: fd }, 30000);
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.success || !j.data || !j.data.url) throw new Error('El servicio de imágenes rechazó el archivo.');
      return j.data.url;
    }
  };
})();
