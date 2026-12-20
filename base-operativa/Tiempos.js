/** Fase 0 del plan de velocidad: medir cuánto tarda cada pedido y en qué parte, sin tocar datos.
 *  - Cada pedido a doPost queda medido: total y partes (marca_ en Api.js; staff y hojas de ruta, sumados por show).
 *  - Se guardan los últimos TIEMPOS.max en la caché del script (6 h). No se guarda quién pidió: solo el rol
 *    (tano / equipo / banda / sistema), para poder publicar los números en corta-respaldos sin datos personales.
 *  - op 'tiempos' (Tano desde la app, o GitHub con la clave del respaldo): resumen por pedido y por parte
 *    (cantidad, mediana, p90, máximo) + los últimos 20.
 *  - La respuesta de "datos" trae tiempos: {total, partes} (la app los muestra en el Panel de Tano).
 *  - Si "datos" tarda más de 5 s queda una fila en "Historial app" (Tipo "tiempo") con las 4 partes que más pesaron.
 *  - op 'medir' (clave del respaldo): corre la lectura de la app como Tano, solo lectura, y devuelve las partes.
 *    La usa el workflow de corta-respaldos cada 6 h para tener números comparables antes y después de cada fase.
 */
const TIEMPOS = { clave: 'tiempos_log', max: 150, seg: 21600, lento: 5000 };

/** Arranca la medición de un pedido. */
function nuevoPerf_(op) {
  const t = Date.now();
  PERF_ = { t0: t, ult: t, op: String(op || '?').slice(0, 30), rol: 'sistema', p: [], suma: {} };
}

/** Suma tiempo a una parte que se repite (ej. staff de cada show): cronoSuma_('staff', t0). */
function cronoSuma_(n, t0) {
  if (!PERF_) return;
  const s = PERF_.suma[n] = PERF_.suma[n] || { ms: 0, n: 0 };
  s.ms += Date.now() - t0; s.n++;
}

/** Partes medidas del pedido en curso: {parte: ms}; las que se repiten llevan cuántas veces, ej. "planillas de staff (17)". */
function partesPerf_() {
  const p = {}; if (!PERF_) return p;
  PERF_.p.forEach(([n, ms]) => { p[n] = (p[n] || 0) + ms; });
  Object.keys(PERF_.suma).forEach(n => { p[n + ' (' + PERF_.suma[n].n + ')'] = PERF_.suma[n].ms; });
  return p;
}

/** Guarda el pedido medido (barato: una escritura en la caché). Si "datos" tardó más de TIEMPOS.lento, también una fila en "Historial app". */
function registrarTiempos_() {
  if (!PERF_) return;
  const total = Date.now() - PERF_.t0;
  const p = partesPerf_();
  if (PERF_.op === 'datos' && total > TIEMPOS.lento && PERF_.quien) {
    try {
      const top = Object.keys(p).sort((a, b) => p[b] - p[a]).slice(0, 4).map(k => k + ' ' + (p[k] / 1000).toFixed(1) + ' s').join(' · ');
      histApp_().appendRow([new Date(), PERF_.quien, 'tiempo-' + Date.now().toString(36), 'tiempo', 'Abrir/actualizar tardó ' + (total / 1000).toFixed(1) + ' s: ' + top, '']);
    } catch (e) { console.error('tiempo lento: ' + e); }
  }
  const reg = { t: new Date().toISOString(), op: PERF_.op, rol: PERF_.rol, ms: total, p: p };
  console.log('tiempos ' + JSON.stringify(reg));
  try {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(300)) return; // si hay mucho tráfico, se pierde una medición, no se demora el pedido
    try {
      const c = CacheService.getScriptCache();
      let l = []; try { l = JSON.parse(c.get(TIEMPOS.clave) || '[]'); } catch (e) {}
      l.push(reg); if (l.length > TIEMPOS.max) l = l.slice(-TIEMPOS.max);
      let s = JSON.stringify(l);
      while (s.length > 95000 && l.length > 10) { l = l.slice(Math.floor(l.length / 4)); s = JSON.stringify(l); }
      c.put(TIEMPOS.clave, s, TIEMPOS.seg);
    } finally { lock.releaseLock(); }
  } catch (e) { console.error('tiempos: ' + e); }
}

const percentil_ = (xs, q) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); if (q === 0.5 && !(s.length % 2)) return (s[s.length / 2 - 1] + s[s.length / 2]) / 2; return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** Resumen de lo medido: {pedidos: {op: {n, mediana, p90, max, partes: {parte: {n, mediana, p90, max}}}}, ultimos: [...]} */
function resumenTiempos_() {
  let l = []; try { l = JSON.parse(CacheService.getScriptCache().get(TIEMPOS.clave) || '[]'); } catch (e) {}
  const por = {};
  l.forEach(r => {
    const o = por[r.op] = por[r.op] || { ms: [], partes: {} };
    o.ms.push(r.ms);
    Object.keys(r.p || {}).forEach(k => { const n = k.replace(/ \(\d+\)$/, ''); (o.partes[n] = o.partes[n] || []).push(r.p[k]); });
  });
  const est = xs => ({ n: xs.length, mediana: percentil_(xs, 0.5), p90: percentil_(xs, 0.9), max: Math.max.apply(null, xs.concat([0])) });
  const pedidos = {};
  Object.keys(por).forEach(op => {
    const partes = {}; Object.keys(por[op].partes).forEach(k => { partes[k] = est(por[op].partes[k]); });
    pedidos[op] = Object.assign(est(por[op].ms), { partes: partes });
  });
  return { desde: l.length ? l[0].t : '', hasta: l.length ? l[l.length - 1].t : '', n: l.length, version: CODIGO_VERSION, pedidos: pedidos, ultimos: l.slice(-20).reverse() };
}

/** op 'medir' (clave del respaldo): la lectura de la app como Tano, solo lectura. Devuelve las partes. */
function medirApp_() {
  const t = tanoP_(base_());
  PERF_.rol = 'medir';
  const t0 = Date.now(), d = datosApp_({ nombre: t.nombre, mail: OWNER, esTano: true });
  return { ms: Date.now() - t0, partes: partesPerf_(), fechas: d.fechas.length, kb: Math.round(JSON.stringify(d).length / 1024), version: CODIGO_VERSION };
}

/** La misma clave que usa el respaldo de GitHub (Respaldo.js). */
function respaldoClaveOk_(token) {
  return !!token && (mismaClave_(huella_(token), RESP.huella) || mismaClave_(token, propsP_().getProperty(RESP.clave)));
}
