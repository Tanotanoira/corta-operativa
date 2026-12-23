/* Corta · altas y bajas de fechas y giras desde la app (funciona sin señal).
 * - "+ Nueva fecha" (en Fechas): una fecha suelta o una gira con sus fechas. En "Por gira": sumar una fecha a una gira.
 * - Eliminar: una fecha (desde su detalle) o una gira entera (desde Por gira). Lo hace Tano o el Responsable.
 *   En la Base no se borra nada: pasa a la pestaña "Eliminados" con todos sus datos y links.
 * - Mientras no se sube, lo nuevo se ve con "⏳ sin subir" (id provisorio) y lo eliminado ya no se ve.
 *   Lo que todavía no se subió se puede descartar.
 */
const esAlta = op => op.tipo === 'fecha' || op.tipo === 'gira';
const cidNuevo = () => 'n' + uid().slice(0, 10);
const cantF = n => n + (n === 1 ? ' fecha' : ' fechas');
const mismaPersona = (a, b) => norm(a).trim() !== '' && norm(a).trim() === norm(b).trim();

/* ---------- Vista con lo pendiente aplicado ---------- */

/** Arma S.datos.fechas / S.datos.giras = lo que bajó de la Base + lo creado sin subir − lo eliminado sin subir. Se llama en cada render. */
function aplicarAltas() {
  if (!S.datos) return;
  if (!S.srv || S.srv.d !== S.datos) S.srv = { d: S.datos, fechas: (S.datos.fechas || []).filter(f => !f.nuevo), giras: Object.assign({}, S.datos.giras || {}) };
  const yo = S.datos.yo.nombre, altas = S.cola.filter(o => esAlta(o.op)).map(o => o.op);
  let fs = S.srv.fechas.slice();
  const gs = Object.assign({}, S.srv.giras);
  const nueva = (op, x, gira, art) => {
    const tipo = gira ? 'Gira' : op.tipoShow || 'Producción';
    return { id: x.cid, nuevo: true, gira: gira || '', fecha: x.fecha || '', fechaTxt: '', artista: art, venue: x.venue || '', ciudad: x.ciudad || '', formato: x.formato || '',
      estado: x.estado || 'A confirmar', tipo: tipo, cat: ['Producción', 'Booking'].indexOf(tipo) >= 0 ? 'Corta Producciones' : art,
      resp: [yo], respP: yo, falta: '', pct: '', notas: '', reqs: [], hdr: '', hdrId: '', staffUrl: '', contactos: [], clave: '', staff: [], lug: '', equipo: [yo] };
  };
  altas.forEach(op => {
    if (op.tipo === 'fecha' && op.accion === 'crear') {
      const g = op.gira && gs[op.gira];
      if (op.gira && !g) return; // la gira se eliminó mientras tanto
      fs.push(nueva(op, op, op.gira, g ? g.artista : op.artista));
    } else if (op.tipo === 'gira' && op.accion === 'crear') {
      gs[op.cid] = { gid: op.cid, nombre: op.nombre || 'Gira', artista: op.artista, fechas: '', hdr: '', resp: yo, nuevo: true };
      op.fechas.forEach(x => fs.push(nueva(op, x, op.cid, op.artista)));
    } else if (op.tipo === 'fecha' && op.accion === 'agira') { // fecha suelta que pasa a una gira (existente o nueva)
      const i = fs.findIndex(f => f.id === op.show); if (i < 0) return;
      const gid = op.gira || (op.nueva && op.nueva.cid); if (!gid) return;
      if (op.nueva && !gs[gid]) gs[gid] = { gid: gid, nombre: op.nueva.nombre || 'Gira ' + fs[i].artista, artista: fs[i].artista, fechas: '', hdr: '', resp: fs[i].respP || yo, nuevo: true };
      if (!gs[gid]) return;
      fs[i] = Object.assign({}, fs[i], { gira: gid, tipo: 'Gira', cat: fs[i].artista });
    } else if (op.tipo === 'fecha' && op.accion === 'borrar') fs = fs.filter(f => f.id !== op.show);
    else if (op.tipo === 'gira' && op.accion === 'borrar') { delete gs[op.gira]; fs = fs.filter(f => f.gira !== op.gira); }
  });
  fs.sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : (a.fecha || '9999') > (b.fecha || '9999') ? 1 : 0);
  S.datos.fechas = fs; S.datos.giras = gs;
}

/** Subió bien: hasta que baje lo último, se sigue viendo (ya con su ID de la Base). */
function altaSubida(op, x) {
  if (!S.srv || !S.datos) return;
  if (op.accion === 'crear' && op.tipo === 'fecha' && x.id) {
    const f = (S.datos.fechas || []).find(y => y.id === op.cid);
    if (f) S.srv.fechas.push(Object.assign({}, f, { id: x.id, gira: x.gid || f.gira, subido: true }));
  }
  if (op.accion === 'crear' && op.tipo === 'gira' && x.gid) {
    const g = S.datos.giras[op.cid];
    if (g) S.srv.giras[x.gid] = Object.assign({}, g, { gid: x.gid, subido: true });
    (x.ids || []).forEach((id, k) => { const f = (S.datos.fechas || []).find(y => y.id === (op.fechas[k] || {}).cid); if (f) S.srv.fechas.push(Object.assign({}, f, { id: id, gira: x.gid, subido: true })); });
  }
  if (op.accion === 'agira' && x.gid) {
    const g = S.datos.giras[op.gira || (op.nueva && op.nueva.cid)];
    if (g && !S.srv.giras[x.gid]) S.srv.giras[x.gid] = Object.assign({}, g, { gid: x.gid, subido: true, nuevo: false });
    S.srv.fechas = S.srv.fechas.map(f => f.id === op.show ? Object.assign({}, f, { gira: x.gid, tipo: 'Gira', cat: f.artista }) : f);
  }
  if (op.accion === 'borrar') { S.srv.fechas = S.srv.fechas.filter(f => op.tipo === 'fecha' ? f.id !== op.show : f.gira !== op.gira); if (op.tipo === 'gira') delete S.srv.giras[op.gira]; }
}

/* ---------- Permisos (la Base vuelve a chequear) ---------- */
const puedeBorrarFecha = f => !f.nuevo && (S.datos.yo.esTano || mismaPersona(f.respP != null ? f.respP : f.resp[0], S.datos.yo.nombre));
const puedeBorrarGira = g => !g.nuevo && (S.datos.yo.esTano || mismaPersona(g.resp, S.datos.yo.nombre));
const puedeSumarAGira = g => S.datos.yo.esTano || g.nuevo || S.datos.fechas.some(f => f.gira === g.gid); // si la ves, estás asignado

/* ---------- Pantalla de alta ---------- */

const ALTA_EST = ['A confirmar', 'Confirmado'], ALTA_DE = [['Producción', 'Corta Producciones'], ['Management', 'Management'], ['Booking', 'Booking']];
/** Corta: siempre propio. Management: puede ser propio o un festival de otro. En la Base, "Festival propio" es Festival + Tipo Producción. */
const formatosDe = de => de === 'Producción' ? ['Show propio', 'Festival propio'] : ['', 'Show propio', 'Festival'];
const esDeCorta = f => ['Producción', 'Booking'].indexOf(f.tipo) >= 0;
const formatoTxt = f => f.formato === 'Festival' && f.tipo === 'Producción' ? 'Festival propio' : f.formato || '';
const festivalAjeno = f => /festival/i.test(f.formato || '') && !esDeCorta(f);
/** Las bandas de management: las cargadas en Bandas y las que ya tienen shows de management. */
function bandasMgmt() {
  const out = []; bandasVista().map(b => b.artista).concat(S.datos.fechas.filter(f => f.artista && !esDeCorta(f)).map(f => f.artista), Object.values(S.datos.giras).map(g => g.artista), S.alta.v.aBan && S.alta.v.aBan !== '+' ? [S.alta.v.aBan] : []).forEach(a => { if (a && !out.some(x => igualN(x, a))) out.push(a); });
  return out.sort((x, y) => x.localeCompare(y, 'es'));
}
function campoDe(arts, yo) {
  const de = S.alta.v.aDe || '';
  let h = '<label id="aDeL" style="margin-top:0">¿De quién es el show?</label><div class="seg" id="aDe" role="group" aria-labelledby="aDeL" tabindex="-1">' + ALTA_DE.filter(x => yo.esTano || x[0] !== 'Booking').map(x => '<button data-al-de="' + x[0] + '" aria-pressed="' + (de === x[0]) + '" class="' + (de === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
  if (de === 'Management') h += '<label for="aBan">Banda</label><select id="aBan"><option value="">Elegí la banda</option>' + bandasMgmt().map(x => '<option' + (igualN(S.alta.v.aBan, x) ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '<option value="+">+ Añadir banda</option></select>';
  else if (de) h += campoArt(arts);
  return h;
}
const campoArt = arts => '<label for="aArt">Artista</label><input id="aArt" list="aArts" value="' + valA('aArt') + '" placeholder="Elegí o escribí" autocomplete="off"><datalist id="aArts">' + arts.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>';

/* Borrador: si te interrumpen a mitad de una alta, lo escrito queda guardado en el teléfono */
const BORR_ALTA = 'borradorAlta';
const borradorLeer = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const borradorGuardar = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) {} };

function abrirAlta(gid) {
  S.alta = { modo: gid ? 'sumar' : 'fecha', gid: gid || '', n: 1, v: {}, rev: 1 };
  const b = borradorLeer(BORR_ALTA);
  if (b && (b.gid || '') === (gid || '') && Object.values(b.v || {}).some(x => String(x || '').trim())) {
    S.alta = Object.assign(S.alta, { modo: b.modo, n: b.n || 1, v: b.v });
    setTimeout(() => toast('Seguís con lo que habías empezado.', () => { borradorGuardar(BORR_ALTA, null); S.alta.v = {}; S.alta.n = 1; S.alta.rev++; render(); }, 'Empezar de cero'), 50);
  }
  S.volverAlta = S.vista === 'show' ? S.volverA : S.vista;
  if (S.vista !== 'alta') history.pushState({ alta: 1 }, '');
  S.vista = 'alta'; render(); window.scrollTo(0, 0);
  const i = $(gid ? '#aF0' : '#aArt'); if (!S.bfLeido) cargarBandas(); if (i && !('ontouchstart' in window)) i.focus();
}

/** Guarda lo escrito antes de redibujar (sumar / sacar renglones, cambiar de modo). */
function leerAlta() {
  document.querySelectorAll('[id^="a"]').forEach(el => { if (/^(INPUT|SELECT)$/.test(el.tagName) && el.closest('.alta')) S.alta.v[el.id] = el.value; });
}
const valA = (id, def) => esc(S.alta.v[id] != null ? S.alta.v[id] : (def || ''));

function campoFecha(k) {
  return '<div class="r2i"><div><label for="aF' + k + '">Fecha</label><input id="aF' + k + '" type="date" value="' + valA('aF' + k) + '"></div>' +
    '<div><label for="aC' + k + '">Ciudad</label><input id="aC' + k + '" value="' + valA('aC' + k) + '" placeholder="CABA" autocomplete="off"></div></div>' +
    '<label for="aV' + k + '">Lugar / evento</label><input id="aV' + k + '" value="' + valA('aV' + k) + '" placeholder="Teatro, club o festival" autocomplete="off">';
}

function vistaAlta() {
  const a = S.alta, yo = S.datos.yo, g = a.gid && S.datos.giras[a.gid];
  const arts = [...new Set(S.datos.fechas.map(f => f.artista).concat(Object.values(S.datos.giras).map(x => x.artista)).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es'));
  let h = '<div class="alta"><button class="volver" data-al="cerrar">‹ ' + esc(TITULOS[S.volverAlta] || 'Fechas') + '</button>';
  h += '<h2 class="tit-alta">' + (a.modo === 'sumar' ? 'Sumar fecha a la gira' : 'Nueva fecha') + '</h2>';
  if (a.modo === 'sumar') {
    if (!g) return h + '<div class="vacio">Esa gira ya no está.</div></div>';
    h += '<div class="card"><div class="fila">' + avatar(g.artista, 38) + '<div style="min-width:0"><div class="t1">' + esc(g.nombre || g.gid) + '</div><div class="t2">' + esc(g.artista) + ' · ' + cantF(S.datos.fechas.filter(f => f.gira === g.gid).length) + '</div></div></div></div>';
    const sueltas = S.datos.fechas.filter(f => puedePasar(f) && norm(f.artista) === norm(g.artista));
    if (sueltas.length) h += '<h2 class="sec">Una fecha que ya cargaste</h2><div class="card sueltas">' + sueltas.map(f => '<button class="suelta" data-al="traer" data-id="' + esc(f.id) + '"><span class="cu2"><b>' + esc(f.venue || SIN_LUGAR) + '</b><span>' + esc([fechaCorta(f), f.ciudad, f.id].filter(Boolean).join(' · ')) + '</span></span><i aria-hidden="true">+</i></button>').join('') + '</div><h2 class="sec">O una fecha nueva</h2>';
  } else h += '<div class="seg" role="tablist">' + [['fecha', 'Fecha suelta'], ['gira', 'Gira']].map(x => '<button role="tab" aria-selected="' + (a.modo === x[0]) + '" data-al-modo="' + x[0] + '" class="' + (a.modo === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
  h += '<div class="card">';
  if (a.modo !== 'sumar') {
    h += a.modo === 'fecha' ? campoDe(arts, yo) : campoArt(arts);
  }
  if (a.modo === 'gira') {
    h += '<label for="aNom">Nombre de la gira</label><input id="aNom" value="' + valA('aNom') + '" placeholder="Ej.: Gira Costa 2027" autocomplete="off"></div>';
    for (let k = 0; k < a.n; k++) {
      h += '<div class="card"><div class="tit-fecha"><span>Fecha ' + (k + 1) + '</span>' + (a.n > 1 ? '<button class="btn s peligro" data-al-sacar="' + k + '" aria-label="Sacar la fecha ' + (k + 1) + '">✕</button>' : '') + '</div>' + campoFecha(k) + '</div>';
    }
    h += '<button class="btn mas-fecha" data-al="otra">+ Otra fecha</button>';
  } else {
    h += campoFecha(0);
    h += '<div class="r2i"><div><label for="aEst">Estado</label><select id="aEst">' + ALTA_EST.map(x => '<option' + ((S.alta.v.aEst || 'A confirmar') === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div>' +
      '<div><label for="aForm">Formato <span class="opc">' + (a.modo === 'fecha' && S.alta.v.aDe === 'Producción' ? '' : '(opcional)') + '</span></label><select id="aForm">' + formatosDe(a.modo === 'fecha' ? S.alta.v.aDe : '').map(x => '<option value="' + x + '"' + ((S.alta.v.aForm || '') === x ? ' selected' : '') + '>' + (x || 'Sin definir') + '</option>').join('') + '</select></div></div>';
    h += '</div>';
  }
  h += '<p class="t2 nota-alta">Sin fecha queda <b>a confirmar</b>. Quedás como Responsable' + (a.modo === 'fecha' && S.alta.v.aDe === 'Management' ? '; la liquidación la ve solo Tano' : '') + '; la hoja de ruta y el staff se crean solos cuando se sube. Sin señal queda guardado en el teléfono.</p>';
  h += '<div class="guardar"><button class="btn" data-al="cerrar">Cancelar</button><button class="btn p" data-al="guardar">' + (a.modo === 'gira' ? 'Guardar gira' : 'Guardar fecha') + '</button></div></div>';
  return h;
}

async function guardarAlta(btn) {
  leerAlta();
  const a = S.alta, v = k => String(a.v[k] || '').trim(), yo = S.datos.yo;
  const fila = k => ({ cid: cidNuevo(), fecha: v('aF' + k), venue: v('aV' + k), ciudad: v('aC' + k) });
  const fechaTxt = x => x.fecha ? fechaCorta({ fecha: x.fecha }) : 'a confirmar';
  let op, desc;
  if (a.modo === 'gira') {
    const fs = []; for (let k = 0; k < a.n; k++) { const x = fila(k); if (x.fecha || x.venue || x.ciudad) fs.push(x); }
    if (!v('aArt') || !fs.length) { marcarFalta([!v('aArt') && '#aArt', !fs.length && '#aF0'].filter(Boolean), !v('aArt') ? 'Poné el artista.' : 'Cargá al menos una fecha (día, ciudad o lugar).'); return; }
    op = { uid: uid(), tipo: 'gira', accion: 'crear', cid: cidNuevo(), artista: v('aArt'), nombre: v('aNom'), fechas: fs };
    desc = 'Gira nueva · ' + op.artista + ' · ' + (op.nombre || 'Gira') + ' (' + fs.length + (fs.length === 1 ? ' fecha' : ' fechas') + ')';
  } else {
    const x = fila(0);
    const de = v('aDe'), art = de === 'Management' ? v('aBan').replace(/^\+$/, '') : v('aArt');
    if (a.modo === 'fecha' && !de) { marcarFalta(['#aDe'], 'Elegí si es de Corta o de management.'); return; }
    if (a.modo === 'fecha' && !art) { marcarFalta([de === 'Management' ? '#aBan' : '#aArt'], de === 'Management' ? 'Elegí la banda.' : 'Poné el artista.'); return; }
    if (a.modo === 'sumar' && !(x.fecha || x.venue || x.ciudad)) { marcarFalta(['#aF0'], 'Cargá el día, la ciudad o el lugar.'); return; }
    op = Object.assign({ uid: uid(), tipo: 'fecha', accion: 'crear' }, x, { estado: v('aEst') || 'A confirmar', formato: v('aForm') });
    if (a.modo === 'sumar') { op.gira = a.gid; const g = S.datos.giras[a.gid]; desc = 'Fecha nueva en ' + (g ? g.nombre || g.gid : a.gid) + ' · ' + (x.venue || x.ciudad || 'a confirmar') + ' · ' + fechaTxt(x); }
    else { op.artista = art; op.tipoShow = de; desc = 'Fecha nueva · ' + op.artista + ' · ' + (x.venue || 'a confirmar') + ' · ' + fechaTxt(x); }
  }
  if (btn) btn.disabled = true;
  borradorGuardar(BORR_ALTA, null);
  const destino = a.modo === 'gira' ? 'gira' : a.gid ? 'gira' : '';
  S.alta = null; S.vista = 'fechas'; if (destino) S.modo = 'gira';
  await encolar(op, desc);
  history.replaceState(null, '');
  toast(navigator.onLine ? 'Guardado. Subiendo…' : 'Guardado en el teléfono. Se sube cuando haya señal.');
  window.scrollTo(0, 0);
}

/* ---------- Eliminar y descartar ---------- */

/** El cambio de la cola que creó esta fecha o gira provisoria (si todavía no se subió). */
function opDeNuevo(id) { return S.cola.find(o => esAlta(o.op) && ((o.op.accion === 'crear' && (o.op.cid === id || (o.op.fechas || []).some(x => x.cid === id))) || (o.op.accion === 'agira' && o.op.nueva && o.op.nueva.cid === id))); }

async function descartarNuevo(id) {
  const o = opDeNuevo(id); if (!o) { toast('Ya se está subiendo: eliminala cuando aparezca con su ID.'); return; }
  const dentroDeGira = o.op.tipo === 'gira' && o.op.cid !== id;
  if (dentroDeGira && o.op.fechas.length > 1) {
    if (!confirm('¿Sacar esta fecha de la gira nueva? Todavía no se subió.')) return;
    const op = Object.assign({}, o.op, { fechas: o.op.fechas.filter(x => x.cid !== id) });
    await DB.encolar(Object.assign({}, o, { op: op, desc: o.desc.replace(/\(\d+ fechas?\)$/, '(' + op.fechas.length + (op.fechas.length === 1 ? ' fecha' : ' fechas') + ')') }));
  } else {
    const gNueva = o.op.accion === 'agira' ? o.op.nueva.cid : o.op.cid;
    const deps = S.cola.filter(x => x.op.tipo === 'fecha' && x.op.gira && x.op.gira === gNueva); // fechas sumadas a una gira que tampoco se subió
    const que = o.op.accion === 'agira' ? 'la gira nueva (la fecha vuelve a quedar suelta' + (deps.length ? ' y se descartan las otras que le sumaste' : '') + ')' : o.op.tipo === 'gira' ? 'la gira nueva' + (deps.length ? ' y las fechas que le sumaste' : '') : 'esta fecha nueva';
    if (!confirm('¿Descartar ' + que + '? Todavía no se subió.')) return;
    for (const x of [o].concat(deps)) await DB.sacar(x.uid);
  }
  S.cola = await DB.cola();
  if (S.vista === 'show') { history.back(); return; }
  render(); toast('Descartado.');
}

async function borrarFecha(f) {
  const enGira = f.gira ? S.datos.fechas.filter(x => x.gira === f.gira) : [];
  if (f.gira && enGira.length <= 1) { toast('Es la única fecha de la gira: eliminá la gira entera desde Fechas → Por gira.'); return; }
  if (!confirm('¿Eliminar ' + f.id + ' · ' + f.artista + (f.venue ? ' · ' + f.venue : '') + ' (' + fechaCorta(f) + ')?\n\nSale de la app, de las planillas del equipo y del calendario. No se pierde nada: queda archivada en la pestaña "Eliminados" de la Base, con sus archivos.')) return;
  await encolar({ uid: uid(), tipo: 'fecha', accion: 'borrar', show: f.id }, 'Eliminar ' + f.id + ' · ' + f.artista + ' · ' + (f.venue || 'a confirmar') + ' · ' + fechaCorta(f));
  toast('Fecha eliminada' + (navigator.onLine ? '.' : ': se sube cuando haya señal.'));
  if (S.vista === 'show') history.back(); else render();
}

async function borrarGira(gid) {
  const g = S.datos.giras[gid]; if (!g) return;
  if (g.nuevo) { await descartarNuevo(gid); return; }
  const fs = S.datos.fechas.filter(f => f.gira === gid);
  if (!confirm('¿Eliminar la gira ' + (g.nombre || gid) + ' de ' + g.artista + ' con sus ' + fs.length + (fs.length === 1 ? ' fecha' : ' fechas') + '?\n\nSale de la app, de las planillas del equipo y del calendario. No se pierde nada: queda archivada en la pestaña "Eliminados" de la Base, con sus archivos.')) return;
  await encolar({ uid: uid(), tipo: 'gira', accion: 'borrar', gira: gid }, 'Eliminar gira ' + gid + ' · ' + g.artista + ' · ' + (g.nombre || '') + ' (' + fs.map(f => f.id).join(', ') + ')');
  toast('Gira eliminada' + (navigator.onLine ? '.' : ': se sube cuando haya señal.'));
}

/* ---------- Pasar una fecha suelta a una gira ---------- */
const puedePasar = f => !f.nuevo && !f.gira && puedeBorrarFecha(f);
const girasDe = art => Object.values(S.datos.giras).filter(g => norm(g.artista) === norm(art) && puedeSumarAGira(g));

/** Panel dentro del detalle de la fecha: elegir una gira del mismo artista o arrancar una nueva con esta fecha. */
function panelAGira(f) {
  const gs = girasDe(f.artista), sel = S.alta && S.alta.agira === f.id ? S.alta : null;
  if (!sel) return '<button class="btn ancho" data-al="agiraAbrir">Pasar a una gira</button>';
  const elegida = sel.v.aGira != null ? sel.v.aGira : (gs[0] ? gs[0].gid : '');
  return '<div class="panel agira"><label for="aGira">Gira de ' + esc(f.artista) + '</label><select id="aGira">' +
    gs.map(g => '<option value="' + esc(g.gid) + '"' + (elegida === g.gid ? ' selected' : '') + '>' + esc((g.nombre || g.gid) + ' · ' + cantF(S.datos.fechas.filter(x => x.gira === g.gid).length)) + '</option>').join('') +
    '<option value=""' + (elegida === '' ? ' selected' : '') + '>Gira nueva con esta fecha</option></select>' +
    (elegida === '' ? '<label for="aGNom">Nombre de la gira nueva</label><input id="aGNom" value="' + esc(sel.v.aGNom || '') + '" placeholder="Gira ' + esc(f.artista) + '" autocomplete="off">' : '') +
    '<p class="t2">Mantiene su ID, staff, contactos y pendientes. Toma la hoja de ruta y los responsables de la gira.</p>' +
    '<div class="accesos"><button data-al="agiraCerrar">Cancelar</button><button class="pri" data-al="agiraOk">Pasar a la gira</button></div></div>';
}

async function pasarAGira(f, gid, nombre) {
  const op = { uid: uid(), tipo: 'fecha', accion: 'agira', show: f.id };
  let desc;
  if (gid) { op.gira = gid; const g = S.datos.giras[gid]; desc = f.id + ' pasa a la gira ' + (g ? g.nombre || gid : gid); }
  else { op.nueva = { cid: cidNuevo(), nombre: nombre || '' }; desc = 'Gira nueva ' + (nombre || 'Gira ' + f.artista) + ' con ' + f.id; }
  S.alta = null;
  await encolar(op, desc + ' · ' + f.artista + ' · ' + (f.venue || 'a confirmar'));
  toast('Listo' + (navigator.onLine ? '.' : ': se sube cuando haya señal.'));
}

/* ---------- Piezas para las otras pantallas ---------- */

/** Detalle de una fecha que todavía no se subió: no tiene staff, hoja ni pendientes hasta que la Base le da su ID. */
function vistaShowNuevo(f) {
  const d = fechaDe(f.fecha), g = f.gira && S.datos.giras[f.gira], subiendo = !opDeNuevo(f.id);
  return (ancho() ? '' : '<button class="volver" data-a="volver">‹ ' + esc(TITULOS[S.volverA] || 'Fechas') + '</button>') +
    '<div class="cab">' + avatar(f.cat || f.artista, 54) + '<div><h2>' + esc(f.venue || SIN_LUGAR) + '</h2><div class="t2">' + esc(f.artista) + (f.ciudad ? ' · ' + esc(f.ciudad) : '') + '</div></div></div>' +
    '<div class="banner info">' + (f.subido ? 'Ya está en la Base como <b>' + esc(f.id) + '</b>. Actualizando…' : subiendo ? 'Subiendo a la Base…' : '<b>⏳ Sin subir.</b> Cuando se suba vas a poder cargar staff, pendientes y hoja de ruta.') + '</div>' +
    '<div class="card">' + kv('Fecha', d ? DIAS[d.getDay()] + ' ' + d.toLocaleDateString('es-AR') : 'A confirmar') + kv('Ciudad', f.ciudad) + kv('Gira', g ? g.nombre || g.gid : '') + kv('Estado', f.estado) + kv('Formato', formatoTxt(f)) + kv('Responsable', f.respP) + '</div>' +
    (f.subido || subiendo ? '' : '<button class="btn peligro ancho" data-al="descartar" data-id="' + esc(f.id) + '">Descartar</button>');
}

/** Al pie del detalle de una fecha real. */
function pieShow(f) {
  const pasar = puedePasar(f) ? '<h2 class="sec">Gira</h2>' + panelAGira(f) : '';
  return pasar + (puedeBorrarFecha(f) ? '<div class="zona-borrar"><button class="btn peligro ancho" data-al="borrar">Eliminar fecha</button><p class="t2">Queda archivada en la Base (pestaña "Eliminados").</p></div>' : '');
}

/** Botones de una gira en "Por gira". */
function botonesGira(g) {
  const b = (puedeSumarAGira(g) ? '<button class="btn s" data-al="sumar" data-gid="' + esc(g.gid) + '">+ Sumar fecha</button>' : '') +
    (g.nuevo ? '<button class="btn s peligro" data-al="descartar" data-id="' + esc(g.gid) + '">Descartar</button>' : puedeBorrarGira(g) ? '<button class="btn s peligro" data-al="borrarGira" data-gid="' + esc(g.gid) + '">Eliminar gira</button>' : '');
  return b ? '<div class="acc-gira">' + (g.nuevo ? '<span class="chip n">⏳ sin subir</span>' : '') + b + '</div>' : '';
}

/* ---------- Toques ---------- */
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-al],[data-al-modo],[data-al-sacar],[data-al-de]'); if (!t || !S.datos) return;
  if (t.dataset.alDe) { leerAlta(); S.alta.v.aDe = t.dataset.alDe; S.alta.v.aForm = ''; S.alta.rev++; render(); return; }
  if (t.dataset.alModo) { leerAlta(); S.alta.modo = t.dataset.alModo; S.alta.rev++; render(); return; }
  if (t.dataset.alSacar != null) {
    leerAlta(); const k = +t.dataset.alSacar, v = S.alta.v;
    for (let j = k; j < S.alta.n - 1; j++) ['aF', 'aV', 'aC'].forEach(p => { v[p + j] = v[p + (j + 1)]; });
    ['aF', 'aV', 'aC'].forEach(p => { delete v[p + (S.alta.n - 1)]; });
    S.alta.n--; S.alta.rev++; render(); return;
  }
  const a = t.dataset.al;
  if (a === 'abrir') abrirAlta('');
  else if (a === 'sumar') abrirAlta(t.dataset.gid);
  else if (a === 'otra') { leerAlta(); S.alta.n++; S.alta.rev++; render(); const i = $('#aF' + (S.alta.n - 1)); if (i) i.scrollIntoView({ block: 'center' }); }
  else if (a === 'cerrar') { borradorGuardar(BORR_ALTA, null); S.alta = null; history.back(); }
  else if (a === 'guardar') await guardarAlta(t);
  else if (a === 'descartar') await descartarNuevo(t.dataset.id);
  else if (a === 'borrar') { const f = S.datos.fechas.find(x => x.id === S.show); if (f) await borrarFecha(f); }
  else if (a === 'borrarGira') await borrarGira(t.dataset.gid);
  else if (a === 'agiraAbrir') { S.alta = { agira: S.show, v: {}, rev: 1 }; render(); }
  else if (a === 'agiraCerrar') { S.alta = null; render(); }
  else if (a === 'agiraOk') { const f = S.datos.fechas.find(x => x.id === S.show), g = $('#aGira').value; if (f) await pasarAGira(f, g, g ? '' : ($('#aGNom') ? $('#aGNom').value.trim() : '')); }
  else if (a === 'traer') {
    const f = S.datos.fechas.find(x => x.id === t.dataset.id), g = S.datos.giras[S.alta.gid]; if (!f || !g) return;
    if (!confirm('¿Pasar ' + f.id + ' (' + (f.venue || 'a confirmar') + ', ' + fechaCorta(f) + ') a ' + (g.nombre || g.gid) + '?')) return;
    const gid = S.alta.gid; S.alta = null; S.vista = 'fechas'; S.modo = 'gira'; S.volverAlta = 'fechas';
    await pasarAGira(f, gid, ''); history.back();
  }
});

document.addEventListener('change', e => { if (e.target.id === 'aGira' && S.alta && S.alta.agira) { S.alta.v.aGira = e.target.value; S.alta.rev++; render(); } });

document.addEventListener('input', e => { if (S.alta && S.vista === 'alta' && e.target.closest('.alta')) { leerAlta(); borradorGuardar(BORR_ALTA, { modo: S.alta.modo, gid: S.alta.gid, n: S.alta.n, v: S.alta.v }); } });

// Atrás del celular desde la pantalla de alta: vuelve a donde estaba
window.addEventListener('popstate', () => { if (S.vista === 'alta') { S.alta = null; S.vista = S.volverAlta || 'fechas'; render(); window.scrollTo(0, 0); } });

/** "+ Añadir banda" desde el alta: abre la carga de la banda y al guardar vuelve acá con esa banda elegida. */
document.addEventListener('change', ev => {
  if (ev.target.id !== 'aBan' || ev.target.value !== '+' || !S.alta) return;
  leerAlta(); S.alta.v.aBan = ''; S.bf = { nueva: true, artista: '', fijos: [], sacar: [], ms: [vacioBf()], desdeAlta: true }; S.vista = 'bandas'; render(); window.scrollTo(0, 0); $('#bf_art').focus();
});
function volverAlAlta(artista) { if (!S.alta) return; if (artista) S.alta.v.aBan = artista; S.alta.rev++; S.vista = 'alta'; render(); window.scrollTo(0, 0); }
