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
export const HOJAS = { shows: 'Shows', giras: 'Giras', contactos: 'Contactos', listas: 'Listas', reemplazos: 'Reemplazos (app)' };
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
  const R = { S: comillas(HOJAS.shows) + '!A1:ZZ', G: comillas(HOJAS.giras) + '!A1:ZZ', C: comillas(HOJAS.contactos) + '!A1:ZZ', L: comillas(HOJAS.listas) + '!A1:C' };
  const rr = comillas(HOJAS.reemplazos) + '!A2:B';
  const [r, re] = await Promise.all([
    leerRangos(env, id, Object.values(R), f),
    leerRangos(env, id, [rr], f).catch(e => { if (/Sheets 400/.test(e.message)) return null; throw e; }) // la pestaña se crea recién con el primer reemplazo
  ]);
  const dS = tablaDeHoja(r[R.S]), dG = tablaDeHoja(r[R.G]);
  const lS = rangoLinks(dS, HOJAS.shows), lG = rangoLinks(dG, HOJAS.giras);
  const [mS, mG] = await Promise.all([lS ? leerLinks(env, id, lS.rango, f) : [], lG ? leerLinks(env, id, lG.rango, f) : []]);
  completarLinks(dS, lS, mS); completarLinks(dG, lG, mG);
  return { dS, dG, dc: contactosDeHoja(r[R.C]), rms: roadManagersDe(r[R.L].disp), terceros: tercerosDe(re ? re[rr].disp : []) };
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
