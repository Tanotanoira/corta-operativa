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
const S = { k: '', datos: null, cola: [], conflictos: [], errores: [], ult: null, sync: false, vista: 'hoy', show: null, tab: 'resumen', volverA: 'hoy', modo: '', mes: '', dia: '', pen: '', lugEd: '', contEd: '', mio: false, ed: null, borradores: {}, buscar: '', formN: 0, artGasto: '', online: navigator.onLine };

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '');
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plata = n => '$ ' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const hoyISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fechaDe = iso => { if (!iso) return null; const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const hora = d => d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';

/** Aviso abajo. Con deshacer: botón "Deshacer" por 6 s (en vez de preguntar "¿Seguro?" en lo que se puede revertir). */
function toast(msg, deshacer, etiqueta) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t);
  if (deshacer) {
    const b = document.createElement('button'); b.className = 'deshacer'; b.textContent = etiqueta || 'Deshacer';
    b.onclick = async () => { t.hidden = true; clearTimeout(toast.t); await deshacer(); if (!etiqueta) toast('Listo, quedó como antes.'); };
    t.appendChild(b);
  }
  toast.t = setTimeout(() => { t.hidden = true; }, deshacer ? 6000 : 4000);
}

/* ---------- Comunicación ---------- */
async function api(cuerpo, ms) {
  if (cuerpo.op !== 'datos') marcarCambio(); // lectura.js: después de cualquier otro pedido, lo próximo que baja no sale de la copia rápida
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 60000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ k: S.k }, cuerpo)), signal: ctl.signal, redirect: 'follow' });
    const j = await r.json();
    if (!j.ok && j.error === 'auth') { S.authMal = j.msg; }
    return j;
  } finally { clearTimeout(t); }
}

async function sincronizar() {
  if (S.sync) { S.otraVez = true; return; } // llegó algo mientras sincronizaba: se sube apenas termina
  if (!S.k) return;
  if (!navigator.onLine) { S.online = false; render(true); return; }
  S.sync = true; render(true);
  try {
    // 1) mandar la cola, en orden; las fotos de a una
    let cola = await DB.cola();
    while (cola.length) {
      const solo = o => o.foto || (esAlta(o.op) && o.op.accion === 'crear'); // fotos y altas (crean archivos en Drive) van de a una
      const lote = solo(cola[0]) ? [cola[0]] : [];
      if (!lote.length) for (const o of cola) { if (solo(o) || lote.length >= 10 || lote.filter(y => y.op.tipo === 'staff').length >= 4) break; /* cada cambio de staff abre una planilla: de a pocos para no pasarse de tiempo */ lote.push(o); }
      const r = await api({ op: 'sync', ops: lote.map(o => o.op) }, lote[0].foto ? 120000 : solo(lote[0]) ? 240000 : 60000);
      if (!r.ok) throw new Error(r.msg || r.error);
      let parar = false;
      for (const x of r.res) {
        const o = lote.find(y => y.uid === x.uid); if (!o) continue;
        if (x.estado === 'ok') {
          await DB.sacar(o.uid);
          if (x.staff && S.datos) { const f = S.datos.fechas.find(z => z.id === o.op.show); if (f) { f.staff = x.staff; if (x.staffUrl) f.staffUrl = x.staffUrl; } }
          if (o.op.tipo === 'pendiente' && S.datos) aplicarPend(o.op);
          if (S.datos) alSubir(o.op, x);
          if (S.datos && esAlta(o.op)) altaSubida(o.op, x);
          if (S.datos && (o.op.tipo === 'posteo' || o.op.tipo === 'posteoImg')) posteoSubido(o.op, x);
          if (S.datos && o.op.tipo === 'invitado') invitadoSubido(o.op);
          if (S.datos && x.plata) { const ff = S.datos.fechas.find(z => z.id === o.op.show); if (ff) ff.plata = Object.assign({}, ff.plata, x.plata); }
          if (o.op.tipo === 'contacto' && S.datos) S.datos.fechas.forEach(f => ponerContacto(f.contactos, f, o.op));
          if (x.lugar && S.datos && S.datos.lugares) S.datos.lugares[x.lugar.clave] = x.lugar.v;
          if (x.hoja && S.datos && S.datos.hdrs) (S.datos.hdrs[x.hoja.clave] = S.datos.hdrs[x.hoja.clave] || {})[x.hoja.parte] = x.hoja.v;
        } else if (x.estado === 'conflicto') {
          if (o.op.tipo === 'hoja') S.conflictos = S.conflictos.filter(c => !(c.op.tipo === 'hoja' && c.op.clave === o.op.clave && c.op.parte === o.op.parte)); // queda lo más nuevo mío
          if (o.op.tipo === 'lugar') S.conflictos = S.conflictos.filter(c => !(c.op.tipo === 'lugar' && c.op.clave === o.op.clave));
          if (o.op.tipo === 'pendiente') { // varios cambios míos al mismo pendiente: se decide una sola vez
            const ya = S.conflictos.find(c => c.op.tipo === 'pendiente' && c.op.show === o.op.show && c.op.i === o.op.i);
            if (ya) { o.op = Object.assign({}, o.op, { cambios: Object.assign({}, ya.op.cambios, o.op.cambios) }); S.conflictos = S.conflictos.filter(c => c !== ya); }
          }
          if (o.op.tipo === 'contacto') {
            const ya = S.conflictos.find(c => c.op.tipo === 'contacto' && c.op.k === o.op.k);
            if (ya) { o.op = Object.assign({}, o.op, { cambios: Object.assign({}, ya.op.cambios, o.op.cambios) }); S.conflictos = S.conflictos.filter(c => c !== ya); }
          }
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
    const t0 = Date.now(), r = await bajarDatos();
    if (r.ok) { try { anotarTiempoDatos(Date.now() - t0, r.tiempos); } catch (e) {} if (!S.datos) setTimeout(guiaPrimeraVez, 500); /* guia.js */ S.datos = r.datos; try { window.Sentry && window.Sentry.setTag('rol', r.datos.yo && r.datos.yo.esTano ? 'tano' : r.datos.yo && r.datos.yo.banda ? 'banda' : 'equipo'); } catch (e) {} S.ult = new Date(); try { await alBajarDatos(S.datos); } catch (e) { console.warn(e); } await DB.set('datos', S.datos); await DB.set('ult', S.ult.toISOString()); S.authMal = ''; }
    S.online = true;
  } catch (e) {
    S.online = navigator.onLine && !(e && e.name === 'AbortError') ? S.online : false;
    console.warn('sync', e);
  } finally {
    S.cola = await DB.cola(); S.sync = false; render(true);
    const seguir = S.otraVez && S.cola.length && S.online; S.otraVez = false;
    if (seguir) sincronizar();
  }
}

async function encolar(op, desc, foto) {
  const o = { uid: op.uid, ts: Date.now(), op: op, desc: desc, foto: !!foto };
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {} // Android: confirma el toque con la mano ocupada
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

/* Redibujar sin perder lo que se está cargando: si la pantalla es la misma, los campos (incluida la foto elegida) se conservan.
 * suave = redibujo automático (sincronización): si alguien está escribiendo, no se le toca la pantalla. */
let claveAntes = '';
function pintar(m, h, suave) {
  const clave = [S.vista, S.vista === 'buscar' ? 'b' : '', S.alta ? S.alta.modo + S.alta.rev : '', S.post, S.ped ? 'ed' + S.ped.rev : '', S.pModo, S.pDia, S.pMes, S.show, S.tab, S.artGasto, S.agregando, S.formN, S.ed ? S.ed.clave + S.ed.parte : '', S.pen, S.lugEd, S.contEd, S.hoyDia, S.tF, S.adjLink, S.finEd, S.finV, S.fF, S.anio, S.invEd, S.invExp, S.cobEd, S.mapaVer, S.bf ? 'bf' + S.bf.ms.length + S.bf.sacar.length : '', S.vista === 'mb' ? [S.mbArt, S.mbTab, S.mbF, S.mbAb, S.mbRev].join('~') : '', S.pideLink ? 'pl' : '', S.linkOtro ? 'lo' + (S.linkOtro.nombre || '') : ''].join('|'), misma = clave === claveAntes, act = document.activeElement;
  if (suave && misma && act && m.contains(act) && /^(INPUT|TEXTAREA|SELECT)$/.test(act.tagName)) return;
  const campos = misma ? [...m.querySelectorAll('input[id],select[id],textarea[id],#gPrev')] : [];
  const det = m.querySelector('.det'), y = misma && det ? det.scrollTop : 0;
  m.innerHTML = h; claveAntes = clave;
  campos.forEach(c => { const n = document.getElementById(c.id); if (n) n.replaceWith(c); });
  if (campos.includes(act) && act.isConnected) act.focus({ preventScroll: true });
  const det2 = m.querySelector('.det'); if (det2 && y) det2.scrollTop = y;
}

function render(suave) {
  if (S.datos) aplicarAltas(); // fechas y giras creadas o eliminadas sin subir (altas.js)
  const est = $('#estado');
  const nPend = S.cola.length;
  const pill = (c, t) => { est.className = 'pill ' + c; est.innerHTML = '<i></i>' + esc(t); };
  if (S.sync) pill('sync', 'Sincronizando');
  else if (!S.online) pill('off', 'Sin señal' + (nPend ? ' · ' + nPend : '')); // corta: el detalle está en Por subir
  else if (nPend) pill('pend', nPend + ' por subir');
  else pill('ok', S.ult ? 'Al día ' + String(S.ult.getHours()).padStart(2, '0') + ':' + String(S.ult.getMinutes()).padStart(2, '0') : 'Al día');
  const vt = S.vista === 'show' ? S.volverA : S.vista === 'alta' ? S.volverAlta || 'fechas' : S.vista; $('#titulo').innerHTML = S.datos ? esc((typeof TITULOS !== 'undefined' && TITULOS[vt]) || 'Corta') + '<small>Corta · ' + esc(S.datos.yo.nombre) + '</small>' : 'Corta';
  if ($('#tema')) $('#tema').textContent = document.documentElement.dataset.tema === 'claro' ? 'Pasar a modo oscuro' : 'Pasar a modo claro';

  const nav = $('#nav'), problemas = S.conflictos.length + S.errores.length;
  if (!S.k || !S.datos) nav.innerHTML = '';
  else {
    const nV = nVencidos(), nP = nPosteosHoy(), todas = [['hoy', 'Hoy', ICO.hoy], ['tareas', 'Pendientes' + (nV ? '<span class="badge">' + nV + '</span>' : ''), ICO.tarea], ['fechas', 'Fechas', ICO.cal], ['posteos', 'Posteos' + (nP ? '<span class="badge">' + nP + '</span>' : ''), ICO.posteo]];
    if (esBanda()) todas.splice(0, todas.length, ['hoy', 'Hoy', ICO.hoy], ['fechas', 'Fechas', ICO.cal]); // integrante de banda: solo lo suyo
    if (S.datos.yo.esTano || S.datos.yo.conta) todas.push(['conta', 'Contabilidad', ICO.conta]); // Tano, o responsable de alguna producción
    if ((S.datos.gastos || []).length) todas.push(['gastos', 'Gastos', ICO.plata]);
    const tabs = todas.slice(0, 5), extra = todas.slice(5); // lo que no entra en la barra va al botón ⋯
    if (S.datos.yo.esTano) { (ancho() ? tabs : extra).push(['mb', 'Mis bandas', ICO.disco]); extra.push(['equipo', 'Equipo', ICO.gente]); } // en PC entra en el menú; en el celu, en Más
    S.extra = extra; $('#masB').hidden = false; // ⋯ de arriba: lo que no entra en la barra, Por subir y el modo claro/oscuro
    nav.innerHTML = tabs.map(t => '<button data-v="' + t[0] + '" class="' + (S.vista === t[0] || (S.vista === 'show' && t[0] === S.volverA) || (S.vista === 'alta' && t[0] === S.volverAlta) ? 'on' : '') + '">' + t[2] + '<span>' + t[1] + '</span></button>').join('');
  }

  const m = $('#main');
  let h = '';
  if (!S.k || S.authMal) {
    pintar(m, h + (S.authMal ? '<div class="banner"><b>Link no válido.</b> ' + esc(S.authMal) + '</div>' : '') +
      '<div class="card"><div class="t1">Entrá con tu link personal</div><div class="t2" style="margin:6px 0 10px">Te lo pasa Tano por WhatsApp. Copialo entero y pegalo acá (se pide una sola vez por teléfono). Funciona como contraseña: no lo compartas.</div>' +
      '<input id="linkIn" aria-label="Tu link personal" placeholder="https://app.cortaproducciones.ar/#k=…" autocomplete="off" autocapitalize="off"><button class="btn p" data-a="entrar" style="width:100%;margin-top:10px">Entrar</button></div>', suave);
    return;
  }
  if (esIOS() && !instalada() && S.vista === 'hoy' && !(() => { try { return Number(localStorage.getItem('iosHasta') || 0) > Date.now(); } catch (e) { return false; } })()) h += '<div class="banner ios"><b>En iPhone, instalá la app</b> para no perder lo que guardás sin señal: <button class="btn s p" data-a="copiarLink">Copiar mi link</button> → Compartir → Agregar a inicio → abrila y pegá el link. <button class="enl" data-a="ocultarIos">Ahora no</button></div>';
  else if (!instalada() && S.instalar) h += '<div class="banner info">Instalá la app en este dispositivo: queda con su ícono y funciona sin señal. <button class="btn s p" data-a="instalar">Instalar</button></div>';
  if (problemas && S.vista !== 'pend') h += '<div class="banner">Hay <b>' + problemas + '</b> cambio' + (problemas > 1 ? 's' : '') + ' para revisar. <button class="btn s" data-v="pend">Ver</button></div>';
  h += avisoPersona(); // persona.js
  if (!S.datos) { pintar(m, h + '<div class="vacio">' + (S.online ? '<div class="esq" aria-hidden="true"><i></i><i></i><i></i></div>Bajando tus fechas… la primera vez tarda unos segundos.' : 'Sin señal y todavía no hay nada guardado. Abrila una vez con internet.') + '</div>', suave); return; }

  if (S.vista === 'fin') { S.vista = 'fechas'; S.modo = 'fin'; } // el viejo acceso directo lleva a Fechas → Finalizados
  if (ancho() && (S.vista === 'show' || (S.vista === 'fechas' && S.modo !== 'fin'))) {
    if (!S.show || !S.datos.fechas.some(x => x.id === S.show)) S.show = (proximo() || S.datos.fechas[0] || {}).id;
    h += '<div class="split"><div>' + vistaFechas() + '</div><div class="det">' + (S.show ? vistaShow() : '') + '</div></div>';
  }
  else if (S.vista === 'show') h += vistaShow();
  else if (S.vista === 'gastos') h += vistaGastos();
  else if (S.vista === 'pend') h += vistaPend();
  else if (S.vista === 'equipo') h += vistaEquipo();
  else if (S.vista === 'hoy') h += vistaHoy();
  else if (S.vista === 'tareas') h += vistaTareas();
  else if (S.vista === 'fin') h += vistaFinalizados();
  else if (S.vista === 'conta') h += vistaConta();
  else if (S.vista === 'mas') h += vistaMas();
  else if (S.vista === 'alta' && S.alta) h += vistaAlta();
  else if (S.vista === 'posteos') h += vistaPosteos();
  else if (S.vista === 'buscar') h += vistaBuscar();
  else if (S.vista === 'calsus') h += vistaCalendarioSus();
  else if (S.vista === 'avisos') h += vistaAvisos();
  else if (S.vista === 'liq') h += vistaLiq();
  else if (S.vista === 'conv') h += vistaConv();
  else if (S.vista === 'post') h += vistaPost();
  else if (S.vista === 'panel') h += vistaPanel();
  else if (S.vista === 'mb') h += vistaMb();
  else if (S.vista === 'pagos') h += vistaPT();
  else if (S.vista === 'banda') h += vistaBanda();
  else if (S.vista === 'bandas') h += esBanda() ? '' : vistaBandas();
  else if (S.vista === 'ficha') h += vistaFicha();
  else h += vistaFechas();
  pintar(m, h, suave);
}

/* ---------- Íconos, avatares y ayudas de diseño ---------- */
const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
const ICO = {
  hoy: svg('<path d="M4 11.5 12 4l8 7.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="m9 14.5 2.2 2.2L15.5 12"/>'),
  cal: svg('<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 3v3M16 3v3"/>'),
  plata: svg('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>'),
  nube: svg('<path d="M7 18a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z"/><path d="M12 11v5m0-5-2 2m2-2 2 2"/>'),
  posteo: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="12" cy="12" r="3.8"/><path d="M17 7h.01"/>'),
  gente: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.3.2 4 1.6 4.5 4.5"/>')
};
const PALETA = ['#6a48f0', '#18796f', '#c7354a', '#2563eb', '#0b7e7d', '#8b3fd9', '#087a57', '#c42f7c']; // mismos tonos, más oscuros: iniciales blancas legibles (4,5:1) // sin naranjas: el naranja es Corta
function colorCat(cat) { if (cat === 'Corta Producciones') return '#FF5A1F'; let n = 0; for (const c of String(cat)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return PALETA[n % PALETA.length]; }
// Logos de cada evento (pedido de Tano, 21/12): PNG blancos con transparencia, en el SHELL de sw.js (se ven sin señal).
// El fondo del avatar es el mismo en modo oscuro y claro, así el logo blanco siempre se lee: Corta, cuadrado negro con el isotipo
// (pedido de Tano, 22/12); La Grecia, círculo negro. Los dos con borde de 1px (--line): en modo oscuro el negro se perdería
// contra la tarjeta. alto/ancho: cuánto ocupa el logo.
const LOGOS = {
  'corta producciones': { src: '/logos/corta-isotipo-blanco.png', fondo: '#141416', alto: 0.6, cuadrado: true, borde: true },
  'la grecia': { src: '/logos/la-grecia-blanco.png', fondo: '#141416', ancho: 0.76, borde: true }
};
function avatar(cat, tam) {
  tam = tam || 40;
  const st = 'width:' + tam + 'px;height:' + tam + 'px;font-size:' + Math.round(tam * 0.38) + 'px;';
  const lg = LOGOS[String(cat || '').trim().toLowerCase()];
  if (lg) return '<div class="av av-logo' + (lg.borde ? ' av-borde' : '') + '" aria-hidden="true" style="' + st + 'background:' + lg.fondo + (lg.cuadrado ? ';border-radius:' + Math.round(tam * 0.3) + 'px' : '') + '">' +
    '<img src="' + lg.src + '" alt="" style="' + (lg.alto ? 'height:' + Math.round(tam * lg.alto) + 'px' : 'width:' + Math.round(tam * lg.ancho) + 'px') + '" decoding="async"></div>'; // en px: en una grilla sin alto fijo, el % no se aplica
  if (cat === 'Corta Producciones') return '<div class="av" aria-hidden="true" style="' + st + 'background:#CC4410;border-radius:' + Math.round(tam * 0.3) + 'px">C</div>';
  const foto = S.datos && S.datos.fotos && S.datos.fotos[cat];
  const ini = String(cat).split(/\s+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || String(cat).slice(0, 2).toUpperCase();
  return '<div class="av" aria-hidden="true" style="' + st + 'background:' + (foto ? 'url(' + esc(foto) + ')' : colorCat(cat)) + '">' + (foto ? '' : esc(ini)) + '</div>';
}
const ancho = () => window.matchMedia('(min-width: 900px)').matches;
function diasA(f) { const d = fechaDe(f.fecha); if (!d) return null; const h = fechaDe(hoyISO()); return Math.round((d - h) / 86400000); }
function proximo() { return S.datos.fechas.find(f => { const n = diasA(f); return n !== null && n >= 0; }); }
function pctDe(f) {
  if (hayPend() && f.reqs.length) { // misma cuenta que la Base, con lo que todavía no se subió
    const q = pendientes(f).filter(x => !x.extra), na = q.filter(x => x.v === 'N/A').length;
    return na === q.length ? 100 : 100 * q.filter(x => x.ok && x.v !== 'N/A').length / (q.length - na);
  }
  const n = parseFloat(String(f.pct).replace('%', '').replace(',', '.')); return isNaN(n) ? null : (n <= 1 ? n * 100 : n);
}

/* ---------- Hoy: lo próximo y lo que falta resolver ---------- */
const enDias = n => n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : 'En ' + n + ' días';
const fechaCorta = f => { const d = fechaDe(f.fecha); return d ? DIAS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1) : f.fechaTxt || 'fecha a confirmar'; };
const lugar = f => [f.venue, f.ciudad].filter(Boolean).join(', ');
const mapa = f => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(dirMapa(f));

/** Teléfono para wa.me. Un número local de 10 dígitos se toma como celular argentino; uno con + se respeta. */
function telWA(tel) {
  const s = String(tel || '').trim(); let n = s.replace(/\D/g, '');
  if (!n) return '';
  if (s[0] === '+') return n;
  n = n.replace(/^0/, '');
  return n.length === 10 ? '549' + n : n;
}
function telDe(x) { if (x.tel) return x.tel; const d = S.datos.staffDir.find(y => y.n.toLowerCase() === x.nombre.toLowerCase()); return d ? d.tel : ''; }
function convocatoria(f, x) {
  return 'Hola ' + x.nombre.split(' ')[0] + '! Te escribo de Corta por el show de ' + f.artista + ' el ' + fechaCorta(f) + (lugar(f) ? ' en ' + lugar(f) : '') + '. Contamos con vos para ' + x.puesto + '. ¿Me confirmás?';
}

/** Misma persona cargada en dos shows del mismo día. */
function choques() {
  const por = {}, out = [];
  S.datos.fechas.forEach(f => {
    const n = diasA(f); if (n === null || n < 0) return;
    const vistos = {};
    staffVista(f).forEach(x => {
      if (!x.nombre || x.conf === 'No' || x.conf === 'No va') return;
      const k = f.fecha + '|' + x.nombre.toLowerCase(); if (vistos[k]) return; vistos[k] = 1;
      (por[k] = por[k] || { nombre: x.nombre, shows: [] }).shows.push(f);
    });
  });
  Object.keys(por).forEach(k => { if (por[k].shows.length > 1) out.push(por[k]); });
  return out.sort((a, b) => a.shows[0].fecha < b.shows[0].fecha ? -1 : 1);
}

/* vistaHoy: en tareas.js */
const esDeStaff = r => S.datos.puestos.indexOf(r) >= 0;

/* ---------- Giras: todos los shows de la gira contra todos los requisitos ---------- */
function vistaGiras() {
  const ids = Object.keys(S.datos.giras).filter(g => S.datos.fechas.some(f => f.gira === g && (!S.filtro || (f.cat || f.artista) === S.filtro)));
  if (!ids.length) return '<div class="vacio">No hay giras' + (S.filtro ? ' de ' + esc(S.filtro) : '') + ' por ahora.</div>';
  return ids.map(id => {
    const g = S.datos.giras[id], fs = S.datos.fechas.filter(f => f.gira === id), cols = [...new Set(fs.flatMap(f => f.reqs.map(r => r.r)))];
    const ps = fs.map(pctDe).filter(p => p !== null), p = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : null;
    return '<div class="card"><div class="fila">' + avatar(g.artista, 42) + '<div style="flex:1;min-width:0"><div class="t1" style="font-size:17px">' + esc(g.nombre || id) + '</div><div class="t2">' + esc(g.artista) + ' · ' + fs.length + (fs.length === 1 ? ' show' : ' shows') + (p !== null ? ' · ' + p + '% listo' : '') + '</div></div></div>' +
      '<div class="matriz"><table><thead><tr><th>Requisito</th>' + fs.map(f => '<th><button data-show="' + esc(f.id) + '">' + esc(f.ciudad || f.venue || f.id) + '<small>' + esc(fechaCorta(f)) + '</small></button></th>').join('') + '</tr></thead><tbody>' +
      cols.map(c => '<tr><th>' + esc(c) + '</th>' + fs.map(f => { const r = pendientes(f).find(x => x.r === c), v = !r ? '–' : r.v === 'N/A' ? 'N/A' : REQ_OK.indexOf(r.v) >= 0 ? '✓' : 'Falta'; return '<td class="' + (v === '✓' ? 'si' : v === 'Falta' ? 'no' : '') + '">' + (r && hayPend() ? '<button data-show="' + esc(f.id) + '" data-pen="' + esc(c) + '" aria-label="' + esc(c + ' en ' + (f.ciudad || f.venue || f.id) + ': ' + (v === '✓' ? 'resuelto' : v === 'N/A' ? 'no aplica' : 'falta')) + '">' + v + '</button>' : v) + '</td>'; }).join('') + '</tr>').join('') +
      '</tbody></table></div>' + botonesGira(g) + (g.hdr ? '<div class="links"><a href="' + esc(g.hdr) + '" target="_blank" rel="noopener">Hoja de ruta de la gira</a></div>' : '') + '</div>';
  }).join('');
}

/** Dato que falta (no es lo mismo que "A confirmar", que es un Estado). */
const SIN_LUGAR = 'Lugar [A COMPLETAR]';
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function vistaFechas() {
  const cats = [...new Set(S.datos.fechas.map(f => f.cat || f.artista))];
  const q = norm(S.buscar).trim();
  const fs = S.datos.fechas.filter(f => (!S.filtro || (f.cat || f.artista) === S.filtro) && (!q || norm([f.venue, f.ciudad, f.artista, f.id, f.gira].join(' ')).indexOf(q) >= 0));
  let h = '<div class="fila-buscar"><input id="buscar" type="search" placeholder="Buscar lugar, ciudad o artista" aria-label="Buscar" value="' + esc(S.buscar) + '"><button class="btn p" data-al="abrir" aria-label="Nueva fecha o gira">+ Nueva</button></div>';
  h += '<div class="seg seg4">' + [['', 'Lista'], ['cal', 'Calendario']].concat(Object.keys(S.datos.giras).length ? [['gira', 'Por gira']] : [], [['fin', 'Finalizados']]).map(x => '<button data-modo="' + x[0] + '" class="' + (S.modo === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
  if (S.modo === 'fin') return h + vistaFinalizados(); // Finalizados vive adentro de Fechas (deja lugar a Posteos en la barra)
  if (cats.length > 1) {
    h += '<div class="filtros"><button class="filtro todos' + (!S.filtro ? ' on' : '') + '" data-filtro="">Todos</button>' +
      cats.map(c => '<button class="filtro' + (S.filtro === c ? ' on' : '') + '" data-filtro="' + esc(c) + '">' + avatar(c, 24) + esc(c) + '</button>').join('') + '</div>';
  }
  if (S.modo === 'gira' && !q) return h + vistaGiras();
  if (S.modo === 'cal' && !q) return h + vistaCalendario(fs);
  if (!fs.length) return h + '<div class="vacio">' + (q ? 'Nada coincide con la búsqueda.</div>' : 'No tenés fechas ' + (S.filtro ? 'de ' + esc(S.filtro) + ' ' : '') + 'por ahora.</div>');
  let mes = '';
  fs.forEach(f => {
    const d = fechaDe(f.fecha), m = d ? MESES[d.getMonth()] + ' ' + d.getFullYear() : 'Sin fecha';
    if (m !== mes) { mes = m; h += '<div class="mes">' + esc(m) + '</div>'; }
    h += tarjeta(f);
  });
  return h;
}
function tarjeta(f) {
    const d = fechaDe(f.fecha), g = f.gira && S.datos.giras[f.gira], p = pctDe(f);
    const pend = f.nuevo || S.cola.some(o => o.op.show === f.id);
    return '<div class="card tap' + (ancho() && S.show === f.id ? ' sel' : '') + '" data-show="' + esc(f.id) + '"><div class="fila">' +
      '<div class="dia"><div class="d">' + (d ? d.getDate() : '–') + '</div><div class="s">' + (d ? DIAS[d.getDay()] : 'a conf.') + '</div></div>' +
      avatar(f.cat || f.artista, 38) + '<div style="flex:1;min-width:0">' +
      '<div class="t1">' + esc(f.venue || SIN_LUGAR) + '</div>' +
      '<div class="t2">' + esc(f.cat === 'Corta Producciones' ? f.artista + ' · Corta' : f.artista) + (f.ciudad ? ' · ' + esc(f.ciudad) : '') + '</div>' +
      '<span class="chip ' + (f.estado === 'Confirmado' ? 'ok' : 'warn') + '">' + esc(f.estado || 'A confirmar') + '</span>' +
      (g ? '<span class="chip">' + esc(f.gira) + '</span>' : '') + (f.formato ? '<span class="chip">' + esc(formatoTxt(f)) + '</span>' : '') +
      (pend ? '<span class="chip n">⏳ sin subir</span>' : '') +
      (p !== null ? '<div class="barra"><i style="width:' + Math.round(p) + '%"></i></div>' : '') + '</div></div></div>';
}

function vistaShow() {
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) { S.vista = 'fechas'; return vistaFechas(); }
  if (f.nuevo) return vistaShowNuevo(f); // todavía sin subir (altas.js)
  const d = fechaDe(f.fecha), g = f.gira && S.datos.giras[f.gira];
  const nD = diasA(f);
  let h = (ancho() ? '' : '<button class="volver" data-a="volver">‹ ' + (S.volverA === 'hoy' ? 'Hoy' : S.volverA === 'tareas' ? 'Pendientes' : 'Fechas') + '</button>') +
    '<div class="cab">' + avatar(f.cat || f.artista, 54) + '<div><h2>' + esc(f.venue || SIN_LUGAR) + '</h2><div class="t2">' + esc(f.artista) + (f.ciudad ? ' · ' + esc(f.ciudad) : '') +
    (nD !== null && nD >= 0 ? ' · ' + (nD === 0 ? 'hoy' : nD === 1 ? 'mañana' : 'en ' + nD + ' días') : '') + '</div></div></div>';
  h += '<div class="accesos">' + (lugar(f) ? '<a href="' + esc(mapa(f)) + '" target="_blank" rel="noopener">Cómo llegar</a>' : '') + '<button data-a="compartir">Compartir</button></div>';
  const nF = faltantes(f).length, lisV = staffVista(f), sinConf = lisV.filter(x => x.nombre && x.conf === 'Pendiente').length;
  const tabs = esBanda() ? [['resumen', 'Resumen', 0], ['hoja', 'Hoja', 0]] : [['resumen', 'Resumen', nF], ['staff', 'Staff', sinConf], ['hoja', 'Hoja', 0], ['contactos', 'Contactos', 0], ['invitados', 'Invitados', 0]];
  h += '<div class="seg seg5">' + tabs.map(t => '<button data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + (t[2] ? ' <span class="nb" aria-label="' + t[2] + (t[0] === 'staff' ? ' sin confirmar' : ' por resolver') + '">' + t[2] + '</span>' : '') + '</button>').join('') + '</div>';
  if (S.tab === 'staff') return h + tabStaff(f);
  if (S.tab === 'hoja') return S.ed ? editorHoja(f) : h + cardSetlist(f) + tabHoja(f);
  if (S.tab === 'contactos') return h + tabContactos(f);
  if (S.tab === 'invitados') return h + tabInvitados(f);
  h += cardImportante(f) + cardCobro(f) + cardPendientes(f) + cardHosp(f) + cardLugar(f);
  h += '<h2 class="sec">Datos</h2><div class="card">' +
    kv('Fecha', d ? DIAS[d.getDay()] + ' ' + d.toLocaleDateString('es-AR') : f.fechaTxt || (f.estado === 'A confirmar' ? 'A confirmar' : '[A COMPLETAR]')) + kv('Ciudad', f.ciudad) + kv('ID', f.id + (g ? ' · ' + f.gira + ' ' + (g.nombre || '') : '')) +
    kv('Estado', f.estado) + kv('Formato', formatoTxt(f)) + kvResp(f) + kvAcceso(f) + '</div>';
  h += '<div class="links">' + (f.hdr ? '<a href="' + esc(f.hdr) + '" target="_blank">Hoja de ruta (Drive)</a>' : '') + (f.staffUrl ? '<a href="' + esc(f.staffUrl) + '" target="_blank">Planilla de staff</a>' : '') +
    (f.conta ? '<a href="' + esc(f.conta) + '" target="_blank">Liquidación (Sheets)</a>' : '') + botonLiq(f.id) + botonAvance(f) + '</div>' + avanceInfo(f);
  h += pieShow(f);
  return h;
}

/** Un puesto con su gente: se usa en la pestaña Staff y en Pendientes. */
function puestoHtml(f, p, lista) {
      let h = '';
      const gente = lista.filter(x => x.puesto === p && x.nombre), noVa = lista.some(x => x.puesto === p && x.conf === 'No va');
      h += '<div class="puesto"><div class="tit"><span>' + esc(p) + (noVa && !gente.length ? ' <span class="chip">No va</span>' : '') + '</span>' + (S.agregando === p ? '' : '<button class="btn s" data-agregar="' + esc(p) + '">+ Agregar</button>') + '</div>';
      gente.forEach(x => {
        h += '<div class="persona"><span class="nom">' + esc(x.nombre) + (x.pend ? ' <span class="pend">⏳</span>' : '') + (x.tel ? '<br><a class="t2" href="tel:' + esc(x.tel) + '">' + esc(x.tel) + '</a>' : '') + (chipSeguro(x) ? '<br>' + chipSeguro(x) : '') + '</span>' +
          (x.conf === 'Pendiente' && telWA(telDe(x)) ? '<a class="btn s" target="_blank" rel="noopener" href="https://wa.me/' + telWA(telDe(x)) + '?text=' + encodeURIComponent(convocatoria(f, x)) + '">Convocar</a>' : '') +
          '<select class="' + (x.conf === 'Sí' ? 'ok' : x.conf === 'No' ? 'bad' : 'warn') + '" aria-label="Confirmación de ' + esc(x.nombre) + '" data-conf="' + esc(p) + '|' + esc(x.nombre) + '|' + esc(x.conf) + '">' + S.datos.conf.map(c => '<option' + (c === x.conf ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>' +
          '<button class="btn s peligro" aria-label="Sacar a ' + esc(x.nombre) + '" data-quitar="' + esc(p) + '|' + esc(x.nombre) + '|' + esc(x.conf) + '">✕</button></div>';
        const nG = x.conf === 'No' || x.conf === 'No va' ? 0 : fechasPara(f, p, x.nombre, x.conf).length;
        if (nG) h += '<button class="btn s gira" data-p="staffGira" data-x="' + esc(p) + '|' + esc(x.nombre) + '|' + esc(x.conf) + '">' + (x.conf === 'Sí' ? 'Confirmar' : 'Poner') + ' a ' + esc(x.nombre.split(' ')[0]) + ' en ' + (nG === 1 ? 'otra fecha' : 'otras ' + nG + ' fechas') + ' de la gira</button>';
      });
      if (!gente.length && !noVa) h += '<div class="t2" style="margin-top:6px">Sin asignar · <a href="#" data-nova="' + esc(p) + '" style="color:var(--mut)">este show no lleva</a>' + (fechasNoVa(f, p).length ? ' · <button class="enl" data-p="novaGira" data-x="' + esc(p) + '">la gira no lleva</button>' : '') + '</div>';
      if (S.agregando === p) {
        h += '<div style="margin-top:8px"><input list="dir" id="nuevoNom" placeholder="Nombre y apellido" autocomplete="off"><datalist id="dir">' + S.datos.staffDir.map(x => '<option value="' + esc(x.n) + '">' + esc(x.rol) + '</option>').join('') + '</datalist>' +
          '<select id="nuevoConf" style="margin-top:8px">' + S.datos.conf.filter(c => c !== 'No va').map(c => '<option>' + c + '</option>').join('') + '</select>' + tildeGira('nuevoGira', otrasGira(f).filter(g => !g.nuevo).length, 'También en') +
          '<div class="accesos"><button data-a="cancelar">Cancelar</button><button class="pri" data-guardar-staff="' + esc(p) + '">Guardar</button></div></div>';
      }
      h += '</div>';
      return h;
}

function tabStaff(f) {
  let h = '<div class="card">';
  if (f.nuevo) h += '<div class="t2">Cuando se suba la fecha vas a poder cargar el staff.</div>';
  else {
    const lista = staffVista(f), puestos = S.datos.puestos.concat(lista.map(x => x.puesto).filter((p, i, a) => p && S.datos.puestos.indexOf(p) < 0 && a.indexOf(p) === i));
    if (!f.staffUrl) h += '<div class="t2" style="padding-bottom:10px">La planilla de staff se crea sola cuando cargás a la primera persona.</div>';
    puestos.forEach(p => { h += puestoHtml(f, p, lista); });
    if (resumenSeguro(f)) h = '<div class="card">' + resumenSeguro(f) + '</div>' + h;
  }
  h += '</div>';

  return h;
}

/** Resumen para mandar por WhatsApp. No lleva arreglo, liquidación ni teléfonos. */
function resumenShow(f) {
  const st = staffVista(f).filter(x => x.nombre && x.conf !== 'No' && x.conf !== 'No va');
  return ['*' + f.artista + (f.venue ? ' · ' + f.venue : '') + '*', fechaCorta(f) + (f.ciudad ? ' · ' + f.ciudad : ''), f.formato ? 'Formato: ' + formatoTxt(f) : '',
    st.length ? '\nStaff:\n' + st.map(x => '- ' + x.puesto + ': ' + x.nombre + (x.conf === 'Sí' ? '' : ' (a confirmar)')).join('\n') : '', lugar(f) ? '\nMapa: ' + mapa(f) : '', f.hdr ? 'Hoja de ruta: ' + f.hdr : ''].filter(Boolean).join('\n');
}
function kv(k, v) { return v ? '<div class="kv"><span>' + esc(k) + '</span><span style="text-align:right">' + esc(v) + '</span></div>' : ''; }

function vistaGastos() {
  const gs = S.datos.gastos; if (!gs.length) return '<div class="vacio">No cargás gastos.</div>';
  const g = gs.find(x => x.art === S.artGasto) || gs[0]; S.artGasto = g.art;
  let h = '';
  if (gs.length > 1) h += '<select id="artG" aria-label="Artista">' + gs.map(x => '<option' + (x.art === g.art ? ' selected' : '') + '>' + esc(x.art) + '</option>').join('') + '</select>';
  h += '<h2 class="sec">Nuevo gasto · ' + esc(g.art) + '</h2><div class="card">' +
    '<label for="gShow">Show</label><select id="gShow">' + g.opciones.map(o => '<option value="' + esc(o.split(' ')[0]) + '">' + esc(o) + '</option>').join('') + '</select>' +
    '<label for="gConc">Concepto</label><input id="gConc" placeholder="Nafta, peajes, comida, hotel…">' +
    '<label for="gMonto">Monto ($)</label><input id="gMonto" inputmode="decimal" placeholder="Ej.: 12500">' +
    '<label for="gPago">Pagó</label><input id="gPago" value="' + esc(S.datos.yo.nombre) + '">' +
    '<label for="gFecha">Fecha del gasto</label><input id="gFecha" type="date" value="' + hoyISO() + '">' +
    '<label>Foto del ticket</label><div class="accesos" style="margin-top:0"><label class="subir">Sacar o elegir foto<input id="gFoto" type="file" accept="image/*" capture="environment" aria-label="Foto del ticket"></label></div>' +
    '<div id="gPrev"></div><button class="btn p" data-a="guardarGasto" style="margin-top:12px;width:100%">Guardar gasto</button>' +
    '<div class="t2" style="margin-top:8px">Si no hay señal queda guardado en el teléfono y se sube solo.</div></div>';
  const pend = S.cola.filter(o => o.op.tipo === 'gasto' && o.op.art === g.art);
  h += '<h2 class="sec">Últimos gastos</h2>';
  if (!pend.length && !g.lista.length) h += '<div class="vacio">Todavía no hay gastos.</div>';
  pend.slice().reverse().forEach(o => { h += '<div class="card"><div class="t1">' + esc(o.op.concepto) + ' · ' + plata(o.op.monto) + '</div><div class="t2">' + esc(o.op.show) + ' · pagó ' + esc(o.op.pagado) + '</div><span class="chip n">⏳ por subir</span>' + (o.op.foto ? '<span class="chip">con foto</span>' : '') + '</div>'; });
  g.lista.forEach(x => { h += '<div class="card"><div class="t1">' + esc(x.concepto) + ' · ' + esc(x.monto) + '</div><div class="t2">' + esc(x.show) + ' · pagó ' + esc(x.pagado) + ' · ' + esc(x.fecha) + '</div>' + (x.foto ? '<a class="chip ok" href="' + esc(x.foto) + '" target="_blank">ver foto</a>' : '') + '<span class="chip ok">subido</span></div>'; });
  return h;
}

function vistaPend() {
  let h = !S.online ? '<div class="banner info">Sin señal: lo que cargues queda guardado en el celu y se sube solo cuando vuelva.</div>' : '';
  if (S.conflictos.length) {
    h += '<h2 class="sec">Conflictos: decidí cuál queda</h2>';
    S.conflictos.forEach(c => {
      h += '<div class="card"><div class="t1">' + esc(c.desc) + '</div><div class="t2">' + esc(c.msg) + '</div>' +
        (c.op.tipo === 'hoja' ? compararHoja(c) : c.op.tipo === 'lugar' ? '<details><summary>Ver lo mío</summary>' + verLugar(c.op.datos) + '</details><details><summary>Ver lo que está</summary>' + (c.actual && c.actual.d ? verLugar(c.actual.d) : '') + '</details>' : '') + '<button class="btn p s" data-c-mio="' + c.uid + '">Dejar lo mío</button><button class="btn s" data-c-suyo="' + c.uid + '">Dejar lo que está</button></div>';
    });
  }
  if (S.errores.length) {
    h += '<h2 class="sec">No se pudieron subir</h2>';
    S.errores.forEach(c => { h += '<div class="card"><div class="t1">' + esc(c.desc) + '</div><div class="t2">' + esc(c.msg) + '</div><button class="btn s" data-e-re="' + c.uid + '">Reintentar</button><button class="btn s peligro" data-e-x="' + c.uid + '">Descartar</button></div>'; });
  }
  h += '<h2 class="sec">Por subir</h2>';
  if (!S.cola.length) h += '<div class="vacio">Nada pendiente. Todo lo que cargaste ya está en la Base.</div>';
  S.cola.forEach(o => { h += '<div class="card"><div class="t1">' + esc(o.desc) + '</div><div class="t2">Cargado ' + new Date(o.ts).toLocaleString('es-AR') + '</div></div>'; });
  if (S.cola.length) h += '<button class="btn p" data-a="sync" style="width:100%">Subir ahora</button>';
  h += '<div class="t2" style="margin-top:20px">Última actualización: ' + (S.ult ? S.ult.toLocaleString('es-AR') : 'nunca') + '</div>';
  return h;
}

function vistaEquipo() {
  let h = '<h2 class="sec">Links del equipo (solo vos)</h2>';
  if (!S.equipo) { if (!S.cargandoEq) cargarEquipo(); return h + '<div class="vacio">' + (navigator.onLine ? 'Cargando…' : 'Necesitás señal para ver y renovar links.') + '</div>'; }
  h += '<div class="t2" style="margin:0 4px 10px">Cada link es personal y funciona como contraseña. Si alguien pierde el celu o lo compartió, tocá <b>Renovar</b>: el viejo deja de andar y le mandás el nuevo.</div>';
  h += formEquipo(); // accesos.js: sumar persona
  S.equipo.forEach(p => {
    const txt = 'Hola ' + p.nombre + '! Esta es tu app de Corta (funciona sin señal). Abrí este link en el celu, es personal, no lo compartas: ' + p.link +
      ' — En iPhone: copiá el link, Compartir → Agregar a inicio, abrila desde el ícono y pegalo.';
    const tel = String(p.tel || '').replace(/\D/g, '');
    h += '<div class="card"><div class="t1">' + esc(p.nombre) + (p.nombre.toLowerCase() === S.datos.yo.nombre.toLowerCase() ? ' (vos)' : '') + '</div><div class="t2" style="word-break:break-all">' + esc(p.link) + '</div>' +
      '<a class="btn s p" href="https://wa.me/' + tel + '?text=' + encodeURIComponent(txt) + '" target="_blank">Mandar por WhatsApp</a>' +
      '<button class="btn s" data-copiar="' + esc(p.link) + '">Copiar</button>' +
      '<button class="btn s peligro" data-renovar="' + esc(p.nombre) + '">Renovar</button>' + (p.nombre.toLowerCase() === S.datos.yo.nombre.toLowerCase() ? '' : '<button class="btn s peligro" data-acc="baja" data-x="' + esc(p.nombre) + '">Dar de baja</button>') + '</div>';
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
function verPanel() { const p = document.querySelector('.panel'); if (p) p.previousElementSibling.scrollIntoView({ block: 'center' }); }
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
  const t = e.target.closest('[data-v],[data-show],[data-a],[data-agregar],[data-guardar-staff],[data-quitar],[data-nova],[data-c-mio],[data-c-suyo],[data-e-re],[data-e-x],[data-copiar],[data-renovar],[data-filtro],[data-modo],[data-tab],#estado,#tema');
  if (!t) return;
  if (S.ed && (t.dataset.v || t.dataset.show || t.dataset.tab)) { const toc = S.ed.tocado; await guardarBorrador(); S.ed = null; if (toc) toast('Tu borrador quedó guardado en este dispositivo.'); }
  if (t.id === 'tema') {
    const nuevo = document.documentElement.dataset.tema === 'claro' ? 'oscuro' : 'claro';
    document.documentElement.dataset.tema = nuevo; try { localStorage.setItem('tema', nuevo); } catch (err) {}
    document.querySelector('meta[name=theme-color]').content = nuevo === 'claro' ? '#f6f6f7' : '#0e0e10';
    render(); return;
  }
  if (t.hasAttribute('data-modo')) { S.modo = t.dataset.modo; render(); return; }
  if (t.hasAttribute('data-filtro')) { S.filtro = t.dataset.filtro; render(); return; }
  if (t.dataset.copiar) { try { await navigator.clipboard.writeText(t.dataset.copiar); toast('Copiado.'); } catch (err) { prompt('Copiá el link:', t.dataset.copiar); } return; }
  if (t.dataset.renovar) {
    const n = t.dataset.renovar, yo = n.toLowerCase() === S.datos.yo.nombre.toLowerCase();
    if (!confirm('¿Renovar el link de ' + n + '? El actual deja de funcionar' + (yo ? ' (en este celu se actualiza solo; en tus otros dispositivos vas a tener que pegar el nuevo)' : '') + '.')) return;
    S.equipo = null; render(); cargarEquipo(n); return;
  }
  if (t.dataset.v || t.dataset.show || t.dataset.tab) { S.pen = t.dataset.pen || ''; S.lugEd = S.contEd = S.invEd = S.cobEd = ''; }
  if (t.id === 'estado') { if (S.cola.length || S.conflictos.length || S.errores.length || S.vista === 'pend') { S.vista = S.vista === 'pend' ? 'hoy' : 'pend'; render(); window.scrollTo(0, 0); } sincronizar(); return; }
  if (t.dataset.v) { S.vista = t.dataset.v; S.agregando = ''; S.tab = 'resumen'; S.post = null; S.ped = null; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.show) {
    if (S.vista !== 'show') S.volverA = S.vista === 'hoy' || S.vista === 'tareas' ? S.vista : 'fechas';
    S.show = t.dataset.show; S.agregando = ''; S.tab = t.dataset.tab || 'resumen';
    if (S.pen) abrirPen(S.datos.fechas.find(x => x.id === S.show), S.pen);
    if (t.dataset.parteHoja) S.hojaSel = { show: S.show, parte: t.dataset.parteHoja };
    if (ancho()) { S.vista = 'fechas'; render(); const det = document.querySelector('.det'); if (det) det.scrollTop = 0; if (S.pen) verPanel(); }
    else { if (S.vista !== 'show') history.pushState({ show: 1 }, ''); S.vista = 'show'; render(); window.scrollTo(0, 0); if (S.pen) verPanel(); }
    return;
  }
  if (t.dataset.tab) { S.tab = t.dataset.tab; S.agregando = ''; render(); return; }
  const f = S.datos && S.datos.fechas.find(x => x.id === S.show);
  if (t.dataset.agregar) { S.agregando = t.dataset.agregar; render(); const i = $('#nuevoNom'); if (i) i.focus(); return; }
  if (t.dataset.nova) { e.preventDefault(); const p = t.dataset.nova; await opStaff(f, 'agregar', p, '', 'No va'); toast('Marcado: este show no lleva ' + p + '.', () => opStaff(f, 'quitar', p, '', '', { nombre: '', conf: 'No va' })); return; }
  if (t.dataset.guardarStaff) {
    const nom = ($('#nuevoNom').value || '').trim(), conf = $('#nuevoConf').value, gira = $('#nuevoGira') && $('#nuevoGira').checked; if (!nom) { marcarFalta(['#nuevoNom'], 'Poné el nombre.'); return; }
    const ch = conf !== 'No' ? choquesDe(f, nom) : [];
    if (ch.length && !confirm('Ya está en ' + ch.map(g => (g.venue || g.id) + ' (' + g.artista + ')').join(' y ') + ' ese día. ¿Lo cargás igual?')) return;
    S.agregando = '';
    await opStaff(f, 'agregar', t.dataset.guardarStaff, nom, conf);
    if (gira && conf !== 'No') await staffGira(f, t.dataset.guardarStaff, nom, conf);
    if (!S.datos.staffDir.some(x => x.n.toLowerCase() === nom.toLowerCase())) toast(nom + ' no está en la Base de staff: cargá sus datos desde la compu o con el formulario de alta para el seguro.');
    return;
  }
  if (t.dataset.quitar) {
    const [p, n, c] = t.dataset.quitar.split('|');
    await opStaff(f, 'quitar', p, '', '', { nombre: n, conf: c });
    toast('Sacaste a ' + n + ' de ' + p + '.', () => opStaff(f, 'agregar', p, n, c)); return;
  }
  if (t.dataset.cMio) {
    const c = S.conflictos.find(x => x.uid === t.dataset.cMio); if (!c) return;
    S.conflictos = S.conflictos.filter(x => x !== c); await DB.set('conflictos', S.conflictos);
    if (c.op.tipo === 'pendiente' || c.op.tipo === 'cobro') { await encolar(Object.assign({}, c.op, { uid: uid(), base: c.actual }), c.desc); return; }
    if (c.op.tipo === 'contacto') { // si lo borraron, se vuelve a crear entero
      await encolar(Object.assign({}, c.op, { uid: uid() }, c.actual ? { base: c.actual } : { nuevo: true, cambios: Object.assign({}, c.op.base, c.op.cambios), base: {} }), c.desc); return;
    }
    if (c.op.tipo === 'plata') { await encolar(Object.assign({}, c.op, { uid: uid(), base: c.actual }), c.desc); return; } // queda lo mío
    if (c.op.tipo === 'invitado') { await encolar(Object.assign({}, c.op, { uid: uid(), base: c.actual ? c.actual.rev : null }), c.desc); return; } // queda lo mío
    if (c.op.tipo === 'posteo') { await encolar(Object.assign({}, c.op, { uid: uid(), base: c.actual ? c.actual.rev : null }), c.desc); return; } // posteos.js: queda lo mío
    if (c.op.tipo === 'hoja' || c.op.tipo === 'lugar') { await encolar(Object.assign({}, c.op, { uid: uid(), base: c.actual ? c.actual.rev : '' }), c.desc); return; }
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
    await cambiarPersona(m[1]); return;
  }
  if (a === 'copiarLink') { const l = location.origin + '/#k=' + S.k; try { await navigator.clipboard.writeText(l); toast('Link copiado. Ahora: Compartir → Agregar a inicio.'); } catch (err) { prompt('Copiá tu link:', l); } return; }
  if (a === 'ocultarIos') { try { localStorage.setItem('iosHasta', String(Date.now() + 7 * 864e5)); } catch (err) {} render(); return; }
  if (a === 'volver') { history.back(); return; }
  if (a === 'compartir') {
    const txt = resumenShow(f);
    if (navigator.share) { try { await navigator.share({ text: txt }); } catch (err) { if (err.name !== 'AbortError') toast('No se pudo compartir.'); } }
    else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
    return;
  }
  if (a === 'cancelar') { S.agregando = ''; render(); }
  else if (a === 'sync') sincronizar();
  else if (a === 'instalar' && S.instalar) { S.instalar.prompt(); S.instalar = null; render(); }
  else if (a === 'guardarGasto') {
    const g = S.datos.gastos.find(x => x.art === S.artGasto);
    const monto = Number(String($('#gMonto').value).replace(/\./g, '').replace(',', '.')), conc = $('#gConc').value.trim();
    if (!conc || !monto) { marcarFalta([!conc && '#gConc', !monto && '#gMonto'].filter(Boolean), 'Completá concepto y monto.'); return; }
    if (S.guardando) return;
    S.guardando = true; t.disabled = true;
    try {
      const file = $('#gFoto').files[0];
      const op = { uid: uid(), tipo: 'gasto', art: g.art, show: $('#gShow').value, concepto: conc, monto: monto, pagado: $('#gPago').value.trim(), fecha: $('#gFecha').value };
      if (file) op.foto = { b64: await fotoB64(file), mime: 'image/jpeg' };
      S.formN++; // formulario nuevo: recién ahora se vacía
      await encolar(op, 'Gasto ' + op.show + ' · ' + conc + ' · ' + plata(monto) + (file ? ' · con foto' : ''), !!file);
      toast(navigator.onLine ? 'Gasto guardado. Subiendo…' : 'Gasto guardado en el teléfono. Se sube cuando haya señal.');
    } catch (err) { toast('No pude guardar la foto: ' + err.message); t.disabled = false; }
    S.guardando = false;
  }
});

document.addEventListener('input', e => { if (e.target.id === 'buscar') { S.buscar = e.target.value; render(); } });
// botón Atrás del celular: vuelve del show a la lista en vez de cerrar la app
window.addEventListener('popstate', () => { if (S.vista === 'ficha') { S.vista = S.vistaAntes || 'buscar'; S.ficha = null; render(); window.scrollTo(0, 0); return; } });
window.addEventListener('popstate', () => { if (S.vista === 'show') { guardarBorrador(); S.ed = null; S.vista = S.volverA; S.agregando = ''; S.pen = ''; S.lugEd = S.contEd = ''; render(); window.scrollTo(0, 0); } });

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
window.addEventListener('offline', () => { S.online = false; render(true); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.instalar = e; render(); });
let anchoAntes = null;
window.addEventListener('resize', () => { const a = ancho(); if (a !== anchoAntes) { anchoAntes = a; if (S.datos) render(); } });
try { document.querySelector('meta[name=theme-color]').content = document.documentElement.dataset.tema === 'claro' ? '#f6f6f7' : '#0e0e10'; } catch (e) {}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });

/* Visitas (Cloudflare Web Analytics, setup manual: el snippet del panel, token público).
 * Se agrega desde acá y no en el HTML: así nunca ve la dirección con #k=<clave> (inicio() la borra antes).
 * Solo en app.cortaproducciones.ar; sin "spa" (no mide cambios de #); no va al SHELL de sw.js (sin señal no mide).
 * Las páginas /avance/ las arma worker.js aparte y no lo cargan. Lo prueba pruebas/app/visitas.js. */
function cargarVisitas() {
  if (location.hostname !== 'app.cortaproducciones.ar' || /[#?&]k=/.test(location.href) || document.querySelector('script[data-cf-beacon]')) return;
  const s = document.createElement('script');
  s.type = 'module'; s.defer = true; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', '{"token": "cc9e7f2dcb1245fea2ca46788acdc8e5"}');
  document.head.appendChild(s);
}

// Arranca cuando ya corrieron todos los scripts (tareas.js, cierre.js…): si no, con señal lenta render() podía correr antes y quedar en "Cargando…".
async function inicio() {
  await DB.abrir();
  const m = /[#&]k=([A-Za-z0-9]+)/.exec(location.hash);
  if (m) {
    const ant = await DB.get('k'), d = await DB.get('datos');
    if (ant && ant !== m[1] && d && d.yo) S.linkOtro = { k: m[1] }; // este dispositivo ya es de alguien: no se cambia de persona sin preguntar (persona.js)
    else await DB.set('k', m[1]);
    history.replaceState(null, '', '/');
  }
  cargarVisitas(); // Cloudflare Web Analytics: recién ahora, con la clave ya fuera de la dirección
  S.k = (await DB.get('k')) || '';
  S.datos = (await DB.get('datos')) || null;
  const u = await DB.get('ult'); S.ult = u ? new Date(u) : null;
  S.conflictos = (await DB.get('conflictos')) || [];
  S.errores = (await DB.get('errores')) || [];
  S.cola = await DB.cola();
  S.borradores = (await DB.get('borradores')) || {};
  render();
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  mirarLinkOtro();
  sincronizar();
  setInterval(() => { if (navigator.onLine && (S.cola.length || Date.now() - (S.ult ? S.ult.getTime() : 0) > 5 * 60000)) sincronizar(); }, 60000);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicio); else inicio();
