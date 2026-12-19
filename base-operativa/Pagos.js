/** Estado de pago y "Shows terminados".
 *  - Columna "Estado de pago" (Datos enviados / Pendiente / Pagado), default Pendiente. Solo la edita Tano.
 *  - Pagado = se le pagó a Corta y a todos: el show sale de Shows y pasa a "Shows terminados"
 *    (en la Base y en la planilla de cada persona). Sigue contando para resumen, ID siguiente y carpetas.
 */
const PAGO = { col: 'Estado de pago', opciones: ['Datos enviados', 'Pendiente', 'Pagado'], hoja: 'Shows terminados' };

function hojaTerminados_(ss, modelo) {
  let t = ss.getSheetByName(PAGO.hoja);
  if (t) return t;
  t = ss.insertSheet(PAGO.hoja, ss.getSheets().indexOf(modelo) + 1);
  const nCols = modelo.getMaxColumns();
  if (t.getMaxColumns() < nCols) t.insertColumnsAfter(t.getMaxColumns(), nCols - t.getMaxColumns());
  modelo.getRange(1, 1, CFG.filaEncabezados, nCols).copyTo(t.getRange(1, 1), { contentsOnly: false });
  for (let c = 1; c <= nCols; c++) t.setColumnWidth(c, modelo.getColumnWidth(c));
  t.setFrozenRows(CFG.filaEncabezados);
  t.setFrozenColumns(modelo.getFrozenColumns());
  t.setHiddenGridlines(true);
  t.getRange(1, 1).setValue('SHOWS TERMINADOS (pagados a Corta y a todos)');
  t.getRange(2, 1, 1, nCols).clearContent().clearDataValidations();
  t.getRange(2, 1).setValue('Pasan acá solos cuando Tano marca Estado de pago = Pagado. Para volver un show a Shows, cambiá su Estado de pago acá.');
  return t;
}

/** Inserta la columna Estado de pago a la derecha de Estado si no existe. Devuelve su número. */
function asegurarColumnaPago_(sh) {
  const enc = encab_(sh);
  let c = enc.indexOf(PAGO.col) + 1;
  if (c) return c;
  const cEst = enc.indexOf('Estado') + 1;
  sh.insertColumnAfter(cEst);
  c = cEst + 1;
  sh.getRange(CFG.filaEncabezados, cEst).copyTo(sh.getRange(CFG.filaEncabezados, c), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(CFG.filaEncabezados, c).setValue(PAGO.col);
  return c;
}

function reglasPago_(sh, c) {
  const n = sh.getMaxRows() - CFG.filaEncabezados;
  const r = sh.getRange(CFG.filaEncabezados + 1, c, n, 1);
  r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PAGO.opciones, true).setAllowInvalid(false).build());
  const reglas = sh.getConditionalFormatRules().filter(x => !(x.getRanges().some(g => g.getColumn() === c && g.getNumColumns() === 1)));
  reglas.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Pagado').setBackground('#D6F5DD').setFontColor('#1E7A34').setBold(true).setRanges([r]).build());
  reglas.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Datos enviados').setBackground('#DCE9FF').setFontColor('#1F4FA2').setBold(true).setRanges([r]).build());
  reglas.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Pendiente').setFontColor('#777777').setRanges([r]).build());
  sh.setConditionalFormatRules(reglas);
}

/** Correr una vez desde el editor: arma columna, validación, protección, pestañas de terminados y default Pendiente. */
function configurarPagos() {
  const ss = base_(), sh = ss.getSheetByName('Shows');
  const c = asegurarColumnaPago_(sh);
  reglasPago_(sh, c);
  const p = sh.getRange(CFG.filaEncabezados + 1, c, sh.getMaxRows() - CFG.filaEncabezados, 1).protect().setDescription(PAGO.col + ' (solo Tano)');
  p.removeEditors(p.getEditors()); p.addEditors(OWNERS);
  // default Pendiente en los shows cargados
  const n = sh.getLastRow() - CFG.filaEncabezados;
  if (n > 0) {
    const ids = sh.getRange(CFG.filaEncabezados + 1, encab_(sh).indexOf('ID') + 1, n, 1).getDisplayValues();
    const pag = sh.getRange(CFG.filaEncabezados + 1, c, n, 1);
    const v = pag.getValues().map((x, k) => [ids[k][0].trim() && !x[0] ? 'Pendiente' : x[0]]);
    pag.setValues(v);
  }
  const tb = hojaTerminados_(ss, sh);
  const pt = tb.protect().setDescription('Shows terminados (solo Tano)'); pt.removeEditors(pt.getEditors()); pt.addEditors(OWNERS);
  reglasPago_(tb, encab_(tb).indexOf(PAGO.col) + 1);

  // planillas personales, plantilla y pestaña de Tano
  const destinos = [];
  personas_(ss).forEach(p2 => { if (p2.fileId) destinos.push({ ss: SpreadsheetApp.openById(p2.fileId), hoja: p2.hoja, equipo: p2.fileId !== BASE_ID }); });
  const tpl = propsP_().getProperty('persTpl'); if (tpl) destinos.push({ ss: SpreadsheetApp.openById(tpl), hoja: PERS.hoja, equipo: true });
  destinos.forEach(dd => {
    const ms = dd.ss.getSheetByName(dd.hoja); if (!ms) return;
    const cc = asegurarColumnaPago_(ms);
    reglasPago_(ms, cc);
    if (dd.equipo) {
      const t = hojaTerminados_(dd.ss, ms);
      const pp = t.protect().setDescription('Se carga desde la Base'); pp.removeEditors(pp.getEditors()); pp.addEditors(OWNERS);
      if (pp.canDomainEdit()) pp.setDomainEdit(false);
    }
  });
  SpreadsheetApp.flush();
  moverPagados_();
  sincronizarEquipo();
  console.log('Estado de pago configurado. Columna ' + c + ' en Shows.');
}

/** IDs de Shows terminados (para no repetir IDs ni borrar carpetas). */
function idsTerminados_(ss) {
  const t = ss.getSheetByName(PAGO.hoja); if (!t) return [];
  const n = t.getLastRow() - CFG.filaEncabezados; if (n < 1) return [];
  return t.getRange(CFG.filaEncabezados + 1, encab_(t).indexOf('ID') + 1, n, 1).getDisplayValues().map(x => x[0].trim()).filter(Boolean);
}

/** Mueve a "Shows terminados" las filas en Pagado (y vuelve a Shows las que dejaron de estar en Pagado). Devuelve cantidad movida. */
function moverPagados_() {
  const ss = base_(), sh = ss.getSheetByName('Shows'), t = ss.getSheetByName(PAGO.hoja);
  if (!t) return 0;
  let movidos = 0;
  const mover = (desde, hacia, condicion) => {
    const enc = encab_(desde), cP = enc.indexOf(PAGO.col) + 1, cId = enc.indexOf('ID') + 1;
    if (!cP) return;
    const n = desde.getLastRow() - CFG.filaEncabezados; if (n < 1) return;
    const v = desde.getRange(CFG.filaEncabezados + 1, 1, n, desde.getLastColumn()).getDisplayValues();
    for (let k = n - 1; k >= 0; k--) {
      if (!v[k][cId - 1].trim() || !condicion(v[k][cP - 1].trim())) continue;
      const fila = CFG.filaEncabezados + 1 + k;
      // primera fila libre del destino (por ID)
      const nh = Math.max(0, hacia.getLastRow() - CFG.filaEncabezados);
      const idsH = nh ? hacia.getRange(CFG.filaEncabezados + 1, cId, nh, 1).getDisplayValues().map(x => x[0].trim()) : [];
      let ult = -1; idsH.forEach((id, j) => { if (id) ult = j; });
      // ubicarlo en orden por número de ID
      const num = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0, miNum = num(v[k][cId - 1]);
      const sig = idsH.findIndex(id => id && num(id) > miNum);
      let dest;
      if (sig >= 0) { dest = CFG.filaEncabezados + 1 + sig; hacia.insertRowBefore(dest); }
      else dest = CFG.filaEncabezados + 2 + ult;
      if (dest > hacia.getMaxRows()) hacia.insertRowsAfter(hacia.getMaxRows(), 10);
      desde.getRange(fila, 1, 1, desde.getLastColumn()).copyTo(hacia.getRange(dest, 1));
      desde.deleteRow(fila);
      desde.insertRowsAfter(desde.getMaxRows(), 1);
      movidos++;
    }
  };
  mover(sh, t, x => x === 'Pagado');
  mover(t, sh, x => x !== 'Pagado');
  if (movidos) {
    // fórmulas de % listo y Falta en las filas nuevas del final de Shows
    const enc = encab_(sh);
    ['% listo', 'Falta'].forEach(nm => {
      const c = enc.indexOf(nm) + 1; if (!c) return;
      const n = sh.getMaxRows() - CFG.filaEncabezados;
      const f = sh.getRange(CFG.filaEncabezados + 1, c, n, 1).getFormulas();
      const base = f.findIndex(x => x[0]);
      if (base < 0) return;
      for (let k = 0; k < n; k++) if (!f[k][0]) sh.getRange(CFG.filaEncabezados + 1 + base, c).copyTo(sh.getRange(CFG.filaEncabezados + 1 + k, c));
    });
  }
  return movidos;
}

/** Filas terminadas con el mismo formato que datosBase_ (para resumen y planillas). */
function datosTerminados_(ss) {
  const sh = ss.getSheetByName(PAGO.hoja);
  if (!sh) return null;
  const enc = encab_(sh);
  const n = Math.max(0, sh.getLastRow() - CFG.filaEncabezados);
  const r = n ? sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length) : null;
  const vals = r ? r.getValues() : [], disp = r ? r.getDisplayValues() : [];
  const rich = r ? r.getRichTextValues() : [], forms = r ? r.getFormulas() : [];
  const urls = vals.map((_, i) => { const o = {}; PERS.links.concat(['Contabilidad']).forEach(nm => { const c = enc.indexOf(nm); if (c >= 0) o[nm] = urlCelda_(rich[i][c], forms[i][c]); }); return o; });
  return { ss: ss, sh: sh, enc: enc, vals: vals, disp: disp, urls: urls };
}

/** Escribe en la pestaña "Shows terminados" de la planilla personal los terminados de esa persona. */
function terminadosPersona_(dt, p) {
  if (!dt || !p.fileId || p.fileId === BASE_ID) return;
  const t = SpreadsheetApp.openById(p.fileId).getSheetByName(PAGO.hoja); if (!t) return;
  const encP = encab_(t), nom = p.nombre.toLowerCase(), filas = [];
  dt.vals.forEach((_, i) => { if (idFila_(dt, i) && asignados_(dt, i).indexOf(nom) >= 0) filas.push(filaPara_(dt, i, encP)); });
  const ini = CFG.filaEncabezados + 1;
  t.getRange(ini, 1, t.getMaxRows() - CFG.filaEncabezados, encP.length).clearContent();
  if (filas.length) {
    if (t.getMaxRows() < ini + filas.length) t.insertRowsAfter(t.getMaxRows(), ini + filas.length - t.getMaxRows());
    t.getRange(ini, 1, filas.length, encP.length).setValues(filas);
  }
}
