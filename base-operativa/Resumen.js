/** Resumen de liquidaciones (solo Tano), en la carpeta privada de Contabilidad.
 *  Lee todas las liquidaciones linkeadas en la Base y arma:
 *   - Detalle: una fila por show, fecha a fecha.
 *   - Corta (Tano): lo que le queda solo a Corta Producciones.
 *   - Por persona: lo que le queda a cada responsable del equipo en sus shows.
 *   - Productora total: el resultado completo de la productora (Corta + responsables) + comisiones de Management.
 *  Subtotales por mes y total por año. Se actualiza todos los días y desde el menú.
 */
const RES_NOMBRE = 'Corta – Resumen de liquidaciones';

function valorPorEtiqueta_(sh, etiquetas) {
  const v = sh.getRange(1, 7, 40, 2).getValues(); // columnas G:H
  for (let k = 0; k < v.length; k++) {
    const et = String(v[k][0] || '').trim();
    if (etiquetas.indexOf(et) >= 0) return v[k][1];
  }
  return null;
}
function num_(x) { return typeof x === 'number' ? x : (Number(String(x || '').replace(/[^\d,-]/g, '').replace(',', '.')) || 0); }

function datosResumen_() {
  const d0 = datosBase_(), tn = tanoNom_(personas_(d0.ss)), filas = [];
  [d0, datosTerminados_(d0.ss), datosHoja_(d0.ss, GIRA.hoja), datosHoja_(d0.ss, GIRA.hojaTerm)].filter(Boolean).forEach(d => d.vals.forEach((_, i) => {
    const id = idFila_(d, i); if (!id) return;
    const fid = fidDe_(d.urls[i]['Contabilidad']); if (!fid) return;
    const gd = nm => String(d.disp[i][d.enc.indexOf(nm)] || '').trim();
    const tipo = gd('Tipo'), resp = gd('Responsable'), seg = gd('2° responsable');
    let sh; try { sh = hojaLiq_(fid, d.urls[i]['Contabilidad']); } catch (e) { return; } // en giras: la pestaña del show
    if (!sh) return;
    let total = 0, corta = 0, paraResp = 0, paraSeg = num_(valorPorEtiqueta_(sh, ['Para 2° responsable']));
    if (tipo === 'Management') {
      total = num_(valorPorEtiqueta_(sh, ['Comisión Corta']));
      const neta = valorPorEtiqueta_(sh, ['Comisión neta para Corta']);
      corta = neta !== null ? num_(neta) : total - paraSeg;
    } else {
      total = num_(valorPorEtiqueta_(sh, ['Resultado productora', 'Resultado Corta']));
      const c = valorPorEtiqueta_(sh, ['Para Corta Producciones']);
      const esTano = !resp || resp.toLowerCase() === tn;
      corta = c !== null ? num_(c) : (esTano ? total - paraSeg : (total - paraSeg) * 0.3);
      const pr = valorPorEtiqueta_(sh, ['Para la responsable']);
      paraResp = esTano ? 0 : (pr !== null ? num_(pr) : total - paraSeg - corta);
    }
    const f = d.vals[i][d.enc.indexOf('Fecha')];
    filas.push({ fecha: f instanceof Date ? f : null, fechaTxt: gd('Fecha'), id: id, artista: gd('Artista'), evento: gd('Evento / Venue'),
      tipo: tipo, resp: resp, seg: seg, total: total, corta: corta, paraResp: paraResp, paraSeg: paraSeg,
      pago: d.enc.indexOf(PAGO.col) >= 0 ? gd(PAGO.col) : '', url: d.urls[i]['Contabilidad'] });
  }));
  filas.sort((a, b) => (a.fecha ? a.fecha.getTime() : 9e15) - (b.fecha ? b.fecha.getTime() : 9e15));
  return { filas: filas, tn: tn, equipo: equipo_(d0.ss) };
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Arma una tabla con subtotal por mes y total por año. cols: [{t, f}] ; monto: fila => número */
function tablaConTotales_(filas, cols, monto) {
  const out = [], marcas = [];
  let mesAct = null, anioAct = null, subMes = 0, subAnio = 0, total = 0;
  const vacio = () => cols.map(() => '');
  const cerrarMes = () => { if (mesAct === null) return; const r = vacio(); r[0] = 'Subtotal ' + mesAct; r[r.length - 1] = subMes; out.push(r); marcas.push({ fila: out.length, tipo: 'mes' }); subMes = 0; };
  const cerrarAnio = () => { if (anioAct === null) return; const r = vacio(); r[0] = 'TOTAL ' + anioAct; r[r.length - 1] = subAnio; out.push(r); marcas.push({ fila: out.length, tipo: 'anio' }); subAnio = 0; };
  filas.forEach(x => {
    const anio = x.fecha ? String(x.fecha.getFullYear()) : 'Sin fecha';
    const mes = x.fecha ? MESES[x.fecha.getMonth()] + ' ' + anio : 'Sin fecha';
    if (mes !== mesAct) { cerrarMes(); if (anio !== anioAct) { cerrarAnio(); anioAct = anio; } mesAct = mes; }
    const m = monto(x);
    out.push(cols.map(c => c.f(x, m)));
    subMes += m; subAnio += m; total += m;
  });
  cerrarMes(); cerrarAnio();
  return { filas: out, marcas: marcas, total: total };
}

function escribirTabla_(ss, nombre, titulo, cols, filas, monto) {
  let sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  sh.clear(); sh.setHiddenGridlines(true);
  sh.getRange(1, 1).setValue(titulo).setFontWeight('bold').setFontSize(13).setFontColor(CFG.naranja);
  sh.getRange(2, 1).setValue('Actualizado: ' + Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm') + ' · Se arma solo desde las liquidaciones de la Base.').setFontColor('#777777').setFontStyle('italic');
  sh.getRange(4, 1, 1, cols.length).setValues([cols.map(c => c.t)]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  sh.setFrozenRows(4);
  const t = tablaConTotales_(filas, cols, monto);
  if (t.filas.length) {
    sh.getRange(5, 1, t.filas.length, cols.length).setValues(t.filas);
    sh.getRange(5, cols.length, t.filas.length, 1).setNumberFormat('"$ "#,##0');
    sh.getRange(5, 1, t.filas.length, 1).setNumberFormat('dd/mm/yyyy');
    t.marcas.forEach(mk => {
      const r = sh.getRange(4 + mk.fila, 1, 1, cols.length).setFontWeight('bold');
      r.setBackground(mk.tipo === 'anio' ? '#FFE3D6' : '#F3F3F3');
    });
  }
  const fin = 5 + t.filas.length + 1;
  sh.getRange(fin, 1).setValue('TOTAL GENERAL').setFontWeight('bold');
  sh.getRange(fin, cols.length).setValue(t.total).setNumberFormat('"$ "#,##0').setFontWeight('bold');
  sh.autoResizeColumns(1, cols.length);
  return sh;
}

function archivoResumen_() {
  const props = propsP_(), id = props.getProperty('resumenId');
  if (id) { try { if (!DriveApp.getFileById(id).isTrashed()) return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create(RES_NOMBRE);
  ss.setSpreadsheetLocale(base_().getSpreadsheetLocale());
  ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires');
  DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(CFG.carpetaConta));
  props.setProperty('resumenId', ss.getId());
  return ss;
}

function actualizarResumen() {
  const r = datosResumen_(), ss = archivoResumen_();
  const fecha = { t: 'Fecha', f: x => x.fecha || x.fechaTxt };
  const base = [fecha, { t: 'ID', f: x => x.id }, { t: 'Artista', f: x => x.artista }, { t: 'Evento / Venue', f: x => x.evento }, { t: 'Tipo', f: x => x.tipo }];

  // Detalle completo
  const det = ss.getSheetByName('Detalle') || ss.insertSheet('Detalle', 0);
  det.clear(); det.setHiddenGridlines(true);
  det.getRange(1, 1).setValue('DETALLE DE LIQUIDACIONES').setFontWeight('bold').setFontSize(13).setFontColor(CFG.naranja);
  const enc = ['Fecha', 'ID', 'Artista', 'Evento / Venue', 'Tipo', 'Responsable', '2° responsable', 'Total productora', 'Para Corta', 'Para responsable', 'Para 2°', 'Estado de pago', 'Liquidación'];
  det.getRange(3, 1, 1, enc.length).setValues([enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  det.setFrozenRows(3);
  if (r.filas.length) {
    det.getRange(4, 1, r.filas.length, enc.length).setValues(r.filas.map(x =>
      [x.fecha || x.fechaTxt, x.id, x.artista, x.evento, x.tipo, x.resp, x.seg, x.total, x.corta, x.paraResp, x.paraSeg, x.pago, x.url ? '=HYPERLINK("' + x.url + '";"Abrir")' : '']));
    det.getRange(4, 1, r.filas.length, 1).setNumberFormat('dd/mm/yyyy');
    det.getRange(4, 8, r.filas.length, 4).setNumberFormat('"$ "#,##0');
  }
  det.autoResizeColumns(1, enc.length);

  // Solo Corta
  escribirTabla_(ss, 'Corta (Tano)', 'LO QUE LE QUEDA A CORTA PRODUCCIONES', base.concat([{ t: 'Para Corta', f: (x, m) => m }]), r.filas, x => x.corta);

  // Productora total
  escribirTabla_(ss, 'Productora total', 'RESULTADO TOTAL DE LA PRODUCTORA (Corta + responsables)', base.concat([{ t: 'Total productora', f: (x, m) => m }]), r.filas, x => x.total);

  // Por persona (una pestaña por integrante)
  r.equipo.forEach(p => {
    const nom = p.nombre.toLowerCase();
    const suyas = r.filas.filter(x => x.resp.toLowerCase() === nom || x.seg.toLowerCase() === nom);
    const monto = x => (x.resp.toLowerCase() === nom ? x.paraResp : 0) + (x.seg.toLowerCase() === nom ? x.paraSeg : 0);
    escribirTabla_(ss, 'Persona – ' + p.nombre, 'LO QUE LE QUEDA A ' + p.nombre.toUpperCase() + ' (como Responsable o fijo de 2° responsable)',
      base.concat([{ t: 'Rol', f: x => x.resp.toLowerCase() === nom ? 'Responsable' : '2° responsable' }, { t: 'Para ' + p.nombre, f: (x, m) => m }]), suyas, monto);
  });

  const sobra = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (sobra && ss.getSheets().length > 1) ss.deleteSheet(sobra);
  return ss.getUrl();
}

function actualizarResumenMenu() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'actualizarResumen'))
    ScriptApp.newTrigger('actualizarResumen').timeBased().everyDays(1).atHour(7).create();
  const url = actualizarResumen();
  const html = HtmlService.createHtmlOutput('<p style="font-family:Arial">Resumen actualizado (solo vos lo ves):</p><p><a href="' + url + '" target="_blank">Abrir resumen de liquidaciones</a></p>').setWidth(420).setHeight(120);
  SpreadsheetApp.getUi().showModalDialog(html, 'Resumen de liquidaciones');
}
