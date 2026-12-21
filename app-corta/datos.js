/* Fase 2, paso 3 del plan de velocidad (docs/plan-velocidad-lectura-directa.md): datosApp_ (base-operativa/Api.js)
 * portado al Worker de Cloudflare, parte por parte. Cada parte tiene su prueba de igualdad contra el simulador
 * (pruebas/worker/prueba-datos.mjs): misma Base → mismo resultado que Apps Script. Todavía no lo usa la app.
 *
 * Hecho:
 *  1. Lo crudo (= crudoApp_ sin la caché): Shows y Giras como datosBase_ / datosHoja_ ({enc, vals, disp, urls}),
 *     Contactos como datosContactos_ ({enc, filas}), road managers de Listas (= roadManagers_) y 3° responsables
 *     de "Reemplazos (app)" (= terceros_). Todo en 3 pedidos a Google en paralelo + 2 de links.
 *  2. Quién ve qué: asignados (= asignados_ de Personas.js) y ve() (el filtro de tomar en datosApp_ y de datosBandaApp_).
 *
 * Copiado tal cual, sin "mejorarlo": si hay que cambiar una regla de permisos, se cambia en los dos lados y en la prueba.
 * Solo lee (la cuenta de servicio es Lector).
 */
import { leerRangos, leerLinks, fechaDeSerie } from './google.js';

export const BASE_ID = '1kEZ2IO61ljtJ34__TAKR_JjSkwEUI786BZVjuj7VjYQ';
export const TZ = 'America/Argentina/Buenos_Aires';
export const FILA_ENC = 3; // CFG.filaEncabezados: Shows, Giras y Contactos tienen los encabezados en la fila 3
export const HOJAS = { shows: 'Shows', giras: 'Giras', contactos: 'Contactos', listas: 'Listas', reemplazos: 'Reemplazos (app)', equipo: 'Equipo', misShowsTano: 'Mis shows (Tano)' };
export const OWNER = 'ignacio@cortaproducciones.ar'; // Permisos.js: la cuenta de Tano (liquidacionVisible_ y tanoP_ usan esta, no OWNERS)
const LINKS = ['Hoja de ruta', 'Staff y seguro', 'Contabilidad']; // PERS.links + Contabilidad, como urlsFilas_
const COL_GIRA = 'Gira'; // GIRA.colGira
const ROLES = ['Venue / Programación', 'Producción', 'Técnica', 'Promotor / Organizador', 'Ventas / Ticketing', 'Prensa', 'Seguridad', 'Otro']; // CONT.roles

const comillas = nombre => "'" + nombre.replace(/'/g, "''") + "'";
/** 0 → A, 25 → Z, 26 → AA */
export function letra(n) { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }

/* ---------- Fechas ----------
 * getValues de Apps Script devuelve Date para las celdas con formato de fecha u hora. La API de Sheets devuelve el
 * número de serie sin decir si era fecha: se reconoce por cómo se ve (20/12/2026, 20-12, 18:30, 20 de dic 2026).
 * Un monto o un número nunca se ve así. /api/diag cuenta las celdas de "Fecha" que quedaron como número (deberían ser 0). */
const PARECE_FECHA = /\d[\/-]\d|\d:\d\d|\d{1,2} (de )?[a-záéíóú]{3,}\.?( de)? \d{2,4}/i;
export function valorCrudo(v, disp) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'number' && PARECE_FECHA.test(String(disp || ''))) return fechaDeSerie(v, TZ);
  return v;
}

/* ---------- 1. Lo crudo ---------- */

/** Una pestaña con encabezados en la fila 3, leída desde A1 ({vals, disp} de leerRangos), como datosHoja_:
 *  {enc, vals, disp, urls}. Los links se completan después (completarLinks), con un pedido aparte. */
export function tablaDeHoja(r) {
  const ancho = Math.max(0, ...r.vals.map(x => x.length), ...r.disp.map(x => x.length)); // = getLastColumn
  const alto = Math.max(r.vals.length, r.disp.length); // = getLastRow
  const d = (i, j) => { const x = (r.disp[i] || [])[j]; return x === undefined || x === null ? '' : String(x); };
  const enc = Array.from({ length: ancho }, (_, j) => d(FILA_ENC - 1, j).trim());
  const n = Math.max(0, alto - FILA_ENC), vals = [], disp = [];
  for (let i = FILA_ENC; i < FILA_ENC + n; i++) {
    disp.push(enc.map((_, j) => d(i, j)));
    vals.push(enc.map((_, j) => valorCrudo((r.vals[i] || [])[j], d(i, j))));
  }
  return { enc, vals, disp, urls: Array.from({ length: n }, () => ({})) };
}

/** Qué columnas de links hay que pedir (como urlsFilas_: de la primera a la última columna de links). */
export function rangoLinks(t, hoja) {
  const nombres = LINKS.filter(nm => t.enc.indexOf(nm) >= 0);
  if (!t.vals.length || !nombres.length) return null;
  const cols = nombres.map(nm => t.enc.indexOf(nm)), c0 = Math.min(...cols), c1 = Math.max(...cols);
  return { nombres, cols, c0, rango: comillas(hoja) + '!' + letra(c0) + (FILA_ENC + 1) + ':' + letra(c1) + (FILA_ENC + t.vals.length) };
}

/** urls[i] = {'Hoja de ruta': url, 'Staff y seguro': url, 'Contabilidad': url} (solo las columnas que existen; '' si no hay). */
export function completarLinks(t, rl, matriz) {
  if (!rl) return t;
  t.urls = t.vals.map((_, i) => { const o = {}; rl.nombres.forEach((nm, k) => { o[nm] = ((matriz[i] || [])[rl.cols[k] - rl.c0]) || ''; }); return o; });
  return t;
}

/** Contactos como datosContactos_: {enc, filas: [{fila, <encabezado>: texto}]}, solo filas con ID o Nombre. */
export function contactosDeHoja(r) {
  const t = tablaDeHoja({ vals: [], disp: r.disp });
  const filas = [];
  t.disp.forEach((x, k) => {
    const o = { fila: FILA_ENC + 1 + k };
    t.enc.forEach((nm, j) => { o[nm] = String(x[j] || '').trim(); });
    if (o.ID || o.Nombre) filas.push(o);
  });
  return { enc: t.enc, filas };
}

/** Road managers de Listas, como roadManagers_: {'la grecia': {art: 'La Grecia', rm: 'Jose'}} (columna C, si su título es "Road manager"). */
export function roadManagersDe(disp) {
  const out = {};
  if (String((disp[0] || [])[2] || '') !== 'Road manager') return out;
  disp.slice(1).forEach(r => { const a = String(r[0] || '').trim(), p = String(r[2] || '').trim(); if (a && p) out[a.toLowerCase()] = { art: a, rm: p }; });
  return out;
}

/** 3° responsables de "Reemplazos (app)", como terceros_: {ID de show o de gira: nombre}. disp desde la fila 2. */
export function tercerosDe(disp) {
  const out = {};
  (disp || []).forEach(r => { const id = String(r[0] || '').trim(), x = String(r[1] || '').trim(); if (id && x) out[id] = x; });
  return out;
}

/** Contactos por ID de show o gira, ordenados por rol (= porId_ de Contactos.js). */
export function porId(dc) {
  const m = {}, orden = r => { const k = ROLES.indexOf(r); return k < 0 ? 99 : k; };
  (dc ? dc.filas : []).forEach(o => { if (!o.ID) return; (m[o.ID] = m[o.ID] || []).push(o); });
  Object.keys(m).forEach(k => m[k].sort((a, b) => orden(a.Rol) - orden(b.Rol)));
  return m;
}

/** Lee la Base y devuelve {dS, dG, dc, rms, terceros}: lo mismo que crudoApp_ + roadManagers_ + terceros_ en Apps Script.
 *  f (fetch) se reemplaza en las pruebas por Google simulado. */
export async function leerCrudo(env, f = fetch, id = BASE_ID) {
  const R = { S: comillas(HOJAS.shows) + '!A1:ZZ', G: comillas(HOJAS.giras) + '!A1:ZZ', C: comillas(HOJAS.contactos) + '!A1:ZZ', L: comillas(HOJAS.listas) + '!A1:C', E: comillas(HOJAS.equipo) + '!A2:C' };
  const rr = comillas(HOJAS.reemplazos) + '!A2:B', rt = comillas(HOJAS.misShowsTano) + '!A1';
  const siExiste = p => p.catch(e => { if (/Sheets 400/.test(e.message)) return null; throw e; }); // pestaña que puede no existir
  const [r, re, mt] = await Promise.all([
    leerRangos(env, id, Object.values(R), f),
    siExiste(leerRangos(env, id, [rr], f)), // se crea recién con el primer reemplazo
    siExiste(leerRangos(env, id, [rt], f))
  ]);
  const dS = tablaDeHoja(r[R.S]), dG = tablaDeHoja(r[R.G]);
  const lS = rangoLinks(dS, HOJAS.shows), lG = rangoLinks(dG, HOJAS.giras);
  const [mS, mG] = await Promise.all([lS ? leerLinks(env, id, lS.rango, f) : [], lG ? leerLinks(env, id, lG.rango, f) : []]);
  completarLinks(dS, lS, mS); completarLinks(dG, lG, mG);
  return { dS, dG, dc: contactosDeHoja(r[R.C]), rms: roadManagersDe(r[R.L].disp), terceros: tercerosDe(re ? re[rr].disp : []), tano: tanoDe(r[R.E].disp, !!mt) };
}

/** Nombre de Tano, como tanoP_ (Giras.js): su fila de Equipo (por mail) si existe la pestaña "Mis shows (Tano)"; si no, "Tano". */
export function tanoDe(equipoDisp, hayMisShowsTano) {
  if (!hayMisShowsTano) return 'Tano';
  const t = (equipoDisp || []).find(r => String(r[2] || '').trim().toLowerCase() === OWNER);
  return t ? String(t[0] || '').trim() : 'Tano';
}

/* ---------- 2. Quién ve qué ---------- */

const celda = (d, i, nm) => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
export const idFila = (d, i) => String(d.disp[i][d.enc.indexOf('ID')] || '').trim(); // idFila_
export const giraFila = (d, i) => celda(d, i, COL_GIRA); // giraFila_
export function rmDe(cr, artista) { const x = cr.rms[String(artista || '').trim().toLowerCase()]; return x ? x.rm : ''; } // rmDe_

/** 3° responsable de una fila (show o gira), = terceroFila_ de Responsables.js. */
export function terceroFila(cr, d, i) {
  const id = celda(d, i, 'ID'), gid = celda(d, i, COL_GIRA);
  return cr.terceros[id] || (gid ? cr.terceros[gid] : '') || '';
}

/** Nombres (en minúscula) que ven y editan la fila, = asignados_ de Personas.js:
 *  Responsable, 2° responsable, road manager del artista (Listas) y 3° responsable (reemplazo). */
export function asignados(cr, d, i) {
  const out = ['Responsable', '2° responsable'].map(nm => String(d.disp[i][d.enc.indexOf(nm)] || '').trim().toLowerCase()).filter(Boolean);
  const cA = d.enc.indexOf('Artista');
  if (cA >= 0) { const rm = rmDe(cr, d.disp[i][cA]).toLowerCase(); if (rm && out.indexOf(rm) < 0) out.push(rm); }
  const t3 = terceroFila(cr, d, i).toLowerCase(); if (t3 && out.indexOf(t3) < 0) out.push(t3);
  return out;
}

/** ¿yo ve esta fila (show o fila de gira)? Tano ve todo; el equipo, lo que tiene asignado; un integrante de banda,
 *  solo las filas de su artista (datosBandaApp_). Las demás condiciones (estado cerrado, fecha pasada) son del paso 3.3. */
export function ve(cr, d, i, yo) {
  if (yo.banda) return celda(d, i, 'Artista').toLowerCase() === String(yo.banda || '').toLowerCase();
  return !!yo.esTano || asignados(cr, d, i).indexOf(String(yo.nombre).toLowerCase()) >= 0;
}

/* ---------- 3. Cada fecha (tomar de datosApp_, y el de datosBandaApp_) ----------
 * Todo lo de cada fecha menos lo que viene de otros archivos (parte 4): staff queda [] y hojas {}. */
const DIAS_ATRAS = 2; // APP.diasAtras: se ven las fechas de hasta 2 días atrás
const CERRADOS = ['Realizado', 'Cerrado', 'Cancelado']; // STF.cerrados
const REQUISITOS = ['Rider', 'Backline', 'Logos / gráfica', 'Staff sonidista', 'Staff monitorista', 'Staff luces', 'Staff stage', 'Fotógrafo', 'Seguros AP', 'Invitados', 'Hospitality']; // Recordatorios.js
const REQ_GIRA = ['Rider', 'Backline', 'Logos / gráfica', 'Staff sonidista', 'Staff monitorista', 'Staff luces', 'Staff stage', 'Fotógrafo', 'Seguros AP', 'Invitados', 'Comidas', 'Pasajes']; // GIRA.req
const ETIQ_REQ = { 'Logos / gráfica': 'Flyer/logos enviados', 'Staff sonidista': 'Sonidista', 'Staff monitorista': 'Monitorista', 'Staff luces': 'Luces', 'Staff stage': 'Stage', 'Seguros AP': 'Seguros' };
const nombreDetalle = r => 'Detalle ' + (ETIQ_REQ[r] || r); // nombreDetalle_ (Detalles.js)
export const fidDe = url => { const m = /\/d\/([a-zA-Z0-9_-]+)/.exec(url || ''); return m ? m[1] : null; }; // fidDe_
export const numId = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0; // numId_
export function claveLugar(venue, ciudad) { // claveLugar_ (Lugares.js)
  const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const v = n(venue), c = n(ciudad);
  return !v || v === 'aconfirmar' ? '' : v + '|' + (c === 'aconfirmar' ? '' : c);
}

/** Fecha en la zona de la Base: 'yyyy-MM-dd' (Utilities.formatDate con APP.tz). */
export function diaTxt(d, tz = TZ) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).map(x => [x.type, x.value]));
  return p.year + '-' + p.month + '-' + p.day;
}
/** Desde cuándo se muestran las fechas: hoy a las 0 h en la zona de la Base, menos DIAS_ATRAS (soloDia_ + APP.diasAtras).
 *  El Worker corre en UTC: por eso el "hoy" se arma en la zona de la Base. */
export function desdeDe(ahora = Date.now()) {
  const [y, m, d] = diaTxt(new Date(ahora)).split('-').map(Number);
  return new Date(fechaDeSerie(Date.UTC(y, m - 1, d) / 86400000 + 25569, TZ).getTime() - DIAS_ATRAS * 86400000);
}

/** Liquidación visible para quien no es Tano (= liquidacionVisible_ de Personas.js). */
export function liquidacionVisible(cr, d, i, yo, tanoNom) {
  if (yo.mail === OWNER) return true;
  if (d.enc.indexOf('Artista') >= 0 && rmDe(cr, d.disp[i][d.enc.indexOf('Artista')])) return false; // artista con road manager: liquidación solo Tano
  const tipo = String(d.disp[i][d.enc.indexOf('Tipo')] || '').trim();
  const resp = String(d.disp[i][d.enc.indexOf('Responsable')] || '').trim().toLowerCase();
  return ['Producción', 'Booking'].indexOf(tipo) >= 0 && !!resp && resp !== tanoNom;
}

/** {fechas, giras, tano} como los arma datosApp_ (o datosBandaApp_ si yo es de una banda), sin staff ni hojas de ruta. */
export function fechasDe(cr, yo, ahora = Date.now()) {
  if (yo.banda) return fechasBanda(cr, yo, ahora);
  const nom = String(yo.nombre).toLowerCase(), desde = desdeDe(ahora);
  const cont = porId(cr.dc), fechas = [], giras = {}, tano = yo.esTano ? yo.nombre : cr.tano;
  const tomar = (d, i, esGira) => {
    const g = nm => celda(d, i, nm);
    const v = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : d.vals[i][c]; };
    const id = idFila(d, i);
    if (esGira && !id) { // fila de gira
      const gid = giraFila(d, i);
      if (yo.esTano || asignados(cr, d, i).indexOf(nom) >= 0) giras[gid] = { gid: gid, nombre: g('Evento / Venue'), artista: g('Artista'), fechas: g('Fecha'), hdr: d.urls[i]['Hoja de ruta'] || '', resp: g('Responsable'), resp3: [g('Responsable'), g('2° responsable'), terceroFila(cr, d, i)] };
      return;
    }
    if (!id) return;
    if (!yo.esTano && asignados(cr, d, i).indexOf(nom) < 0) return;
    if (CERRADOS.indexOf(g('Estado')) >= 0) return;
    const f = v('Fecha'); if (f instanceof Date && f < desde) return;
    const reqs = (esGira ? REQ_GIRA : REQUISITOS).map(r => ({ r: ETIQ_REQ[r] || r, v: g(r), d: g(nombreDetalle(r)) }));
    const gid = esGira ? giraFila(d, i) : '';
    const hdr = d.urls[i]['Hoja de ruta'] || '', hdrId = fidDe(hdr);
    const t3 = terceroFila(cr, d, i);
    const o = {
      id: id, gira: gid, fecha: f instanceof Date ? diaTxt(f) : '', fechaTxt: g('Fecha'),
      artista: g('Artista'), venue: g('Evento / Venue'), ciudad: g('Ciudad'), formato: g('Formato'), estado: g('Estado'),
      resp: [g('Responsable'), g('2° responsable'), t3].filter(Boolean), respP: g('Responsable'), resp3: [g('Responsable'), g('2° responsable'), t3], falta: g('Falta'), pct: g('% listo'), notas: g('Notas'),
      reqs: reqs, hdr: hdr, hdrId: hdrId || '', staffUrl: d.urls[i]['Staff y seguro'] || '',
      contactos: (cont[id] || []).concat(gid ? (cont[gid] || []) : []).map(c => ({ id: c.ID, k: c.Clave || '', rol: c.Rol, nombre: c.Nombre, empresa: c.Empresa, tel: c['Teléfono'], mail: c.Mail, notas: c.Notas })),
      clave: g('Contacto clave'),
      staff: [] // parte 4: planillas de staff
    };
    o.tipo = esGira ? 'Gira' : g('Tipo');
    o.lug = claveLugar(o.venue, o.ciudad);
    o.equipo = o.resp.concat(rmDe(cr, o.artista), tano).filter((x, k, a) => x && a.findIndex(y => y.toLowerCase() === x.toLowerCase()) === k);
    o.cat = ['Producción', 'Booking'].indexOf(o.tipo) >= 0 ? 'Corta Producciones' : (g('Artista') || 'Sin artista');
    if (yo.esTano) { o.arreglo = g('Arreglo') || ''; o.pago = g('Estado de pago'); o.conta = d.urls[i]['Contabilidad'] || ''; }
    else if (liquidacionVisible(cr, d, i, yo, tano.toLowerCase())) o.conta = d.urls[i]['Contabilidad'] || '';
    fechas.push(o);
  };
  cr.dS.vals.forEach((_, i) => tomar(cr.dS, i, false));
  if (cr.dG) cr.dG.vals.forEach((_, i) => tomar(cr.dG, i, true));
  fechas.sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : (a.fecha || '9999') > (b.fecha || '9999') ? 1 : numId(a.id) - numId(b.id));
  return { fechas, giras, tano };
}

/** Integrante de banda (= el armado de datosBandaApp_, GiraDia.js): solo su artista, sin plata, staff, contactos ni responsables. */
function fechasBanda(cr, yo, ahora) {
  const art = String(yo.banda || '').toLowerCase(), desde = desdeDe(ahora), fechas = [], giras = {};
  const tomar = (d, i, esGira) => {
    const g = nm => celda(d, i, nm);
    if (g('Artista').toLowerCase() !== art) return;
    const id = idFila(d, i);
    if (esGira && !id) { const gid = giraFila(d, i); giras[gid] = { gid: gid, nombre: g('Evento / Venue'), artista: g('Artista'), fechas: g('Fecha'), hdr: '', resp: '', resp3: [] }; return; }
    if (!id || CERRADOS.indexOf(g('Estado')) >= 0) return;
    const f = d.vals[i][d.enc.indexOf('Fecha')]; if (f instanceof Date && f < desde) return;
    fechas.push({ id: id, gira: esGira ? giraFila(d, i) : '', fecha: f instanceof Date ? diaTxt(f) : '', fechaTxt: g('Fecha'), artista: g('Artista'), venue: g('Evento / Venue'), ciudad: g('Ciudad'),
      formato: g('Formato'), estado: g('Estado'), resp: [], respP: '', resp3: [], falta: '', pct: '', notas: '', reqs: [], hdr: '', hdrId: '', staffUrl: '', contactos: [], clave: '', staff: [],
      tipo: esGira ? 'Gira' : 'Management', lug: claveLugar(g('Evento / Venue'), g('Ciudad')), equipo: [], cat: g('Artista') });
  };
  cr.dS.vals.forEach((_, i) => tomar(cr.dS, i, false));
  if (cr.dG) cr.dG.vals.forEach((_, i) => tomar(cr.dG, i, true));
  fechas.sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : 1); // mismo criterio que Apps Script (sin desempate por ID)
  return { fechas, giras, tano: '' };
}
