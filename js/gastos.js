/* RF-05 a RF-09: CRUD de gastos con baja lógica, ligado al usuario activo. */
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
  $('saludo').textContent = 'Sesión de ' + usuario.nombre + ' ' + usuario.apellido + ' (' + usuario.email + ')';

  var CLAVE = 'gastos_sgg', editId = null, borrarId = null;
  var moneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

  function leer() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { return []; }
  }
  function guardar(lista) { localStorage.setItem(CLAVE, JSON.stringify(lista)); }
  /* RF-06: solo gastos del usuario activo y con estado_activo en true. */
  function mios() {
    return leer().filter(function (g) { return g.usuario_email === email && g.estado_activo === true; });
  }
  function fechaTxt(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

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
    var lista = mios().sort(function (a, b) { return b.fecha.localeCompare(a.fecha); });
    var cuerpo = $('lista'); cuerpo.textContent = '';
    var total = 0;
    lista.forEach(function (g) {
      total += g.monto;
      var tr = document.createElement('tr');
      celda(tr, fechaTxt(g.fecha)); celda(tr, g.categoria); celda(tr, g.descripcion);
      celda(tr, moneda.format(g.monto), 'num');
      var td = document.createElement('td'); td.className = 'acciones';
      td.appendChild(boton('Editar', 'Editar gasto: ' + g.descripcion, function () { editar(g.id); }));
      td.appendChild(boton('Eliminar', 'Eliminar gasto: ' + g.descripcion, function () { pedirBorrado(g.id); }));
      tr.appendChild(td); cuerpo.appendChild(tr);
    });
    /* RF-09: total dinámico sobre registros activos. */
    $('total').textContent = moneda.format(total);
    $('cantidad').textContent = lista.length + (lista.length === 1 ? ' gasto activo' : ' gastos activos');
    $('vacio').hidden = lista.length > 0;
  }

  function salirDeEdicion() {
    editId = null; $('gastoForm').reset();
    ['monto', 'fecha', 'categoria', 'descripcion'].forEach(function (c) { SGG.setError(c, ''); });
    $('guardar').textContent = 'Guardar gasto'; $('cancelar').hidden = true;
    $('form-titulo').textContent = 'Cargar un gasto';
  }

  /* RF-05 y RF-07: alta y edición. */
  $('gastoForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var raw = $('monto').value, monto = Number(raw);
    var fecha = $('fecha').value, cat = $('categoria').value, desc = $('descripcion').value.trim();
    var ok = [
      SGG.setError('monto', raw === '' ? 'Ingresá el monto.' : !(monto > 0) ? 'El monto debe ser mayor a cero.' : ''),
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
      g.monto = monto; g.fecha = fecha; g.categoria = cat; g.descripcion = desc;
      SGG.estado('Gasto actualizado.', true);
    } else {
      todos.push({ id: 'g' + Date.now() + Math.random().toString(36).slice(2, 6), usuario_email: email,
        monto: monto, fecha: fecha, categoria: cat, descripcion: desc, estado_activo: true });
      SGG.estado('Gasto guardado.', true);
    }
    guardar(todos); salirDeEdicion(); render();
  });

  function editar(id) {
    var g = mios().find(function (x) { return x.id === id; });
    if (!g) return;
    editId = id;
    $('monto').value = g.monto; $('fecha').value = g.fecha; $('categoria').value = g.categoria; $('descripcion').value = g.descripcion;
    $('guardar').textContent = 'Guardar cambios'; $('cancelar').hidden = false;
    $('form-titulo').textContent = 'Editar gasto';
    $('monto').focus(); $('gastoForm').scrollIntoView({ block: 'center' });
  }
  $('cancelar').addEventListener('click', function () { salirDeEdicion(); SGG.estado('', true); });

  /* RF-08: baja lógica con confirmación (nunca se borra el objeto). */
  function pedirBorrado(id) {
    var g = mios().find(function (x) { return x.id === id; });
    if (!g) return;
    borrarId = id;
    $('conf-detalle').textContent = g.descripcion + ' (' + moneda.format(g.monto) + ', ' + fechaTxt(g.fecha) + ')';
    $('confirmar').showModal();
  }
  $('conf-no').addEventListener('click', function () { $('confirmar').close(); });
  $('conf-si').addEventListener('click', function () {
    var todos = leer();
    var g = todos.find(function (x) { return x.id === borrarId && x.usuario_email === email; });
    if (g) { g.estado_activo = false; guardar(todos); }
    if (editId === borrarId) salirDeEdicion();
    $('confirmar').close(); render(); SGG.estado('Gasto eliminado.', true);
  });

  $('salir').addEventListener('click', function () {
    localStorage.removeItem('usuarioActivo'); location.replace('index.html');
  });

  render();
})();
