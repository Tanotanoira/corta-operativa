/** Seña y saldo por show (seguimiento de cobro, estilo Gigwell) + plata del show en la app.
 *  - Se guarda en la misma pestaña "Cobros" (Cierre.js), en columnas a la derecha: Seña, Seña vence, Seña cobrada,
 *    Saldo, Saldo vence, Saldo cobrado, Moneda. Si faltan, se agregan solas (no se tocan las 8 de antes).
 *  - Lo ven y cargan Tano y el responsable de una producción (no management): la misma regla que cobros y liquidaciones.
 *  - Con seña o saldo cargados, el Cobro se calcula solo: todo cobrado = Cobrado; algo = Parcial; nada = Sin cobrar.
 *  - Mail diario a Tano (enviarRecordatorios): señas y saldos vencidos o que vencen en los próximos 3 días.
 *  - Montos: lo que se cargue; lo que no se sabe queda vacío (nunca se inventa).
 */
const PLATA = {
  enc: ['Seña', 'Seña vence', 'Seña cobrada', 'Saldo', 'Saldo vence', 'Saldo cobrado', 'Moneda'],
  campos: { sena: 'Seña', senaVence: 'Seña vence', senaCob: 'Seña cobrada', saldo: 'Saldo', saldoVence: 'Saldo vence', saldoCob: 'Saldo cobrado', moneda: 'Moneda' },
  monedas: ['ARS', 'USD'],
  avisoDias: 3
};

/** Columnas de la pestaña Cobros: {nombre: número de columna}; agrega las que falten al final. */
function colsPlata_(h) {
  const ult = Math.max(h.getLastColumn(), CIERRE.enc.length);
  const enc = h.getRange(1, 1, 1, ult).getDisplayValues()[0].map(x => x.trim());
  const out = {};
  PLATA.enc.forEach(nm => {
    let c = enc.indexOf(nm) + 1;
    if (!c) { c = enc.length + 1; enc.push(nm); h.getRange(1, c).setValue(nm).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff'); }
    out[nm] = c;
  });
  return out;
}

// Un número de la planilla (getValues) ya es el monto: si se pasara a texto, su punto decimal se tomaría como separador de miles (350000.5 → 3500005)
const montoPlata_ = v => { if (typeof v === 'number') return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : ''; const s = String(v == null ? '' : v).replace(/[^\d,.-]/g, ''); if (!s) return ''; const n = Number(s.replace(/\./g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : ''; };
const diaPlata_ = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';

/** {ID: {sena, senaVence, senaCob, saldo, saldoVence, saldoCob, moneda}} (fechas en aaaa-mm-dd) */
function leerPlanes_(ss) {
  const h = hojaCobros_(ss, false), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1, nc = h.getLastColumn(); if (n < 1 || nc <= CIERRE.enc.length) return out;
  const enc = h.getRange(1, 1, 1, nc).getDisplayValues()[0].map(x => x.trim()), vals = h.getRange(2, 1, n, nc).getValues();
  const dia = v => v instanceof Date ? Utilities.formatDate(v, APP.tz, 'yyyy-MM-dd') : diaPlata_(String(v || '').trim());
  vals.forEach(r => {
    const id = String(r[0] || '').trim(); if (!id) return;
    const g = nm => { const c = enc.indexOf(nm); return c < 0 ? '' : r[c]; };
    const o = { sena: montoPlata_(g('Seña')), senaVence: dia(g('Seña vence')), senaCob: dia(g('Seña cobrada')), saldo: montoPlata_(g('Saldo')), saldoVence: dia(g('Saldo vence')), saldoCob: dia(g('Saldo cobrado')), moneda: String(g('Moneda') || '').trim() };
    if (Object.keys(o).some(k => o[k] !== '')) out[id] = o;
  });
  return out;
}

/** Cobro según seña y saldo; null si no hay nada cargado (queda el manual). */
function cobroDePlan_(p) {
  const partes = [['sena', 'senaCob'], ['saldo', 'saldoCob']].filter(x => p[x[0]] !== '' && Number(p[x[0]]) > 0);
  if (!partes.length) return null;
  const n = partes.filter(x => p[x[1]]).length;
  return n === partes.length ? 'Cobrado' : n ? 'Parcial' : 'Sin cobrar';
}

/** Plata de cada show para la app (solo los que la persona puede ver: Tano o producciones propias). */
function plataApp_(ss, yo, fechas) {
  // Fase 1 (B): Cobros en caché; se renueva con cualquier cambio de la app y con cada edición a mano de la Base ('fin')
  const x = cacheJson_('plata_' + verCache_('fin'), () => ({ planes: leerPlanes_(ss), cob: leerCobros_(ss) }), 600), planes = x.planes, cob = x.cob;
  fechas.forEach(f => {
    if (!yo.esTano && !f.conta) return;
    const c = cob[f.id] || {};
    f.plata = Object.assign({ sena: '', senaVence: '', senaCob: '', saldo: '', saldoVence: '', saldoCob: '', moneda: '' }, planes[f.id] || {}, { v: c.v || 'Sin cobrar', notas: c.notas || '' });
  });
}

/** op.tipo 'plata': {show, base: {campo: valor que veía}, cambios: {sena, senaVence, ...}} */
function opPlata_(yo, op) {
  const ss = base_(), id = String(op.show || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!yo.esTano && !(s.puede && liquidacionVisible_({ enc: s.enc, disp: s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues() }, 0, yo, tanoP_(ss).nombre.toLowerCase())))
    return { estado: 'error', msg: 'La plata de ' + id + ' la cargan Tano o el responsable de la producción' };
  const vacio = { sena: '', senaVence: '', senaCob: '', saldo: '', saldoVence: '', saldoCob: '', moneda: '' };
  const act = Object.assign({}, vacio, leerPlanes_(ss)[id] || {}), b = op.base || {}, c = op.cambios || {};
  const limpio = (k, v) => /Vence|Cob$/.test(k) ? diaPlata_(v) : k === 'moneda' ? (PLATA.monedas.indexOf(v) >= 0 ? v : '') : montoPlata_(v);
  const malos = ['sena', 'saldo'].filter(k => k in c && /[^\d\s,.$]/.test(String(c[k] == null ? '' : c[k]).replace(/US\$|ARS|USD/gi, '')));
  if (malos.length) return { estado: 'error', msg: 'El monto de ' + malos.map(k => PLATA.campos[k].toLowerCase()).join(' y ') + ' tiene que ser un número' };
  const campos = Object.keys(c).filter(k => PLATA.campos[k] && String(limpio(k, c[k])) !== String(act[k]));
  const choca = campos.filter(k => k in b && String(limpio(k, b[k])) !== String(act[k]));
  if (choca.length) return { estado: 'conflicto', msg: 'Mientras tanto alguien cambió la plata de ' + id + ' (' + choca.map(k => PLATA.campos[k].toLowerCase()).join(', ') + ').', actual: act };
  if (!campos.length) return { estado: 'ok', resumen: id + ' · plata sin cambios' };
  const h = hojaCobros_(ss, true), cols = colsPlata_(h), cobros = leerCobros_(ss);
  const g = nm => { const k = s.enc.indexOf(nm) + 1; return k ? s.sh.getRange(s.fila, k).getDisplayValue().trim() : ''; };
  let fila = (cobros[id] || {}).fila;
  if (!fila) { fila = h.getLastRow() + 1; h.getRange(fila, 1, 1, CIERRE.enc.length).setValues([[id, g('Artista'), textoCelda_(g('Evento / Venue')), g('Fecha'), 'Sin cobrar', '', yo.nombre, new Date()]]); }
  const nuevo = Object.assign({}, act);
  campos.forEach(k => {
    nuevo[k] = limpio(k, c[k]);
    const v = nuevo[k], cel = h.getRange(fila, cols[PLATA.campos[k]]);
    if (/Vence|Cob$/.test(k) && v) { const [a, m, d] = v.split('-').map(Number); cel.setValue(new Date(a, m - 1, d)).setNumberFormat('dd/mm/yyyy'); }
    else cel.setValue(v);
  });
  const est = cobroDePlan_(nuevo), antesV = (cobros[id] || {}).v || 'Sin cobrar';
  if (est && est !== antesV) h.getRange(fila, 5).setValue(est);
  h.getRange(fila, 7, 1, 2).setValues([[yo.nombre, new Date()]]);
  subirVer_('fin');
  const txt = o => ['Seña ' + (o.sena === '' ? '-' : o.sena) + (o.senaCob ? ' (cobrada)' : o.senaVence ? ' vence ' + o.senaVence : ''), 'Saldo ' + (o.saldo === '' ? '-' : o.saldo) + (o.saldoCob ? ' (cobrado)' : o.saldoVence ? ' vence ' + o.saldoVence : '')].join(' · ');
  return { estado: 'ok', resumen: id + ' · ' + txt(nuevo) + (est ? ' → ' + est : ''), antes: txt(act), plata: Object.assign({}, nuevo, { v: est || antesV }) };
}

/** Lo que vence o venció sin cobrar: [{id, parte, monto, moneda, vence, dias}] (dias < 0 = vencido). */
function vencimientosPlata_(ss) {
  const hoy = Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd'), d0 = new Date(hoy + 'T12:00:00Z').getTime(), out = [];
  const planes = leerPlanes_(ss);
  Object.keys(planes).forEach(id => {
    const p = planes[id];
    [['Seña', 'sena', 'senaVence', 'senaCob'], ['Saldo', 'saldo', 'saldoVence', 'saldoCob']].forEach(x => {
      if (!p[x[2]] || p[x[3]] || !(Number(p[x[1]]) > 0)) return;
      const dias = Math.round((new Date(p[x[2]] + 'T12:00:00Z').getTime() - d0) / 86400000);
      if (dias <= PLATA.avisoDias) out.push({ id: id, parte: x[0], monto: p[x[1]], moneda: p.moneda || 'ARS', vence: p[x[2]], dias: dias });
    });
  });
  return out.sort((a, b) => a.dias - b.dias);
}

/** Mail diario a Tano con señas y saldos vencidos o por vencer. */
function recordatoriosPlata_(ss) {
  const xs = vencimientosPlata_(ss); if (!xs.length) return;
  const shows = {}; const d = datosBase_(); d.vals.forEach((_, i) => { const id = idFila_(d, i); if (id) shows[id] = [d.disp[i][d.enc.indexOf('Artista')], d.disp[i][d.enc.indexOf('Evento / Venue')]].filter(Boolean).join(' · '); });
  const e = s => String(s || '').replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
  const fmt = n => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const linea = x => '<li><b>' + e(x.id) + '</b> ' + e(shows[x.id] || '') + ': ' + x.parte.toLowerCase() + ' ' + e(x.moneda) + ' ' + fmt(x.monto) + ' · ' +
    (x.dias < 0 ? '<span style="color:#b3261e">venció hace ' + -x.dias + (x.dias === -1 ? ' día' : ' días') + '</span>' : x.dias === 0 ? '<b>vence hoy</b>' : 'vence en ' + x.dias + (x.dias === 1 ? ' día' : ' días')) + '</li>';
  const venc = xs.filter(x => x.dias < 0).length;
  MailApp.sendEmail({ to: OWNER, subject: '[Corta] Cobros: ' + (venc ? venc + ' vencidos, ' : '') + (xs.length - venc) + ' por vencer', name: 'Corta Producciones',
    htmlBody: '<div style="font-family:Arial;font-size:14px;line-height:1.5"><ul>' + xs.map(linea).join('') + '</ul><a href="' + APP.url + '">Abrir la app</a> para marcarlos cobrados.</div>' });
}
