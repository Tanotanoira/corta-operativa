/** Planillas de shows por persona, vinculadas a la Base (la Base queda solo para Tano).
 *  - Cada integrante tiene su carpeta "Shows por persona/<Nombre>" (compartida con ella) con
 *    su planilla "Corta – Shows de <Nombre>" y accesos directos a la hoja de ruta y el staff de sus shows.
 *  - Tano tiene la pestaña "Mis shows (Tano)" dentro de la Base, que funciona igual.
 *  - Lo que se edita en una planilla personal (columnas editables) se escribe en la Base al instante.
 *  - Casilla "AGREGAR NUEVO SHOW" (A2): crea la fila en la Base con el ID siguiente y la persona como Responsable.
 *  - Cuando el show tiene Artista, se crean solos la hoja de ruta y el staff y seguro.
 */
const BASE_ID = '1kEZ2IO61ljtJ34__TAKR_JjSkwEUI786BZVjuj7VjYQ';
const PERS = {
  carpeta: 'Shows por persona',
  plantilla: 'Plantilla – Shows por persona',
  hoja: 'Mis shows',
  hojaTano: 'Mis shows (Tano)',
  hojaStaff: 'Staff',
  quitar: ['Contabilidad', 'Creado'],
  // los requisitos de staff salen solos de la planilla de Staff y seguro de cada show (StaffV3.js)
  editables: ['Fecha', 'Artista', 'Evento / Venue', 'Ciudad', 'Formato', 'Rider', 'Backline', 'Logos / gráfica',
              'Seguros AP', 'Invitados', 'Hospitality', 'Estado', 'Notas'],
  calculadas: ['Hoja de ruta', 'Staff y seguro', '% listo', 'Falta', 'Última modificación'],
  links: ['Hoja de ruta', 'Staff y seguro'],
  asignacion: ['ID', 'Responsable', '2° responsable'],
  filaBoton: 2, colBoton: 1
};

function base_() { return SpreadsheetApp.openById(BASE_ID); }
function encab_(sh) { return sh.getRange(CFG.filaEncabezados, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(x => x.trim()); }
function propsP_() { return PropertiesService.getScriptProperties(); }
function hojaDe_(p) { return SpreadsheetApp.openById(p.fileId).getSheetByName(p.hoja); }

/** Integrantes de la pestaña Equipo (sin Tano): {nombre, mail, fila, fileId, hoja, carpetaId} */
function equipo_(ss) {
  const eq = ss.getSheetByName('Equipo');
  const n = eq.getLastRow() - 1; if (n < 1) return [];
  const v = eq.getRange(2, 1, n, Math.min(5, eq.getMaxColumns())).getDisplayValues();
  const props = propsP_(), out = [];
  v.forEach((r, i) => {
    const nombre = (r[0] || '').trim(), mail = (r[2] || '').trim().toLowerCase();
    if (!nombre || !mail || esOwner_(mail)) return;
    out.push({ nombre: nombre, mail: mail, fila: i + 2, hoja: PERS.hoja,
      fileId: eq.getMaxColumns() >= 5 ? idDeLink_(eq.getRange(i + 2, 5)) : null,
      carpetaId: props.getProperty('carpeta_' + mail) });
  });
  return out;
}

/** Equipo + Tano (pestaña dentro de la Base). */
function personas_(ss) {
  const out = equipo_(ss);
  if (ss.getSheetByName(PERS.hojaTano)) {
    const eq = ss.getSheetByName('Equipo');
    const filas = eq.getRange(2, 1, Math.max(1, eq.getLastRow() - 1), 3).getDisplayValues();
    const t = filas.find(r => (r[2] || '').trim().toLowerCase() === OWNER);
    out.push({ nombre: t ? t[0].trim() : 'Tano', mail: OWNER, fileId: BASE_ID, hoja: PERS.hojaTano, carpetaId: propsP_().getProperty('carpeta_' + OWNER) });
  }
  return out;
}

function urlCelda_(rt, fo) {
  let url = '';
  if (rt) { url = rt.getLinkUrl() || ''; if (!url) rt.getRuns().forEach(x => { if (!url && x.getLinkUrl()) url = x.getLinkUrl(); }); }
  if (!url && fo) { const m = /https?:\/\/[^"]+/.exec(fo); if (m) url = m[0]; }
  return url;
}

/** Lee la hoja Shows de la Base una sola vez. */
function datosBase_() {
  const ss = base_(), sh = ss.getSheetByName('Shows');
  const enc = encab_(sh);
  const n = Math.max(0, sh.getLastRow() - CFG.filaEncabezados);
  const r = n ? sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length) : null;
  const vals = r ? r.getValues() : [], disp = r ? r.getDisplayValues() : [];
  return { ss: ss, sh: sh, enc: enc, vals: vals, disp: disp, urls: urlsFilas_(sh, enc, n) };
}

/** Links de las columnas de links (Hoja de ruta, Staff y seguro, Contabilidad…) de las n filas de datos.
 *  Lee formato y fórmulas SOLO de esas columnas (desde la primera hasta la última de ellas), no de toda la planilla:
 *  getRichTextValues de todas las columnas era lo más caro de leer Shows y Giras (Fase 0 del plan de velocidad). */
function urlsFilas_(sh, enc, n) {
  const nombres = PERS.links.concat(['Contabilidad']).filter(nm => enc.indexOf(nm) >= 0);
  if (!n || !nombres.length) return Array.from({ length: n }, () => ({}));
  const cols = nombres.map(nm => enc.indexOf(nm)), c0 = Math.min.apply(null, cols), c1 = Math.max.apply(null, cols);
  const r = sh.getRange(CFG.filaEncabezados + 1, c0 + 1, n, c1 - c0 + 1), rich = r.getRichTextValues(), forms = r.getFormulas();
  return rich.map((_, i) => { const o = {}; nombres.forEach((nm, k) => { const c = cols[k] - c0; o[nm] = urlCelda_(rich[i][c], forms[i][c]); }); return o; });
}

function idFila_(d, i) { return String(d.disp[i][d.enc.indexOf('ID')] || '').trim(); }
function filaIdx_(d, id) { for (let i = 0; i < d.vals.length; i++) if (idFila_(d, i) === id) return i; return -1; }
/** Quiénes ven y editan la fila: los que la tienen a cargo más los que tienen acceso extra (Accesos.js). */
function asignados_(d, i) {
  const out = asignadosSinExtra_(d, i);
  accesosFila_(d, i).forEach(x => { if (out.indexOf(x.toLowerCase()) < 0) out.push(x.toLowerCase()); });
  return out;
}
function asignadosSinExtra_(d, i) {
  const out = ['Responsable', '2° responsable'].map(nm => String(d.disp[i][d.enc.indexOf(nm)] || '').trim().toLowerCase()).filter(Boolean);
  // road manager del artista (Listas): ve todos sus shows y giras
  const cA = d.enc.indexOf('Artista');
  if (cA >= 0) { const rm = rmDe_(d.disp[i][cA]).toLowerCase(); if (rm && out.indexOf(rm) < 0) out.push(rm); }
  // 3° responsable (reemplazo, Responsables.js)
  const t3 = terceroFila_(d, i).toLowerCase(); if (t3 && out.indexOf(t3) < 0) out.push(t3);
  return out;
}

function filaPara_(d, i, encP) {
  return encP.map(nm => {
    const c = d.enc.indexOf(nm); if (!nm || c < 0) return '';
    if (PERS.links.indexOf(nm) >= 0) { const u = d.urls[i][nm]; return u ? '=HYPERLINK("' + u + '";"Abrir")' : ''; }
    return d.vals[i][c];
  });
}

function filaDeId_(sh, encP, id) {
  const n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1) return 0;
  const ids = sh.getRange(CFG.filaEncabezados + 1, encP.indexOf('ID') + 1, n, 1).getDisplayValues().map(x => x[0].trim());
  const k = ids.indexOf(id); return k < 0 ? 0 : k + CFG.filaEncabezados + 1;
}

/** Reescribe la planilla completa de una persona. */
function sincronizarPersona_(d, p) {
  if (!p.fileId) return;
  const sh = hojaDe_(p); if (!sh) return;
  const encP = encab_(sh), nom = p.nombre.toLowerCase(), filas = [];
  d.vals.forEach((_, i) => { if (idFila_(d, i) && asignados_(d, i).indexOf(nom) >= 0) filas.push(filaPara_(d, i, encP)); });
  const ini = CFG.filaEncabezados + 1;
  sh.getRange(ini, 1, sh.getMaxRows() - CFG.filaEncabezados, encP.length).clearContent();
  if (filas.length) sh.getRange(ini, 1, filas.length, encP.length).setValues(filas);
}

/** Actualiza una sola fila (por ID). soloCalculadas: no toca lo que la persona puede estar editando. */
function actualizarFilaPersona_(d, i, p, soloCalculadas) {
  const sh = hojaDe_(p); if (!sh) return;
  const encP = encab_(sh);
  const fila = filaDeId_(sh, encP, idFila_(d, i));
  if (!fila) { sincronizarPersona_(d, p); return; }
  const datos = filaPara_(d, i, encP);
  if (soloCalculadas) PERS.calculadas.forEach(nm => { const c = encP.indexOf(nm); if (c >= 0) sh.getRange(fila, c + 1).setValue(datos[c]); });
  else sh.getRange(fila, 1, 1, encP.length).setValues([datos]);
}

/** Acceso directo a un archivo dentro de una carpeta: crear (si no existe) o borrar. */
function atajo_(carpetaId, fileId, crear) {
  if (!carpetaId) return;
  let carpeta; try { carpeta = DriveApp.getFolderById(carpetaId); } catch (e) { return; }
  const it = carpeta.getFilesByType(MimeType.SHORTCUT);
  let existe = false;
  while (it.hasNext()) {
    const f = it.next();
    let t = null; try { t = f.getTargetId(); } catch (e) {}
    if (t !== fileId) continue;
    if (crear) existe = true; else f.setTrashed(true);
  }
  if (crear && !existe) carpeta.createShortcut(fileId);
}

/** Comparte Hoja de ruta y Staff y seguro solo con Responsable y 2° responsable, y pone el acceso directo en su carpeta. */
function compartirArchivosShow_(d, i, eq) {
  if (i < 0 || i >= d.vals.length || !idFila_(d, i)) return;
  const asig = asignados_(d, i);
  const mailsDe = xs => eq.filter(p => xs.indexOf(p.nombre.toLowerCase()) >= 0).map(p => p.mail);
  const carpeta = {}; eq.forEach(p => carpeta[p.mail] = p.carpetaId);
  const props = propsP_();
  PERS.links.forEach(nm => {
    const m = /\/d\/([a-zA-Z0-9_-]+)/.exec(d.urls[i][nm] || ''); if (!m) return;
    const fid = m[1], clave = 'acc_' + fid;
    // la hoja de ruta de una gira es una sola para todas sus fechas: la abre quien tenga acceso a cualquiera de ellas
    const todos = asig.slice(); d.urls.forEach((u, j) => { if (j !== i && u[nm] && fidDe_(u[nm]) === fid) asignados_(d, j).forEach(x => { if (todos.indexOf(x) < 0) todos.push(x); }); });
    const desean = mailsDe(todos);
    const previo = (props.getProperty(clave) || '').split(',').filter(Boolean);
    const sacar = previo.filter(x => desean.indexOf(x) < 0), poner = desean.filter(x => previo.indexOf(x) < 0);
    if (!sacar.length && !poner.length) return;
    const f = DriveApp.getFileById(fid);
    sacar.forEach(x => { try { f.removeEditor(x); } catch (e) {} });
    poner.forEach(x => { try { f.addEditor(x); } catch (e) {} });
    props.setProperty(clave, desean.join(','));
  });
}

/* ---------- Subcarpetas por show dentro de la carpeta de cada persona ---------- */

function nombreCarpetaShow_(d, i) {
  const g = nm => String(d.disp[i][d.enc.indexOf(nm)] || '').trim();
  return (idFila_(d, i) + ' · ' + (g('Artista') || 'A confirmar') + ' · ' + (g('Evento / Venue') || 'A confirmar')).replace(/[\/\\]/g, '-');
}
function idDeCarpeta_(nombre) { const m = /^(S\d+)(\s|$)/i.exec(nombre); return m ? m[1].toUpperCase() : null; }
function fidDe_(url) { const m = /\/d\/([a-zA-Z0-9_-]+)/.exec(url || ''); return m ? m[1] : null; }

/** Liquidación visible: Tano siempre; el equipo solo en Producción/Booking con Responsable que no sea Tano. */
function liquidacionVisible_(d, i, p, tanoNom) {
  if (p.mail === OWNER) return true;
  if (soloAcceso_(d, i, p.nombre)) return false; // con acceso extra se ve todo lo operativo, nunca la plata (Accesos.js)
  if (d.enc.indexOf('Artista') >= 0 && rmDe_(d.disp[i][d.enc.indexOf('Artista')])) return false; // artista con road manager: liquidación solo Tano
  const tipo = String(d.disp[i][d.enc.indexOf('Tipo')] || '').trim();
  const resp = String(d.disp[i][d.enc.indexOf('Responsable')] || '').trim().toLowerCase();
  return ['Producción', 'Booking'].indexOf(tipo) >= 0 && !!resp && resp !== tanoNom;
}

function idsArchivoShow_(d, i, p, tanoNom) {
  const ids = PERS.links.map(nm => fidDe_(d.urls[i][nm])).filter(Boolean);
  if (liquidacionVisible_(d, i, p, tanoNom)) { const c = fidDe_(d.urls[i]['Contabilidad']); if (c) ids.push(c); }
  return ids;
}

function subcarpetas_(carpeta) {
  const o = {}, it = carpeta.getFolders();
  while (it.hasNext()) { const f = it.next(); const id = idDeCarpeta_(f.getName()); if (id) o[id] = f; }
  return o;
}

function llenarSubcarpeta_(sub, ids) {
  const it = sub.getFilesByType(MimeType.SHORTCUT), hay = {};
  while (it.hasNext()) {
    const f = it.next(); let t = null; try { t = f.getTargetId(); } catch (e) {}
    if (!t || ids.indexOf(t) < 0 || hay[t]) f.setTrashed(true); else hay[t] = true;
  }
  ids.forEach(fid => { if (!hay[fid]) { try { sub.createShortcut(fid); } catch (e) { console.error(e); } } });
}

/** Una subcarpeta por show asignado, con accesos directos a sus archivos. soloIdx: solo esas filas. */
function ordenarCarpeta_(d, p, tanoNom, soloIdx) {
  if (!p.carpetaId) return;
  let carpeta; try { carpeta = DriveApp.getFolderById(p.carpetaId); } catch (e) { return; }
  const subs = subcarpetas_(carpeta), nom = p.nombre.toLowerCase(), vistos = {};
  (soloIdx || d.vals.map((_, i) => i)).forEach(i => {
    const id = idFila_(d, i); if (!id) return;
    vistos[id] = true;
    let sub = subs[id];
    if (asignados_(d, i).indexOf(nom) < 0) { if (sub) sub.setTrashed(true); return; }
    const nombre = nombreCarpetaShow_(d, i);
    if (!sub) sub = carpeta.createFolder(nombre); else if (sub.getName() !== nombre) sub.setName(nombre);
    llenarSubcarpeta_(sub, idsArchivoShow_(d, i, p, tanoNom));
  });
  if (!soloIdx) {
    let term = []; try { term = idsTerminados_(d.ss); } catch (e) {}
    Object.keys(subs).forEach(id => { if (!vistos[id] && term.indexOf(id) < 0) subs[id].setTrashed(true); });
    const it = carpeta.getFilesByType(MimeType.SHORTCUT); // accesos sueltos de la versión anterior
    while (it.hasNext()) it.next().setTrashed(true);
  }
}

function tanoNom_(pers) { const t = pers.find(p => p.mail === OWNER); return t ? t.nombre.toLowerCase() : 'tano'; }

/** Carpeta "Tano" dentro de "Shows por persona" (solo él). */
function carpetaTano_() {
  const props = propsP_(), id = props.getProperty('carpeta_' + OWNER);
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const f = carpetaPersonas_().createFolder('Tano');
  props.setProperty('carpeta_' + OWNER, f.getId());
  return f;
}

function staffBase_(ss) {
  const bs = ss.getSheetByName('Base de staff'); const n = bs.getLastRow() - 1;
  return n > 0 ? bs.getRange(2, 1, n, 8).getValues() : [];
}

function escribirStaff_(p, staff) {
  const st = SpreadsheetApp.openById(p.fileId).getSheetByName(PERS.hojaStaff); if (!st) return;
  if (st.getMaxRows() > 1) st.getRange(2, 1, st.getMaxRows() - 1, 8).clearContent();
  if (!staff.length) return;
  if (st.getMaxRows() < staff.length + 1) st.insertRowsAfter(st.getMaxRows(), staff.length + 1 - st.getMaxRows());
  st.getRange(2, 2, staff.length, 1).setNumberFormat('@');
  st.getRange(2, 1, staff.length, 8).setValues(staff);
}

/** Lo llama alEditarShows (edición de Tano en la hoja Shows). */
function reflejarEnPersonas_(filasBase, cambioAsignacion) {
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try {
    SpreadsheetApp.flush();
    const d = datosBase_(), pers = personas_(d.ss), eq = equipo_(d.ss);
    const idx = filasBase.map(f => f - CFG.filaEncabezados - 1).filter(i => i >= 0 && i < d.vals.length);
    if (cambioAsignacion) {
      const dt = datosTerminados_(d.ss);
      pers.forEach(p => { sincronizarPersona_(d, p); try { terminadosPersona_(dt, p); } catch (err) { console.error(err); } });
    }
    else idx.forEach(i => {
      const asig = asignados_(d, i);
      pers.filter(p => p.fileId && asig.indexOf(p.nombre.toLowerCase()) >= 0).forEach(p => actualizarFilaPersona_(d, i, p, false));
    });
    idx.forEach(i => compartirArchivosShow_(d, i, eq));
    const tn = tanoNom_(pers);
    pers.forEach(p => { try { ordenarCarpeta_(d, p, tn, idx); } catch (err) { console.error(err); } });
    calendarioFilas_(d, idx, eq, tn);
    if (cambioAsignacion) { try { sincronizarContactos_(false, null); } catch (err) { console.error(err); } }
  } finally { lock.releaseLock(); }
}

/** Próximo ID (S06, S07…) y fila libre en Shows. */
function siguienteId_(bs, encB) {
  const n = Math.max(1, bs.getLastRow() - CFG.filaEncabezados);
  const ids = bs.getRange(CFG.filaEncabezados + 1, encB.indexOf('ID') + 1, n, 1).getDisplayValues().map(x => x[0].trim());
  let max = 0, ult = -1;
  ids.forEach((id, k) => { if (id) ult = k; const m = /^S(\d+)$/i.exec(id); if (m) max = Math.max(max, +m[1]); });
  try { [PAGO.hoja, GIRA.hoja, GIRA.hojaTerm].forEach(nm => idsHoja_(bs.getParent(), nm).forEach(id => { const m = /^S(\d+)$/i.exec(id); if (m) max = Math.max(max, +m[1]); })); } catch (e) {}
  return { id: 'S' + String(max + 1).padStart(2, '0'), fila: ult + 1 + CFG.filaEncabezados + 1 };
}

/** Casilla AGREGAR NUEVO SHOW: crea la fila en la Base con la persona como Responsable. */
function nuevoShow_(p) {
  const bs = base_().getSheetByName('Shows'), encB = encab_(bs);
  const c = nm => encB.indexOf(nm) + 1;
  const s = siguienteId_(bs, encB);
  if (s.fila > bs.getMaxRows()) bs.insertRowsAfter(bs.getMaxRows(), 20);
  ['% listo', 'Falta'].forEach(nm => {
    const cel = bs.getRange(s.fila, c(nm));
    if (!cel.getFormula() && s.fila - 1 > CFG.filaEncabezados) bs.getRange(s.fila - 1, c(nm)).copyTo(cel);
  });
  const ahora = new Date();
  bs.getRange(s.fila, c('ID')).setValue(s.id);
  bs.getRange(s.fila, c('Responsable')).setValue(p.nombre);
  bs.getRange(s.fila, c('Estado')).setValue('A confirmar');
  if (c('Tipo')) bs.getRange(s.fila, c('Tipo')).setValue('Producción'); // igual que en la app y al cargarlo a mano; el Tipo lo cambia solo Tano
  if (c(PAGO.col)) bs.getRange(s.fila, c(PAGO.col)).setValue('Pendiente');
  REQUISITOS.forEach(nm => bs.getRange(s.fila, c(nm)).setValue('No'));
  bs.getRange(s.fila, c('Creado')).setValue(ahora);
  bs.getRange(s.fila, c('Última modificación')).setValue(ahora);
  bs.getRange(s.fila, c('Notas')).setValue('Cargado por ' + p.nombre + ' desde su planilla.');
  return s;
}

/** onEdit de cada planilla personal (y de la pestaña de Tano, vía alEditarShows). */
function alEditarPersonal(e) {
  try { subirVer_('fin'); subirVer_('gst'); } catch (err) {} // la app vuelve a leer finalizados y gastos
  const shP = e.range.getSheet();
  if (shP.getName() === GIRA.hojaP) { alEditarGirasPersonal_(e); return; }
  if (shP.getName() === CONT.hojaP) { alEditarContactosPersonal_(e); return; }
  if (shP.getName().indexOf(RM.prefijo) === 0) { alEditarGastos_(e); return; }
  if ([PERS.hoja, PERS.hojaTano].indexOf(shP.getName()) < 0) return;
  const editado = e.source.getId();
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try {
    const ssB = base_();
    const yo = personas_(ssB).find(p => p.fileId === editado && p.hoja === shP.getName());
    if (!yo) return;

    // Botón AGREGAR NUEVO SHOW
    if (e.range.getRow() === PERS.filaBoton && e.range.getColumn() === PERS.colBoton && e.range.getNumRows() === 1 && e.range.getNumColumns() === 1) {
      if (e.range.getValue() === true) {
        e.range.setValue(false);
        const s = nuevoShow_(yo);
        SpreadsheetApp.flush();
        const d = datosBase_();
        sincronizarPersona_(d, yo);
        const encP = encab_(shP), f = filaDeId_(shP, encP, s.id);
        try { if (f) shP.setActiveRange(shP.getRange(f, encP.indexOf('Artista') + 1)); } catch (err) {}
        try { e.source.toast('Show ' + s.id + ' creado. Completá Artista, Fecha y Venue: la hoja de ruta y el staff se crean solos.', 'Corta', 8); } catch (err) {}
      }
      return;
    }
    if (e.range.getLastRow() <= CFG.filaEncabezados) return;

    const encP = encab_(shP);
    const r0 = Math.max(e.range.getRow(), CFG.filaEncabezados + 1), r1 = e.range.getLastRow();
    const c0 = e.range.getColumn(), c1 = e.range.getLastColumn(), nR = r1 - r0 + 1;
    const vals = shP.getRange(r0, c0, nR, c1 - c0 + 1).getValues();
    const ids = shP.getRange(r0, encP.indexOf('ID') + 1, nR, 1).getDisplayValues().map(x => x[0].trim());
    const bs = ssB.getSheetByName('Shows'), encB = encab_(bs);
    const nB = bs.getLastRow() - CFG.filaEncabezados; if (nB < 1) return;
    const idsB = bs.getRange(CFG.filaEncabezados + 1, encB.indexOf('ID') + 1, nB, 1).getDisplayValues().map(x => x[0].trim());
    const tocadas = [];
    let tocoPago = false;
    ids.forEach((id, k) => {
      const iB = id ? idsB.indexOf(id) : -1; if (iB < 0) return;
      const filaB = iB + CFG.filaEncabezados + 1;
      let cambio = false;
      for (let c = c0; c <= c1; c++) {
        const nm = encP[c - 1], cB = encB.indexOf(nm) + 1;
        const permitido = PERS.editables.indexOf(nm) >= 0 || esDetalle_(nm) || (nm === PAGO.col && yo.mail === OWNER);
        if (!permitido || !cB) continue;
        if (nm === PAGO.col) tocoPago = true;
        bs.getRange(filaB, cB).setValue(vals[k][c - c0]); cambio = true;
      }
      if (cambio) { bs.getRange(filaB, encB.indexOf('Última modificación') + 1).setValue(new Date()); tocadas.push({ id: id, filaB: filaB }); }
    });
    if (!tocadas.length) return;
    SpreadsheetApp.flush();

    // Tano marcó Pagado desde su pestaña: el show pasa a Shows terminados
    if (tocoPago && moverPagados_()) {
      SpreadsheetApp.flush();
      const d2 = datosBase_(), dt2 = datosTerminados_(ssB);
      personas_(ssB).forEach(p => { sincronizarPersona_(d2, p); try { terminadosPersona_(dt2, p); } catch (err) { console.error(err); } });
      return;
    }

    // Con Artista cargado y sin archivos: se crean la hoja de ruta y el staff (la liquidación la hace Tano)
    let creados = false;
    tocadas.forEach(t => {
      const art = bs.getRange(t.filaB, encB.indexOf('Artista') + 1).getDisplayValue().trim();
      const hdr = bs.getRange(t.filaB, encB.indexOf('Hoja de ruta') + 1), stf = bs.getRange(t.filaB, encB.indexOf('Staff y seguro') + 1);
      if (art && (celdaVacia_(hdr) || celdaVacia_(stf))) { const mal = asegurarArchivosFila_(bs, t.filaB); if (!mal) creados = true; else anotarProblema_(yo, { uid: 'arch-' + t.id + '-' + Date.now(), tipo: 'archivos', show: t.id }, { estado: 'error', msg: mal }); }
    });
    if (creados) SpreadsheetApp.flush();

    const d = datosBase_(), pers = personas_(ssB), eq = equipo_(ssB);
    tocadas.forEach(t => {
      const i = filaIdx_(d, t.id); if (i < 0) return;
      const asig = asignados_(d, i);
      pers.filter(p => p.fileId && asig.indexOf(p.nombre.toLowerCase()) >= 0)
        .forEach(p => actualizarFilaPersona_(d, i, p, p.fileId === editado && p.hoja === yo.hoja));
      compartirArchivosShow_(d, i, eq);
    });
    const tn = tanoNom_(pers), idxT = tocadas.map(t => filaIdx_(d, t.id)).filter(i => i >= 0);
    pers.forEach(p => { try { ordenarCarpeta_(d, p, tn, idxT); } catch (err) { console.error(err); } });
    calendarioFilas_(d, idxT, eq, tn);
    if (creados) { try { e.source.toast('Se crearon la hoja de ruta y el staff y seguro del show.', 'Corta', 6); } catch (err) {} }
  } finally { lock.releaseLock(); }
}

/** Sincronización completa: disparador cada 1 hora y menú. */
function sincronizarEquipo() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(60000)) return;
  try {
    carpetaTano_();
    if (!propsP_().getProperty('detallesOK')) { try { configurarDetalles(); SpreadsheetApp.flush(); } catch (err) { console.error(err); } }
    if (!propsP_().getProperty('girasV2OK')) { try { configurarGirasV2(); SpreadsheetApp.flush(); } catch (err) { console.error(err); } }
    if (!propsP_().getProperty('staffV3OK')) { try { configurarStaffV3(); SpreadsheetApp.flush(); } catch (err) { console.error(err); } }
    try { sincronizarStaff_(); SpreadsheetApp.flush(); } catch (err) { console.error('staff: ' + err); }
    try { moverPagados_(); SpreadsheetApp.flush(); } catch (err) { console.error(err); }
    try { if (repararArchivos_(base_())) SpreadsheetApp.flush(); } catch (err) { console.error('archivos: ' + err); }
    const d = datosBase_(), pers = personas_(d.ss), eq = equipo_(d.ss), staff = staffBase_(d.ss);
    const dt = datosTerminados_(d.ss);
    pers.forEach(p => { if (!p.fileId) return; sincronizarPersona_(d, p); if (p.fileId !== BASE_ID) { escribirStaff_(p, staff); try { terminadosPersona_(dt, p); } catch (err) { console.error(err); } } });
    for (let i = 0; i < d.vals.length; i++) {
      compartirArchivosShow_(d, i, eq);
      if (idFila_(d, i)) { try { sincronizarFila_(d.sh, i + CFG.filaEncabezados + 1); } catch (err) { console.error(err); } }
    }
    const tn = tanoNom_(pers);
    pers.forEach(p => { try { ordenarCarpeta_(d, p, tn); } catch (err) { console.error(err); } });
    calendarioFilas_(d, d.vals.map((_, i) => i), eq, tn);
    try { moverGirasPagadas_(); reflejarGiras_(null, null); } catch (err) { console.error(err); }
    try {
      const cs = d.ss.getSheetByName(CONT.hoja);
      if (cs && encab_(cs).indexOf(CONT.clave) < 0) configurarContactos(); // primera vez: arma todo
      else sincronizarContactos_(true, null);
    } catch (err) { console.error(err); }
    try { sincronizarRoadManagers_(); } catch (err) { console.error('road managers: ' + err); }
  } finally { lock.releaseLock(); }
}

function sincronizarEquipoMenu() {
  sincronizarEquipo();
  SpreadsheetApp.getUi().alert('Planillas del equipo actualizadas.');
}

function carpetaPersonas_() {
  const padre = DriveApp.getFileById(BASE_ID).getParents().next();
  const it = padre.getFoldersByName(PERS.carpeta);
  return it.hasNext() ? it.next() : padre.createFolder(PERS.carpeta);
}

/** Arma fila 1 (título) y fila 2 (casilla AGREGAR NUEVO SHOW + instrucciones) de una hoja personal. */
function cabeceraPersonal_(sh, titulo) {
  sh.getRange(1, 1).setValue(titulo);
  const r2 = sh.getRange(PERS.filaBoton, 1, 1, sh.getMaxColumns());
  r2.clearContent().clearDataValidations();
  const box = sh.getRange(PERS.filaBoton, PERS.colBoton);
  box.insertCheckboxes().setValue(false).setHorizontalAlignment('center').setBackground('#FFE3D6');
  sh.getRange(PERS.filaBoton, PERS.colBoton + 1, 1, 2).merge().setValue('← AGREGAR NUEVO SHOW')
    .setFontWeight('bold').setFontColor(CFG.naranja).setBackground('#FFE3D6').setWrap(false);
  sh.getRange(PERS.filaBoton, PERS.colBoton + 3).setValue('Tildá la casilla para sumar un show. Completá requisitos (Sí / Resuelto / No / N/A), Fecha, Venue, Estado y Notas: se guarda solo en la Base. ID, Tipo y Responsables los asigna Tano.')
    .setFontStyle('italic').setFontColor('#777777').setWrap(false);
}

function plantillaPersonal_(ss, carpeta) {
  const props = propsP_(), previo = props.getProperty('persTpl');
  if (previo) { try { if (!DriveApp.getFileById(previo).isTrashed()) return previo; } catch (e) {} }
  const tpl = SpreadsheetApp.create(PERS.plantilla);
  tpl.setSpreadsheetLocale(ss.getSpreadsheetLocale());
  tpl.setSpreadsheetTimeZone(ss.getSpreadsheetTimeZone());
  DriveApp.getFileById(tpl.getId()).moveTo(carpeta);
  const sh = ss.getSheetByName('Shows').copyTo(tpl).setName(PERS.hoja);
  tpl.getSheets().forEach(s => { if (s.getSheetId() !== sh.getSheetId()) tpl.deleteSheet(s); });
  sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(x => x.remove());
  const nF = sh.getMaxRows() - CFG.filaEncabezados;
  sh.getRange(CFG.filaEncabezados + 1, 1, nF, sh.getMaxColumns()).clearContent();
  const enc = encab_(sh);
  PERS.quitar.map(nm => enc.indexOf(nm) + 1).filter(c => c > 0).sort((a, b) => b - a).forEach(c => sh.deleteColumn(c));
  const enc2 = encab_(sh);
  ['Responsable', '2° responsable', 'Tipo'].forEach(nm => { const c = enc2.indexOf(nm) + 1; if (c) sh.getRange(CFG.filaEncabezados + 1, c, nF, 1).clearDataValidations(); });
  cabeceraPersonal_(sh, 'CORTA PRODUCCIONES · MIS SHOWS');
  const st = tpl.insertSheet(PERS.hojaStaff);
  st.getRange(1, 1, 1, 8).setValues(ss.getSheetByName('Base de staff').getRange(1, 1, 1, 8).getDisplayValues()).setFontWeight('bold');
  st.setFrozenRows(1);
  st.getRange('B:B').setNumberFormat('@');
  props.setProperty('persTpl', tpl.getId());
  return tpl.getId();
}

function protegerPersonal_(id, p) {
  const ss = SpreadsheetApp.openById(id);
  const sh = ss.getSheetByName(PERS.hoja);
  sh.getRange(1, 1).setValue('CORTA PRODUCCIONES · SHOWS DE ' + p.nombre.toUpperCase());
  sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(x => x.remove());
  sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(x => x.remove());
  const enc = encab_(sh), nF = sh.getMaxRows() - CFG.filaEncabezados;
  const libres = PERS.editables.concat(enc.filter(esDetalle_)).map(nm => enc.indexOf(nm) + 1).filter(c => c > 0)
    .map(c => sh.getRange(CFG.filaEncabezados + 1, c, nF, 1));
  libres.push(sh.getRange(PERS.filaBoton, PERS.colBoton));
  const pr = sh.protect().setDescription('Lo carga Tano en la Base').setUnprotectedRanges(libres);
  pr.removeEditors(pr.getEditors()); pr.addEditors(OWNERS);
  if (pr.canDomainEdit()) pr.setDomainEdit(false);
  const st = ss.getSheetByName(PERS.hojaStaff);
  st.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(x => x.remove());
  const ps = st.protect().setDescription('Se carga desde la Base de staff');
  ps.removeEditors(ps.getEditors()); ps.addEditors(OWNERS);
  if (ps.canDomainEdit()) ps.setDomainEdit(false);
}

/** Pestaña "Mis shows (Tano)" dentro de la Base. */
function hojaTano_(ss, tplId) {
  let sh = ss.getSheetByName(PERS.hojaTano);
  if (sh) return sh;
  sh = SpreadsheetApp.openById(tplId).getSheetByName(PERS.hoja).copyTo(ss).setName(PERS.hojaTano);
  ss.setActiveSheet(sh); ss.moveActiveSheet(2);
  cabeceraPersonal_(sh, 'CORTA PRODUCCIONES · MIS SHOWS (TANO)');
  return sh;
}

function instalarTriggers_(ss, eq) {
  const ex = ScriptApp.getProjectTriggers();
  const ids = eq.map(p => p.fileId).filter(Boolean);
  ex.forEach(t => { if (t.getHandlerFunction() === 'alEditarPersonal' && ids.indexOf(t.getTriggerSourceId()) < 0) ScriptApp.deleteTrigger(t); });
  const ya = ex.filter(t => t.getHandlerFunction() === 'alEditarPersonal').map(t => t.getTriggerSourceId());
  ids.forEach(id => { if (ya.indexOf(id) < 0) ScriptApp.newTrigger('alEditarPersonal').forSpreadsheet(id).onEdit().create(); });
  const tiene = h => ex.some(t => t.getHandlerFunction() === h);
  if (!tiene('sincronizarEquipo')) ScriptApp.newTrigger('sincronizarEquipo').timeBased().everyHours(1).create();
  if (!tiene('alEditarShows')) ScriptApp.newTrigger('alEditarShows').forSpreadsheet(ss).onEdit().create();
  if (!tiene('actualizarResumen')) ScriptApp.newTrigger('actualizarResumen').timeBased().everyDays(1).atHour(7).create();
  if (!tiene('enviarRecordatorios')) ScriptApp.newTrigger('enviarRecordatorios').timeBased().everyDays(1).atHour(HORA_RECORDATORIO).create();
}

/** Crea / actualiza todo: carpetas por persona, planillas, pestaña de Tano, disparadores y sincroniza. Sin UI. */
function configurarEquipo_() {
  const ss = base_();
  const eqSh = ss.getSheetByName('Equipo');
  if (eqSh.getMaxColumns() < 5) eqSh.insertColumnsAfter(eqSh.getMaxColumns(), 5 - eqSh.getMaxColumns());
  eqSh.getRange('E1').setValue('Archivo de shows').setFontWeight('bold');
  const raiz = carpetaPersonas_();
  const tplId = plantillaPersonal_(ss, raiz);
  hojaTano_(ss, tplId);
  const props = propsP_(), nuevos = [];
  equipo_(ss).forEach(p => {
    // carpeta propia, compartida con ella
    let carpeta = null;
    if (p.carpetaId) { try { carpeta = DriveApp.getFolderById(p.carpetaId); if (carpeta.isTrashed()) carpeta = null; } catch (e) { carpeta = null; } }
    if (!carpeta) { carpeta = raiz.createFolder(p.nombre); props.setProperty('carpeta_' + p.mail, carpeta.getId()); }
    try { carpeta.addEditor(p.mail); } catch (e) {}
    // planilla
    let id = p.fileId;
    if (id) { try { if (DriveApp.getFileById(id).isTrashed()) id = null; } catch (e) { id = null; } }
    if (!id) {
      const f = DriveApp.getFileById(tplId).makeCopy('Corta – Shows de ' + p.nombre, carpeta);
      id = f.getId();
      try { f.addEditor(p.mail); } catch (e) {}
      linkCelda_(eqSh.getRange(p.fila, 5), f.getUrl());
      nuevos.push(p.nombre);
    } else {
      const f = DriveApp.getFileById(id);
      linkCelda_(eqSh.getRange(p.fila, 5), f.getUrl());
      if (!f.getParents().hasNext() || f.getParents().next().getId() !== carpeta.getId()) f.moveTo(carpeta);
    }
    protegerPersonal_(id, p);
    try {
      const g = ss.getSheetByName(GIRA.hoja);
      const pss = SpreadsheetApp.openById(id);
      if (g) { crearGirasPersonal_(pss, g, p.nombre); protegerGirasPersonal_(pss); }
      if (ss.getSheetByName(CONT.hoja)) { crearContactosPersonal_(pss, p.nombre); protegerContactosPersonal_(pss); }
    } catch (err) { console.error(err); }
  });
  SpreadsheetApp.flush();
  // fuerza permisos y accesos directos por archivo
  props.getKeys().filter(k => k.indexOf('acc_') === 0).forEach(k => props.deleteProperty(k));
  instalarTriggers_(ss, equipo_(ss));
  sincronizarEquipo();
  return nuevos;
}

/** Menú. */
function configurarArchivosEquipo() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo hace solo Tano.'); return; }
  const nuevos = configurarEquipo_();
  ui.alert('Planillas del equipo', (nuevos.length ? 'Creadas: ' + nuevos.join(', ') + '.\n' : 'No faltaba ninguna.\n') +
    'Cada una tiene su carpeta en "Shows por persona". Los links quedaron en la pestaña Equipo (columna E).', ui.ButtonSet.OK);
}

/** Saca al equipo de la Base y de las carpetas Hojas de ruta y Staff (siguen con su carpeta, su planilla y los archivos de sus shows). Sin UI. */
function cerrarAcceso_() {
  const ss = base_(), eq = equipo_(ss);
  if (eq.some(p => !p.fileId || !p.carpetaId)) throw new Error('Primero hay que crear las planillas del equipo.');
  const props = propsP_();
  props.getKeys().filter(k => k.indexOf('acc_') === 0).forEach(k => props.deleteProperty(k));
  sincronizarEquipo();
  const mails = eq.map(p => p.mail);
  [DriveApp.getFileById(BASE_ID), DriveApp.getFolderById(CFG.carpetaHojas), DriveApp.getFolderById(CFG.carpetaStaff)].forEach(f => {
    mails.forEach(m => { try { f.removeEditor(m); } catch (e) {} try { f.removeViewer(m); } catch (e) {} });
  });
  return eq.map(p => p.nombre);
}

/** Menú. */
function cerrarAccesoEquipo() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo hace solo Tano.'); return; }
  const eq = equipo_(SpreadsheetApp.getActive());
  const r = ui.alert('Cerrar acceso', 'Saca a ' + eq.map(p => p.nombre).join(', ') + ' de la Base y de las carpetas Hojas de ruta y Staff y seguros.\n' +
    'Cada una sigue con su carpeta, su planilla y los archivos de sus shows. ¿Seguimos?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  try { cerrarAcceso_(); } catch (err) { ui.alert(err.message); return; }
  ui.alert('Listo', 'El equipo ya no ve la Base ni las carpetas completas. Cada una entra por su carpeta.', ui.ButtonSet.OK);
}
