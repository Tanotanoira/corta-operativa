/** API de la app del celular (app.cortaproducciones.ar).
 *  - Cada persona entra con su link personal (token). Tano los genera: Corta → App del celular: links del equipo.
 *  - "datos": todo lo que la persona necesita para trabajar sin señal (fechas, hojas de ruta, contactos, staff, gastos).
 *  - "sync": la cola de cambios hechos en el celular. Cada cambio trae un id único (uid): si llega dos veces, se aplica una sola.
 *    Staff con control de conflictos: si alguien cambió a la misma persona del mismo puesto mientras tanto, no se pisa: vuelve como conflicto.
 *  - Todo lo que entra por la app queda en la pestaña "Historial app" de la Base.
 *  - Altas y bajas de fechas y giras: Altas.js (lo eliminado se archiva en "Eliminados", no se borra).
 */
const APP = {
  url: 'https://app.cortaproducciones.ar/',
  hist: 'Historial app',
  carpetaFotos: 'Comprobantes de gastos (app)',
  diasAtras: 2,
  tz: 'America/Argentina/Buenos_Aires',
  cacheSeg: 600
};

function jsonOut_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.avance) { const d = avanceDatos_(q.avance); return jsonOut_(d ? { ok: true, avance: d } : { ok: false }); } // Avance.js: página para el venue
  if (q.cal) { // calendario personal (Ics.js), lo pide el Worker de la app
    const t = icsCalendario_(q.cal, q.posteos === '1');
    return t ? ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.ICAL) : ContentService.createTextOutput('No existe').setMimeType(ContentService.MimeType.TEXT);
  }
  return jsonOut_({ ok: true, app: 'corta' });
}

/** Cada pedido queda medido (Tiempos.js, Fase 0 del plan de velocidad). */
function doPost(e) {
  PERF_ = null;
  const r = doPostApp_(e);
  try { registrarTiempos_(); } catch (err) { console.error('tiempos: ' + err); }
  return r;
}

/** Pedidos que solo leen: no esperan la copia de seguridad de una versión nueva (va en una tarea aparte). */
const LECTURA_ = ['datos', 'tiempos', 'medir', 'panel', 'mb', 'conta', 'quien', 'archivos', 'compararTano'];

function doPostApp_(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return jsonOut_({ ok: false, error: 'pedido' }); }
  nuevoPerf_(req.op);
  try { if (LECTURA_.indexOf(req.op) >= 0) respaldoVersionAparte_(); else respaldoSiNuevaVersion_(); } catch (err) { console.error(err); } // Respaldo.js: copia antes de que el código nuevo escriba; si el pedido solo lee, la copia va aparte y no lo demora
  try {
    if (req.op === 'tiempos' || req.op === 'medir') { // Tiempos.js: GitHub (corta-respaldos) con la clave del respaldo, o Tano
      const ok = respaldoClaveOk_(req.token) || ((quienApp_(req.k) || {}).esTano);
      if (!ok) return jsonOut_({ ok: false, error: 'auth' });
      return jsonOut_({ ok: true, tiempos: req.op === 'medir' ? medirApp_() : resumenTiempos_() });
    }
    if (req.op === 'compararTano') { // Fase 2, prueba de igualdad en la Base real: GitHub (corta-respaldos) → Worker → acá, con la clave del respaldo
      if (!respaldoClaveOk_(req.token)) return jsonOut_({ ok: false, error: 'auth' }); // la misma clave ya baja la Base entera (op respaldo): no expone nada nuevo
      const t = tanoP_(base_()), yo = { nombre: t.nombre, mail: OWNER, esTano: true };
      PERF_.rol = 'medir';
      const datos = datosApp_(yo), archivos = datosApp_(yo, { soloArchivos: true });
      return jsonOut_({ ok: true, yo: yo, datos: datos, archivos: archivos, ms: Date.now() - PERF_.t0 });
    }
    if (req.op === 'respaldo') { // GitHub Actions, con su propia clave (Respaldo.js); no usa links personales
      const r = respaldoApp_(req.token);
      return jsonOut_(r ? { ok: true, respaldo: r } : { ok: false, error: 'auth' });
    }
    if (req.op === 'convocatoriasCarga') { // búsqueda semanal de GitHub, con CONVOCATORIAS_TOKEN (Convocatorias.js)
      const r = cargaConvApp_(req.token, req.items);
      if (r) try { subirVer_('base'); } catch (e) {} // Fase 1 (B): las convocatorias nuevas se ven al toque
      return jsonOut_(r ? Object.assign({ ok: true }, r) : { ok: false, error: 'auth' });
    }
    if (req.op === 'pushCola' || req.op === 'pushHecho') { // Worker de Cloudflare, con PUSH_TOKEN (Avisos.js)
      const r = req.op === 'pushCola' ? pushColaApp_(req.token) : pushHechoApp_(req.token, req.res);
      if (r && req.op === 'pushCola') { try { respaldoDiarioAparte_(); } catch (e) { console.error('copia diaria: ' + e); } } // Respaldo.js: sin depender de GitHub
      return jsonOut_(r ? Object.assign({ ok: true }, r) : { ok: false, error: 'auth' });
    }
    const yo = quienApp_(req.k);
    if (yo) { PERF_.rol = yo.banda ? 'banda' : yo.esTano ? 'tano' : 'equipo'; PERF_.quien = yo.nombre; } // el nombre solo va al Historial (en la Base), no al registro de tiempos
    if (!yo) return jsonOut_({ ok: false, error: 'auth', msg: 'Este link no es válido. Pedile a Tano el tuyo.' });
    // Fase 2 (lectura directa): Cloudflare pregunta de quién es un link y lo guarda 10 min (app-corta/identidad.js). Solo lee.
    if (req.op === 'quien') { const o = Object.assign({}, yo); delete o.k; return jsonOut_({ ok: true, yo: o }); }
    // integrantes de banda (GiraDia.js): solo leen sus datos y reciben avisos
    if (yo.banda && ['datos', 'sync', 'pushSub', 'pushProbar'].indexOf(req.op) < 0) return jsonOut_({ ok: false, msg: 'Tu link es de solo lectura.' });
    if (req.op === 'datos') {
      const datos = datosApp_(yo);
      return jsonOut_({ ok: true, datos: datos, tiempos: { total: Date.now() - PERF_.t0, partes: partesPerf_() } }); // Tiempos.js
    }
    // Fase 2 (lectura directa): el Worker arma solo lo que está en la Base y le pide acá lo que sale de otros archivos
    // (staff de cada fecha, hojas de ruta, gastos, finalizados, liquidaciones). Solo lee; mismos permisos que 'datos'.
    if (req.op === 'archivos') {
      const archivos = datosApp_(yo, { soloArchivos: true });
      return jsonOut_({ ok: true, archivos: archivos, tiempos: { total: Date.now() - PERF_.t0, partes: partesPerf_() } });
    }
    if (req.op === 'bandaLink') return jsonOut_(bandaLinkApp_(yo, req));
  if (req.op === 'bandaLista') return jsonOut_(bandaListaApp_(yo, String(req.artista || '')));
  if (req.op === 'bandaBaja') return jsonOut_(bandaBajaApp_(yo, req));
  if (req.op === 'pagoTodos') return jsonOut_(pagoTodosApp_(yo, String(req.show || '')));
  if (req.op === 'avanceLink') return jsonOut_(avanceLinkApp_(yo, String(req.show || ''), !!req.renovar));
  if (req.op === 'panel') return jsonOut_(panelApp_(yo));
  if (req.op === 'mb') return jsonOut_(mbApp_(yo, req)); // MisBandas.js: solo Tano
  if (req.op === 'recibo') return jsonOut_(emitirRecibo_(yo, { show: String(req.show || ''), tipo: String(req.tipo || ''), ref: String(req.ref || '') }));
  if (req.op === 'historial') return jsonOut_(historialStaff_(yo, String(req.nombre || '')));
  if (req.op === 'staffNota') return jsonOut_(notaStaff_(yo, String(req.nombre || ''), String(req.notas || '')));
  if (req.op === 'hospSheet') return jsonOut_(planillaHosp_(yo, String(req.show || '')));
  if (req.op === 'liqSheet') return jsonOut_(exportarLiq_(yo, String(req.show || '')));
    if (req.op === 'pushSub') return jsonOut_(opPushSub_(yo, req));
    if (req.op === 'pushProbar') return jsonOut_(pushProbar_(yo));
    if (req.op === 'sync') return jsonOut_({ ok: true, res: syncApp_(yo, req.ops || []) });
    if (req.op === 'conta') return jsonOut_({ ok: true, conta: contaApp_(yo, !!req.actualizar) });
    if (req.op === 'calLink') return jsonOut_(calLinkApp_(yo, !!req.renovar));
    if (req.op === 'invitadosSheet') return jsonOut_(exportarInvitados_(yo, String(req.show || '')));
    if (req.op === 'seguro') return jsonOut_({ ok: true, seguro: planillaSeguro_(yo, String(req.show || '')) });
    if (req.op === 'bandas') return jsonOut_(bandasApp_(yo)); // Bandas.js
    if (req.op === 'equipoAlta') return jsonOut_(equipoAlta_(yo, req)); // Accesos.js
    if (req.op === 'equipoBaja') return jsonOut_(equipoBaja_(yo, req));
    if (req.op === 'links' || req.op === 'renovar') {
      if (!yo.esTano) return jsonOut_({ ok: false, error: 'permiso', msg: 'Solo Tano.' });
      if (req.op === 'renovar') borrarTokens_(String(req.nombre || ''));
      return jsonOut_({ ok: true, equipo: asegurarLinks_() });
    }
    return jsonOut_({ ok: false, error: 'op' });
  } catch (err) {
    console.error(err);
    return jsonOut_({ ok: false, error: 'servidor', msg: String((err && err.message) || err) });
  }
}

/* ---------- Links personales ---------- */

function quienApp_(k) {
  if (!k || !/^[A-Za-z0-9]{24,}$/.test(String(k))) return null;
  const v = propsP_().getProperty('tok_' + k); if (!v) return null;
  const o = JSON.parse(v); o.esTano = esOwner_(o.mail); o.k = k;
  return o;
}

function tokensPorMail_() {
  const out = {}, pr = propsP_().getProperties();
  Object.keys(pr).forEach(key => { if (key.indexOf('tok_') !== 0) return; try { out[JSON.parse(pr[key]).mail] = key.slice(4); } catch (e) {} });
  return out;
}

/** Crea (si faltan) los links personales, los deja en Equipo (columna F) y devuelve [{nombre, mail, tel, link}]. */
function asegurarLinks_() {
  const ss = base_(), pr = propsP_(), eq = ss.getSheetByName('Equipo'), ya = tokensPorMail_();
  const filas = eq.getRange(2, 1, Math.max(1, eq.getLastRow() - 1), 3).getDisplayValues();
  eq.getRange('F1').setValue('App del celular (link personal: no compartir)').setFontWeight('bold');
  const out = [];
  filas.forEach((r, k) => {
    const nombre = r[0].trim(), mail = r[2].trim().toLowerCase(); if (!nombre || !mail) return;
    let t = ya[mail];
    if (!t) { t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); pr.setProperty('tok_' + t, JSON.stringify({ nombre: nombre, mail: mail })); }
    const link = APP.url + '#k=' + t;
    if (eq.getRange(k + 2, 6).getDisplayValue() !== link) eq.getRange(k + 2, 6).setValue(link);
    out.push({ nombre: nombre, mail: mail, tel: r[1].trim(), link: link });
  });
  return out;
}

function borrarTokens_(nombre) {
  const nom = nombre.trim().toLowerCase(), pr = propsP_(), props = pr.getProperties();
  let n = 0;
  Object.keys(props).forEach(key => { if (key.indexOf('tok_') === 0) { try { if (JSON.parse(props[key]).nombre.toLowerCase() === nom) { pr.deleteProperty(key); n++; } } catch (e) {} } });
  return n;
}

/** Menú: crea (si faltan) los links personales y los muestra. */
function linksApp() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo hace solo Tano.'); return; }
  const lineas = asegurarLinks_().map(x => '<b>' + x.nombre + '</b>: <a href="' + x.link + '" target="_blank">' + x.link + '</a>');
  const html = HtmlService.createHtmlOutput('<div style="font-family:Arial;font-size:13px;line-height:1.6">Mandale a cada una SU link (es personal, funciona como contraseña). También quedaron en Equipo, columna F.<br><br>' + lineas.join('<br>') + '</div>').setWidth(700).setHeight(320);
  ui.showModalDialog(html, 'App del celular');
}

/** Menú: invalida el link de una persona (por si lo perdió o lo compartió) y le genera uno nuevo. */
function renovarLinkApp() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo hace solo Tano.'); return; }
  const r = ui.prompt('Renovar link', 'Nombre de la persona (como figura en Equipo):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  if (!borrarTokens_(r.getResponseText())) { ui.alert('No encontré a ' + r.getResponseText() + '.'); return; }
  linksApp();
}

/* ---------- Lectura para la app ---------- */

/** Medición del pedido en curso (Tiempos.js): marca_ anota cuánto tardó la parte desde la marca anterior. */
let PERF_ = null;
const marca_ = n => { if (!PERF_) return; const t = Date.now(); PERF_.p.push([n, t - PERF_.ult]); PERF_.ult = t; };

/** Versión de una familia de cachés: cambiarla invalida todas sus claves de una vez (cobros, gastos). */
const verCache_ = n => { // si la versión se perdió (vence a las 6 h), arranca una nueva: nunca vuelve a "0" y a datos viejos
  const c = CacheService.getScriptCache(); let v = c.get('v_' + n);
  if (!v) { v = String(Date.now()); c.put('v_' + n, v, 21600); }
  return v;
};
const subirVer_ = n => CacheService.getScriptCache().put('v_' + n, String(Date.now()), 21600);

function cacheJson_(clave, fn, seg) {
  const c = CacheService.getScriptCache(), v = c.get(clave);
  if (v) { try { return JSON.parse(v); } catch (e) {} }
  const x = fn();
  try { const s = JSON.stringify(x); if (s.length < 95000) c.putAll({ [clave]: s, ['t_' + clave]: String(Date.now()) }, seg || APP.cacheSeg); } catch (e) {}
  return x;
}

/** Planillas de staff y documentos editados a mano desde que se guardaron en caché: se vuelven a leer.
 *  Una sola búsqueda en Drive por carga; compara la hora de edición con la de la caché. */
function limpiarEditados_() {
  const c = CacheService.getScriptCache(), ahora = Date.now(), ult = +(c.get('ult_chk') || 0) || ahora - 6 * 3600000;
  if (ahora - ult < 60000) return; // Fase 1 (B): como mucho una vez por minuto; una edición a mano de un doc o planilla se ve en la app a más tardar en 1 min
  c.put('ult_chk', String(ahora), 21600);
  const desde = Utilities.formatDate(new Date(ult - 120000), 'UTC', "yyyy-MM-dd'T'HH:mm:ss");
  const it = DriveApp.searchFiles("modifiedDate > '" + desde + "' and trashed = false and (mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.document')");
  const fs = []; while (it.hasNext() && fs.length < 300) { const f = it.next(); fs.push({ id: f.getId(), t: f.getLastUpdated().getTime() }); }
  if (!fs.length) return;
  const claves = [].concat.apply([], fs.map(f => ['stf_' + f.id, 'hdr_' + f.id])), ts = c.getAll(claves.map(k => 't_' + k));
  const fuera = claves.filter((k, i) => { const t = +(ts['t_' + k] || 0); return t && fs[i >> 1].t > t; });
  if (fuera.length) c.removeAll(fuera);
}

function staffApp_(fid) {
  return cacheJson_('stf_' + fid, () => {
    const ss = SpreadsheetApp.openById(fid), st = hojaStaffShow_(ss);
    const v = st.getRange(STF.fila0, 1, STF.nFilas, STF.nCols).getDisplayValues();
    const out = [];
    v.forEach((r, k) => {
      const p = puestoDe_(r[0]) || r[0].trim(); if (!p && !r[1].trim()) return;
      out.push({ fila: STF.fila0 + k, puesto: p, nombre: r[1].trim(), tel: r[4].trim(), conf: r[5].trim() || 'Pendiente', seguro: r[6].trim(), nota: r[7].trim(),
        sinDatos: !!r[1].trim() && (!r[2].trim() || !r[3].trim()) }); // falta DNI o nacimiento para el seguro: los datos en sí no salen de la planilla
    });
    return out;
  }, 21600);
}

function hojaRutaApp_(docId) {
  return cacheJson_('hdr_' + docId, () => {
    try { return sinCopiaHdr_(DocumentApp.openById(docId).getBody().getText()).slice(0, 30000); } catch (e) { return ''; }
  }, 21600); // Fase 1: 6 h (antes 1 h). Si alguien edita el doc a mano, limpiarEditados_ la borra; si se edita desde la app, también
}

/** op.soloArchivos (Fase 2, op 'archivos'): devuelve solo lo que sale de otros archivos, para que el Worker arme el resto
 *  ({conta, staff: {idFecha: [...]}, hojas, gastos, fin, liq}). Sin op, igual que siempre. */
function datosApp_(yo, op) {
  op = op || {};
  if (yo.banda) return op.soloArchivos ? { conta: false, staff: {}, hojas: {}, gastos: [], fin: { shows: [] }, liq: {} } : datosBandaApp_(yo); // GiraDia.js
  const ss = base_(), nom = yo.nombre.toLowerCase();
  const hoy = soloDia_(new Date()), desde = new Date(hoy.getTime() - APP.diasAtras * 86400000);
  marca_('antes de leer (link, respaldo)');
  try { limpiarEditados_(); } catch (e) { console.error('editados: ' + e); } marca_('editados');
  const cr = crudoApp_(ss), dS = cr.dS, dG = cr.dG; marca_(cr.cache ? 'shows y giras (caché)' : 'shows y giras');
  const dc = cr.dc, cont = porId_(dc); marca_('contactos');
  const fechas = [], giras = {}, hojas = {}, tano = yo.esTano ? yo.nombre : tanoP_(ss).nombre;
  const tomar = (d, i, esGira) => {
    const g = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
    const v = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : d.vals[i][c]; };
    const id = idFila_(d, i);
    if (esGira && !id) { // fila de gira
      const gid = giraFila_(d, i);
      if (yo.esTano || asignados_(d, i).indexOf(nom) >= 0) giras[gid] = { gid: gid, nombre: g('Evento / Venue'), artista: g('Artista'), fechas: g('Fecha'), hdr: d.urls[i]['Hoja de ruta'] || '', resp: g('Responsable'), resp3: [g('Responsable'), g('2° responsable'), terceroFila_(d, i)] };
      return;
    }
    if (!id) return;
    if (!yo.esTano && asignados_(d, i).indexOf(nom) < 0) return;
    if (STF.cerrados.indexOf(g('Estado')) >= 0) return;
    const f = v('Fecha'); if (f instanceof Date && f < desde) return;
    const reqs = (esGira ? GIRA.req : REQUISITOS).map(r => ({ r: ETIQ_REQ[r] || r, v: g(r), d: g(nombreDetalle_(r)) }));
    const gid = esGira ? giraFila_(d, i) : '';
    const hdr = d.urls[i]['Hoja de ruta'] || '', hdrId = fidDe_(hdr);
    const o = {
      id: id, gira: gid, fecha: f instanceof Date ? Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd') : '', fechaTxt: g('Fecha'),
      artista: g('Artista'), venue: g('Evento / Venue'), ciudad: g('Ciudad'), formato: g('Formato'), estado: g('Estado'),
      resp: [g('Responsable'), g('2° responsable'), terceroFila_(d, i)].filter(Boolean), respP: g('Responsable'), resp3: [g('Responsable'), g('2° responsable'), terceroFila_(d, i)], falta: g('Falta'), pct: g('% listo'), notas: g('Notas'),
      reqs: reqs, hdr: hdr, hdrId: hdrId || '', staffUrl: d.urls[i]['Staff y seguro'] || '',
      contactos: (cont[id] || []).concat(gid ? (cont[gid] || []) : []).map(c => ({ id: c.ID, k: c[CONT.clave] || '', rol: c.Rol, nombre: c.Nombre, empresa: c.Empresa, tel: c['Teléfono'], mail: c.Mail, notas: c.Notas })),
      clave: g('Contacto clave'),
      staff: []
    };
    o.tipo = esGira ? 'Gira' : g('Tipo');
    o.lug = claveLugar_(o.venue, o.ciudad);
    o.acc = accesosFila_(d, i); // Accesos.js: gente con acceso extra
    o.equipo = o.resp.concat(rmDe_(o.artista), tano, o.acc).filter((x, k, a) => x && a.findIndex(y => y.toLowerCase() === x.toLowerCase()) === k); // quiénes pueden quedar a cargo de un pendiente
    // categoría para la app: eventos de la productora aparte de los artistas de management
    o.cat = ['Producción', 'Booking'].indexOf(o.tipo) >= 0 ? 'Corta Producciones' : (g('Artista') || 'Sin artista');
    if (yo.esTano) { o.arreglo = g('Arreglo') || ''; o.pago = g(PAGO.col); o.conta = d.urls[i]['Contabilidad'] || ''; }
    else if (liquidacionVisible_(d, i, yo, tano.toLowerCase())) o.conta = d.urls[i]['Contabilidad'] || ''; // responsable de una producción (no management): ve su liquidación
    const sf = fidDe_(o.staffUrl);
    if (sf) { const t0 = Date.now(); try { o.staff = staffApp_(sf); } catch (e) { console.error('staff ' + id + ': ' + e); } cronoSuma_('planillas de staff', t0); }
    if (hdrId && !hojas[hdrId]) { const t0 = Date.now(); hojas[hdrId] = hojaRutaApp_(hdrId); cronoSuma_('hojas de ruta (docs)', t0); }
    fechas.push(o);
  };
  dS.vals.forEach((_, i) => tomar(dS, i, false));
  if (dG) dG.vals.forEach((_, i) => tomar(dG, i, true));
  marca_('fechas (' + fechas.length + ') sin staff ni hojas');
  if (PERF_) Object.keys(PERF_.suma).forEach(n => { const x = PERF_.p[PERF_.p.length - 1]; x[1] -= PERF_.suma[n].ms; }); // las sumas van aparte
  fechas.sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : (a.fecha || '9999') > (b.fecha || '9999') ? 1 : numId_(a.id) - numId_(b.id));
  const staffDir = op.soloArchivos ? [] : cacheJson_('sdir_' + verCache_('base'), () => staffBase_(ss).filter(r => String(r[0]).trim()).map(r => ({ n: String(r[0]).trim(), rol: String(r[3] || ''), tel: String(r[4] || '') }))
    .sort((a, b) => a.n.localeCompare(b.n, 'es')), CRUDO.seg); // Fase 1 (B): se renueva con lo crudo
  marca_('directorio de staff');
  const gastos = [];
  const rms = roadManagers_();
  Object.keys(rms).forEach(k => {
    const x = rms[k]; if (!yo.esTano && x.rm.toLowerCase() !== nom) return;
    // 30 min en caché; cada gasto cargado desde la app la renueva
    gastos.push(cacheJson_('gst_' + verCache_('gst') + '_' + x.rm + '_' + x.art, () => ({ art: x.art, rm: x.rm, opciones: opcionesGastos_(ss, x.art), lista: listaGastosApp_(ss, x) }), 21600)); // Fase 1: 6 h; se renueva al cargar un gasto (app o planilla)
  });
  marca_('gastos (planillas de los road managers)');
  // finalizados: 30 min en caché por persona; un cobro marcado desde la app la renueva
  const fin = cacheJson_('fin_' + verCache_('fin') + '_' + nom, () => finalizadosApp_(ss, yo, { dS: dS, dG: dG }), 21600); // Fase 1: 6 h; se renueva con cada cambio de la app y cada edición a mano de la Base marca_('finalizados');
  if (op.soloArchivos) {
    let liq0 = {}; try { liq0 = liqApp_(ss, yo, fechas.filter(f => f.conta).map(f => f.id).concat(fin.shows.filter(x => x.liq).map(x => x.id))); } catch (e) { console.error('liquidación app: ' + e); }
    marca_('liquidaciones');
    const staff = {}; fechas.forEach(f => { staff[f.id] = f.staff; });
    return { conta: !!yo.esTano || fechas.some(f => f.conta) || fin.shows.some(x => x.liq), staff: staff, hojas: hojas, gastos: gastos, fin: fin, liq: liq0 };
  }
  let posteos = []; try { posteos = posteosApp_(ss); } catch (e) { console.error('posteos: ' + e); } marca_('posteos');
  try { plataApp_(ss, yo, fechas); } catch (e) { console.error('plata: ' + e); } marca_('plata'); // Plata.js: seña y saldo (Tano y producciones propias)
  let invitados = {}; try { invitados = invitadosApp_(ss, fechas); } catch (e) { console.error('invitados: ' + e); } marca_('invitados');
  let setlists = {}; try { setlists = setlistsApp_(ss, fechas); } catch (e) { console.error('setlists: ' + e); } marca_('setlists'); // Setlists.js
  let conv = []; try { conv = cacheJson_('conv_' + verCache_('base'), () => convocatoriasApp_(ss), CRUDO.seg); } catch (e) { console.error('convocatorias: ' + e); } marca_('convocatorias'); // Convocatorias.js
  let liq = {}; try { liq = liqApp_(ss, yo, fechas.filter(f => f.conta).map(f => f.id).concat(fin.shows.filter(x => x.liq).map(x => x.id))); } catch (e) { console.error('liquidación app: ' + e); } // Liquidacion.js
  marca_('liquidaciones');
  const hdrs = hdrsApp_(ss, fechas, giras); marca_('hojas de ruta (app)');
  const pend = pendApp_(ss, yo, fechas); marca_('pendientes');
  const lugares = lugaresApp_(ss, fechas); marca_('lugares');
  const adj = adjApp_(ss, fechas); marca_('adjuntos');
  const alim = alimApp_(ss); marca_('alimentación');
  return { yo: { nombre: yo.nombre, esTano: !!yo.esTano, conta: !!yo.esTano || fechas.some(f => f.conta) || fin.shows.some(x => x.liq) }, fechas: fechas, giras: giras, hojas: hojas, hdrs: hdrs, pendCfg: pendCfg_(yo), pend: pend, lugares: lugares, staffDir: staffDir, gastos: gastos, adj: adj, alim: alim, fin: fin, posteos: posteos, invitados: invitados, setlists: setlists, liq: liq, conv: conv, equipo: equipo_(ss).map(p => p.nombre).filter(Boolean), tano: tano, pasos: (() => { try { return pasosApp_(ss, [...new Set(fechas.map(f => f.gira || f.id))]); } catch (e) { console.error('pasos: ' + e); return {}; } })(),
    puestos: STF.puestos, conf: STF.conf, roles: CONT.roles, ts: new Date().toISOString() };
}

function listaGastosApp_(ss, x) {
  const p = equipo_(ss).find(q => q.nombre.toLowerCase() === x.rm.toLowerCase()); if (!p || !p.fileId) return [];
  const sh = SpreadsheetApp.openById(p.fileId).getSheetByName(RM.prefijo + x.art); if (!sh) return [];
  const n = sh.getLastRow() - 3; if (n < 1) return [];
  const ini = Math.max(4, sh.getLastRow() - 59);
  return sh.getRange(ini, 1, sh.getLastRow() - ini + 1, 8).getDisplayValues().filter(r => r[0] || r[1])
    .map(r => ({ show: r[0], concepto: r[1], monto: r[2], pagado: r[3], fecha: r[4], foto: r[5], uid: r[7] })).reverse();
}

/* ---------- Cambios desde la app ---------- */

function histApp_() {
  const ss = base_();
  let h = ss.getSheetByName(APP.hist);
  if (!h) {
    h = ss.insertSheet(APP.hist);
    h.getRange(1, 1, 1, 6).setValues([['Cuándo', 'Quién', 'ID del cambio', 'Tipo', 'Qué cambió', 'Valor anterior']]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    h.setFrozenRows(1); h.setColumnWidth(5, 420); h.setColumnWidth(6, 260);
  }
  return h;
}

function syncApp_(yo, ops) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return ops.map(o => ({ uid: o && o.uid, estado: 'reintentar', msg: 'La Base está ocupada sincronizando; se reintenta solo.' }));
  try {
    const h = histApp_(), n = h.getLastRow() - 1, hechos = {};
    if (n > 0) h.getRange(2, 3, n, 1).getDisplayValues().forEach(r => { if (r[0]) hechos[r[0]] = true; });
    const out = [], tocados = [], contactos = [];
    ops.slice(0, 25).forEach(op => {
      if (!op || !op.uid) return;
      if (hechos[op.uid]) { out.push({ uid: op.uid, estado: 'ok', repetido: true }); return; }
      let r;
      try {
        if (yo.banda) throw new Error('Tu link es de solo lectura.');
        if (op.tipo === 'gasto') r = opGasto_(yo, op);
        else if (op.tipo === 'staff') r = opStaff_(yo, op);
        else if (op.tipo === 'persona') r = opPersona_(yo, op);
        else if (op.tipo === 'hoja') r = opHoja_(yo, op);
        else if (op.tipo === 'pendiente') r = opPendiente_(yo, op);
        else if (op.tipo === 'lugar') r = opLugar_(yo, op);
        else if (op.tipo === 'contacto') r = opContacto_(yo, op);
        else if (op.tipo === 'adjunto') r = opAdjunto_(yo, op);
        else if (op.tipo === 'alim') r = opAlim_(yo, op);
        else if (op.tipo === 'cobro') r = opCobro_(yo, op);
        else if (op.tipo === 'fecha') r = opFecha_(yo, op); // alta / baja de fechas (Altas.js)
        else if (op.tipo === 'gira') r = opGira_(yo, op);
        else if (op.tipo === 'posteo') r = opPosteo_(yo, op); // Posteos.js
        else if (op.tipo === 'posteoImg') r = opPosteoImg_(yo, op);
        else if (op.tipo === 'plata') r = opPlata_(yo, op); // Plata.js
        else if (op.tipo === 'invitado') r = opInvitado_(yo, op); // Invitados.js
        else if (op.tipo === 'setlist') r = opSetlist_(yo, op); // Setlists.js
        else if (op.tipo === 'resp') r = opResp_(yo, op); // Responsables.js
        else if (op.tipo === 'acceso') r = opAcceso_(yo, op); // Accesos.js
        else if (op.tipo === 'banda') r = opBanda_(yo, op); // Bandas.js
        else if (op.tipo === 'mb') r = opMb_(yo, op); // MisBandas.js
        else if (op.tipo === 'liq') r = opLiq_(yo, op); // Liquidacion.js
        else if (op.tipo === 'conv') r = opConv_(yo, op); // Convocatorias.js
        else if (op.tipo === 'pago') r = opPago_(yo, op); // PagoTodos.js
        else if (op.tipo === 'paso') r = opPaso_(yo, op); // GiraDia.js
        else r = { estado: 'error', msg: 'Tipo de cambio desconocido' };
      } catch (e) { console.error(e); r = { estado: 'error', msg: String((e && e.message) || e) }; }
      r.uid = op.uid;
      if (r.tocado) tocados.push(r.tocado);
      if (r.contacto) contactos.push(r.contacto);
      delete r.tocado; delete r.contacto;
      if (r.estado === 'ok') { subirVer_('base'); subirVer_('fin'); } // Fase 1: lo crudo y los finalizados se vuelven a leer después de cualquier cambio
      if (r.estado === 'ok' && op.tipo === 'gasto') subirVer_('gst');
      if (r.estado === 'ok' && op.tipo === 'cobro') subirVer_('fin');
      if (r.estado === 'ok' && (op.tipo === 'fecha' || op.tipo === 'gira')) { subirVer_('fin'); subirVer_('gst'); } // cambian las opciones de gastos y los finalizados
      if (r.estado === 'conflicto' || r.estado === 'error') anotarProblema_(yo, op, r); // para el Panel de Tano
      if (r.estado === 'ok' && op.tipo === 'hoja' && op.avisar) { try { avisoGira_(base_(), yo, String(op.clave), 'Cambió un horario', String(op.avisar).slice(0, 200), 'horario-' + op.uid); } catch (e) { console.error('aviso horario: ' + e); } }
      if (r.estado === 'ok') { h.appendRow([new Date(), yo.nombre, op.uid, op.tipo, r.resumen || '', r.antes || '']); hechos[op.uid] = true; }
      out.push(r);
    });
    if (tocados.length) { try { SpreadsheetApp.flush(); reflejarPend_(base_(), tocados); } catch (e) { console.error('pendientes: ' + e); } }
    if (contactos.length) { try { sincronizarContactos_(true, contactos); } catch (e) { console.error('contactos: ' + e); } } // contacto clave, planillas personales y hojas de ruta
    return out;
  } finally { lock.releaseLock(); }
}

/** Fila de un show en Shows o Giras (o terminados) + si la persona puede tocarlo. */
function showApp_(ss, id, yo) {
  const hojas = ['Shows', GIRA.hoja, PAGO.hoja, GIRA.hojaTerm];
  for (let k = 0; k < hojas.length; k++) {
    const sh = ss.getSheetByName(hojas[k]); if (!sh) continue;
    const enc = encab_(sh), cI = enc.indexOf('ID') + 1, n = sh.getLastRow() - CFG.filaEncabezados; if (!cI || n < 1) continue;
    const j = sh.getRange(CFG.filaEncabezados + 1, cI, n, 1).getDisplayValues().map(r => r[0].trim()).indexOf(id); if (j < 0) continue;
    const fila = CFG.filaEncabezados + 1 + j, disp = sh.getRange(fila, 1, 1, enc.length).getDisplayValues();
    const puede = yo.esTano || asignados_({ enc: enc, disp: disp }, 0).indexOf(yo.nombre.toLowerCase()) >= 0;
    return { sh: sh, enc: enc, fila: fila, puede: puede };
  }
  return null;
}

function formulasStaffFila_(ss, st, f) {
  const sep = sepF_(ss), L = "'" + STF.hojaLista + "'!$A:$H";
  [[3, 2], [4, 3], [5, 5]].forEach(x => st.getRange(f, x[0]).setFormula(('=IF($B' + f + '="";"";IFERROR(VLOOKUP($B' + f + ';' + L + ';' + x[1] + ';FALSE);""))').replace(/;/g, sep)));
}

/** op: {show, accion: agregar | editar | quitar, puesto, nombre, conf, base: {nombre, conf}} */
function opStaff_(yo, op) {
  const ss = base_(); let s = showApp_(ss, op.show, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + op.show };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + op.show };
  const linkStaff = () => idDeLink_(s.sh.getRange(s.fila, s.enc.indexOf('Staff y seguro') + 1));
  let fid = linkStaff(), creada = false;
  if (!fid) { // el show no tiene planilla: se crea ahora (asegurarArchivosFila_)
    const mal = ['Shows', GIRA.hoja].indexOf(s.sh.getName()) < 0 ? op.show + ' ya está terminado y no tiene planilla de staff' : asegurarArchivosFila_(s.sh, s.fila);
    if (!mal) s = showApp_(ss, op.show, yo); // en una gira se pueden haber reordenado las filas
    fid = mal ? null : linkStaff(); if (!fid) return { estado: 'error', msg: mal || op.show + ' todavía no tiene planilla de staff' };
    creada = true;
  }
  if (!propsP_().getProperty('stv3_' + fid)) migrarStaffArchivo_(fid);
  const sss = SpreadsheetApp.openById(fid), st = hojaStaffShow_(sss);
  const v = st.getRange(STF.fila0, 1, STF.nFilas, STF.nCols).getDisplayValues();
  const puesto = puestoDe_(op.puesto) || String(op.puesto || '').trim();
  const conf = STF.conf.indexOf(op.conf) >= 0 ? op.conf : 'Pendiente';
  const mismo = (r, nombre) => puestoDe_(r[0]) === puesto && r[1].trim().toLowerCase() === String(nombre || '').trim().toLowerCase();
  const base = op.base || {};
  let k = -1, antes = '', resumen = '';
  if (op.accion === 'agregar') {
    k = v.findIndex(r => mismo(r, op.nombre));
    if (k >= 0) { antes = v[k][5]; if (v[k][5] !== conf) st.getRange(STF.fila0 + k, 6).setValue(conf); }
    else {
      k = v.findIndex(r => puestoDe_(r[0]) === puesto && !r[1].trim());
      if (k < 0) k = v.findIndex(r => !r[0].trim() && !r[1].trim());
      if (k < 0) return { estado: 'error', msg: 'La planilla de staff de ' + op.show + ' no tiene más renglones libres' };
      const f = STF.fila0 + k;
      st.getRange(f, 1, 1, 2).setValues([[puesto, String(op.nombre).trim()]]);
      st.getRange(f, 6).setValue(conf);
      if (!v[k][6].trim()) st.getRange(f, 7).setValue('Pendiente');
      if (!st.getRange(f, 3).getFormula()) formulasStaffFila_(sss, st, f);
    }
    resumen = op.show + ' · ' + puesto + ': + ' + op.nombre + ' (' + conf + ')';
  } else {
    k = v.findIndex(r => mismo(r, base.nombre));
    if (k < 0) return { estado: 'conflicto', msg: (base.nombre || 'Esa persona') + ' ya no está en ' + puesto + ' (alguien lo cambió).', actual: null };
    const actual = v[k][5].trim() || 'Pendiente';
    if (base.conf && actual !== base.conf && actual !== conf) return { estado: 'conflicto', msg: 'Mientras tanto alguien puso a ' + base.nombre + ' en "' + actual + '".', actual: { nombre: base.nombre, conf: actual } };
    antes = base.nombre + ' (' + actual + ')';
    const f = STF.fila0 + k;
    if (op.accion === 'editar') {
      st.getRange(f, 6).setValue(conf);
      resumen = op.show + ' · ' + puesto + ': ' + base.nombre + ' → ' + conf;
    } else if (op.accion === 'quitar') {
      const otros = v.filter((r, j) => j !== k && puestoDe_(r[0]) === puesto).length;
      st.getRange(f, 2).clearContent(); st.getRange(f, 8).clearContent();
      st.getRange(f, 6).setValue('Pendiente'); st.getRange(f, 7).setValue('Pendiente');
      if (otros) st.getRange(f, 1).clearContent();
      formulasStaffFila_(sss, st, f);
      resumen = op.show + ' · ' + puesto + ': − ' + base.nombre;
    } else return { estado: 'error', msg: 'Acción desconocida' };
  }
  SpreadsheetApp.flush();
  CacheService.getScriptCache().remove('stf_' + fid);
  try { staffDeShow_(s.sh, s.enc, s.fila, fid, listaStaff_(ss)); } catch (e) { console.error(e); }
  if (creada) { try { const d = s.sh.getName() === 'Shows' ? datosBase_() : datosHoja_(ss, GIRA.hoja); compartirArchivosShow_(d, filaIdx_(d, op.show), equipo_(ss)); } catch (e) { console.error('compartir ' + op.show + ': ' + e); } }
  return Object.assign({ estado: 'ok', resumen: resumen + (creada ? ' (se creó la planilla)' : ''), antes: antes, staff: staffApp_(fid) }, creada ? { staffUrl: SpreadsheetApp.openById(fid).getUrl() } : {});
}

function carpetaFotos_(art, rm) {
  const raiz = DriveApp.getFileById(BASE_ID).getParents().next();
  const it = raiz.getFoldersByName(APP.carpetaFotos), c = it.hasNext() ? it.next() : raiz.createFolder(APP.carpetaFotos);
  const it2 = c.getFoldersByName(art), sub = it2.hasNext() ? it2.next() : c.createFolder(art);
  const p = equipo_(base_()).find(q => q.nombre.toLowerCase() === String(rm).toLowerCase());
  if (p) { try { if (sub.getEditors().map(u => u.getEmail().toLowerCase()).indexOf(p.mail) < 0) sub.addEditor(p.mail); } catch (e) {} }
  return sub;
}

/** op: {art, show, concepto, monto, pagado, fecha (aaaa-mm-dd), foto: {b64, mime}} */
function opGasto_(yo, op) {
  const ss = base_(), rm = rmDe_(op.art);
  if (!rm) return { estado: 'error', msg: op.art + ' no tiene road manager' };
  if (!yo.esTano && rm.toLowerCase() !== yo.nombre.toLowerCase()) return { estado: 'error', msg: 'Solo el road manager de ' + op.art + ' carga sus gastos' };
  const p = equipo_(ss).find(q => q.nombre.toLowerCase() === rm.toLowerCase());
  if (!p || !p.fileId) return { estado: 'error', msg: 'No encuentro la planilla de ' + rm };
  const pss = SpreadsheetApp.openById(p.fileId), sh = asegurarGastosRM_(pss, op.art);
  if (sh.getRange('H3').getDisplayValue() !== 'ID app') { sh.getRange('H3').setValue('ID app').setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff'); sh.hideColumns(8); }
  const ops = opcionesGastos_(ss, op.art), show = ops.find(o => o.indexOf(op.show + ' ') === 0) || op.show;
  let link = '';
  if (op.foto && op.foto.b64) {
    const ext = /png/.test(op.foto.mime) ? '.png' : '.jpg';
    const blob = Utilities.newBlob(Utilities.base64Decode(op.foto.b64), op.foto.mime || 'image/jpeg', op.show + ' · ' + (op.concepto || 'gasto') + ' · ' + op.uid.slice(0, 6) + ext);
    link = carpetaFotos_(op.art, rm).createFile(blob).getUrl();
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(op.fecha || ''), fecha = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  const monto = Number(op.monto) || 0;
  const fila = Math.max(4, sh.getLastRow() + 1);
  sh.getRange(fila, 1, 1, 8).setValues([[show, op.concepto || '', monto, op.pagado || yo.nombre, fecha, link, op.notas || '', op.uid]]);
  SpreadsheetApp.flush();
  recalcularGastos_(pss, sh, op.art, rm);
  return { estado: 'ok', resumen: 'Gasto ' + op.show + ' · ' + (op.concepto || '') + ' · ' + plata_(monto) + (link ? ' · con foto' : ''), foto: link };
}

/** op: {nombre, dni, nac (aaaa-mm-dd), rol, tel, mail} → Base de staff (si ya está el DNI, se actualiza). */
function opPersona_(yo, op) {
  const nombre = String(op.nombre || '').trim(); if (!nombre) return { estado: 'error', msg: 'Falta el nombre' };
  const dni = String(op.dni || '').replace(/\D/g, '');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(op.nac || ''), nac = m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  const bs = base_().getSheetByName('Base de staff'), ult = bs.getLastRow();
  let destino = ult + 1;
  if (ult >= 2) {
    const v = bs.getRange(2, 1, ult - 1, 2).getDisplayValues();
    const i = v.findIndex(r => (dni && r[1].replace(/\D/g, '') === dni) || r[0].trim().toLowerCase() === nombre.toLowerCase());
    if (i >= 0) destino = i + 2;
  }
  bs.getRange(destino, 2).setNumberFormat('@');
  bs.getRange(destino, 1, 1, 9).setValues([[nombre, dni, nac, op.rol || '', op.tel || '', op.mail || '', 'Freelance', 'Cargado desde la app por ' + yo.nombre, new Date()]]);
  return { estado: 'ok', resumen: 'Base de staff: ' + nombre + (op.rol ? ' (' + op.rol + ')' : '') };
}

/* ---------- Fase 1 del plan de velocidad: caché de lo crudo ---------- */
/** Shows, Giras y Contactos tal cual están en la Base (sin filtrar por persona: el filtro se hace en cada pedido),
 *  10 minutos en la caché del script. Se renueva sola con cualquier cambio desde la app (syncApp_) y con cada
 *  edición a mano de la Base (alEditarShows). Lo que escriban otros scripts aparece a más tardar en 10 min.
 *  Solo para leer: las funciones que escriben siguen usando datosBase_ / datosHoja_ directo. */
const CRUDO = { seg: 600, trozo: 40000 };

function crudoApp_(ss) {
  const c = CacheService.getScriptCache(), clave = 'crudo_' + verCache_('base');
  const txt = leerTrozos_(c, clave);
  if (txt) { try { return Object.assign(revivirCrudo_(JSON.parse(txt), ss), { cache: true }); } catch (e) { console.error('crudo: ' + e); } }
  const x = { dS: datosBase_(), dG: datosHoja_(ss, GIRA.hoja), dc: datosContactos_(ss) };
  try { guardarTrozos_(c, clave, JSON.stringify(serCrudo_(x)), CRUDO.seg); } catch (e) { console.error('crudo guardar: ' + e); }
  return x;
}

function serCrudo_(x) {
  const d = o => o && { enc: o.enc, disp: o.disp, urls: o.urls, vals: o.vals.map(r => r.map(v => v instanceof Date ? { $d: v.getTime() } : v)) };
  return { dS: d(x.dS), dG: d(x.dG), dc: x.dc && { enc: x.dc.enc, filas: x.dc.filas } };
}

function revivirCrudo_(o, ss) {
  const hoja = (d, nombre) => { if (!d) return null; let sh = null; Object.defineProperty(d, 'sh', { get: () => sh || (sh = ss.getSheetByName(nombre)), enumerable: false }); return d; };
  const d = (x, nombre) => { if (!x) return null; x.ss = ss; x.vals = x.vals.map(r => r.map(v => v && typeof v === 'object' && '$d' in v ? new Date(v.$d) : v)); return hoja(x, nombre); };
  return { dS: d(o.dS, 'Shows'), dG: d(o.dG, GIRA.hoja), dc: o.dc ? hoja(o.dc, CONT.hoja) : null };
}

/** La caché guarda hasta 100 KB por clave: lo grande va en trozos. */
function guardarTrozos_(c, clave, s, seg) {
  const n = Math.ceil(s.length / CRUDO.trozo), o = { [clave + '_n']: String(n) };
  if (n > 20) return; // más de ~800 KB: no vale la pena
  for (let i = 0; i < n; i++) o[clave + '_' + i] = s.slice(i * CRUDO.trozo, (i + 1) * CRUDO.trozo);
  c.putAll(o, seg);
}
function leerTrozos_(c, clave) {
  const n = +(c.get(clave + '_n') || 0); if (!n) return '';
  const ks = Array.from({ length: n }, (_, i) => clave + '_' + i), o = c.getAll(ks);
  if (ks.some(k => o[k] == null)) return ''; // falta un trozo: se vuelve a leer
  return ks.map(k => o[k]).join('');
}
