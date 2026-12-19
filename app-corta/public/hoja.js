/* Hoja de ruta dentro de la app: se lee y se edita por días, también sin señal.
 * Cada parte (datos generales o un día) es un cambio aparte en la cola. rev = id del último cambio de esa parte. */
const claveHoja = f => f.gira || f.id;
const puedeHoja = () => !!(S.datos && S.datos.hdrs); // la Base solo manda shows propios, y vuelve a controlar al guardar

/** La hoja con lo pendiente de subir aplicado: {parte: {rev, d, quien, pend}} */
function hojaVista(clave) {
  const out = Object.assign({}, (S.datos.hdrs || {})[clave]);
  S.cola.forEach(o => { if (o.op.tipo === 'hoja' && o.op.clave === clave) out[o.op.parte] = { rev: o.op.uid, d: o.op.datos, quien: S.datos.yo.nombre, pend: true }; });
  return out;
}
function diasHoja(clave) {
  const h = hojaVista(clave);
  return Object.keys(h).filter(p => p !== 'general' && h[p].d).map(p => Object.assign({ parte: p }, h[p])).sort((a, b) => (a.d.fecha || '9999') < (b.d.fecha || '9999') ? -1 : 1);
}
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fechaLarga = iso => { const d = fechaDe(iso); return d ? DIAS_LARGOS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()] : 'Fecha a confirmar'; };
const mapas = dir => !dir ? '' : '<div class="mapas"><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(dir) + '">Google Maps</a>' +
  '<a target="_blank" rel="noopener" href="https://waze.com/ul?navigate=yes&q=' + encodeURIComponent(dir) + '">Waze</a></div>';
const tituloHoja = f => f.gira && S.datos.giras[f.gira] ? S.datos.giras[f.gira].nombre || f.gira : f.venue || f.id;

/* ---------- Lectura ---------- */
const minutos = h => { const m = /^(\d{1,2})[:.](\d{2})/.exec(h || ''); return m ? m[1] * 60 + +m[2] : null; };
/** Duración: la escrita a mano o, si hay inicio y fin, la calculada (también si pasa la medianoche). */
function durDe(r) {
  if (r.dur) return r.dur;
  const a = minutos(r.h), b = minutos(r.fin); if (a === null || b === null || a === b) return '';
  const n = (b - a + 1440) % 1440, h = Math.floor(n / 60), m = n % 60;
  return h ? h + ' h' + (m ? ' ' + m : '') : m + ' min';
}
const TRAZOS = {
  hotel: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/>',
  comida: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 3.5-3 6.500 0 2 1 3 3 3zM17 12v9"/>',
  prueba: '<path d="M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M4 12h4M10 8h4M16 15h4"/>',
  show: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  puertas: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12v.5"/>',
  prensa: '<path d="M4 10v4l11 5V5zM15 9a3 3 0 0 1 0 6M7 15v4h3v-2.500"/>',
  armado: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  viaje: '<rect x="5" y="4" width="14" height="13" rx="2.500"/><path d="M5 11h14M8 17v3M16 17v3M8.500 14h.01M15.500 14h.01"/>',
  lugar: '<path d="M12 21c4-4.500 7-7.800 7-11a7 7 0 0 0-14 0c0 3.200 3 6.500 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
  hora: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'
};
const ico = k => svg(TRAZOS[k]);
/** El ícono sale del texto; si no se reconoce, un reloj. */
function tipoFila(q) {
  const t = norm(q);
  return /prueba|soundcheck|line ?check/.test(t) ? 'prueba' : /puertas/.test(t) ? 'puertas' : /desarme|armado|carga|backline/.test(t) ? 'armado' : /\bshow\b/.test(t) ? 'show' :
    /almuerzo|cena|desayuno|comida|merienda|catering/.test(t) ? 'comida' : /^(salida|llegada)/.test(t) ? 'viaje' : /check.?in|check.?out|hotel/.test(t) ? 'hotel' : /radio|nota |nota$|prensa|entrevista/.test(t) ? 'prensa' :
    /salida|llegada|viaje|traslado|lobby|terminal|micro|vuelo|grupo|encuentro/.test(t) ? 'viaje' : 'hora';
}
function filaHoja(r, clase) {
  const k = tipoFila(r.q), du = durDe(r);
  return '<div class="hf ' + k + (r.h ? '' : ' sin') + (clase || '') + '"><div class="hr"><b>' + esc(r.h || '--:--') + '</b>' + (r.fin ? '<span>' + esc(r.fin) + '</span>' : '') + '</div><div class="ic">' + ico(k) + '</div>' +
    '<div class="cu"><div class="q">' + esc(r.q) + '</div>' + (r.dir ? '<div class="t2">' + esc(r.dir) + '</div>' + mapas(r.dir) : '') + '</div>' + (du ? '<span class="dur">' + esc(du) + '</span>' : '') + '</div>';
}
/** Los horarios que todos preguntan, arriba de todo. */
function claves(d) {
  const fs = d.bloques.flatMap(b => b.filas).filter(r => r.h), de = k => fs.find(r => tipoFila(r.q) === k);
  const xs = [['Encuentro', d.encHora], ['Prueba', (de('prueba') || {}).h], ['Puertas', (de('puertas') || {}).h], ['Show', (de('show') || {}).h]].filter(x => x[1]);
  return xs.length > 1 ? '<div class="claves">' + xs.map(x => '<div><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join('') + '</div>' : '';
}
const ficha = (k, t, cuerpo) => '<div class="ficha"><div class="ic">' + ico(k) + '</div><div class="cu"><span class="et">' + t + '</span>' + cuerpo + '</div></div>';
function cuerpoDia(d) {
  const ho = d.hotel || {};
  return '<span class="diah">' + esc(fechaLarga(d.fecha)) + '</span><h2>' + esc(d.titulo || 'Sin título') + '</h2>' + (d.ciudad ? '<div class="t2">' + esc(d.ciudad) + '</div>' : '') + claves(d) +
    (d.encHora || d.encLugar ? ficha('viaje', 'Punto de encuentro', '<b>' + esc([d.encHora, d.encLugar].filter(Boolean).join(' · ')) + '</b>' + mapas(d.encLugar)) : '') +
    (d.dir || d.acceso ? ficha('lugar', 'Lugar', (d.dir ? '<b>' + esc(d.dir) + '</b>' : '') + (d.acceso ? '<div class="t2 pre">' + esc(d.acceso) + '</div>' : '') + mapas(d.dir)) : '') +
    (d.tramos || []).map(fichaTramo).join('') +
    (ho.nombre || ho.dir ? ficha('hotel', 'Hotel', '<b>' + esc(ho.nombre || ho.dir) + '</b>' + (ho.nombre && ho.dir ? '<div class="t2">' + esc(ho.dir) + '</div>' : '') +
      (ho.checkin || ho.checkout ? '<div class="t2 num">' + esc([ho.checkin ? 'Check-in ' + ho.checkin : '', ho.checkout ? 'Check-out ' + ho.checkout : ''].filter(Boolean).join(' · ')) + '</div>' : '') +
      (ho.reserva ? '<div class="t2">Reserva: <span class="num" style="color:var(--tx)">' + esc(ho.reserva) + '</span> <button class="btn s" data-copiar="' + esc(ho.reserva) + '">Copiar</button></div>' : '') + (ho.notas ? '<div class="t2 pre">' + esc(ho.notas) + '</div>' : '') +
      (ho.tel ? '<div class="mapas"><a href="tel:' + esc(ho.tel.replace(/[^\d+]/g, '')) + '">' + esc(ho.tel) + '</a></div>' : '') + mapas(ho.dir || ho.nombre)) : '') +
    (d.traslados ? ficha('viaje', 'Traslados', '<div class="pre">' + esc(d.traslados) + '</div>') : '') +
    d.bloques.map(b => (b.titulo ? '<h3 class="sub">' + esc(b.titulo) + '</h3>' : '') + '<div class="linea">' + b.filas.map(r => filaHoja(r)).join('') + '</div>').join('') +
    (d.notas ? '<h3 class="sub">Notas</h3><div class="hdr">' + esc(d.notas) + '</div>' : '');
}
function cuerpoGeneral(g) {
  return (g.checklist.length ? '<h3 class="sub">Checklist de equipo</h3>' + g.checklist.map(c => c.imp ? '<div class="imp">Imprescindible: ' + esc(c.t) + '</div>' : '<div class="req">' + esc(c.t) + '</div>').join('') : '') +
    (g.viajan ? '<h3 class="sub">Equipo que viaja</h3><div class="hdr">' + esc(g.viajan) + '</div>' : '') +
    (g.contactos.length ? '<h3 class="sub">Contactos de producción</h3>' + g.contactos.map(c => '<div class="req"><div>' + (c.rol ? '<div class="det">' + esc(c.rol) + '</div>' : '') + esc(c.nombre) + '</div>' +
      (c.tel ? '<a href="tel:' + esc(c.tel.replace(/[^\d+]/g, '')) + '">' + esc(c.tel) + '</a>' : '') + '</div>').join('') : '') +
    (g.notas ? '<h3 class="sub">Notas de producción</h3><div class="hdr">' + esc(g.notas) + '</div>' : '');
}
const marcaPend = x => x.pend ? '<span class="chip n">⏳ sin subir</span>' : x.quien ? '<span class="t2">Última edición: ' + esc(x.quien) + '</span>' : '';

/** Qué se está mirando: un día o 'general'. Arranca en el día de hoy si hay; si no, en el de este show. */
function parteVista(f, dias) {
  const v = S.hojaSel, ok = v && v.show === f.id && (v.parte === 'general' || dias.some(x => x.parte === v.parte));
  if (ok) return v.parte;
  const x = dias.find(y => y.d.fecha === hoyISO()) || dias.find(y => y.parte === f.id) || dias.find(y => f.fecha && y.d.fecha === f.fecha) || dias[0];
  return x ? x.parte : 'general';
}

function tabHoja(f) {
  const clave = claveHoja(f), dias = diasHoja(clave), g = hojaVista(clave).general, edita = puedeHoja(), gd = g && g.d, hay = dias.length > 0 || !!gd;
  const txt = f.hdrId && S.datos.hojas[f.hdrId], lista = !!(gd && gd.lista);
  let h = '';
  Object.keys(S.borradores).filter(k => k.split('|')[0] === clave).forEach(k => {
    const p = esc(k.split('|')[1]);
    h += '<div class="banner">Tenés un borrador sin guardar. <button class="btn s p" data-h="editar" data-parte="' + p + '">Seguir</button> <button class="btn s" data-h="tirar" data-parte="' + p + '">Descartar</button></div>';
  });
  if (hay) {
    const sel = parteVista(f, dias), x = dias.find(y => y.parte === sel), faltan = x ? x.d.bloques.flatMap(b => b.filas).filter(r => !r.h).length : 0;
    const est = '<span class="chip ' + (lista ? 'ok' : 'warn') + '">' + (lista ? 'Lista' : 'Sin terminar') + '</span>';
    h += '<div class="hcab"><div><div class="t2">Hoja de ruta' + (f.gira ? ' de la gira' : '') + '</div><div class="t1">' + esc(tituloHoja(f)) + '</div></div>' + (edita ? '<button class="est" data-h="lista" aria-label="Cambiar estado de la hoja">' + est + '</button>' : est) + '</div>' +
      '<div class="tira">' + dias.map(y => { const dt = fechaDe(y.d.fecha); return '<button data-h="ver" data-parte="' + esc(y.parte) + '" class="' + (y.parte === sel ? 'on' : '') + '"><span>' + (dt ? DIAS[dt.getDay()] : 'a conf.') + '</span><b>' + (dt ? dt.getDate() : '–') + '</b><small>' + esc(y.d.ciudad || y.d.titulo) + '</small></button>'; }).join('') +
      '<button data-h="ver" data-parte="general" class="' + (sel === 'general' ? 'on' : '') + '"><span>info</span><b>' + ICO.gente + '</b><small>General</small></button>' +
      (edita ? '<button data-h="' + (dias.length ? 'nuevo' : 'armar') + '"><span>nuevo</span><b>+</b><small>Día</small></button>' : '') + '</div>';
    if (x) {
      h += '<div class="accesos" style="margin:0 0 12px">' + (edita ? '<button data-h="editar" data-parte="' + esc(sel) + '">Editar</button>' : '') + '<button data-h="wa" data-parte="' + esc(sel) + '">Compartir día</button><button data-h="pdf">PDF</button></div>' +
        (edita && faltan ? '<div class="banner info">' + (faltan === 1 ? 'Falta la hora en 1 renglón.' : 'Falta la hora en ' + faltan + ' renglones.') + '</div>' : '') + '<div class="card hoja">' + cuerpoDia(x.d) + '<div class="pie">' + marcaPend(x) + '</div></div>';
    } else {
      h += '<div class="accesos" style="margin:0 0 12px">' + (edita ? '<button data-h="editar" data-parte="general">Editar</button>' : '') + '<button data-h="pdf">PDF</button></div><div class="card hoja">' +
        ((gd && cuerpoGeneral(gd)) || '<div class="t2">Checklist, equipo que viaja, contactos y notas: todavía no hay nada cargado.</div>') + '<div class="pie">' + (g ? marcaPend(g) : '') + '</div></div>';
    }
  } else if (edita) h += '<div class="card vacio"><div class="t1" style="color:var(--tx)">Este show todavía no tiene hoja en la app</div><div style="margin:6px 0 14px">Se arma un día por show con los horarios de siempre, para completar.</div><button class="btn p" data-h="armar">Armar la hoja de ruta</button></div>';
  if (txt) h += hay ? '<details class="card"><summary>Texto del documento de Drive</summary><div class="hdr" style="margin-top:10px">' + esc(txt) + '</div></details>' : '<h2 class="sec">Documento de Drive</h2><div class="card hdr">' + esc(txt) + '</div>';
  else if (!hay && !edita) h += '<div class="vacio">Este show todavía no tiene hoja de ruta.</div>';
  return h + (f.hdr ? '<div class="links"><a href="' + esc(f.hdr) + '" target="_blank" rel="noopener">Abrir en Drive</a></div>' : '');
}

/** Horarios para la pantalla Hoy: los de hoy si hay; si no, los de la próxima fecha. */
function horariosHoy(prox) {
  const hoy = hoyISO(), claves = [...new Set(S.datos.fechas.map(claveHoja))];
  const de = iso => iso ? claves.flatMap(c => diasHoja(c).filter(x => x.d.fecha === iso).map(x => ({ c: c, d: x.d }))) : [];
  let xs = de(hoy); if (!xs.length) xs = de(prox.fecha);
  const n = new Date(), ya = n.getHours() * 60 + n.getMinutes();
  return xs.map(x => {
    const filas = x.d.bloques.flatMap(b => b.filas).filter(r => r.h); if (!filas.length) return '';
    const f = S.datos.fechas.find(y => claveHoja(y) === x.c && y.fecha === x.d.fecha) || S.datos.fechas.find(y => claveHoja(y) === x.c);
    const sig = x.d.fecha === hoy ? filas.findIndex(r => (minutos(r.h) === null ? -1 : minutos(r.h)) >= ya) : -1;
    return '<h2 class="sec">Horarios · ' + esc(x.d.fecha === hoy ? 'hoy' : fechaLarga(x.d.fecha)) + '</h2><div class="card hoja"><div class="t1" style="margin-bottom:8px">' + esc(x.d.titulo) + '</div><div class="linea">' + filas.map((r, i) => filaHoja(r, i === sig ? ' sig' : '')).join('') + '</div>' +
      '<div class="links" style="margin-bottom:0"><button class="btn s" data-show="' + esc(f.id) + '" data-tab="hoja">Ver hoja completa</button></div></div>';
  }).join('');
}

/* ---------- Edición ---------- */
const FILA = q => ({ h: '', fin: '', q: q || '', dur: '', dir: '' });
const TRAMO = () => ({ tipo: 'Vuelo', num: '', desde: '', hasta: '', sale: '', llega: '', reserva: '', quienes: '', notas: '' });
const TIPOS_TRAMO = ['Vuelo', 'Micro', 'Van', 'Auto', 'Tren', 'Barco', 'Otro'];
/** Tramo de viaje como dato: "Vuelo AR1234 · Aeroparque → Córdoba" + horarios, reserva y quiénes viajan. */
function fichaTramo(x) {
  const t = [x.tipo, x.num].filter(Boolean).join(' ') + (x.desde || x.hasta ? ' · ' + [x.desde, x.hasta].filter(Boolean).join(' → ') : '');
  const hs = [x.sale ? 'Sale ' + x.sale : '', x.llega ? 'Llega ' + x.llega : ''].filter(Boolean).join(' · ');
  return ficha('viaje', x.tipo || 'Viaje', '<b>' + esc(t) + '</b>' + (hs ? '<div class="t2 num">' + esc(hs) + '</div>' : '') +
    (x.reserva ? '<div class="t2">Reserva: <span class="num" style="color:var(--tx)">' + esc(x.reserva) + '</span> <button class="btn s" data-copiar="' + esc(x.reserva) + '">Copiar</button></div>' : '') +
    (x.quienes ? '<div class="t2 pre">Viajan: ' + esc(x.quienes) + '</div>' : '') + (x.notas ? '<div class="t2 pre">' + esc(x.notas) + '</div>' : '') + mapas(x.desde));
}
const diaVacio = () => ({ fecha: '', titulo: '', ciudad: '', dir: '', acceso: '', encHora: '', encLugar: '', traslados: '', notas: '', tramos: [], hotel: { nombre: '', dir: '', tel: '', notas: '', checkin: '', checkout: '', reserva: '' }, bloques: [{ titulo: 'Viaje y hotel', filas: [FILA()] }] });
/** Día nuevo con los renglones que siempre van; después se completan o se sacan. */
function diaDeShow(f) {
  const l = (lugarVista(f) || {}).d || {};
  return Object.assign(diaVacio(), { fecha: f.fecha || '', titulo: f.venue || 'A confirmar', ciudad: f.ciudad || '', dir: l.dir || '', acceso: l.acceso || '', bloques: [
    { titulo: 'Viaje y hotel', filas: ['Salida', 'Llegada', 'Check-in'].map(q => FILA(q)) },
    { titulo: f.venue || 'Show', filas: ['Llegada al venue y armado', 'Prueba de sonido', 'Puertas', 'Show ' + f.artista, 'Desarme y salida'].map(q => FILA(q)) }] });
}
const RAPIDOS = ['Salida', 'Llegada', 'Check-in', 'Comida', 'Prueba de sonido', 'Puertas', 'Show', 'Desarme'];
const generalVacio = () => ({ lista: false, viajan: '', notas: '', checklist: [], contactos: [] });

/** Ficha del lugar de este día, si tiene algo que a la hoja le falta. */
function faltaFicha(e) {
  const l = lugarVista(S.datos.fechas.find(x => x.id === e.parte)), d = l && l.d;
  return d && ((d.dir && !e.d.dir) || (d.acceso && !e.d.acceso)) ? d : null;
}

async function guardarBorrador() {
  if (!S.ed || !S.ed.tocado) return;
  S.borradores[S.ed.clave + '|' + S.ed.parte] = { base: S.ed.base, d: S.ed.d };
  await DB.set('borradores', S.borradores);
}
async function tirarBorrador(clave, parte) { delete S.borradores[clave + '|' + parte]; await DB.set('borradores', S.borradores); }

function abrirEditor(f, parte, nuevo) {
  const clave = claveHoja(f), act = hojaVista(clave)[parte], b = S.borradores[clave + '|' + parte];
  const d = b ? b.d : nuevo || (act && act.d) || generalVacio();
  S.ed = { clave: clave, parte: parte, base: b ? b.base : act ? act.rev : '', existe: !!(act && act.d), d: JSON.parse(JSON.stringify(d)), tocado: !!b };
  render(); window.scrollTo(0, 0);
}

function editorHoja(f) {
  const e = S.ed, d = e.d;
  const inp = (ruta, v, ph, extra) => '<input data-ed="' + ruta + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" ' + (extra || '') + '>';
  const area = (ruta, v, ph) => '<textarea data-ed="' + ruta + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '">' + esc(v) + '</textarea>';
  const btn = (a, lista, i, txt, c, aria) => '<button class="btn s' + (c || '') + '" data-h="' + a + '" data-l="' + lista + '" data-i="' + i + '"' + (aria ? ' aria-label="' + aria + '"' : '') + '>' + txt + '</button>';
  const ac = (lista, i) => '<div class="ac">' + (i ? btn('subir', lista, i, '↑', '', 'Subir renglón') : '') + btn('sacar', lista, i, '✕', ' peligro', 'Sacar renglón') + '</div>';
  let h = '<button class="volver" data-h="cerrar">‹ Hoja de ruta</button><h2>' + (e.parte === 'general' ? 'Datos generales' : e.existe ? 'Editar día' : 'Día nuevo') + '</h2><div class="t2" style="margin:0 2px 12px">' + esc(tituloHoja(f)) + '</div><div class="ed">';
  if (e.parte === 'general') {
    h += '<div class="card"><h3 class="sub">Checklist de equipo</h3>' + d.checklist.map((c, i) => '<div class="renglon">' + inp('checklist.' + i + '.t', c.t, 'Ej.: guitarra de backup') +
        '<label class="tilde"><input type="checkbox" data-ed="checklist.' + i + '.imp"' + (c.imp ? ' checked' : '') + '>Imprescindible</label>' + ac('checklist', i) + '</div>').join('') + btn('sumar', 'checklist', 0, '+ Agregar') + '</div>' +
      '<div class="card"><label>Equipo que viaja</label>' + area('viajan', d.viajan, 'Músicos y staff') + '</div>' +
      '<div class="card"><h3 class="sub">Contactos de producción</h3>' + d.contactos.map((c, i) => '<div class="renglon">' + inp('contactos.' + i + '.rol', c.rol, 'Rol') + inp('contactos.' + i + '.nombre', c.nombre, 'Nombre') + inp('contactos.' + i + '.tel', c.tel, 'Teléfono', 'type="tel"') + ac('contactos', i) + '</div>').join('') +
        btn('sumar', 'contactos', 0, '+ Agregar') + '</div>' +
      '<div class="card"><label>Notas de producción</label>' + area('notas', d.notas, 'Notas') + '</div>';
  } else {
    const ho = d.hotel = d.hotel || { nombre: '', dir: '', tel: '', notas: '' }; // las hojas cargadas antes no lo tienen
    d.tramos = d.tramos || [];
    const tit = (k, t) => '<div class="edt"><div class="ic">' + ico(k) + '</div>' + t + '</div>';
    h += '<div class="card">' + tit('lugar', 'Día y lugar') + '<label>Fecha</label>' + inp('fecha', d.fecha, 'Fecha', 'type="date"') + '<label>Título</label>' + inp('titulo', d.titulo, 'Venue, o “Vuelta a Buenos Aires”') + '<label>Ciudad o tramo</label>' + inp('ciudad', d.ciudad, 'Rosario, o Córdoba → Retiro') +
      '<label>Dirección del lugar</label>' + inp('dir', d.dir || '', 'Para el mapa') + '<label>Acceso y carga</label>' + inp('acceso', d.acceso || '', 'Entrada técnica, estacionamiento…') + (faltaFicha(e) ? '<button class="btn s" data-h="ficha" style="margin-top:10px">Completar con la ficha del lugar</button>' : '') + '</div>' +
      '<div class="card">' + tit('viaje', 'Encuentro y traslados') + '<label>Punto de encuentro</label><div class="r2">' + inp('encHora', d.encHora, 'Hora', 'data-hora') + inp('encLugar', d.encLugar, 'Lugar y dirección') + '</div><label>Traslados</label>' + inp('traslados', d.traslados, 'Quién los coordina') + '</div>';
    d.bloques.forEach((b, i) => {
      const l = 'bloques.' + i + '.filas';
      h += '<div class="card">' + tit('hora', 'Horarios') + inp('bloques.' + i + '.titulo', b.titulo, 'Nombre del bloque, ej.: Viaje y hotel') + '<div style="height:10px"></div>' +
        b.filas.map((r, k) => '<div class="renglon"><div class="r1">' + inp(l + '.' + k + '.h', r.h, 'Inicio', 'data-hora') + inp(l + '.' + k + '.fin', r.fin || '', 'Fin', 'data-hora') + ac(l, k) + '</div>' + inp(l + '.' + k + '.q', r.q, 'Qué pasa y quiénes') +
          '<details' + (r.dir || r.dur ? ' open' : '') + '><summary>Dirección y duración</summary>' + inp(l + '.' + k + '.dir', r.dir, 'Dirección para el mapa') + '<div style="height:8px"></div>' + inp(l + '.' + k + '.dur', r.dur, 'Duración (si hay fin, se calcula sola)') + '</details></div>').join('') +
        '<div class="rapidos">' + btn('sumar', l, 0, '+ Horario') + RAPIDOS.map(q => '<button class="chip" data-h="rapido" data-l="' + l + '" data-q="' + q + '">+ ' + q + '</button>').join('') + '</div><div class="ac">' + btn('sacar', 'bloques', i, 'Sacar bloque', ' peligro') + '</div></div>';
    });
    h += btn('sumar', 'bloques', 0, '+ Bloque de horarios');
    const sel = (ruta, v) => '<select data-ed="' + ruta + '" aria-label="Tipo de viaje">' + TIPOS_TRAMO.map(o => '<option' + (o === v ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
    h += '<div class="card" style="margin-top:12px">' + tit('viaje', 'Viajes') + (d.tramos.length ? '' : '<div class="t2">Vuelos, micros o traslados de este día, con horarios y reserva.</div>') +
      d.tramos.map((x, i) => { const r = 'tramos.' + i + '.'; return '<div class="renglon"><div class="r1">' + sel(r + 'tipo', x.tipo) + inp(r + 'num', x.num, 'Número (vuelo, empresa)') + ac('tramos', i) + '</div>' +
        '<div class="r2i"><div>' + inp(r + 'desde', x.desde, 'Desde') + '</div><div>' + inp(r + 'hasta', x.hasta, 'Hasta') + '</div></div><div class="r2i"><div>' + inp(r + 'sale', x.sale, 'Sale', 'data-hora') + '</div><div>' + inp(r + 'llega', x.llega, 'Llega', 'data-hora') + '</div></div>' +
        inp(r + 'reserva', x.reserva, 'Código de reserva') + '<div style="height:8px"></div>' + inp(r + 'quienes', x.quienes, 'Quiénes viajan') + '<div style="height:8px"></div>' + inp(r + 'notas', x.notas, 'Notas (equipaje, terminal…)') + '</div>'; }).join('') +
      btn('sumar', 'tramos', 0, '+ Tramo de viaje') + '</div>';
    h += '<div class="card" style="margin-top:12px">' + tit('hotel', 'Hotel') + '<label>Nombre</label>' + inp('hotel.nombre', ho.nombre, 'Hotel') + '<label>Dirección</label>' + inp('hotel.dir', ho.dir, 'Dirección del hotel') + '<label>Teléfono</label>' + inp('hotel.tel', ho.tel, 'Teléfono del hotel', 'type="tel"') + '<div class="r2"><div><label>Check-in</label>' + inp('hotel.checkin', ho.checkin || '', 'Hora', 'data-hora') + '</div><div><label>Check-out</label>' + inp('hotel.checkout', ho.checkout || '', 'Hora', 'data-hora') + '</div></div>' +
      '<label>Código de reserva</label>' + inp('hotel.reserva', ho.reserva || '', 'Reserva') + '<label>Notas</label>' + inp('hotel.notas', ho.notas, 'Habitaciones, desayuno, rooming…') + '</div>' +
      '<div class="card"><label>Notas del día</label>' + area('notas', d.notas, 'Notas') + '</div>' + (e.existe ? '<button class="btn peligro" data-h="borrar">Borrar este día</button>' : '');
  }
  return h + '<div class="guardar"><button class="btn" data-h="cerrar">Cancelar</button><button class="btn p" data-h="guardar">Guardar</button></div></div>';
}

/** En los conflictos, qué dice cada versión. */
function compararHoja(c) {
  const ver = (t, d) => '<details><summary>' + t + '</summary>' + (d ? '<div class="hoja">' + (c.op.parte === 'general' ? cuerpoGeneral(d) : cuerpoDia(d)) + '</div>' : '<div class="t2">Borrado.</div>') + '</details>';
  return ver('Ver lo mío', c.op.datos) + ver('Ver lo que está', c.actual && c.actual.d);
}

function textoDia(f, d) {
  return ['*' + f.artista + ' · ' + d.titulo + '*', fechaLarga(d.fecha) + (d.ciudad ? ' · ' + d.ciudad : ''),
    d.encHora || d.encLugar ? '\n*Punto de encuentro:* ' + [d.encHora, d.encLugar].filter(Boolean).join(' · ') : '', d.dir ? 'Lugar: ' + d.dir : '', d.traslados ? 'Traslados: ' + d.traslados : '', ...(d.tramos || []).map(x => '*' + [x.tipo, x.num].filter(Boolean).join(' ') + '*' + (x.desde || x.hasta ? ' ' + [x.desde, x.hasta].filter(Boolean).join(' → ') : '') + (x.sale ? ' · sale ' + x.sale : '') + (x.llega ? ' · llega ' + x.llega : '') + (x.reserva ? ' · reserva ' + x.reserva : '')), d.hotel && (d.hotel.nombre || d.hotel.dir) ? 'Hotel: ' + [d.hotel.nombre, d.hotel.dir].filter(Boolean).join(' · ') : '']
    .concat(d.bloques.map(b => '\n' + (b.titulo ? '*' + b.titulo + '*\n' : '') + b.filas.filter(r => r.h).map(r => (r.h ? '*' + r.h + (r.fin ? ' a ' + r.fin : '') + '* ' : '- ') + r.q + (durDe(r) ? ' (' + durDe(r) + ')' : '') + (r.dir ? ' · ' + r.dir : '')).join('\n')), d.notas ? '\nNotas: ' + d.notas : '')
    .filter(Boolean).join('\n');
}
async function compartirTexto(txt) {
  if (navigator.share) { try { await navigator.share({ text: txt }); } catch (err) { if (err.name !== 'AbortError') toast('No se pudo compartir.'); } }
  else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
}
function imprimirHoja(f) {
  const clave = claveHoja(f), dias = diasHoja(clave), g = hojaVista(clave).general, antes = document.title;
  $('#impresa').innerHTML = '<div class="tapa">' + esc(f.artista) + ' · HOJA DE RUTA<h1>' + esc(tituloHoja(f)) + '</h1></div>' +
    dias.map((x, i) => '<div class="hoja hoja-dia' + (i ? '' : ' primero') + '">' + cuerpoDia(x.d) + '</div>').join('') + (g && g.d ? '<div class="hoja">' + cuerpoGeneral(g.d) + '</div>' : '');
  document.body.classList.add('imprimiendo'); document.title = 'HDR ' + f.artista + ' - ' + tituloHoja(f);
  window.addEventListener('afterprint', () => { document.body.classList.remove('imprimiendo'); document.title = antes; }, { once: true });
  window.print();
}

const enRuta = (o, ruta) => ruta.split('.').reduce((x, k) => x[k], o);
document.addEventListener('input', e => {
  const r = e.target.dataset.ed; if (!r || !S.ed) return;
  const i = r.lastIndexOf('.'), o = i < 0 ? S.ed.d : enRuta(S.ed.d, r.slice(0, i));
  o[r.slice(i + 1)] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  S.ed.tocado = true; clearTimeout(guardarBorrador.t); guardarBorrador.t = setTimeout(guardarBorrador, 400);
});

// al salir del campo, "2130", "21.30" o "21" quedan como 21:30 / 21:00; "Al cierre" queda igual
document.addEventListener('change', e => {
  if (!e.target.hasAttribute || !e.target.hasAttribute('data-hora')) return;
  const m = /^(\d{1,2})(?:[:. ]?(\d{2}))?$/.exec(e.target.value.trim());
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return;
  e.target.value = m[1].padStart(2, '0') + ':' + (m[2] || '00'); e.target.dispatchEvent(new Event('input', { bubbles: true }));
});

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-h]'); if (!t) return;
  const f = S.datos.fechas.find(x => x.id === S.show), clave = claveHoja(f), a = t.dataset.h, e = S.ed;
  if (a === 'editar') { abrirEditor(f, t.dataset.parte); return; }
  if (a === 'nuevo') { abrirEditor(f, uid().slice(0, 16), diaVacio()); return; }
  if (a === 'ver') { S.hojaSel = { show: f.id, parte: t.dataset.parte }; render(); return; }
  if (a === 'lista') {
    const g = hojaVista(clave).general, d = Object.assign(generalVacio(), g && g.d); d.lista = !d.lista;
    await encolar({ uid: uid(), tipo: 'hoja', clave: clave, parte: 'general', base: g ? g.rev : '', datos: d }, 'Hoja de ruta ' + clave + ' · ' + (d.lista ? 'marcada como lista' : 'sin terminar')); return;
  }
  if (a === 'tirar') { await tirarBorrador(clave, t.dataset.parte); render(); return; }
  if (a === 'pdf') { if (S.haciendoPdf) return; S.haciendoPdf = true; t.disabled = true; try { await pdfHoja(f); } catch (err) { console.error(err); toast('No se pudo armar el PDF.'); } finally { S.haciendoPdf = false; t.disabled = false; } return; }
  if (a === 'wa') { compartirTexto(textoDia(f, hojaVista(clave)[t.dataset.parte].d)); return; }
  if (a === 'armar') { // un día por show; el id del día es el del show para que dos personas no lo dupliquen
    if (S.armando) return;
    S.armando = true;
    const h = hojaVista(clave);
    for (const s of S.datos.fechas.filter(x => claveHoja(x) === clave)) await encolar({ uid: uid(), tipo: 'hoja', clave: clave, parte: s.id, base: h[s.id] ? h[s.id].rev : '', datos: diaDeShow(s) }, 'Hoja de ruta ' + clave + ' · ' + (s.venue || s.id));
    S.armando = false; toast('Hoja armada. Tocá Editar en cada día para completarla.'); return;
  }
  if (!e) return;
  if (a === 'cerrar') {
    if (e.tocado && !confirm('¿Salir sin guardar? Se pierde lo que cambiaste.')) return;
    clearTimeout(guardarBorrador.t); S.ed = null; await tirarBorrador(e.clave, e.parte); render(); return;
  }
  if (a === 'guardar' || a === 'borrar') {
    if (a === 'borrar' && !confirm('¿Borrar este día de la hoja de ruta?')) return;
    if (a === 'guardar' && e.parte !== 'general' && !e.d.titulo.trim()) { toast('Poné un título para el día.'); return; }
    clearTimeout(guardarBorrador.t); S.ed = null; // antes de esperar: un doble toque no guarda dos veces
    await encolar({ uid: uid(), tipo: 'hoja', clave: e.clave, parte: e.parte, base: e.base, datos: a === 'borrar' ? null : e.d },
      'Hoja de ruta ' + e.clave + ' · ' + (e.parte === 'general' ? 'datos generales' : e.d.titulo) + (a === 'borrar' ? ' · borrar' : ''));
    S.hojaSel = { show: f.id, parte: e.parte };
    await tirarBorrador(e.clave, e.parte); render(); window.scrollTo(0, 0);
    toast(navigator.onLine ? 'Hoja guardada. Subiendo…' : 'Guardada en el teléfono. Se sube cuando haya señal.'); return;
  }
  if (a === 'ficha') { const d = faltaFicha(e); if (d) { e.d.dir = e.d.dir || d.dir; e.d.acceso = e.d.acceso || d.acceso; e.tocado = true; } render(); guardarBorrador(); return; }
  const n = t.dataset.l, l = enRuta(e.d, n), i = +t.dataset.i;
  if (a === 'sacar' && n === 'bloques' && l[i].filas.some(r => r.h || r.q) && !confirm('¿Sacar el bloque con todos sus horarios?')) return;
  if (a === 'rapido') l.push(FILA(t.dataset.q === 'Show' ? 'Show ' + f.artista : t.dataset.q));
  else if (a === 'sumar') l.push(n === 'checklist' ? { t: '', imp: false } : n === 'contactos' ? { rol: '', nombre: '', tel: '' } : n === 'bloques' ? { titulo: '', filas: [FILA()] } : n === 'tramos' ? TRAMO() : FILA());
  else if (a === 'sacar') l.splice(i, 1);
  else if (a === 'subir') l.splice(i - 1, 0, l.splice(i, 1)[0]);
  e.tocado = true; render(); guardarBorrador();
});
