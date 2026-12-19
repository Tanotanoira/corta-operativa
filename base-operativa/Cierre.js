/** Finalizados y Contabilidad (app).
 *  - Finalizados: shows que ya pasaron. Las fechas de una gira aparecen recién cuando terminó la gira entera:
 *    todos sus shows pasaron y el último día de la hoja de ruta (la vuelta) también.
 *  - Cobro de cada show: Sin cobrar / Parcial / Cobrado + notas (qué se pagó, qué falta). Pestaña "Cobros" de la Base.
 *    Tano, y el responsable de una producción (no management) en sus shows: la misma regla que las liquidaciones.
 *  - Las filas de ejemplo (artista que empieza con "EJEMPLO") no se muestran.
 *  - Contabilidad (solo Tano): sale de la pestaña Detalle del "Resumen de liquidaciones" (se arma solo todos los días).
 */
const CIERRE = {
  hoja: 'Cobros', enc: ['ID', 'Artista', 'Evento / Venue', 'Fecha', 'Cobro', 'Notas', 'Actualizó', 'Cuándo'],
  estados: ['Sin cobrar', 'Parcial', 'Cobrado'], meses: 18
};

function hojaCobros_(ss, crear) {
  let h = ss.getSheetByName(CIERRE.hoja);
  if (!h && crear) {
    h = ss.insertSheet(CIERRE.hoja);
    h.getRange(1, 1, 1, CIERRE.enc.length).setValues([CIERRE.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1); h.getRange('A:C').setNumberFormat('@'); h.getRange('F:F').setNumberFormat('@'); h.setColumnWidth(3, 220); h.setColumnWidth(6, 360);
    h.getRange('E2:E1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CIERRE.estados, true).setAllowInvalid(false).build());
  }
  return h;
}
/** {ID: {v, notas, quien, cuando, fila}} */
function leerCobros_(ss) {
  const h = hojaCobros_(ss, false), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, CIERRE.enc.length).getDisplayValues().forEach((r, k) => {
    if (r[0].trim()) out[r[0].trim()] = { v: CIERRE.estados.indexOf(r[4].trim()) >= 0 ? r[4].trim() : 'Sin cobrar', notas: r[5], quien: r[6], cuando: r[7], fila: k + 2 };
  });
  return out;
}

/** Último día de cada gira según la hoja de ruta de la app: {G01: 'aaaa-mm-dd'} */
function finHojaGiras_(ss) {
  const out = {}, todo = leerHdr_(ss);
  Object.keys(todo).forEach(k => { if (!/^G\d+$/.test(k)) return; Object.keys(todo[k]).forEach(p => { const d = todo[k][p].d; if (d && d.fecha && (!out[k] || d.fecha > out[k])) out[k] = d.fecha; }); });
  return out;
}

function finalizadosApp_(ss, yo, pre) {
  const nom = yo.nombre.toLowerCase(), hoy = soloDia_(new Date()), hoyIso = Utilities.formatDate(hoy, APP.tz, 'yyyy-MM-dd');
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - CIERRE.meses, 1), iso = f => Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd');
  const cobros = leerCobros_(ss), tanoL = tanoP_(ss).nombre.toLowerCase(), finHdr = finHojaGiras_(ss), filas = [], giras = {};
  const fuentes = [[(pre && pre.dS) || datosBase_(), false], [datosTerminados_(ss), false], [(pre && pre.dG) || datosHoja_(ss, GIRA.hoja), true], [datosHoja_(ss, GIRA.hojaTerm), true]]; // reusa lo que ya leyó datosApp_
  fuentes.forEach(([d, esGira]) => {
    if (!d) return;
    d.vals.forEach((_, i) => {
      const g = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
      const id = idFila_(d, i);
      if (esGira && !id) { const gid = giraFila_(d, i); giras[gid] = giras[gid] || { nombre: g('Evento / Venue'), fechas: [] }; giras[gid].nombre = g('Evento / Venue') || giras[gid].nombre; return; }
      if (!id || g('Estado') === 'Cancelado' || /^ejemplo/i.test(g('Artista'))) return;
      if (!yo.esTano && asignados_(d, i).indexOf(nom) < 0) return;
      const f = d.vals[i][d.enc.indexOf('Fecha')]; if (!(f instanceof Date)) return;
      const gid = esGira ? giraFila_(d, i) : '';
      if (gid) (giras[gid] = giras[gid] || { nombre: '', fechas: [] }).fechas.push(iso(f));
      if (soloDia_(f) >= hoy && !gid) return;
      if (f < desde) return;
      const tipo = esGira ? 'Gira' : g('Tipo');
      const o = { id: id, gira: gid, fecha: iso(f), artista: g('Artista'), venue: g('Evento / Venue'), ciudad: g('Ciudad'), tipo: tipo,
        cat: ['Producción', 'Booking'].indexOf(tipo) >= 0 ? 'Corta Producciones' : (g('Artista') || 'Sin artista') };
      if (yo.esTano || liquidacionVisible_(d, i, yo, tanoL)) { const c = cobros[id] || {}; Object.assign(o, { liq: true, conta: d.urls[i]['Contabilidad'] || '', cobro: c.v || 'Sin cobrar', notas: c.notas || '', quien: c.quien || '' }, yo.esTano ? { pago: g(PAGO.col), arreglo: g('Arreglo') } : {}); }
      filas.push(o);
    });
  });
  // giras: solo cuando terminaron todos los shows y la vuelta de la hoja de ruta
  const fin = {};
  Object.keys(giras).forEach(k => { const fs = giras[k].fechas.concat(finHdr[k] ? [finHdr[k]] : []).sort(); fin[k] = fs.length ? fs[fs.length - 1] : ''; });
  return { giras: Object.keys(giras).reduce((o, k) => { o[k] = { nombre: giras[k].nombre, fin: fin[k] }; return o; }, {}),
    shows: filas.filter(x => !x.gira || (fin[x.gira] && fin[x.gira] < hoyIso)).sort((a, b) => a.fecha < b.fecha ? 1 : -1) };
}

/** op: {show, base: {v, notas}, cambios: {v?, notas?}}  Tano o el responsable de la producción. */
function opCobro_(yo, op) {
  const ss = base_(), id = String(op.show || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!yo.esTano && !(s.puede && liquidacionVisible_({ enc: s.enc, disp: s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues() }, 0, yo, tanoP_(ss).nombre.toLowerCase())))
    return { estado: 'error', msg: 'El cobro de ' + id + ' lo marca Tano o el responsable de la producción' };
  const c = op.cambios || {}, b = op.base || {}, act = leerCobros_(ss)[id] || { v: 'Sin cobrar', notas: '' };
  if ('v' in c && CIERRE.estados.indexOf(c.v) < 0) return { estado: 'error', msg: 'Estado de cobro desconocido' };
  const campos = Object.keys(c).filter(k => (k === 'v' || k === 'notas') && String(c[k] || '') !== String(act[k] || ''));
  const choca = campos.filter(k => String(b[k] || (k === 'v' ? 'Sin cobrar' : '')) !== String(act[k] || ''));
  if (choca.length) return { estado: 'conflicto', msg: 'Mientras tanto cambió ' + choca.map(k => k === 'v' ? 'el cobro (ahora: ' + act.v + ')' : 'la nota').join(' y ') + '.', actual: { v: act.v, notas: act.notas } };
  if (!campos.length) return { estado: 'ok', resumen: id + ' · cobro sin cambios' };
  const g = nm => { const k = s.enc.indexOf(nm) + 1; return k ? s.sh.getRange(s.fila, k).getDisplayValue().trim() : ''; };
  const h = hojaCobros_(ss, true), fila = act.fila || h.getLastRow() + 1;
  const nuevo = { v: 'v' in c ? c.v : act.v, notas: 'notas' in c ? String(c.notas || '').trim().slice(0, 1000) : act.notas };
  h.getRange(fila, 1, 1, CIERRE.enc.length).setValues([[id, g('Artista'), textoCelda_(g('Evento / Venue')), g('Fecha'), nuevo.v, textoCelda_(nuevo.notas || ''), yo.nombre, new Date()]]);
  return { estado: 'ok', resumen: id + ' · cobro: ' + nuevo.v + (nuevo.notas ? ' · ' + nuevo.notas : ''), antes: [act.v, act.notas].filter(Boolean).join(' · ') };
}

/** Contabilidad para la app (solo Tano): filas del Detalle del resumen de liquidaciones + cobro. */
function contaApp_(yo, actualizar) {
  if (yo.esTano && (actualizar || !propsP_().getProperty('resumenId'))) actualizarResumen();
  const nom = yo.nombre.toLowerCase();
  const ss = archivoResumen_(), det = ss.getSheetByName('Detalle'); if (!det) return { filas: [], ts: '' };
  const n = det.getLastRow() - 3; if (n < 1) return { filas: [], ts: '' };
  const v = det.getRange(4, 1, n, 13).getValues(), fo = det.getRange(4, 13, n, 1).getFormulas(), cob = leerCobros_(base_());
  const filas = v.map((r, k) => {
    if (!r[1] || /^ejemplo/i.test(String(r[2] || ''))) return null;
    const tipo = String(r[4] || ''), rN = String(r[5] || '').trim(), sN = String(r[6] || '').trim(), mio = [rN.toLowerCase(), sN.toLowerCase()].indexOf(nom) >= 0;
    if (!yo.esTano && !(mio && ['Producción', 'Booking'].indexOf(tipo) >= 0 && !rmDe_(String(r[2] || '')))) return null; // el equipo: solo sus producciones
    const u = /HYPERLINK\("([^"]+)"/i.exec(fo[k][0] || ''), c = cob[String(r[1]).trim()] || {};
    return { fecha: r[0] instanceof Date ? Utilities.formatDate(r[0], APP.tz, 'yyyy-MM-dd') : '', fechaTxt: r[0] instanceof Date ? '' : String(r[0] || ''), id: String(r[1]).trim(), artista: String(r[2] || ''), evento: String(r[3] || ''),
      tipo: tipo, respNom: rN, segNom: sN, total: Number(r[7]) || 0, corta: yo.esTano ? Number(r[8]) || 0 : 0, resp: Number(r[9]) || 0, seg: Number(r[10]) || 0, tuyo: (rN.toLowerCase() === nom ? Number(r[9]) || 0 : 0) + (sN.toLowerCase() === nom ? Number(r[10]) || 0 : 0), pago: String(r[11] || ''), url: u ? u[1] : '', cobro: c.v || 'Sin cobrar', notas: c.notas || '' };
  }).filter(Boolean);
  return { filas: filas, ts: Utilities.formatDate(DriveApp.getFileById(ss.getId()).getLastUpdated(), APP.tz, 'dd/MM HH:mm'), url: yo.esTano ? ss.getUrl() : '' };
}
