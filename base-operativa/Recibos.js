/**
 * Recibos en PDF (B7), solo Tano o quien ve la liquidación del show (responsable de una producción):
 *  (a) pago: recibo a una persona de la banda o el staff, de una línea de la liquidación en la app (Reparto o Gasto con persona);
 *  (b) cobro: comprobante de cobro de seña o saldo al promotor (Plata.js).
 * Numeración correlativa por año (R-2026-0001), PDF en Drive (carpeta "Recibos (app)", junto a la Base) y una fila
 * en la pestaña "Recibos". Los datos de Corta salen de la pestaña "Datos de Corta" (la completa Tano); lo que falte va [A COMPLETAR].
 * No es factura electrónica (AFIP / ARCA): lo dice el recibo.
 */
const REC = {
  hoja: 'Recibos', carpeta: 'Recibos (app)', datos: 'Datos de Corta', falta: '[A COMPLETAR]',
  enc: ['Número', 'Fecha', 'Tipo', 'Show', 'Persona', 'Concepto', 'Monto', 'Moneda', 'Emitido por', 'PDF', 'Ref'],
  campos: ['Razón social', 'CUIT', 'Domicilio', 'Condición frente al IVA']
};

function datosCorta_(ss) {
  let h = ss.getSheetByName(REC.datos);
  if (!h) {
    h = ss.insertSheet(REC.datos);
    h.getRange(1, 1, 1, 2).setValues([['Dato', 'Valor']]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.getRange(2, 1, REC.campos.length, 2).setValues(REC.campos.map(c => [c, '']));
    h.getRange(REC.campos.length + 3, 1).setValue('Lo usan los recibos de la app. Completá la columna Valor.');
  }
  const out = {}; h.getRange(2, 1, REC.campos.length, 2).getDisplayValues().forEach(r => { out[r[0].trim()] = r[1].trim(); });
  return out;
}

function hojaRecibos_(ss) {
  let h = ss.getSheetByName(REC.hoja);
  if (!h) { h = ss.insertSheet(REC.hoja); h.getRange(1, 1, 1, REC.enc.length).setValues([REC.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff'); h.setFrozenRows(1); }
  return h;
}

function carpetaRecibos_() {
  const raiz = DriveApp.getFileById(BASE_ID).getParents().next(), it = raiz.getFoldersByName(REC.carpeta);
  return it.hasNext() ? it.next() : raiz.createFolder(REC.carpeta);
}

const montoRec_ = (n, mon) => (mon && mon !== 'ARS' ? mon + ' ' : '$ ') + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const escRec_ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** op: {show, tipo: 'pago' | 'cobro', ref: id de línea de liquidación | 'sena' | 'saldo'} */
function emitirRecibo_(yo, op) {
  const ss = base_(), id = String(op.show || ''), tipo = op.tipo === 'cobro' ? 'cobro' : 'pago', ref = String(op.ref || '');
  if (!puedeLiq_(ss, yo, id)) return { ok: false, msg: 'Los recibos los hacen Tano o quien ve la liquidación de ' + id };
  const d = datosBase_(), i = filaIdx_(d, id), g = nm => i >= 0 && d.enc.indexOf(nm) >= 0 ? String(d.disp[i][d.enc.indexOf(nm)] || '').trim() : '';
  const show = [id, g('Artista'), g('Evento / Venue'), g('Ciudad'), g('Fecha')].filter(Boolean).join(' · ');
  let persona, concepto, monto, moneda, rol = '';
  if (tipo === 'pago') {
    const xs = leerLiq_(ss).filter(x => x.show === id), x = xs.find(y => y.id === ref);
    if (!x || x.tipo === 'Ingreso') return { ok: false, msg: 'No encuentro ese pago en la liquidación' };
    const r = cuentasLiq_(xs).rep.find(y => y.id === ref);
    persona = x.persona || REC.falta; rol = x.rol; concepto = (x.tipo === 'Reparto' ? 'Pago por el show' : x.concepto || 'Pago') + (x.rol ? ' (' + x.rol + ')' : '');
    monto = r ? r.importe : x.monto; moneda = x.moneda;
  } else {
    if (['sena', 'saldo'].indexOf(ref) < 0) return { ok: false, msg: 'Elegí seña o saldo' };
    const p = leerPlanes_(ss)[id] || {};
    if (!(Number(p[ref]) > 0)) return { ok: false, msg: 'No hay ' + (ref === 'sena' ? 'seña' : 'saldo') + ' cargado en ' + id };
    const cont = (porId_(datosContactos_(ss))[id] || []).find(c => /promot|productor|organiz/i.test(c.Rol || ''));
    persona = cont ? [cont.Nombre, cont.Empresa].filter(Boolean).join(' · ') : REC.falta;
    concepto = (ref === 'sena' ? 'Seña' : 'Saldo') + ' del show'; monto = Number(p[ref]); moneda = p.moneda || 'ARS';
  }
  if (!(Number(monto) > 0)) return { ok: false, msg: 'El monto es cero: completalo en la liquidación' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const h = hojaRecibos_(ss), n = h.getLastRow() - 1, filas = n > 0 ? h.getRange(2, 1, n, REC.enc.length).getDisplayValues() : [];
    const igual = filas.find(r => r[3] === id && r[2] === tipo && r[10] === ref && Number(String(r[6]).replace(/[^\d.-]/g, '')) === Math.round(monto * 100) / 100);
    if (igual) return { ok: true, numero: igual[0], url: igual[9], ya: true };
    const anio = Utilities.formatDate(new Date(), APP.tz, 'yyyy'), nro = 'R-' + anio + '-' + String(filas.filter(r => r[0].indexOf('R-' + anio + '-') === 0).length + 1).padStart(4, '0');
    const c = datosCorta_(ss), v = k => c[k] || REC.falta, hoy = Utilities.formatDate(new Date(), APP.tz, 'dd/MM/yyyy');
    const cuerpo = tipo === 'pago'
      ? 'Recibí de <b>' + escRec_(v('Razón social')) + '</b> la suma de <b>' + escRec_(montoRec_(monto, moneda)) + '</b> en concepto de ' + escRec_(concepto) + '.'
      : '<b>' + escRec_(v('Razón social')) + '</b> recibió de <b>' + escRec_(persona) + '</b> la suma de <b>' + escRec_(montoRec_(monto, moneda)) + '</b> en concepto de ' + escRec_(concepto) + '.';
    const html = '<html><body style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#111;margin:36px">' +
      '<div style="font-size:20px;font-weight:bold">' + (tipo === 'pago' ? 'RECIBO DE PAGO' : 'COMPROBANTE DE COBRO') + '</div>' +
      '<div style="margin-top:4px">N° ' + nro + ' · ' + hoy + '</div><hr>' +
      '<div><b>' + escRec_(v('Razón social')) + '</b> · CUIT ' + escRec_(v('CUIT')) + '<br>' + escRec_(v('Domicilio')) + ' · ' + escRec_(v('Condición frente al IVA')) + '</div><hr>' +
      '<p>' + cuerpo + '</p><p><b>Show:</b> ' + escRec_(show) + '</p>' +
      (tipo === 'pago' ? '<p><b>Nombre:</b> ' + escRec_(persona) + (rol ? ' · <b>Puesto:</b> ' + escRec_(rol) : '') + '</p><br><br><p>Firma: ______________________________ &nbsp; Aclaración: ______________________________ &nbsp; DNI: ______________</p>' : '') +
      '<p style="margin-top:40px;font-size:10px;color:#555">Este documento no es una factura electrónica (AFIP / ARCA). Comprobante interno de Corta Producciones. Emitido por ' + escRec_(yo.nombre) + ' desde la app.</p></body></html>';
    const pdf = Utilities.newBlob(html, 'text/html', nro + '.html').getAs('application/pdf').setName(nro + ' · ' + (tipo === 'pago' ? persona : 'Cobro ' + id) + '.pdf');
    const arch = carpetaRecibos_().createFile(pdf);
    h.appendRow([nro, new Date(), tipo, id, persona, concepto, Math.round(monto * 100) / 100, moneda, yo.nombre, arch.getUrl(), ref]);
    return { ok: true, numero: nro, url: arch.getUrl(), faltaCorta: REC.campos.filter(k => !c[k]) };
  } finally { lock.releaseLock(); }
}
