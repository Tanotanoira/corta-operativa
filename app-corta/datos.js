/* Fase 2, paso 3 del plan de velocidad (docs/plan-velocidad-lectura-directa.md): datosApp_ (base-operativa/Api.js)
 * portado al Worker de Cloudflare, parte por parte. Cada parte tiene su prueba de igualdad contra el simulador
 * (pruebas/worker/prueba-datos.mjs): misma Base → mismo resultado que Apps Script. La app lo usa solo si Tano lo activa.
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
import { conCopia, claveBase, claveArchivos, VIEJA_SEG } from './copia.js';
import { leerRangos, leerLinksVarios, leerTitulos, fechaDeSerie } from './google.js';
import { SCRIPT } from './identidad.js';

export const BASE_ID = '1kEZ2IO61ljtJ34__TAKR_JjSkwEUI786BZVjuj7VjYQ';
export const TZ = 'America/Argentina/Buenos_Aires';
export const FILA_ENC = 3; // CFG.filaEncabezados: Shows, Giras y Contactos tienen los encabezados en la fila 3
export const HOJAS = { shows: 'Shows', giras: 'Giras', contactos: 'Contactos', listas: 'Listas', reemplazos: 'Reemplazos (app)', accesos: 'Accesos (app)', equipo: 'Equipo', misShowsTano: 'Mis shows (Tano)' };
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

/** Accesos extra de "Accesos (app)", como accesos_ (Accesos.js): {ID de show o de gira: [nombres]}. */
export function accesosDe(disp) {
  const out = {};
  (disp || []).forEach(r => { const id = String(r[0] || '').trim(), x = String(r[1] || '').trim(); if (id && x) (out[id] = out[id] || []).push(x); });
  return out;
}

/** Contactos por ID de show o gira, ordenados por rol (= porId_ de Contactos.js). */
export function porId(dc) {
  const m = {}, orden = r => { const k = ROLES.indexOf(r); return k < 0 ? 99 : k; };
  (dc ? dc.filas : []).forEach(o => { if (!o.ID) return; (m[o.ID] = m[o.ID] || []).push(o); });
  Object.keys(m).forEach(k => m[k].sort((a, b) => orden(a.Rol) - orden(b.Rol)));
  return m;
}

/* Cuota de Google: 60 lecturas por minuto para la cuenta de servicio (cuenta como un solo usuario) y 300 por proyecto.
 * Por eso cada lectura completa de la Base son 2 pedidos de valores (crudo y como se ve, en paralelo) + 1 de links, y la
 * lista de pestañas se guarda 2 minutos en memoria (una pestaña nueva, como "Reemplazos (app)", se ve a más tardar en 2 min). */
const TITULOS_MS = 120000;
let titulosGuardados = null; // { id, lista, vence }
export function olvidarTitulos() { titulosGuardados = null; }
async function titulos(env, f, id) {
  if (titulosGuardados && titulosGuardados.id === id && titulosGuardados.vence > Date.now()) return titulosGuardados.lista;
  const lista = await leerTitulos(env, id, f);
  titulosGuardados = { id, lista, vence: Date.now() + TITULOS_MS };
  return lista;
}

/** Pestañas que se leen enteras desde A1 (encabezados en la fila 1, salvo Shows/Giras/Contactos en la 3). Las que no existen
 *  quedan vacías, como en Apps Script cuando getSheetByName da null. */
const LEER = [HOJAS.shows, HOJAS.giras, HOJAS.contactos, HOJAS.listas, HOJAS.equipo, HOJAS.reemplazos, HOJAS.accesos,
  'Cobros', 'Invitados', 'Setlists', 'Convocatorias', 'Posteos', 'Hojas de ruta (app)', 'Pendientes (app)', 'Lugares (app)',
  'Adjuntos (app)', 'Alimentación', 'Pasos (app)', 'Base de staff'];

/** Lee la Base y devuelve {dS, dG, dc, rms, terceros, tano, hojas}: lo mismo que crudoApp_ + roadManagers_ + terceros_ + tanoP_
 *  en Apps Script, y en hojas las demás pestañas que usa datosApp_ ({vals, disp} desde A1, o null si no existe).
 *  f (fetch) se reemplaza en las pruebas por Google simulado. */
export async function leerCrudo(env, f = fetch, id = BASE_ID, reintento = false) {
  const hay = await titulos(env, f, id);
  const nombres = LEER.filter(n => hay.indexOf(n) >= 0), rangos = nombres.map(n => comillas(n) + '!A1:ZZ');
  let r;
  try { r = await leerRangos(env, id, rangos, f); }
  catch (e) { if (!reintento && /Sheets 400/.test(e.message)) { olvidarTitulos(); return leerCrudo(env, f, id, true); } throw e; } // borraron una pestaña
  const hojas = {}; LEER.forEach(n => { hojas[n] = null; }); nombres.forEach((n, k) => { hojas[n] = r[rangos[k]]; });
  const vacia = { vals: [], disp: [] }, h = n => hojas[n] || vacia;
  const dS = tablaDeHoja(h(HOJAS.shows)), dG = hojas[HOJAS.giras] ? tablaDeHoja(hojas[HOJAS.giras]) : null;
  const lS = rangoLinks(dS, HOJAS.shows), lG = dG && rangoLinks(dG, HOJAS.giras), pedir = [lS, lG].filter(Boolean);
  const ms = await leerLinksVarios(env, id, pedir.map(x => x.rango), f);
  completarLinks(dS, lS, lS ? ms[pedir.indexOf(lS)] : []); if (dG) completarLinks(dG, lG, lG ? ms[pedir.indexOf(lG)] : []);
  return { dS, dG, dc: hojas[HOJAS.contactos] ? contactosDeHoja(hojas[HOJAS.contactos]) : null, rms: roadManagersDe(h(HOJAS.listas).disp),
    terceros: tercerosDe(h(HOJAS.reemplazos).disp.slice(1)), accesos: accesosDe(h(HOJAS.accesos).disp.slice(1)), tano: tanoDe(h(HOJAS.equipo).disp.slice(1), hay.indexOf(HOJAS.misShowsTano) >= 0), hojas };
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
  const out = asignadosSinExtra(cr, d, i);
  accesosFila(cr, d, i).forEach(x => { if (out.indexOf(x.toLowerCase()) < 0) out.push(x.toLowerCase()); });
  return out;
}
/** = accesosFila_: los del show más los de su gira. */
export function accesosFila(cr, d, i) {
  const id = celda(d, i, 'ID'), gid = celda(d, i, COL_GIRA);
  return (cr.accesos[id] || []).concat(gid ? (cr.accesos[gid] || []) : []).filter((x, k, t) => t.findIndex(y => y.toLowerCase() === x.toLowerCase()) === k);
}
function asignadosSinExtra(cr, d, i) {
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
  const nom = String(yo.nombre || '').toLowerCase(); // soloAcceso_: con acceso extra se ve todo menos la plata
  if (accesosFila(cr, d, i).some(x => x.toLowerCase() === nom) && asignadosSinExtra(cr, d, i).indexOf(nom) < 0) return false;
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
    o.acc = accesosFila(cr, d, i);
    o.equipo = o.resp.concat(rmDe(cr, o.artista), tano, o.acc).filter((x, k, a) => x && a.findIndex(y => y.toLowerCase() === x.toLowerCase()) === k);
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

/* ---------- 4a. Lo que vive en otras pestañas de la Base ----------
 * Cada función copia la de Apps Script que dice al lado. Lo que abre OTROS archivos (planillas de staff, hojas de ruta en
 * Docs, gastos de los road managers, finalizados, liquidaciones) es la parte 4b: en datosParciales falta hojas, gastos,
 * fin, liq y yo.conta. */
const PUESTOS = ['Productor de campo', 'Sonidista', 'Monitorista', 'Luces', 'Stage', 'Fotógrafo']; // STF.puestos
const CONF = ['Pendiente', 'Sí', 'No', 'No va']; // STF.conf
const OWNERS = [OWNER, String.fromCharCode(105, 116, 97, 110, 111, 105, 114, 97, 55, 50, 64, 103, 109, 97, 105, 108, 46, 99, 111, 109)]; // Permisos.js (el Gmail de Tano, sin escribirlo: el repo es público)
const ESTADOS_COBRO = ['Sin cobrar', 'Parcial', 'Cobrado']; // CIERRE.estados
const ENC_COBROS = 8; // CIERRE.enc.length
const ALIM_OPC = ['Celíaco', 'Vegetariano', 'Vegano', 'Otro']; // ALIM.opciones
const CONV_ENC = ['ID', 'Nombre', 'Tipo', 'Dónde', 'Fecha del evento', 'Cierre', 'Link', 'Fuente', 'Estado', 'Artistas', 'Notas', 'Encontrado', 'Cuándo', 'Rev', 'Hecho'];
const CONV_CAMPO = { nombre: 'Nombre', tipo: 'Tipo', donde: 'Dónde', fecha: 'Fecha del evento', cierre: 'Cierre', link: 'Link', fuente: 'Fuente', estado: 'Estado', artistas: 'Artistas', notas: 'Notas' };
const POST_DIAS_ATRAS = 7, POST_DIAS_MINI = 45; // POST.diasAtras / POST.diasMini
const PEND_ALIAS = { Logos: 'Flyer/logos enviados' };
const PEND_ITEMS = [ // PEND.items (Pendientes.js), tal cual
  { i: 'Rider', g: 'Técnica', dias: 21 }, { i: 'Backline', g: 'Técnica', dias: 14 },
  { i: 'Sonidista', g: 'Técnica', dias: 14 }, { i: 'Monitorista', g: 'Técnica', dias: 14 }, { i: 'Luces', g: 'Técnica', dias: 14 }, { i: 'Stage', g: 'Técnica', dias: 14 },
  { i: 'Fotógrafo', g: 'Comunicación y logística', dias: 10 }, { i: 'Flyer/logos enviados', g: 'Comunicación y logística', dias: 21 }, { i: 'Anunciado', g: 'Comunicación y logística', dias: 60, extra: true, siempre: true, soloPropios: true, porFecha: true },
  { i: 'Diseñar flyer', g: 'Comunicación y logística', dias: 30, extra: true }, { i: 'Armar ticketera', g: 'Comunicación y logística', dias: 30, extra: true },
  { i: 'Publicar flyer', g: 'Comunicación y logística', dias: 28, extra: true }, { i: 'Pasajes', g: 'Comunicación y logística', dias: 21 },
  { i: 'Definir horarios', g: 'Comunicación y logística', dias: 10, extra: true }, { i: 'Seguros', g: 'Comunicación y logística', dias: 7 },
  { i: 'Hospitality', g: 'Comunicación y logística', dias: 7 }, { i: 'Comidas', g: 'Comunicación y logística', dias: 7 },
  { i: 'Mandar hoja de ruta', g: 'Comunicación y logística', dias: 3, extra: true }, { i: 'Invitados', g: 'Comunicación y logística', dias: 2 },
  { i: 'Condiciones por mail', g: 'Administrativo', dias: 30, extra: true, tano: true }, { i: 'Seña recibida', g: 'Administrativo', dias: 21, extra: true, tano: true },
  { i: 'Cobro del show', g: 'Administrativo', dias: 0, extra: true, tano: true }, { i: 'Pago a banda y staff', g: 'Administrativo', dias: -2, extra: true, tano: true }
];

/** Filas 2.. de una pestaña de cr.hojas con `ancho` columnas (como getRange(2, 1, n, ancho)): {vals, disp}. ancho null = getLastColumn. */
function filasDe(cr, hoja, ancho) {
  const r = cr.hojas[hoja]; if (!r) return null;
  const alto = Math.max(r.vals.length, r.disp.length), ult = Math.max(0, ...r.vals.map(x => x.length), ...r.disp.map(x => x.length));
  const w = ancho == null ? ult : ancho, vals = [], disp = [];
  const d = (i, j) => { const x = (r.disp[i] || [])[j]; return x === undefined || x === null ? '' : String(x); };
  for (let i = 1; i < alto; i++) { disp.push(Array.from({ length: w }, (_, j) => d(i, j))); vals.push(Array.from({ length: w }, (_, j) => valorCrudo((r.vals[i] || [])[j], d(i, j)))); }
  return { vals, disp, enc: Array.from({ length: ult }, (_, j) => d(0, j).trim()), ult };
}
const jsonSeguro = (s, x) => { try { return JSON.parse(s); } catch (e) { return x; } };

export const pendCfg = yo => PEND_ITEMS.filter(x => yo.esTano || !x.tano).map(x => ({ i: x.i, g: x.g, dias: x.dias, extra: !!x.extra, siempre: !!x.siempre, soloPropios: !!x.soloPropios, porFecha: !!x.porFecha })); // pendCfg_

/** staffDir (Personas.js staffBase_ + datosApp_). */
function staffDir(cr) {
  const t = filasDe(cr, 'Base de staff', 8); if (!t) return [];
  return t.vals.filter(r => String(r[0]).trim()).map(r => ({ n: String(r[0]).trim(), rol: String(r[3] || ''), tel: String(r[4] || '') })).sort((a, b) => a.n.localeCompare(b.n, 'es'));
}
/** posteosApp_ + leerPosteos_ (Posteos.js). */
function posteos(cr, ahora) {
  const t = filasDe(cr, 'Posteos', null); if (!t || !t.vals.length) return [];
  const enc = t.enc, out = [];
  t.vals.forEach((v, k) => {
    const g = nm => { const c = enc.indexOf(nm); return c < 0 ? '' : String(t.disp[k][c] || '').trim(); };
    const id = g('ID'); if (!id) return;
    const f = v[enc.indexOf('Fecha')];
    out.push({ id: id, fecha: f instanceof Date ? diaTxt(f) : '', hora: g('Hora'), cuenta: g('Cuenta'), formato: g('Formato'),
      copy: String(v[enc.indexOf('Copy')] || ''), colab: g('Colaboradores'), resp: g('Responsable'), estado: g('Estado') || 'Programado', show: g('Show'),
      imgs: g('Imágenes').split(/\s*\n\s*/).filter(Boolean), material: g('Material'), link: g('Link publicado'), notas: String(v[enc.indexOf('Notas')] || ''),
      quien: g('Cargado por'), rev: Number(g('Rev')) || 0, mini: g('Miniatura'), anuncio: g('Anuncio') === 'Sí' });
  });
  const hoy = diaTxt(new Date(ahora)), desde = diaTxt(new Date(ahora - POST_DIAS_ATRAS * 86400000)), hasta = diaTxt(new Date(ahora + POST_DIAS_MINI * 86400000));
  return out.filter(p => !p.fecha || p.fecha >= desde || (p.estado === 'Programado' && p.fecha < hoy))
    .map(p => { const o = Object.assign({}, p); if (!(o.fecha && o.fecha >= desde && o.fecha <= hasta)) o.mini = ''; return o; })
    .sort((a, b) => ((a.fecha || '9999') + a.hora).localeCompare((b.fecha || '9999') + b.hora));
}
/** plataApp_ + leerPlanes_ + leerCobros_ (Plata.js, Cierre.js): agrega f.plata a las fechas de Tano y a las que tienen liquidación visible. */
const montoPlata = v => { if (typeof v === 'number') return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : ''; const s = String(v == null ? '' : v).replace(/[^\d,.-]/g, ''); if (!s) return ''; const n = Number(s.replace(/\./g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : ''; };
const diaPlata = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
function plata(cr, yo, fechas) {
  const t = filasDe(cr, 'Cobros', null), planes = {}, cob = {};
  if (t && t.vals.length && t.ult > ENC_COBROS) {
    const dia = v => v instanceof Date ? diaTxt(v) : diaPlata(String(v || '').trim());
    t.vals.forEach(r => {
      const id = String(r[0] || '').trim(); if (!id) return;
      const g = nm => { const c = t.enc.indexOf(nm); return c < 0 ? '' : r[c]; };
      const o = { sena: montoPlata(g('Seña')), senaVence: dia(g('Seña vence')), senaCob: dia(g('Seña cobrada')), saldo: montoPlata(g('Saldo')), saldoVence: dia(g('Saldo vence')), saldoCob: dia(g('Saldo cobrado')), moneda: String(g('Moneda') || '').trim() };
      if (Object.keys(o).some(k => o[k] !== '')) planes[id] = o;
    });
  }
  if (t) t.disp.forEach(r0 => { const r = r0.slice(0, ENC_COBROS); while (r.length < ENC_COBROS) r.push(''); if (r[0].trim()) cob[r[0].trim()] = { v: ESTADOS_COBRO.indexOf(r[4].trim()) >= 0 ? r[4].trim() : 'Sin cobrar', notas: r[5] }; });
  fechas.forEach(f => {
    if (!yo.esTano && !f.conta) return;
    const c = cob[f.id] || {};
    f.plata = Object.assign({ sena: '', senaVence: '', senaCob: '', saldo: '', saldoVence: '', saldoCob: '', moneda: '' }, planes[f.id] || {}, { v: c.v || 'Sin cobrar', notas: c.notas || '' });
  });
}
/** invitadosApp_ + leerInvitados_ (Invitados.js). */
function invitados(cr, fechas) {
  const t = filasDe(cr, 'Invitados', null), ver = {}, out = {}; if (!t) return out;
  fechas.forEach(f => { ver[f.id] = true; });
  t.disp.forEach(r => {
    const g = nm => { const c = t.enc.indexOf(nm); return c < 0 ? '' : String(r[c] || '').trim(); };
    if (!g('ID')) return;
    const x = { id: g('ID'), show: g('Show'), lista: g('Lista') || 'Invitados', nombre: g('Nombre'), acomp: Number(g('Acompañantes')) || 0,
      de: g('De parte de'), medio: g('Medio'), estado: g('Estado') || 'Pendiente', notas: g('Notas'), quien: g('Cargado por'), rev: Number(g('Rev')) || 0 };
    if (ver[x.show]) (out[x.show] = out[x.show] || []).push(x);
  });
  return out;
}
/** setlistsApp_ + leerSetlists_ (Setlists.js). */
function setlists(cr, fechas) {
  const t = filasDe(cr, 'Setlists', 7), ver = {}, todo = {}, out = {}; if (!t) return out;
  fechas.forEach(f => { ver[f.id] = true; });
  t.vals.forEach(r => {
    const id = String(r[0] || '').trim(); if (!id) return;
    const s = todo[id] = todo[id] || { rev: String(r[6] || ''), quien: String(r[4] || ''), _o: [] };
    s._o.push({ o: Number(r[1]) || 0, t: String(r[2] || ''), bis: r[3] === true || /^(s[ií]|true|bis)$/i.test(String(r[3])) });
  });
  Object.keys(todo).forEach(id => { const s = todo[id]; if (ver[id]) out[id] = { rev: s.rev, quien: s.quien, canciones: s._o.sort((a, b) => a.o - b.o).map(x => ({ t: x.t, bis: x.bis })).filter(x => x.t.trim()) }; });
  return out;
}
/** convocatoriasApp_ + leerConv_ (Convocatorias.js). Si la pestaña no existe, Apps Script la crea; acá (solo lectura) da []. */
function convocatorias(cr) {
  const t = filasDe(cr, 'Convocatorias', CONV_ENC.length); if (!t) return [];
  const c = nm => CONV_ENC.indexOf(nm);
  return t.disp.map(r => {
    const o = { id: r[c('ID')].trim(), encontrado: r[c('Encontrado')], cuando: Number(r[c('Cuándo')]) || 0, rev: Number(r[c('Rev')]) || 0, hecho: r[c('Hecho')] || '' };
    Object.keys(CONV_CAMPO).forEach(x => { o[x] = r[c(CONV_CAMPO[x])]; });
    return o;
  }).filter(x => x.id);
}
/** hdrsApp_ + leerHdr_ (HojaRuta.js). */
function hdrs(cr, fechas, giras) {
  const t = filasDe(cr, 'Hojas de ruta (app)', 6), ver = {}, out = {}; if (!t) return out;
  fechas.forEach(f => { ver[f.gira || f.id] = 1; }); Object.keys(giras).forEach(g => { ver[g] = 1; });
  const todo = {};
  t.vals.forEach(r => { if (!r[0] || !r[1]) return; (todo[r[0]] = todo[r[0]] || {})[r[1]] = { rev: String(r[2]), d: r[3] ? jsonSeguro(r[3], null) : null, quien: String(r[4] || '') }; });
  Object.keys(todo).forEach(k => { if (!ver[k]) return; out[k] = {}; Object.keys(todo[k]).forEach(p => { const x = todo[k][p]; out[k][p] = { rev: x.rev, d: x.d, quien: x.quien }; }); });
  return out;
}
/** pendApp_ + leerPend_ (Pendientes.js). */
function pend(cr, yo, fechas) {
  const t = filasDe(cr, 'Pendientes (app)', 5), todo = {}, out = {}, ver = pendCfg(yo).map(x => x.i);
  if (t) t.vals.forEach(r => { if (!r[0] || !r[1]) return; (todo[r[0]] = todo[r[0]] || {})[PEND_ALIAS[r[1]] || r[1]] = { d: jsonSeguro(r[2] || '{}', {}) }; });
  fechas.forEach(f => { const x = todo[f.id]; if (!x) return; Object.keys(x).filter(i => ver.indexOf(i) >= 0).forEach(i => { (out[f.id] = out[f.id] || {})[i] = x[i].d; }); });
  return out;
}
/** lugaresApp_ + leerLugares_ (Lugares.js). */
function lugares(cr, fechas) {
  const t = filasDe(cr, 'Lugares (app)', 5), todo = {}, out = {};
  if (t) t.vals.forEach(r => { if (!r[0]) return; todo[r[0]] = { rev: String(r[1]), d: jsonSeguro(r[2], null), quien: String(r[3] || '') }; });
  fechas.forEach(f => { const x = f.lug && todo[f.lug]; if (x && x.d) out[f.lug] = { rev: x.rev, d: x.d, quien: x.quien }; });
  return out;
}
/** adjApp_ + leerAdj_ (Adjuntos.js). */
function adjuntos(cr, fechas) {
  const t = filasDe(cr, 'Adjuntos (app)', 8), ver = {}, out = {}; if (!t) return out;
  fechas.forEach(f => { ver[f.id] = 1; });
  t.disp.forEach(r => {
    if (!(r[0] && r[2]) || !ver[r[0]]) return;
    const s = out[r[0]] = out[r[0]] || {};
    (s[r[1]] = s[r[1]] || []).push({ k: r[2], clase: r[3], n: r[4], u: r[5], quien: r[6] });
  });
  return out;
}
/** alimApp_ (Adjuntos.js). */
function alimentacion(cr) {
  const t = filasDe(cr, 'Alimentación', 3), out = {}; if (!t) return out;
  t.disp.forEach(r => { const nom = r[0].trim(); if (!nom) return; out[nom.toLowerCase()] = { r: ALIM_OPC.indexOf(r[1].trim()) >= 0 ? r[1].trim() : '', d: r[2].trim() }; });
  return out;
}
/** pasosApp_ + leerPasos_ (GiraDia.js). */
function pasos(cr, claves) {
  const t = filasDe(cr, 'Pasos (app)', 7), todo = {}, out = {};
  if (t) t.disp.forEach(r => { if (!r[0] || !r[1] || !r[2]) return; (((todo[r[0]] = todo[r[0]] || {})[r[1]] = todo[r[0]][r[1]] || {})[r[2]] = { hecho: r[3] === 'Sí', quien: r[4], cuando: r[5] }); });
  claves.forEach(c => { if (todo[c]) { out[c] = {}; Object.keys(todo[c]).forEach(f => { out[c][f] = {}; Object.keys(todo[c][f]).forEach(p => { const x = todo[c][f][p]; out[c][f][p] = { hecho: x.hecho, quien: x.quien, cuando: x.cuando }; }); }); } });
  return out;
}
/** Nombres del Equipo sin Tano (equipo_ de Personas.js). */
function equipoNombres(cr) {
  return (h => h ? h.disp.slice(1) : [])(cr.hojas[HOJAS.equipo]).map(r => ({ nombre: String(r[0] || '').trim(), mail: String(r[2] || '').trim().toLowerCase() }))
    .filter(p => p.nombre && p.mail && OWNERS.indexOf(p.mail) < 0).map(p => p.nombre);
}

/** Lo que devuelve datosApp_ (o datosBandaApp_), con las claves en el mismo orden, menos lo de la parte 4b:
 *  hojas, gastos, fin y liq no están, yo.conta no está (depende de los finalizados), staff de cada fecha queda [] y no hay ts.
 *  Para un integrante de banda está completo (sin ts). */
export function datosParciales(cr, yo, ahora = Date.now()) {
  const { fechas, giras, tano } = fechasDe(cr, yo, ahora);
  if (yo.banda) {
    // banda: completo (lo de la parte 4b para la banda es siempre vacío), menos ts
    return { yo: { nombre: yo.nombre, esTano: false, banda: yo.banda, conta: false }, fechas, giras, hojas: {}, hdrs: hdrs(cr, fechas, giras), pendCfg: [], pend: {},
      lugares: lugares(cr, fechas), staffDir: [], gastos: [], adj: {}, alim: {}, fin: { shows: [] }, posteos: [], invitados: {}, setlists: setlists(cr, fechas), liq: {}, conv: [],
      equipo: [], tano: '', puestos: PUESTOS, conf: CONF, roles: ROLES, pasos: pasos(cr, [...new Set(fechas.map(f => f.gira || f.id))]) };
  }
  const sd = staffDir(cr), pos = posteos(cr, ahora);
  plata(cr, yo, fechas);
  return { yo: { nombre: yo.nombre, esTano: !!yo.esTano }, fechas, giras, hdrs: hdrs(cr, fechas, giras), pendCfg: pendCfg(yo), pend: pend(cr, yo, fechas),
    lugares: lugares(cr, fechas), staffDir: sd, adj: adjuntos(cr, fechas), alim: alimentacion(cr), posteos: pos, invitados: invitados(cr, fechas),
    setlists: setlists(cr, fechas), conv: convocatorias(cr), equipo: equipoNombres(cr), tano,
    pasos: pasos(cr, [...new Set(fechas.map(f => f.gira || f.id))]), puestos: PUESTOS, conf: CONF, roles: ROLES };
}

/* ---------- 4b. Lo que sale de otros archivos: se lo pide a Apps Script (op 'archivos') ----------
 * Planillas de staff, hojas de ruta en Docs, gastos de los road managers, finalizados y liquidaciones abren muchos archivos
 * a los que la cuenta de servicio no tiene acceso. Apps Script los tiene en caché 6 h. El Worker lee la Base y, EN PARALELO,
 * le pide a Apps Script solo esas partes (con el link de la persona: mismos permisos que 'datos'); después las junta. */
export async function pedirArchivos(k, f = fetch) {
  const r = await f(SCRIPT, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ op: 'archivos', k: String(k) }) });
  const j = await r.json();
  if (!j || !j.ok || !j.archivos) throw new Error('archivos: ' + ((j && (j.msg || j.error)) || 'respuesta rara de Apps Script'));
  return j.archivos;
}

/** Junta lo armado en el Worker con lo de Apps Script, con las claves en el orden de datosApp_. */
export function juntar(p, a, ahora = Date.now()) {
  p.fechas.forEach(f => { f.staff = (a.staff && a.staff[f.id]) || []; });
  return { yo: { nombre: p.yo.nombre, esTano: p.yo.esTano, conta: !!p.yo.esTano || p.fechas.some(f => f.conta) || ((a.fin && a.fin.shows) || []).some(x => x.liq) },
    fechas: p.fechas, giras: p.giras, hojas: a.hojas || {}, hdrs: p.hdrs, pendCfg: p.pendCfg, pend: p.pend, lugares: p.lugares, staffDir: p.staffDir,
    gastos: a.gastos || [], adj: p.adj, alim: p.alim, fin: a.fin || { shows: [] }, posteos: p.posteos, invitados: p.invitados, setlists: p.setlists,
    liq: a.liq || {}, conv: p.conv, equipo: p.equipo, tano: p.tano, pasos: p.pasos, puestos: p.puestos, conf: p.conf, roles: p.roles, ts: new Date(ahora).toISOString() };
}

/** Lo mismo que devuelve la op 'datos' de Apps Script, armado en el Worker. op.archivos(yo) y op.f se reemplazan en las pruebas.
 *  op.cache: usa la copia rápida de 60 s (copia.js); op.fresco: la saltea y la renueva. Sin op.cache lee siempre todo.
 *  op.aparte (ctx.waitUntil): lo de otros archivos puede salir viejo (vieja: true) mientras se renueva por detrás.
 *  Devuelve también los tiempos de cada parte (sin nombres) y qué salió de la copia. */
export async function datosCompletos(env, k, yo, op = {}) {
  const f = op.f || fetch, ahora = op.ahora || Date.now(), t0 = Date.now(), tiempos = {}, copia = {}, id = op.id || BASE_ID;
  if (op.fresco) olvidarTitulos(); // lo que se acaba de subir pudo crear una pestaña
  let vieja = false;
  const medir = async (nombre, clave, leer, mas) => { const t = Date.now(), r = await conCopia(op.cache, clave, op.fresco, leer, Date.now, mas); tiempos[nombre] = Date.now() - t; copia[nombre] = r.copia; if (r.vieja) vieja = true; return r.x; };
  const base = medir('base', claveBase(id), () => leerCrudo(env, f, id));
  if (yo.banda) {
    const cr = await base;
    return { datos: Object.assign(datosParciales(cr, yo, ahora), { ts: new Date(ahora).toISOString() }), copia, tiempos: Object.assign(tiempos, { total: Date.now() - t0 }) };
  }
  const [cr, a] = await Promise.all([base, claveArchivos(k).then(c => medir('archivos', c, async () => op.archivos ? op.archivos(yo) : pedirArchivos(k, f), { aparte: op.aparte, vieja: VIEJA_SEG }))]);
  const t = Date.now(), datos = juntar(datosParciales(cr, yo, ahora), a, ahora); tiempos.armar = Date.now() - t;
  return { datos, copia, vieja, tiempos: Object.assign(tiempos, { total: Date.now() - t0 }) };
}
