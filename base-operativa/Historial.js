/**
 * Historial de freelancers (B8): en qué shows trabajó cada persona del staff (artista, puesto, si confirmó),
 * leído de las planillas de Staff y seguro de todos los shows (activos, terminados y giras), y notas internas.
 * Lo ven Tano y quienes están a cargo de algún show (responsables). Las notas van en la pestaña oculta "Staff notas (app)".
 */
const HIST = { hoja: 'Staff notas (app)', enc: ['Nombre', 'Notas', 'Quién', 'Cuándo'] };

function puedeHist_(ss, yo) {
  if (yo.esTano) return true;
  const yoN = yo.nombre.toLowerCase();
  return ['Shows', GIRA.hoja].some(nm => {
    const d = nm === 'Shows' ? datosBase_() : datosHoja_(ss, nm); if (!d) return false;
    return d.disp.some((_, i) => asignados_(d, i).indexOf(yoN) >= 0);
  });
}

function notasStaff_(ss) {
  const h = hojaOculta_(ss, HIST.hoja, HIST.enc, false), out = {}; if (!h || h.getLastRow() < 2) return out;
  h.getRange(2, 1, h.getLastRow() - 1, HIST.enc.length).getValues().forEach((r, k) => { const n = String(r[0] || '').trim(); if (n) out[n.toLowerCase()] = { notas: String(r[1] || ''), quien: String(r[2] || ''), fila: k + 2 }; });
  return out;
}

function historialStaff_(yo, nombre) {
  const ss = base_(), k = String(nombre || '').trim().toLowerCase();
  if (!k) return { ok: false, msg: 'Falta el nombre' };
  if (!puedeHist_(ss, yo)) return { ok: false, msg: 'El historial lo ven Tano y los responsables' };
  const shows = [];
  ['Shows', GIRA.hoja, PAGO.hoja, GIRA.hojaTerm].forEach(nm => {
    const d = nm === 'Shows' ? datosBase_() : datosHoja_(ss, nm); if (!d) return;
    const g = (i, c) => { const j = d.enc.indexOf(c); return j < 0 ? '' : String(d.disp[i][j] || '').trim(); };
    d.disp.forEach((_, i) => {
      const id = idFila_(d, i), fid = id && fidDe_((d.urls[i] || {})['Staff y seguro'] || ''); if (!fid) return;
      let st = []; try { st = staffApp_(fid); } catch (e) { return; }
      const f = d.vals[i][d.enc.indexOf('Fecha')];
      st.filter(x => x.nombre.toLowerCase() === k).forEach(x => shows.push({ id: id, fecha: f instanceof Date ? Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd') : '', artista: g(i, 'Artista'), venue: g(i, 'Evento / Venue'), puesto: x.puesto, conf: x.conf, nota: x.nota }));
    });
  });
  shows.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const n = notasStaff_(ss)[k];
  return { ok: true, nombre: nombre, shows: shows, notas: n ? n.notas : '', notasQuien: n ? n.quien : '' };
}

function notaStaff_(yo, nombre, notas) {
  const ss = base_(), nom = String(nombre || '').trim();
  if (!nom) return { ok: false, msg: 'Falta el nombre' };
  if (!puedeHist_(ss, yo)) return { ok: false, msg: 'Las notas las cargan Tano y los responsables' };
  const h = hojaOculta_(ss, HIST.hoja, HIST.enc, true), ya = notasStaff_(ss)[nom.toLowerCase()];
  h.getRange(ya ? ya.fila : h.getLastRow() + 1, 1, 1, HIST.enc.length).setValues([[nom, textoCelda_(String(notas || '').slice(0, 2000)), yo.nombre, new Date()]]);
  return { ok: true };
}
