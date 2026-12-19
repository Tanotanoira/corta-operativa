/** Fichas de lugares: dirección, acceso, contacto técnico y notas. Se cargan desde la app y sirven para todos los shows en ese lugar.
 *  Pestaña oculta "Lugares (app)", un renglón por lugar. La clave sale del venue y la ciudad del show, sin tildes ni mayúsculas.
 *  Las edita quien tiene asignado un show ahí. rev funciona igual que en la hoja de ruta.
 */
const LUG = { hoja: 'Lugares (app)', enc: ['Clave', 'Rev', 'Datos', 'Quién', 'Cuándo'] };

function claveLugar_(venue, ciudad) {
  const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const v = n(venue), c = n(ciudad);
  return !v || v === 'aconfirmar' ? '' : v + '|' + (c === 'aconfirmar' ? '' : c);
}

function leerLugares_(ss) {
  const h = hojaOculta_(ss, LUG.hoja, LUG.enc, false), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, LUG.enc.length).getValues().forEach((r, k) => {
    if (!r[0]) return;
    let d = null; try { d = JSON.parse(r[2]); } catch (e) { console.error('lugar ' + r[0] + ': ' + e); }
    out[r[0]] = { rev: String(r[1]), d: d, quien: String(r[3] || ''), fila: k + 2 };
  });
  return out;
}

/** Solo las fichas de los lugares donde la persona tiene shows. */
function lugaresApp_(ss, fechas) {
  const todo = leerLugares_(ss), out = {};
  fechas.forEach(f => { const x = f.lug && todo[f.lug]; if (x && x.d) out[f.lug] = { rev: x.rev, d: x.d, quien: x.quien }; });
  return out;
}

/** op: {show, clave, base (rev), datos: {dir, acceso, tecnico, tel, notas}} */
function opLugar_(yo, op) {
  const ss = base_(), s = showApp_(ss, String(op.show || ''), yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + op.show };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + op.show };
  const ver = nm => { const c = s.enc.indexOf(nm) + 1; return c ? s.sh.getRange(s.fila, c).getDisplayValue().trim() : ''; };
  const venue = ver('Evento / Venue'), clave = claveLugar_(venue, ver('Ciudad'));
  if (!clave || clave !== op.clave) return { estado: 'error', msg: 'El lugar de ' + op.show + ' cambió en la Base. Revisá la ficha y volvé a guardarla.' };
  const act = leerLugares_(ss)[clave];
  if ((act ? act.rev : '') !== String(op.base || '')) return { estado: 'conflicto', msg: ((act && act.quien) || 'Alguien') + ' cambió la ficha de ' + venue + ' mientras tanto.', actual: act ? { rev: act.rev, d: act.d, quien: act.quien } : { rev: '', d: null } };
  const t = (x, n) => String(x == null ? '' : x).trim().slice(0, n), d = op.datos || {};
  const limpio = { dir: t(d.dir, 300), acceso: t(d.acceso, 600), tecnico: t(d.tecnico, 120), tel: t(d.tel, 40), notas: t(d.notas, 3000) };
  const h = hojaOculta_(ss, LUG.hoja, LUG.enc, true);
  h.getRange(act ? act.fila : h.getLastRow() + 1, 1, 1, LUG.enc.length).setValues([[clave, op.uid, JSON.stringify(limpio), yo.nombre, new Date()]]);
  SpreadsheetApp.flush();
  return { estado: 'ok', resumen: 'Ficha de lugar: ' + venue, antes: act && act.d ? JSON.stringify(act.d) : '', lugar: { clave: clave, v: { rev: op.uid, d: limpio, quien: yo.nombre } } };
}
