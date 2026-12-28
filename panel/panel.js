/* Bordados Muete · Panel privado (PIN, ventas, cuentas por fecha, CRM y productos). */
(function () {
  'use strict';
  var C = window.BM_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var pesos = function (n) { return '$ ' + Math.round(n || 0).toLocaleString('es-CO'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var MEDIOS = ['Nequi', 'Llave Bancolombia', 'Daviplata', 'Efectivo'];

  var S = {
    pin: '', tab: 'ventas', datos: null, datosTs: 0, cargando: null,
    modo: 'hoy', desde: '', hasta: '', dia: '', mes: '', diaSel: '',
    buscar: '', editProd: null, mostrarForm: false,
    F: { productoId: null, cantidad: 1, medioPago: null, tipoPago: null }
  };

  function toast(msg, ms) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, ms || 2800); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function hoyIso() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function sumarDias(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function fechaCorta(iso) { var d = new Date(iso + 'T12:00:00'); return DIAS[d.getDay()] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3); }
  function fechaLarga(iso) { var d = new Date(iso + 'T12:00:00'); return d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear(); }
  function nombreMes(m) { return MESES[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4); }
  function mesAnterior(m) { var y = Number(m.slice(0, 4)), mm = Number(m.slice(5, 7)); return mm === 1 ? (y - 1) + '-12' : y + '-' + (mm - 1 < 10 ? '0' : '') + (mm - 1); }
  function finMes(m) { var y = Number(m.slice(0, 4)), mm = Number(m.slice(5, 7)); var u = new Date(y, mm, 0).getDate(); return m + '-' + (u < 10 ? '0' : '') + u; }
  function hora(f) { return String(f || '').slice(11, 16); }
  function esNN(n) { return /^cliente\s*nn\b/i.test(String(n || '').trim()); }
  function fotoProd(p) {
    var f = String((p && p.imagen) || '');
    if (/^https?:\/\//.test(f)) return f;
    if (f) return '../' + f.replace(/^(\.\.\/)+/, '');
    var st = (C.PRODUCTOS || []).filter(function (x) { return x.id === (p && p.id); })[0];
    if (st) return '../' + st.miniatura;
    return '../img/logo.jpg';
  }

  // ---------- API ----------
  function api(datos) {
    if (!C.API_URL) return Promise.reject(new Error('Falta la URL de Apps Script en config.js.'));
    datos.pin = S.pin;
    return fetch(C.API_URL, { method: 'POST', body: JSON.stringify(datos), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { if (j.error === 'PIN incorrecto' && !$('#app').hidden) salir(); throw new Error(j.error || 'Error'); }
        return j;
      });
  }

  // ---------- Caché local (SWR) ----------
  var CLAVE = 'bm_panel_datos_v2';
  function leerCache() { try { return JSON.parse(ls(CLAVE) || 'null'); } catch (e) { return null; } }
  function guardarCache() { try { ls(CLAVE, JSON.stringify({ ts: S.datosTs, datos: S.datos })); } catch (e) {} }
  function estadoCache(txt) { var e = $('#estado-cache'); if (!txt) { e.hidden = true; return; } e.hidden = false; e.textContent = txt; }
  function horaTs(ts) { return new Date(ts).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }); }

  /** Carga datos: pinta de inmediato lo guardado y refresca en segundo plano. */
  function cargarDatos(forzar) {
    if (S.cargando && !forzar) return S.cargando;
    if (!S.datos) {
      var c = leerCache();
      if (c && c.datos) { S.datos = c.datos; S.datosTs = c.ts; }
    }
    if (S.datos) { estadoCache('Actualizando…'); }
    var t0 = performance.now();
    S.cargando = api({ accion: 'datos' }).then(function (j) {
      S.datos = j; S.datosTs = Date.now(); guardarCache();
      S.ultimaCargaMs = Math.round(performance.now() - t0);
      estadoCache('Actualizado ' + horaTs(S.datosTs));
      pintar();
      return j;
    }).catch(function (err) {
      if (S.datos) { estadoCache('Sin conexión · datos de ' + horaTs(S.datosTs)); toast(err.message, 3500); }
      else { $('#vista').innerHTML = '<div class="vacio">' + esc(err.message) + '</div>'; }
    }).then(function (r) { S.cargando = null; return r; });
    return S.cargando;
  }

  // ---------- PIN ----------
  var digitos = '';
  function pintarPuntos() { $$('#puntos i').forEach(function (p, i) { p.classList.toggle('on', i < digitos.length); }); }
  function armarTeclado() {
    var t = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    $('#teclado').innerHTML = t.map(function (k) { return k ? '<button type="button" data-k="' + k + '"' + (k === '⌫' ? ' class="sin" aria-label="Borrar"' : ' aria-label="Número ' + k + '"') + '>' + k + '</button>' : '<span></span>'; }).join('');
    $('#teclado').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var k = b.getAttribute('data-k');
      if (k === '⌫') digitos = digitos.slice(0, -1);
      else if (digitos.length < 4) digitos += k;
      $('#pin-error').textContent = ''; pintarPuntos();
      if (digitos.length === 4) verificar();
    };
    document.addEventListener('keydown', function (e) {
      if ($('#pin').hidden) return;
      if (/^\d$/.test(e.key) && digitos.length < 4) { digitos += e.key; pintarPuntos(); if (digitos.length === 4) verificar(); }
      if (e.key === 'Backspace') { digitos = digitos.slice(0, -1); pintarPuntos(); }
    });
  }
  function verificar() {
    var intento = digitos;
    $('#pin-error').textContent = 'Verificando…';
    S.pin = intento;
    api({ accion: 'productos' }).then(function () {
      ls('bm_pin', intento); entrar();
    }).catch(function (err) {
      S.pin = ''; digitos = ''; pintarPuntos();
      $('#puntos').classList.add('mal'); setTimeout(function () { $('#puntos').classList.remove('mal'); }, 400);
      $('#pin-error').textContent = err.message === 'PIN incorrecto' ? 'PIN incorrecto. Intente de nuevo.' : err.message;
    });
  }
  function entrar() {
    $('#pin').hidden = true; $('#app').hidden = false; $('#tabs').hidden = false;
    S.tab = sessionStorage.getItem('bm_panel_tab') || 'ventas';
    pintarTabs();
    if (S.datos) pintar(); else $('#vista').innerHTML = '<p class="cargando">Cargando…</p>';
    cargarDatos();
  }
  function salir() {
    ls('bm_pin', null); ls(CLAVE, null); S.pin = ''; S.datos = null; digitos = ''; pintarPuntos();
    $('#pin-error').textContent = ''; $('#app').hidden = true; $('#tabs').hidden = true; $('#pin').hidden = false;
  }
  $('#salir').onclick = salir;

  // ---------- Pestañas ----------
  var TITULOS = { ventas: 'Ventas', cuentas: 'Cuentas', crm: 'CRM · Clientes', productos: 'Productos' };
  function pintarTabs() {
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === S.tab); });
    $('#top-titulo').textContent = TITULOS[S.tab];
  }
  $('#tabs').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    S.tab = b.getAttribute('data-tab'); sessionStorage.setItem('bm_panel_tab', S.tab);
    pintarTabs(); pintar(); window.scrollTo(0, 0);
    // Refresco suave en segundo plano si los datos tienen más de 60 s.
    if (Date.now() - S.datosTs > 60000) cargarDatos();
  };
  function pintar() {
    if ($('#app').hidden) return;
    var v = $('#vista');
    if (!S.datos) return;
    if (S.tab === 'ventas') v.innerHTML = vVentas();
    else if (S.tab === 'cuentas') v.innerHTML = vCuentas();
    else if (S.tab === 'crm') v.innerHTML = vCRM();
    else v.innerHTML = vProductos();
    enlazar();
  }

  function productosActivos() { return (S.datos && S.datos.productos) || []; }
  function ventasTodas() { return (S.datos && S.datos.ventas) || []; }

  // ---------- Ventas ----------
  function vVentas() {
    var hoy = hoyIso(), F = S.F;
    var h = '<form id="form-venta" class="card" autocomplete="off" novalidate>';
    h += '<label class="t">1. Producto</label><div class="sel-prod" id="sel-prod">' + productosActivos().map(function (p) {
      return '<button type="button" class="op' + (F.productoId === p.id ? ' on' : '') + '" data-id="' + esc(p.id) + '"><img src="' + esc(fotoProd(p)) + '" alt="" loading="lazy"><div>' + esc(p.nombre) + '<b>' + pesos(p.precio) + '</b></div></button>';
    }).join('') + '</div>';
    h += '<label class="t" for="cantidad">2. Cantidad</label><div class="cant"><button type="button" id="menos" aria-label="Menos">−</button><input id="cantidad" type="number" inputmode="numeric" min="1" max="500" value="' + F.cantidad + '"><button type="button" id="mas" aria-label="Más">+</button></div>';
    h += '<label class="t" for="fecha-venta">3. Fecha de la venta</label><input class="campo" id="fecha-venta" type="date" max="' + hoy + '" value="' + esc(F.fecha || hoy) + '"><p class="ayuda">Por defecto es hoy. Cámbiela si está anotando una venta de ayer o de otro día.</p>';
    h += '<label class="t" for="cliente">4. Cliente <span style="font-weight:400;color:var(--gris)">(opcional)</span></label><input class="campo" id="cliente" placeholder="Nombre del cliente (opcional)" maxlength="80" value="' + esc(F.cliente || '') + '">';
    h += '<div style="height:8px"></div><input class="campo" id="celular" type="tel" inputmode="numeric" placeholder="Celular 10 dígitos (opcional)" maxlength="13" value="' + esc(F.celular || '') + '"><p class="ayuda">Si deja el nombre vacío se guarda como «Cliente NN + fecha». Esas ventas no aparecen en el CRM.</p>';
    h += '<label class="t">5. Medio de pago</label><div class="chips" id="medios">' + MEDIOS.map(function (m) { return '<button type="button" class="chip' + (F.medioPago === m ? ' on' : '') + '" data-v="' + m + '">' + m + '</button>'; }).join('') + '</div>';
    h += '<label class="t">6. Tipo de pago</label><div class="chips" id="tipos"><button type="button" class="chip' + (F.tipoPago === 'Anticipo 50 %' ? ' on' : '') + '" data-v="Anticipo 50 %">Anticipo 50 %</button><button type="button" class="chip' + (F.tipoPago === 'Pago total' ? ' on' : '') + '" data-v="Pago total">Pago total</button></div>';
    h += '<label class="t" for="nota">Nota (opcional)</label><textarea class="campo" id="nota" rows="2" maxlength="300" placeholder="Ej.: bordar nombre, fecha de entrega">' + esc(F.nota || '') + '</textarea>';
    h += '<div class="total-caja"><div class="l"><span>Total</span><span class="grande" id="r-total">$ 0</span></div><div class="l"><span>Recibe hoy</span><b id="r-abono">$ 0</b></div><div class="l"><span>Saldo contra entrega</span><b id="r-saldo">$ 0</b></div></div>';
    h += '<button class="btn btn-vino" id="btn-guardar" type="submit">Guardar venta</button></form>';
    var lista = ventasTodas().filter(function (v) { return v.origen !== 'PRUEBA'; }).slice(0, 25);
    h += '<h2>Últimas ventas registradas</h2><p class="ayuda">Si registró una venta mal, toque «Anular». La fila queda guardada como ANULADA y deja de sumar.</p>';
    h += '<div class="card" id="lista-ventas">' + (lista.length ? lista.map(itemVenta).join('') : '<div class="vacio">Todavía no hay ventas.</div>') + '</div>';
    return h;
  }
  function itemVenta(v) {
    var pend = v.saldo > 0 && !v.anulada;
    return '<div class="item' + (v.anulada ? ' anulada' : '') + '" data-venta="' + esc(v.id) + '"><div class="izq"><b>' + esc(v.cliente) + '</b><small>' + v.cantidad + ' × ' + esc(v.producto) + '<br>' + fechaCorta(v.dia) + ' · ' + hora(v.fecha) + ' · ' + esc(v.medioPago) + (v.celular ? ' · ' + esc(v.celular) : '') + (v.nota ? '<br>' + esc(v.nota) : '') + (v.anulada && v.motivoAnulacion ? '<br>Motivo: ' + esc(v.motivoAnulacion) : '') + '</small></div>' +
      '<div class="der"><b>' + pesos(v.total) + '</b><br>' + (v.anulada ? '<span class="tag anul">ANULADA</span>' : pend ? '<span class="tag pend">Debe ' + pesos(v.saldo) + '</span>' : '<span class="tag ok">Pagada</span>') +
      (v.anulada ? '' : '<div class="acciones">' + (pend ? '<button type="button" class="btn btn-borde btn-sm" data-pagar="' + esc(v.id) + '">Marcar pagada</button>' : '') + '<button type="button" class="btn btn-anular btn-sm" data-anular="' + esc(v.id) + '">Anular</button></div>') + '</div></div>';
  }
  function calcular() {
    var p = productosActivos().filter(function (x) { return x.id === S.F.productoId; })[0];
    var n = Math.max(1, parseInt(($('#cantidad') || {}).value, 10) || 1); S.F.cantidad = n;
    var total = p ? p.precio * n : 0, abono = S.F.tipoPago === 'Anticipo 50 %' ? Math.round(total / 2) : total;
    if ($('#r-total')) { $('#r-total').textContent = pesos(total); $('#r-abono').textContent = pesos(abono); $('#r-saldo').textContent = pesos(total - abono); }
  }
  function leerForm() {
    if (!$('#form-venta')) return;
    S.F.fecha = $('#fecha-venta').value; S.F.cliente = $('#cliente').value; S.F.celular = $('#celular').value; S.F.nota = $('#nota').value;
  }

  function anular(id) {
    var v = ventasTodas().filter(function (x) { return x.id === id; })[0];
    if (!v) return;
    if (!confirm('¿Anular esta venta?\n' + v.cliente + ' · ' + v.cantidad + ' × ' + v.producto + ' · ' + pesos(v.total) + '\nDejará de sumar en cuentas y CRM.')) return;
    var motivo = prompt('Motivo de la anulación (opcional):', '');
    if (motivo === null) motivo = '';
    api({ accion: 'anularVenta', id: id, motivo: motivo }).then(function () {
      v.anulada = true; v.motivoAnulacion = motivo; guardarCache(); pintar();
      toast('✔ Venta anulada');
      cargarDatos(true);
    }).catch(function (err) { toast(err.message, 4000); });
  }

  // ---------- Cuentas ----------
  function periodo() {
    var hoy = hoyIso(), m = S.modo;
    if (m === 'ayer') { var a = sumarDias(hoy, -1); return { tipo: 'dia', desde: a, hasta: a, etiqueta: 'Ayer · ' + fechaLarga(a) }; }
    if (m === 'dia') { var x = S.dia || hoy; return { tipo: 'dia', desde: x, hasta: x, etiqueta: fechaLarga(x) }; }
    if (m === '7d') { var d7 = sumarDias(hoy, -6); return { tipo: 'rango', desde: d7, hasta: hoy, etiqueta: 'Últimos 7 días · ' + fechaCorta(d7) + ' – ' + fechaCorta(hoy) }; }
    if (m === 'rango') {
      var de = S.desde || sumarDias(hoy, -6), ha = S.hasta || hoy;
      if (de > ha) { var t = de; de = ha; ha = t; }
      if (de === ha) return { tipo: 'dia', desde: de, hasta: ha, etiqueta: fechaLarga(de) };
      return { tipo: 'rango', desde: de, hasta: ha, etiqueta: 'Del ' + fechaCorta(de) + ' al ' + fechaCorta(ha) };
    }
    if (m === 'mes') { var mm = S.mes || hoy.slice(0, 7); return { tipo: 'mes', mes: mm, desde: mm + '-01', hasta: finMes(mm), etiqueta: nombreMes(mm) }; }
    return { tipo: 'dia', desde: hoy, hasta: hoy, etiqueta: 'Hoy · ' + fechaLarga(hoy) };
  }
  function resumen(desde, hasta) {
    var r = { ventas: 0, unidades: 0, total: 0, cobrado: 0, saldo: 0, anuladas: 0 }, dias = {}, medios = {}, prods = {}, lista = [];
    ventasTodas().forEach(function (v) {
      if (v.dia < desde || v.dia > hasta || v.origen === 'PRUEBA') return;
      lista.push(v);
      if (v.anulada) { r.anuladas++; return; }
      r.ventas++; r.unidades += v.cantidad; r.total += v.total; r.cobrado += v.abonado; r.saldo += v.saldo;
      var d = dias[v.dia] || (dias[v.dia] = { dia: v.dia, ventas: 0, unidades: 0, total: 0 });
      d.ventas++; d.unidades += v.cantidad; d.total += v.total;
      var mp = medios[v.medioPago] || (medios[v.medioPago] = { medio: v.medioPago, ventas: 0, total: 0 });
      mp.ventas++; mp.total += v.total;
      var pp = prods[v.productoId] || (prods[v.productoId] = { producto: v.producto, ventas: 0, unidades: 0, total: 0 });
      pp.ventas++; pp.unidades += v.cantidad; pp.total += v.total;
    });
    var vals = function (o) { return Object.keys(o).map(function (k) { return o[k]; }); };
    r.dias = vals(dias).sort(function (a, b) { return a.dia < b.dia ? 1 : -1; });
    r.medios = vals(medios).sort(function (a, b) { return b.total - a.total; });
    r.productos = vals(prods).sort(function (a, b) { return b.total - a.total; });
    r.lista = lista;
    return r;
  }
  function vCuentas() {
    var hoy = hoyIso(), modo = S.modo, P = periodo();
    var atajo = function (k, txt) { var on = modo === k || (k === 'rango' && modo === 'dia'); return '<button type="button" data-modo="' + k + '" class="' + (on ? 'on' : '') + '">' + txt + '</button>'; };
    var h = '<div class="atajos" id="atajos">' + atajo('hoy', 'Hoy') + atajo('ayer', 'Ayer') + atajo('7d', '7 días') + atajo('rango', 'Rango') + atajo('mes', 'Mes') + '</div>';
    if (modo === 'rango' || modo === 'dia') {
      var de = modo === 'dia' ? (S.dia || hoy) : (S.desde || sumarDias(hoy, -6)), ha = modo === 'dia' ? de : (S.hasta || hoy);
      h += '<div class="card"><div class="dos"><div><label for="c-desde">Desde</label><input id="c-desde" class="campo" type="date" value="' + esc(de) + '"></div>' +
        '<div><label for="c-hasta">Hasta</label><input id="c-hasta" class="campo" type="date" value="' + esc(ha) + '"></div></div>' +
        '<label for="c-dia">O consulte un solo día</label><input id="c-dia" class="campo" type="date" value="' + (modo === 'dia' ? esc(S.dia || hoy) : '') + '"><p class="ayuda">Para ver un día anterior (por ejemplo, para hacer las cuentas al día siguiente), ponga la misma fecha en «Desde» y «Hasta» o elíjala en «un solo día».</p></div>';
    }
    if (modo === 'mes') {
      var meses = {}; ventasTodas().forEach(function (v) { meses[v.dia.slice(0, 7)] = 1; }); meses[hoy.slice(0, 7)] = 1;
      var sel = S.mes || hoy.slice(0, 7);
      h += '<div class="card"><label for="c-mes">Mes</label><select id="c-mes" class="campo">' + Object.keys(meses).sort().reverse().map(function (m) { return '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + esc(nombreMes(m)) + '</option>'; }).join('') + '</select></div>';
    }
    var R = resumen(P.desde, P.hasta);
    h += '<p class="periodo" id="periodo">' + esc(P.etiqueta) + '</p>';
    h += '<div class="kpis" id="kpis"><div class="kpi osc"><small>Total vendido</small><b id="k-total">' + pesos(R.total) + '</b><span>' + R.ventas + ' ventas · ' + R.unidades + ' und</span></div>' +
      '<div class="kpi"><small>Cobrado (abonado)</small><b id="k-cobrado">' + pesos(R.cobrado) + '</b><span>Dinero recibido</span></div>' +
      '<div class="kpi"><small>Saldo por cobrar</small><b id="k-saldo">' + pesos(R.saldo) + '</b><span>Anticipos pendientes</span></div>' +
      '<div class="kpi"><small>Ventas anuladas</small><b id="k-anul">' + R.anuladas + '</b><span>No suman en los totales</span></div></div>';

    if (P.tipo === 'mes') {
      var pm = mesAnterior(P.mes), A = resumen(pm + '-01', finMes(pm));
      h += '<h2>Comparativo con el mes anterior</h2><div class="card" id="comparativo"><table><thead><tr><th></th><th class="num">' + esc(nombreMes(pm)) + '</th><th class="num">' + esc(nombreMes(P.mes)) + '</th><th class="num">Diferencia</th></tr></thead><tbody>' +
        filaComp('Total vendido', A.total, R.total, true) + filaComp('Cobrado', A.cobrado, R.cobrado, true) + filaComp('Ventas', A.ventas, R.ventas, false) + filaComp('Unidades', A.unidades, R.unidades, false) + '</tbody></table></div>';
    } else if (P.tipo === 'dia') {
      var ant = sumarDias(P.desde, -1), B = resumen(ant, ant);
      h += '<h2>Comparativo con el día anterior</h2><div class="card" id="comparativo"><table><thead><tr><th></th><th class="num">' + esc(fechaCorta(ant)) + '</th><th class="num">' + esc(fechaCorta(P.desde)) + '</th><th class="num">Diferencia</th></tr></thead><tbody>' +
        filaComp('Total vendido', B.total, R.total, true) + filaComp('Ventas', B.ventas, R.ventas, false) + '</tbody></table></div>';
    }

    if (P.tipo !== 'dia' || R.dias.length > 1) {
      h += '<h2>Día por día</h2><p class="ayuda">Toque un día para ver solo sus ventas.</p>';
      h += '<div class="card"><table class="tabla-dias" id="tabla-dias"><thead><tr><th>Día</th><th class="num">Ventas</th><th class="num">Und</th><th class="num">Total</th></tr></thead><tbody>' +
        (R.dias.length ? R.dias.map(function (d) { return '<tr class="clic' + (S.diaSel === d.dia ? ' sel' : '') + '" data-dia="' + d.dia + '"><td>' + esc(fechaCorta(d.dia)) + '</td><td class="num">' + d.ventas + '</td><td class="num">' + d.unidades + '</td><td class="num">' + pesos(d.total) + '</td></tr>'; }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--gris)">Sin ventas en este período.</td></tr>') + '</tbody></table></div>';
    }
    var mx = Math.max.apply(null, R.medios.map(function (m) { return m.total; }).concat([1]));
    h += '<h2>Por medio de pago</h2><div class="card" id="por-medio">' + (R.medios.length ? R.medios.map(function (m) { return '<div style="margin-top:6px"><div class="renglon"><span>' + esc(m.medio) + ' · ' + m.ventas + ' ventas</span><b>' + pesos(m.total) + '</b></div><div class="barra"><i style="width:' + Math.round(m.total / mx * 100) + '%"></i></div></div>'; }).join('') : '<div class="vacio">Sin ventas.</div>') + '</div>';
    h += '<h2>Por producto</h2><div class="card" id="por-producto">' + (R.productos.length ? '<table><thead><tr><th>Producto</th><th class="num">Und</th><th class="num">Total</th></tr></thead><tbody>' + R.productos.map(function (p) { return '<tr><td>' + esc(p.producto) + '</td><td class="num">' + p.unidades + '</td><td class="num">' + pesos(p.total) + '</td></tr>'; }).join('') + '</tbody></table>' : '<div class="vacio">Sin ventas.</div>') + '</div>';

    var lista = R.lista, titulo = 'Ventas del período (' + lista.length + ')';
    if (S.diaSel && S.diaSel >= P.desde && S.diaSel <= P.hasta && P.tipo !== 'dia') { lista = lista.filter(function (v) { return v.dia === S.diaSel; }); titulo = 'Ventas del ' + fechaLarga(S.diaSel) + ' (' + lista.length + ')'; }
    h += '<h2 id="titulo-lista">' + esc(titulo) + '</h2>' + (S.diaSel && P.tipo !== 'dia' ? '<p class="ayuda"><a href="#" id="ver-todo">Ver todas las ventas del período</a></p>' : '');
    h += '<div class="card" id="lista-periodo">' + (lista.length ? lista.map(itemVenta).join('') : '<div class="vacio">No hay ventas registradas en este período.</div>') + '</div>';
    return h;
  }
  function filaComp(nom, a, b, dinero) {
    var dif = b - a, pct = a ? Math.round(dif / Math.abs(a) * 100) : null, f = dinero ? pesos : function (n) { return String(n); };
    return '<tr><td>' + nom + '</td><td class="num">' + f(a) + '</td><td class="num">' + f(b) + '</td><td class="num ' + (dif < 0 ? 'baja' : dif > 0 ? 'sube' : '') + '">' + '<span style="white-space:nowrap">' + (dif > 0 ? '+' : '') + f(dif) + '</span>' + (pct == null ? '' : '<br><small style="display:inline">(' + (pct > 0 ? '+' : '') + pct + ' %)</small>') + '</td></tr>';
  }

  // ---------- CRM ----------
  function clientesCRM() {
    var m = {};
    ventasTodas().forEach(function (v) {
      if (v.anulada || v.origen === 'PRUEBA') return;
      var n = String(v.cliente || '').trim();
      if (!n || esNN(n) || !/^\d{10}$/.test(v.celular || '')) return;
      var c = m[v.celular] || (m[v.celular] = { nombre: n, celular: v.celular, compras: 0, unidades: 0, total: 0, saldo: 0, ultima: v.dia });
      c.compras++; c.unidades += v.cantidad; c.total += v.total; c.saldo += v.saldo;
      if (v.dia >= c.ultima) { c.ultima = v.dia; c.nombre = n; }
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.total - a.total; });
  }
  function vCRM() {
    var todos = clientesCRM(), q = S.buscar.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    var lista = !q ? todos : todos.filter(function (c) { return c.nombre.toLowerCase().indexOf(q) >= 0 || (qd && c.celular.indexOf(qd) >= 0); });
    var h = '<p class="ayuda">Solo aparecen clientes reales: con nombre y celular de 10 dígitos. Las ventas «Cliente NN» no entran aquí.</p>';
    h += '<input class="campo" id="buscar-crm" type="search" placeholder="Buscar por nombre o celular" value="' + esc(S.buscar) + '">';
    h += '<h2 id="crm-total">Clientes (' + lista.length + ')</h2><div class="card" id="lista-crm">' + (lista.length ? lista.map(function (c) {
      var msg = 'Hola, ' + c.nombre.split(' ')[0] + '. Te saluda Yuly de ' + (C.NEGOCIO || 'Bordados Muete') + '. ';
      return '<div class="item" data-cel="' + esc(c.celular) + '"><div class="izq"><b>' + esc(c.nombre) + '</b><small>' + esc(c.celular) + ' · ' + c.compras + ' compra' + (c.compras === 1 ? '' : 's') + ' · ' + c.unidades + ' und<br>Total comprado ' + pesos(c.total) + (c.saldo > 0 ? ' · debe ' + pesos(c.saldo) : '') + '<br>Última compra: ' + esc(fechaCorta(c.ultima)) + '</small></div>' +
        '<div class="der"><a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/57' + esc(c.celular) + '?text=' + encodeURIComponent(msg) + '" aria-label="WhatsApp a ' + esc(c.nombre) + '">WhatsApp</a></div></div>';
    }).join('') : '<div class="vacio">No hay clientes que coincidan.</div>') + '</div>';
    return h;
  }

  // ---------- Productos ----------
  function vProductos() {
    var todos = (S.datos.todos || S.datos.productos || []);
    var h = '<div class="fila"><button type="button" class="btn btn-vino" id="btn-nuevo">➕ Agregar producto</button></div>';
    if (S.mostrarForm) {
      var p = S.editProd || {};
      h += '<form class="card" id="form-prod" novalidate><h2 style="margin-top:0">' + (p.id ? 'Editar producto' : 'Nuevo producto') + '</h2>' +
        '<label for="p-nombre">Nombre</label><input class="campo" id="p-nombre" maxlength="100" value="' + esc(p.nombre || '') + '" placeholder="Ej.: Ruana bordada">' +
        '<label for="p-precio">Precio (pesos)</label><input class="campo" id="p-precio" type="number" inputmode="numeric" min="1" step="500" value="' + esc(p.precio || '') + '" placeholder="Ej.: 80000">' +
        '<label for="p-desc">Descripción (opcional)</label><textarea class="campo" id="p-desc" rows="2" maxlength="600">' + esc(p.descripcion || '') + '</textarea>' +
        '<label for="p-imagen">Foto (enlace o ruta, opcional)</label><input class="campo" id="p-imagen" maxlength="500" value="' + esc(p.imagen || '') + '" placeholder="img/poncho-blanco.jpg">' +
        '<label class="check"><input type="checkbox" id="p-activo"' + (p.activo === false ? '' : ' checked') + '> Visible en el catálogo y en el registro de ventas</label>' +
        '<div class="dos" style="margin-top:10px"><button type="button" class="btn btn-borde" id="p-cancelar">Cancelar</button><button type="submit" class="btn btn-vino" id="p-guardar">Guardar</button></div></form>';
    }
    h += '<h2>Productos (' + todos.length + ')</h2><div class="card" id="lista-prod">' + (todos.length ? todos.map(function (p) {
      return '<div class="prod" data-prod="' + esc(p.id) + '"><img src="' + esc(fotoProd(p)) + '" alt="" loading="lazy"><div class="c"><b>' + esc(p.nombre) + '</b><small>' + pesos(p.precio) + (p.activo === false ? ' · <span class="tag nn">Oculto</span>' : '') + '</small></div>' +
        '<div class="acc"><button type="button" class="btn btn-borde btn-sm" data-editar="' + esc(p.id) + '">Editar</button><button type="button" class="btn btn-anular btn-sm" data-eliminar="' + esc(p.id) + '">Eliminar</button></div></div>';
    }).join('') : '<div class="vacio">No hay productos.</div>') + '</div>';
    h += '<p class="ayuda">Al eliminar un producto se oculta del catálogo y del registro de ventas, pero las ventas anteriores conservan su nombre y valor.</p>';
    return h;
  }

  // ---------- Eventos ----------
  function enlazar() {
    var v = $('#vista');
    v.onclick = function (e) {
      var b = e.target.closest('button, tr[data-dia], a'); if (!b) return;
      if (b.hasAttribute('data-anular')) { anular(b.getAttribute('data-anular')); return; }
      if (b.hasAttribute('data-pagar')) {
        if (!confirm('¿Confirmar que el cliente pagó el saldo?')) return;
        b.disabled = true;
        api({ accion: 'marcarPagada', id: b.getAttribute('data-pagar') }).then(function () { toast('✔ Venta marcada como pagada'); return cargarDatos(true); })
          .catch(function (err) { toast(err.message, 4000); b.disabled = false; });
        return;
      }
      if (b.hasAttribute('data-modo')) { S.modo = b.getAttribute('data-modo'); S.diaSel = ''; if (S.modo === 'rango' && !S.desde) { S.desde = sumarDias(hoyIso(), -6); S.hasta = hoyIso(); } pintar(); return; }
      if (b.hasAttribute('data-dia')) { S.diaSel = S.diaSel === b.getAttribute('data-dia') ? '' : b.getAttribute('data-dia'); pintar(); return; }
      if (b.id === 'ver-todo') { e.preventDefault(); S.diaSel = ''; pintar(); return; }
      if (b.classList.contains('op')) { leerForm(); S.F.productoId = b.getAttribute('data-id'); $$('#sel-prod .op').forEach(function (x) { x.classList.toggle('on', x === b); }); calcular(); return; }
      if (b.hasAttribute('data-v') && b.closest('#medios')) { leerForm(); S.F.medioPago = b.getAttribute('data-v'); $$('#medios .chip').forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
      if (b.hasAttribute('data-v') && b.closest('#tipos')) { leerForm(); S.F.tipoPago = b.getAttribute('data-v'); $$('#tipos .chip').forEach(function (x) { x.classList.toggle('on', x === b); }); calcular(); return; }
      if (b.id === 'menos' || b.id === 'mas') { var i = $('#cantidad'); i.value = Math.min(500, Math.max(1, (parseInt(i.value, 10) || 1) + (b.id === 'mas' ? 1 : -1))); calcular(); return; }
      if (b.id === 'btn-nuevo') { S.editProd = null; S.mostrarForm = true; pintar(); var n = $('#p-nombre'); if (n) n.focus(); return; }
      if (b.hasAttribute('data-editar')) { var id = b.getAttribute('data-editar'); S.editProd = (S.datos.todos || []).filter(function (p) { return p.id === id; })[0] || null; S.mostrarForm = true; pintar(); window.scrollTo(0, 0); return; }
      if (b.id === 'p-cancelar') { S.mostrarForm = false; S.editProd = null; pintar(); return; }
      if (b.hasAttribute('data-eliminar')) {
        var pid = b.getAttribute('data-eliminar'), pr = (S.datos.todos || []).filter(function (p) { return p.id === pid; })[0];
        if (!confirm('¿Eliminar «' + (pr ? pr.nombre : pid) + '»?\nDejará de aparecer en el catálogo y en el registro de ventas. Las ventas anteriores se conservan.')) return;
        b.disabled = true;
        api({ accion: 'eliminarProducto', id: pid }).then(function () { toast('✔ Producto eliminado'); S.mostrarForm = false; return cargarDatos(true); })
          .catch(function (err) { toast(err.message, 4000); b.disabled = false; });
      }
    };
    v.oninput = function (e) {
      var t = e.target;
      if (t.id === 'cantidad') calcular();
      if (t.id === 'buscar-crm') { S.buscar = t.value; var pos = t.selectionStart; pintar(); var n = $('#buscar-crm'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} }
    };
    v.onchange = function (e) {
      var t = e.target;
      if (t.id === 'c-desde' || t.id === 'c-hasta') { S.desde = $('#c-desde').value || S.desde; S.hasta = $('#c-hasta').value || S.hasta; S.modo = 'rango'; S.diaSel = ''; pintar(); }
      if (t.id === 'c-dia' && t.value) { S.dia = t.value; S.modo = 'dia'; S.diaSel = ''; pintar(); }
      if (t.id === 'c-mes') { S.mes = t.value; S.diaSel = ''; pintar(); }
    };
    var fv = $('#form-venta');
    if (fv) fv.onsubmit = function (e) {
      e.preventDefault(); leerForm();
      var cel = String(S.F.celular || '').replace(/\D/g, '').replace(/^57(?=\d{10}$)/, '');
      var falta = !S.F.productoId ? 'Elija el producto.' : (cel && cel.length !== 10) ? 'El celular debe tener 10 dígitos.' :
        !S.F.medioPago ? 'Elija el medio de pago.' : !S.F.tipoPago ? 'Elija si es anticipo o pago total.' : '';
      if (falta) { toast(falta); return; }
      var b = $('#btn-guardar'); b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'registrarVenta', productoId: S.F.productoId, cantidad: S.F.cantidad, fecha: S.F.fecha || hoyIso(), cliente: S.F.cliente || '', celular: S.F.celular || '',
        medioPago: S.F.medioPago, tipoPago: S.F.tipoPago, nota: S.F.nota || '' })
        .then(function (j) {
          toast('✔ Venta guardada: ' + j.venta.cliente + ' · ' + j.venta.cantidad + ' × ' + j.venta.producto + ' · ' + pesos(j.venta.total), 3800);
          S.F = { productoId: null, cantidad: 1, medioPago: null, tipoPago: null };
          return cargarDatos(true);
        })
        .catch(function (err) { toast(err.message, 4000); b.disabled = false; b.textContent = 'Guardar venta'; });
    };
    var fp = $('#form-prod');
    if (fp) fp.onsubmit = function (e) {
      e.preventDefault();
      var nombre = $('#p-nombre').value.trim(), precio = Number($('#p-precio').value);
      if (!nombre) { toast('Escriba el nombre del producto.'); return; }
      if (!(precio > 0)) { toast('Escriba un precio válido.'); return; }
      var b = $('#p-guardar'); b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'guardarProducto', id: S.editProd ? S.editProd.id : '', nombre: nombre, precio: precio, descripcion: $('#p-desc').value, imagen: $('#p-imagen').value.trim(), activo: $('#p-activo').checked })
        .then(function (j) { toast(j.creado ? '✔ Producto agregado' : '✔ Producto actualizado'); S.mostrarForm = false; S.editProd = null; return cargarDatos(true); })
        .catch(function (err) { toast(err.message, 4000); b.disabled = false; b.textContent = 'Guardar'; });
    };
    if (S.tab === 'ventas') calcular();
  }

  // ---------- Inicio ----------
  armarTeclado();
  var guardado = ls('bm_pin');
  if (guardado) { S.pin = guardado; entrar(); }
  window.BM_PANEL = { estado: function () { return { tab: S.tab, ultimaCargaMs: S.ultimaCargaMs, datosTs: S.datosTs, ventas: ventasTodas().length }; } };
})();
