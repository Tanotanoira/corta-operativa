/** Giras: un grupo de filas por gira en la pestaña "Giras".
 *  - Fila de gira (oscura): ID de gira (G01…), Artista, nombre de la gira (Evento / Venue), Tipo, Responsables y la hoja de ruta (una por gira).
 *  - Debajo, una fila por show (S..), con su Staff y seguro, su liquidación y su Estado de pago.
 *  - Columnas como Shows pero sin Cobro, con Comidas en vez de Hospitality y con Pasajes.
 *  - "AGREGAR NUEVA GIRA" (A2) crea la gira con su primer show. "+ show" en la fila de la gira suma una fecha.
 *  - Cuando todos los shows de la gira están en Pagado, la gira entera pasa a "Giras terminadas".
 *  - Cada integrante tiene "Mis giras" y "Giras terminadas" en su planilla, y una subcarpeta por gira.
 */
const GIRA = {
  hoja: 'Giras', hojaTerm: 'Giras terminadas', hojaP: 'Mis giras',
  colAdd: '+ show', colGira: 'Gira',
  req: ['Rider', 'Backline', 'Logos / gráfica', 'Staff sonidista', 'Staff monitorista', 'Staff luces', 'Staff stage', 'Fotógrafo', 'Seguros AP', 'Invitados', 'Comidas', 'Pasajes'],
  heredados: ['Artista', 'Responsable', '2° responsable'], // Arreglo: la gira da el valor por defecto, cada show lo puede cambiar
  editGira: ['Artista', 'Evento / Venue', 'Estado', 'Notas'],
  // los requisitos de staff (sonidista, monitorista, luces, stage, fotógrafo) salen solos de la planilla de Staff y seguro
  editShow: ['Fecha', 'Evento / Venue', 'Ciudad', 'Formato', 'Rider', 'Backline', 'Logos / gráfica',
             'Seguros AP', 'Invitados', 'Comidas', 'Pasajes', 'Estado', 'Notas']
};
const ETIQ_REQ = { 'Logos / gráfica': 'Flyer/logos enviados', 'Staff sonidista': 'Sonidista', 'Staff monitorista': 'Monitorista', 'Staff luces': 'Luces', 'Staff stage': 'Stage', 'Seguros AP': 'Seguros' };

/* ---------- Lectura ---------- */

/** Igual que datosBase_ pero para cualquier pestaña con encabezados en la fila 3. */
function datosHoja_(ss, nombre) {
  const sh = ss.getSheetByName(nombre); if (!sh) return null;
  const enc = encab_(sh);
  const n = Math.max(0, sh.getLastRow() - CFG.filaEncabezados);
  const r = n ? sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length) : null;
  const vals = r ? r.getValues() : [], disp = r ? r.getDisplayValues() : [];
  const rich = r ? r.getRichTextValues() : [], forms = r ? r.getFormulas() : [];
  const urls = vals.map((_, i) => { const o = {}; PERS.links.concat(['Contabilidad']).forEach(nm => { const c = enc.indexOf(nm); if (c >= 0) o[nm] = urlCelda_(rich[i][c], forms[i][c]); }); return o; });
  return { ss: ss, sh: sh, enc: enc, vals: vals, disp: disp, urls: urls };
}
function giraFila_(d, i) { const c = d.enc.indexOf(GIRA.colGira); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); }
function esCabGira_(d, i) { return !!giraFila_(d, i) && !idFila_(d, i); }
function numId_(s) { return parseInt(String(s).replace(/\D/g, ''), 10) || 0; }

/** Giras de un objeto de datos: [{gid, hi (índice de la fila de gira), shows: [índices]}] */
function bloquesD_(d) {
  const out = [], por = {};
  if (!d) return out;
  d.vals.forEach((_, i) => {
    const g = giraFila_(d, i); if (!g) return;
    if (!idFila_(d, i)) { por[g] = { gid: g, hi: i, shows: [] }; out.push(por[g]); }
    else if (por[g]) por[g].shows.push(i);
  });
  return out;
}

/** Giras de una hoja: {G01: {header: fila, shows: [filas]}} */
function bloquesSh_(sh) {
  const enc = encab_(sh), cG = enc.indexOf(GIRA.colGira), cI = enc.indexOf('ID');
  const n = sh.getLastRow() - CFG.filaEncabezados, out = {};
  if (n < 1 || cG < 0 || cI < 0) return out;
  const v = sh.getRange(CFG.filaEncabezados + 1, 1, n, Math.max(cG, cI) + 1).getDisplayValues();
  v.forEach((r, k) => {
    const g = r[cG].trim(), id = r[cI].trim(), fila = CFG.filaEncabezados + 1 + k;
    if (!g) return;
    if (!id) out[g] = { header: fila, shows: [] };
    else if (out[g]) out[g].shows.push(fila);
  });
  return out;
}

function idsHoja_(ss, nombre) {
  const sh = ss.getSheetByName(nombre); if (!sh) return [];
  const n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1) return [];
  const c = encab_(sh).indexOf('ID') + 1; if (!c) return [];
  return sh.getRange(CFG.filaEncabezados + 1, c, n, 1).getDisplayValues().map(x => x[0].trim()).filter(Boolean);
}

function siguienteGira_(ss) {
  let max = 0;
  [GIRA.hoja, GIRA.hojaTerm].forEach(nm => { const sh = ss.getSheetByName(nm); if (sh) Object.keys(bloquesSh_(sh)).forEach(g => { max = Math.max(max, numId_(g)); }); });
  return 'G' + String(max + 1).padStart(2, '0');
}

function columnaLetra_(c) { let s = ''; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; }
function fmtDm_(d) { return Utilities.formatDate(d, 'America/Argentina/Buenos_Aires', 'dd/MM'); }
function tanoP_(ss) { const t = personas_(ss).find(p => p.mail === OWNER); return t || { nombre: 'Tano', mail: OWNER }; }

/* ---------- Fórmulas de % listo y Falta según los requisitos de la hoja ---------- */

function formulasReq_(sh, req, fila, n) {
  if (n < 1) return;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  const cols = req.map(c);
  if (cols.some(x => !x)) throw new Error('Faltan columnas de requisitos en ' + sh.getName());
  // celda por celda: entre requisito y requisito puede haber columnas de detalle
  const k = req.length, id = 'R[0]C' + c('ID');
  const na = '(' + cols.map(x => '(R[0]C' + x + '="N/A")').join('+') + ')';
  const ok = '(' + cols.map(x => '(R[0]C' + x + '="Sí")+(R[0]C' + x + '="Resuelto")').join('+') + ')';
  const pct = '=IF(' + id + '="";"";IF(' + na + '=' + k + ';1;' + ok + '/(' + k + '-' + na + ')))';
  const falta = '=IF(' + id + '="";"";TEXTJOIN(", ";TRUE;' + req.map(r => {
    const x = 'R[0]C' + c(r); return 'IF(OR(' + x + '="No";' + x + '="");"' + (ETIQ_REQ[r] || r) + '";"")';
  }).join(';') + '))';
  if (c('% listo')) sh.getRange(fila, c('% listo'), n, 1).setFormulaR1C1(pct);
  if (c('Falta')) sh.getRange(fila, c('Falta'), n, 1).setFormulaR1C1(falta);
}

/** Saca la columna Cobro de Shows, terminados, pestaña de Tano, planillas del equipo y plantilla. */
function quitarCobro_() {
  const ss = base_(), hojas = [ss.getSheetByName('Shows'), ss.getSheetByName(PAGO.hoja), ss.getSheetByName(PERS.hojaTano)];
  equipo_(ss).forEach(p => { if (!p.fileId) return; const x = SpreadsheetApp.openById(p.fileId); hojas.push(x.getSheetByName(PERS.hoja), x.getSheetByName(PAGO.hoja)); });
  const tpl = propsP_().getProperty('persTpl');
  if (tpl) { try { const x = SpreadsheetApp.openById(tpl); hojas.push(x.getSheetByName(PERS.hoja), x.getSheetByName(PAGO.hoja)); } catch (e) {} }
  hojas.filter(Boolean).forEach(sh => { const c = encab_(sh).indexOf('Cobro') + 1; if (c) sh.deleteColumn(c); });
  [ss.getSheetByName('Shows'), ss.getSheetByName(PAGO.hoja)].filter(Boolean)
    .forEach(sh => formulasReq_(sh, REQUISITOS, CFG.filaEncabezados + 1, sh.getMaxRows() - CFG.filaEncabezados));
}

/* ---------- Armado de pestañas ---------- */

/** Fila 1 (título) y fila 2 (casilla AGREGAR NUEVA GIRA o texto) de una hoja de giras. */
function cabeceraGiras_(sh, titulo, conBoton, ayuda) {
  const nC = sh.getMaxColumns();
  sh.getRange(1, 1, 2, nC).breakApart();
  sh.getRange(1, 1, 2, nC).clearContent().clearDataValidations();
  sh.getRange(1, 1).setValue(titulo);
  if (conBoton) {
    sh.getRange(PERS.filaBoton, 1).insertCheckboxes().setValue(false).setHorizontalAlignment('center').setBackground('#FFE3D6');
    sh.getRange(PERS.filaBoton, 2, 1, 3).merge().setValue('← AGREGAR NUEVA GIRA')
      .setFontWeight('bold').setFontColor(CFG.naranja).setBackground('#FFE3D6').setWrap(false);
    sh.getRange(PERS.filaBoton, 5).setValue(ayuda).setFontStyle('italic').setFontColor('#777777').setWrap(false);
  } else {
    sh.getRange(PERS.filaBoton, 1).setValue(ayuda).setFontStyle('italic').setFontColor('#777777').setWrap(false);
  }
}

/** Fila de gira en oscuro (primera regla de formato). */
function reglasGira_(sh) {
  const enc = encab_(sh), L = nm => columnaLetra_(enc.indexOf(nm) + 1);
  const r = sh.getRange(CFG.filaEncabezados + 1, 1, sh.getMaxRows() - CFG.filaEncabezados, sh.getMaxColumns());
  const f = '=AND($' + L(GIRA.colGira) + (CFG.filaEncabezados + 1) + '<>"";$' + L('ID') + (CFG.filaEncabezados + 1) + '="")';
  const banda = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(f)
    .setBackground('#2B2B2B').setFontColor('#FFFFFF').setBold(true).setRanges([r]).build();
  sh.setConditionalFormatRules([banda].concat(sh.getConditionalFormatRules()));
}

/** Pestaña Giras en la Base: copia de Shows con Comidas, Pasajes y las columnas "+ show" y "Gira". */
function crearHojaGiras_(ss) {
  let g = ss.getSheetByName(GIRA.hoja); if (g) return g;
  const sh = ss.getSheetByName('Shows');
  g = sh.copyTo(ss).setName(GIRA.hoja);
  const ref = ss.getSheetByName(PAGO.hoja) || sh;
  ss.setActiveSheet(g); ss.moveActiveSheet(ss.getSheets().indexOf(ref) + 2);
  const nF = g.getMaxRows() - CFG.filaEncabezados;
  g.getRange(CFG.filaEncabezados + 1, 1, nF, g.getMaxColumns()).clearContent();
  const cH = encab_(g).indexOf('Hospitality') + 1;
  if (!cH) throw new Error('No encuentro Hospitality en Shows');
  g.getRange(CFG.filaEncabezados, cH).setValue('Comidas');
  g.insertColumnAfter(cH);
  g.getRange(1, cH, CFG.filaEncabezados, 1).copyTo(g.getRange(1, cH + 1, CFG.filaEncabezados, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  g.getRange(CFG.filaEncabezados + 1, cH, nF, 1).copyTo(g.getRange(CFG.filaEncabezados + 1, cH + 1, nF, 1), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  g.getRange(CFG.filaEncabezados, cH + 1).setValue('Pasajes');
  g.setColumnWidth(cH + 1, g.getColumnWidth(cH));
  g.insertColumnsBefore(1, 2);
  g.getRange(CFG.filaEncabezados, 1, 1, 2).setValues([[GIRA.colAdd, GIRA.colGira]]);
  g.getRange(CFG.filaEncabezados + 1, 1, nF, 2).clearDataValidations();
  g.setColumnWidth(1, 60); g.setColumnWidth(2, 55);
  g.setFrozenColumns(5);
  cabeceraGiras_(g, 'CORTA PRODUCCIONES · GIRAS', true,
    'Tildá la casilla para crear una gira. En la fila oscura: Artista, nombre de la gira (Evento / Venue), Tipo y Responsables. "+ show" suma una fecha. Cada show tiene su liquidación y su Estado de pago.');
  reglasGira_(g);
  return g;
}

function protegerGiras_(g) {
  const enc = encab_(g);
  ['Tipo', 'Arreglo', 'Responsable', '2° responsable', PAGO.col, 'Creado', 'Última modificación'].forEach(nm => {
    const c = enc.indexOf(nm) + 1; if (!c) return;
    const desc = nm + ' (solo Tano)';
    g.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(x => { if (x.getDescription() === desc) x.remove(); });
    const p = g.getRange(CFG.filaEncabezados + 1, c, g.getMaxRows() - CFG.filaEncabezados, 1).protect().setDescription(desc);
    p.removeEditors(p.getEditors()); p.addEditors(OWNERS); if (p.canDomainEdit()) p.setDomainEdit(false);
  });
}

function crearTermGiras_(ss, g) {
  let t = ss.getSheetByName(GIRA.hojaTerm); if (t) return t;
  t = g.copyTo(ss).setName(GIRA.hojaTerm);
  ss.setActiveSheet(t); ss.moveActiveSheet(ss.getSheets().indexOf(g) + 2);
  const nF = t.getMaxRows() - CFG.filaEncabezados;
  t.getRange(CFG.filaEncabezados + 1, 1, nF, t.getMaxColumns()).clearContent();
  t.getRange(CFG.filaEncabezados + 1, 1, nF, 1).clearDataValidations();
  cabeceraGiras_(t, 'GIRAS TERMINADAS (todos sus shows pagados)', false,
    'Pasan acá solas cuando todos los shows de la gira están en Pagado. Para volver una gira a Giras, cambiá el Estado de pago de uno de sus shows acá.');
  const p = t.protect().setDescription('Giras terminadas (solo Tano)'); p.removeEditors(p.getEditors()); p.addEditors(OWNERS);
  if (p.canDomainEdit()) p.setDomainEdit(false);
  return t;
}

/** "Mis giras" y "Giras terminadas" en una planilla personal (o en la plantilla). */
function crearGirasPersonal_(pss, g, nombre) {
  let sh = pss.getSheetByName(GIRA.hojaP);
  if (!sh) {
    sh = g.copyTo(pss).setName(GIRA.hojaP);
    const ref = pss.getSheetByName(PAGO.hoja) || pss.getSheetByName(PERS.hoja);
    try { pss.setActiveSheet(sh); pss.moveActiveSheet(pss.getSheets().indexOf(ref) + 2); } catch (e) {}
    const enc = encab_(sh);
    PERS.quitar.map(nm => enc.indexOf(nm) + 1).filter(c => c > 0).sort((a, b) => b - a).forEach(c => sh.deleteColumn(c));
    const enc2 = encab_(sh), nF = sh.getMaxRows() - CFG.filaEncabezados;
    ['Responsable', '2° responsable', 'Tipo', 'Arreglo'].forEach(nm => { const c = enc2.indexOf(nm) + 1; if (c) sh.getRange(CFG.filaEncabezados + 1, c, nF, 1).clearDataValidations(); });
    cabeceraGiras_(sh, 'CORTA PRODUCCIONES · GIRAS' + (nombre ? ' DE ' + nombre.toUpperCase() : ''), true,
      'Tildá la casilla para crear una gira. En la fila oscura de cada gira tildá "+ show" para sumar una fecha. Completá requisitos (Sí / Resuelto / No / N/A), Fecha, Venue, Estado y Notas: se guarda solo en la Base. Tipo y Responsables los asigna Tano.');
  }
  let t = pss.getSheetByName(GIRA.hojaTerm);
  if (!t) {
    t = sh.copyTo(pss).setName(GIRA.hojaTerm);
    try { pss.setActiveSheet(t); pss.moveActiveSheet(pss.getSheets().indexOf(sh) + 2); } catch (e) {}
    cabeceraGiras_(t, 'GIRAS TERMINADAS (todos sus shows pagados)', false, 'Pasan acá solas cuando Tano marca todos los shows de la gira como Pagado.');
  }
  return { sh: sh, t: t };
}

function protegerGirasPersonal_(pss) {
  const sh = pss.getSheetByName(GIRA.hojaP), t = pss.getSheetByName(GIRA.hojaTerm);
  if (sh) {
    sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(x => x.remove());
    const enc = encab_(sh), nF = sh.getMaxRows() - CFG.filaEncabezados;
    const libres = GIRA.editGira.concat(GIRA.editShow, [GIRA.colAdd], enc.filter(esDetalle_)).filter((x, k, a) => a.indexOf(x) === k)
      .map(nm => enc.indexOf(nm) + 1).filter(c => c > 0).map(c => sh.getRange(CFG.filaEncabezados + 1, c, nF, 1));
    libres.push(sh.getRange(PERS.filaBoton, 1));
    const pr = sh.protect().setDescription('Lo carga Tano en la Base').setUnprotectedRanges(libres);
    pr.removeEditors(pr.getEditors()); pr.addEditors(OWNERS); if (pr.canDomainEdit()) pr.setDomainEdit(false);
  }
  if (t) {
    t.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(x => x.remove());
    const pt = t.protect().setDescription('Se carga desde la Base'); pt.removeEditors(pt.getEditors()); pt.addEditors(OWNERS);
    if (pt.canDomainEdit()) pt.setDomainEdit(false);
  }
}

/** Correr una vez desde el editor: saca Cobro y arma Giras en la Base, el equipo y la plantilla. */
function configurarGiras() {
  quitarCobro_();
  SpreadsheetApp.flush();
  const ss = base_();
  const g = crearHojaGiras_(ss);
  protegerGiras_(g);
  crearTermGiras_(ss, g);
  equipo_(ss).forEach(p => {
    if (!p.fileId) return;
    const pss = SpreadsheetApp.openById(p.fileId);
    crearGirasPersonal_(pss, g, p.nombre);
    protegerGirasPersonal_(pss);
  });
  const tpl = propsP_().getProperty('persTpl');
  if (tpl) { try { crearGirasPersonal_(SpreadsheetApp.openById(tpl), g, ''); } catch (e) { console.error(e); } }
  SpreadsheetApp.flush();
  console.log('Giras configuradas y Cobro quitado.');
}

/* ---------- Agrupar, heredar, crear ---------- */

function agruparGiras_(sh) {
  const nF = sh.getMaxRows() - CFG.filaEncabezados; if (nF < 1) return;
  const todo = sh.getRange(CFG.filaEncabezados + 1, 1, nF, 1);
  for (let k = 0; k < 3; k++) { try { todo.shiftRowGroupDepth(-1); } catch (e) { break; } }
  try { sh.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); } catch (e) {}
  const bl = bloquesSh_(sh);
  Object.keys(bl).forEach(g => { const b = bl[g]; if (b.shows.length) { try { sh.getRange(b.shows[0], 1, b.shows.length, 1).shiftRowGroupDepth(1); } catch (e) { console.error(e); } } });
}

/** Los shows toman Artista, Tipo, Responsables y Hoja de ruta de la fila de gira; la gira muestra sus fechas. */
function heredarGira_(sh, gid) {
  const b = bloquesSh_(sh)[gid]; if (!b) return;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  if (b.shows.length) {
    const ini = b.shows[0], n = b.shows.length;
    GIRA.heredados.forEach(nm => {
      if (!c(nm)) return;
      const v = sh.getRange(b.header, c(nm)).getValue();
      try { sh.getRange(ini, c(nm), n, 1).setValues(Array(n).fill([v])); } catch (err) { console.error('heredar ' + nm + ': ' + err); }
    });
    // Arreglo por show: los vacíos o los que seguían al de la gira toman el de la gira; los cambiados a mano quedan
    const cR = c('Arreglo');
    if (cR) {
      const pr = propsP_(), k = 'arrG_' + gid, prev = pr.getProperty(k) || '';
      const nuevo = sh.getRange(b.header, cR).getDisplayValue().trim();
      const rg = sh.getRange(ini, cR, n, 1), act = rg.getDisplayValues();
      let cambia = false;
      const res = act.map(x => { const s = x[0].trim(); if (!s || (s === prev && s !== nuevo)) { cambia = true; return [nuevo]; } return [s]; });
      if (cambia) rg.setValues(res);
      if (prev !== nuevo) pr.setProperty(k, nuevo);
    }
    const cH = c('Hoja de ruta');
    if (cH) { const rt = sh.getRange(b.header, cH).getRichTextValue(); if (rt && rt.getText()) sh.getRange(ini, cH, n, 1).setRichTextValues(Array(n).fill([rt])); }
  }
  const cF = c('Fecha');
  if (cF) {
    const fs = b.shows.map(f => sh.getRange(f, cF).getValue()).filter(x => x instanceof Date).sort((a, x) => a - x);
    const t = !fs.length ? 'A confirmar' : (fs.length === 1 ? fmtDm_(fs[0]) : fmtDm_(fs[0]) + ' → ' + fmtDm_(fs[fs.length - 1]));
    const cel = sh.getRange(b.header, cF);
    if (cel.getDisplayValue() !== t) cel.setNumberFormat('@').setValue(t);
  }
}

function crearHojaRutaGira_(sh, fila) {
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  const v = sh.getRange(fila, 1, 1, enc.length).getDisplayValues()[0], dato = nm => (v[c(nm) - 1] || '').trim();
  const gid = dato(GIRA.colGira), art = dato('Artista'), nombre = dato('Evento / Venue') || 'Gira';
  const b = bloquesSh_(sh)[gid];
  const ciudades = b ? b.shows.map(f => sh.getRange(f, c('Ciudad')).getDisplayValue().trim()).filter((x, k, a) => x && x !== 'A confirmar' && a.indexOf(x) === k) : [];
  const f = DriveApp.getFileById(CFG.hojaRutaTpl).makeCopy(gid + ' · ' + art + ' · ' + nombre + ' – Hoja de ruta', DriveApp.getFolderById(CFG.carpetaHojas));
  const doc = DocumentApp.openById(f.getId()), body = doc.getBody();
  body.replaceText('\\[Artista\\]', art);
  body.replaceText('\\[Evento / Venue\\]', nombre);
  body.replaceText('\\[Día dd/mm/aaaa\\]', dato('Fecha') && dato('Fecha') !== 'A confirmar' ? dato('Fecha') : 'Fechas a confirmar');
  body.replaceText('\\[Ciudad\\]', ciudades.join(', ') || 'Ciudades a confirmar');
  body.replaceText('\\[Sxx\\]', gid);
  body.replaceText('\\[link al archivo del show\\]', 'cada show tiene su Staff y seguro en la planilla de giras');
  doc.saveAndClose();
  linkCelda_(sh.getRange(fila, c('Hoja de ruta')), f.getUrl());
}

/** Con Artista en la gira: hoja de ruta de la gira y Staff y seguro de cada show. */
function asegurarArchivosGira_(sh, gid) {
  try { ordenarGira_(sh, gid); } catch (err) { console.error('ordenar ' + gid + ': ' + err); }
  const b = bloquesSh_(sh)[gid]; if (!b) return false;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  heredarGira_(sh, gid);
  if (!sh.getRange(b.header, c('Artista')).getDisplayValue().trim()) return false;
  let hubo = false;
  if (celdaVacia_(sh.getRange(b.header, c('Hoja de ruta')))) { crearHojaRutaGira_(sh, b.header); hubo = true; heredarGira_(sh, gid); }
  b.shows.forEach(f => {
    if (celdaVacia_(sh.getRange(f, c('Staff y seguro')))) { try { crearArchivosFila_(sh, f, false); hubo = true; } catch (err) { console.error(err); } }
  });
  try { asegurarLiqGira_(sh, gid); } catch (err) { console.error('liquidación ' + gid + ': ' + err); }
  try { asegurarDiasGira_(sh, gid); } catch (err) { console.error('días ' + gid + ': ' + err); }
  return hubo;
}

/** extra (opcional, desde la app): {columna: valor} que se cargan antes de crear los archivos (Fecha, Evento / Venue, Ciudad…). */
function agregarShowGira_(sh, gid, quien, extra) {
  const b = bloquesSh_(sh)[gid]; if (!b) return null;
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1, nC = sh.getMaxColumns();
  const last = b.shows.length ? b.shows[b.shows.length - 1] : b.header;
  sh.insertRowAfter(last);
  const fila = last + 1;
  sh.getRange(sh.getMaxRows(), 1, 1, nC).copyTo(sh.getRange(fila, 1, 1, nC), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  sh.getRange(fila, 1, 1, nC).clearContent();
  sh.getRange(fila, c(GIRA.colAdd)).clearDataValidations();
  const showsSh = sh.getParent().getSheetByName('Shows');
  const id = siguienteId_(showsSh, encab_(showsSh)).id;
  const ahora = new Date();
  const set = (nm, v) => { if (c(nm)) sh.getRange(fila, c(nm)).setValue(v); };
  set(GIRA.colGira, gid); set('ID', id); set('Estado', 'A confirmar'); set(PAGO.col, 'Pendiente');
  // fecha por defecto: el día siguiente a la última fecha de la gira
  if (c('Fecha') && b.shows.length) {
    const fs = b.shows.map(f => sh.getRange(f, c('Fecha')).getValue()).filter(x => x instanceof Date);
    if (fs.length) { const m = new Date(Math.max.apply(null, fs.map(x => x.getTime()))); m.setDate(m.getDate() + 1); set('Fecha', m); }
  }
  GIRA.req.forEach(nm => set(nm, 'No'));
  set('Creado', ahora); set('Última modificación', ahora);
  if (quien) set('Notas', 'Cargado por ' + quien.nombre + '.');
  if (extra) Object.keys(extra).forEach(nm => { if (extra[nm] != null) set(nm, extra[nm]); }); // '' borra (p. ej. Fecha a confirmar en vez del día siguiente)
  formulasReq_(sh, GIRA.req, fila, 1);
  asegurarArchivosGira_(sh, gid);
  agruparGiras_(sh);
  return id;
}

/** cab y primera (opcionales, desde la app): datos de la fila de gira y de su primer show. primera === false: solo la fila de gira (el show se mueve aparte). */
function nuevaGira_(sh, quien, cab, primera) {
  const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
  const gid = siguienteGira_(sh.getParent());
  const fila = Math.max(sh.getLastRow() + 1, CFG.filaEncabezados + 1);
  if (fila + 5 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 30);
  const ahora = new Date();
  const set = (nm, v) => { if (c(nm)) sh.getRange(fila, c(nm)).setValue(v); };
  sh.getRange(fila, c(GIRA.colAdd)).insertCheckboxes().setValue(false);
  set(GIRA.colGira, gid); set('Responsable', quien.nombre); set('Estado', 'A confirmar');
  set('Creado', ahora); set('Última modificación', ahora);
  set('Notas', 'Gira creada por ' + quien.nombre + '. Cargá Artista y el nombre de la gira en Evento / Venue.');
  if (cab) Object.keys(cab).forEach(nm => { if (cab[nm] !== '' && cab[nm] != null) set(nm, cab[nm]); });
  if (primera !== false) agregarShowGira_(sh, gid, quien, primera);
  return gid;
}

/* ---------- Giras terminadas ---------- */

function moverBloque_(desde, hacia, gid) {
  const b = bloquesSh_(desde)[gid], ini = b.header;
  const n = (b.shows.length ? b.shows[b.shows.length - 1] : ini) - ini + 1, nC = desde.getMaxColumns();
  const bh = bloquesSh_(hacia), mio = numId_(gid);
  const sig = Object.keys(bh).filter(k => numId_(k) > mio).sort((a, x) => numId_(a) - numId_(x))[0];
  let dest;
  if (sig) { dest = bh[sig].header; hacia.insertRowsBefore(dest, n); }
  else { dest = Math.max(hacia.getLastRow() + 1, CFG.filaEncabezados + 1); if (dest + n > hacia.getMaxRows()) hacia.insertRowsAfter(hacia.getMaxRows(), n + 10); }
  desde.getRange(ini, 1, n, nC).copyTo(hacia.getRange(dest, 1));
  desde.deleteRows(ini, n);
  desde.insertRowsAfter(desde.getMaxRows(), n);
}

/** Gira con todos sus shows en Pagado → Giras terminadas; si uno deja de estar Pagado, vuelve. */
function moverGirasPagadas_() {
  const ss = base_(), g = ss.getSheetByName(GIRA.hoja), t = ss.getSheetByName(GIRA.hojaTerm);
  if (!g || !t) return 0;
  const estados = sh => {
    const c = encab_(sh).indexOf(PAGO.col) + 1, n = sh.getLastRow() - CFG.filaEncabezados;
    return n > 0 && c ? sh.getRange(CFG.filaEncabezados + 1, c, n, 1).getDisplayValues().map(x => x[0].trim()) : [];
  };
  let movidas = 0;
  for (let vuelta = 0; vuelta < 50; vuelta++) {
    const bl = bloquesSh_(g), est = estados(g);
    const gid = Object.keys(bl).find(k => bl[k].shows.length && bl[k].shows.every(f => est[f - CFG.filaEncabezados - 1] === 'Pagado'));
    if (!gid) break;
    moverBloque_(g, t, gid); movidas++;
  }
  for (let vuelta = 0; vuelta < 50; vuelta++) {
    const bl = bloquesSh_(t), est = estados(t);
    const gid = Object.keys(bl).find(k => bl[k].shows.some(f => est[f - CFG.filaEncabezados - 1] !== 'Pagado'));
    if (!gid) break;
    moverBloque_(t, g, gid); movidas++;
  }
  if (movidas) { agruparGiras_(g); agruparGiras_(t); }
  return movidas;
}

/* ---------- Planillas, carpetas, permisos y calendario ---------- */

function escribirGirasPersona_(d, p, hoja, conBoton) {
  if (!d || !p.fileId || p.fileId === BASE_ID) return;
  const sh = SpreadsheetApp.openById(p.fileId).getSheetByName(hoja); if (!sh) return;
  const encP = encab_(sh), nom = p.nombre.toLowerCase(), cA = encP.indexOf(GIRA.colAdd);
  const incl = {}; bloquesD_(d).forEach(b => { if (asignados_(d, b.hi).indexOf(nom) >= 0) incl[b.gid] = true; });
  const filas = [], cabs = [];
  d.vals.forEach((_, i) => {
    const g = giraFila_(d, i); if (!g || !incl[g]) return;
    const f = filaPara_(d, i, encP);
    if (cA >= 0) f[cA] = (esCabGira_(d, i) && conBoton) ? false : '';
    if (esCabGira_(d, i)) cabs.push(filas.length);
    filas.push(f);
  });
  const ini = CFG.filaEncabezados + 1;
  if (sh.getMaxRows() < ini + filas.length + 2) sh.insertRowsAfter(sh.getMaxRows(), ini + filas.length + 20 - sh.getMaxRows());
  const nF = sh.getMaxRows() - CFG.filaEncabezados;
  sh.getRange(ini, 1, nF, encP.length).clearContent();
  if (cA >= 0) sh.getRange(ini, cA + 1, nF, 1).clearDataValidations();
  if (filas.length) sh.getRange(ini, 1, filas.length, encP.length).setValues(filas);
  if (conBoton && cA >= 0 && cabs.length) sh.getRangeList(cabs.map(k => columnaLetra_(cA + 1) + (ini + k))).insertCheckboxes();
  agruparGiras_(sh);
}

/** Para quien está editando: solo columnas calculadas y heredadas (no pisa lo que está cargando). */
function actualizarCalcGiras_(dG, p, gids) {
  const sh = SpreadsheetApp.openById(p.fileId).getSheetByName(GIRA.hojaP); if (!sh) return;
  const encP = encab_(sh), n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1) return;
  const cG = encP.indexOf(GIRA.colGira), cI = encP.indexOf('ID');
  const v = sh.getRange(CFG.filaEncabezados + 1, 1, n, encP.length).getDisplayValues();
  const cab = {}; bloquesD_(dG).forEach(b => { cab[b.gid] = b.hi; });
  const cols = PERS.calculadas.concat(GIRA.heredados, ['Arreglo']);
  for (let k = 0; k < n; k++) {
    const g = v[k][cG].trim(), id = v[k][cI].trim();
    if (!g || (gids && gids.indexOf(g) < 0)) continue;
    const i = id ? filaIdx_(dG, id) : (cab[g] !== undefined ? cab[g] : -1);
    if (i < 0) { escribirGirasPersona_(dG, p, GIRA.hojaP, true); return; }
    const datos = filaPara_(dG, i, encP), fila = CFG.filaEncabezados + 1 + k;
    cols.concat(id ? [] : ['Fecha']).forEach(nm => { const c = encP.indexOf(nm); if (c >= 0) sh.getRange(fila, c + 1).setValue(datos[c]); });
  }
}

/** Una subcarpeta por gira asignada, con la hoja de ruta, el staff de cada show y las liquidaciones visibles. */
function ordenarCarpetaGiras_(dG, dT, p, tanoNom, gids) {
  if (!p.carpetaId || !dG) return;
  let carpeta; try { carpeta = DriveApp.getFolderById(p.carpetaId); } catch (e) { return; }
  const subs = {}, it = carpeta.getFolders();
  while (it.hasNext()) { const f = it.next(); const m = /^(G\d+)(\s|$)/i.exec(f.getName()); if (m) subs[m[1].toUpperCase()] = f; }
  const nom = p.nombre.toLowerCase(), vistos = {};
  bloquesD_(dG).forEach(b => {
    vistos[b.gid] = true;
    if (gids && gids.indexOf(b.gid) < 0) return;
    let sub = subs[b.gid];
    if (asignados_(dG, b.hi).indexOf(nom) < 0) { if (sub) sub.setTrashed(true); return; }
    const gd = nm => String(dG.disp[b.hi][dG.enc.indexOf(nm)] || '').trim();
    const nombre = (b.gid + ' · ' + (gd('Artista') || 'A confirmar') + ' · ' + (gd('Evento / Venue') || 'Gira')).replace(/[\/\\]/g, '-');
    if (!sub) sub = carpeta.createFolder(nombre); else if (sub.getName() !== nombre) sub.setName(nombre);
    const ids = [];
    const h = fidDe_(dG.urls[b.hi]['Hoja de ruta']); if (h) ids.push(h);
    b.shows.forEach(i => {
      const s = fidDe_(dG.urls[i]['Staff y seguro']); if (s) ids.push(s);
      if (liquidacionVisible_(dG, i, p, tanoNom)) { const l = fidDe_(dG.urls[i]['Contabilidad']); if (l) ids.push(l); }
    });
    llenarSubcarpeta_(sub, ids.filter((x, k, a) => a.indexOf(x) === k));
  });
  if (!gids) {
    const term = bloquesD_(dT).map(b => b.gid);
    Object.keys(subs).forEach(g => { if (!vistos[g] && term.indexOf(g) < 0) subs[g].setTrashed(true); });
  }
}

/** Refleja giras (todas si gids es null) en planillas, permisos, liquidaciones, carpetas y calendario. */
function reflejarGiras_(gids, editor) {
  SpreadsheetApp.flush();
  const ss = base_(), dG = datosHoja_(ss, GIRA.hoja); if (!dG) return;
  const dT = datosHoja_(ss, GIRA.hojaTerm);
  const pers = personas_(ss), eq = equipo_(ss), tn = tanoNom_(pers);
  pers.forEach(p => {
    if (!p.fileId || p.fileId === BASE_ID) return;
    try {
      if (editor && p.mail === editor.mail) actualizarCalcGiras_(dG, p, gids);
      else escribirGirasPersona_(dG, p, GIRA.hojaP, true);
      if (!gids) escribirGirasPersona_(dT, p, GIRA.hojaTerm, false);
    } catch (err) { console.error(err); }
  });
  const idx = [];
  bloquesD_(dG).forEach(b => { if (!gids || gids.indexOf(b.gid) >= 0) b.shows.forEach(i => idx.push(i)); });
  idx.forEach(i => {
    try { compartirArchivosShow_(dG, i, eq); } catch (err) { console.error(err); }
    try { sincronizarFila_(dG.sh, i + CFG.filaEncabezados + 1); } catch (err) { console.error(err); }
  });
  pers.forEach(p => { try { ordenarCarpetaGiras_(dG, dT, p, tn, gids); } catch (err) { console.error(err); } });
  calendarioFilas_(dG, idx, eq, tn);
  try { sincronizarContactos_(false, null); } catch (err) { console.error(err); } // IDs disponibles en "Mis contactos"
}

/* ---------- Ediciones ---------- */

/** Ediciones de Tano en la pestaña Giras de la Base (lo llama alEditarShows). */
function alEditarGirasBase_(e) {
  const sh = e.range.getSheet();
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try {
    const ss = sh.getParent(), enc = encab_(sh), c = nm => enc.indexOf(nm) + 1;
    const r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
    const quien = tanoP_(ss);
    let gids = [], todo = false;
    if (r0 === PERS.filaBoton && r1 === r0 && c0 === 1 && c1 === 1) {
      if (e.range.getValue() !== true) return;
      e.range.setValue(false);
      const g = nuevaGira_(sh, quien); gids = [g];
      try { ss.toast('Gira ' + g + ' creada con su primer show. Cargá Artista y el nombre de la gira en la fila oscura.', 'Corta', 8); } catch (err) {}
    } else {
      if (r1 <= CFG.filaEncabezados) return;
      const f0 = Math.max(r0, CFG.filaEncabezados + 1), nR = r1 - f0 + 1;
      const filas = []; for (let f = f0; f <= r1; f++) filas.push(f);
      try { marcarFechas_(sh, filas, c0, c1); } catch (err) {}
      const v = sh.getRange(f0, 1, nR, enc.length).getValues();
      const cA = c(GIRA.colAdd), cG = c(GIRA.colGira), cI = c('ID'), tocaA = cA >= c0 && cA <= c1;
      const nuevos = [];
      v.forEach(r => {
        const g = String(r[cG - 1] || '').trim(); if (!g) return;
        if (gids.indexOf(g) < 0) gids.push(g);
        if (tocaA && !String(r[cI - 1] || '').trim() && r[cA - 1] === true) nuevos.push(g);
      });
      nuevos.forEach(g => { const b = bloquesSh_(sh)[g]; if (b) sh.getRange(b.header, cA).setValue(false); agregarShowGira_(sh, g, quien); });
      gids.forEach(g => { try { asegurarArchivosGira_(sh, g); } catch (err) { console.error(err); } });
      if (c(PAGO.col) >= c0 && c(PAGO.col) <= c1 && moverGirasPagadas_()) todo = true;
    }
    reflejarGiras_(todo ? null : gids, null);
  } finally { lock.releaseLock(); }
}

/** Cambios en Giras terminadas (sacar de Pagado devuelve la gira). */
function alEditarGirasTerm_(e) {
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try { if (moverGirasPagadas_()) reflejarGiras_(null, null); } finally { lock.releaseLock(); }
}

/** Ediciones del equipo en "Mis giras" (lo llama alEditarPersonal). */
function alEditarGirasPersonal_(e) {
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try {
    const ssB = base_(), yo = equipo_(ssB).find(p => p.fileId === e.source.getId()); if (!yo) return;
    const bs = ssB.getSheetByName(GIRA.hoja); if (!bs) return;
    const shP = e.range.getSheet();
    const r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
    if (r0 === PERS.filaBoton && r1 === r0 && c0 === 1 && c1 === 1) {
      if (e.range.getValue() !== true) return;
      e.range.setValue(false);
      const g = nuevaGira_(bs, yo);
      reflejarGiras_([g], null);
      try { e.source.toast('Gira ' + g + ' creada con su primer show. Completá Artista y el nombre de la gira en la fila oscura.', 'Corta', 8); } catch (err) {}
      return;
    }
    if (r1 <= CFG.filaEncabezados) return;
    const encP = encab_(shP), encB = encab_(bs), cB = nm => encB.indexOf(nm) + 1;
    const f0 = Math.max(r0, CFG.filaEncabezados + 1), nR = r1 - f0 + 1;
    const v = shP.getRange(f0, 1, nR, encP.length).getValues();
    const cA = encP.indexOf(GIRA.colAdd), cG = encP.indexOf(GIRA.colGira), cI = encP.indexOf('ID');
    const nB = bs.getLastRow() - CFG.filaEncabezados; if (nB < 1) return;
    const vb = bs.getRange(CFG.filaEncabezados + 1, 1, nB, encB.length).getDisplayValues();
    const filaBase = (g, id) => {
      for (let k = 0; k < nB; k++) {
        const gg = vb[k][cB(GIRA.colGira) - 1].trim(), ii = vb[k][cB('ID') - 1].trim();
        if (id ? ii === id : (gg === g && !ii)) return CFG.filaEncabezados + 1 + k;
      }
      return 0;
    };
    const gids = [], nuevos = [];
    let cambio = false;
    v.forEach(r => {
      const g = String(r[cG] || '').trim(), id = String(r[cI] || '').trim(); if (!g) return;
      if (gids.indexOf(g) < 0) gids.push(g);
      if (!id && cA >= 0 && cA + 1 >= c0 && cA + 1 <= c1 && r[cA] === true) { nuevos.push(g); return; }
      const fb = filaBase(g, id); if (!fb) return;
      const perm = id ? GIRA.editShow : GIRA.editGira;
      let toc = false;
      for (let c = c0; c <= c1; c++) {
        const nm = encP[c - 1]; if ((perm.indexOf(nm) < 0 && !(id && esDetalle_(nm))) || !cB(nm)) continue;
        bs.getRange(fb, cB(nm)).setValue(r[c - 1]); toc = true;
      }
      if (toc) { bs.getRange(fb, cB('Última modificación')).setValue(new Date()); cambio = true; }
    });
    nuevos.forEach(g => agregarShowGira_(bs, g, yo));
    if (!cambio && !nuevos.length) return;
    SpreadsheetApp.flush();
    gids.forEach(g => { try { asegurarArchivosGira_(bs, g); } catch (err) { console.error(err); } });
    const cFP = encP.indexOf('Fecha') + 1, tocaFecha = cFP >= c0 && cFP <= c1;
    reflejarGiras_(gids, (nuevos.length || tocaFecha) ? null : yo);
    if (nuevos.length) { try { e.source.toast('Show sumado a la gira.', 'Corta', 5); } catch (err) {} }
  } finally { lock.releaseLock(); }
}

/** Menú "Crear archivos" parado en Giras: hoja de ruta de la gira, staff y, en un show, su liquidación. */
function crearArchivosGiraMenu_(sh, fila) {
  const ui = SpreadsheetApp.getUi(), enc = encab_(sh);
  const g = sh.getRange(fila, enc.indexOf(GIRA.colGira) + 1).getDisplayValue().trim();
  const id = sh.getRange(fila, enc.indexOf('ID') + 1).getDisplayValue().trim();
  if (!g) { ui.alert('Pará en la fila de una gira o de uno de sus shows.'); return; }
  const b = bloquesSh_(sh)[g];
  if (!b || !sh.getRange(b.header, enc.indexOf('Artista') + 1).getDisplayValue().trim()) { ui.alert('Cargá el Artista en la fila de la gira (' + g + ').'); return; }
  asegurarArchivosGira_(sh, g);
  let msg = 'Gira ' + g + ': hoja de ruta y Staff y seguro de cada show listos.';
  if (id) {
    const r = crearArchivosFila_(sh, fila, true);
    msg = r.error || ('Show ' + id + '. Creados: ' + (r.hechos.join(', ') || 'nada') + (r.salteados.length ? '\nNo creados: ' + r.salteados.join('; ') : ''));
  }
  try { reflejarGiras_([g], null); } catch (err) { console.error(err); }
  ui.alert(msg);
}

/** Borra una gira completa de la pestaña Giras (filas, archivos creados y eventos). Uso interno / pruebas. */
function borrarGira_(gid) {
  const ss = base_(), sh = ss.getSheetByName(GIRA.hoja), b = bloquesSh_(sh)[gid]; if (!b) return;
  const d = datosHoja_(ss, GIRA.hoja), props = propsP_();
  const filas = [b.header].concat(b.shows);
  const fids = [];
  filas.forEach(f => {
    const i = f - CFG.filaEncabezados - 1;
    ['Hoja de ruta', 'Staff y seguro', 'Contabilidad'].forEach(nm => { const x = fidDe_(d.urls[i][nm]); if (x && fids.indexOf(x) < 0) fids.push(x); });
    const id = idFila_(d, i);
    if (id) {
      const ev = props.getProperty('cal_' + id);
      if (ev) { try { CalendarApp.getCalendarById(CAL_ID).getEventById(ev).deleteEvent(); } catch (e) {} props.deleteProperty('cal_' + id); }
    }
  });
  fids.forEach(x => { try { DriveApp.getFileById(x).setTrashed(true); } catch (e) {} props.deleteProperty('acc_' + x); props.deleteProperty('conta_' + x); });
  sh.deleteRows(b.header, filas.length);
  sh.insertRowsAfter(sh.getMaxRows(), filas.length);
  agruparGiras_(sh);
  reflejarGiras_(null, null);
}

/** Pruebas: borra la gira de prueba (G01). */
function borrarGiraPrueba() { borrarGira_('G01'); console.log('Gira de prueba borrada.'); }
