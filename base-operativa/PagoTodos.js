/**
 * "Pago a todos" desde la app (pedido de Tano 20/12): checklist de a quién ya se le pagó en cada show,
 * aunque la liquidación no tenga montos cargados.
 *  - Personas: el staff que fue (planilla de Staff y seguro, sin "No" / "No va"; incluye la banda fija de "Siempre van"),
 *    las del Reparto de la liquidación en la app y Tano.
 *  - Los tildes van en la pestaña oculta "Pagos (app)" (Show, Persona, Pagado, Quién, Cuándo).
 *  - "Completado" = Estado de pago "Pagado" en Shows / Giras (lo mismo que hacía Tano a mano: el show pasa a terminados).
 *    Se marca a mano (solo Tano) o solo cuando se tilda a la última persona.
 *  - Ven y tildan Tano y quien ve la liquidación del show (puedeLiq_).
 */
const PT = { hoja: 'Pagos (app)', enc: ['Show', 'Persona', 'Pagado', 'Quién', 'Cuándo'] };

function tildesPago_(ss) {
  const h = hojaOculta_(ss, PT.hoja, PT.enc, false), out = {}; if (!h || h.getLastRow() < 2) return out;
  h.getRange(2, 1, h.getLastRow() - 1, PT.enc.length).getDisplayValues().forEach((r, k) => {
    if (!r[0] || !r[1]) return;
    ((out[r[0]] = out[r[0]] || {})[r[1].toLowerCase()] = { pagado: r[2] === 'Sí', quien: r[3], cuando: r[4], fila: k + 2 });
  });
  return out;
}

function personasPago_(ss, s, id) {
  const out = [], ya = {}, sumar = (n, rol) => { n = String(n || '').trim(); if (!n || ya[n.toLowerCase()]) return; ya[n.toLowerCase()] = 1; out.push({ nombre: n, rol: rol || '' }); };
  try {
    const c = s.enc.indexOf('Staff y seguro'), fid = c >= 0 ? idDeLink_(s.sh.getRange(s.fila, c + 1)) : '';
    if (fid) staffApp_(fid).filter(x => x.nombre && ['No', 'No va'].indexOf(x.conf) < 0).forEach(x => sumar(x.nombre, x.puesto));
  } catch (e) { console.error('pago a todos ' + id + ': ' + e); }
  try { leerLiq_(ss).filter(x => x.show === id && x.tipo === 'Reparto').forEach(x => sumar(x.persona, x.rol)); } catch (e) {}
  sumar(tanoP_(ss).nombre, 'Corta');
  return out;
}

function estadoPago_(s) { const c = s.enc.indexOf(PAGO.col); return c < 0 ? '' : s.sh.getRange(s.fila, c + 1).getDisplayValue().trim() || 'Pendiente'; }

/** op 'pagoTodos' (lectura): {ok, personas: [{nombre, rol, pagado, quien}], estado, n, de} */
function pagoTodosApp_(yo, id) {
  const ss = base_();
  if (!puedeLiq_(ss, yo, id)) return { ok: false, msg: 'Pago a todos lo ven Tano o quien ve la liquidación de ' + id };
  const s = showApp_(ss, id, yo); if (!s) return { ok: false, msg: 'No encuentro el show ' + id };
  const t = tildesPago_(ss)[id] || {}, ps = personasPago_(ss, s, id);
  Object.keys(t).forEach(k => { if (!ps.some(p => p.nombre.toLowerCase() === k)) ps.push({ nombre: k.replace(/\b\w/g, l => l.toUpperCase()), rol: '' }); }); // alguien tildado que ya no figura
  const personas = ps.map(p => { const x = t[p.nombre.toLowerCase()]; return Object.assign(p, { pagado: !!(x && x.pagado), quien: x ? x.quien : '' }); });
  return { ok: true, id: id, personas: personas, estado: estadoPago_(s), n: personas.filter(p => p.pagado).length, de: personas.length, esTano: !!yo.esTano };
}

function ponerEstadoPago_(s, v) {
  const c = s.enc.indexOf(PAGO.col); if (c < 0) return false;
  s.sh.getRange(s.fila, c + 1).setValue(v);
  SpreadsheetApp.flush();
  try { const n = moverPagados_(); if (typeof moverGirasPagadas_ === 'function') moverGirasPagadas_(); if (n) reflejarEnPersonas_([], true); } catch (e) { console.error('mover pagados: ' + e); }
  return true;
}

/** op sync 'pago': {show, persona, v: true|false} (tilde) o {show, estado: 'Pagado'|'Pendiente'|'Datos enviados'} (solo Tano) */
function opPago_(yo, op) {
  const ss = base_(), id = String(op.show || '');
  if (!puedeLiq_(ss, yo, id)) return { estado: 'error', msg: 'Pago a todos lo tildan Tano o quien ve la liquidación de ' + id };
  const s = showApp_(ss, id, yo); if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (op.estado) {
    if (!yo.esTano) return { estado: 'error', msg: 'El Estado de pago lo cambia solo Tano' };
    if (PAGO.opciones.indexOf(op.estado) < 0) return { estado: 'error', msg: 'Estado desconocido' };
    const antes = estadoPago_(s); ponerEstadoPago_(s, op.estado);
    return { estado: 'ok', resumen: id + ' · Estado de pago: ' + op.estado, antes: antes };
  }
  const nom = String(op.persona || '').trim(); if (!nom) return { estado: 'error', msg: 'Falta la persona' };
  const h = hojaOculta_(ss, PT.hoja, PT.enc, true), t = tildesPago_(ss), x = (t[id] || {})[nom.toLowerCase()];
  h.getRange(x ? x.fila : h.getLastRow() + 1, 1, 1, PT.enc.length).setValues([[id, textoCelda_(nom), op.v ? 'Sí' : 'No', yo.nombre, Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH:mm')]]);
  // completado solo: todos tildados → Pagado (si todavía no estaba)
  let auto = '';
  if (op.v) {
    const r = pagoTodosApp_(yo, id);
    if (r.ok && r.de && r.n === r.de && r.estado !== 'Pagado') { ponerEstadoPago_(s, 'Pagado'); auto = ' · todos pagados: Estado de pago → Pagado'; }
  }
  return { estado: 'ok', resumen: id + ' · ' + nom + ': ' + (op.v ? 'pagado' : 'sin pagar') + auto, antes: x ? (x.pagado ? 'pagado' : 'sin pagar') : '', completo: !!auto };
}
