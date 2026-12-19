/** Responsables desde la app: Responsable, 2° y un 3° (reemplazo) por fecha o por gira.
 *  - Responsable y 2° viven en sus columnas de Shows / Giras (como siempre). El 3° va en la pestaña oculta "Reemplazos (app)"
 *    (ID de show o de gira → nombre): ve y edita el show igual que los otros dos (asignados_), sin agregar columnas a la Base.
 *  - Tano cambia los tres. El Responsable y el 2° de esa fecha / gira pueden poner o sacar el 3° (pedir un reemplazo).
 *  - En una gira, se cambia la fila de la gira y todas sus fechas.
 */
const RESP3 = { hoja: 'Reemplazos (app)', enc: ['ID', '3° responsable', 'Quién', 'Cuándo'] };
let TERC_ = null; // se lee una vez por ejecución

function terceros_() {
  if (TERC_) return TERC_;
  TERC_ = {};
  try {
    const h = hojaOculta_(base_(), RESP3.hoja, RESP3.enc, false); if (!h) return TERC_;
    const n = h.getLastRow() - 1; if (n < 1) return TERC_;
    h.getRange(2, 1, n, 2).getDisplayValues().forEach(r => { const id = r[0].trim(), x = r[1].trim(); if (id && x) TERC_[id] = x; });
  } catch (e) { console.error('reemplazos: ' + e); }
  return TERC_;
}
/** 3° responsable de una fila (show o gira). */
function terceroFila_(d, i) {
  const t = terceros_(), cI = d.enc.indexOf('ID'), cG = typeof GIRA !== 'undefined' ? d.enc.indexOf(GIRA.colGira) : -1;
  const id = cI >= 0 ? String(d.disp[i][cI] || '').trim() : '', gid = cG >= 0 ? String(d.disp[i][cG] || '').trim() : '';
  return t[id] || (gid ? t[gid] : '') || '';
}

function ponerTercero_(ss, id, nombre, yo) {
  const h = hojaOculta_(ss, RESP3.hoja, RESP3.enc, true), n = h.getLastRow() - 1;
  const ids = n > 0 ? h.getRange(2, 1, n, 1).getDisplayValues().map(r => r[0].trim()) : [], k = ids.indexOf(id);
  if (!nombre) { if (k >= 0) h.deleteRow(k + 2); }
  else if (k >= 0) h.getRange(k + 2, 2, 1, 3).setValues([[nombre, yo.nombre, String(Date.now())]]);
  else h.appendRow([id, nombre, yo.nombre, String(Date.now())]);
  TERC_ = null;
}

/** op.tipo 'resp': {show | gira, r: [responsable, 2°, 3°], base: [como estaban]} */
function opResp_(yo, op) {
  const ss = base_(), gid = String(op.gira || ''), id = String(op.show || '');
  const filas = []; // {sh, enc, fila}
  if (gid) {
    [GIRA.hoja, GIRA.hojaTerm].forEach(nm => {
      const d = datosHoja_(ss, nm); if (!d) return;
      d.vals.forEach((_, i) => { if (giraFila_(d, i) === gid) filas.push({ sh: d.sh, enc: d.enc, fila: CFG.filaEncabezados + 1 + i, esGira: !idFila_(d, i) }); });
    });
  } else { const s = showApp_(ss, id, yo); if (s) filas.push({ sh: s.sh, enc: s.enc, fila: s.fila, esGira: false }); }
  if (!filas.length) return { estado: 'error', msg: 'No encuentro ' + (gid || id) };
  const cab = filas.find(f => f.esGira) || filas[0], g = nm => { const c = cab.enc.indexOf(nm) + 1; return c ? cab.sh.getRange(cab.fila, c).getDisplayValue().trim() : ''; };
  const clave = gid || id, act = [g('Responsable'), g('2° responsable'), terceros_()[clave] || ''];
  const nuevo = (Array.isArray(op.r) ? op.r : []).concat(['', '', '']).slice(0, 3).map(x => String(x || '').trim());
  const b = (Array.isArray(op.base) ? op.base : []).concat(['', '', '']).slice(0, 3).map(x => String(x || '').trim());
  const cambia = [0, 1, 2].filter(k => nuevo[k] !== act[k]);
  if (!cambia.length) return { estado: 'ok', resumen: clave + ' · responsables sin cambios', resp: act };
  const esResp = act.slice(0, 2).some(x => x && x.toLowerCase() === yo.nombre.toLowerCase());
  if (!yo.esTano && !(esResp && cambia.every(k => k === 2))) return { estado: 'error', msg: esResp ? 'El Responsable y el 2° los cambia Tano; vos podés poner o sacar el 3° (reemplazo).' : 'Solo Tano o los responsables de ' + clave + ' cambian sus responsables.' };
  if (cambia.some(k => b[k] !== act[k])) return { estado: 'conflicto', msg: 'Mientras tanto cambiaron los responsables de ' + clave + ' (ahora: ' + (act.filter(Boolean).join(', ') || 'sin responsable') + ').', actual: act };
  const validos = personas_(ss).map(p => p.nombre.toLowerCase());
  const malo = nuevo.find(x => x && validos.indexOf(x.toLowerCase()) < 0);
  if (malo) return { estado: 'error', msg: malo + ' no está en la pestaña Equipo' };
  if (nuevo[1] && nuevo[1].toLowerCase() === nuevo[0].toLowerCase()) return { estado: 'error', msg: 'El Responsable y el 2° tienen que ser personas distintas' };
  if ((cambia.indexOf(0) >= 0 || cambia.indexOf(1) >= 0)) {
    filas.forEach(f => {
      ['Responsable', '2° responsable'].forEach((nm, k) => { const c = f.enc.indexOf(nm) + 1; if (c && cambia.indexOf(k) >= 0) f.sh.getRange(f.fila, c).setValue(nuevo[k]); });
      const cM = f.enc.indexOf('Última modificación') + 1; if (cM) f.sh.getRange(f.fila, cM).setValue(new Date());
    });
    SpreadsheetApp.flush();
    filas.filter(f => f.sh.getName() === 'Shows').forEach(f => { try { sincronizarFila_(f.sh, f.fila); } catch (e) { console.error('resp ' + clave + ': ' + e); } }); // planillas personales; giras: en la sincronización de cada hora
  }
  if (cambia.indexOf(2) >= 0) ponerTercero_(ss, clave, nuevo[2], yo);
  const txt = xs => ['Responsable', '2°', '3°'].map((t, k) => xs[k] ? t + ': ' + xs[k] : '').filter(Boolean).join(' · ') || 'sin responsable';
  return { estado: 'ok', resp: nuevo, resumen: clave + ' · ' + txt(nuevo), antes: txt(act) };
}
