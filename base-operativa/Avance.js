/**
 * Link de avance para el venue: https://app.cortaproducciones.ar/avance/<clave>
 *  - Página de solo lectura para el lugar o el promotor: fecha, horarios del día del show (hoja de ruta de la app),
 *    qué está listo y qué falta (rider, backline, hospitality…), cuántas comidas y quién es el contacto de producción.
 *  - Nada de plata, DNI, notas internas ni teléfonos del staff. Solo el teléfono del responsable, si está en Equipo.
 *  - La genera Tano o quien tiene el show (op 'avanceLink'); se puede renovar (el link viejo deja de andar).
 *  - El Worker la arma en HTML con lo que devuelve doGet ?avance=<clave> (caché de 5 minutos).
 */
const AV = { pre: 'av_', de: 'avDe_', reqs: ['Rider', 'Backline', 'Hospitality', 'Comidas', 'Invitados', 'Flyer/logos enviados'] };

function avanceLinkApp_(yo, id, renovar) {
  const ss = base_(), s = showApp_(ss, String(id || ''), yo);
  if (!s) return { ok: false, msg: 'No encuentro el show ' + id };
  if (!s.puede) return { ok: false, msg: 'No tenés asignado ' + id };
  const pr = propsP_(); let t = pr.getProperty(AV.de + id);
  if (t && renovar) { pr.deleteProperty(AV.pre + t); t = ''; }
  if (!t) { t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 32); pr.setProperty(AV.pre + t, id); pr.setProperty(AV.de + id, t); }
  return { ok: true, url: APP.url + 'avance/' + t };
}

/** Datos públicos del avance; null si la clave no existe. */
function avanceDatos_(clave) {
  if (!/^[a-f0-9]{24,64}$/i.test(String(clave || ''))) return null;
  const id = propsP_().getProperty(AV.pre + clave); if (!id) return null;
  const ss = base_(), s = showApp_(ss, id, { esTano: true, nombre: '' }); if (!s) return null;
  const disp = s.sh.getRange(s.fila, 1, 1, s.enc.length).getDisplayValues()[0], vals = s.sh.getRange(s.fila, 1, 1, s.enc.length).getValues()[0];
  const g = nm => { const c = s.enc.indexOf(nm); return c < 0 ? '' : String(disp[c] || '').trim(); };
  const f = vals[s.enc.indexOf('Fecha')], iso = f instanceof Date ? Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd') : '';
  const gira = s.sh.getName() === GIRA.hoja || s.sh.getName() === GIRA.hojaTerm ? (() => { try { return giraFila_({ enc: s.enc, disp: [disp] }, 0); } catch (e) { return ''; } })() : '';
  // horarios del día del show (hoja de ruta de la app)
  let dia = null; const hdr = leerHdr_(ss)[gira || id] || {};
  Object.keys(hdr).forEach(p => { const d = hdr[p].d; if (p !== 'general' && d && d.fecha === iso) dia = d; });
  const horarios = dia ? (dia.bloques || []).flatMap(b => (b.filas || []).filter(r => r.h).map(r => ({ h: r.h, fin: r.fin || '', q: r.q || '' }))) : [];
  // requisitos: solo estado (sin notas internas)
  const reqs = AV.reqs.map(r => { const col = REQUISITOS.concat(GIRA.req).find(x => (ETIQ_REQ[x] || x) === r); const v = col ? g(col) : ''; return v ? { r: r, v: REQ_OK_.indexOf(v) >= 0 ? (v === 'N/A' ? 'No aplica' : 'Listo') : 'Pendiente' } : null; }).filter(Boolean);
  // comidas (solo cantidades)
  let comidas = null;
  try { const fid = idDeLink_(s.sh.getRange(s.fila, s.enc.indexOf('Staff y seguro') + 1)); if (fid) { const vistos = {}; const gente = staffApp_(fid).filter(x => x.nombre && ['No', 'No va'].indexOf(x.conf) < 0 && !vistos[x.nombre.toLowerCase()] && (vistos[x.nombre.toLowerCase()] = 1));
    const c = cuentaHosp_(gente, alimApp_(ss)); comidas = { total: c.total, comunes: c.comunes, grupos: c.grupos.filter(x => x.n).map(x => ({ t: x.titulo, n: x.n, detalle: x.detalle })), sinCargar: c.sinCargar.length }; } } catch (e) { console.error('avance comidas ' + id + ': ' + e); }
  const resp = g('Responsable'), eq = resp ? (equipoTel_(ss)[resp.toLowerCase()] || '') : '';
  return { id: id, artista: g('Artista'), venue: g('Evento / Venue'), ciudad: g('Ciudad'), fecha: iso, fechaTxt: g('Fecha'), estado: g('Estado'), formato: g('Formato'),
    dir: dia ? dia.dir || '' : '', acceso: dia ? dia.acceso || '' : '', horarios: horarios, reqs: reqs, comidas: comidas, contacto: resp ? { nombre: resp, tel: eq } : null,
    act: Utilities.formatDate(new Date(), APP.tz, 'dd/MM HH:mm') };
}

/** Teléfonos del equipo (pestaña Equipo, columna Teléfono si existe). */
function equipoTel_(ss) {
  const h = ss.getSheetByName('Equipo'), out = {}; if (!h || h.getLastRow() < 2) return out;
  const enc = h.getRange(1, 1, 1, h.getLastColumn()).getDisplayValues()[0].map(x => x.trim().toLowerCase()), cT = enc.findIndex(x => /tel[eé]fono|celular|whatsapp/.test(x));
  if (cT < 0) return out;
  h.getRange(2, 1, h.getLastRow() - 1, h.getLastColumn()).getDisplayValues().forEach(r => { if (r[0].trim()) out[r[0].trim().toLowerCase()] = r[cT].trim(); });
  return out;
}
const REQ_OK_ = ['Sí', 'Resuelto', 'N/A'];
