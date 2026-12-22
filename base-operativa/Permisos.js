/** Acceso a la liquidación según Responsable y Tipo.
 *  - Producción / Booking: el responsable (del equipo) puede editar la liquidación del show.
 *  - Management: la liquidación queda solo para Tano.
 *  - Solo Tano puede cambiar la columna Responsable.
 */
const OWNER = 'ignacio@cortaproducciones.ar';
// Cuentas de Tano: acceso total. La segunda (su Gmail personal) va en códigos de letras para que no figure escrita en el repo,
// que es público (no es un secreto: está en commits viejos). Se usa como dirección real: editor de las pestañas protegidas.
const OWNERS = [OWNER, String.fromCharCode(105, 116, 97, 110, 111, 105, 114, 97, 55, 50, 64, 103, 109, 97, 105, 108, 46, 99, 111, 109)];
function esOwner_(m) { return OWNERS.indexOf(String(m || '').trim().toLowerCase()) >= 0; }

function activarPermisosContabilidad() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActive();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo activa solo Tano.'); return; }
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'alEditarShows') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('alEditarShows').forSpreadsheet(ss).onEdit().create();

  const sh = ss.getSheetByName('Shows');
  const col = colShows_(sh);
  ['Responsable', '2° responsable', 'Tipo', 'Creado', 'Última modificación'].forEach(nombre => {
    const desc = nombre + ' (solo Tano)';
    sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => { if (p.getDescription() === desc) p.remove(); });
    const p = sh.getRange(CFG.filaEncabezados + 1, col(nombre), sh.getMaxRows() - CFG.filaEncabezados, 1).protect().setDescription(desc);
    p.removeEditors(p.getEditors()); p.addEditors(OWNERS);
    if (p.canDomainEdit()) p.setDomainEdit(false);
  });

  let n = 0;
  for (let f = CFG.filaEncabezados + 1; f <= sh.getLastRow(); f++) { if (sincronizarFila_(sh, f)) n++; }
  ui.alert('Listo', 'Permisos automáticos activados. Liquidaciones revisadas: ' + n + '.', ui.ButtonSet.OK);
}

function colShows_(sh) {
  const enc = sh.getRange(CFG.filaEncabezados, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  return n => { const i = enc.indexOf(n); if (i < 0) throw new Error('No encuentro la columna "' + n + '"'); return i + 1; };
}

function mailsEquipo_() {
  const eq = SpreadsheetApp.getActive().getSheetByName('Equipo');
  const m = {};
  eq.getRange(2, 1, eq.getLastRow() - 1, 3).getDisplayValues().forEach(r => { if (r[0] && r[2]) m[r[0].trim().toLowerCase()] = r[2].trim().toLowerCase(); });
  return m;
}

function idDeLink_(celda) {
  let url = '';
  const rt = celda.getRichTextValue(); if (rt) url = rt.getLinkUrl() || '';
  if (!url && rt) rt.getRuns().forEach(r => { if (!url && r.getLinkUrl()) url = r.getLinkUrl(); });
  if (!url) { const fo = celda.getFormula(); const mm = /https?:\/\/[^"]+/.exec(fo); if (mm) url = mm[0]; }
  const m = /\/d\/([a-zA-Z0-9_-]+)/.exec(url);
  return m ? m[1] : null;
}

/** Devuelve true si la fila tiene liquidación. */
function sincronizarFila_(sh, fila) {
  const col = colShows_(sh);
  const fileId = idDeLink_(sh.getRange(fila, col('Contabilidad')));
  if (!fileId) return false;
  // Regla: la liquidación es privada (solo Tano) si el show es de Management o si Tano es el Responsable.
  // En Producción y Booking con Responsable del equipo, la ven el Responsable y el 2° responsable.
  const tipo = encab_(sh).indexOf('Tipo') >= 0 ? sh.getRange(fila, col('Tipo')).getDisplayValue().trim() : ''; // en Giras no hay Tipo: liquidación privada
  const resp = sh.getRange(fila, col('Responsable')).getDisplayValue().trim().toLowerCase();
  const seg = sh.getRange(fila, col('2° responsable')).getDisplayValue().trim().toLowerCase();
  const eq = equipo_(base_());
  const porNombre = {}; eq.forEach(p => porNombre[p.nombre.toLowerCase()] = p);
  // artista con road manager (p. ej. La Grecia): la liquidación es solo de Tano
  const art = encab_(sh).indexOf('Artista') >= 0 ? sh.getRange(fila, col('Artista')).getDisplayValue().trim() : '';
  const privado = ['Producción', 'Booking'].indexOf(tipo) < 0 || !porNombre[resp] || !!rmDe_(art);
  const desean = privado ? [] : [resp, seg].map(n => porNombre[n]).filter(Boolean)
    .filter((p, k, a) => a.findIndex(x => x.mail === p.mail) === k);
  const mailsDesean = desean.map(p => p.mail);

  const props = PropertiesService.getScriptProperties();
  const clave = 'conta_' + fileId;
  const previo = (props.getProperty(clave) || PropertiesService.getDocumentProperties().getProperty(clave) || '').split(',').filter(Boolean);
  const carpeta = {}; eq.forEach(p => carpeta[p.mail] = p.carpetaId);
  const file = DriveApp.getFileById(fileId);
  previo.filter(m => mailsDesean.indexOf(m) < 0).forEach(m => { try { file.removeEditor(m); } catch (e) {} });
  mailsDesean.forEach(m => { if (previo.indexOf(m) < 0) { try { file.addEditor(m); } catch (e) {} } });
  // los accesos directos van en la subcarpeta del show (ordenarCarpeta_)
  // En Producción, la liquidación muestra quién es la Responsable para repartir 30% Corta / resto para ella
  // y el 2° responsable (cobra un fijo cuando Tano es el Responsable)
  try {
    const ls = SpreadsheetApp.openById(fileId).getSheetByName('Liquidación');
    const v = ls ? ls.getRange(1, 7, 40, 2).getDisplayValues() : [];
    const poner = (etiqueta, valor) => {
      const k = v.findIndex(r => r[0].trim() === etiqueta);
      if (k >= 0 && v[k][1].trim() !== valor) ls.getRange(k + 1, 8).setNumberFormat('@').setValue(valor);
    };
    if (tipo === 'Producción') poner('Responsable del show', sh.getRange(fila, col('Responsable')).getDisplayValue().trim() || 'Tano');
    poner('2° responsable', sh.getRange(fila, col('2° responsable')).getDisplayValue().trim());
  } catch (e) { console.error(e); }
  if (mailsDesean.length) props.setProperty(clave, mailsDesean.join(',')); else props.deleteProperty(clave);
  try { PropertiesService.getDocumentProperties().deleteProperty(clave); } catch (e) {}
  return true;
}

function alEditarShows(e) {
  try { subirVer_('fin'); subirVer_('base'); } catch (err) {} // la app vuelve a leer los finalizados y lo crudo de la Base (Fase 1)
  const sh = e.range.getSheet();
  if (sh.getName() === PERS.hojaTano) { alEditarPersonal(e); return; }
  if (sh.getName() === GIRA.hoja) { alEditarGirasBase_(e); return; }
  if (sh.getName() === GIRA.hojaTerm) { alEditarGirasTerm_(e); return; }
  if (sh.getName() === CONT.hoja) { alEditarContactosBase_(e); return; }
  // Cambiar las partes iguales de un artista en Listas actualiza las liquidaciones de sus giras
  if (sh.getName() === LISTAS.hoja) {
    if (e.range.getColumn() > 2 || e.range.getLastColumn() < 2) return;
    const lock = lockEspera_(e.source); if (!lock) return;
    try {
      const g = sh.getParent().getSheetByName(GIRA.hoja);
      if (g) Object.keys(bloquesSh_(g)).forEach(gid => { try { asegurarLiqGira_(g, gid); } catch (err) { console.error(err); } });
      try { e.source.toast('Liquidaciones de giras actualizadas.', 'Corta', 5); } catch (err) {}
    } finally { lock.releaseLock(); }
    return;
  }
  // Cambiar el Estado de pago en Shows terminados (sacar de Pagado) devuelve el show a Shows
  if (sh.getName() === PAGO.hoja) {
    let n = 0; try { n = moverPagados_(); } catch (err) { console.error(err); }
    if (n) { try { reflejarEnPersonas_([], true); } catch (err) { console.error(err); } }
    return;
  }
  if (sh.getName() !== 'Shows' || e.range.getRow() <= CFG.filaEncabezados) return;
  const col = colShows_(sh);
  const c0 = e.range.getColumn(), c1 = c0 + e.range.getNumColumns() - 1;
  const toca = nombres => nombres.some(n => { const c = col(n); return c >= c0 && c <= c1; });
  const filas = []; for (let f = e.range.getRow(); f < e.range.getRow() + e.range.getNumRows(); f++) filas.push(f);
  try { marcarFechas_(sh, filas, c0, c1); } catch (err) {}
  // Show nuevo cargado sin Tipo: queda como Producción (el Tipo solo lo cambia Tano)
  if (toca(['ID', 'Fecha', 'Artista', 'Evento / Venue', 'Ciudad'])) {
    filas.forEach(f => {
      const cTipo = sh.getRange(f, col('Tipo'));
      if (sh.getRange(f, col('ID')).getDisplayValue().trim() && !cTipo.getDisplayValue().trim()) cTipo.setValue('Producción');
    });
  }
  // Show nuevo cargado a mano: Estado de pago arranca en Pendiente
  if (toca(['ID']) && encab_(sh).indexOf(PAGO.col) >= 0) {
    filas.forEach(f => {
      const cP = sh.getRange(f, col(PAGO.col));
      if (sh.getRange(f, col('ID')).getDisplayValue().trim() && !cP.getDisplayValue().trim()) cP.setValue('Pendiente');
    });
  }
  // Pagado: el show pasa a Shows terminados
  if (encab_(sh).indexOf(PAGO.col) >= 0 && toca([PAGO.col])) {
    let n = 0; try { n = moverPagados_(); } catch (err) { console.error(err); }
    if (n) { try { reflejarEnPersonas_([], true); } catch (err) { console.error(err); } return; }
  }
  if (toca(['Responsable', '2° responsable', 'Tipo', 'Contabilidad'])) filas.forEach(f => { try { sincronizarFila_(sh, f); } catch (err) { console.error(err); } });
  try { reflejarEnPersonas_(filas, toca(PERS.asignacion)); } catch (err) { console.error(err); }
}
