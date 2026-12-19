/** Pendientes de cada show desde la app.
 *  - Los requisitos de siempre (Rider, Backline…) se guardan en las columnas de Shows / Giras, igual que si se editaran a mano.
 *    Los de staff no se marcan acá: salen solos de la planilla de Staff y seguro.
 *  - Responsable, fecha límite y los pendientes que no tienen columna van en la pestaña oculta "Pendientes (app)".
 *  - Conflictos por campo: solo hay conflicto si alguien cambió ese mismo campo mientras tanto, también si fue a mano en la planilla.
 */
const PEND = {
  hoja: 'Pendientes (app)',
  alias: { Logos: 'Flyer/logos enviados' }, // nombres viejos guardados en la pestaña
  enc: ['Show', 'Pendiente', 'Datos', 'Quién', 'Cuándo'],
  estados: ['No', 'Resuelto', 'N/A'],
  // dias: cuántos días antes del show vence (negativo: después). extra: no tiene columna en la Base. tano: solo lo ve Tano.
  // porFecha: en una gira va fecha por fecha (cada show se anuncia aparte): no se junta ni se copia a toda la gira.
  items: [
    { i: 'Rider', g: 'Técnica', dias: 21 }, { i: 'Backline', g: 'Técnica', dias: 14 },
    { i: 'Sonidista', g: 'Técnica', dias: 14 }, { i: 'Monitorista', g: 'Técnica', dias: 14 }, { i: 'Luces', g: 'Técnica', dias: 14 }, { i: 'Stage', g: 'Técnica', dias: 14 },
    { i: 'Fotógrafo', g: 'Comunicación y logística', dias: 10 }, { i: 'Flyer/logos enviados', g: 'Comunicación y logística', dias: 21 }, { i: 'Anunciado', g: 'Comunicación y logística', dias: 60, extra: true, siempre: true, soloPropios: true, porFecha: true }, // 2 meses antes; en festivales lo anuncia el festival
    { i: 'Diseñar flyer', g: 'Comunicación y logística', dias: 30, extra: true }, { i: 'Armar ticketera', g: 'Comunicación y logística', dias: 30, extra: true },
    { i: 'Publicar flyer', g: 'Comunicación y logística', dias: 28, extra: true }, { i: 'Pasajes', g: 'Comunicación y logística', dias: 21 },
    { i: 'Definir horarios', g: 'Comunicación y logística', dias: 10, extra: true }, { i: 'Seguros', g: 'Comunicación y logística', dias: 7 },
    { i: 'Hospitality', g: 'Comunicación y logística', dias: 7 }, { i: 'Comidas', g: 'Comunicación y logística', dias: 7 },
    { i: 'Mandar hoja de ruta', g: 'Comunicación y logística', dias: 3, extra: true }, { i: 'Invitados', g: 'Comunicación y logística', dias: 2 },
    { i: 'Condiciones por mail', g: 'Administrativo', dias: 30, extra: true, tano: true }, { i: 'Seña recibida', g: 'Administrativo', dias: 21, extra: true, tano: true },
    { i: 'Cobro del show', g: 'Administrativo', dias: 0, extra: true, tano: true }, { i: 'Pago a banda y staff', g: 'Administrativo', dias: -2, extra: true, tano: true }
  ]
};

/** Un texto que empieza con = o + se guardaría como fórmula. */
const textoCelda_ = x => typeof x === 'string' && /^[=+]/.test(x) ? ' ' + x : x;

/** Pestaña oculta para datos de la app, todo como texto. */
function hojaOculta_(ss, nombre, enc, crear) {
  let h = ss.getSheetByName(nombre);
  if (!h && crear) {
    h = ss.insertSheet(nombre);
    h.getRange(1, 1, h.getMaxRows(), enc.length - 1).setNumberFormat('@');
    h.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1); h.hideSheet();
  }
  return h;
}

/** {show: {item: {d: {v, d, resp, vence}, quien, fila}}} */
function leerPend_(ss) {
  const h = hojaOculta_(ss, PEND.hoja, PEND.enc, false), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, PEND.enc.length).getValues().forEach((r, k) => {
    if (!r[0] || !r[1]) return;
    let d = {}; try { d = JSON.parse(r[2] || '{}'); } catch (e) { console.error('pendiente ' + r[0] + ' ' + r[1] + ': ' + e); }
    (out[r[0]] = out[r[0]] || {})[PEND.alias[r[1]] || r[1]] = { d: d, quien: String(r[3] || ''), fila: k + 2 };
  });
  return out;
}

function pendCfg_(yo) { return PEND.items.filter(x => yo.esTano || !x.tano).map(x => ({ i: x.i, g: x.g, dias: x.dias, extra: !!x.extra, siempre: !!x.siempre, soloPropios: !!x.soloPropios, porFecha: !!x.porFecha })); }

/** Lo que baja a la app: solo shows que la persona ve y pendientes que le corresponden. */
function pendApp_(ss, yo, fechas) {
  const todo = leerPend_(ss), ver = pendCfg_(yo).map(x => x.i), out = {};
  fechas.forEach(f => {
    const t = todo[f.id]; if (!t) return;
    Object.keys(t).filter(i => ver.indexOf(i) >= 0).forEach(i => { (out[f.id] = out[f.id] || {})[i] = t[i].d; });
  });
  return out;
}

/** op: {show, i, base: {v, d, resp, vence}, cambios: {los campos que se tocaron}} */
function opPendiente_(yo, op) {
  const cfg = PEND.items.find(x => x.i === op.i);
  if (!cfg || (cfg.tano && !yo.esTano)) return { estado: 'error', msg: 'Pendiente desconocido' };
  const ss = base_(), id = String(op.show || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + id };
  let cV = 0, cD = 0;
  if (!cfg.extra) {
    const col = REQUISITOS.concat(GIRA.req).find(r => (ETIQ_REQ[r] || r) === op.i);
    if (Object.keys(STF.req).some(k => STF.req[k] === col)) return { estado: 'error', msg: op.i + ' se completa desde Staff' };
    cV = s.enc.indexOf(col) + 1; cD = s.enc.indexOf(nombreDetalle_(col)) + 1;
    if (!cV) return { estado: 'error', msg: id + ' no lleva ' + op.i };
  }
  const t = (x, n) => String(x == null ? '' : x).trim().slice(0, n), c = op.cambios || {}, b = op.base || {}, nuevo = {};
  if ('v' in c) { if (PEND.estados.indexOf(c.v) < 0) return { estado: 'error', msg: 'Estado desconocido' }; nuevo.v = c.v; }
  if ('d' in c) nuevo.d = t(c.d, 500);
  if ('vence' in c) nuevo.vence = /^\d{4}-\d{2}-\d{2}$/.test(c.vence) ? c.vence : '';
  if ('resp' in c) nuevo.resp = t(c.resp, 80);
  const reg = (leerPend_(ss)[id] || {})[op.i], g = (reg && reg.d) || {}, ver = x => s.sh.getRange(s.fila, x).getDisplayValue().trim();
  const act = { v: (cfg.extra ? g.v : ver(cV)) || 'No', d: (cfg.extra ? g.d : cD ? ver(cD) : '') || '', resp: g.resp || '', vence: g.vence || '' };
  const campos = Object.keys(nuevo).filter(k => nuevo[k] !== act[k]);
  const choca = campos.filter(k => String(b[k] || (k === 'v' ? 'No' : '')).trim() !== act[k]);
  if (choca.length) {
    const nom = { v: 'el estado', d: 'la nota', resp: 'el responsable', vence: 'la fecha límite' }, est = { No: 'Falta', 'N/A': 'No aplica' };
    return { estado: 'conflicto', msg: 'Mientras tanto cambió ' + choca.map(k => nom[k] + ' (ahora: ' + ((k === 'v' && est[act[k]]) || act[k] || 'vacío') + ')').join(' y ') + '.', actual: act };
  }
  if (campos.indexOf('resp') >= 0 && nuevo.resp) {
    const si = asignados_({ enc: s.enc, disp: s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues() }, 0).concat(tanoP_(ss).nombre.toLowerCase());
    if (si.indexOf(nuevo.resp.toLowerCase()) < 0) return { estado: 'error', msg: nuevo.resp + ' no está en el equipo de ' + id };
  }
  const tocadas = [];
  if (!cfg.extra) {
    if (campos.indexOf('d') >= 0 && !cD) return { estado: 'error', msg: op.i + ' no tiene columna de detalle en la Base' };
    if (campos.indexOf('v') >= 0) { s.sh.getRange(s.fila, cV).setValue(nuevo.v); tocadas.push(s.enc[cV - 1]); }
    if (campos.indexOf('d') >= 0) { s.sh.getRange(s.fila, cD).setNumberFormat('@').setValue(textoCelda_(nuevo.d)); tocadas.push(s.enc[cD - 1]); }
    const cM = s.enc.indexOf('Última modificación') + 1; if (tocadas.length && cM) s.sh.getRange(s.fila, cM).setValue(new Date());
  }
  const guarda = Object.assign({}, g); campos.forEach(k => { if (cfg.extra || k === 'resp' || k === 'vence') guarda[k] = nuevo[k]; });
  if (JSON.stringify(guarda) !== JSON.stringify(g)) {
    const h = hojaOculta_(ss, PEND.hoja, PEND.enc, true), fila = reg ? reg.fila : h.getLastRow() + 1;
    h.getRange(fila, 1, 1, PEND.enc.length).setValues([[id, op.i, JSON.stringify(guarda), yo.nombre, new Date()]]);
  }
  SpreadsheetApp.flush();
  return { estado: 'ok', resumen: id + ' · ' + op.i + ': ' + (campos.map(k => nuevo[k] || 'sin dato').join(' · ') || 'sin cambios'), antes: campos.map(k => act[k]).join(' · '),
    tocado: tocadas.length ? { id: id, sh: s.sh, cols: tocadas } : null };
}

/** Lleva a las planillas personales solo las celdas que cambiaron. Si algo falla, lo completa la sincronización de cada hora. */
function reflejarPend_(ss, tocados) {
  const pers = personas_(ss), archivos = {};
  tocados.forEach(x => {
    const enc = encab_(x.sh), f = filaDeId_(x.sh, enc, x.id); if (!f) return;
    const vals = x.sh.getRange(f, 1, 1, enc.length).getValues(), disp = x.sh.getRange(f, 1, 1, enc.length).getDisplayValues(), asig = asignados_({ enc: enc, disp: disp }, 0);
    pers.filter(p => p.fileId && asig.indexOf(p.nombre.toLowerCase()) >= 0).forEach(p => {
      try {
        const a = archivos[p.fileId] = archivos[p.fileId] || SpreadsheetApp.openById(p.fileId);
        const sh = a.getSheetByName(x.sh.getName() === GIRA.hoja ? GIRA.hojaP : p.hoja); if (!sh) return;
        const encP = encab_(sh), fp = filaDeId_(sh, encP, x.id); if (!fp) return;
        x.cols.concat(['% listo', 'Falta', 'Última modificación']).forEach(nm => { const c = encP.indexOf(nm), o = enc.indexOf(nm); if (c >= 0 && o >= 0) { const z = sh.getRange(fp, c + 1); if (esDetalle_(nm)) z.setNumberFormat('@'); z.setValue(textoCelda_(vals[0][o])); }; });
      } catch (e) { console.error('reflejar ' + x.id + ' en ' + p.nombre + ': ' + e); }
    });
  });
}
