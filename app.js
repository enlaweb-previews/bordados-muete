/* Demo Bordados Muete: catálogo público + acceso de Yuly (registro de ventas y tablero). */
(function () {
  'use strict';
  var C = window.BM_CONFIG, BASE = document.body.getAttribute('data-base') || '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var pesos = function (n) { return '$ ' + Math.round(n || 0).toLocaleString('es-CO'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ICO_WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z"/></svg>';
  var ICO_SH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';

  function urlProducto(p) { return C.SITIO + 'p/' + p.id + '/'; }
  function waPedido(p) {
    var t = 'Hola, ' + C.NEGOCIO + '. Me interesa el *' + p.nombre + '* (' + pesos(p.precio) + '). ¿Está disponible?\n' + urlProducto(p);
    return 'https://wa.me/' + C.WHATSAPP + '?text=' + encodeURIComponent(t);
  }
  function compartir(p) {
    var url = p ? urlProducto(p) : C.SITIO, titulo = p ? p.nombre + ' – ' + pesos(p.precio) : C.NEGOCIO;
    if (navigator.share) { navigator.share({ title: titulo, text: titulo, url: url }).catch(function () {}); return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(titulo + '\n' + url), '_blank');
  }
  function toast(msg, ms) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, ms || 2600); }
  window.BM = { compartir: function (id) { compartir(C.PRODUCTOS.filter(function (p) { return p.id === id; })[0]); } };

  function fichaHTML(p, enlace) {
    var foto = '<img src="' + (/^https?:\/\//.test(p.imagen) ? '' : BASE) + p.imagen + '" alt="' + esc(p.nombre) + '" loading="lazy" width="960" height="1200">';
    return '<article class="ficha"><div class="foto">' + (enlace ? '<a href="' + BASE + 'p/' + p.id + '/">' + foto + '</a>' : foto) + '</div>' +
      '<div class="info"><h3>' + esc(p.nombre) + '</h3><div class="precio">' + pesos(p.precio) + '</div><p class="desc">' + esc(p.descripcion) + '</p>' +
      '<div class="fila-btn"><a class="btn btn-wa" href="' + waPedido(p) + '" target="_blank" rel="noopener">' + ICO_WA + 'Pedir</a>' +
      '<button class="btn btn-borde" type="button" onclick="BM.compartir(\'' + p.id + '\')">' + ICO_SH + 'Compartir</button></div>' +
      (enlace && !p.dinamico ? '<a class="volver" href="' + BASE + 'p/' + p.id + '/">Ver ficha del producto ›</a>' : '') + '</div></article>';
  }

  // ---------- Catálogo ----------
  var cont = $('#fichas');
  var solo = document.body.getAttribute('data-producto');
  var catalogo = C.PRODUCTOS.slice();
  function pintarCatalogo() {
    if (!cont) return;
    var lista = catalogo.filter(function (p) { return !solo || p.id === solo; });
    cont.innerHTML = lista.length ? lista.map(function (p) { return fichaHTML(p, !solo); }).join('') : '<p style="text-align:center;color:var(--gris)">Producto no disponible.</p>';
  }
  function imgRel(p, campo) {
    var f = String(p.imagen || '');
    if (/^https?:\/\//.test(f)) { var i = f.indexOf('/img/'); if (i >= 0) f = f.slice(i + 1); else return f; }
    if (!f) { var st = C.PRODUCTOS.filter(function (x) { return x.id === p.id; })[0]; f = st ? st[campo] : 'img/logo.jpg'; }
    if (campo === 'miniatura') f = f.replace(/\.jpg$/, '-sm.jpg');
    return f;
  }
  // Productos en vivo desde la hoja PRODUCTOS (acción pública «catalogo»); si la API tarda o falla, queda el catálogo estático.
  function cargarCatalogo() {
    if (!C.API_URL || !window.fetch) return;
    var ctrl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    fetch(C.API_URL + (C.API_URL.indexOf('?') < 0 ? '?' : '&') + 'accion=catalogo', ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { return r.json(); })
      .then(function (j) {
        clearTimeout(t);
        if (!j || !j.ok || !j.productos) return;
        catalogo = j.productos.map(function (p) {
          var st = C.PRODUCTOS.filter(function (x) { return x.id === p.id; })[0] || {};
          return { id: p.id, nombre: p.nombre, precio: p.precio, descripcion: p.descripcion || st.descripcion || 'Bordado personalizado en Yopal.',
            imagen: imgRel(p, 'imagen'), miniatura: imgRel(p, 'miniatura'), dinamico: !st.id };
        });
        try { localStorage.setItem('bm_catalogo', JSON.stringify(catalogo)); } catch (e) {}
        pintarCatalogo();
        if (solo && !catalogo.some(function (p) { return p.id === solo; })) document.title = 'Producto no disponible | ' + C.NEGOCIO;
      }).catch(function () { clearTimeout(t); });
  }
  try { var guardadoCat = JSON.parse(localStorage.getItem('bm_catalogo') || 'null'); if (guardadoCat && guardadoCat.length) catalogo = guardadoCat; } catch (e) {}
  pintarCatalogo();
  cargarCatalogo();
  var bc = $('#btn-compartir-sitio'); if (bc) bc.onclick = function () { compartir(null); };
  var bw = $('#btn-wa-general'); if (bw) bw.href = 'https://wa.me/' + C.WHATSAPP + '?text=' + encodeURIComponent('Hola, ' + C.NEGOCIO + '. Quiero información sobre sus ponchos bordados.');

  // ---------- Acceso Yuly ----------
  var modal = $('#modal-pin'); if (!modal) return;
  var vistaPub = $('#publico'), vistaAdm = $('#admin');
  function pin() { return sessionStorage.getItem('bm_pin') || ''; }
  function api(datos) {
    if (!C.API_URL) return Promise.reject(new Error('La demo aún no está conectada a Google Sheets (falta la URL de Apps Script en config.js).'));
    datos.pin = pin();
    return fetch(C.API_URL, { method: 'POST', body: JSON.stringify(datos), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) { if (j.error === 'PIN incorrecto' && !vistaAdm.hidden) salir(); throw new Error(j.error || 'Error'); } return j; });
  }
  function abrirPin() { modal.hidden = false; $('#pin').value = ''; $('#pin-error').textContent = ''; setTimeout(function () { $('#pin').focus(); }, 50); }
  function salir() { sessionStorage.removeItem('bm_pin'); location.hash = ''; }
  $('#btn-acceso').onclick = function () { location.hash = 'admin'; };
  $('#pin-cancelar').onclick = function () { modal.hidden = true; if (!pin()) location.hash = ''; };
  $('#pin-form').onsubmit = function (e) {
    e.preventDefault(); var v = $('#pin').value.trim(), b = $('#pin-entrar');
    if (!/^\d{4,8}$/.test(v)) { $('#pin-error').textContent = 'Escriba el PIN de 4 dígitos.'; return; }
    sessionStorage.setItem('bm_pin', v); b.disabled = true; $('#pin-error').textContent = 'Verificando…';
    api({ accion: 'productos' }).then(function () { modal.hidden = true; mostrar(); })
      .catch(function (err) { sessionStorage.removeItem('bm_pin'); $('#pin-error').textContent = err.message; })
      .then(function () { b.disabled = false; });
  };
  $('#btn-salir').onclick = salir;
  function mostrar() {
    var adm = location.hash === '#admin';
    if (adm && !pin()) { abrirPin(); return; }
    vistaPub.hidden = adm; vistaAdm.hidden = !adm; modal.hidden = true; window.scrollTo(0, 0);
    if (adm) pestana(sessionStorage.getItem('bm_tab') || 'registrar');
  }
  window.addEventListener('hashchange', mostrar);

  // Pestañas
  document.querySelectorAll('.tab').forEach(function (t) { t.onclick = function () { pestana(t.getAttribute('data-tab')); }; });
  function pestana(n) {
    sessionStorage.setItem('bm_tab', n);
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === n); });
    $('#v-registrar').hidden = n !== 'registrar'; $('#v-tablero').hidden = n !== 'tablero';
    if (n === 'tablero') cargarTablero();
  }

  // ---------- Registrar venta ----------
  var F = { productoId: null, cantidad: 1, medioPago: null, tipoPago: null };
  $('#sel-prod').innerHTML = C.PRODUCTOS.map(function (p) {
    return '<button type="button" class="op" data-id="' + p.id + '"><img src="' + BASE + p.miniatura + '" alt=""><div>' + esc(p.nombre) + '<b>' + pesos(p.precio) + '</b></div></button>';
  }).join('');
  function grupo(sel, campo) {
    document.querySelectorAll(sel).forEach(function (b) {
      b.onclick = function () { F[campo] = b.getAttribute('data-v') || b.getAttribute('data-id'); document.querySelectorAll(sel).forEach(function (x) { x.classList.toggle('on', x === b); }); calcular(); };
    });
  }
  grupo('#sel-prod .op', 'productoId'); grupo('#medios .chip', 'medioPago'); grupo('#tipos .chip', 'tipoPago');
  var inCant = $('#cantidad');
  $('#menos').onclick = function () { inCant.value = Math.max(1, (parseInt(inCant.value, 10) || 1) - 1); calcular(); };
  $('#mas').onclick = function () { inCant.value = Math.min(500, (parseInt(inCant.value, 10) || 0) + 1); calcular(); };
  inCant.oninput = calcular;
  function calcular() {
    var p = C.PRODUCTOS.filter(function (x) { return x.id === F.productoId; })[0], n = Math.max(1, parseInt(inCant.value, 10) || 1);
    F.cantidad = n; var total = p ? p.precio * n : 0, abono = F.tipoPago === 'Anticipo 50 %' ? Math.round(total / 2) : total;
    $('#r-total').textContent = pesos(total); $('#r-abono').textContent = pesos(abono); $('#r-saldo').textContent = pesos(total - abono);
  }
  $('#form-venta').onsubmit = function (e) {
    e.preventDefault();
    var falta = !F.productoId ? 'Elija el producto.' : !$('#cliente').value.trim() ? 'Escriba el nombre del cliente.' :
      ($('#celular').value.replace(/\D/g, '').length && $('#celular').value.replace(/\D/g, '').length !== 10) ? 'El celular debe tener 10 dígitos.' :
      !F.medioPago ? 'Elija el medio de pago.' : !F.tipoPago ? 'Elija si es anticipo o pago total.' : '';
    if (falta) { toast(falta); return; }
    var b = $('#btn-guardar'); b.disabled = true; b.textContent = 'Guardando…';
    api({ accion: 'registrarVenta', productoId: F.productoId, cantidad: F.cantidad, cliente: $('#cliente').value, celular: $('#celular').value,
      medioPago: F.medioPago, tipoPago: F.tipoPago, nota: $('#nota').value })
      .then(function (j) {
        toast('✔ Venta guardada: ' + j.venta.cantidad + ' × ' + j.venta.producto + ' · ' + pesos(j.venta.total), 3500);
        $('#form-venta').reset(); inCant.value = 1; F = { productoId: null, cantidad: 1, medioPago: null, tipoPago: null };
        document.querySelectorAll('#form-venta .on').forEach(function (x) { x.classList.remove('on'); }); calcular(); window.scrollTo(0, 0);
      })
      .catch(function (err) { toast(err.message, 4000); })
      .then(function () { b.disabled = false; b.textContent = 'Guardar venta'; });
  };

  // ---------- Tablero ----------
  function cargarTablero() {
    var t = $('#tablero'); t.innerHTML = '<p class="cargando">Cargando cifras…</p>';
    api({ accion: 'tablero' }).then(pintar).catch(function (err) { t.innerHTML = '<div class="aviso">' + esc(err.message) + '</div>'; });
  }
  function fechaCorta(s) { var d = new Date(s); return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }); }
  function kpi(nom, o) { return '<div class="kpi"><small>' + nom + '</small><b>' + pesos(o.total) + '</b><span>' + o.unidades + ' und · ' + o.ventas + ' ventas</span></div>'; }
  function waCliente(c, txt) { return 'https://wa.me/57' + c + '?text=' + encodeURIComponent(txt); }
  function pintar(j) {
    var R = j.resumen, max = Math.max.apply(null, j.dias.map(function (d) { return d.total; }).concat([1]));
    var maxP = Math.max.apply(null, j.porProducto.map(function (p) { return p.total30; }).concat([1]));
    var h = '<div class="kpis">' + kpi('Hoy', R.hoy) + kpi('Esta semana', R.semana) + kpi('Este mes', R.mes) + kpi('Mes anterior', R.mesAnterior) + '</div>';
    h += '<div class="panel saldo"><h3>Saldo pendiente por cobrar</h3><div class="monto">' + pesos(j.saldoPendiente) + '</div><small>' + j.pendientes.length + ' ventas con solo el anticipo</small>';
    h += j.pendientes.map(function (v) {
      return '<div class="item"><div class="izq"><b>' + esc(v.cliente) + '</b><small>' + v.cantidad + ' × ' + esc(v.producto) + ' · ' + fechaCorta(v.fecha) + '</small></div>' +
        '<div class="der"><b>' + pesos(v.saldo) + '</b><br><button class="btn btn-vino btn-sm" data-pagar="' + esc(v.id) + '">Marcar pagada</button></div></div>';
    }).join('') + '</div>';
    h += '<div class="panel"><h3>Ventas de los últimos 14 días</h3><div class="cols">' + j.dias.map(function (d, i) {
      return '<div class="' + (i === j.dias.length - 1 ? 'hoy' : '') + '" style="height:' + Math.round(d.total / max * 100) + '%" title="' + d.dia + ': ' + pesos(d.total) + '"></div>';
    }).join('') + '</div><div class="ejes">' + j.dias.map(function (d) { return '<span>' + Number(d.dia.slice(8)) + '</span>'; }).join('') + '</div></div>';
    h += '<div class="panel"><h3>Por producto (últimos 30 días)</h3><div class="barras">' + j.porProducto.map(function (p) {
      return '<div style="margin:8px 0 2px;font-size:14.5px"><b>' + esc(p.producto) + '</b></div><div class="b"><span>' + p.unidades30 + ' und</span><i style="width:' + Math.round(p.total30 / maxP * 100) + '%"></i><span class="v">' + pesos(p.total30) + '</span></div>' +
        '<small style="color:var(--gris)">Desde el inicio: ' + p.unidades + ' und · ' + pesos(p.total) + '</small>';
    }).join('') + '</div></div>';
    if (j.medios30.length) {
      var maxM = Math.max.apply(null, j.medios30.map(function (m) { return m.total; }));
      h += '<div class="panel"><h3>Dinero recibido por medio de pago (últimos 30 días)</h3><div class="barras">' + j.medios30.sort(function (a, b) { return b.total - a.total; }).map(function (m) {
        return '<div style="font-size:14px;margin-top:6px">' + esc(m.medio) + '</div><div class="b" style="grid-template-columns:1fr 96px"><i style="width:' + Math.round(m.total / maxM * 100) + '%"></i><span class="v">' + pesos(m.total) + '</span></div>';
      }).join('') + '</div></div>';
    }
    h += '<div class="panel"><h3>Últimas 10 ventas</h3>' + j.ultimas.map(function (v) {
      return '<div class="item"><div class="izq"><b>' + esc(v.cliente) + '</b><small>' + v.cantidad + ' × ' + esc(v.producto) + '<br>' + fechaCorta(v.fecha) + ' · ' + esc(v.medioPago) + '</small></div>' +
        '<div class="der"><b>' + pesos(v.total) + '</b><br>' + (v.saldo > 0 ? '<span class="tag pend">Debe ' + pesos(v.saldo) + '</span>' : '<span class="tag ok">Pagada</span>') + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="panel"><h3>Clientes (' + j.clientes.length + ')</h3>' + j.clientes.map(function (c) {
      return '<div class="item"><div class="izq"><b>' + esc(c.nombre) + '</b><small>' + c.compras + ' compras · ' + c.unidades + ' und · ' + pesos(c.total) + (c.saldo > 0 ? ' · debe ' + pesos(c.saldo) : '') + '</small></div>' +
        '<div class="der">' + (c.celular ? '<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="' + waCliente(c.celular, 'Hola, ' + c.nombre.split(' ')[0] + '. Te saluda Yuly de ' + C.NEGOCIO + '. ') + '">' + ICO_WA + '</a>' : '') + '</div></div>';
    }).join('') + '</div>';
    h += '<p style="text-align:center;color:var(--gris);font-size:13px">Actualizado: ' + fechaCorta(j.generado) + ' · <a href="#" id="recargar">Actualizar</a></p>';
    var t = $('#tablero'); t.innerHTML = h;
    $('#recargar').onclick = function (e) { e.preventDefault(); cargarTablero(); };
    t.querySelectorAll('[data-pagar]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('¿Confirmar que el cliente pagó el saldo?')) return;
        b.disabled = true; b.textContent = 'Guardando…';
        api({ accion: 'marcarPagada', id: b.getAttribute('data-pagar') }).then(function () { toast('✔ Venta marcada como pagada'); cargarTablero(); })
          .catch(function (err) { toast(err.message, 4000); b.disabled = false; b.textContent = 'Marcar pagada'; });
      };
    });
  }
  calcular(); mostrar();
})();
