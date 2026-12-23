/** Avisos push (B1).
 *  - La app se suscribe (op pushSub) y elige qué tipos quiere. Una fila por aparato en la pestaña oculta "Avisos".
 *  - Los avisos se arman acá y esperan en "Avisos cola". El Worker de Cloudflare pasa cada 5 minutos (op pushCola, con PUSH_TOKEN:
 *    acá solo está su huella SHA-256), los manda y avisa el resultado (op pushHecho). Si el navegador dio de baja la suscripción, se borra.
 *  - Revisores (como mucho cada 15 minutos, al pasar el Worker):
 *    asignado: te pusieron de Responsable, 2° o 3° en un show o gira (se compara con la foto anterior).
 *    hoja: cambió un horario de la hoja de ruta de un show tuyo (no le avisa a quien lo cambió).
 *    pendiente: mañana vence un pendiente (una vez por día, desde las 9).
 *    posteo: un posteo programado sale en una hora.
 *    cobro: una seña o un saldo se venció sin cobrar (solo Tano, una vez por vencimiento).
 */
const AVISO = {
  huella: '110404e09ffe2bc7cd717de8da82c092750400f6d94df36810e124f9d56af98c',
  hojaSub: 'Avisos', encSub: ['Persona', 'Endpoint', 'p256dh', 'auth', 'Tipos', 'Aparato', 'Alta', 'Último envío'],
  hojaCola: 'Avisos cola', encCola: ['ID', 'Persona', 'Tipo', 'Título', 'Texto', 'URL', 'Creado', 'Estado', 'Enviado'],
  tipos: ['asignado', 'hoja', 'pendiente', 'posteo', 'cobro', 'gira'],
  okReq: ['Sí', 'Resuelto', 'N/A'], cadaMin: 15, maxEnvio: 150, diasCola: 30
};

const tokenPushOk_ = t => !!t && mismaClave_(huella_(t), AVISO.huella);
const hoyIso_ = (n) => Utilities.formatDate(new Date(Date.now() + (n || 0) * 86400000), APP.tz, 'yyyy-MM-dd');

function leerSubs_(ss) {
  const h = hojaOculta_(ss, AVISO.hojaSub, AVISO.encSub, false); if (!h) return [];
  const n = h.getLastRow() - 1; if (n < 1) return [];
  return h.getRange(2, 1, n, AVISO.encSub.length).getValues().map((r, k) => {
    let t = {}; try { t = JSON.parse(r[4] || '{}'); } catch (e) {}
    return { fila: k + 2, persona: String(r[0]).trim().toLowerCase(), endpoint: String(r[1]), p256dh: String(r[2]), auth: String(r[3]), tipos: t, aparato: String(r[5] || '') };
  }).filter(s => s.persona && s.endpoint);
}

/** op pushSub: {sub: {endpoint, keys: {p256dh, auth}}, tipos: {asignado: true…}, aparato, baja} */
function opPushSub_(yo, req) {
  const s = req.sub || {}, ep = String(s.endpoint || ''), k = s.keys || {};
  if (!/^https:\/\//.test(ep) || ep.length > 1000) return { ok: false, msg: 'Suscripción inválida' };
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return { ok: false, msg: 'La Base está ocupada; probá de nuevo.' };
  try {
    const ss = base_(), h = hojaOculta_(ss, AVISO.hojaSub, AVISO.encSub, true), ya = leerSubs_(ss).find(x => x.endpoint === ep);
    if (req.baja) { if (ya) h.deleteRow(ya.fila); return { ok: true, baja: true }; }
    if (!k.p256dh || !k.auth) return { ok: false, msg: 'Suscripción sin claves' };
    const tipos = {}; AVISO.tipos.forEach(t => { tipos[t] = !(req.tipos && req.tipos[t] === false); });
    if (!yo.esTano) tipos.cobro = false;
    const fila = [yo.nombre, ep, String(k.p256dh).slice(0, 200), String(k.auth).slice(0, 100), JSON.stringify(tipos), String(req.aparato || '').slice(0, 80), String(Date.now()), ''];
    if (ya) h.getRange(ya.fila, 1, 1, 7).setValues([fila.slice(0, 7)]); else h.appendRow(fila);
    return { ok: true, tipos: tipos };
  } finally { lock.releaseLock(); }
}

/** "Probar aviso": va a la cola y el Worker lo manda enseguida (/push/ya). */
function pushProbar_(yo) {
  encolarAviso_(base_(), [yo.nombre], 'prueba', 'Corta · prueba', 'Así te van a llegar los avisos de la app.', '/', 'prueba-' + Date.now());
  return { ok: true };
}

/** Suma avisos a la cola, uno por persona. clave: evita repetir el mismo aviso (tipo + clave + persona). */
function encolarAviso_(ss, personas, tipo, titulo, texto, url, clave) {
  const h = hojaOculta_(ss, AVISO.hojaCola, AVISO.encCola, true), n = h.getLastRow() - 1;
  const ya = {}; if (n > 0) h.getRange(2, 1, n, 2).getValues().forEach(r => { ya[r[0] + '|' + String(r[1]).toLowerCase()] = true; });
  const filas = [...new Set(personas.filter(Boolean).map(p => String(p).trim()))].filter(p => !ya[tipo + ':' + clave + '|' + p.toLowerCase()])
    .map(p => [tipo + ':' + clave, p, tipo, String(titulo).slice(0, 80), String(texto).slice(0, 240), url || '/', String(Date.now()), 'Pendiente', '']); // la pestaña es de texto: la hora va en milisegundos
  if (filas.length) h.getRange(h.getLastRow() + 1, 1, filas.length, AVISO.encCola.length).setValues(filas);
  return filas.length;
}

/** op pushCola (Worker): lo pendiente, ya cruzado con las suscripciones y los tipos que eligió cada uno. */
function pushColaApp_(token) {
  if (!tokenPushOk_(token)) return null;
  const ss = base_();
  try { revisarAvisos_(ss); } catch (e) { console.error('avisos: ' + e); }
  const h = hojaOculta_(ss, AVISO.hojaCola, AVISO.encCola, false); if (!h) return { items: [] };
  const n = h.getLastRow() - 1; if (n < 1) return { items: [] };
  const subs = leerSubs_(ss), v = h.getRange(2, 1, n, AVISO.encCola.length).getValues(), items = [], marcar = [];
  v.forEach((r, k) => {
    if (r[7] !== 'Pendiente' || items.length >= AVISO.maxEnvio) return;
    const p = String(r[1]).toLowerCase(), tipo = String(r[2]);
    const mias = subs.filter(s => s.persona === p && (tipo === 'prueba' || s.tipos[tipo] !== false));
    mias.forEach(s => items.push({ id: k + 2, sub: s.fila, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, urgente: tipo === 'hoja',
      payload: { title: r[3], body: r[4], url: r[5], tag: tipo + '-' + (String(r[0]).split(':')[1] || '') } }));
    marcar.push(k + 2);
  });
  marcar.forEach(f => h.getRange(f, 8, 1, 2).setValues([[items.some(x => x.id === f) ? 'Enviando' : 'Sin aparato', String(Date.now())]]));
  return { items: items };
}

/** op pushHecho (Worker): marca lo enviado y borra las suscripciones vencidas (404/410). */
function pushHechoApp_(token, res) {
  if (!tokenPushOk_(token)) return null;
  const ss = base_(), h = hojaOculta_(ss, AVISO.hojaCola, AVISO.encCola, false), hs = hojaOculta_(ss, AVISO.hojaSub, AVISO.encSub, false);
  const porFila = {}, bajas = {};
  (res || []).forEach(x => { const ok = x.status >= 200 && x.status < 300; porFila[x.id] = porFila[x.id] || ok; if (x.status === 404 || x.status === 410) bajas[x.sub] = true; });
  if (h) Object.keys(porFila).forEach(f => { if (+f >= 2 && +f <= h.getLastRow()) h.getRange(+f, 8, 1, 2).setValues([[porFila[f] ? 'Enviado' : 'Error', String(Date.now())]]); });
  if (hs) Object.keys(bajas).map(Number).filter(f => f >= 2 && f <= hs.getLastRow()).sort((a, b) => b - a).forEach(f => hs.deleteRow(f));
  return { marcados: Object.keys(porFila).length, bajas: Object.keys(bajas).length };
}

/* ---------- Revisores ---------- */

function revisarAvisos_(ss) {
  const c = CacheService.getScriptCache(); if (c.get('avRev')) return;
  c.put('avRev', '1', AVISO.cadaMin * 60);
  const pr = propsP_(), dS = datosBase_(), dG = datosHoja_(ss, GIRA.hoja), shows = [];
  [[dS, false], [dG, true]].forEach(([d, esGira]) => {
    if (!d) return;
    d.vals.forEach((_, i) => {
      const g = nm => { const k = d.enc.indexOf(nm); return k < 0 ? '' : String(d.disp[i][k] || '').trim(); };
      const id = idFila_(d, i), gid = esGira ? giraFila_(d, i) : '';
      const f = d.vals[i][d.enc.indexOf('Fecha')];
      shows.push({ d: d, i: i, id: id || gid, esFilaGira: esGira && !id, gira: gid, fecha: f instanceof Date ? Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd') : '',
        artista: g('Artista'), venue: g('Evento / Venue'), estado: g('Estado'), formato: g('Formato'), tipo: g('Tipo'),
        resp: ['Responsable', '2° responsable'].map(g).concat(terceroFila_(d, i)).filter(Boolean), asig: asignados_(d, i) });
    });
  });
  const tano = tanoP_(ss).nombre, desc = s => [s.artista, s.venue, s.fecha ? s.fecha.slice(8) + '/' + s.fecha.slice(5, 7) : ''].filter(Boolean).join(' · ');
  const url = s => '/#show=' + encodeURIComponent(s.esFilaGira ? (shows.find(x => x.gira === s.id && !x.esFilaGira) || s).id : s.id);
  const vivos = shows.filter(s => s.id && ['Cancelado'].indexOf(s.estado) < 0 && (!s.fecha || s.fecha >= hoyIso_()));

  // asignado
  const fotoA = JSON.parse(pr.getProperty('avAsig') || 'null'), nuevaA = {};
  vivos.forEach(s => { nuevaA[s.id] = s.resp.map(x => x.toLowerCase()); });
  if (fotoA) vivos.forEach(s => s.resp.forEach(r => {
    if ((fotoA[s.id] || []).indexOf(r.toLowerCase()) >= 0 || r.toLowerCase() === tano.toLowerCase()) return;
    encolarAviso_(ss, [r], 'asignado', 'Te asignaron ' + (s.esFilaGira ? 'la gira ' : 'en ') + s.id, desc(s), url(s), s.id + '-' + r.toLowerCase());
  }));
  pr.setProperty('avAsig', JSON.stringify(nuevaA));

  // hoja de ruta: firma de horarios por parte
  const hdr = leerHdr_(ss), fotoH = JSON.parse(pr.getProperty('avHdr') || 'null'), nuevaH = {};
  Object.keys(hdr).forEach(clave => Object.keys(hdr[clave]).forEach(parte => {
    const x = hdr[clave][parte], d = x.d; if (!d || parte === 'general') return;
    const firma = huella_(JSON.stringify([d.fecha, (d.bloques || []).map(b => (b.filas || []).map(r => [r.h, r.fin, r.q])), d.encHora, d.encLugar])).slice(0, 12);
    nuevaH[clave + '|' + parte] = firma;
    if (!fotoH || !fotoH[clave + '|' + parte] || fotoH[clave + '|' + parte] === firma) return;
    const deEsta = vivos.filter(s => !s.esFilaGira && (s.gira || s.id) === clave);
    const quien = String(x.quien || '').toLowerCase(), pers = [...new Set([].concat.apply([], deEsta.map(s => s.asig)).concat(tano.toLowerCase()))].filter(p => p !== quien);
    if (!deEsta.length || !pers.length) return;
    const s = deEsta.find(y => y.id === parte) || deEsta[0];
    encolarAviso_(ss, pers, 'hoja', 'Cambió el horario · ' + (d.titulo || s.venue || clave), (d.fecha ? d.fecha.slice(8) + '/' + d.fecha.slice(5, 7) + ' · ' : '') + (x.quien ? 'Lo cambió ' + x.quien : 'Hoja de ruta actualizada'),
      '/#show=' + encodeURIComponent(s.id), clave + '|' + parte + '|' + firma);
  }));
  pr.setProperty('avHdr', JSON.stringify(nuevaH));

  // posteo en una hora
  const ahora = Date.now(), hoy = hoyIso_();
  try {
    leerPosteos_(ss).filter(p => p.estado === 'Programado' && p.fecha === hoy && /^\d{1,2}:\d{2}/.test(p.hora)).forEach(p => {
      const [hh, mm] = p.hora.split(':').map(Number), t = new Date(hoy + 'T' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':00-03:00').getTime();
      if (t - ahora > 0 && t - ahora <= 75 * 60000)
        encolarAviso_(ss, [p.resp || tano], 'posteo', 'En una hora: posteo ' + p.hora, [p.cuenta, p.formato].filter(Boolean).join(' · ') + (p.copy ? ' · ' + p.copy.slice(0, 80) : ''), '/', p.id + '-' + p.fecha + p.hora);
    });
  } catch (e) { console.error('avisos posteos: ' + e); }

  // una vez por día, desde las 9: pendientes de mañana y cobros vencidos
  const hora = +Utilities.formatDate(new Date(), APP.tz, 'H');
  if (hora >= 9 && pr.getProperty('avDia') !== hoy) {
    pr.setProperty('avDia', hoy);
    try { avisosPendientes_(ss, vivos, tano, desc, url); } catch (e) { console.error('avisos pendientes: ' + e); }
    try { avisosPasos_(ss); } catch (e) { console.error('avisos pasos: ' + e); } // GiraDia.js: modo gira
    try {
      vencimientosPlata_(ss).filter(x => x.dias < 0).forEach(x => {
        const s = vivos.concat(shows).find(y => y.id === x.id);
        encolarAviso_(ss, [tano], 'cobro', x.parte + ' vencida · ' + x.id, (s ? desc(s) + ' · ' : '') + x.moneda + ' ' + Number(x.monto).toLocaleString('es-AR'), '/#show=' + x.id, x.id + '-' + x.parte + '-' + x.vence);
      });
    } catch (e) { console.error('avisos cobros: ' + e); }
    limpiarColaAvisos_(ss);
  }
}

/** Pendientes cuya fecha límite es mañana: un aviso por persona y show. */
function avisosPendientes_(ss, vivos, tano, desc, url) {
  const man = hoyIso_(1), pend = leerPend_(ss), mas = (iso, n) => Utilities.formatDate(new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 86400000), 'UTC', 'yyyy-MM-dd');
  vivos.filter(s => !s.esFilaGira && s.fecha).forEach(s => {
    const por = {};
    PEND.items.forEach(c => {
      if (c.soloPropios && festivalAjeno_(s.formato, s.tipo)) return;
      const reg = ((pend[s.id] || {})[c.i] || {}).d || {};
      let v;
      if (c.extra) { if (!c.siempre && !reg.resp && !reg.vence) return; v = reg.v || 'No'; }
      else {
        const col = REQUISITOS.concat(GIRA.req).find(r => (ETIQ_REQ[r] || r) === c.i); if (!col) return;
        if (Object.keys(STF.req).some(k => STF.req[k] === col)) return; // el staff tiene su propio aviso en Pendientes
        const k = s.d.enc.indexOf(col); if (k < 0) return;
        v = String(s.d.disp[s.i][k] || '').trim() || 'No';
      }
      if (AVISO.okReq.indexOf(v) >= 0) return;
      const lim = reg.vence || (typeof c.dias === 'number' ? mas(s.fecha, -c.dias) : ''); if (lim !== man) return;
      const quienes = c.tano ? [tano] : reg.resp ? [reg.resp] : s.asig.length ? s.asig : [tano];
      quienes.forEach(q => { (por[q] = por[q] || []).push(c.i); });
    });
    Object.keys(por).forEach(q => encolarAviso_(ss, [q], 'pendiente', 'Mañana vence · ' + s.id, por[q].join(', ') + ' · ' + desc(s), url(s), s.id + '-' + man + '-' + q.toLowerCase()));
  });
}

/** Borra de la cola lo enviado hace más de 30 días. */
function limpiarColaAvisos_(ss) {
  const h = hojaOculta_(ss, AVISO.hojaCola, AVISO.encCola, false); if (!h) return;
  const n = h.getLastRow() - 1; if (n < 1) return;
  const lim = Date.now() - AVISO.diasCola * 86400000, v = h.getRange(2, 1, n, AVISO.encCola.length).getValues();
  for (let k = v.length - 1; k >= 0; k--) { const t = Number(v[k][6]) || 0; if (v[k][7] !== 'Pendiente' && t && t < lim) h.deleteRow(k + 2); }
}
