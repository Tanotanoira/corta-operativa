/** Staff v3 (diciembre 2026)
 *  1. Requisito "Staff sonido" → "Staff sonidista" y nuevo "Staff monitorista" (con su columna de detalle).
 *  2. La planilla "Staff y seguro" de cada show es la única fuente del staff:
 *     puestos fijos (Productor de campo, Sonidista, Monitorista, Luces, Stage, Fotógrafo); el nombre se elige de la
 *     Base de staff y DNI, nacimiento y teléfono se completan solos. La Base se actualiza sola en cada sincronización:
 *     Resuelto (persona confirmada) / No (falta) / N/A ("No va") y el nombre en la columna de detalle.
 *  3. Road manager por artista (Listas, columna C): ve todos los shows y giras del artista en su planilla y carga
 *     los gastos en la pestaña "Gastos <Artista>"; pasan solos a la liquidación de cada fecha. No ve liquidaciones.
 */
const STF = {
  fila0: 9, nFilas: 22, nCols: 8,
  puestos: ['Productor de campo', 'Sonidista', 'Monitorista', 'Luces', 'Stage', 'Fotógrafo'],
  req: { 'Sonidista': 'Staff sonidista', 'Monitorista': 'Staff monitorista', 'Luces': 'Staff luces', 'Stage': 'Staff stage', 'Fotógrafo': 'Fotógrafo' },
  conf: ['Pendiente', 'Sí', 'No', 'No va'],
  hojaLista: '_staff',
  ayuda: 'Elegí la persona de la lista (sale de la Base de staff): DNI, nacimiento y teléfono se completan solos. Si no está, sumala a la Base de staff o con el formulario de alta. Confirmado: "Sí" cuando confirmó; "No va" si este show no lleva ese puesto. La Base se actualiza sola.',
  cerrados: ['Realizado', 'Cerrado', 'Cancelado'],
  urgenteDias: 30
};
const RM = { prefijo: 'Gastos ' };

function puestoDe_(rol) {
  const r = String(rol || '').trim().toLowerCase();
  if (!r) return '';
  if (r === 'productor de campo') return 'Productor de campo';
  if (r.indexOf('sonid') === 0 || r === 'operador de sonido' || r === 'sonido') return 'Sonidista';
  if (r.indexOf('monitor') === 0) return 'Monitorista';
  if (r.indexOf('luces') >= 0 || r.indexOf('ilumin') === 0) return 'Luces';
  if (r.indexOf('stage') === 0) return 'Stage';
  if (r.indexOf('fotógraf') === 0 || r.indexOf('fotograf') === 0) return 'Fotógrafo';
  return '';
}
/** Las planillas de staff venían en hora GMT: las fechas se corrían un día al escribirlas desde el script. */
function zonaBA_(ss) { if (ss.getSpreadsheetTimeZone() !== 'America/Argentina/Buenos_Aires') ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires'); }
function sepF_(ss) { return /^en/.test(ss.getSpreadsheetLocale()) ? ',' : ';'; }
function plata_(n) { return '$ ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

/* ---------- 1. Columnas: sonidista + monitorista ---------- */

function renombrarStaffCols_(sh) {
  if (!sh) return;
  const enc = encab_(sh);
  const r = (a, b) => { const c = enc.indexOf(a) + 1; if (c && enc.indexOf(b) < 0) sh.getRange(CFG.filaEncabezados, c).setValue(b); };
  r('Staff sonido', 'Staff sonidista'); r('Detalle Sonido', 'Detalle Sonidista');
}

function insertarMonitorista_(sh) {
  if (!sh) return;
  const enc = encab_(sh); if (enc.indexOf('Staff monitorista') >= 0) return;
  const cS = enc.indexOf('Staff sonidista') + 1; if (!cS) return;
  const cD = enc.indexOf('Detalle Sonidista') + 1;
  const tras = cD === cS + 1 ? cD : cS;
  sh.insertColumnAfter(tras);
  const d = tras + 1, nF = sh.getMaxRows() - CFG.filaEncabezados;
  sh.getRange(CFG.filaEncabezados, cS).copyTo(sh.getRange(CFG.filaEncabezados, d), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(CFG.filaEncabezados, d).setValue('Staff monitorista');
  const src = sh.getRange(CFG.filaEncabezados + 1, cS, nF, 1), dst = sh.getRange(CFG.filaEncabezados + 1, d, nF, 1);
  dst.clearContent();
  src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  sh.setColumnWidth(d, sh.getColumnWidth(cS));
  for (let k = 0; k < 3; k++) { try { if (sh.getColumnGroupDepth(d) > 0) sh.getRange(1, d, sh.getMaxRows(), 1).shiftColumnGroupDepth(-1); else break; } catch (e) { break; } }
  try { sh.showColumns(d); } catch (e) {}
}

/** Valor inicial de un requisito nuevo: No; los shows pasados / cerrados / terminados, N/A. */
function valoresReqNuevo_(ss, nombre) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  ['Shows', GIRA.hoja, PAGO.hoja, GIRA.hojaTerm].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const enc = encab_(sh), c = x => enc.indexOf(x) + 1;
    const n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1 || !c(nombre)) return;
    const v = sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length).getValues();
    sh.getRange(CFG.filaEncabezados + 1, c(nombre), n, 1).setValues(v.map(r => {
      const id = String(r[c('ID') - 1] || '').trim(), act = r[c(nombre) - 1];
      if (!id || act) return [act];
      const f = r[c('Fecha') - 1], est = String(r[c('Estado') - 1] || '');
      const pasado = (f instanceof Date && f < hoy) || STF.cerrados.indexOf(est) >= 0 || nm === PAGO.hoja || nm === GIRA.hojaTerm;
      return [pasado ? 'N/A' : 'No'];
    }));
  });
}

/** Una vez: columnas en la Base, planillas del equipo y plantilla; plantilla de staff; Listas; formulario. */
function configurarStaffV3() {
  const ss = base_();
  ['Shows', PAGO.hoja, GIRA.hoja, GIRA.hojaTerm, PERS.hojaTano].map(n => ss.getSheetByName(n)).filter(Boolean).forEach(sh => {
    try { renombrarStaffCols_(sh); insertarMonitorista_(sh); insertarDetalles_(sh); } catch (e) { console.error(sh.getName() + ': ' + e); }
  });
  SpreadsheetApp.flush();
  valoresReqNuevo_(ss, 'Staff monitorista');
  ['Shows', PAGO.hoja].forEach(nm => { const sh = ss.getSheetByName(nm); if (sh) formulasReq_(sh, REQUISITOS, CFG.filaEncabezados + 1, sh.getMaxRows() - CFG.filaEncabezados); });
  [GIRA.hoja, GIRA.hojaTerm].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const bl = bloquesSh_(sh); Object.keys(bl).forEach(g => bl[g].shows.forEach(f => formulasReq_(sh, GIRA.req, f, 1)));
  });
  const archivos = [];
  equipo_(ss).forEach(p => { if (p.fileId) archivos.push({ id: p.fileId, p: p }); });
  const tpl = propsP_().getProperty('persTpl'); if (tpl) archivos.push({ id: tpl, p: null });
  archivos.forEach(x => {
    try {
      const pss = SpreadsheetApp.openById(x.id);
      [PERS.hoja, PAGO.hoja, GIRA.hojaP, GIRA.hojaTerm].forEach(nm => {
        const sh = pss.getSheetByName(nm); if (!sh) return;
        renombrarStaffCols_(sh); insertarMonitorista_(sh); insertarDetalles_(sh);
      });
      if (x.p) { protegerPersonal_(x.id, x.p); protegerGirasPersonal_(pss); }
    } catch (e) { console.error(x.id + ': ' + e); }
  });
  // Listas: columna C = road manager del artista
  try {
    const l = ss.getSheetByName(LISTAS.hoja);
    if (l && l.getRange('C1').getDisplayValue() !== 'Road manager') {
      l.getRange('E1').setValue('Columna A: artistas del desplegable de Giras. B: partes iguales (Tano es una; vacío = reparto por %). C: road manager (del Equipo): ve todos los shows y giras del artista y carga sus gastos; no ve liquidaciones.')
        .setFontStyle('italic').setFontColor('#777777');
      l.getRange('C1').setValue('Road manager').setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff').setFontStyle('normal');
      l.getRange('B1').setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff').setFontStyle('normal');
      const n = l.getLastRow() - 1;
      if (n > 0) {
        const a = l.getRange(2, 1, n, 1).getDisplayValues().map(r => r[0].trim());
        const k = a.indexOf('La Grecia'); if (k >= 0) l.getRange(k + 2, 3).setValue('Jose');
      }
      const nombres = equipo_(ss).map(p => p.nombre);
      if (nombres.length) l.getRange('C2:C200').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(nombres, true).setAllowInvalid(true).build());
      l.setColumnWidth(3, 140);
    }
  } catch (e) { console.error('Listas: ' + e); }
  try { migrarStaffArchivo_(CFG.staffTpl); } catch (e) { console.error('plantilla staff: ' + e); }
  try {
    const id = PropertiesService.getDocumentProperties().getProperty('formStaffId');
    if (id) { const it = FormApp.openById(id).getItems(FormApp.ItemType.LIST).find(x => x.getTitle() === 'Rol habitual'); if (it) it.asListItem().setChoiceValues(ROLES); }
  } catch (e) { console.error('formulario: ' + e); }
  propsP_().setProperty('staffV3OK', '1');
  RM_CACHE_ = null;
  console.log('Staff v3 configurado.');
}

/* ---------- 2. Planillas de Staff y seguro ---------- */

function hojaStaffLista_(ss) {
  let l = ss.getSheetByName(STF.hojaLista);
  if (!l) { l = ss.insertSheet(STF.hojaLista); l.hideSheet(); }
  return l;
}
function hojaStaffShow_(ss) { return ss.getSheets().find(s => s.getName() !== STF.hojaLista); }

function listaStaff_(ss) {
  const staff = staffConNacionalidad_(ss).filter(r => String(r[0]).trim())
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'es'));
  const firma = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(staff)));
  return { staff: staff, firma: firma };
}

function refrescarListaStaff_(ss, L) {
  const pr = propsP_(), k = 'stl_' + ss.getId();
  if (pr.getProperty(k) === L.firma) return;
  const l = hojaStaffLista_(ss);
  l.clearContents();
  l.getRange(1, 1, 1, 9).setValues([['Nombre y apellido', 'DNI', 'Fecha de nacimiento', 'Rol habitual', 'Teléfono', 'Mail', 'Fijo / Freelance', 'Notas', NAC.enc]]);
  if (L.staff.length) {
    if (l.getMaxRows() < L.staff.length + 1) l.insertRowsAfter(l.getMaxRows(), L.staff.length + 1 - l.getMaxRows());
    l.getRange(2, 2, L.staff.length, 1).setNumberFormat('@');
    l.getRange(2, 3, L.staff.length, 1).setNumberFormat('dd/mm/yyyy');
    l.getRange(2, 1, L.staff.length, 9).setValues(L.staff);
  }
  pr.setProperty(k, L.firma);
}

/** Pasa una planilla de staff al formato nuevo (puestos fijos, desplegable, autocompletar, "No va"). Conserva lo cargado. */
function migrarStaffArchivo_(fid) {
  const ss = SpreadsheetApp.openById(fid), sh = hojaStaffShow_(ss), sep = sepF_(ss);
  zonaBA_(ss);
  const f0 = STF.fila0, n = STF.nFilas, lista = hojaStaffLista_(ss);
  const v = sh.getRange(f0, 1, n, STF.nCols).getValues();
  const fijos = {}, extras = [];
  v.forEach(r => {
    const p = puestoDe_(r[0]);
    const hayDatos = r.slice(1, 5).some(x => x !== '' && x !== null) || String(r[7] || '').trim() !== '';
    if (p && !fijos[p]) { fijos[p] = r; return; }
    if (/puesta en escena/i.test(String(r[0])) && !hayDatos) return;
    if (String(r[0]).trim() || hayDatos) extras.push(r);
  });
  const filas = STF.puestos.map(p => {
    const r = fijos[p] ? fijos[p].slice() : [p, '', '', '', '', 'Pendiente', 'Pendiente', ''];
    r[0] = p; if (!r[5]) r[5] = 'Pendiente'; if (!r[6]) r[6] = 'Pendiente';
    return r;
  }).concat(extras).slice(0, n);
  while (filas.length < n) filas.push(['', '', '', '', '', '', '', '']);
  const rg = sh.getRange(f0, 1, n, STF.nCols);
  // validación nueva antes de escribir (si no, un "No va" ya cargado hace fallar el setValues y se pierde la fila)
  sh.getRange(f0, 6, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STF.conf, true).setAllowInvalid(false).build());
  rg.clearContent();
  rg.setValues(filas);
  // DNI, nacimiento y teléfono se completan solos desde la lista (si se escribe a mano, queda lo escrito)
  const L = "'" + STF.hojaLista + "'!$A:$H";
  for (let k = 0; k < n; k++) {
    const f = f0 + k;
    [[3, 2], [4, 3], [5, 5]].forEach(x => {
      if (filas[k][x[0] - 1] !== '' && filas[k][x[0] - 1] !== null) return;
      sh.getRange(f, x[0]).setFormula(('=IF($B' + f + '="";"";IFERROR(VLOOKUP($B' + f + ';' + L + ';' + x[1] + ';FALSE);""))').replace(/;/g, sep));
    });
  }
  sh.getRange(f0, 4, n, 1).setNumberFormat('dd/mm/yyyy');
  sh.getRange(f0, 2, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(lista.getRange('A2:A1000'), true).setAllowInvalid(true)
    .setHelpText('Elegí de la Base de staff. Si no está, cargala en la Base de staff o con el formulario de alta.').build());
  sh.getRange(f0, 6, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STF.conf, true).setAllowInvalid(false).build());
  sh.getRange('A7').setValue(STF.ayuda);
  // "No va" en gris
  const reglas = sh.getConditionalFormatRules();
  if (!reglas.some(r => { try { return r.getBooleanCondition().getCriteriaValues()[0] === 'No va'; } catch (e) { return false; } })) {
    reglas.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('No va').setBackground('#EEEEEE').setFontColor('#777777')
      .setRanges([sh.getRange(f0, 6, n, 1)]).build());
    sh.setConditionalFormatRules(reglas);
  }
  propsP_().setProperty('stv3_' + fid, '1');
}

/** Lee la planilla de staff de un show y deja la Base al día. Devuelve true si cambió algo. */
function staffDeShow_(sh, enc, fila, fid, L) {
  const c = nm => enc.indexOf(nm) + 1;
  if (!propsP_().getProperty('stv3_' + fid)) migrarStaffArchivo_(fid);
  const ss = SpreadsheetApp.openById(fid), st = hojaStaffShow_(ss);
  zonaBA_(ss);
  refrescarListaStaff_(ss, L);
  try { textoSeguroConNac_(ss, st, fid); } catch (e) { console.error('nacionalidad ' + fid + ': ' + e); }
  // encabezado igual a la Base
  const gd = nm => c(nm) ? sh.getRange(fila, c(nm)).getDisplayValue().trim() : '';
  const ciudad = gd('Ciudad'), venue = (gd('Evento / Venue') || 'A confirmar') + (ciudad && ciudad !== 'A confirmar' ? ' (' + ciudad + ')' : '');
  const fv = sh.getRange(fila, c('Fecha')).getValue();
  const enc3 = st.getRange('B3:H3').getDisplayValues()[0];
  if (enc3[0] !== gd('ID')) st.getRange('B3').setValue(gd('ID'));
  if (enc3[2] !== gd('Artista')) st.getRange('D3').setValue(gd('Artista'));
  if (enc3[4] !== venue) st.getRange('F3').setValue(venue);
  if (fv instanceof Date) { if (enc3[6] !== Utilities.formatDate(fv, 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy')) st.getRange('H3').setValue(fv).setNumberFormat('dd/mm/yyyy'); }
  else if (enc3[6] !== 'A confirmar') st.getRange('H3').setValue('A confirmar');
  // banda y management que van siempre con el artista (Listas, columna D)
  try { if (asegurarFijos_(ss, st, gd('Artista'), L)) { SpreadsheetApp.flush(); CacheService.getScriptCache().remove('stf_' + fid); } } catch (e) { console.error('fijos ' + gd('ID') + ': ' + e); }
  // puestos → requisitos
  // un puesto puede tener varias personas (p. ej. dos de stage): Resuelto si hay al menos una confirmada y nadie pendiente
  const v = st.getRange(STF.fila0, 1, STF.nFilas, STF.nCols).getDisplayValues(), grupos = {}, res = {};
  v.forEach(r => {
    const rq = STF.req[puestoDe_(r[0])]; if (!rq) return;
    (grupos[rq] = grupos[rq] || []).push({ nom: r[1].trim(), conf: r[5].trim() });
  });
  Object.keys(grupos).forEach(rq => {
    const g = grupos[rq], conNom = g.filter(x => x.nom);
    if (!conNom.length) { res[rq] = g.some(x => x.conf === 'No va') ? ['N/A', 'No va'] : ['No', '']; return; }
    const ok = conNom.filter(x => x.conf === 'Sí'), pend = conNom.filter(x => x.conf !== 'Sí' && x.conf !== 'No va');
    const det = conNom.filter(x => x.conf !== 'No va').map(x => x.nom + (x.conf === 'Sí' ? '' : x.conf === 'No' ? ' (dijo que no: buscar otra persona)' : ' (sin confirmar)')).join(' · ');
    res[rq] = [ok.length && !pend.length ? 'Resuelto' : 'No', det];
  });
  let cambio = false;
  Object.keys(res).forEach(rq => {
    const cR = c(rq), cD = c(nombreDetalle_(rq));
    if (cR) { const x = sh.getRange(fila, cR); if (x.getDisplayValue() !== res[rq][0]) { x.setValue(res[rq][0]); cambio = true; } }
    if (cD) { const x = sh.getRange(fila, cD); if (x.getDisplayValue() !== res[rq][1]) { x.setValue(res[rq][1]); cambio = true; } }
  });
  if (cambio && c('Última modificación')) sh.getRange(fila, c('Última modificación')).setValue(new Date());
  return cambio;
}

/** Shows y fechas de gira que vienen (no cerrados): la Base toma el staff de su planilla. */
function sincronizarStaff_() {
  try { configurarNacionalidad_(); } catch (e) { console.error('nacionalidad: ' + e); }
  const ss = base_(), L = listaStaff_(ss), hoy = soloDia_(new Date());
  [ss.getSheetByName('Shows'), ss.getSheetByName(GIRA.hoja)].forEach(sh => {
    if (!sh) return;
    const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1, n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1) return;
    const rg = sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length), vals = rg.getValues(), disp = rg.getDisplayValues();
    for (let i = 0; i < n; i++) {
      const id = String(disp[i][c('ID') - 1] || '').trim(); if (!id) continue;
      if (STF.cerrados.indexOf(String(disp[i][c('Estado') - 1] || '').trim()) >= 0) continue;
      const fe = vals[i][c('Fecha') - 1]; if (fe instanceof Date && soloDia_(fe) < hoy) continue;
      const fila = CFG.filaEncabezados + 1 + i, fid = idDeLink_(sh.getRange(fila, c('Staff y seguro'))); if (!fid) continue;
      try { staffDeShow_(sh, enc, fila, fid, L); CacheService.getScriptCache().remove('stf_' + fid); staffApp_(fid); } catch (e) { console.error('staff ' + id + ': ' + e); } // deja la caché de la app al día
    }
  });
}

/** Lunes: a Tano, los puestos de staff sin cubrir; arriba los urgentes (30 días o menos). */
function resumenStaffMail_(ss) {
  const hoy = soloDia_(new Date()), urg = [], prox = [], reqs = Object.keys(STF.req).map(p => STF.req[p]);
  [ss.getSheetByName('Shows'), ss.getSheetByName(GIRA.hoja)].forEach(sh => {
    if (!sh) return;
    const enc = encab_(sh), c = nm => enc.indexOf(nm) + 1, n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1) return;
    const rg = sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length), vals = rg.getValues(), disp = rg.getDisplayValues();
    for (let i = 0; i < n; i++) {
      const g = nm => c(nm) ? String(disp[i][c(nm) - 1] || '').trim() : '';
      if (!g('ID') || STF.cerrados.indexOf(g('Estado')) >= 0) continue;
      const fe = vals[i][c('Fecha') - 1]; if (!(fe instanceof Date)) continue;
      const dias = Math.round((soloDia_(fe) - hoy) / 86400000); if (dias < 0) continue;
      const faltan = reqs.filter(r => c(r) && OK_REQ.indexOf(g(r)) < 0).map(r => ETIQ_REQ[r] || r);
      if (!faltan.length) continue;
      const fid = idDeLink_(sh.getRange(CFG.filaEncabezados + 1 + i, c('Staff y seguro')));
      const txt = '<b>' + g('ID') + ' · ' + g('Artista') + ' · ' + (g('Evento / Venue') || 'A confirmar') + '</b> · ' + fmt_(fe) + ' (' + dias + ' días)<br>Falta: ' + faltan.join(', ') +
        (fid ? ' · <a href="https://docs.google.com/spreadsheets/d/' + fid + '/edit">Staff y seguro</a>' : '');
      (dias <= STF.urgenteDias ? urg : prox).push({ d: dias, t: txt });
    }
  });
  if (!urg.length && !prox.length) return;
  const orden = a => a.sort((x, y) => x.d - y.d).map(x => x.t).join('<br><br>');
  MailApp.sendEmail({
    to: OWNER,
    subject: '[Corta] Staff por confirmar' + (urg.length ? ' · ' + urg.length + ' urgente' + (urg.length > 1 ? 's' : '') : ''),
    htmlBody: '<div style="font-family:Arial;font-size:14px;line-height:1.5">' +
      (urg.length ? '<span style="color:#b3261e"><b>URGENTE (' + STF.urgenteDias + ' días o menos: pasajes, traslados, seguros)</b></span><br><br>' + orden(urg) + '<br><br>' : '') +
      (prox.length ? '<b>Más adelante</b><br><br>' + orden(prox) : '') +
      '<br><br><small>Se completa en la planilla de Staff y seguro de cada show; la Base se actualiza sola.</small></div>',
    name: 'Corta Producciones'
  });
}

/* ---------- 3. Road manager y gastos ---------- */

let RM_CACHE_ = null;
/** { 'la grecia': { art: 'La Grecia', rm: 'Jose' } } desde Listas (columna C). */
function roadManagers_() {
  if (RM_CACHE_) return RM_CACHE_;
  RM_CACHE_ = {};
  try {
    const sh = base_().getSheetByName(LISTAS.hoja), n = sh ? sh.getLastRow() - 1 : 0;
    if (n > 0 && sh.getRange('C1').getDisplayValue() === 'Road manager') sh.getRange(2, 1, n, 3).getDisplayValues().forEach(r => {
      const a = r[0].trim(), p = r[2].trim(); if (a && p) RM_CACHE_[a.toLowerCase()] = { art: a, rm: p };
    });
  } catch (e) { console.error('road managers: ' + e); }
  return RM_CACHE_;
}
function rmDe_(artista) { const x = roadManagers_()[String(artista || '').trim().toLowerCase()]; return x ? x.rm : ''; }

function asegurarGastosRM_(pss, art) {
  const nombre = RM.prefijo + art;
  let sh = pss.getSheetByName(nombre);
  if (sh) return sh;
  sh = pss.insertSheet(nombre);
  sh.getRange('A1').setValue('GASTOS · ' + art.toUpperCase()).setFontWeight('bold').setFontSize(14);
  sh.getRange('A2').setValue('Un gasto por fila: elegí el show, poné concepto, monto y quién lo pagó. Se suma solo a la liquidación de esa fecha.')
    .setFontStyle('italic').setFontColor('#777777');
  sh.getRange(3, 1, 1, 7).setValues([['Show', 'Concepto', 'Monto', 'Pagado por', 'Fecha del gasto', 'Comprobante (link)', 'Notas']])
    .setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  sh.setFrozenRows(3);
  [260, 220, 110, 140, 120, 220, 220].forEach((w, k) => sh.setColumnWidth(k + 1, w));
  sh.getRange('C4:C1000').setNumberFormat('"$ "#,##0');
  sh.getRange('E4:E1000').setNumberFormat('dd/mm/yyyy')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(true).build());
  return sh;
}

/** Opciones del desplegable: "S17 · 05/01 · Medio y Medio", de todos los shows y fechas de gira del artista. */
function opcionesGastos_(ss, art) {
  const out = [];
  ['Shows', GIRA.hoja, PAGO.hoja, GIRA.hojaTerm].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const enc = encab_(sh), c = x => enc.indexOf(x) + 1, n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1 || !c('Artista')) return;
    const rg = sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length), v = rg.getValues(), d = rg.getDisplayValues();
    for (let i = 0; i < n; i++) {
      const id = String(d[i][c('ID') - 1] || '').trim();
      if (!/^S\d+$/i.test(id) || String(d[i][c('Artista') - 1] || '').trim().toLowerCase() !== art.toLowerCase()) continue;
      const f = v[i][c('Fecha') - 1];
      out.push({ t: f instanceof Date ? f.getTime() : 9e15, s: id + ' · ' + (f instanceof Date ? Utilities.formatDate(f, 'America/Argentina/Buenos_Aires', 'dd/MM/yy') : 'sin fecha') + ' · ' + (String(d[i][c('Evento / Venue') - 1] || '').trim() || 'A confirmar') });
    }
  });
  return out.sort((a, b) => a.t - b.t).map(x => x.s);
}

/** Escribe el total de gastos del road manager en la liquidación del show (en la tabla de gastos). */
function escribirGastoLiq_(id, x, rm) {
  const ss = base_();
  let link = null;
  ['Shows', PAGO.hoja, GIRA.hoja, GIRA.hojaTerm].some(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return false;
    const enc = encab_(sh), cI = enc.indexOf('ID') + 1, cC = enc.indexOf('Contabilidad') + 1, n = sh.getLastRow() - CFG.filaEncabezados;
    if (!cI || !cC || n < 1) return false;
    const k = sh.getRange(CFG.filaEncabezados + 1, cI, n, 1).getDisplayValues().map(r => r[0].trim()).indexOf(id); if (k < 0) return false;
    const cel = sh.getRange(CFG.filaEncabezados + 1 + k, cC), url = urlCelda_(cel.getRichTextValue(), cel.getFormula()), fid = fidDe_(url);
    if (fid) link = { fid: fid, url: url };
    return true;
  });
  if (!link) return false;
  const t = hojaLiq_(link.fid, link.url); if (!t) return false;
  const v = t.getRange(1, 1, 60, 5).getDisplayValues();
  const h = v.findIndex((r, k) => k > 8 && r[0].trim() === 'Concepto'); if (h < 0) return false;
  let fin = v.findIndex((r, k) => k > h && /^total/i.test(r[0].trim())); if (fin < 0) fin = Math.min(h + 15, 59);
  const etiqueta = 'Gastos cargados por ' + rm + ' (road manager)';
  let k = -1;
  for (let r = h + 1; r < fin; r++) if (v[r][0].trim() === etiqueta) { k = r; break; }
  if (k < 0) {
    if (!x.lineas.length) return true; // nada que escribir
    for (let r = h + 1; r < fin; r++) if (!v[r][0].trim() && !v[r][1].trim()) { k = r; break; }
  }
  if (k < 0) { console.error('Liquidación de ' + id + ': no hay fila libre para los gastos de ' + rm); return false; }
  const fila = k + 1, conTipo = v[h][2].trim() === 'Tipo';
  t.getRange(fila, 1).setValue(etiqueta);
  t.getRange(fila, 2).setValue(x.sum).setNumberFormat('"$ "#,##0').setNote(x.lineas.join('\n'));
  if (conTipo) t.getRange(fila, 3, 1, 3).setValues([['Otro gasto', rm, 'Detalle en la nota del monto']]);
  else t.getRange(fila, 3).setValue(rm + ' · detalle en la nota del monto');
  return true;
}

/** Suma los gastos por show y actualiza solo las liquidaciones que cambiaron. */
function recalcularGastos_(pss, sh, art, rm) {
  const n = sh.getLastRow() - 3, rows = n > 0 ? sh.getRange(4, 1, n, 7).getValues() : [];
  const porId = {};
  rows.forEach(r => {
    const m = /^(S\d+)/i.exec(String(r[0] || '').trim()); if (!m) return;
    const monto = num_(r[2]), conc = String(r[1] || '').trim(); if (!monto && !conc) return;
    const id = m[1].toUpperCase(), x = porId[id] = porId[id] || { sum: 0, lineas: [] };
    x.sum += monto;
    x.lineas.push((conc || 'Gasto') + ': ' + plata_(monto) + (String(r[3] || '').trim() ? ' (pagó ' + String(r[3]).trim() + ')' : '') +
      (r[4] instanceof Date ? ' · ' + Utilities.formatDate(r[4], 'America/Argentina/Buenos_Aires', 'dd/MM') : ''));
  });
  const pr = propsP_(), kIds = 'gstIds_' + pss.getId() + '_' + art;
  const prev = (pr.getProperty(kIds) || '').split(',').filter(Boolean);
  const ids = Object.keys(porId).concat(prev.filter(x => !porId[x]));
  const pend = [];
  ids.forEach(id => {
    const x = porId[id] || { sum: 0, lineas: [] }, firma = x.sum + '|' + x.lineas.join('¦'), k = 'gst_' + id;
    if (pr.getProperty(k) === firma) return;
    let ok = false; try { ok = escribirGastoLiq_(id, x, rm); } catch (e) { console.error('gastos ' + id + ': ' + e); }
    if (ok) pr.setProperty(k, firma); else if (x.lineas.length) pend.push(id);
  });
  pr.setProperty(kIds, Object.keys(porId).concat(pend.filter(x => !porId[x])).join(','));
  return pend;
}

/** onEdit de la pestaña "Gastos <Artista>" en la planilla del road manager. */
function alEditarGastos_(e) {
  try { subirVer_('gst'); } catch (err) {} // Fase 1: los gastos viven 6 h en la caché; editar la planilla a mano la renueva
  const sh = e.range.getSheet(), art = sh.getName().slice(RM.prefijo.length), rm = rmDe_(art);
  if (!rm || e.range.getLastRow() < 4) return;
  const lock = lockEspera_(e.source); if (!lock) return;
  try {
    const pend = recalcularGastos_(e.source, sh, art, rm);
    if (pend.length) { try { e.source.toast('Guardado. ' + pend.join(', ') + ' todavía no tiene liquidación: se suma apenas Tano la cree.', 'Corta', 8); } catch (err) {} }
  } finally { lock.releaseLock(); }
}

/** En cada sincronización: pestaña de gastos y desplegable de cada road manager, y gastos al día. */
function sincronizarRoadManagers_() {
  const ss = base_(), rms = roadManagers_(), eq = equipo_(ss);
  Object.keys(rms).forEach(k => {
    const x = rms[k], p = eq.find(q => q.nombre.toLowerCase() === x.rm.toLowerCase()); if (!p || !p.fileId) return;
    try {
      const pss = SpreadsheetApp.openById(p.fileId), sh = asegurarGastosRM_(pss, x.art);
      const ops = opcionesGastos_(ss, x.art);
      if (ops.length) sh.getRange('A4:A1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ops, true).setAllowInvalid(true).build());
      recalcularGastos_(pss, sh, x.art, x.rm);
    } catch (e) { console.error('road manager ' + x.rm + ': ' + e); }
  });
}
