/* RF-04: cambio de contraseña; la nueva debe ser distinta de la actual. */
(function () {
  var btn = SGG.$('enviar');
  SGG.initChecklist(SGG.$('password'), function (ok) { btn.disabled = !ok; });
  if (!SGG.db.soportado()) { SGG.estado('Este navegador no admite OPFS. Usá una versión reciente de Chrome, Edge o Firefox.', false); btn.disabled = true; return; }
  var listo = SGG.cuentas.sembrarDemo();
  document.querySelector('form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var mail = SGG.$('email').value.trim().toLowerCase();
    var p = SGG.$('password').value, r = SGG.$('repetir').value;
    await listo;
    var u = null;
    if (SGG.val.email(mail) && await SGG.db.abrir(mail)) u = SGG.cuentas.porEmail(mail);
    var igual = u ? await SGG.cuentas.mismaPassword(u, p) : false;
    var ok = [
      SGG.setError('email', !SGG.val.email(mail) ? 'Ingresá un correo válido.' : !u ? 'No hay una cuenta con ese correo.' : ''),
      SGG.setError('password', igual ? 'La nueva contraseña no puede ser igual a la actual.' : ''),
      SGG.setError('repetir', p === r ? '' : 'Las contraseñas no coinciden.')
    ].every(Boolean);
    if (!ok || !SGG.pwValida(p)) return;
    try {
      await SGG.cuentas.cambiarPassword(mail, p);
      SGG.estado('Contraseña actualizada. Ya podés ingresar.', true);
      document.querySelector('form').reset(); btn.disabled = true;
      document.querySelectorAll('#reglas li').forEach(function (li) { li.classList.remove('ok'); });
    } catch (e) { SGG.estado('No se pudo actualizar: ' + e.message, false); }
    SGG.db.cerrar();
  });
})();
