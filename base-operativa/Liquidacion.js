/** Liquidación dentro de la app (estilo Bandit) + "Pago a todos".
 *  - Pestaña "Liquidación (app)" de la Base: un renglón por línea. Tipo Ingreso | Gasto | Reparto.
 *    Ingreso / Gasto: concepto, monto, hecho (cobrado / pagado), detalle, vence.
 *    Reparto: persona, rol, modo (% del resultado o monto fijo), valor, hecho (pagado). Es el checklist de "Pago a todos".
 *  - La ven y la cargan quienes ven la liquidación (liquidacionVisible_: Tano, y el Responsable de una Producción o Booking).
 *    Giras (Gxx): solo Tano.
 *  - "Exportar a Sheets": arma o actualiza "Sxx · Artista · Liquidación (app)" en la carpeta de Contabilidad (respaldo y para bajar en Excel).
 *  - El ID de cada línea lo pone la app (L-xxxxxxxx): si el cambio llega dos veces no se duplica.
 */
const LIQ = {
  hoja: 'Liquidación (app)',
  enc: ['ID', 'Show', 'Tipo', 'Concepto', 'Monto', 'Moneda', 'Modo', 'Hecho', 'Detalle', 'Vence', 'Persona', 'Rol', 'Orden', 'Cargado por', 'Creado', 'Última modificación', 'Rev'],
  tipos: ['Ingreso', 'Gasto', 'Reparto'], modos: ['fijo', '%'], max: 300
};
const LIQ_CAMPO = { tipo: 'Tipo', concepto: 'Concepto', monto: 'Monto', moneda: 'Moneda', modo: 'Modo', hecho: 'Hecho', detalle: 'Detalle', vence: 'Vence', persona: 'Persona', rol: 'Rol', orden: 'Orden' };

function hojaLiqApp_(ss) {
  let h = ss.getSheetByName(LIQ.hoja);
  if (h) return h;
  h = ss.insertSheet(LIQ.hoja);
  h.getRange(1, 1, 1, LIQ.enc.length).setValues([LIQ.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  h.setFrozenRows(1);
  ['ID', 'Show', 'Concepto', 'Detalle', 'Persona', 'Rol', 'Vence', 'Rev'].forEach(nm => h.getRange(2, LIQ.enc.indexOf(nm) + 1, h.getMaxRows() - 1, 1).setNumberFormat('@'));
  h.getRange(2, LIQ.enc.indexOf('Monto') + 1, h.getMaxRows() - 1, 1).setNumberFormat('#,##0.00');
  h.hideColumns(LIQ.enc.indexOf('Rev') + 1);
  return h;
}

function leerLiq_(ss) {
  const h = ss.getSheetByName(LIQ.hoja); if (!h) return [];
  const n = h.getLastRow() - 1; if (n < 1) return [];
  const v = h.getRange(2, 1, n, LIQ.enc.length).getValues(), c = nm => LIQ.enc.indexOf(nm);
  return v.map((r, k) => ({ fila: k + 2, id: String(r[c('ID')]).trim(), show: String(r[c('Show')]).trim(), tipo: String(r[c('Tipo')]) || 'Gasto', concepto: String(r[c('Concepto')] || ''),
    monto: Number(r[c('Monto')]) || 0, moneda: String(r[c('Moneda')] || 'ARS'), modo: String(r[c('Modo')] || 'fijo'), hecho: r[c('Hecho')] === true || /^(s[ií]|true)$/i.test(String(r[c('Hecho')])),
    detalle: String(r[c('Detalle')] || ''), vence: String(r[c('Vence')] || ''), persona: String(r[c('Persona')] || ''), rol: String(r[c('Rol')] || ''), orden: Number(r[c('Orden')]) || 0,
    quien: String(r[c('Cargado por')] || ''), rev: Number(r[c('Rev')]) || 0 })).filter(x => x.id && x.show);
}

/** ¿Puede ver y cargar la liquidación de este show / gira? */
function puedeLiq_(ss, yo, id) {
  if (yo.esTano) return true;
  if (/^G/i.test(id)) return false;
  const s = showApp_(ss, id, yo); if (!s || !s.puede) return false;
  return liquidacionVisible_({ enc: s.enc, disp: s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues() }, 0, yo, tanoP_(ss).nombre.toLowerCase());
}

/** Lo que baja a la app: {show: [líneas]} de los shows cuya liquidación ve la persona. */
function liqApp_(ss, yo, ids) {
  const ver = {}; (ids || []).forEach(id => { ver[id] = true; });
  const out = {};
  leerLiq_(ss).forEach(x => { if (!yo.esTano && !ver[x.show]) return; const o = Object.assign({}, x); delete o.fila; (out[x.show] = out[x.show] || []).push(o); });
  return out;
}

function valorLiq_(campo, v) {
  if ((campo === 'monto' || campo === 'orden') && typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : 0;
  if (campo === 'monto' || campo === 'orden') { const n = Number(String(v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }
  if (campo === 'tipo') return LIQ.tipos.indexOf(v) >= 0 ? v : 'Gasto';
  if (campo === 'modo') return LIQ.modos.indexOf(v) >= 0 ? v : 'fijo';
  if (campo === 'hecho') return !!v;
  if (campo === 'vence') return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '';
  if (campo === 'moneda') return /^[A-Z]{3}$/.test(String(v)) ? String(v) : 'ARS';
  return textoCelda_(String(v == null ? '' : v).trim().slice(0, campo === 'detalle' ? 500 : 120));
}

/** op.tipo 'liq': accion crear {id, show, datos} | editar {id, base (rev), cambios} | borrar {id} */
function opLiq_(yo, op) {
  const ss = base_(), id = String(op.id || '');
  if (!/^L-[A-Za-z0-9]{4,}$/.test(id)) return { estado: 'error', msg: 'Falta el ID de la línea' };
  const todas = leerLiq_(ss), ya = todas.find(x => x.id === id), show = ya ? ya.show : String(op.show || '');
  if (!puedeLiq_(ss, yo, show)) return { estado: 'error', msg: 'La liquidación de ' + show + ' la ve Tano' + (/^G/i.test(show) ? '' : ' o el Responsable de la producción') };
  const h = hojaLiqApp_(ss), c = nm => LIQ.enc.indexOf(nm) + 1, ahora = new Date(), txt = x => (x.tipo === 'Reparto' ? x.persona + (x.rol ? ' (' + x.rol + ')' : '') + ' ' + (x.modo === '%' ? x.monto + '%' : '$ ' + x.monto) : x.tipo + ' ' + x.concepto + ' $ ' + x.monto) + (x.hecho ? ' ✓' : '');
  if (op.accion === 'crear') {
    if (ya) return { estado: 'ok', resumen: show + ' · ya estaba', linea: ya };
    if (todas.filter(x => x.show === show).length >= LIQ.max) return { estado: 'error', msg: 'Demasiadas líneas en ' + show };
    const d = op.datos || {}, x = { id: id, show: show };
    Object.keys(LIQ_CAMPO).forEach(k => { x[k] = valorLiq_(k, d[k]); });
    if (x.tipo === 'Reparto' ? !x.persona : !x.concepto) return { estado: 'error', msg: x.tipo === 'Reparto' ? 'Falta la persona' : 'Falta el concepto' };
    const fila = LIQ.enc.map(nm => { const k = Object.keys(LIQ_CAMPO).find(z => LIQ_CAMPO[z] === nm); return k ? (k === 'hecho' ? (x.hecho ? 'Sí' : '') : x[k]) : nm === 'ID' ? id : nm === 'Show' ? show : nm === 'Cargado por' ? yo.nombre : nm === 'Creado' || nm === 'Última modificación' ? ahora : nm === 'Rev' ? 1 : ''; });
    h.appendRow(fila);
    return { estado: 'ok', resumen: show + ' · liquidación: ' + txt(x), linea: Object.assign(x, { rev: 1, quien: yo.nombre }) };
  }
  if (!ya) return op.accion === 'borrar' ? { estado: 'ok', resumen: show + ' · línea ya borrada' } : { estado: 'error', msg: 'No encuentro esa línea' };
  if (op.accion === 'borrar') { h.deleteRow(ya.fila); return { estado: 'ok', resumen: show + ' · liquidación: borrada ' + txt(ya), antes: txt(ya) }; }
  if (op.accion !== 'editar') return { estado: 'error', msg: 'Acción desconocida' };
  if (Number(op.base) !== ya.rev) return { estado: 'conflicto', msg: 'Mientras tanto ' + (ya.quien || 'alguien') + ' cambió esa línea (' + txt(ya) + ').', actual: ya };
  const nuevo = Object.assign({}, ya);
  Object.keys(op.cambios || {}).filter(k => LIQ_CAMPO[k]).forEach(k => { nuevo[k] = valorLiq_(k, op.cambios[k]); });
  Object.keys(LIQ_CAMPO).forEach(k => { if (String(nuevo[k]) !== String(ya[k])) h.getRange(ya.fila, c(LIQ_CAMPO[k])).setValue(k === 'hecho' ? (nuevo[k] ? 'Sí' : '') : nuevo[k]); });
  h.getRange(ya.fila, c('Última modificación')).setValue(ahora); h.getRange(ya.fila, c('Rev')).setValue(ya.rev + 1);
  return { estado: 'ok', resumen: show + ' · liquidación: ' + txt(nuevo), antes: txt(ya), linea: Object.assign(nuevo, { rev: ya.rev + 1 }) };
}

/** Números de la liquidación: ingresos, gastos, resultado y lo que le toca a cada uno del reparto. */
function cuentasLiq_(xs) {
  const s = (t, f) => xs.filter(x => x.tipo === t && (!f || f(x))).reduce((a, x) => a + x.monto, 0);
  const ing = s('Ingreso'), gas = s('Gasto'), res = ing - gas;
  const rep = xs.filter(x => x.tipo === 'Reparto').map(x => Object.assign({}, x, { importe: x.modo === '%' ? Math.round(res * x.monto) / 100 : x.monto }));
  return { ing: ing, gas: gas, res: res, cobrado: s('Ingreso', x => x.hecho), pagadoG: s('Gasto', x => x.hecho), rep: rep, repartido: rep.reduce((a, x) => a + x.importe, 0) };
}

/** op liqSheet: arma o actualiza la planilla de la liquidación del show (en la carpeta de Contabilidad). */
function exportarLiq_(yo, show) {
  const ss = base_();
  if (!puedeLiq_(ss, yo, show)) return { ok: false, msg: 'No ves la liquidación de ' + show };
  const xs = leerLiq_(ss).filter(x => x.show === show).sort((a, b) => a.orden - b.orden), cu = cuentasLiq_(xs);
  const pr = propsP_(), clave = 'liqX_' + show;
  let f = null; try { if (pr.getProperty(clave)) f = SpreadsheetApp.openById(pr.getProperty(clave)); } catch (e) { f = null; }
  const d = datosBase_(), i = filaIdx_(d, show), nom = show + (i >= 0 ? ' · ' + d.disp[i][d.enc.indexOf('Artista')] + ' · ' + d.disp[i][d.enc.indexOf('Evento / Venue')] : '') + ' · Liquidación (app)';
  if (!f) {
    f = SpreadsheetApp.create(nom);
    const arch = DriveApp.getFileById(f.getId()); DriveApp.getFolderById(CFG.carpetaConta).addFile(arch); DriveApp.getRootFolder().removeFile(arch);
    pr.setProperty(clave, f.getId());
  }
  const h = f.getSheets()[0]; h.clear(); h.setName('Liquidación');
  const filas = [[nom, '', '', '', ''], ['Actualizado ' + Utilities.formatDate(new Date(), APP.tz, 'dd/MM/yyyy HH:mm') + ' por ' + yo.nombre, '', '', '', ''], ['', '', '', '', ''],
    ['INGRESOS', 'Monto', 'Cobrado', 'Detalle', 'Vence']];
  xs.filter(x => x.tipo === 'Ingreso').forEach(x => filas.push([x.concepto, x.monto, x.hecho ? 'Sí' : '', x.detalle, x.vence]));
  filas.push(['Total ingresos', cu.ing, '', '', ''], ['', '', '', '', ''], ['GASTOS', 'Monto', 'Pagado', 'Detalle', 'Vence']);
  xs.filter(x => x.tipo === 'Gasto').forEach(x => filas.push([x.concepto, x.monto, x.hecho ? 'Sí' : '', x.detalle, x.vence]));
  filas.push(['Total gastos', cu.gas, '', '', ''], ['', '', '', '', ''], ['RESULTADO', cu.res, '', '', ''], ['', '', '', '', ''], ['REPARTO', 'Le toca', 'Pagado', 'Rol', 'Cómo']);
  cu.rep.forEach(x => filas.push([x.persona, x.importe, x.hecho ? 'Sí' : '', x.rol, x.modo === '%' ? x.monto + '% del resultado' : 'Fijo']));
  filas.push(['Total repartido', cu.repartido, '', '', ''], ['Sin repartir', cu.res - cu.repartido, '', '', '']);
  h.getRange(1, 1, filas.length, 5).setValues(filas);
  h.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  h.getRange(4, 1, filas.length - 3, 5).getValues().forEach((r, k) => { if (/^(INGRESOS|GASTOS|REPARTO|RESULTADO)$/.test(r[0])) h.getRange(4 + k, 1, 1, 5).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff'); if (/^Total|^Sin repartir/.test(r[0])) h.getRange(4 + k, 1, 1, 5).setFontWeight('bold'); });
  h.getRange(4, 2, filas.length - 3, 1).setNumberFormat('$ #,##0.00');
  h.setColumnWidth(1, 280); h.setColumnWidth(4, 260);
  return { ok: true, url: f.getUrl() };
}
