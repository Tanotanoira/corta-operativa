/** Desde la app:
 *  - Archivos y links de algunos pendientes: rider y backline que mandó el lugar, pólizas del seguro, pasajes.
 *    Los archivos van a Drive (Staff y seguros → Adjuntos (app) → ID del show); la lista, a la pestaña oculta "Adjuntos (app)".
 *  - Restricciones alimentarias del staff, por persona (sirven para todos los shows): pestaña "Alimentación".
 */
const ADJ = {
  hoja: 'Adjuntos (app)',
  enc: ['Show', 'Pendiente', 'Clave', 'Tipo', 'Nombre', 'Link', 'Quién', 'Cuándo'],
  items: ['Rider', 'Backline', 'Seguros', 'Pasajes', 'Flyer/logos enviados'],
  carpeta: 'Adjuntos (app)',
  maxMB: 10
};
const ALIM = { hoja: 'Alimentación', enc: ['Nombre', 'Restricción', 'Detalle', 'Cargó', 'Cuándo'], opciones: ['Celíaco', 'Vegetariano', 'Vegano', 'Otro'] };

function leerAdj_(ss) {
  const h = hojaOculta_(ss, ADJ.hoja, ADJ.enc, false), out = []; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, ADJ.enc.length).getDisplayValues().forEach((r, k) => {
    if (r[0] && r[2]) out.push({ fila: k + 2, show: r[0], i: r[1], k: r[2], clase: r[3], n: r[4], u: r[5], quien: r[6] });
  });
  return out;
}

/** {show: {pendiente: [{k, clase, n, u, quien}]}} solo de los shows que la persona ve. */
function adjApp_(ss, fechas) {
  const ver = {}, out = {}; fechas.forEach(f => { ver[f.id] = 1; });
  leerAdj_(ss).forEach(a => {
    if (!ver[a.show]) return;
    const s = out[a.show] = out[a.show] || {};
    (s[a.i] = s[a.i] || []).push({ k: a.k, clase: a.clase, n: a.n, u: a.u, quien: a.quien });
  });
  return out;
}

function carpetaAdj_(id) {
  const raiz = DriveApp.getFolderById(CFG.carpetaStaff), it = raiz.getFoldersByName(ADJ.carpeta), c = it.hasNext() ? it.next() : raiz.createFolder(ADJ.carpeta);
  const it2 = c.getFoldersByName(id); return it2.hasNext() ? it2.next() : c.createFolder(id);
}

/** op: {show, i, accion: agregar | quitar, k, clase: archivo | link, nombre, url, archivo: {b64, mime}} */
function opAdjunto_(yo, op) {
  if (ADJ.items.indexOf(op.i) < 0) return { estado: 'error', msg: 'A ' + op.i + ' no se le adjuntan archivos' };
  const ss = base_(), id = String(op.show || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + id };
  const k = String(op.k || ''); if (!/^A[0-9a-z]{6,24}$/i.test(k)) return { estado: 'error', msg: 'Adjunto desconocido' };
  const h = hojaOculta_(ss, ADJ.hoja, ADJ.enc, true), ya = leerAdj_(ss).find(a => a.k === k);
  if (op.accion === 'quitar') {
    if (!ya) return { estado: 'ok', resumen: id + ' · ' + op.i + ': ' + (op.nombre || 'adjunto') + ' ya no estaba' };
    h.deleteRow(ya.fila);
    return { estado: 'ok', resumen: id + ' · ' + op.i + ': − ' + ya.n, antes: ya.u };
  }
  if (op.accion !== 'agregar') return { estado: 'error', msg: 'Acción desconocida' };
  if (ya) return { estado: 'ok', resumen: id + ' · ' + op.i + ': ' + ya.n + ' ya estaba', adjunto: { show: id, i: op.i, k: k, clase: ya.clase, n: ya.n, u: ya.u, quien: ya.quien } };
  let nombre = String(op.nombre || '').trim().slice(0, 120), url = '';
  if (op.clase === 'link') {
    url = String(op.url || '').trim();
    if (!/^https?:\/\/\S+$/i.test(url) || url.length > 1500) return { estado: 'error', msg: 'El link no es válido' };
    if (!nombre) nombre = url.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 60);
  } else if (op.clase === 'archivo') {
    if (!op.archivo || !op.archivo.b64) return { estado: 'error', msg: 'No llegó el archivo' };
    const bytes = Utilities.base64Decode(op.archivo.b64);
    if (bytes.length > ADJ.maxMB * 1048576) return { estado: 'error', msg: 'El archivo pesa más de ' + ADJ.maxMB + ' MB' };
    if (!nombre) nombre = 'archivo';
    const nom = (id + ' · ' + op.i + ' · ' + nombre).replace(/[\\/:*?"<>|]/g, ' ');
    url = carpetaAdj_(id).createFile(Utilities.newBlob(bytes, op.archivo.mime || 'application/octet-stream', nom)).getUrl();
  } else return { estado: 'error', msg: 'Tipo de adjunto desconocido' };
  h.appendRow([id, op.i, k, op.clase, textoCelda_(nombre), url, yo.nombre, new Date()]);
  return { estado: 'ok', resumen: id + ' · ' + op.i + ': + ' + nombre, adjunto: { show: id, i: op.i, k: k, clase: op.clase, n: nombre, u: url, quien: yo.nombre } };
}

/** {nombre en minúsculas: {r, d}} */
function alimApp_(ss) {
  const h = ss.getSheetByName(ALIM.hoja), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, 3).getDisplayValues().forEach(r => {
    const nom = r[0].trim(); if (!nom) return;
    out[nom.toLowerCase()] = { r: ALIM.opciones.indexOf(r[1].trim()) >= 0 ? r[1].trim() : '', d: r[2].trim() };
  });
  return out;
}

/** op: {show, nombre, r (vacío = ninguna), d (si r es Otro)}. Queda por persona: sirve para todos los shows. */
function opAlim_(yo, op) {
  const ss = base_(), id = String(op.show || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + id };
  const nom = String(op.nombre || '').trim().slice(0, 80), r = String(op.r || '').trim();
  if (!nom) return { estado: 'error', msg: 'Falta el nombre' };
  if (r && ALIM.opciones.indexOf(r) < 0) return { estado: 'error', msg: 'Restricción desconocida' };
  const d = r === 'Otro' ? String(op.d || '').trim().slice(0, 200) : '';
  let h = ss.getSheetByName(ALIM.hoja);
  if (!h) {
    h = ss.insertSheet(ALIM.hoja);
    h.getRange(1, 1, 1, ALIM.enc.length).setValues([ALIM.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1); h.getRange(1, 1, h.getMaxRows(), 4).setNumberFormat('@'); h.setColumnWidth(1, 200); h.setColumnWidth(3, 260);
  }
  const n = h.getLastRow() - 1, v = n > 0 ? h.getRange(2, 1, n, 3).getDisplayValues() : [], j = v.findIndex(x => x[0].trim().toLowerCase() === nom.toLowerCase());
  const antes = j >= 0 ? [v[j][1], v[j][2]].filter(Boolean).join(': ') : '';
  h.getRange(j >= 0 ? j + 2 : h.getLastRow() + 1, 1, 1, ALIM.enc.length).setValues([[textoCelda_(j >= 0 ? v[j][0].trim() : nom), r || 'Ninguna', textoCelda_(d), yo.nombre, new Date()]]);
  return { estado: 'ok', resumen: 'Alimentación · ' + nom + ': ' + (r ? r + (d ? ' (' + d + ')' : '') : 'ninguna'), antes: antes };
}
