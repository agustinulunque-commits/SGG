/* RF-01: login con bloqueo de 30 s tras 3 contraseñas incorrectas consecutivas.
   Si la cuenta no existe en este dispositivo, se autentica en la nube y se instala su base en OPFS. */
(function () {
  var fallos = 0, btn = SGG.$('enviar');
  if (!SGG.db.soportado()) { SGG.estado('Este navegador no admite OPFS. Usá una versión reciente de Chrome, Edge o Firefox.', false); btn.disabled = true; return; }
  var listo = SGG.cuentas.sembrarDemo();
  document.querySelector('form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var email = SGG.$('email').value.trim().toLowerCase(), pass = SGG.$('password').value;
    var okE = SGG.setError('email', email ? '' : 'Ingresá tu correo.');
    var okP = SGG.setError('password', pass ? '' : 'Ingresá tu contraseña.');
    if (!okE || !okP) return;
    btn.disabled = true;
    try {
      await listo;
      var local = await SGG.db.existe(email);
      if (!local) {
        SGG.estado('Buscando tu cuenta en la nube…', true);
        var instalada = false;
        try { instalada = await SGG.cloud.restaurarEnDispositivoNuevo(email, pass); }
        catch (e) { SGG.estado('No se pudo restaurar tu base: ' + e.message, false); return; }
        if (!instalada) { SGG.estado('Usuario no registrado.', false); return; }
      }
      await SGG.db.abrir(email);
      var u = await SGG.cuentas.validar(email, pass);
      if (!u && !local && SGG.cuentas.porEmail(email)) {
        /* Dispositivo nuevo: manda la clave de la nube; se actualiza la local. */
        await SGG.cuentas.cambiarPassword(email, pass); u = SGG.cuentas.porEmail(email);
      }
      if (!u) {
        if (!SGG.cuentas.porEmail(email)) { SGG.estado('Usuario no registrado.', false); return; }
        fallos++;
        if (fallos >= 3) return bloquear();
        SGG.estado('Contraseña incorrecta. Intento ' + fallos + ' de 3.', false); return;
      }
      fallos = 0;
      localStorage.setItem('usuarioActivo', u.email);
      SGG.estado('Ha iniciado sesión con éxito. Bienvenido/a, ' + u.nombre + '.', true);
      await Promise.race([SGG.cloud.acceder(email, pass), new Promise(function (r) { setTimeout(r, 3000); })]);
      SGG.db.cerrar();
      setTimeout(function () { location.href = 'dashboard.html'; }, 900);
    } catch (e) {
      SGG.estado('Error al acceder a la base de datos local: ' + e.message, false);
    } finally {
      if (!btn.dataset.bloqueado) btn.disabled = false;
    }
  });
  function bloquear() {
    var seg = 30; btn.disabled = true; btn.dataset.bloqueado = '1';
    var t = setInterval(function () {
      seg--; SGG.estado('Demasiados intentos. Reintentá en ' + seg + ' s.', false);
    }, 1000);
    SGG.estado('Demasiados intentos. Reintentá en 30 s.', false);
    setTimeout(function () {
      clearInterval(t); fallos = 0; delete btn.dataset.bloqueado; btn.disabled = false; SGG.estado('Ya podés intentar de nuevo.', true);
    }, 30000);
  }
})();
