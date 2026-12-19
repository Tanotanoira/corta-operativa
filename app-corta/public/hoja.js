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
function filaHoja(r, clase) {
  return '<div class="hf' + (clase || '') + '"><b>' + esc(r.h) + '</b><div><div class="q">' + esc(r.q) + '</div>' + (r.dir ? '<div class="t2">' + esc(r.dir) + '</div>' + mapas(r.dir) : '') + '</div><span class="dur">' + esc(r.dur) + '</span></div>';
}
function cuerpoDia(d) {
  return '<span class="diah">' + esc(fechaLarga(d.fecha)) + '</span><h2>' + esc(d.titulo || 'Sin título') + '</h2>' + (d.ciudad ? '<div class="t2">' + esc(d.ciudad) + '</div>' : '') +
    (d.encHora || d.encLugar ? '<div class="enc"><b>Punto de encuentro</b><br>' + esc([d.encHora, d.encLugar].filter(Boolean).join(' · ')) + mapas(d.encLugar) + '</div>' : '') +
    (d.traslados ? '<div style="font-size:14px;margin-top:8px"><b>Traslados:</b> ' + esc(d.traslados) + '</div>' : '') +
    d.bloques.map(b => (b.titulo ? '<h4>' + esc(b.titulo) + '</h4>' : '') + b.filas.map(r => filaHoja(r)).join('')).join('') +
    (d.notas ? '<h4>Notas</h4><div class="hdr">' + esc(d.notas) + '</div>' : '');
}
function cuerpoGeneral(g) {
  return (g.checklist.length ? '<h4>Checklist de equipo</h4>' + g.checklist.map(c => c.imp ? '<div class="imp">Imprescindible: ' + esc(c.t) + '</div>' : '<div class="req">' + esc(c.t) + '</div>').join('') : '') +
    (g.viajan ? '<h4>Equipo que viaja</h4><div class="hdr">' + esc(g.viajan) + '</div>' : '') +
    (g.contactos.length ? '<h4>Contactos de producción</h4>' + g.contactos.map(c => '<div class="req"><div>' + (c.rol ? '<div class="det">' + esc(c.rol) + '</div>' : '') + esc(c.nombre) + '</div>' +
      (c.tel ? '<a href="tel:' + esc(c.tel.replace(/[^\d+]/g, '')) + '">' + esc(c.tel) + '</a>' : '') + '</div>').join('') : '') +
    (g.notas ? '<h4>Notas de producción</h4><div class="hdr">' + esc(g.notas) + '</div>' : '');
}
const marcaPend = x => x.pend ? '<span class="chip n">⏳ sin subir</span>' : x.quien ? '<span class="t2">Última edición: ' + esc(x.quien) + '</span>' : '';

function tabHoja(f) {
  const clave = claveHoja(f), dias = diasHoja(clave), g = hojaVista(clave).general, edita = puedeHoja(), hay = dias.length > 0 || !!(g && g.d);
  const txt = f.hdrId && S.datos.hojas[f.hdrId], ancho100 = ' style="width:100%;justify-content:center;margin-bottom:12px"';
  let h = f.gira ? '<div class="t2" style="margin:0 4px 10px">Hoja de toda la gira: ' + esc(tituloHoja(f)) + '</div>' : '';
  Object.keys(S.borradores).filter(k => k.split('|')[0] === clave).forEach(k => {
    const p = esc(k.split('|')[1]);
    h += '<div class="banner">Tenés un borrador sin guardar. <button class="btn s p" data-h="editar" data-parte="' + p + '">Seguir</button> <button class="btn s" data-h="tirar" data-parte="' + p + '">Descartar</button></div>';
  });
  if (hay) h += '<button class="btn" data-h="pdf"' + ancho100 + '>Imprimir o guardar PDF</button>';
  dias.forEach(x => {
    h += '<div class="card hoja">' + cuerpoDia(x.d) + '<div class="links"><button class="btn s" data-h="wa" data-parte="' + esc(x.parte) + '">Compartir día</button>' +
      (edita ? '<button class="btn s" data-h="editar" data-parte="' + esc(x.parte) + '">Editar</button>' : '') + '</div>' + marcaPend(x) + '</div>';
  });
  if (edita) h += '<button class="btn' + (hay ? '' : ' p') + '" data-h="' + (dias.length ? 'nuevo' : 'armar') + '"' + ancho100 + '>' + (dias.length ? '+ Agregar día' : 'Armar la hoja de ruta') + '</button>';
  if (g && g.d) h += '<div class="card hoja">' + (cuerpoGeneral(g.d) || '<div class="t2">Sin datos generales.</div>') + (edita ? '<div class="links"><button class="btn s" data-h="editar" data-parte="general">Editar</button></div>' : '') + marcaPend(g) + '</div>';
  else if (edita) h += '<button class="btn" data-h="editar" data-parte="general"' + ancho100 + '>+ Checklist, equipo, contactos y notas</button>';
  if (txt) h += hay ? '<details class="card"><summary>Texto del documento de Drive</summary><div class="hdr" style="margin-top:10px">' + esc(txt) + '</div></details>' : '<h3>Documento de Drive</h3><div class="card hdr">' + esc(txt) + '</div>';
  else if (!hay && !edita) h += '<div class="vacio">Este show todavía no tiene hoja de ruta.</div>';
  return h + (f.hdr ? '<div class="links"><a href="' + esc(f.hdr) + '" target="_blank" rel="noopener">Abrir en Drive</a></div>' : '');
}

/** Horarios para la pantalla Hoy: los de hoy si hay; si no, los de la próxima fecha. */
function horariosHoy(prox) {
  const hoy = hoyISO(), claves = [...new Set(S.datos.fechas.map(claveHoja))];
  const de = iso => iso ? claves.flatMap(c => diasHoja(c).filter(x => x.d.fecha === iso).map(x => ({ c: c, d: x.d }))) : [];
  let xs = de(hoy); if (!xs.length) xs = de(prox.fecha);
  const n = new Date(), ya = n.getHours() * 60 + n.getMinutes();
  const min = r => { const m = /^(\d{1,2})[:.](\d{2})/.exec(r.h); return m ? m[1] * 60 + +m[2] : -1; };
  return xs.map(x => {
    const filas = x.d.bloques.flatMap(b => b.filas).filter(r => r.h); if (!filas.length) return '';
    const f = S.datos.fechas.find(y => claveHoja(y) === x.c && y.fecha === x.d.fecha) || S.datos.fechas.find(y => claveHoja(y) === x.c);
    const sig = x.d.fecha === hoy ? filas.findIndex(r => min(r) >= ya) : -1;
    return '<h3>Horarios · ' + esc(x.d.fecha === hoy ? 'hoy' : fechaLarga(x.d.fecha)) + '</h3><div class="card hoja"><div class="t1" style="margin-bottom:8px">' + esc(x.d.titulo) + '</div>' + filas.map((r, i) => filaHoja(r, i === sig ? ' sig' : '')).join('') +
      '<div class="links" style="margin-bottom:0"><button class="btn s" data-show="' + esc(f.id) + '" data-tab="hoja">Ver hoja completa</button></div></div>';
  }).join('');
}

/* ---------- Edición ---------- */
const FILA = q => ({ h: '', q: q || '', dur: '', dir: '' });
/** Día nuevo con los renglones que siempre van; después se completan o se sacan. */
function diaDeShow(f) {
  return { fecha: f.fecha || '', titulo: f.venue || 'A confirmar', ciudad: f.ciudad || '', encHora: '', encLugar: '', traslados: '', notas: '', bloques: [
    { titulo: 'Viaje y hotel', filas: ['Salida', 'Llegada', 'Check-in'].map(FILA) },
    { titulo: f.venue || 'Show', filas: ['Llegada al venue y armado', 'Prueba de sonido', 'Puertas', 'Show ' + f.artista, 'Desarme y salida'].map(FILA) }] };
}
const diaVacio = () => ({ fecha: '', titulo: '', ciudad: '', encHora: '', encLugar: '', traslados: '', notas: '', bloques: [{ titulo: 'Viaje y hotel', filas: [FILA()] }] });
const generalVacio = () => ({ viajan: '', notas: '', checklist: [], contactos: [] });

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
    h += '<div class="card"><h4>Checklist de equipo</h4>' + d.checklist.map((c, i) => '<div class="renglon">' + inp('checklist.' + i + '.t', c.t, 'Ej.: guitarra de backup') +
        '<label class="tilde"><input type="checkbox" data-ed="checklist.' + i + '.imp"' + (c.imp ? ' checked' : '') + '>Imprescindible</label>' + ac('checklist', i) + '</div>').join('') + btn('sumar', 'checklist', 0, '+ Agregar') + '</div>' +
      '<div class="card"><label>Equipo que viaja</label>' + area('viajan', d.viajan, 'Músicos y staff') + '</div>' +
      '<div class="card"><h4>Contactos de producción</h4>' + d.contactos.map((c, i) => '<div class="renglon">' + inp('contactos.' + i + '.rol', c.rol, 'Rol') + inp('contactos.' + i + '.nombre', c.nombre, 'Nombre') + inp('contactos.' + i + '.tel', c.tel, 'Teléfono', 'type="tel"') + ac('contactos', i) + '</div>').join('') +
        btn('sumar', 'contactos', 0, '+ Agregar') + '</div>' +
      '<div class="card"><label>Notas de producción</label>' + area('notas', d.notas, 'Notas') + '</div>';
  } else {
    h += '<div class="card"><label>Fecha</label>' + inp('fecha', d.fecha, 'Fecha', 'type="date"') + '<label>Título</label>' + inp('titulo', d.titulo, 'Venue, o “Vuelta a Buenos Aires”') + '<label>Ciudad o tramo</label>' + inp('ciudad', d.ciudad, 'Rosario, o Córdoba → Retiro') +
      '<label>Punto de encuentro</label><div class="r2">' + inp('encHora', d.encHora, 'Hora') + inp('encLugar', d.encLugar, 'Lugar y dirección') + '</div><label>Traslados</label>' + inp('traslados', d.traslados, 'Quién los coordina') + '</div>';
    d.bloques.forEach((b, i) => {
      const l = 'bloques.' + i + '.filas';
      h += '<div class="card"><label>Bloque</label>' + inp('bloques.' + i + '.titulo', b.titulo, 'Ej.: Viaje y hotel') + '<div style="height:12px"></div>' +
        b.filas.map((r, k) => '<div class="renglon"><div class="r1">' + inp(l + '.' + k + '.h', r.h, 'Hora') + inp(l + '.' + k + '.dur', r.dur, 'Duración') + ac(l, k) + '</div>' + area(l + '.' + k + '.q', r.q, 'Qué pasa y quiénes') + inp(l + '.' + k + '.dir', r.dir, 'Dirección para el mapa (opcional)') + '</div>').join('') +
        '<div class="links">' + btn('sumar', l, 0, '+ Horario') + btn('sacar', 'bloques', i, 'Sacar bloque', ' peligro') + '</div></div>';
    });
    h += btn('sumar', 'bloques', 0, '+ Bloque') + '<div class="card" style="margin-top:12px"><label>Notas del día</label>' + area('notas', d.notas, 'Notas') + '</div>' + (e.existe ? '<button class="btn peligro" data-h="borrar">Borrar este día</button>' : '');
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
    d.encHora || d.encLugar ? '\n*Punto de encuentro:* ' + [d.encHora, d.encLugar].filter(Boolean).join(' · ') : '', d.traslados ? 'Traslados: ' + d.traslados : '']
    .concat(d.bloques.map(b => '\n' + (b.titulo ? '*' + b.titulo + '*\n' : '') + b.filas.map(r => (r.h ? '*' + r.h + '* ' : '- ') + r.q + (r.dur ? ' (' + r.dur + ')' : '') + (r.dir ? ' · ' + r.dir : '')).join('\n')), d.notas ? '\nNotas: ' + d.notas : '')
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

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-h]'); if (!t) return;
  const f = S.datos.fechas.find(x => x.id === S.show), clave = claveHoja(f), a = t.dataset.h, e = S.ed;
  if (a === 'editar') { abrirEditor(f, t.dataset.parte); return; }
  if (a === 'nuevo') { abrirEditor(f, uid().slice(0, 16), diaVacio()); return; }
  if (a === 'tirar') { await tirarBorrador(clave, t.dataset.parte); render(); return; }
  if (a === 'pdf') { imprimirHoja(f); return; }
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
    await tirarBorrador(e.clave, e.parte); render(); window.scrollTo(0, 0);
    toast(navigator.onLine ? 'Hoja guardada. Subiendo…' : 'Guardada en el teléfono. Se sube cuando haya señal.'); return;
  }
  const n = t.dataset.l, l = enRuta(e.d, n), i = +t.dataset.i;
  if (a === 'sacar' && n === 'bloques' && l[i].filas.some(r => r.h || r.q) && !confirm('¿Sacar el bloque con todos sus horarios?')) return;
  if (a === 'sumar') l.push(n === 'checklist' ? { t: '', imp: false } : n === 'contactos' ? { rol: '', nombre: '', tel: '' } : n === 'bloques' ? { titulo: '', filas: [FILA()] } : FILA());
  else if (a === 'sacar') l.splice(i, 1);
  else if (a === 'subir') l.splice(i - 1, 0, l.splice(i, 1)[0]);
  e.tocado = true; render(); guardarBorrador();
});
