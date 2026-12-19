/** Setlist por show (B2).
 *  - Pestaña "Setlists" de la Base: una canción por fila (Show, Orden, Canción, Bis). La lista de un show se guarda entera.
 *  - La cargan los que ven el show (Tano, Responsable, 2°, road manager). rev = id del último cambio: si llega un cambio
 *    hecho sobre otra versión, vuelve como conflicto para decidir.
 *  - Baja a la app el setlist de los shows que la persona ve (sirve también para "Copiar de otro show").
 */
const SETL = { hoja: 'Setlists', enc: ['Show', 'Orden', 'Canción', 'Bis', 'Cargado por', 'Cuándo', 'Rev'], max: 60 };

function hojaSetlists_(ss, crear) {
  let h = ss.getSheetByName(SETL.hoja);
  if (!h && crear) {
    h = ss.insertSheet(SETL.hoja);
    h.getRange(1, 1, 1, SETL.enc.length).setValues([SETL.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1); h.getRange('A:A').setNumberFormat('@'); h.getRange('C:C').setNumberFormat('@'); h.getRange('G:G').setNumberFormat('@');
    h.setColumnWidth(3, 320);
  }
  return h;
}

/** {show: {rev, quien, canciones: [{t, bis}], filas: [n…]}} */
function leerSetlists_(ss) {
  const h = hojaSetlists_(ss, false), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, SETL.enc.length).getValues().forEach((r, k) => {
    const id = String(r[0] || '').trim(); if (!id) return;
    const s = out[id] = out[id] || { rev: String(r[6] || ''), quien: String(r[4] || ''), canciones: [], filas: [], _o: [] };
    s._o.push({ o: Number(r[1]) || 0, t: String(r[2] || ''), bis: r[3] === true || /^(s[ií]|true|bis)$/i.test(String(r[3])) });
    s.filas.push(k + 2);
  });
  Object.keys(out).forEach(id => { const s = out[id]; s.canciones = s._o.sort((a, b) => a.o - b.o).map(x => ({ t: x.t, bis: x.bis })).filter(x => x.t.trim()); delete s._o; });
  return out;
}

function setlistsApp_(ss, fechas) {
  const ver = {}; fechas.forEach(f => { ver[f.id] = true; });
  const todo = leerSetlists_(ss), out = {};
  Object.keys(todo).forEach(id => { if (ver[id]) out[id] = { rev: todo[id].rev, quien: todo[id].quien, canciones: todo[id].canciones }; });
  return out;
}

/** op.tipo 'setlist': {show, base (rev), canciones: [{t, bis}]} — reemplaza la lista entera. */
function opSetlist_(yo, op) {
  const ss = base_(), id = String(op.show || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + id };
  const nuevas = (Array.isArray(op.canciones) ? op.canciones : []).map(x => ({ t: String((x && x.t) || '').replace(/\s+/g, ' ').trim().slice(0, 120), bis: !!(x && x.bis) })).filter(x => x.t).slice(0, SETL.max);
  const act = leerSetlists_(ss)[id] || { rev: '', canciones: [], filas: [] };
  if (String(op.base || '') !== act.rev) return { estado: 'conflicto', msg: 'Mientras tanto ' + (act.quien || 'alguien') + ' cambió el setlist de ' + id + '.', actual: { rev: act.rev, quien: act.quien, canciones: act.canciones } };
  const h = hojaSetlists_(ss, true);
  act.filas.slice().sort((a, b) => b - a).forEach(f => h.deleteRow(f));
  if (nuevas.length) {
    const ahora = new Date(), filas = nuevas.map((x, k) => [id, k + 1, textoCelda_(x.t), x.bis ? 'Sí' : '', yo.nombre, ahora, String(op.uid || '')]);
    h.getRange(h.getLastRow() + 1, 1, filas.length, SETL.enc.length).setValues(filas);
  }
  const txt = xs => xs.map((x, k) => (k + 1) + '. ' + x.t + (x.bis ? ' (bis)' : '')).join(' / ');
  return { estado: 'ok', setlist: { rev: String(op.uid || ''), quien: yo.nombre, canciones: nuevas },
    resumen: id + ' · setlist: ' + (nuevas.length ? nuevas.length + ' canciones' : 'vacío'), antes: txt(act.canciones).slice(0, 1000) };
}
