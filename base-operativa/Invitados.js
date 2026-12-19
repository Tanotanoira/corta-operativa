/** Invitados y acreditaciones de prensa por show.
 *  - Pestaña "Invitados" de la Base (encabezados en la fila 1): una persona por fila, con la lista (Invitados o Prensa),
 *    acompañantes, de parte de quién, medio (prensa), estado y notas.
 *  - La cargan, cambian y borran los que ven el show en la app (Tano, Responsable, 2° responsable, road manager).
 *  - "Exportar a Sheets": arma una planilla por show en la carpeta "Invitados (app)" con las dos listas lado a lado,
 *    cada una por orden alfabético. Se reusa siempre la misma planilla del show (el link no cambia).
 *  - El ID lo pone la app (I-xxxxxxxx): si el cambio llega dos veces no se duplica.
 */
const INV = {
  hoja: 'Invitados',
  carpeta: 'Invitados (app)',
  enc: ['ID', 'Show', 'Lista', 'Nombre', 'Acompañantes', 'De parte de', 'Medio', 'Estado', 'Notas', 'Cargado por', 'Creado', 'Última modificación', 'Rev'],
  listas: ['Invitados', 'Prensa'],
  estados: ['Pendiente', 'Confirmado', 'No va'],
  maxAcomp: 20
};
const INV_CAMPO = { lista: 'Lista', nombre: 'Nombre', acomp: 'Acompañantes', de: 'De parte de', medio: 'Medio', estado: 'Estado', notas: 'Notas' };

function hojaInvitados_(ss) {
  let h = ss.getSheetByName(INV.hoja);
  if (h) return h;
  h = ss.insertSheet(INV.hoja);
  const c = nm => INV.enc.indexOf(nm) + 1;
  h.getRange(1, 1, 1, INV.enc.length).setValues([INV.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  h.setFrozenRows(1);
  h.getRange(2, c('Lista'), h.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(INV.listas, true).setAllowInvalid(false).build());
  h.getRange(2, c('Estado'), h.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(INV.estados, true).setAllowInvalid(false).build());
  ['Nombre', 'De parte de', 'Medio', 'Notas'].forEach(nm => h.getRange(2, c(nm), h.getMaxRows() - 1, 1).setNumberFormat('@'));
  h.hideColumns(c('Rev'));
  return h;
}

/** [{fila, id, show, lista, nombre, acomp, de, medio, estado, notas, quien, rev}] */
function leerInvitados_(ss) {
  const h = ss.getSheetByName(INV.hoja); if (!h) return [];
  const n = h.getLastRow() - 1; if (n < 1) return [];
  const enc = h.getRange(1, 1, 1, h.getLastColumn()).getDisplayValues()[0].map(x => x.trim());
  const disp = h.getRange(2, 1, n, enc.length).getDisplayValues();
  const out = [];
  disp.forEach((r, k) => {
    const g = nm => { const c = enc.indexOf(nm); return c < 0 ? '' : String(r[c] || '').trim(); };
    if (!g('ID')) return;
    out.push({ fila: k + 2, id: g('ID'), show: g('Show'), lista: g('Lista') || 'Invitados', nombre: g('Nombre'), acomp: Number(g('Acompañantes')) || 0,
      de: g('De parte de'), medio: g('Medio'), estado: g('Estado') || 'Pendiente', notas: g('Notas'), quien: g('Cargado por'), rev: Number(g('Rev')) || 0 });
  });
  return out;
}

/** Lo que baja a la app: solo de los shows que la persona ve. { show: [..] } */
function invitadosApp_(ss, fechas) {
  const ver = {}; fechas.forEach(f => { ver[f.id] = true; });
  const out = {};
  leerInvitados_(ss).forEach(x => { if (!ver[x.show]) return; const o = Object.assign({}, x); delete o.fila; (out[x.show] = out[x.show] || []).push(o); });
  return out;
}

function valorInv_(campo, v) {
  if (campo === 'acomp') return Math.max(0, Math.min(INV.maxAcomp, Math.round(Number(v) || 0)));
  if (campo === 'lista') return INV.listas.indexOf(v) >= 0 ? v : 'Invitados';
  if (campo === 'estado') return INV.estados.indexOf(v) >= 0 ? v : 'Pendiente';
  return textoCelda_(txtAlta_(v, campo === 'notas' ? 500 : 120));
}

/** op.tipo 'invitado': accion crear {id, show, datos} | editar {id, base (rev), cambios} | borrar {id} */
function opInvitado_(yo, op) {
  const ss = base_(), h = hojaInvitados_(ss), c = nm => INV.enc.indexOf(nm) + 1, ahora = new Date();
  const id = String(op.id || '');
  if (!/^I-[A-Za-z0-9]{4,}$/.test(id)) return { estado: 'error', msg: 'Falta el ID del invitado' };
  const ya = leerInvitados_(ss).find(x => x.id === id);
  const showDe = ya ? ya.show : String(op.show || '');
  const s = showApp_(ss, showDe, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + showDe };
  if (!s.puede) return { estado: 'error', msg: 'La lista de invitados la cargan Tano, los responsables y el road manager del show' };
  if (op.accion === 'crear') {
    if (ya) return { estado: 'ok', resumen: 'Invitado ' + id + ' (ya estaba cargado)' };
    const d = op.datos || {};
    if (!String(d.nombre || '').trim()) return { estado: 'error', msg: 'Falta el nombre' };
    const fila = INV.enc.map(() => '');
    Object.keys(INV_CAMPO).forEach(k => { fila[c(INV_CAMPO[k]) - 1] = valorInv_(k, d[k]); });
    fila[c('ID') - 1] = id; fila[c('Show') - 1] = showDe;
    fila[c('Cargado por') - 1] = yo.nombre; fila[c('Creado') - 1] = ahora; fila[c('Última modificación') - 1] = ahora; fila[c('Rev') - 1] = 1;
    h.getRange(Math.max(h.getLastRow() + 1, 2), 1, 1, INV.enc.length).setValues([fila]);
    return { estado: 'ok', resumen: showDe + ' · ' + valorInv_('lista', d.lista) + ': + ' + valorInv_('nombre', d.nombre) };
  }
  if (!ya) return op.accion === 'borrar' ? { estado: 'ok', resumen: 'Borrar invitado ' + id + ': ya no estaba' } : { estado: 'error', msg: 'No encuentro a esa persona en la lista (¿la borraron?)' };
  const texto = x => x.lista + ': ' + x.nombre + (x.acomp ? ' +' + x.acomp : '') + (x.medio ? ' (' + x.medio + ')' : '') + ' · ' + x.estado;
  if (op.accion === 'editar') {
    if (op.base != null && Number(op.base) !== ya.rev) { const a = Object.assign({}, ya); delete a.fila; return { estado: 'conflicto', msg: 'Mientras tanto alguien cambió a ' + ya.nombre + ' en la lista.', actual: a }; }
    const cambios = op.cambios || {};
    Object.keys(cambios).forEach(k => { if (INV_CAMPO[k]) h.getRange(ya.fila, c(INV_CAMPO[k])).setValue(valorInv_(k, cambios[k])); });
    h.getRange(ya.fila, c('Última modificación')).setValue(ahora); h.getRange(ya.fila, c('Rev')).setValue(ya.rev + 1);
    return { estado: 'ok', resumen: ya.show + ' · ' + ya.nombre + ' editado (' + Object.keys(cambios).join(', ') + ')', antes: texto(ya) };
  }
  if (op.accion === 'borrar') {
    h.deleteRow(ya.fila); // queda en el Historial app con todos sus datos
    return { estado: 'ok', resumen: ya.show + ' · ' + ya.nombre + ' sacado de ' + ya.lista, antes: texto(ya) };
  }
  return { estado: 'error', msg: 'Acción desconocida' };
}

/** Planilla para mandar a la puerta / al lugar: Invitados y Prensa lado a lado, cada una A→Z. Devuelve {url}. */
function exportarInvitados_(yo, show) {
  const ss = base_(), s = showApp_(ss, show, yo);
  if (!s) return { ok: false, msg: 'No encuentro el show ' + show };
  if (!s.puede) return { ok: false, msg: 'La exportan Tano, los responsables y el road manager del show' };
  const d = s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues()[0], g = nm => { const k = s.enc.indexOf(nm); return k < 0 ? '' : String(d[k] || '').trim(); };
  const titulo = 'Invitados · ' + [g('Artista'), g('Evento / Venue'), g('Fecha')].filter(Boolean).join(' · ');
  const xs = leerInvitados_(ss).filter(x => x.show === show && x.estado !== 'No va');
  const az = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
  const inv = xs.filter(x => x.lista !== 'Prensa').sort(az), pre = xs.filter(x => x.lista === 'Prensa').sort(az);
  const total = l => l.reduce((t, x) => t + 1 + x.acomp, 0);
  const filas = Math.max(inv.length, pre.length);
  const enc = ['Invitados', 'Acomp.', 'De parte de', 'Estado', '', 'Prensa', 'Medio', 'Acomp.', 'Estado'];
  const datos = [];
  for (let k = 0; k < filas; k++) {
    const a = inv[k], b = pre[k];
    datos.push([a ? a.nombre : '', a ? (a.acomp ? '+' + a.acomp : '') : '', a ? a.de : '', a ? a.estado : '', '', b ? b.nombre : '', b ? b.medio : '', b ? (b.acomp ? '+' + b.acomp : '') : '', b ? b.estado : '']);
  }
  const props = PropertiesService.getScriptProperties(), clave = 'inv_' + show;
  let pl = null;
  try { const fid = props.getProperty(clave); if (fid) pl = SpreadsheetApp.openById(fid); } catch (e) { pl = null; }
  if (!pl) {
    pl = SpreadsheetApp.create(titulo);
    try { const f = DriveApp.getFileById(pl.getId()); f.moveTo(carpetaInvitados_()); } catch (e) { console.error('carpeta invitados: ' + e); }
    props.setProperty(clave, pl.getId());
  } else { try { pl.rename(titulo); } catch (e) {} }
  const h = pl.getSheets()[0];
  h.clear();
  h.getRange(1, 1).setValue(titulo).setFontWeight('bold');
  h.getRange(2, 1).setValue('Invitados: ' + total(inv) + ' personas · Prensa: ' + total(pre) + ' personas · Actualizado ' + Utilities.formatDate(new Date(), APP.tz, 'dd/MM HH:mm'));
  h.getRange(4, 1, 1, enc.length).setValues([enc]).setFontWeight('bold');
  if (datos.length) h.getRange(5, 1, datos.length, enc.length).setValues(datos);
  try { h.setFrozenRows(4); } catch (e) {}
  try { const p = equipo_(ss).find(q => q.nombre.toLowerCase() === yo.nombre.toLowerCase()); if (p && p.mail) DriveApp.getFileById(pl.getId()).addEditor(p.mail); } catch (e) { console.error(e); }
  return { ok: true, url: pl.getUrl(), invitados: total(inv), prensa: total(pre) };
}

function carpetaInvitados_() {
  const raiz = DriveApp.getFileById(BASE_ID).getParents().next();
  const it = raiz.getFoldersByName(INV.carpeta);
  return it.hasNext() ? it.next() : raiz.createFolder(INV.carpeta);
}
