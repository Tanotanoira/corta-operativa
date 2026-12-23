/** Altas y bajas de fechas y giras desde la app.
 *  - Sumar una fecha suelta (Shows), una gira con sus fechas (Giras) o una fecha a una gira que ya existe.
 *    Quien la carga queda como Responsable; la hoja de ruta y el Staff y seguro se crean en el momento.
 *  - Eliminar una fecha o una gira entera: NO se borra nada. La fila (o el bloque de la gira) pasa a la pestaña
 *    "Eliminados" con todos sus datos y links, y los archivos quedan en Drive. Se recupera a mano desde ahí.
 *    Elimina Tano o el Responsable de esa fecha / gira.
 *  - Pasar una fecha suelta a una gira (que existe o que se arma con ella): se mueve con el mismo ID y sus archivos.
 *  - Las planillas del equipo, las carpetas y el calendario se actualizan un minuto después (propagarApp),
 *    para que la app no quede esperando.
 */
const ALTA = {
  hojaElim: 'Eliminados',
  estados: ['Confirmado', 'A confirmar'],
  tipos: ['Management', 'Producción', 'Booking'],
  encElim: ['Eliminado', 'Por', 'Pestaña', 'ID', 'Gira', 'Fecha', 'Artista', 'Evento / Venue', 'Ciudad', 'Hoja de ruta', 'Staff y seguro', 'Contabilidad', 'Fila completa (para recuperar)']
};

/* ---------- Ayudas ---------- */

const txtAlta_ = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 120);

/** "aaaa-mm-dd" → Date (mediodía no: la Base guarda días); vacío o inválido → '' (queda "A confirmar"). */
function fechaAlta_(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d : '';
}

/** Id definitivo de algo que la app creó sin señal (la app usa un id provisorio hasta que se sube). */
function idDeCid_(cid) { return cid ? propsP_().getProperty('cid_' + cid) || '' : ''; }
function guardarCid_(cid, id) { if (cid) propsP_().setProperty('cid_' + cid, id); }

/** Fila de un ID en Shows o Giras (solo las activas: lo terminado no se elimina desde la app). */
function filaActiva_(ss, id) {
  for (const nm of ['Shows', GIRA.hoja]) {
    const sh = ss.getSheetByName(nm); if (!sh) continue;
    const enc = encab_(sh), cI = enc.indexOf('ID') + 1, n = sh.getLastRow() - CFG.filaEncabezados; if (!cI || n < 1) continue;
    const j = sh.getRange(CFG.filaEncabezados + 1, cI, n, 1).getDisplayValues().map(r => r[0].trim()).indexOf(id);
    if (j >= 0) return { sh: sh, enc: enc, fila: CFG.filaEncabezados + 1 + j };
  }
  return null;
}

function esResponsable_(sh, enc, fila, yo) {
  if (yo.esTano) return true;
  const c = enc.indexOf('Responsable') + 1;
  return !!c && sh.getRange(fila, c).getDisplayValue().trim().toLowerCase() === yo.nombre.toLowerCase();
}

/** Deja para dentro de un minuto la actualización de planillas del equipo, carpetas y calendario. */
function propagarDespues_(ids, giras) {
  const pr = propsP_(), p = JSON.parse(pr.getProperty('propApp') || '{"ids":[],"giras":false}');
  ids.forEach(id => { if (p.ids.indexOf(id) < 0) p.ids.push(id); });
  p.giras = p.giras || !!giras;
  pr.setProperty('propApp', JSON.stringify(p));
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'propagarApp')) ScriptApp.newTrigger('propagarApp').timeBased().after(45 * 1000).create();
}

/** Disparador de un solo uso (lo crea propagarDespues_). Si algo falla, la sincronización de cada hora lo completa. */
function propagarApp() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'propagarApp') ScriptApp.deleteTrigger(t); });
  const pr = propsP_(), p = JSON.parse(pr.getProperty('propApp') || '{"ids":[],"giras":false}');
  pr.deleteProperty('propApp');
  try {
    const ss = base_(), sh = ss.getSheetByName('Shows'), enc = encab_(sh), n = sh.getLastRow() - CFG.filaEncabezados;
    const ids = n > 0 ? sh.getRange(CFG.filaEncabezados + 1, enc.indexOf('ID') + 1, n, 1).getDisplayValues().map(r => r[0].trim()) : [];
    const filas = p.ids.map(id => ids.indexOf(id)).filter(k => k >= 0).map(k => k + CFG.filaEncabezados + 1);
    reflejarEnPersonas_(filas, true); // todas las planillas: entra lo nuevo y sale lo eliminado
  } catch (e) { console.error('propagar shows: ' + e); }
  if (p.giras) {
    const lock = lockEspera_(null); if (!lock) return;
    try { reflejarGiras_(null, null); } catch (e) { console.error('propagar giras: ' + e); } finally { lock.releaseLock(); }
  }
}

/* ---------- Altas ---------- */

/** Formato: la columna solo acepta estos dos y, con otra cosa, Google corta el alta por la mitad (S29, 22/12). Lo demás va a Notas. */
const FORMATOS = ['Show propio', 'Festival'];
const formatoAlta_ = v => { const t = txtAlta_(v, 60).toLowerCase(); return t === 'festival propio' ? 'Festival' : FORMATOS.find(x => x.toLowerCase() === t) || ''; }; // festival propio = Festival + Tipo Producción
/** Un festival donde la producción es de otro (los de Corta sí llevan flyer, ticketera, etc.). */
const festivalAjeno_ = (formato, tipo) => /festival/i.test(formato || '') && ['Producción', 'Booking'].indexOf(tipo) < 0;
const formatoNota_ = v => { const t = txtAlta_(v, 60); return t && !formatoAlta_(t) ? ' Formato: ' + t + '.' : ''; };

/** Fecha suelta en Shows. op: {cid, artista, fecha, venue, ciudad, formato, estado, tipoShow} */
function crearFechaSuelta_(yo, op) {
  const artista = txtAlta_(op.artista); if (!artista) return { estado: 'error', msg: 'Falta el artista' };
  const ya = idDeCid_(op.cid); if (ya) return { estado: 'ok', id: ya, resumen: 'Fecha nueva ' + ya + ' (ya estaba cargada)' }; // reintento de algo que ya entró
  const ss = base_(), sh = ss.getSheetByName('Shows'), s = nuevoShow_({ nombre: yo.nombre });
  guardarCid_(op.cid, s.id);
  const enc = encab_(sh), set = (nm, v) => { const c = enc.indexOf(nm) + 1; if (c && v !== '' && v != null) sh.getRange(s.fila, c).setValue(v); };
  set('Artista', artista);
  set('Fecha', fechaAlta_(op.fecha));
  set('Evento / Venue', txtAlta_(op.venue));
  set('Ciudad', txtAlta_(op.ciudad, 60));
  set('Formato', formatoAlta_(op.formato));
  set('Estado', ALTA.estados.indexOf(op.estado) >= 0 ? op.estado : 'A confirmar');
  set('Tipo', ALTA.tipos.indexOf(op.tipoShow) >= 0 && (yo.esTano || op.tipoShow !== 'Booking') ? op.tipoShow : 'Producción'); // al cargarlo, cada una elige Corta o Management (Tano, 23/12); Booking, solo Tano
  set('Notas', 'Cargado desde la app por ' + yo.nombre + '.' + formatoNota_(op.formato));
  SpreadsheetApp.flush();
  let archivos = '';
  try { const r = crearArchivosFila_(sh, s.fila, !!yo.esTano); archivos = r.hechos.join(', '); } catch (e) { console.error('archivos ' + s.id + ': ' + e); }
  try { sincronizarFila_(sh, s.fila); } catch (e) {}
  propagarDespues_([s.id], false);
  return { estado: 'ok', id: s.id, resumen: 'Fecha nueva ' + s.id + ' · ' + artista + ' · ' + (txtAlta_(op.venue) || 'A confirmar') + (archivos ? ' (creados: ' + archivos + ')' : '') };
}

/** Fecha nueva dentro de una gira. op: {gira (G.. o id provisorio), fecha, venue, ciudad, formato, estado} */
function crearFechaGira_(yo, op) {
  const ya = idDeCid_(op.cid); if (ya) return { estado: 'ok', id: ya, resumen: 'Fecha nueva ' + ya + ' (ya estaba cargada)' };
  const ss = base_(), sh = ss.getSheetByName(GIRA.hoja);
  const gid = /^G\d+$/i.test(op.gira || '') ? op.gira : idDeCid_(op.gira);
  const b = gid && sh ? bloquesSh_(sh)[gid] : null;
  if (!b) return { estado: 'error', msg: 'No encuentro la gira ' + (gid || '(todavía no se subió)') + ' en Giras' };
  const enc = encab_(sh), disp = sh.getRange(b.header, 1, 1, enc.length).getDisplayValues();
  if (!yo.esTano && asignados_({ enc: enc, disp: disp }, 0).indexOf(yo.nombre.toLowerCase()) < 0) return { estado: 'error', msg: 'No tenés asignada la gira ' + gid };
  const id = agregarShowGira_(sh, gid, yo, {
    'Fecha': fechaAlta_(op.fecha), 'Evento / Venue': txtAlta_(op.venue), 'Ciudad': txtAlta_(op.ciudad, 60), 'Formato': formatoAlta_(op.formato), 'Notas': 'Cargado por ' + yo.nombre + '.' + formatoNota_(op.formato),
    'Estado': ALTA.estados.indexOf(op.estado) >= 0 ? op.estado : 'A confirmar'
  });
  if (!id) return { estado: 'error', msg: 'No pude sumar la fecha a ' + gid };
  guardarCid_(op.cid, id);
  try { heredarGira_(sh, gid); } catch (e) { console.error(e); } // rango de fechas de la gira
  propagarDespues_([], true);
  return { estado: 'ok', id: id, gid: gid, resumen: 'Fecha nueva ' + id + ' en la gira ' + gid + ' · ' + (txtAlta_(op.venue) || 'A confirmar') + ', ' + (txtAlta_(op.ciudad, 60) || 'ciudad a confirmar') };
}

/** Gira nueva con sus fechas. op: {cid, artista, nombre, fechas: [{cid, fecha, venue, ciudad, formato}]} */
function crearGira_(yo, op) {
  const artista = txtAlta_(op.artista), nombre = txtAlta_(op.nombre);
  const fs = (op.fechas || []).slice(0, 30);
  if (!artista) return { estado: 'error', msg: 'Falta el artista' };
  if (!fs.length) return { estado: 'error', msg: 'Una gira necesita al menos una fecha' };
  const ya = idDeCid_(op.cid); if (ya) return { estado: 'ok', gid: ya, resumen: 'Gira nueva ' + ya + ' (ya estaba cargada)' };
  const ss = base_(), sh = ss.getSheetByName(GIRA.hoja); if (!sh) return { estado: 'error', msg: 'No encuentro la pestaña Giras' };
  const dato = x => ({ 'Fecha': fechaAlta_(x.fecha), 'Evento / Venue': txtAlta_(x.venue), 'Ciudad': txtAlta_(x.ciudad, 60), 'Formato': formatoAlta_(x.formato), 'Notas': 'Cargado por ' + yo.nombre + '.' + formatoNota_(x.formato) });
  const gid = nuevaGira_(sh, yo, { 'Artista': artista, 'Evento / Venue': nombre || 'Gira', 'Notas': 'Gira cargada desde la app por ' + yo.nombre + '.' }, dato(fs[0]));
  guardarCid_(op.cid, gid);
  const b0 = bloquesSh_(sh)[gid], ids = b0 ? b0.shows.map(f => sh.getRange(f, encab_(sh).indexOf('ID') + 1).getDisplayValue().trim()) : [];
  fs.slice(1).forEach(x => { const id = agregarShowGira_(sh, gid, yo, dato(x)); if (id) ids.push(id); });
  try { heredarGira_(sh, gid); asegurarArchivosGira_(sh, gid); } catch (e) { console.error('archivos ' + gid + ': ' + e); }
  fs.forEach((x, k) => { if (ids[k]) guardarCid_(x.cid, ids[k]); });
  propagarDespues_([], true);
  return { estado: 'ok', gid: gid, ids: ids, resumen: 'Gira nueva ' + gid + ' · ' + artista + ' · ' + (nombre || 'Gira') + ' (' + ids.join(', ') + ')' };
}

/* ---------- Bajas (se archivan en "Eliminados") ---------- */

function hojaEliminados_(ss) {
  let h = ss.getSheetByName(ALTA.hojaElim);
  if (!h) {
    h = ss.insertSheet(ALTA.hojaElim);
    h.getRange(1, 1, 1, ALTA.encElim.length).setValues([ALTA.encElim]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1); h.setColumnWidth(ALTA.encElim.length, 420);
    try { const p = h.protect().setDescription('Eliminados (solo Tano)'); p.removeEditors(p.getEditors()); p.addEditors(OWNERS); if (p.canDomainEdit()) p.setDomainEdit(false); } catch (e) { console.error(e); }
  }
  return h;
}

/** Copia las filas a Eliminados (con todos los valores y links) y las saca de su pestaña. filas: contiguas, de arriba a abajo. */
function archivarFilas_(sh, filas, yo) {
  const ss = sh.getParent(), h = hojaEliminados_(ss), enc = encab_(sh), props = propsP_();
  const ini = filas[0], n = filas.length;
  const rg = sh.getRange(ini, 1, n, enc.length), disp = rg.getDisplayValues(), rich = rg.getRichTextValues(), forms = rg.getFormulas();
  const ahora = new Date();
  const salida = disp.map((r, k) => {
    const g = nm => { const c = enc.indexOf(nm); return c < 0 ? '' : String(r[c] || '').trim(); };
    const url = nm => { const c = enc.indexOf(nm); return c < 0 ? '' : urlCelda_(rich[k][c], forms[k][c]) || ''; };
    const todo = {}; enc.forEach((nm, c) => { if (nm && String(r[c]).trim()) todo[nm] = String(r[c]).trim(); });
    ['Hoja de ruta', 'Staff y seguro', 'Contabilidad'].forEach(nm => { if (url(nm)) todo[nm] = url(nm); });
    const id = g('ID');
    if (id) { // el evento del calendario se va; los archivos quedan en Drive
      const ev = props.getProperty('cal_' + id);
      if (ev) { try { CalendarApp.getCalendarById(CAL_ID).getEventById(ev).deleteEvent(); } catch (e) {} props.deleteProperty('cal_' + id); }
    }
    return [ahora, yo.nombre, sh.getName(), id, g(GIRA.colGira), g('Fecha'), g('Artista'), g('Evento / Venue'), g('Ciudad'), url('Hoja de ruta'), url('Staff y seguro'), url('Contabilidad'), JSON.stringify(todo)];
  });
  const dest = h.getLastRow() + 1;
  h.getRange(dest, 1, n, ALTA.encElim.length).setValues(salida);
  h.getRange(dest, 1, n, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  sh.deleteRows(ini, n);
  sh.insertRowsAfter(sh.getMaxRows(), n); // la pestaña conserva su tamaño (validaciones y formatos de abajo)
  return salida.map(x => x[3] || x[4]);
}

/** op: {show} → la fecha pasa a Eliminados. En una gira, si es la única fecha, hay que eliminar la gira. */
function borrarFecha_(yo, op) {
  const ss = base_(), id = /^S\d+$/i.test(op.show || '') ? op.show : idDeCid_(op.show);
  const s = id ? filaActiva_(ss, id) : null;
  if (!s) return { estado: 'ok', resumen: 'Eliminar ' + (id || op.show) + ': ya no estaba en Shows ni en Giras' };
  if (!esResponsable_(s.sh, s.enc, s.fila, yo)) return { estado: 'error', msg: 'Solo Tano o el Responsable de ' + id + ' pueden eliminarla' };
  const g = s.sh.getName() === GIRA.hoja ? s.sh.getRange(s.fila, s.enc.indexOf(GIRA.colGira) + 1).getDisplayValue().trim() : '';
  if (g) {
    const b = bloquesSh_(s.sh)[g];
    if (b && b.shows.length <= 1) return { estado: 'error', msg: id + ' es la única fecha de la gira ' + g + ': eliminá la gira entera' };
  }
  const v = s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues()[0], dato = nm => String(v[s.enc.indexOf(nm)] || '').trim();
  archivarFilas_(s.sh, [s.fila], yo);
  if (g) { try { heredarGira_(s.sh, g); agruparGiras_(s.sh); } catch (e) { console.error(e); } }
  propagarDespues_([], !!g);
  return { estado: 'ok', resumen: 'Fecha eliminada ' + id + ' · ' + dato('Artista') + ' · ' + (dato('Evento / Venue') || 'A confirmar') + ' (quedó en Eliminados)', antes: dato('Fecha') };
}

/** op: {gira} → la gira entera (fila de gira + sus fechas) pasa a Eliminados. */
function borrarGira_App_(yo, op) {
  const ss = base_(), sh = ss.getSheetByName(GIRA.hoja);
  const gid = /^G\d+$/i.test(op.gira || '') ? op.gira : idDeCid_(op.gira);
  const b = gid && sh ? bloquesSh_(sh)[gid] : null;
  if (!b) return { estado: 'ok', resumen: 'Eliminar gira ' + (gid || op.gira) + ': ya no estaba en Giras' };
  const enc = encab_(sh);
  if (!esResponsable_(sh, enc, b.header, yo)) return { estado: 'error', msg: 'Solo Tano o el Responsable de la gira ' + gid + ' pueden eliminarla' };
  const filas = [b.header].concat(b.shows);
  if (filas.some((f, k) => f !== b.header + k)) return { estado: 'error', msg: 'Las filas de ' + gid + ' no están juntas en Giras: ordenalas antes de eliminarla' };
  const v = sh.getRange(b.header, 1, 1, enc.length).getDisplayValues()[0], dato = nm => String(v[enc.indexOf(nm)] || '').trim();
  const ids = archivarFilas_(sh, filas, yo);
  try { agruparGiras_(sh); } catch (e) { console.error(e); }
  propagarDespues_([], true);
  return { estado: 'ok', resumen: 'Gira eliminada ' + gid + ' · ' + dato('Artista') + ' · ' + dato('Evento / Venue') + ' (' + ids.filter(x => /^S/i.test(x)).join(', ') + '; quedó en Eliminados)' };
}

/* ---------- Pasar una fecha suelta a una gira ---------- */

/** Requisitos que cambian de nombre entre Shows y Giras (en Giras no hay Hospitality: van Comidas y Pasajes). */
const ALTA_REQ_GIRA = { 'Hospitality': 'Comidas' };

/** op: {show, gira (G.., id provisorio o vacío), nueva: {cid, nombre}} → la fila sale de Shows y entra a la gira con el MISMO ID
 *  (sigue con su Staff y seguro, contactos, pendientes, adjuntos y evento del calendario). Toma Artista y responsables de la gira. */
function pasarAGira_(yo, op) {
  const ss = base_(), id = /^S\d+$/i.test(op.show || '') ? op.show : idDeCid_(op.show);
  const shS = ss.getSheetByName('Shows'), shG = ss.getSheetByName(GIRA.hoja);
  if (!shG) return { estado: 'error', msg: 'No encuentro la pestaña Giras' };
  const ya = id ? filaActiva_(ss, id) : null;
  if (!ya) return { estado: 'error', msg: 'No encuentro ' + (id || op.show) + ' en Shows' };
  if (ya.sh.getName() === GIRA.hoja) { // reintento: ya está en una gira
    const g = ya.sh.getRange(ya.fila, ya.enc.indexOf(GIRA.colGira) + 1).getDisplayValue().trim();
    return { estado: 'ok', gid: g, resumen: id + ' ya estaba en la gira ' + g };
  }
  const encS = ya.enc, fS = ya.fila;
  if (!esResponsable_(shS, encS, fS, yo)) return { estado: 'error', msg: 'Solo Tano o el Responsable de ' + id + ' pueden pasarla a una gira' };
  const rgS = shS.getRange(fS, 1, 1, encS.length), vals = rgS.getValues()[0], disp = rgS.getDisplayValues()[0], rich = rgS.getRichTextValues()[0];
  const dS = nm => { const c = encS.indexOf(nm); return c < 0 ? '' : String(disp[c] || '').trim(); };
  const artista = dS('Artista');

  // gira destino: una que ya existe (mismo artista) o una nueva con los responsables de la fecha
  let gid = op.gira ? (/^G\d+$/i.test(op.gira) ? op.gira : idDeCid_(op.gira)) : '';
  if (!gid && op.nueva) {
    gid = idDeCid_(op.nueva.cid);
    if (!gid) {
      gid = nuevaGira_(shG, yo, { 'Artista': artista, 'Evento / Venue': txtAlta_(op.nueva.nombre) || 'Gira ' + artista, 'Responsable': dS('Responsable') || yo.nombre,
        '2° responsable': dS('2° responsable'), 'Notas': 'Gira armada desde la app por ' + yo.nombre + ' a partir de ' + id + '.' }, false);
      guardarCid_(op.nueva.cid, gid);
    }
  }
  const b = gid ? bloquesSh_(shG)[gid] : null;
  if (!b) return { estado: 'error', msg: 'No encuentro la gira ' + (gid || '(todavía no se subió)') };
  const encG = encab_(shG), cG = nm => encG.indexOf(nm) + 1;
  const dispCab = shG.getRange(b.header, 1, 1, encG.length).getDisplayValues();
  if (!yo.esTano && asignados_({ enc: encG, disp: dispCab }, 0).indexOf(yo.nombre.toLowerCase()) < 0) return { estado: 'error', msg: 'No tenés asignada la gira ' + gid };
  const artG = String(dispCab[0][cG('Artista') - 1] || '').trim();
  if (artG && artista && artG.toLowerCase() !== artista.toLowerCase()) return { estado: 'error', msg: id + ' es de ' + artista + ' y la gira ' + gid + ' es de ' + artG };

  // fila nueva al final del bloque, con las validaciones de la pestaña
  const nC = shG.getMaxColumns(), last = b.shows.length ? b.shows[b.shows.length - 1] : b.header;
  shG.insertRowAfter(last);
  const fila = last + 1;
  shG.getRange(shG.getMaxRows(), 1, 1, nC).copyTo(shG.getRange(fila, 1, 1, nC), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  shG.getRange(fila, 1, 1, nC).clearContent();
  if (cG(GIRA.colAdd)) shG.getRange(fila, cG(GIRA.colAdd)).clearDataValidations();
  const saltar = [GIRA.colGira, GIRA.colAdd, 'Tipo', '% listo', 'Falta', 'Última modificación', 'Hoja de ruta'];
  encS.forEach((nm, k) => {
    if (!nm || saltar.indexOf(nm) >= 0) return;
    const destino = ALTA_REQ_GIRA[nm] || (nm.indexOf(DET_PREFIJO) === 0 && ALTA_REQ_GIRA[nm.slice(DET_PREFIJO.length)] ? DET_PREFIJO + ALTA_REQ_GIRA[nm.slice(DET_PREFIJO.length)] : nm);
    const c = cG(destino); if (!c) return;
    const cel = shG.getRange(fila, c), rt = rich[k];
    if (rt && rt.getText() && rt.getRuns().some(x => x.getLinkUrl())) cel.setRichTextValue(rt); // links (Staff y seguro, Contabilidad)
    else if (vals[k] !== '' && vals[k] != null) cel.setValue(vals[k]);
  });
  const set = (nm, v) => { if (cG(nm)) shG.getRange(fila, cG(nm)).setValue(v); };
  set(GIRA.colGira, gid); set('Última modificación', new Date());
  GIRA.req.forEach(nm => { if (cG(nm) && !shG.getRange(fila, cG(nm)).getDisplayValue().trim()) set(nm, 'No'); }); // p. ej. Pasajes
  const hdrPropia = (() => { const c = encS.indexOf('Hoja de ruta'); return c < 0 ? '' : urlCelda_(rich[c], ''); })();
  if (hdrPropia) set('Notas', [dS('Notas'), 'Hoja de ruta propia (antes de la gira): ' + hdrPropia].filter(Boolean).join('\n')); // la gira tiene una sola hoja de ruta
  formulasReq_(shG, GIRA.req, fila, 1);

  // sale de Shows (no se archiva: se movió) y la gira se ordena
  shS.deleteRow(fS);
  shS.insertRowsAfter(shS.getMaxRows(), 1);
  SpreadsheetApp.flush();
  try { heredarGira_(shG, gid); asegurarArchivosGira_(shG, gid); agruparGiras_(shG); } catch (e) { console.error('gira ' + gid + ': ' + e); }
  propagarDespues_([], true);
  return { estado: 'ok', gid: gid, resumen: id + ' pasó a la gira ' + gid + (op.nueva ? ' (nueva)' : '') + ' · ' + artista + ' · ' + (dS('Evento / Venue') || 'A confirmar'), antes: 'Shows' };
}

/* ---------- Entrada desde la cola de la app ---------- */

/** op.tipo 'fecha': accion crear (suelta o en una gira) | borrar */
function opFecha_(yo, op) {
  if (op.accion === 'crear') return op.gira ? crearFechaGira_(yo, op) : crearFechaSuelta_(yo, op);
  if (op.accion === 'borrar') return borrarFecha_(yo, op);
  if (op.accion === 'agira') return pasarAGira_(yo, op);
  return { estado: 'error', msg: 'Acción desconocida' };
}

/** op.tipo 'gira': accion crear | borrar */
function opGira_(yo, op) {
  if (op.accion === 'crear') return crearGira_(yo, op);
  if (op.accion === 'borrar') return borrarGira_App_(yo, op);
  return { estado: 'error', msg: 'Acción desconocida' };
}
