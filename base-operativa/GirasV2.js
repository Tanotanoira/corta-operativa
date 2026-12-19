/** Giras v2 (12/12/2026)
 *  - Pestaña "Listas" (artistas) y Artista con desplegable en Giras: uno solo por gira, los shows lo heredan.
 *  - Columna Formato (Show propio / Festival) y requisito Fotógrafo (+ Detalle Fotógrafo) en Shows, Giras y planillas.
 *  - En Giras, Tipo pasa a ser Arreglo (texto con el trato).
 *  - "+ show": fecha por defecto = día siguiente a la última fecha de la gira. Los shows de cada gira se ordenan solos por fecha.
 *  - Liquidación de gira: un archivo por gira con "Resumen gira" (shows + gastos de gira) y una pestaña por fecha. Solo Tano.
 *  - Hoja de ruta de gira: parte general + una sección por día, en orden de fecha.
 */
const LISTAS = { hoja: 'Listas' };
const LIQG = { resumen: 'Resumen gira', modelo: '_modelo', fila0: 6, maxShows: 20, filaG0: 31, maxGastos: 30,
  formas: ['Repartido entre las fechas', 'Una sola fecha', 'A cargo de la banda'],
  arreglos: ['70/30', '70/30 + seguro', 'Seguro fijo (alquiler)'] };
const RE_DIA = /^DÍA · (S\d+)/;

/* ---------- Listas ---------- */

function listasBase_(ss) {
  let sh = ss.getSheetByName(LISTAS.hoja);
  if (!sh) {
    sh = ss.insertSheet(LISTAS.hoja);
    sh.getRange('A1').setValue('Artistas').setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    sh.getRange('C1').setValue('Agregá o sacá artistas en la columna A: aparecen solos en el desplegable de Artista de Giras.').setFontStyle('italic').setFontColor('#777777');
    const art = {};
    [ss.getSheetByName('Shows'), ss.getSheetByName(GIRA.hoja), ss.getSheetByName(PAGO.hoja)].filter(Boolean).forEach(h => {
      const c = encab_(h).indexOf('Artista') + 1, n = h.getLastRow() - CFG.filaEncabezados;
      if (c && n > 0) h.getRange(CFG.filaEncabezados + 1, c, n, 1).getDisplayValues().forEach(r => { const a = r[0].trim(); if (a && !/^EJEMPLO/i.test(a) && !/prueba/i.test(a)) art[a] = true; });
    });
    ['La Grecia', 'Jero Jones', 'Catalina Ammaturo'].forEach(a => { art[a] = true; });
    const lista = Object.keys(art).sort();
    sh.getRange(2, 1, lista.length, 1).setValues(lista.map(a => [a]));
    sh.setColumnWidth(1, 220); sh.setFrozenRows(1);
  }
  return sh;
}
function listaArtistas_(ss) {
  const sh = ss.getSheetByName(LISTAS.hoja); if (!sh) return [];
  const n = sh.getLastRow() - 1; if (n < 1) return [];
  return sh.getRange(2, 1, n, 1).getDisplayValues().map(r => r[0].trim()).filter(Boolean);
}
/** Partes iguales del artista (columna B de Listas, p. ej. La Grecia 7). 0 = reparto por % normal. */
function partesArtista_(ss, art) {
  const sh = ss.getSheetByName(LISTAS.hoja); if (!sh || !art) return 0;
  const n = sh.getLastRow() - 1; if (n < 1) return 0;
  const v = sh.getRange(2, 1, n, 2).getValues().find(r => String(r[0]).trim() === art);
  const p = v ? parseInt(v[1], 10) : 0;
  return p > 1 ? p : 0;
}

/** Pestaña de fecha con reparto en partes iguales (Tano es una parte). Solo escribe B42 si cambió el número en Listas. */
function aplicarPartes_(t, partes, kP, pr) {
  const prev = pr.getProperty(kP) || '';
  if (!partes) {
    if (prev) { // volver al reparto por %
      t.getRange('A38:C38').setValues([['% para el artista', 0.7, 'Habitualmente 70%. Si Corta se queda con 20%, poné 80%.']]);
      t.getRange('B40').setFormula('=B37*B38-B44'); t.getRange('B41').setFormula('=B37*B39');
      t.getRange('A42:C43').setValues([['Cantidad de bandas', 1, 'Si tocan varias bandas, la parte de los artistas se reparte en partes iguales.'], ['Le corresponde a cada banda', '', '']]);
      t.getRange('B43').setFormula('=IF(B42<1;0;B40/B42)');
      t.getRange('C44').setValue('Se descuenta de la parte de los artistas.');
      pr.deleteProperty(kP);
    }
    return;
  }
  if (prev === String(partes)) return;
  t.getRange('A38').setValue('% para los integrantes');
  t.getRange('B38').setFormula('=IF(B42<1;0;(B42-1)/B42)');
  t.getRange('C38').setValue('Partes iguales: lo que queda después de gastos se reparte entre todas las partes y Tano es una (la de Corta).');
  t.getRange('B40').setFormula('=(B37-B44)*B38'); t.getRange('B41').setFormula('=(B37-B44)*B39');
  t.getRange('A42').setValue('Partes iguales (integrantes + Tano)');
  t.getRange('B42').setValue(partes);
  t.getRange('C42').setValue('Sale de Listas en la Base. Si en esta fecha son otras, cambialo acá.');
  t.getRange('A43').setValue('Le corresponde a cada parte');
  t.getRange('B43').setFormula('=IF(B42<1;0;(B37-B44)/B42)');
  t.getRange('C44').setValue('Lo pagan todas las partes por igual (se descuenta antes de repartir).');
  pr.setProperty(kP, String(partes));
}

function validarArtistaGiras_(ss) {
  const g = ss.getSheetByName(GIRA.hoja), l = ss.getSheetByName(LISTAS.hoja); if (!g || !l) return;
  const c = encab_(g).indexOf('Artista') + 1; if (!c) return;
  g.getRange(CFG.filaEncabezados + 1, c, g.getMaxRows() - CFG.filaEncabezados, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(l.getRange('A2:A200'), true).setAllowInvalid(false).build());
}

/* ---------- Columnas nuevas ---------- */

function renombrarTipoGira_(sh) {
  if (!sh) return;
  const enc = encab_(sh); if (enc.indexOf('Comidas') < 0) return; // solo hojas de giras
  const c = enc.indexOf('Tipo') + 1; if (!c) return;
  sh.getRange(CFG.filaEncabezados, c).setValue('Arreglo');
  sh.getRange(CFG.filaEncabezados + 1, c, sh.getMaxRows() - CFG.filaEncabezados, 1).clearDataValidations();
  sh.setColumnWidth(c, 140);
}

function insertarFormato_(sh, conValidacion) {
  if (!sh) return;
  const enc = encab_(sh); if (enc.indexOf('Formato') >= 0) return;
  const c = enc.indexOf('Ciudad') + 1; if (!c) return;
  sh.insertColumnAfter(c);
  const d = c + 1, nF = sh.getMaxRows() - CFG.filaEncabezados;
  sh.getRange(CFG.filaEncabezados, c).copyTo(sh.getRange(CFG.filaEncabezados, d), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(CFG.filaEncabezados, d).setValue('Formato');
  const r = sh.getRange(CFG.filaEncabezados + 1, d, nF, 1).clearDataValidations();
  r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Show propio', 'Festival'], true).setAllowInvalid(false).build());
  sh.setColumnWidth(d, 110);
  try { if (sh.getColumnGroupDepth(d) > 0) sh.getRange(1, d, sh.getMaxRows(), 1).shiftColumnGroupDepth(-1); } catch (e) {}
}

function insertarFotografo_(sh) {
  if (!sh) return;
  const enc = encab_(sh); if (enc.indexOf('Fotógrafo') >= 0) return;
  const cStage = enc.indexOf('Staff stage') + 1, cSeg = enc.indexOf('Seguros AP') + 1; if (!cStage || !cSeg) return;
  sh.insertColumnBefore(cSeg);
  const d = cSeg, nF = sh.getMaxRows() - CFG.filaEncabezados;
  sh.getRange(CFG.filaEncabezados, cStage).copyTo(sh.getRange(CFG.filaEncabezados, d), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(CFG.filaEncabezados, d).setValue('Fotógrafo');
  const src = sh.getRange(CFG.filaEncabezados + 1, cStage, nF, 1), dst = sh.getRange(CFG.filaEncabezados + 1, d, nF, 1);
  dst.clearContent();
  src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  sh.setColumnWidth(d, sh.getColumnWidth(cStage));
  try { if (sh.getColumnGroupDepth(d) > 0) sh.getRange(1, d, sh.getMaxRows(), 1).shiftColumnGroupDepth(-1); } catch (e) {}
}

/** Fotógrafo en los shows ya cargados: No; los que ya pasaron o están cerrados, N/A. */
function valoresFotografo_(ss) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  ['Shows', GIRA.hoja, PAGO.hoja, GIRA.hojaTerm].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const enc = encab_(sh), c = x => enc.indexOf(x) + 1;
    const n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1 || !c('Fotógrafo')) return;
    const v = sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length).getValues();
    const salida = v.map(r => {
      const id = String(r[c('ID') - 1] || '').trim(), act = r[c('Fotógrafo') - 1];
      if (!id) return [act];
      if (act) return [act];
      const f = r[c('Fecha') - 1], est = String(r[c('Estado') - 1] || '');
      const pasado = (f instanceof Date && f < hoy) || ['Realizado', 'Cerrado', 'Cancelado'].indexOf(est) >= 0 || nm === PAGO.hoja || nm === GIRA.hojaTerm;
      return [pasado ? 'N/A' : 'No'];
    });
    sh.getRange(CFG.filaEncabezados + 1, c('Fotógrafo'), n, 1).setValues(salida);
  });
}

/* ---------- Orden por fecha dentro de cada gira ---------- */

function ordenarGira_(sh, gid) {
  const b = bloquesSh_(sh)[gid]; if (!b || b.shows.length < 2) return false;
  const enc = encab_(sh), cF = enc.indexOf('Fecha') + 1, cI = enc.indexOf('ID') + 1;
  const ini = b.shows[0], n = b.shows.length;
  const v = sh.getRange(ini, 1, n, Math.max(cF, cI)).getValues();
  const clave = r => (r[cF - 1] instanceof Date ? r[cF - 1].getTime() : 9e15) + numId_(r[cI - 1]) / 1000;
  if (v.every((r, k) => k === 0 || clave(v[k - 1]) <= clave(r))) return false;
  sh.getRange(ini, 1, n, sh.getMaxColumns()).sort([{ column: cF, ascending: true }, { column: cI, ascending: true }]);
  return true;
}

/* ---------- Liquidación de gira ---------- */

function hojaLiq_(fid, url) {
  const ss = SpreadsheetApp.openById(fid);
  const m = /[#&?]gid=(\d+)/.exec(url || '');
  if (m) { const t = ss.getSheets().find(s => String(s.getSheetId()) === m[1]); if (t) return t; }
  return ss.getSheetByName('Liquidación');
}

function armarResumenGira_(ss) {
  let r = ss.getSheetByName(LIQG.resumen); if (r) return r;
  r = ss.insertSheet(LIQG.resumen, 0);
  r.setHiddenGridlines(true);
  r.getRange('A1').setValue('CORTA PRODUCCIONES · LIQUIDACIÓN DE GIRA').setFontWeight('bold').setFontSize(13).setFontColor(CFG.naranja);
  r.getRange('A2').setValue('Se arma sola desde la Base: una pestaña por fecha (en orden). Abajo cargá los gastos de toda la gira y cada fecha toma su parte.').setFontStyle('italic').setFontColor('#777777');
  const encS = ['Fecha', 'ID', 'Venue', 'Recaudación neta', 'Gastos comunes', 'Artistas (total)', 'Resultado productora', 'Para Corta'];
  r.getRange(LIQG.fila0 - 1, 1, 1, encS.length).setValues([encS]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  const filaTot = LIQG.fila0 + LIQG.maxShows;
  r.getRange(filaTot, 1).setValue('TOTAL GIRA').setFontWeight('bold');
  for (let c = 4; c <= 8; c++) {
    const L = columnaLetra_(c);
    r.getRange(filaTot, c).setFormula('=SUM(' + L + LIQG.fila0 + ':' + L + (filaTot - 1) + ')').setFontWeight('bold');
  }
  r.getRange(LIQG.fila0, 4, LIQG.maxShows + 1, 5).setNumberFormat('"$ "#,##0');
  r.getRange(LIQG.filaG0 - 3, 1).setValue('GASTOS DE GIRA').setFontWeight('bold').setFontSize(12).setFontColor(CFG.naranja);
  r.getRange(LIQG.filaG0 - 2, 1).setValue('Repartido entre las fechas: partes iguales, gasto común de cada fecha · Una sola fecha: elegí la fecha (ID) y lo descuenta solo esa · A cargo de la banda: se divide entre las fechas y sale de la parte del artista.').setFontStyle('italic').setFontColor('#777777');
  const encG = ['Concepto', 'Monto', 'Cómo se paga', 'Fecha (ID)', 'Notas'];
  r.getRange(LIQG.filaG0 - 1, 1, 1, encG.length).setValues([encG]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  r.getRange(LIQG.filaG0, 2, LIQG.maxGastos, 1).setNumberFormat('"$ "#,##0');
  r.getRange(LIQG.filaG0, 3, LIQG.maxGastos, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(LIQG.formas, true).setAllowInvalid(false).build());
  const fGT = LIQG.filaG0 + LIQG.maxGastos;
  r.getRange(fGT, 1).setValue('TOTAL GASTOS DE GIRA').setFontWeight('bold');
  r.getRange(fGT, 2).setFormula('=SUM(B' + LIQG.filaG0 + ':B' + (fGT - 1) + ')').setNumberFormat('"$ "#,##0').setFontWeight('bold');
  [1, 2, 3, 4, 5, 6, 7, 8].forEach(c => r.setColumnWidth(c, c === 1 ? 260 : (c === 3 ? 220 : 140)));
  r.setFrozenRows(LIQG.fila0 - 1);
  return r;
}

/** La pestaña modelo (copia de la plantilla de Producción) toma los gastos de gira del Resumen. */
function prepararModeloGira_(mod) {
  const R = "'" + LIQG.resumen + "'!", g0 = LIQG.filaG0, g1 = LIQG.filaG0 + LIQG.maxGastos - 1;
  const monto = R + 'B$' + g0 + ':B$' + g1, forma = R + 'C$' + g0 + ':C$' + g1, fecha = R + 'D$' + g0 + ':D$' + g1;
  const nShows = 'MAX(1;COUNTA(' + R + 'B$' + LIQG.fila0 + ':B$' + (LIQG.fila0 + LIQG.maxShows - 1) + '))';
  mod.getRange('A1').setValue('CORTA PRODUCCIONES · LIQUIDACIÓN · FECHA DE GIRA');
  mod.getRange('A32').setValue('Gastos de gira (parte de esta fecha, desde Resumen gira)');
  mod.getRange('B32').setFormula('=SUMIFS(' + monto + ';' + forma + ';"' + LIQG.formas[0] + '")/' + nShows + '+SUMIFS(' + monto + ';' + forma + ';"' + LIQG.formas[1] + '";' + fecha + ';$B$3)');
  mod.getRange('C32').setValue('Automático');
  mod.getRange('A44').setValue('Gastos de gira a cargo de la banda (su parte)');
  mod.getRange('B44').setFormula('=SUMIFS(' + monto + ';' + forma + ';"' + LIQG.formas[2] + '")/' + nShows).setNumberFormat('"$ "#,##0');
  mod.getRange('C44').setValue('Se descuenta de la parte de los artistas.');
  mod.getRange('B40').setFormula('=B37*B38-B44');
}

/** Crea / mantiene el archivo de liquidación de la gira y una pestaña por show, en orden de fecha. */
function asegurarLiqGira_(sh, gid) {
  const b = bloquesSh_(sh)[gid]; if (!b) return;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  const gd = (f, nm) => c(nm) ? sh.getRange(f, c(nm)).getDisplayValue().trim() : '';
  const art = gd(b.header, 'Artista'); if (!art || !c('Contabilidad')) return;
  const nombre = (gid + ' · ' + art + ' · ' + (gd(b.header, 'Evento / Venue') || 'Gira') + ' – Liquidación').replace(/\s+/g, ' ');
  let fid = idDeLink_(sh.getRange(b.header, c('Contabilidad'))), ss = null;
  if (fid) { try { if (!DriveApp.getFileById(fid).isTrashed()) ss = SpreadsheetApp.openById(fid); } catch (e) { ss = null; } }
  if (!ss) {
    const f = DriveApp.getFileById(CFG.liqProdTpl).makeCopy(nombre, DriveApp.getFolderById(CFG.carpetaConta));
    ss = SpreadsheetApp.openById(f.getId()); fid = f.getId();
    const mod = ss.getSheetByName('Liquidación').setName(LIQG.modelo);
    armarResumenGira_(ss);
    prepararModeloGira_(mod);
    mod.hideSheet();
    linkCelda_(sh.getRange(b.header, c('Contabilidad')), f.getUrl());
  } else {
    const f = DriveApp.getFileById(fid); if (f.getName() !== nombre) f.setName(nombre);
  }
  const mod = ss.getSheetByName(LIQG.modelo), url = ss.getUrl(), arrG = gd(b.header, 'Arreglo'), pr = propsP_();
  const partes = partesArtista_(sh.getParent(), art);
  const filas = [];
  b.shows.forEach((fila, k) => {
    const id = gd(fila, 'ID'); if (!id) return;
    const arr = gd(fila, 'Arreglo') || arrG, kA = 'arrL_' + fid + '_' + id;
    let t = ss.getSheetByName(id);
    if (!t) { t = ss.insertSheet(id, k + 1, { template: mod }); t.showSheet(); pr.deleteProperty(kA); pr.deleteProperty('parL_' + fid + '_' + id); }
    try { aplicarPartes_(t, partes, 'parL_' + fid + '_' + id, pr); } catch (err) { console.error('partes ' + id + ': ' + err); }
    // si el arreglo del show cambió y es uno de los tipos de la plantilla, se aplica a la liquidación (B6)
    if ((pr.getProperty(kA) || '') !== arr) {
      if (LIQG.arreglos.indexOf(arr) >= 0) t.getRange('B6').setValue(arr);
      pr.setProperty(kA, arr);
    }
    const poner = (a1, v) => { const r = t.getRange(a1); if (r.getDisplayValue() !== String(v)) r.setValue(v); };
    poner('B3', id); poner('D3', art); poner('F3', gd(fila, 'Evento / Venue'));
    const fv = sh.getRange(fila, c('Fecha')).getValue(); // la fecha real (no el texto, que Sheets lee con el año actual)
    t.getRange('H3').setValue(fv).setNumberFormat('dd/mm/yyyy');
    poner('C6', 'Arreglo de esta fecha: ' + (arr || '[A COMPLETAR]'));
    poner('H12', gd(fila, 'Responsable') || 'Tano'); poner('H13', gd(fila, '2° responsable'));
    const link = url + '#gid=' + t.getSheetId(), cel = sh.getRange(fila, c('Contabilidad'));
    if (urlCelda_(cel.getRichTextValue(), cel.getFormula()) !== link) linkCelda_(cel, link);
    filas.push({ id: id, fecha: fv, venue: gd(fila, 'Evento / Venue'), t: t });
  });
  // pestañas en orden de fecha (después del Resumen)
  filas.forEach((x, k) => {
    if (x.t.getIndex() !== k + 2) { try { ss.setActiveSheet(x.t); ss.moveActiveSheet(k + 2); } catch (e) {} }
  });
  // tabla de shows del Resumen
  const r = armarResumenGira_(ss);
  r.getRange(LIQG.fila0, 1, LIQG.maxShows, 8).clearContent();
  if (filas.length) {
    const ref = (id, a1) => "='" + id + "'!" + a1;
    r.getRange(LIQG.fila0, 1, filas.length, 8).setValues(filas.map(x => [x.fecha, x.id, x.venue,
      ref(x.id, 'H6'), ref(x.id, 'H8'), ref(x.id, 'H9'), ref(x.id, 'H11'), ref(x.id, 'H16')]));
    r.getRange(LIQG.fila0, 1, filas.length, 1).setNumberFormat('ddd dd/mm/yyyy');
    r.getRange(LIQG.filaG0, 4, LIQG.maxGastos, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(filas.map(x => x.id), true).setAllowInvalid(true).build());
  }
  r.getRange(1, 1).setValue('CORTA PRODUCCIONES · LIQUIDACIÓN DE GIRA · ' + gid + ' · ' + art + ' · ' + (gd(b.header, 'Evento / Venue') || 'Gira'));
}

/* ---------- Hoja de ruta de gira: una sección por día ---------- */

function insertarEl_(body, pos, el) {
  const T = DocumentApp.ElementType, fin = pos >= body.getNumChildren();
  const t = el.getType();
  if (t === T.PARAGRAPH) return fin ? body.appendParagraph(el) : body.insertParagraph(pos, el);
  if (t === T.LIST_ITEM) return fin ? body.appendListItem(el) : body.insertListItem(pos, el);
  if (t === T.TABLE) return fin ? body.appendTable(el) : body.insertTable(pos, el);
  return null;
}

function asegurarDiasGira_(sh, gid) {
  const b = bloquesSh_(sh)[gid]; if (!b) return;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  const gd = (f, nm) => c(nm) ? sh.getRange(f, c(nm)).getDisplayValue().trim() : '';
  const fid = idDeLink_(sh.getRange(b.header, c('Hoja de ruta'))); if (!fid) return;
  const dias = b.shows.map(f => {
    const id = gd(f, 'ID'), ciu = gd(f, 'Ciudad');
    return { id: id, titulo: 'DÍA · ' + id + ' · ' + (gd(f, 'Fecha') || 'Fecha a confirmar') + ' · ' + (gd(f, 'Evento / Venue') || 'A confirmar') + (ciu && ciu !== 'A confirmar' ? ' (' + ciu + ')' : '') };
  }).filter(x => x.id);
  const props = propsP_(), clave = 'hdrd_' + fid, firma = JSON.stringify(dias);
  if (props.getProperty(clave) === firma) return;
  const doc = DocumentApp.openById(fid), body = doc.getBody(), T = DocumentApp.ElementType;
  const textoDe = e => e.getType() === T.PARAGRAPH ? e.asParagraph().getText() : (e.getType() === T.LIST_ITEM ? e.asListItem().getText() : '');
  const idxMarca = () => { for (let k = 0; k < body.getNumChildren(); k++) if (textoDe(body.getChild(k)) === CONT.marca) return k; return -1; };
  if (idxMarca() < 0) body.appendParagraph('');
  // secciones actuales
  const secs = {}, orden = [];
  const fin = idxMarca() >= 0 ? idxMarca() : body.getNumChildren() - 1;
  let cur = null;
  for (let k = 0; k < fin; k++) {
    const e = body.getChild(k), m = RE_DIA.exec(textoDe(e));
    if (m) { cur = m[1]; secs[cur] = []; orden.push(cur); }
    if (cur) secs[cur].push(e);
  }
  // copias (secciones existentes) o secciones nuevas, en el orden de la Base
  const bloques = dias.map(d => ({ d: d, copias: secs[d.id] ? secs[d.id].map(e => e.copy()) : null }));
  const huerfanas = orden.filter(id => !dias.some(d => d.id === id)).map(id => secs[id].map(e => e.copy()));
  orden.forEach(id => secs[id].forEach(e => e.removeFromParent()));
  let pos = idxMarca() >= 0 ? idxMarca() : body.getNumChildren() - 1;
  bloques.forEach(x => {
    if (x.copias) {
      x.copias.forEach((e, k) => { const n = insertarEl_(body, pos, e); if (n) pos++; if (k === 0 && n && n.getType() === T.PARAGRAPH) n.asParagraph().setText(x.d.titulo); });
    } else {
      body.insertParagraph(pos++, x.d.titulo).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      ['Horarios (llegada, prueba de sonido, show): [A COMPLETAR]', 'Dirección / acceso: [A COMPLETAR]', 'Contacto en el lugar: ver CONTACTOS al final',
       'Traslado desde la fecha anterior (km, horas, vehículo): [A COMPLETAR]', 'Alojamiento: [A COMPLETAR]', 'Comidas: [A COMPLETAR]', 'Notas:']
        .forEach(t => body.insertParagraph(pos++, t).setHeading(DocumentApp.ParagraphHeading.NORMAL));
    }
  });
  huerfanas.forEach(lista => lista.forEach(e => { if (insertarEl_(body, pos, e)) pos++; }));
  doc.saveAndClose();
  props.setProperty(clave, firma);
}

/** Nombres de Staff y seguro / hoja de ruta de giras al día (p. ej. "A confirmar" → venue real). */
function renombrarArchivosGira_(sh) {
  if (!sh) return;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1, bl = bloquesSh_(sh);
  Object.keys(bl).forEach(gid => {
    const b = bl[gid], gd = (f, nm) => c(nm) ? sh.getRange(f, c(nm)).getDisplayValue().trim() : '';
    const art = gd(b.header, 'Artista'); if (!art) return;
    const ren = (cel, nombre) => { const id = idDeLink_(cel); if (!id) return; try { const f = DriveApp.getFileById(id); if (f.getName() !== nombre) f.setName(nombre); } catch (e) {} };
    ren(sh.getRange(b.header, c('Hoja de ruta')), gid + ' · ' + art + ' · ' + (gd(b.header, 'Evento / Venue') || 'Gira') + ' – Hoja de ruta');
    b.shows.forEach(f => ren(sh.getRange(f, c('Staff y seguro')), gd(f, 'ID') + ' · ' + art + ' · ' + (gd(f, 'Evento / Venue') || 'A confirmar') + ' – Staff y seguro'));
  });
}

/* ---------- Configuración (una vez) ---------- */

function configurarGirasV2() {
  const ss = base_();
  listasBase_(ss);
  ['Shows', PAGO.hoja, GIRA.hoja, GIRA.hojaTerm, PERS.hojaTano].map(n => ss.getSheetByName(n)).filter(Boolean).forEach(sh => {
    try { renombrarTipoGira_(sh); insertarFormato_(sh); insertarFotografo_(sh); insertarDetalles_(sh); } catch (e) { console.error(sh.getName() + ': ' + e); }
  });
  SpreadsheetApp.flush();
  valoresFotografo_(ss);
  ['Shows', PAGO.hoja].forEach(nm => { const sh = ss.getSheetByName(nm); if (sh) formulasReq_(sh, REQUISITOS, CFG.filaEncabezados + 1, sh.getMaxRows() - CFG.filaEncabezados); });
  [GIRA.hoja, GIRA.hojaTerm].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const bl = bloquesSh_(sh); Object.keys(bl).forEach(g => bl[g].shows.forEach(f => formulasReq_(sh, GIRA.req, f, 1)));
  });
  const g = ss.getSheetByName(GIRA.hoja);
  if (g) {
    g.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => { if (p.getDescription() === 'Tipo (solo Tano)') p.remove(); });
    protegerGiras_(g);
    validarArtistaGiras_(ss);
  }
  const archivos = [];
  equipo_(ss).forEach(p => { if (p.fileId) archivos.push({ id: p.fileId, p: p }); });
  const tpl = propsP_().getProperty('persTpl'); if (tpl) archivos.push({ id: tpl, p: null });
  archivos.forEach(x => {
    try {
      const pss = SpreadsheetApp.openById(x.id);
      [PERS.hoja, PAGO.hoja, GIRA.hojaP, GIRA.hojaTerm].forEach(nm => {
        const sh = pss.getSheetByName(nm); if (!sh) return;
        renombrarTipoGira_(sh); insertarFormato_(sh); insertarFotografo_(sh); insertarDetalles_(sh);
        const cA = encab_(sh).indexOf('Artista') + 1, lista = listaArtistas_(ss);
        if (nm === GIRA.hojaP && cA && lista.length) sh.getRange(CFG.filaEncabezados + 1, cA, sh.getMaxRows() - CFG.filaEncabezados, 1)
          .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(false).build());
      });
      if (x.p) { protegerPersonal_(x.id, x.p); protegerGirasPersonal_(pss); protegerContactosPersonal_(pss); }
    } catch (e) { console.error(x.id + ': ' + e); }
  });
  SpreadsheetApp.flush();
  if (g) {
    Object.keys(bloquesSh_(g)).forEach(gid => { try { asegurarArchivosGira_(g, gid); } catch (e) { console.error(gid + ': ' + e); } });
    renombrarArchivosGira_(g);
  }
  propsP_().setProperty('girasV2OK', '1');
  console.log('Giras v2 configurado.');
}
