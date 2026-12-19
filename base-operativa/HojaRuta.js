/** Hoja de ruta cargada desde la app.
 *  - Una hoja por gira (G..) o por show suelto (S..), en partes: "general" y una por día. Cada parte es un renglón de la pestaña
 *    "Hojas de ruta (app)": dos personas pueden editar días distintos sin pisarse.
 *  - rev = id del último cambio de esa parte. Si el cambio que llega se hizo sobre otra rev, vuelve como conflicto.
 *  - Editan: Responsable, 2° responsable, road manager del artista y Tano.
 *  - Se copia arriba del documento de Drive, entre dos marcas. Lo que está fuera de las marcas no se toca.
 */
const HDR = {
  hoja: 'Hojas de ruta (app)',
  enc: ['Clave', 'Parte', 'Rev', 'Datos', 'Quién', 'Cuándo'],
  ini: '▼ CARGADO DESDE LA APP (editar en la app: esta parte se reescribe sola)',
  fin: '▲ FIN DE LO CARGADO DESDE LA APP'
};

function hojaHdr_(ss, crear) {
  let h = ss.getSheetByName(HDR.hoja);
  if (!h && crear) {
    h = ss.insertSheet(HDR.hoja);
    h.getRange('A:D').setNumberFormat('@'); // texto: que un id nunca se lea como número
    h.getRange(1, 1, 1, HDR.enc.length).setValues([HDR.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1);
    h.hideSheet(); // la usa la app; no está pensada para editar a mano
  }
  return h;
}

/** {clave: {parte: {rev, d, quien, fila}}}. d = null si la parte se borró. */
function leerHdr_(ss) {
  const h = hojaHdr_(ss, false), out = {}; if (!h) return out;
  const n = h.getLastRow() - 1; if (n < 1) return out;
  h.getRange(2, 1, n, HDR.enc.length).getValues().forEach((r, k) => {
    if (!r[0] || !r[1]) return;
    let d = null;
    try { d = r[3] ? JSON.parse(r[3]) : null; } catch (e) { console.error('hoja de ruta ' + r[0] + ' ' + r[1] + ': ' + e); }
    (out[r[0]] = out[r[0]] || {})[r[1]] = { rev: String(r[2]), d: d, quien: String(r[4] || ''), fila: k + 2 };
  });
  return out;
}

/** Solo campos conocidos, con largo acotado. */
function limpiarParteHdr_(parte, d) {
  if (!d) return null;
  const t = (x, n) => String(x == null ? '' : x).trim().slice(0, n || 300);
  const l = (x, n) => (Array.isArray(x) ? x : []).slice(0, n);
  if (parte === 'general') {
    return {
      lista: !!d.lista, viajan: t(d.viajan, 2000), notas: t(d.notas, 4000),
      checklist: l(d.checklist, 60).map(x => ({ t: t(x && x.t), imp: !!(x && x.imp) })).filter(x => x.t),
      contactos: l(d.contactos, 40).map(x => ({ rol: t(x && x.rol, 120), nombre: t(x && x.nombre, 120), tel: t(x && x.tel, 40) })).filter(x => x.nombre || x.tel)
    };
  }
  const ho = d.hotel || {};
  return {
    dir: t(d.dir), acceso: t(d.acceso, 600), hotel: { nombre: t(ho.nombre, 160), dir: t(ho.dir), tel: t(ho.tel, 40), notas: t(ho.notas, 600), checkin: t(ho.checkin, 40), checkout: t(ho.checkout, 40), reserva: t(ho.reserva, 80) },
    tramos: l(d.tramos, 12).map(x => ({ tipo: t(x && x.tipo, 40), num: t(x && x.num, 60), desde: t(x && x.desde, 160), hasta: t(x && x.hasta, 160), sale: t(x && x.sale, 40), llega: t(x && x.llega, 40),
      reserva: t(x && x.reserva, 80), quienes: t(x && x.quienes, 600), notas: t(x && x.notas, 400) })).filter(x => x.num || x.desde || x.hasta || x.sale || x.reserva),
    fecha: /^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '') ? d.fecha : '', titulo: t(d.titulo, 160), ciudad: t(d.ciudad, 160),
    encHora: t(d.encHora, 40), encLugar: t(d.encLugar), traslados: t(d.traslados, 600), notas: t(d.notas, 3000),
    bloques: l(d.bloques, 8).map(b => ({
      titulo: t(b && b.titulo, 120),
      filas: l(b && b.filas, 50).map(f => ({ h: t(f && f.h, 40), fin: t(f && f.fin, 40), q: t(f && f.q, 600), dur: t(f && f.dur, 40), dir: t(f && f.dir) })).filter(f => f.h || f.q)
    })).filter(b => b.titulo || b.filas.length)
  };
}

/** ¿Puede editar esta hoja? Devuelve {puede, docId} o null si no existe. */
function accesoHdr_(ss, clave, yo) {
  if (/^S\d+$/.test(clave)) {
    const s = showApp_(ss, clave, yo); if (!s) return null;
    const c = s.enc.indexOf('Hoja de ruta') + 1;
    return { puede: s.puede, docId: c ? idDeLink_(s.sh.getRange(s.fila, c)) : null };
  }
  const nom = yo.nombre.toLowerCase(), hojas = [GIRA.hoja, GIRA.hojaTerm];
  for (let k = 0; k < hojas.length; k++) {
    const d = datosHoja_(ss, hojas[k]); if (!d) continue;
    let esta = false, puede = !!yo.esTano, docId = null;
    d.vals.forEach((_, i) => {
      if (giraFila_(d, i) !== clave) return;
      esta = true;
      if (asignados_(d, i).indexOf(nom) >= 0) puede = true;
      if (!idFila_(d, i)) docId = fidDe_(d.urls[i]['Hoja de ruta']);
    });
    if (esta) return { puede: puede, docId: docId };
  }
  return null;
}

/** op: {clave, parte, base (rev sobre la que se editó; '' si es nueva), datos (null = borrar el día)} */
function opHoja_(yo, op) {
  const ss = base_(), clave = String(op.clave || ''), parte = String(op.parte || '');
  if (!/^[SG]\d+$/.test(clave) || !/^[A-Za-z0-9]{1,40}$/.test(parte)) return { estado: 'error', msg: 'Hoja de ruta desconocida' };
  const acc = accesoHdr_(ss, clave, yo);
  if (!acc) return { estado: 'error', msg: 'No encuentro ' + clave };
  if (!acc.puede) return { estado: 'error', msg: 'Solo los responsables de ' + clave + ' pueden editar su hoja de ruta' };
  const todo = leerHdr_(ss)[clave] || {}, act = todo[parte];
  if ((act ? act.rev : '') !== String(op.base || '')) {
    return { estado: 'conflicto', msg: (act && act.quien ? act.quien : 'Alguien') + ' cambió esta parte de la hoja mientras tanto.', actual: act ? { rev: act.rev, d: act.d, quien: act.quien } : { rev: '', d: null } };
  }
  const d = limpiarParteHdr_(parte, op.datos), txt = d ? JSON.stringify(d) : '';
  if (txt.length > 45000) return { estado: 'error', msg: 'Esta parte de la hoja es demasiado larga' };
  const h = hojaHdr_(ss, true), fila = act ? act.fila : h.getLastRow() + 1;
  h.getRange(fila, 1, 1, HDR.enc.length).setValues([[clave, parte, op.uid, txt, yo.nombre, new Date()]]);
  SpreadsheetApp.flush();
  todo[parte] = { rev: op.uid, d: d, quien: yo.nombre };
  if (acc.docId) { // la copia en Drive no puede hacer fallar el guardado
    try { copiarHdrDoc_(acc.docId, todo); CacheService.getScriptCache().remove('hdr_' + acc.docId); } catch (e) { console.error('copia de hoja ' + clave + ': ' + e); }
  }
  const nombre = parte === 'general' ? 'datos generales' : (d || (act && act.d) || {}).titulo || 'día';
  return { estado: 'ok', resumen: 'Hoja de ruta ' + clave + ' · ' + nombre + (d ? '' : ' · borrado'), antes: act && act.d ? JSON.stringify(act.d) : '',
    hoja: { clave: clave, parte: parte, v: { rev: op.uid, d: d, quien: yo.nombre } } };
}

/** Lo que baja a la app: solo las hojas de los shows y giras que la persona ve. */
function hdrsApp_(ss, fechas, giras) {
  const ver = {}, todo = leerHdr_(ss), out = {};
  fechas.forEach(f => { ver[f.gira || f.id] = 1; });
  Object.keys(giras).forEach(g => { ver[g] = 1; });
  Object.keys(todo).forEach(k => {
    if (!ver[k]) return;
    out[k] = {};
    Object.keys(todo[k]).forEach(p => { const x = todo[k][p]; out[k][p] = { rev: x.rev, d: x.d, quien: x.quien }; });
  });
  return out;
}

/** Renglones de la copia: {t: 'h1' | 'h2' | 'p', x: texto} o {t: 'tabla', x: [[...]]}. */
function renglonesHdr_(partes) {
  const out = [], g = (partes.general || {}).d;
  const dias = Object.keys(partes).filter(p => p !== 'general' && partes[p].d).map(p => partes[p].d).sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : 1);
  dias.forEach(d => {
    const f = d.fecha ? d.fecha.split('-').reverse().join('/') : 'Fecha a confirmar';
    out.push({ t: 'h1', x: f + ' · ' + d.titulo + (d.ciudad ? ' · ' + d.ciudad : '') });
    if (d.encHora || d.encLugar) out.push({ t: 'p', x: 'Punto de encuentro: ' + [d.encHora, d.encLugar].filter(Boolean).join(' · ') });
    if (d.dir) out.push({ t: 'p', x: 'Dirección: ' + d.dir });
    if (d.acceso) out.push({ t: 'p', x: 'Acceso y carga: ' + d.acceso });
    if (d.traslados) out.push({ t: 'p', x: 'Traslados: ' + d.traslados });
    const ho = d.hotel || {}, hotel = [ho.nombre, ho.dir, ho.tel, ho.notas].filter(Boolean).join(' · ');
    if (hotel) out.push({ t: 'p', x: 'Hotel: ' + hotel });
    d.bloques.forEach(b => {
      if (b.titulo) out.push({ t: 'h2', x: b.titulo });
      if (b.filas.length) out.push({ t: 'tabla', x: [['Hora', 'Qué', 'Dur.']].concat(b.filas.map(r => [r.h + (r.fin ? ' a ' + r.fin : ''), r.q + (r.dir ? ' (' + r.dir + ')' : ''), r.dur])) });
    });
    if (d.notas) out.push({ t: 'p', x: 'Notas: ' + d.notas });
  });
  if (g) {
    if (g.checklist.length) { out.push({ t: 'h2', x: 'Checklist de equipo' }); g.checklist.forEach(c => out.push({ t: 'p', x: (c.imp ? 'IMPRESCINDIBLE: ' : '- ') + c.t })); }
    if (g.viajan) { out.push({ t: 'h2', x: 'Equipo que viaja' }); out.push({ t: 'p', x: g.viajan }); }
    if (g.contactos.length) { out.push({ t: 'h2', x: 'Contactos de producción' }); g.contactos.forEach(c => out.push({ t: 'p', x: [c.rol, c.nombre, c.tel].filter(Boolean).join(' · ') })); }
    if (g.notas) { out.push({ t: 'h2', x: 'Notas de producción' }); out.push({ t: 'p', x: g.notas }); }
  }
  return out;
}

function copiarHdrDoc_(docId, partes) {
  const doc = DocumentApp.openById(docId), body = doc.getBody(), T = DocumentApp.ElementType, H = DocumentApp.ParagraphHeading;
  const buscar = txt => {
    for (let k = 0; k < body.getNumChildren(); k++) { const e = body.getChild(k); if (e.getType() === T.PARAGRAPH && e.asParagraph().getText() === txt) return k; }
    return -1;
  };
  const ini = buscar(HDR.ini), fin = buscar(HDR.fin);
  let pos = 0;
  // solo se borra lo que está entre las dos marcas; si falta una, se saca la marca suelta y nada más
  if (ini >= 0 && fin > ini) { for (let k = fin; k >= ini; k--) body.removeChild(body.getChild(k)); pos = ini; }
  else [ini, fin].filter(k => k >= 0).sort((a, b) => b - a).forEach(k => body.removeChild(body.getChild(k)));
  const par = (x, estilo, negrita) => { const p = body.insertParagraph(pos++, x); p.setHeading(estilo); p.editAsText().setBold(!!negrita); };
  par(HDR.ini, H.NORMAL, true);
  renglonesHdr_(partes).forEach(r => {
    if (r.t !== 'tabla') { par(r.x, r.t === 'h1' ? H.HEADING2 : r.t === 'h2' ? H.HEADING3 : H.NORMAL, r.t !== 'p'); return; }
    const c = body.insertTable(pos++, r.x).getRow(0);
    for (let k = 0; k < c.getNumCells(); k++) c.getCell(k).editAsText().setBold(true);
  });
  par(HDR.fin, H.NORMAL, true);
  doc.saveAndClose();
}

/** Texto del documento sin la copia de la app (en la app ya se ve la hoja de verdad). */
function sinCopiaHdr_(txt) {
  const a = txt.indexOf(HDR.ini), b = txt.indexOf(HDR.fin);
  return a >= 0 && b > a ? (txt.slice(0, a) + txt.slice(b + HDR.fin.length)).trim() : txt;
}
