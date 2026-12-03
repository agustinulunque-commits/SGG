/* RF-05 a RF-09: CRUD de movimientos (ingresos y egresos) con baja lógica, ligado al usuario activo. */
(function () {
  var $ = SGG.$;
  /* Seguridad de rutas: sin sesión activa se vuelve a index.html. */
  var email = localStorage.getItem('usuarioActivo');
  var usuario = email && SGG.usuarios.buscar(email);
  if (!usuario) {
    localStorage.removeItem('usuarioActivo');
    location.replace('index.html');
    return;
  }
  $('contenido').hidden = false;
  $('titulo').textContent = '¡Hola, ' + usuario.nombre + '!';
  $('saludo').textContent = 'Tus ingresos y egresos. Sesión: ' + usuario.email;

  var CLAVE = 'gastos_sgg', MAX = 1000000000, editId = null, borrarId = null;
  var CATS = {
    egreso: ['Alimentación', 'Transporte', 'Servicios', 'Ocio'],
    ingreso: ['Sueldo', 'Ventas', 'Otros ingresos']
  };
  var moneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

  function leer() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { return []; }
  }
  function guardar(lista) { localStorage.setItem(CLAVE, JSON.stringify(lista)); }
  /* RF-06: solo movimientos del usuario activo y con estado_activo en true. */
  function mios() {
    return leer().filter(function (g) { return g.usuario_email === email && g.estado_activo === true; })
      .map(function (g) { if (!g.tipo) g.tipo = 'egreso'; return g; });
  }
  function fechaTxt(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function tipoSel() { return document.querySelector('input[name="tipo"]:checked').value; }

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

  function render() {
    var todos = mios(), ing = 0, egr = 0;
    todos.forEach(function (g) { if (g.tipo === 'ingreso') ing += g.monto; else egr += g.monto; });
    /* RF-09: totales dinámicos sobre registros activos. */
    $('ingresos').textContent = moneda.format(ing);
    $('total').textContent = moneda.format(egr);
    var bal = ing - egr;
    $('balance').textContent = moneda.format(bal);
    $('balance').className = 'cifra ' + (bal >= 0 ? 'pos' : 'neg');
    $('cantidad').textContent = todos.length + (todos.length === 1 ? ' movimiento activo' : ' movimientos activos');

    var f = $('filtro').value;
    var lista = todos.filter(function (g) { return f === 'todos' || g.tipo === f; })
      .sort(function (a, b) { return b.fecha.localeCompare(a.fecha); });
    var cuerpo = $('lista'); cuerpo.textContent = '';
    lista.forEach(function (g) {
      var tr = document.createElement('tr');
      celda(tr, fechaTxt(g.fecha));
      var tdt = document.createElement('td'), b = document.createElement('span');
      b.className = 'badge ' + g.tipo; b.textContent = g.tipo === 'ingreso' ? 'Ingreso' : 'Egreso';
      tdt.appendChild(b); tr.appendChild(tdt);
      celda(tr, g.categoria); celda(tr, g.descripcion);
      celda(tr, (g.tipo === 'ingreso' ? '+ ' : '- ') + moneda.format(g.monto), 'num ' + (g.tipo === 'ingreso' ? 'pos' : 'neg'));
      var td = document.createElement('td'); td.className = 'acciones';
      td.appendChild(boton('Editar', 'Editar movimiento: ' + g.descripcion, function () { editar(g.id); }));
      td.appendChild(boton('Eliminar', 'Eliminar movimiento: ' + g.descripcion, function () { pedirBorrado(g.id); }));
      tr.appendChild(td); cuerpo.appendChild(tr);
    });
    $('vacio').hidden = lista.length > 0;
  }
  $('filtro').addEventListener('change', render);

  function salirDeEdicion() {
    editId = null; $('gastoForm').reset(); llenarCategorias();
    ['monto', 'fecha', 'categoria', 'descripcion'].forEach(function (c) { SGG.setError(c, ''); });
    $('guardar').textContent = 'Guardar movimiento'; $('cancelar').hidden = true;
    $('form-titulo').textContent = 'Registrar movimiento';
  }

  /* RF-05 y RF-07: alta y edición. */
  $('gastoForm').addEventListener('submit', function (ev) {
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
    var todos = leer();
    if (editId) {
      var g = todos.find(function (x) { return x.id === editId && x.usuario_email === email && x.estado_activo; });
      if (!g) { salirDeEdicion(); return; }
      g.tipo = tipo; g.monto = monto; g.fecha = fecha; g.categoria = cat; g.descripcion = desc;
      SGG.estado('Movimiento actualizado.', true);
    } else {
      todos.push({ id: 'g' + Date.now() + Math.random().toString(36).slice(2, 6), usuario_email: email,
        tipo: tipo, monto: monto, fecha: fecha, categoria: cat, descripcion: desc, estado_activo: true });
      SGG.estado('Movimiento guardado.', true);
    }
    guardar(todos); salirDeEdicion(); render();
  });

  function editar(id) {
    var g = mios().find(function (x) { return x.id === id; });
    if (!g) return;
    editId = id;
    document.querySelector('input[name="tipo"][value="' + g.tipo + '"]').checked = true;
    llenarCategorias(g.categoria);
    $('monto').value = g.monto; $('fecha').value = g.fecha; $('descripcion').value = g.descripcion;
    $('guardar').textContent = 'Guardar cambios'; $('cancelar').hidden = false;
    $('form-titulo').textContent = 'Editar movimiento';
    $('monto').focus(); $('gastoForm').scrollIntoView({ block: 'center' });
  }
  $('cancelar').addEventListener('click', function () { salirDeEdicion(); SGG.estado('', true); });

  /* RF-08: baja lógica con confirmación (nunca se borra el objeto). */
  function pedirBorrado(id) {
    var g = mios().find(function (x) { return x.id === id; });
    if (!g) return;
    borrarId = id;
    $('conf-detalle').textContent = g.descripcion + ' (' + (g.tipo === 'ingreso' ? 'ingreso' : 'egreso') + ' de ' +
      moneda.format(g.monto) + ', ' + fechaTxt(g.fecha) + ')';
    $('confirmar').showModal();
  }
  $('conf-no').addEventListener('click', function () { $('confirmar').close(); });
  $('conf-si').addEventListener('click', function () {
    var todos = leer();
    var g = todos.find(function (x) { return x.id === borrarId && x.usuario_email === email; });
    if (g) { g.estado_activo = false; guardar(todos); }
    if (editId === borrarId) salirDeEdicion();
    $('confirmar').close(); render(); SGG.estado('Movimiento eliminado.', true);
  });

  $('salir').addEventListener('click', function () {
    localStorage.removeItem('usuarioActivo'); location.replace('index.html');
  });

  llenarCategorias();
  render();
})();
