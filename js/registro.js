/* RF-03: registro con validación estricta y email no duplicado. La cuenta se crea como una base SQLite en OPFS. */
(function () {
  var btn = SGG.$('enviar'), hoy = new Date().toISOString().split('T')[0];
  SGG.$('nacimiento').max = hoy;
  SGG.initChecklist(SGG.$('password'), function (ok) { btn.disabled = !ok; });
  if (!SGG.db.soportado()) { SGG.estado('Este navegador no admite OPFS. Usá una versión reciente de Chrome, Edge o Firefox.', false); btn.disabled = true; return; }
  var listo = SGG.cuentas.sembrarDemo();
  document.querySelector('form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var nom = SGG.$('nombre').value.trim(), ape = SGG.$('apellido').value.trim();
    var nac = SGG.$('nacimiento').value, mail = SGG.$('email').value.trim().toLowerCase();
    var p = SGG.$('password').value, r = SGG.$('repetir').value;
    await listo;
    var duplicado = SGG.val.email(mail) && await SGG.db.existe(mail);
    var ok = [
      SGG.setError('nombre', SGG.val.nombre(nom) ? '' : 'Solo letras, sin números ni símbolos.'),
      SGG.setError('apellido', SGG.val.nombre(ape) ? '' : 'Solo letras, sin números ni símbolos.'),
      SGG.setError('nacimiento', !nac ? 'Elegí tu fecha de nacimiento.' : SGG.val.edad(nac) < 14 ? 'Tenés que tener 14 años o más.' : ''),
      SGG.setError('email', !SGG.val.email(mail) ? 'Ingresá un correo válido, como nombre@dominio.com.' : duplicado ? 'Ese correo ya está registrado.' : ''),
      SGG.setError('repetir', p === r ? '' : 'Las contraseñas no coinciden.')
    ].every(Boolean);
    if (!ok || !SGG.pwValida(p)) return;
    btn.disabled = true;
    try {
      await SGG.cuentas.registrar({ nombre: nom, apellido: ape, nacimiento: nac, email: mail, password: p });
      SGG.estado('Cuenta creada. Ya podés ingresar.', true);
      document.querySelector('form').reset();
      document.querySelectorAll('#reglas li').forEach(function (li) { li.classList.remove('ok'); });
      /* Respaldo inicial en la nube (opcional: si no hay red o servicio, se hará al iniciar sesión). */
      if (await SGG.cloud.acceder(mail, p)) { try { await SGG.cloud.respaldar(); } catch (e) {} }
      SGG.db.cerrar();
    } catch (e) {
      SGG.estado('No se pudo crear la cuenta: ' + e.message, false);
    }
  });
})();
