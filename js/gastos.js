/* RF-05 a RF-09: movimientos (ingresos y egresos) sobre SQLite, con baja lógica, comprobantes,
   gráficos por agregación SQL y respaldo en la nube. Todo ligado al usuario activo. */
(function () {
  var $ = SGG.$;
  function salirDeSesion() {
    localStorage.removeItem('usuarioActivo'); SGG.cloud.cerrarSesion(); SGG.db.cerrar(); location.replace('index.html');
  }
  /* Seguridad de rutas: sin sesión activa se vuelve a index.html. */
  var email = localStorage.getItem('usuarioActivo');
  if (!email || !SGG.db.soportado()) { salirDeSesion(); return; }

  var MAX = 1000000000, editId = null, borrarId = null, usuario = null, graf = { dona: null, barras: null };
  var CATS = {
    egreso: ['Alimentación', 'Transporte', 'Servicios', 'Ocio'],
    ingreso: ['Sueldo', 'Ventas', 'Otros ingresos']
  };
  var moneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

  /* RF-06: solo movimientos del usuario activo con activo = 1. */
  function mios() {
    return SGG.db.filas('SELECT * FROM movimientos WHERE usuario_id = ? AND activo = 1 ORDER BY fecha DESC, id DESC', [usuario.id]);
  }
  function fechaTxt(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function tipoSel() { return document.querySelector('input[name="tipo"]:checked').value; }
  function urlSegura(u) { return /^https?:\/\//i.test(u || '') ? u : null; }

  function llenarCategorias(elegida) {
    var sel = $('categoria'); sel.textContent = '';
    var ph = document.createElement('option'); ph.value = ''; ph.textContent = 'Elegí una categoría'; sel.appendChild(ph);
    CATS[tipoSel()].forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o);
    });
    if (elegida && CATS[tipoSel()].indexOf(elegida) !== -1) sel.value = elegida;
  }
  document.querySelectorAll('input[name="tipo"]').forEach(function (r) {
    r.addEventListener('change', function () { llenarCategorias($('categoria').value); });
  });

  function celda(tr, texto, clase) {
    var td = document.createElement('td'); td.textContent = texto;
    if (clase) td.className = clase; tr.appendChild(td); return td;
  }
  function boton(texto, etiqueta, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-mini'; b.textContent = texto;
    b.setAttribute('aria-label', etiqueta); b.addEventListener('click', fn); return b;
  }

  /* RF-09 y reportes: totales y gráficos salen de consultas de agregación (SUM + GROUP BY). */
  function graficos() {
    var egr = SGG.db.filas("SELECT categoria, ROUND(SUM(monto), 2) AS total FROM movimientos WHERE usuario_id = ? AND activo = 1 AND tipo_movimiento = 'egreso' GROUP BY categoria ORDER BY total DESC", [usuario.id]);
    var cmp = SGG.db.filas('SELECT tipo_movimiento AS tipo, ROUND(SUM(monto), 2) AS total FROM movimientos WHERE usuario_id = ? AND activo = 1 GROUP BY tipo_movimiento', [usuario.id]);
    var texto = getComputedStyle(document.documentElement).getPropertyValue('--text').trim(), rejilla = 'rgba(128,128,128,0.25)';
    Chart.defaults.color = texto;
    ['dona', 'barras'].forEach(function (k) { if (graf[k]) { graf[k].destroy(); graf[k] = null; } });
    $('dona-vacio').hidden = egr.length > 0; $('dona').hidden = egr.length === 0;
    $('barras-vacio').hidden = cmp.length > 0; $('barras').hidden = cmp.length === 0;
    var fmt = { callbacks: { label: function (c) { return ' ' + moneda.format(c.parsed.y !== undefined ? c.parsed.y : c.parsed); } } };
    if (egr.length) graf.dona = new Chart($('dona'), {
      type: 'doughnut',
      data: { labels: egr.map(function (r) { return r.categoria; }),
        datasets: [{ data: egr.map(function (r) { return r.total; }), backgroundColor: ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'], borderColor: 'transparent' }] },
      options: { plugins: { legend: { position: 'bottom' }, tooltip: fmt } }
    });
    if (cmp.length) {
      var ing = 0, eg = 0;
      cmp.forEach(function (r) { if (r.tipo === 'ingreso') ing = r.total; else eg = r.total; });
      graf.barras = new Chart($('barras'), {
        type: 'bar',
        data: { labels: ['Ingresos', 'Egresos'], datasets: [{ data: [ing, eg], backgroundColor: ['#16a34a', '#dc2626'] }] },
        options: { plugins: { legend: { display: false }, tooltip: fmt },
          scales: { y: { beginAtZero: true, grid: { color: rejilla } }, x: { grid: { display: false } } } }
      });
    }
  }

  function render() {
    var t = SGG.db.filas("SELECT COALESCE(SUM(CASE WHEN tipo_movimiento = 'ingreso' THEN monto END), 0) AS ing, COALESCE(SUM(CASE WHEN tipo_movimiento = 'egreso' THEN monto END), 0) AS egr FROM movimientos WHERE usuario_id = ? AND activo = 1", [usuario.id])[0];
    var todos = mios(), ing = Math.round(t.ing * 100) / 100, egr = Math.round(t.egr * 100) / 100;
    $('ingresos').textContent = moneda.format(ing);
    $('total').textContent = moneda.format(egr);
    var bal = Math.round((ing - egr) * 100) / 100;
    $('balance').textContent = moneda.format(bal);
    $('balance').className = 'cifra ' + (bal >= 0 ? 'pos' : 'neg');
    $('cantidad').textContent = todos.length + (todos.length === 1 ? ' movimiento activo' : ' movimientos activos');

    var f = $('filtro').value;
    var lista = todos.filter(function (g) { return f === 'todos' || g.tipo_movimiento === f; });
    var cuerpo = $('lista'); cuerpo.textContent = '';
    lista.forEach(function (g) {
      var tr = document.createElement('tr'), ingr = g.tipo_movimiento === 'ingreso';
      celda(tr, fechaTxt(g.fecha));
      var tdt = document.createElement('td'), b = document.createElement('span');
      b.className = 'badge ' + g.tipo_movimiento; b.textContent = ingr ? 'Ingreso' : 'Egreso';
      tdt.appendChild(b); tr.appendChild(tdt);
      celda(tr, g.categoria); celda(tr, g.descripcion);
      celda(tr, (ingr ? '+ ' : '- ') + moneda.format(g.monto), 'num ' + (ingr ? 'pos' : 'neg'));
      var tdc = celda(tr, urlSegura(g.url_comprobante) ? '' : '—'), u = urlSegura(g.url_comprobante);
      if (u) {
        var a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = 'Ver'; a.setAttribute('aria-label', 'Ver comprobante de: ' + g.descripcion); tdc.appendChild(a);
      }
      var td = document.createElement('td'); td.className = 'acciones';
      td.appendChild(boton('Editar', 'Editar movimiento: ' + g.descripcion, function () { editar(g.id); }));
      td.appendChild(boton('Eliminar', 'Eliminar movimiento: ' + g.descripcion, function () { pedirBorrado(g.id); }));
      tr.appendChild(td); cuerpo.appendChild(tr);
    });
    $('vacio').hidden = lista.length > 0;
    graficos();
  }
  $('filtro').addEventListener('change', render);

  function estadoNube(msg, ok) {
    var e = $('nube-estado'); e.textContent = msg; e.className = 'saludo ' + (ok ? 'ok' : 'error');
  }
  function pintarNube() {
    var hay = !!SGG.cloud.sesion();
    $('respaldar').disabled = $('restaurar').disabled = !hay;
    if (!SGG.cloud.configurado()) estadoNube('Respaldo en la nube sin configurar: tus datos se guardan solo en este dispositivo.', false);
    else if (!hay) estadoNube('Sin sesión en la nube (modo sin conexión). Tus datos se guardan en este dispositivo.', false);
    else estadoNube('Conectado a la nube. Los cambios se respaldan automáticamente.', true);
  }
  function cambio() { SGG.cloud.respaldoAuto(estadoNube); }

  function salirDeEdicion() {
    editId = null; $('gastoForm').reset(); llenarCategorias();
    ['monto', 'fecha', 'categoria', 'descripcion'].forEach(function (c) { SGG.setError(c, ''); });
    $('guardar').textContent = 'Guardar movimiento'; $('cancelar').hidden = true;
    $('form-titulo').textContent = 'Registrar movimiento';
  }

  /* RF-05 y RF-07: alta y edición (INSERT / UPDATE). RF-10: comprobante opcional por API REST. */
  $('gastoForm').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var raw = $('monto').value, monto = Number(raw), tipo = tipoSel();
    var fecha = $('fecha').value, cat = $('categoria').value, desc = $('descripcion').value.trim();
    var ok = [
      SGG.setError('monto', raw === '' ? 'Ingresá el monto.' : !(monto > 0) ? 'El monto debe ser mayor a cero.' :
        monto > MAX ? 'El monto no puede superar ' + moneda.format(MAX) + '.' : ''),
      SGG.setError('fecha', fecha ? '' : 'Elegí la fecha.'),
      SGG.setError('categoria', cat ? '' : 'Elegí una categoría.'),
      SGG.setError('descripcion', desc ? '' : 'Escribí una descripción.')
    ].every(Boolean);
    if (!ok) { SGG.estado('Revisá los campos marcados.', false); return; }
    monto = Math.round(monto * 100) / 100;
    $('guardar').disabled = true;
    try {
      var url = null, aviso = '', archivo = $('comprobante').files[0];
      if (editId) {
        var previo = SGG.db.filas('SELECT url_comprobante FROM movimientos WHERE id = ? AND usuario_id = ? AND activo = 1', [editId, usuario.id])[0];
        if (!previo) { salirDeEdicion(); return; }
        url = previo.url_comprobante;
      }
      if (archivo) {
        SGG.estado('Subiendo comprobante…', true);
        try { url = await SGG.cloud.subirComprobante(archivo); }
        catch (e) { aviso = ' No se pudo adjuntar el comprobante (' + e.message + ').' + (editId ? ' Se conservó el anterior.' : ' Se guardó sin comprobante.'); }
      }
      if (editId) {
        await SGG.db.ejecutar('UPDATE movimientos SET tipo_movimiento = ?, monto = ?, fecha = ?, categoria = ?, descripcion = ?, url_comprobante = ? WHERE id = ? AND usuario_id = ? AND activo = 1',
          [tipo, monto, fecha, cat, desc, url, editId, usuario.id]);
        SGG.estado('Movimiento actualizado.' + aviso, !aviso);
      } else {
        await SGG.db.ejecutar('INSERT INTO movimientos (usuario_id, tipo_movimiento, monto, fecha, categoria, descripcion, url_comprobante) VALUES (?,?,?,?,?,?,?)',
          [usuario.id, tipo, monto, fecha, cat, desc, url]);
        SGG.estado('Movimiento guardado.' + aviso, !aviso);
      }
      var msg = $('message').textContent, cls = $('message').className;
      salirDeEdicion(); render(); cambio();
      $('message').textContent = msg; $('message').className = cls;
    } catch (e) {
      SGG.estado('No se pudo guardar en la base de datos: ' + e.message, false);
    } finally { $('guardar').disabled = false; }
  });

  function editar(id) {
    var g = SGG.db.filas('SELECT * FROM movimientos WHERE id = ? AND usuario_id = ? AND activo = 1', [id, usuario.id])[0];
    if (!g) return;
    editId = id;
    document.querySelector('input[name="tipo"][value="' + g.tipo_movimiento + '"]').checked = true;
    llenarCategorias(g.categoria);
    $('monto').value = g.monto; $('fecha').value = g.fecha; $('descripcion').value = g.descripcion; $('comprobante').value = '';
    $('guardar').textContent = 'Guardar cambios'; $('cancelar').hidden = false;
    $('form-titulo').textContent = 'Editar movimiento';
    $('monto').focus(); $('gastoForm').scrollIntoView({ block: 'center' });
  }
  $('cancelar').addEventListener('click', function () { salirDeEdicion(); SGG.estado('', true); });

  /* RF-08: baja lógica con confirmación: UPDATE activo = 0 (jamás DELETE). */
  function pedirBorrado(id) {
    var g = SGG.db.filas('SELECT * FROM movimientos WHERE id = ? AND usuario_id = ? AND activo = 1', [id, usuario.id])[0];
    if (!g) return;
    borrarId = id;
    $('conf-detalle').textContent = g.descripcion + ' (' + (g.tipo_movimiento === 'ingreso' ? 'ingreso' : 'egreso') + ' de ' +
      moneda.format(g.monto) + ', ' + fechaTxt(g.fecha) + ')';
    $('confirmar').showModal();
  }
  $('conf-no').addEventListener('click', function () { $('confirmar').close(); });
  $('conf-si').addEventListener('click', async function () {
    try {
      await SGG.db.ejecutar('UPDATE movimientos SET activo = 0 WHERE id = ? AND usuario_id = ?', [borrarId, usuario.id]);
      if (editId === borrarId) salirDeEdicion();
      $('confirmar').close(); render(); SGG.estado('Movimiento eliminado.', true); cambio();
    } catch (e) { $('confirmar').close(); SGG.estado('No se pudo eliminar: ' + e.message, false); }
  });

  /* RF-11: respaldo y restauración manual del archivo .sqlite en la nube. */
  $('respaldar').addEventListener('click', async function () {
    estadoNube('Respaldando…', true);
    try { await SGG.cloud.respaldar(); estadoNube('Respaldo en la nube actualizado.', true); }
    catch (e) { estadoNube('No se pudo respaldar: ' + e.message, false); }
  });
  $('restaurar').addEventListener('click', async function () {
    if (!confirm('Esto reemplaza la base de este dispositivo por la copia guardada en la nube. ¿Continuar?')) return;
    estadoNube('Restaurando…', true);
    try {
      await SGG.cloud.restaurar(email);
      usuario = SGG.cuentas.porEmail(email); salirDeEdicion(); render();
      estadoNube('Base restaurada desde la nube.', true);
    } catch (e) { estadoNube('No se pudo restaurar: ' + e.message, false); }
  });

  $('salir').addEventListener('click', salirDeSesion);
  new MutationObserver(function () { if (usuario) graficos(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  (async function () {
    try {
      if (!(await SGG.db.abrir(email))) { salirDeSesion(); return; }
      usuario = SGG.cuentas.porEmail(email);
      if (!usuario) { salirDeSesion(); return; }
    } catch (e) { salirDeSesion(); return; }
    $('contenido').hidden = false;
    $('titulo').textContent = '¡Hola, ' + usuario.nombre + '!';
    $('saludo').textContent = 'Tus ingresos y egresos. Sesión: ' + usuario.email;
    llenarCategorias(); pintarNube(); render();
  })();
})();
