/**
 * Pedido de hospitality por show (B5): cuántas comidas y cuántas con restricción, del staff que va
 * y las restricciones de la pestaña "Alimentación". Solo lo necesario para la comida: nada de salud de más.
 * La app arma el texto para el venue; acá se exporta a Google Sheets (carpeta de adjuntos del show).
 */
const HOSP = { falta: '[A COMPLETAR]', grupos: [['Vegetariano', 'Vegetarianas'], ['Vegano', 'Veganas'], ['Celíaco', 'Sin TACC (celíacos)'], ['Otro', 'Otras']] };

/** gente: [{nombre, puesto}] · al: alimApp_ → {total, comunes, grupos: [{r, titulo, n, detalle: [..]}], sinCargar: [nombres], filas: [[persona, puesto, comida, detalle]]} */
function cuentaHosp_(gente, al) {
  const out = { total: gente.length, comunes: 0, grupos: HOSP.grupos.map(g => ({ r: g[0], titulo: g[1], n: 0, detalle: [] })), sinCargar: [], filas: [] };
  gente.forEach(x => {
    const a = al[x.nombre.toLowerCase()];
    if (!a) { out.sinCargar.push(x.nombre); out.filas.push([x.nombre, x.puesto, HOSP.falta, '']); return; }
    if (!a.r) { out.comunes++; return; }
    const g = out.grupos.find(y => y.r === a.r); g.n++;
    if (a.r === 'Otro' && a.d) g.detalle.push(a.d);
    out.filas.push([x.nombre, x.puesto, g.titulo, a.r === 'Otro' ? a.d || HOSP.falta : '']);
  });
  return out;
}

function planillaHosp_(yo, id) {
  const ss = base_(), s = showApp_(ss, id, yo);
  if (!s) return { ok: false, msg: 'No encuentro el show ' + id };
  if (!s.puede) return { ok: false, msg: 'No tenés asignado ' + id };
  const g = nm => { const c = s.enc.indexOf(nm) + 1; return c ? s.sh.getRange(s.fila, c).getDisplayValue().trim() : ''; };
  const fid = s.enc.indexOf('Staff y seguro') >= 0 ? idDeLink_(s.sh.getRange(s.fila, s.enc.indexOf('Staff y seguro') + 1)) : '';
  if (!fid) return { ok: false, msg: id + ' todavía no tiene planilla de staff' };
  const vistos = {};
  const gente = staffApp_(fid).filter(x => x.nombre && ['No', 'No va'].indexOf(x.conf) < 0 && !vistos[x.nombre.toLowerCase()] && (vistos[x.nombre.toLowerCase()] = 1));
  const c = cuentaHosp_(gente, alimApp_(ss));
  const pr = propsP_(), k = 'hosp_' + id; let f = null;
  const ya = pr.getProperty(k); if (ya) { try { f = SpreadsheetApp.openById(ya); } catch (e) { f = null; } }
  const nombre = id + ' · ' + (g('Artista') || 'Show') + ' · Hospitality';
  if (!f) { f = SpreadsheetApp.create(nombre); DriveApp.getFileById(f.getId()).moveTo(carpetaAdj_(id)); pr.setProperty(k, f.getId()); }
  else if (f.getName() !== nombre) f.rename(nombre);
  zonaBA_(f);
  const h = f.getSheets()[0]; h.setName('Hospitality'); h.clear();
  const filas = [['PEDIDO DE HOSPITALITY', '', '', ''],
    [(g('Evento / Venue') || 'A confirmar') + (g('Ciudad') ? ' · ' + g('Ciudad') : '') + ' · ' + (g('Artista') || '') + ' · ' + (g('Fecha') || 'A confirmar'), '', '', ''],
    ['Actualizado ' + Utilities.formatDate(new Date(), APP.tz, 'dd/MM/yyyy HH:mm') + ' por ' + yo.nombre, '', '', ''], ['', '', '', ''],
    ['Comidas', c.total, '', ''], ['Comunes', c.comunes, '', '']];
  c.grupos.forEach(x => filas.push([x.titulo, x.n, x.detalle.join(', '), '']));
  if (c.sinCargar.length) filas.push(['Sin la restricción cargada', c.sinCargar.length, HOSP.falta, '']);
  filas.push(['', '', '', '']);
  const cab = filas.length + 1;
  filas.push(['Persona', 'Puesto', 'Comida', 'Detalle']);
  c.filas.forEach(r => filas.push(r));
  h.getRange(1, 1, filas.length, 4).setValues(filas);
  h.getRange(1, 1).setFontWeight('bold').setFontSize(13);
  h.getRange(5, 1, filas.length - 4, 1).setFontWeight('bold');
  h.getRange(cab, 1, 1, 4).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  h.autoResizeColumns(1, 4);
  return { ok: true, url: f.getUrl(), total: c.total, sinCargar: c.sinCargar.length };
}
