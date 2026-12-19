/* Corta Producciones · app del celular (funciona sin señal)
 * - Todo lo que se ve se guarda en el teléfono (IndexedDB) y se abre aunque no haya internet.
 * - Lo que se carga sin señal queda en una cola y se manda solo cuando vuelve: cada cambio tiene un id único,
 *   así que aunque se reintente no se duplica. Si alguien cambió lo mismo mientras tanto, queda como conflicto para decidir.
 */
const API = 'https://script.google.com/macros/s/AKfycbzx_phBC_qa1C25HzTl1zuMjaJd1QEkRAUumwTnRG_wzz9I0IOalDH01AAdoLoeBvIx/exec';
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/* ---------- Guardado en el teléfono (IndexedDB) ---------- */
const DB = {
  db: null,
  abrir() {
    return new Promise((ok, mal) => {
      const r = indexedDB.open('corta', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('cola', { keyPath: 'uid' }); };
      r.onsuccess = () => { DB.db = r.result; ok(); };
      r.onerror = () => mal(r.error);
    });
  },
  tx(store, modo, fn) {
    return new Promise((ok, mal) => {
      const t = DB.db.transaction(store, modo), s = t.objectStore(store); let res;
      Promise.resolve(fn(s)).then(x => { res = x; });
      t.oncomplete = () => ok(res); t.onerror = () => mal(t.error); t.onabort = () => mal(t.error);
    });
  },
  get(k) { return new Promise((ok, mal) => { const r = DB.db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }); },
  set(k, v) { return DB.tx('kv', 'readwrite', s => { s.put(v, k); }); },
  cola() { return new Promise((ok, mal) => { const r = DB.db.transaction('cola').objectStore('cola').getAll(); r.onsuccess = () => ok((r.result || []).sort((a, b) => a.ts - b.ts)); r.onerror = () => mal(r.error); }); },
  encolar(op) { return DB.tx('cola', 'readwrite', s => { s.put(op); }); },
  sacar(uid) { return DB.tx('cola', 'readwrite', s => { s.delete(uid); }); }
};

/* ---------- Estado ---------- */
const S = { k: '', datos: null, cola: [], conflictos: [], errores: [], ult: null, sync: false, vista: 'fechas', show: null, artGasto: '', online: navigator.onLine, aviso: '' };

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '');
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plata = n => '$ ' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const hoyISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fechaDe = iso => { if (!iso) return null; const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const hora = d => d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';

function toast(msg) { S.aviso = msg; render(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.aviso = ''; render(); }, 4000); }

/* ---------- Comunicación ---------- */
async function api(cuerpo, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 60000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ k: S.k }, cuerpo)), signal: ctl.signal, redirect: 'follow' });
    const j = await r.json();
    if (!j.ok && j.error === 'auth') { S.authMal = j.msg; }
    return j;
  } finally { clearTimeout(t); }
}

async function sincronizar() {
  if (S.sync || !S.k) return;
  if (!navigator.onLine) { S.online = false; render(); return; }
  S.sync = true; render();
  try {
    // 1) mandar la cola, en orden; las fotos de a una
    let cola = await DB.cola();
    while (cola.length) {
      const lote = cola[0].foto ? [cola[0]] : [];
      if (!lote.length) for (const o of cola) { if (o.foto || lote.length >= 10) break; lote.push(o); }
      const r = await api({ op: 'sync', ops: lote.map(o => o.op) }, lote[0].foto ? 120000 : 60000);
      if (!r.ok) throw new Error(r.msg || r.error);
      let parar = false;
      for (const x of r.res) {
        const o = lote.find(y => y.uid === x.uid); if (!o) continue;
        if (x.estado === 'ok') {
          await DB.sacar(o.uid);
          if (x.staff && S.datos) { const f = S.datos.fechas.find(z => z.id === o.op.show); if (f) f.staff = x.staff; }
        } else if (x.estado === 'conflicto') {
          S.conflictos.push({ uid: o.uid, op: o.op, desc: o.desc, msg: x.msg, actual: x.actual }); await DB.sacar(o.uid);
        } else if (x.estado === 'error') {
          S.errores.push({ uid: o.uid, op: o.op, desc: o.desc, msg: x.msg, foto: o.foto }); await DB.sacar(o.uid);
        } else parar = true; // reintentar más tarde
      }
      await DB.set('conflictos', S.conflictos); await DB.set('errores', S.errores);
      if (parar) break;
      cola = await DB.cola();
    }
    // 2) bajar lo último
    const r = await api({ op: 'datos' }, 90000);
    if (r.ok) { S.datos = r.datos; S.ult = new Date(); await DB.set('datos', S.datos); await DB.set('ult', S.ult.toISOString()); S.authMal = ''; }
    S.online = true;
  } catch (e) {
    S.online = navigator.onLine && !(e && e.name === 'AbortError') ? S.online : false;
    console.warn('sync', e);
  } finally {
    S.cola = await DB.cola(); S.sync = false; render();
  }
}

async function encolar(op, desc, foto) {
  const o = { uid: op.uid, ts: Date.now(), op: op, desc: desc, foto: !!foto };
  await DB.encolar(o); S.cola = await DB.cola(); render();
  sincronizar();
}

/* ---------- Vista con lo pendiente aplicado (para ver los cambios aunque no se hayan subido) ---------- */
function staffVista(f) {
  const lista = (f.staff || []).map(x => Object.assign({}, x));
  S.cola.filter(o => o.op.tipo === 'staff' && o.op.show === f.id).forEach(o => {
    const op = o.op, i = lista.findIndex(x => x.puesto === op.puesto && x.nombre.toLowerCase() === String((op.base && op.base.nombre) || op.nombre).toLowerCase());
    if (op.accion === 'agregar') {
      const j = lista.findIndex(x => x.puesto === op.puesto && x.nombre.toLowerCase() === op.nombre.toLowerCase());
      if (j >= 0) { lista[j].conf = op.conf; lista[j].pend = true; }
      else { const vac = lista.findIndex(x => x.puesto === op.puesto && !x.nombre); const nuevo = { puesto: op.puesto, nombre: op.nombre, conf: op.conf, pend: true }; if (vac >= 0) lista[vac] = nuevo; else lista.push(nuevo); }
    } else if (i >= 0 && op.accion === 'editar') { lista[i].conf = op.conf; lista[i].pend = true; }
    else if (i >= 0 && op.accion === 'quitar') { lista[i].nombre = ''; lista[i].conf = 'Pendiente'; lista[i].pend = true; }
  });
  return lista;
}

/* ---------- Pantallas ---------- */
function esIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function instalada() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }

function render() {
  const est = $('#estado');
  const nPend = S.cola.length;
  if (S.sync) { est.className = 'pill sync'; est.textContent = 'Sincronizando…'; }
  else if (!S.online) { est.className = 'pill off'; est.textContent = 'Sin señal' + (nPend ? ' · ' + nPend + ' por subir' : ''); }
  else if (nPend) { est.className = 'pill pend'; est.textContent = nPend + ' por subir'; }
  else { est.className = 'pill ok'; est.textContent = S.ult ? 'Al día · ' + hora(S.ult) : 'Al día'; }
  $('#titulo').textContent = S.datos ? 'Corta · ' + S.datos.yo.nombre : 'Corta';

  const nav = $('#nav'), problemas = S.conflictos.length + S.errores.length;
  if (!S.k || !S.datos) nav.innerHTML = '';
  else {
    const tabs = [['fechas', 'Fechas']];
    if ((S.datos.gastos || []).length) tabs.push(['gastos', 'Gastos']);
    tabs.push(['pend', 'Pendientes' + (nPend + problemas ? '<span class="badge">' + (nPend + problemas) + '</span>' : '')]);
    if (S.datos.yo.esTano) tabs.push(['equipo', 'Equipo']);
    nav.innerHTML = tabs.map(t => '<button data-v="' + t[0] + '" class="' + (S.vista === t[0] || (S.vista === 'show' && t[0] === 'fechas') ? 'on' : '') + '">' + t[1] + '</button>').join('');
  }

  const m = $('#main');
  let h = '';
  if (S.aviso) h += '<div class="toast">' + esc(S.aviso) + '</div>';
  if (!S.k || S.authMal) {
    m.innerHTML = h + (S.authMal ? '<div class="banner"><b>Link no válido.</b> ' + esc(S.authMal) + '</div>' : '') +
      '<div class="card"><div class="t1">Entrá con tu link personal</div><div class="t2" style="margin:6px 0 10px">Te lo pasa Tano por WhatsApp. Copialo entero y pegalo acá (se pide una sola vez por teléfono). Funciona como contraseña: no lo compartas.</div>' +
      '<input id="linkIn" placeholder="https://app.cortaproducciones.ar/#k=…" autocomplete="off" autocapitalize="off"><button class="btn p" data-a="entrar" style="width:100%;margin-top:10px">Entrar</button></div>';
    return;
  }
  if (esIOS() && !instalada()) h += '<div class="banner"><b>Importante en iPhone:</b> instalá la app para que no se borre lo que guardás sin señal.<br>1) Tocá <button class="btn s p" data-a="copiarLink">Copiar mi link</button><br>2) <b>Compartir</b> (el cuadrado con la flecha) → <b>Agregar a inicio</b>.<br>3) Abrila desde el ícono y pegá el link (una sola vez).</div>';
  else if (!instalada() && S.instalar) h += '<div class="banner info">Instalá la app en el teléfono para usarla sin señal. <button class="btn s p" data-a="instalar">Instalar</button></div>';
  if (problemas && S.vista !== 'pend') h += '<div class="banner">Hay <b>' + problemas + '</b> cambio' + (problemas > 1 ? 's' : '') + ' para revisar. <button class="btn s" data-v="pend">Ver</button></div>';
  if (!S.datos) { m.innerHTML = h + '<div class="vacio">' + (S.online ? 'Bajando tus fechas…' : 'Sin señal y todavía no hay nada guardado. Abrila una vez con internet.') + '</div>'; return; }

  if (S.vista === 'show') h += vistaShow();
  else if (S.vista === 'gastos') h += vistaGastos();
  else if (S.vista === 'pend') h += vistaPend();
  else if (S.vista === 'equipo') h += vistaEquipo();
  else h += vistaFechas();
  m.innerHTML = h;
}

function vistaFechas() {
  const fs = S.datos.fechas;
  if (!fs.length) return '<div class="vacio">No tenés fechas asignadas por ahora.</div>';
  let h = '', mes = '';
  fs.forEach(f => {
    const d = fechaDe(f.fecha), m = d ? MESES[d.getMonth()] + ' ' + d.getFullYear() : 'Sin fecha';
    if (m !== mes) { mes = m; h += '<div class="mes">' + esc(m) + '</div>'; }
    const g = f.gira && S.datos.giras[f.gira];
    const pend = S.cola.some(o => o.op.show === f.id);
    h += '<div class="card tap" data-show="' + esc(f.id) + '"><div class="fila"><div class="dia"><div class="d">' + (d ? d.getDate() : '?') + '</div><div class="s">' + (d ? DIAS[d.getDay()] : '') + '</div></div><div style="flex:1">' +
      '<div class="t1">' + esc(f.artista) + ' · ' + esc(f.venue || 'A confirmar') + '</div>' +
      '<div class="t2">' + esc(f.ciudad || '') + (g ? ' · ' + esc(f.gira + ' ' + (g.nombre || '')) : '') + ' · ' + esc(f.id) + '</div>' +
      '<span class="chip ' + (f.estado === 'Confirmado' ? 'ok' : 'warn') + '">' + esc(f.estado || 'A confirmar') + '</span>' + (f.formato ? '<span class="chip">' + esc(f.formato) + '</span>' : '') +
      (pend ? '<span class="chip n">⏳ cambios sin subir</span>' : '') +
      (f.falta ? '<div class="falta">Falta: ' + esc(f.falta) + '</div>' : '') + '</div></div></div>';
  });
  return h;
}

function vistaShow() {
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) { S.vista = 'fechas'; return vistaFechas(); }
  const d = fechaDe(f.fecha), g = f.gira && S.datos.giras[f.gira];
  let h = '<button class="volver" data-v="fechas">‹ Fechas</button><h2>' + esc(f.artista) + ' · ' + esc(f.venue || 'A confirmar') + '</h2>';
  h += '<div class="card">' +
    kv('Fecha', d ? DIAS[d.getDay()] + ' ' + d.toLocaleDateString('es-AR') : f.fechaTxt || 'A confirmar') + kv('Ciudad', f.ciudad) + kv('ID', f.id + (g ? ' · ' + f.gira + ' ' + (g.nombre || '') : '')) +
    kv('Estado', f.estado) + kv('Formato', f.formato) + kv('Responsables', f.resp.join(' y ')) +
    (f.arreglo !== undefined ? kv('Arreglo (solo Tano)', f.arreglo || f.tipo || '[A COMPLETAR]') : '') + (f.notas ? kv('Notas', f.notas) : '') + '</div>';
  h += '<div class="links">' + (f.hdr ? '<a href="' + esc(f.hdr) + '" target="_blank">Hoja de ruta</a>' : '') + (f.staffUrl ? '<a href="' + esc(f.staffUrl) + '" target="_blank">Planilla de staff</a>' : '') +
    (f.conta ? '<a href="' + esc(f.conta) + '" target="_blank">Liquidación</a>' : '') + '</div>';

  // staff
  h += '<h3>Staff</h3><div class="card">';
  if (!f.staffUrl) h += '<div class="t2">Este show todavía no tiene planilla de staff.</div>';
  else {
    const lista = staffVista(f), puestos = S.datos.puestos.concat(lista.map(x => x.puesto).filter((p, i, a) => p && S.datos.puestos.indexOf(p) < 0 && a.indexOf(p) === i));
    puestos.forEach(p => {
      const gente = lista.filter(x => x.puesto === p && x.nombre), noVa = lista.some(x => x.puesto === p && x.conf === 'No va');
      h += '<div class="puesto"><div class="tit"><span>' + esc(p) + (noVa && !gente.length ? ' <span class="chip">No va</span>' : '') + '</span><button class="btn s" data-agregar="' + esc(p) + '">+ Agregar</button></div>';
      gente.forEach(x => {
        h += '<div class="persona"><span class="nom">' + esc(x.nombre) + (x.pend ? ' <span class="pend">⏳</span>' : '') + (x.tel ? '<br><a class="t2" href="tel:' + esc(x.tel) + '">' + esc(x.tel) + '</a>' : '') + '</span>' +
          '<select data-conf="' + esc(p) + '|' + esc(x.nombre) + '|' + esc(x.conf) + '">' + S.datos.conf.map(c => '<option' + (c === x.conf ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>' +
          '<button class="btn s peligro" data-quitar="' + esc(p) + '|' + esc(x.nombre) + '|' + esc(x.conf) + '">✕</button></div>';
      });
      if (!gente.length && !noVa) h += '<div class="t2" style="margin-top:6px">Sin asignar · <a href="#" data-nova="' + esc(p) + '" style="color:var(--mut)">este show no lleva</a></div>';
      if (S.agregando === p) {
        h += '<div style="margin-top:8px"><input list="dir" id="nuevoNom" placeholder="Nombre y apellido" autocomplete="off"><datalist id="dir">' + S.datos.staffDir.map(x => '<option value="' + esc(x.n) + '">' + esc(x.rol) + '</option>').join('') + '</datalist>' +
          '<select id="nuevoConf" style="margin-top:8px">' + S.datos.conf.filter(c => c !== 'No va').map(c => '<option>' + c + '</option>').join('') + '</select>' +
          '<button class="btn p" data-guardar-staff="' + esc(p) + '">Guardar</button><button class="btn" data-a="cancelar">Cancelar</button></div>';
      }
      h += '</div>';
    });
  }
  h += '</div>';

  // requisitos
  h += '<h3>Requisitos</h3><div class="card">' + f.reqs.map(r => '<div class="req"><div>' + esc(r.r) + (r.d ? '<div class="det">' + esc(r.d) + '</div>' : '') + '</div><span class="chip ' + (r.v === 'Sí' || r.v === 'Resuelto' ? 'ok' : r.v === 'N/A' ? '' : 'bad') + '">' + esc(r.v || 'No') + '</span></div>').join('') + '</div>';

  // contactos
  h += '<h3>Contactos</h3><div class="card">' + (f.contactos.length ? f.contactos.map(c => {
    const tel = String(c.tel || '').replace(/[^\d+]/g, ''), wa = tel.replace(/^\+/, '');
    return '<div class="req"><div><b>' + esc(c.nombre || '[A COMPLETAR]') + '</b>' + (c.empresa ? ' · ' + esc(c.empresa) : '') + '<div class="det">' + esc(c.rol || '') + (c.mail ? ' · ' + esc(c.mail) : '') + '</div></div><div>' +
      (tel ? '<a class="btn s" href="tel:' + esc(tel) + '">Llamar</a><a class="btn s" href="https://wa.me/' + esc(wa) + '" target="_blank">WA</a>' : '') + '</div></div>';
  }).join('') : '<div class="t2">Sin contactos cargados.</div>') + '</div>';

  // hoja de ruta (texto guardado para leer sin señal)
  const txt = f.hdrId && S.datos.hojas[f.hdrId];
  if (txt) h += '<h3>Hoja de ruta (se lee sin señal)</h3><div class="card hdr">' + esc(txt) + '</div>';
  return h;
}
function kv(k, v) { return v ? '<div class="kv"><span>' + esc(k) + '</span><span style="text-align:right">' + esc(v) + '</span></div>' : ''; }

function vistaGastos() {
  const gs = S.datos.gastos; if (!gs.length) return '<div class="vacio">No cargás gastos.</div>';
  const g = gs.find(x => x.art === S.artGasto) || gs[0]; S.artGasto = g.art;
  let h = '';
  if (gs.length > 1) h += '<select id="artG">' + gs.map(x => '<option' + (x.art === g.art ? ' selected' : '') + '>' + esc(x.art) + '</option>').join('') + '</select>';
  h += '<h3>Nuevo gasto · ' + esc(g.art) + '</h3><div class="card">' +
    '<label>Show</label><select id="gShow">' + g.opciones.map(o => '<option value="' + esc(o.split(' ')[0]) + '">' + esc(o) + '</option>').join('') + '</select>' +
    '<label>Concepto</label><input id="gConc" placeholder="Nafta, peajes, comida, hotel…">' +
    '<label>Monto ($)</label><input id="gMonto" inputmode="decimal" placeholder="0">' +
    '<label>Pagó</label><input id="gPago" value="' + esc(S.datos.yo.nombre) + '">' +
    '<label>Fecha del gasto</label><input id="gFecha" type="date" value="' + hoyISO() + '">' +
    '<label>Foto del ticket</label><input id="gFoto" type="file" accept="image/*" capture="environment">' +
    '<div id="gPrev"></div><button class="btn p" data-a="guardarGasto" style="margin-top:12px;width:100%">Guardar gasto</button>' +
    '<div class="t2" style="margin-top:8px">Si no hay señal queda guardado en el teléfono y se sube solo.</div></div>';
  const pend = S.cola.filter(o => o.op.tipo === 'gasto' && o.op.art === g.art);
  h += '<h3>Últimos gastos</h3>';
  if (!pend.length && !g.lista.length) h += '<div class="vacio">Todavía no hay gastos.</div>';
  pend.slice().reverse().forEach(o => { h += '<div class="card"><div class="t1">' + esc(o.op.concepto) + ' · ' + plata(o.op.monto) + '</div><div class="t2">' + esc(o.op.show) + ' · pagó ' + esc(o.op.pagado) + '</div><span class="chip n">⏳ por subir</span>' + (o.op.foto ? '<span class="chip">con foto</span>' : '') + '</div>'; });
  g.lista.forEach(x => { h += '<div class="card"><div class="t1">' + esc(x.concepto) + ' · ' + esc(x.monto) + '</div><div class="t2">' + esc(x.show) + ' · pagó ' + esc(x.pagado) + ' · ' + esc(x.fecha) + '</div>' + (x.foto ? '<a class="chip ok" href="' + esc(x.foto) + '" target="_blank">ver foto</a>' : '') + '<span class="chip ok">subido</span></div>'; });
  return h;
}

function vistaPend() {
  let h = '';
  if (S.conflictos.length) {
    h += '<h3>Conflictos: decidí cuál queda</h3>';
    S.conflictos.forEach(c => {
      h += '<div class="card"><div class="t1">' + esc(c.desc) + '</div><div class="t2">' + esc(c.msg) + '</div>' +
        '<button class="btn p s" data-c-mio="' + c.uid + '">Dejar lo mío</button><button class="btn s" data-c-suyo="' + c.uid + '">Dejar lo que está</button></div>';
    });
  }
  if (S.errores.length) {
    h += '<h3>No se pudieron subir</h3>';
    S.errores.forEach(c => { h += '<div class="card"><div class="t1">' + esc(c.desc) + '</div><div class="t2">' + esc(c.msg) + '</div><button class="btn s" data-e-re="' + c.uid + '">Reintentar</button><button class="btn s peligro" data-e-x="' + c.uid + '">Descartar</button></div>'; });
  }
  h += '<h3>Por subir</h3>';
  if (!S.cola.length) h += '<div class="vacio">Nada pendiente. Todo lo que cargaste ya está en la Base.</div>';
  S.cola.forEach(o => { h += '<div class="card"><div class="t1">' + esc(o.desc) + '</div><div class="t2">Cargado ' + new Date(o.ts).toLocaleString('es-AR') + '</div></div>'; });
  if (S.cola.length) h += '<button class="btn p" data-a="sync" style="width:100%">Subir ahora</button>';
  h += '<div class="t2" style="margin-top:20px">Última actualización: ' + (S.ult ? S.ult.toLocaleString('es-AR') : 'nunca') + '</div>';
  return h;
}

function vistaEquipo() {
  let h = '<h3>Links del equipo (solo vos)</h3>';
  if (!S.equipo) { if (!S.cargandoEq) cargarEquipo(); return h + '<div class="vacio">' + (navigator.onLine ? 'Cargando…' : 'Necesitás señal para ver y renovar links.') + '</div>'; }
  h += '<div class="t2" style="margin:0 4px 10px">Cada link es personal y funciona como contraseña. Si alguien pierde el celu o lo compartió, tocá <b>Renovar</b>: el viejo deja de andar y le mandás el nuevo.</div>';
  S.equipo.forEach(p => {
    const txt = 'Hola ' + p.nombre + '! Esta es tu app de Corta (funciona sin señal). Abrí este link en el celu, es personal, no lo compartas: ' + p.link +
      ' — En iPhone: copiá el link, Compartir → Agregar a inicio, abrila desde el ícono y pegalo.';
    const tel = String(p.tel || '').replace(/\D/g, '');
    h += '<div class="card"><div class="t1">' + esc(p.nombre) + (p.nombre.toLowerCase() === S.datos.yo.nombre.toLowerCase() ? ' (vos)' : '') + '</div><div class="t2" style="word-break:break-all">' + esc(p.link) + '</div>' +
      '<a class="btn s p" href="https://wa.me/' + tel + '?text=' + encodeURIComponent(txt) + '" target="_blank">Mandar por WhatsApp</a>' +
      '<button class="btn s" data-copiar="' + esc(p.link) + '">Copiar</button>' +
      '<button class="btn s peligro" data-renovar="' + esc(p.nombre) + '">Renovar</button></div>';
  });
  return h;
}

async function cargarEquipo(renovar) {
  S.cargandoEq = true;
  try {
    const r = await api(renovar ? { op: 'renovar', nombre: renovar } : { op: 'links' });
    if (r.ok) {
      S.equipo = r.equipo;
      const yo = r.equipo.find(p => p.nombre.toLowerCase() === S.datos.yo.nombre.toLowerCase());
      const m = yo && /#k=([A-Za-z0-9]+)/.exec(yo.link);
      if (m && m[1] !== S.k) { S.k = m[1]; await DB.set('k', S.k); }
      if (renovar) toast('Link de ' + renovar + ' renovado. Mandale el nuevo.');
    } else toast(r.msg || 'No pude traer los links.');
  } catch (e) { toast('Sin señal: probá de nuevo.'); }
  S.cargandoEq = false; render();
}

/* ---------- Acciones ---------- */
async function opStaff(f, accion, puesto, nombre, conf, base) {
  const op = { uid: uid(), tipo: 'staff', show: f.id, accion: accion, puesto: puesto, nombre: nombre, conf: conf, base: base || null };
  const desc = f.id + ' · ' + puesto + ': ' + (accion === 'agregar' ? (nombre ? '+ ' + nombre + ' (' + conf + ')' : 'este show no lleva') : accion === 'quitar' ? '− ' + base.nombre : base.nombre + ' → ' + conf);
  await encolar(op, desc);
}

async function fotoB64(file) {
  const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(file); });
  const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7).split(',')[1];
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-v],[data-show],[data-a],[data-agregar],[data-guardar-staff],[data-quitar],[data-nova],[data-c-mio],[data-c-suyo],[data-e-re],[data-e-x],[data-copiar],[data-renovar],#estado');
  if (!t) return;
  if (t.dataset.copiar) { try { await navigator.clipboard.writeText(t.dataset.copiar); toast('Copiado.'); } catch (err) { prompt('Copiá el link:', t.dataset.copiar); } return; }
  if (t.dataset.renovar) {
    const n = t.dataset.renovar, yo = n.toLowerCase() === S.datos.yo.nombre.toLowerCase();
    if (!confirm('¿Renovar el link de ' + n + '? El actual deja de funcionar' + (yo ? ' (en este celu se actualiza solo; en tus otros dispositivos vas a tener que pegar el nuevo)' : '') + '.')) return;
    S.equipo = null; render(); cargarEquipo(n); return;
  }
  if (t.id === 'estado') { sincronizar(); return; }
  if (t.dataset.v) { S.vista = t.dataset.v; S.agregando = ''; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.show) { S.show = t.dataset.show; S.vista = 'show'; S.agregando = ''; render(); window.scrollTo(0, 0); return; }
  const f = S.datos && S.datos.fechas.find(x => x.id === S.show);
  if (t.dataset.agregar) { S.agregando = t.dataset.agregar; render(); const i = $('#nuevoNom'); if (i) i.focus(); return; }
  if (t.dataset.nova) { e.preventDefault(); if (confirm('¿Este show no lleva ' + t.dataset.nova + '?')) await opStaff(f, 'agregar', t.dataset.nova, '', 'No va'); return; }
  if (t.dataset.guardarStaff) {
    const nom = ($('#nuevoNom').value || '').trim(), conf = $('#nuevoConf').value; if (!nom) { toast('Poné el nombre.'); return; }
    S.agregando = '';
    await opStaff(f, 'agregar', t.dataset.guardarStaff, nom, conf);
    if (!S.datos.staffDir.some(x => x.n.toLowerCase() === nom.toLowerCase())) toast(nom + ' no está en la Base de staff: cargá sus datos desde la compu o con el formulario de alta para el seguro.');
    return;
  }
  if (t.dataset.quitar) {
    const [p, n, c] = t.dataset.quitar.split('|'); if (!confirm('¿Sacar a ' + n + ' de ' + p + '?')) return;
    await opStaff(f, 'quitar', p, '', '', { nombre: n, conf: c }); return;
  }
  if (t.dataset.cMio) {
    const c = S.conflictos.find(x => x.uid === t.dataset.cMio); if (!c) return;
    S.conflictos = S.conflictos.filter(x => x !== c); await DB.set('conflictos', S.conflictos);
    const op = Object.assign({}, c.op, { uid: uid(), base: c.actual ? Object.assign({}, c.op.base, { conf: c.actual.conf }) : c.op.base });
    if (!c.actual) { // la persona ya no estaba en el puesto
      if (op.accion === 'quitar') { toast('Listo: ya no estaba.'); render(); return; }
      op.accion = 'agregar'; op.nombre = c.op.base.nombre; op.conf = c.op.conf || 'Pendiente'; op.base = null;
    }
    await encolar(op, c.desc); return;
  }
  if (t.dataset.cSuyo) { S.conflictos = S.conflictos.filter(x => x.uid !== t.dataset.cSuyo); await DB.set('conflictos', S.conflictos); render(); return; }
  if (t.dataset.eRe) {
    const c = S.errores.find(x => x.uid === t.dataset.eRe); if (!c) return;
    S.errores = S.errores.filter(x => x !== c); await DB.set('errores', S.errores);
    await encolar(c.op, c.desc, c.foto); return;
  }
  if (t.dataset.eX) { if (!confirm('¿Descartar este cambio? No se va a subir.')) return; S.errores = S.errores.filter(x => x.uid !== t.dataset.eX); await DB.set('errores', S.errores); render(); return; }
  const a = t.dataset.a;
  if (a === 'entrar') {
    const v = ($('#linkIn').value || '').trim(), m = /k=([A-Za-z0-9]{24,})/.exec(v) || /^([A-Za-z0-9]{24,})$/.exec(v);
    if (!m) { toast('Eso no parece tu link. Copialo entero del WhatsApp.'); return; }
    S.k = m[1]; S.authMal = ''; S.datos = null; await DB.set('k', S.k); await DB.set('datos', null); render(); sincronizar(); return;
  }
  if (a === 'copiarLink') { const l = location.origin + '/#k=' + S.k; try { await navigator.clipboard.writeText(l); toast('Link copiado. Ahora: Compartir → Agregar a inicio.'); } catch (err) { prompt('Copiá tu link:', l); } return; }
  if (a === 'cancelar') { S.agregando = ''; render(); }
  else if (a === 'sync') sincronizar();
  else if (a === 'instalar' && S.instalar) { S.instalar.prompt(); S.instalar = null; render(); }
  else if (a === 'guardarGasto') {
    const g = S.datos.gastos.find(x => x.art === S.artGasto);
    const monto = Number(String($('#gMonto').value).replace(/\./g, '').replace(',', '.')), conc = $('#gConc').value.trim();
    if (!conc || !monto) { toast('Completá concepto y monto.'); return; }
    t.disabled = true;
    try {
      const file = $('#gFoto').files[0];
      const op = { uid: uid(), tipo: 'gasto', art: g.art, show: $('#gShow').value, concepto: conc, monto: monto, pagado: $('#gPago').value.trim(), fecha: $('#gFecha').value };
      if (file) op.foto = { b64: await fotoB64(file), mime: 'image/jpeg' };
      await encolar(op, 'Gasto ' + op.show + ' · ' + conc + ' · ' + plata(monto) + (file ? ' · con foto' : ''), !!file);
      toast(navigator.onLine ? 'Gasto guardado. Subiendo…' : 'Gasto guardado en el teléfono. Se sube cuando haya señal.');
    } catch (err) { toast('No pude guardar la foto: ' + err.message); t.disabled = false; }
  }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'artG') { S.artGasto = t.value; render(); return; }
  if (t.id === 'gFoto' && t.files[0]) { $('#gPrev').innerHTML = '<img class="foto" src="' + URL.createObjectURL(t.files[0]) + '">'; return; }
  if (t.dataset.conf) {
    const [p, n, c] = t.dataset.conf.split('|'), f = S.datos.fechas.find(x => x.id === S.show);
    await opStaff(f, 'editar', p, n, t.value, { nombre: n, conf: c });
  }
});

/* ---------- Arranque ---------- */
window.addEventListener('online', () => { S.online = true; sincronizar(); });
window.addEventListener('offline', () => { S.online = false; render(); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.instalar = e; render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });

(async function inicio() {
  await DB.abrir();
  const m = /[#&]k=([A-Za-z0-9]+)/.exec(location.hash);
  if (m) { await DB.set('k', m[1]); history.replaceState(null, '', '/'); }
  S.k = (await DB.get('k')) || '';
  S.datos = (await DB.get('datos')) || null;
  const u = await DB.get('ult'); S.ult = u ? new Date(u) : null;
  S.conflictos = (await DB.get('conflictos')) || [];
  S.errores = (await DB.get('errores')) || [];
  S.cola = await DB.cola();
  render();
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  sincronizar();
  setInterval(() => { if (navigator.onLine && (S.cola.length || Date.now() - (S.ult ? S.ult.getTime() : 0) > 5 * 60000)) sincronizar(); }, 60000);
})();
