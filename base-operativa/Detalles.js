/** Columnas de detalle: a la derecha de cada requisito, una columna "Detalle X" (texto libre: quién, cómo, cuándo).
 *  - Cada una está agrupada con su propio botón +/- arriba del encabezado: arranca cerrada y se abre cuando querés ver el detalle.
 *  - Están en Shows, Giras, terminados, la pestaña de Tano, las planillas del equipo y la plantilla.
 *  - El equipo las edita desde su planilla y se guardan en la Base, igual que los requisitos.
 */
const DET_PREFIJO = 'Detalle ';
function esDetalle_(nm) { return String(nm || '').indexOf(DET_PREFIJO) === 0; }
function nombreDetalle_(r) { return DET_PREFIJO + (ETIQ_REQ[r] || r); }

/** Inserta las columnas de detalle que falten en una hoja. Devuelve cuántas agregó. */
function insertarDetalles_(sh) {
  if (!sh) return 0;
  let enc = encab_(sh);
  const req = enc.indexOf('Comidas') >= 0 ? GIRA.req : REQUISITOS;
  let n = 0;
  try { sh.setColumnGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); } catch (e) {}
  req.slice().reverse().forEach(r => {
    enc = encab_(sh);
    const c = enc.indexOf(r) + 1; if (!c) return;
    if (enc[c] === nombreDetalle_(r)) return; // ya existe
    sh.insertColumnAfter(c);
    const d = c + 1, nF = sh.getMaxRows() - CFG.filaEncabezados;
    sh.getRange(CFG.filaEncabezados, c).copyTo(sh.getRange(CFG.filaEncabezados, d), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(CFG.filaEncabezados, d).setValue(nombreDetalle_(r));
    sh.getRange(CFG.filaEncabezados + 1, d, nF, 1).clearDataValidations().clearContent()
      .setWrap(true).setHorizontalAlignment('left').setFontWeight('normal').setFontColor('#333333');
    sh.setColumnWidth(d, 200);
    try {
      sh.getRange(1, d, sh.getMaxRows(), 1).shiftColumnGroupDepth(1);
      const g = sh.getColumnGroup(d, 1); if (g) g.collapse();
    } catch (e) { console.error(sh.getName() + ' ' + r + ': ' + e); }
    n++;
  });
  return n;
}

/** Arma todo (una vez). Lo llama la sincronización si todavía no se hizo. */
function configurarDetalles() {
  const ss = base_();
  ['Shows', PAGO.hoja, GIRA.hoja, GIRA.hojaTerm, PERS.hojaTano].forEach(nm => {
    try { insertarDetalles_(ss.getSheetByName(nm)); } catch (e) { console.error(nm + ': ' + e); }
  });
  SpreadsheetApp.flush();
  ['Shows', PAGO.hoja].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (sh) formulasReq_(sh, REQUISITOS, CFG.filaEncabezados + 1, sh.getMaxRows() - CFG.filaEncabezados);
  });
  [GIRA.hoja, GIRA.hojaTerm].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const bl = bloquesSh_(sh);
    Object.keys(bl).forEach(g => bl[g].shows.forEach(f => formulasReq_(sh, GIRA.req, f, 1)));
  });
  const archivos = [];
  equipo_(ss).forEach(p => { if (p.fileId) archivos.push({ id: p.fileId, p: p }); });
  const tpl = propsP_().getProperty('persTpl'); if (tpl) archivos.push({ id: tpl, p: null });
  archivos.forEach(x => {
    try {
      const pss = SpreadsheetApp.openById(x.id);
      [PERS.hoja, PAGO.hoja, GIRA.hojaP, GIRA.hojaTerm].forEach(nm => insertarDetalles_(pss.getSheetByName(nm)));
      if (x.p) { protegerPersonal_(x.id, x.p); protegerGirasPersonal_(pss); }
    } catch (e) { console.error(x.id + ': ' + e); }
  });
  propsP_().setProperty('detallesOK', '1');
  console.log('Columnas de detalle configuradas.');
}
