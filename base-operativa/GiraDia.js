/**
 * Modo gira en Hoy (pedido de Tano 20/12, opción A de Figma):
 *  - Pasos del día (filas con hora de la hoja de ruta de la app) que se tildan a mano: road manager y responsables
 *    (no se tildan solos por el horario: en gira cambian). Pestaña oculta "Pasos (app)".
 *  - Cada tilde y cada cambio de horario hecho desde Hoy manda aviso push (tipo "gira") a responsables, road manager,
 *    Tano y los integrantes de la banda con acceso a la app.
 *  - Recordatorios (revisarAvisos_): 30 min antes de cada paso de hoy sin tildar, y a los responsables si pasó la hora y nadie lo tildó.
 *  - Integrantes de las bandas: links propios (op bandaLink, Tano o quien tiene shows de ese artista). Ven solo lo de su banda
 *    (datosBandaApp_): fechas, hoja de ruta, horarios, setlist y avisos. Sin plata, staff, contactos ni pendientes. No editan.
 */
const PASO = { hoja: 'Pasos (app)', enc: ['Clave', 'Fecha', 'Paso', 'Hecho', 'Quién', 'Cuándo', 'Texto'] };
const BANDA = { hoja: 'Banda (app)', enc: ['Nombre', 'Artista', 'Alta', 'Quién', 'Activo'] };
const pasoClave_ = q => String(q || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);

function leerPasos_(ss) {
  const h = hojaOculta_(ss, PASO.hoja, PASO.enc, false), out = {}; if (!h || h.getLastRow() < 2) return out;
  h.getRange(2, 1, h.getLastRow() - 1, PASO.enc.length).getDisplayValues().forEach((r, k) => {
    if (!r[0] || !r[1] || !r[2]) return;
    (((out[r[0]] = out[r[0]] || {})[r[1]] = out[r[0]][r[1]] || {})[r[2]] = { hecho: r[3] === 'Sí', quien: r[4], cuando: r[5], fila: k + 2 });
  });
  return out;
}
/** Lo que baja a la app: solo las claves (show o gira) que la persona ve. */
function pasosApp_(ss, claves) {
  const todo = leerPasos_(ss), out = {};
  claves.forEach(c => { if (todo[c]) { out[c] = {}; Object.keys(todo[c]).forEach(f => { out[c][f] = {}; Object.keys(todo[c][f]).forEach(p => { const x = todo[c][f][p]; out[c][f][p] = { hecho: x.hecho, quien: x.quien, cuando: x.cuando }; }); }); } });
  return out;
}

/** Fila de la Base de un show (Sxx) o de la cabecera de una gira (Gxx): {d, i, artista, venue} */
function filaClave_(ss, clave) {
  const hojas = /^S/.test(clave) ? ['Shows', GIRA.hoja, PAGO.hoja, GIRA.hojaTerm] : [GIRA.hoja, GIRA.hojaTerm];
  for (let k = 0; k < hojas.length; k++) {
    const d = hojas[k] === 'Shows' ? datosBase_() : datosHoja_(ss, hojas[k]); if (!d) continue;
    for (let i = 0; i < d.vals.length; i++) {
      const id = idFila_(d, i);
      if ((/^S/.test(clave) && id === clave) || (!/^S/.test(clave) && !id && (() => { try { return giraFila_(d, i) === clave; } catch (e) { return false; } })())) {
        const g = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
        return { d: d, i: i, artista: g('Artista'), venue: g('Evento / Venue') };
      }
    }
  }
  return null;
}

function bandaDe_(ss, artista) {
  const h = hojaOculta_(ss, BANDA.hoja, BANDA.enc, false); if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, BANDA.enc.length).getDisplayValues().filter(r => r[0] && r[1].toLowerCase() === String(artista || '').toLowerCase() && r[4] !== 'No').map(r => r[0]);
}

/** A quiénes les llega el aviso de un paso o un cambio de horario. */
function personasGira_(ss, fc) {
  return asignados_(fc.d, fc.i).concat(tanoP_(ss).nombre, bandaDe_(ss, fc.artista));
}

function avisoGira_(ss, yo, clave, titulo, texto, id) {
  const fc = filaClave_(ss, clave); if (!fc) return 0;
  const a = personasGira_(ss, fc).filter(p => String(p).toLowerCase() !== yo.nombre.toLowerCase());
  return encolarAviso_(ss, a, 'gira', titulo, texto, '/#hoy', id);
}

/** op sync 'paso': {clave, fecha, paso (texto de la fila), hora, v} */
function opPaso_(yo, op) {
  const ss = base_(), clave = String(op.clave || ''), fecha = String(op.fecha || ''), texto = String(op.paso || '').trim().slice(0, 120);
  if (!/^[SG]\d+$/.test(clave) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !texto) return { estado: 'error', msg: 'Paso desconocido' };
  const acc = accesoHdr_(ss, clave, yo);
  if (!acc) return { estado: 'error', msg: 'No encuentro ' + clave };
  if (!acc.puede || yo.banda) return { estado: 'error', msg: 'Los pasos los tildan el road manager y los responsables' };
  const k = pasoClave_(texto), h = hojaOculta_(ss, PASO.hoja, PASO.enc, true), ya = ((leerPasos_(ss)[clave] || {})[fecha] || {})[k];
  const ahora = Utilities.formatDate(new Date(), APP.tz, 'HH:mm');
  h.getRange(ya ? ya.fila : h.getLastRow() + 1, 1, 1, PASO.enc.length).setValues([[clave, fecha, k, op.v ? 'Sí' : 'No', yo.nombre, Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH:mm'), textoCelda_(texto)]]);
  const fc = filaClave_(ss, clave);
  if (op.v) avisoGira_(ss, yo, clave, '✓ ' + texto, (fc ? [fc.artista, fc.venue].filter(Boolean).join(' · ') + ' · ' : '') + 'tildado por ' + yo.nombre + ' a las ' + ahora, 'paso-' + clave + '-' + fecha + '-' + k + '-' + Date.now());
  return { estado: 'ok', resumen: clave + ' · ' + fecha + ' · ' + texto + ': ' + (op.v ? 'hecho' : 'sin hacer'), antes: ya ? (ya.hecho ? 'hecho' : 'sin hacer') : '' };
}

/** Recordatorios de los pasos de hoy (lo llama revisarAvisos_ cada 15 min). */
function avisosPasos_(ss) {
  const hoy = hoyIso_(0), hdr = leerHdr_(ss), pasos = leerPasos_(ss), ahora = new Date(), min = ahora.getHours() * 60 + ahora.getMinutes();
  const m = h => { const x = /^(\d{1,2})[:.](\d{2})/.exec(h || ''); return x ? +x[1] * 60 + +x[2] : null; };
  Object.keys(hdr).forEach(clave => Object.keys(hdr[clave]).forEach(p => {
    const d = hdr[clave][p].d; if (p === 'general' || !d || d.fecha !== hoy) return;
    let fc = null; const quien = () => (fc = fc || filaClave_(ss, clave));
    (d.bloques || []).forEach(b => (b.filas || []).forEach(r => {
      const t = m(r.h); if (t === null || !r.q) return;
      const k = pasoClave_(r.q), x = ((pasos[clave] || {})[hoy] || {})[k]; if (x && x.hecho) return;
      if (t - min > 0 && t - min <= 30 && quien()) encolarAviso_(ss, personasGira_(ss, fc), 'gira', 'En ' + (t - min) + ' min: ' + r.q, [fc.artista, fc.venue].filter(Boolean).join(' · ') + ' · ' + r.h, '/#hoy', 'antes-' + clave + '-' + hoy + '-' + k);
      if (min - t >= 30 && min - t <= 120 && quien()) encolarAviso_(ss, asignados_(fc.d, fc.i), 'gira', '¿Ya se hizo? ' + r.q, 'Era a las ' + r.h + '. Si ya está, tildalo en Hoy; si cambió, cambiá el horario.', '/#hoy', 'tarde-' + clave + '-' + hoy + '-' + k);
    }));
  }));
}

/* ---------- Integrantes de la banda ---------- */
function puedeBanda_(ss, yo, artista) {
  if (yo.esTano) return true;
  const nom = yo.nombre.toLowerCase(), art = String(artista || '').toLowerCase();
  return ['Shows', GIRA.hoja].some(nm => { const d = nm === 'Shows' ? datosBase_() : datosHoja_(ss, nm); if (!d) return false; const c = d.enc.indexOf('Artista');
    return d.disp.some((r, i) => String(r[c] || '').trim().toLowerCase() === art && asignados_(d, i).indexOf(nom) >= 0); });
}
/** op bandaLink: {artista, nombre} → link personal de solo lectura para un integrante. renovar: link nuevo (el viejo deja de andar). */
function bandaLinkApp_(yo, req) {
  const ss = base_(), art = String(req.artista || '').trim(), nombre = String(req.nombre || '').trim().replace(/\s+/g, ' ');
  if (!art || !nombre) return { ok: false, msg: 'Falta el artista o el nombre' };
  if (!puedeBanda_(ss, yo, art)) return { ok: false, msg: 'Los links de la banda los arman Tano o quien tiene shows de ' + art };
  if (equipo_(ss).some(p => p.nombre.toLowerCase() === nombre.toLowerCase())) return { ok: false, msg: nombre + ' ya es del equipo: usa su link de siempre' };
  const pr = propsP_(), kb = 'bandaTok_' + art.toLowerCase() + '|' + nombre.toLowerCase();
  let t = pr.getProperty(kb);
  if (t && req.renovar) { pr.deleteProperty('tok_' + t); t = ''; }
  if (!t) { t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 32); pr.setProperty('tok_' + t, JSON.stringify({ nombre: nombre, mail: '', banda: art })); pr.setProperty(kb, t); }
  const h = hojaOculta_(ss, BANDA.hoja, BANDA.enc, true), v = h.getLastRow() > 1 ? h.getRange(2, 1, h.getLastRow() - 1, 2).getDisplayValues() : [];
  const j = v.findIndex(r => r[0].toLowerCase() === nombre.toLowerCase() && r[1].toLowerCase() === art.toLowerCase());
  h.getRange(j >= 0 ? j + 2 : h.getLastRow() + 1, 1, 1, BANDA.enc.length).setValues([[textoCelda_(nombre), art, Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd'), yo.nombre, 'Sí']]);
  return { ok: true, url: APP.url + '#k=' + t, nombre: nombre, artista: art };
}
function bandaListaApp_(yo, artista) {
  const ss = base_(); if (!puedeBanda_(ss, yo, artista)) return { ok: false, msg: 'Sin acceso' };
  return { ok: true, nombres: bandaDe_(ss, artista) };
}
/** op bandaBaja: el link deja de andar. */
function bandaBajaApp_(yo, req) {
  const ss = base_(), art = String(req.artista || '').trim(), nombre = String(req.nombre || '').trim();
  if (!puedeBanda_(ss, yo, art)) return { ok: false, msg: 'Sin acceso' };
  const pr = propsP_(), kb = 'bandaTok_' + art.toLowerCase() + '|' + nombre.toLowerCase(), t = pr.getProperty(kb);
  if (t) { pr.deleteProperty('tok_' + t); pr.deleteProperty(kb); }
  const h = hojaOculta_(ss, BANDA.hoja, BANDA.enc, false);
  if (h && h.getLastRow() > 1) h.getRange(2, 1, h.getLastRow() - 1, 2).getDisplayValues().forEach((r, k) => { if (r[0].toLowerCase() === nombre.toLowerCase() && r[1].toLowerCase() === art.toLowerCase()) h.getRange(k + 2, 5).setValue('No'); });
  return { ok: true };
}

/** Lo que baja para un integrante de banda: solo su artista, sin plata, staff, contactos ni pendientes. */
function datosBandaApp_(yo) {
  const ss = base_(), art = String(yo.banda || '').toLowerCase(), dS = datosBase_(), dG = datosHoja_(ss, GIRA.hoja);
  const hoy = soloDia_(new Date()), desde = new Date(hoy.getTime() - APP.diasAtras * 86400000), fechas = [], giras = {};
  const tomar = (d, i, esGira) => {
    const g = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
    if (g('Artista').toLowerCase() !== art) return;
    const id = idFila_(d, i);
    if (esGira && !id) { const gid = giraFila_(d, i); giras[gid] = { gid: gid, nombre: g('Evento / Venue'), artista: g('Artista'), fechas: g('Fecha'), hdr: '', resp: '', resp3: [] }; return; }
    if (!id || STF.cerrados.indexOf(g('Estado')) >= 0) return;
    const f = d.vals[i][d.enc.indexOf('Fecha')]; if (f instanceof Date && f < desde) return;
    fechas.push({ id: id, gira: esGira ? giraFila_(d, i) : '', fecha: f instanceof Date ? Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd') : '', fechaTxt: g('Fecha'), artista: g('Artista'), venue: g('Evento / Venue'), ciudad: g('Ciudad'),
      formato: g('Formato'), estado: g('Estado'), resp: [], respP: '', resp3: [], falta: '', pct: '', notas: '', reqs: [], hdr: '', hdrId: '', staffUrl: '', contactos: [], clave: '', staff: [],
      tipo: esGira ? 'Gira' : 'Management', lug: claveLugar_(g('Evento / Venue'), g('Ciudad')), equipo: [], cat: g('Artista') });
  };
  dS.vals.forEach((_, i) => tomar(dS, i, false));
  if (dG) dG.vals.forEach((_, i) => tomar(dG, i, true));
  fechas.sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : 1);
  const claves = [...new Set(fechas.map(f => f.gira || f.id))];
  let setlists = {}; try { setlists = setlistsApp_(ss, fechas); } catch (e) {}
  return { yo: { nombre: yo.nombre, esTano: false, banda: yo.banda, conta: false }, fechas: fechas, giras: giras, hojas: {}, hdrs: hdrsApp_(ss, fechas, giras), pendCfg: [], pend: {},
    lugares: lugaresApp_(ss, fechas), staffDir: [], gastos: [], adj: {}, alim: {}, fin: { shows: [] }, posteos: [], invitados: {}, setlists: setlists, liq: {}, conv: [],
    equipo: [], tano: '', puestos: STF.puestos, conf: STF.conf, roles: CONT.roles, pasos: pasosApp_(ss, claves), ts: new Date().toISOString() };
}
