/* Fase 2 del plan de velocidad: POST /api/datos {k} → lo mismo que la op 'datos' de Apps Script, armado en el Worker
 * (datos.js: la Base por la API de Sheets + lo de otros archivos por la op 'archivos'). La app lo usa solo si Tano
 * lo activa en su Panel (paso 6 del plan), con vuelta a Apps Script si falla. Con fresco: true saltea la copia rápida (copia.js).
 *
 * POST /api/datos {k, comparar: true} (Tano y el equipo, cada uno con lo suyo; la banda no): arma las dos respuestas, la del Worker y la de Apps Script, y devuelve
 * SOLO si son iguales, dónde difieren (rutas como "fechas[3].staff[0].conf", sin valores) y cuánto tardó cada una.
 * Es la prueba de igualdad contra la Base real (paso 4 del plan).
 *
 * POST /api/datos {token, comparar: true}: lo mismo, como Tano, con la clave del respaldo de corta-respaldos (que ya baja la
 * Base entera con la op respaldo). El Worker no valida ni guarda la clave: se la pasa a Apps Script (op compararTano), que
 * devuelve su respuesta completa; el Worker arma la suya y devuelve SOLO las diferencias y los tiempos. Los datos no salen. */
import { datosCompletos, leerCrudo, datosParciales, juntar, olvidarTitulos, BASE_ID } from './datos.js';
import { quienEs, SCRIPT } from './identidad.js';

const json = (x, st) => new Response(JSON.stringify(x), { status: st || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Rutas donde a y b difieren (máximo `max`), sin los valores. */
export function diferencias(a, b, max = 50, ruta = '', out = []) {
  if (out.length >= max) return out;
  const t = x => Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x;
  if (t(a) !== t(b)) { out.push(ruta || '(raíz)'); return out; }
  if (t(a) === 'array') {
    if (a.length !== b.length) out.push(ruta + ' (largo ' + a.length + ' ≠ ' + b.length + ')');
    for (let i = 0; i < Math.min(a.length, b.length); i++) diferencias(a[i], b[i], max, ruta + '[' + i + ']', out);
    return out;
  }
  if (t(a) === 'object') {
    const ka = Object.keys(a), kb = Object.keys(b);
    ka.filter(k => !(k in b)).forEach(k => out.length < max && out.push(ruta + '.' + k + ' (solo Apps Script)'));
    kb.filter(k => !(k in a)).forEach(k => out.length < max && out.push(ruta + '.' + k + ' (solo Worker)'));
    if (ka.filter(k => k in b).join('|') !== kb.filter(k => k in a).join('|') && out.length < max) out.push((ruta || '(raíz)') + ' (orden de claves)');
    ka.filter(k => k in b).forEach(k => diferencias(a[k], b[k], max, ruta + '.' + k, out));
    return out;
  }
  if (a !== b) out.push(ruta);
  return out;
}

/** dep: {quien, f, archivos, ahora} se reemplazan en las pruebas. */
export async function rutaDatos(req, env, dep = {}) {
  if (req.method !== 'POST') return json({ ok: false, error: 'metodo' }, 405);
  let cuerpo = {}; try { cuerpo = await req.json(); } catch (e) {}
  const k = String(cuerpo.k || ''), f = dep.f || fetch;
  if (cuerpo.token && cuerpo.comparar) return compararConClave(env, String(cuerpo.token), f, dep);
  const yo = await (dep.quien || quienEs)(k);
  if (!yo) return json({ ok: false, error: 'auth', msg: 'Este link no es válido. Pedile a Tano el tuyo.' }, 401);
  if (cuerpo.comparar && yo.banda) return json({ ok: false, error: 'permiso', msg: 'Tu link es de solo lectura.' }, 403);
  const op = { f, archivos: dep.archivos, ahora: dep.ahora, id: dep.id, fresco: true }; // comparar lee siempre todo, sin copia
  try {
    if (!cuerpo.comparar) {
      const cache = 'cache' in dep ? dep.cache : typeof caches !== 'undefined' ? caches.default : null;
      const r = await datosCompletos(env, k, yo, Object.assign(op, { cache, fresco: !!cuerpo.fresco, aparte: dep.aparte }));
      return json({ ok: true, datos: r.datos, tiempos: r.tiempos, copia: r.copia, vieja: !!r.vieja, via: 'worker' });
    }
    const tAS = Date.now();
    const [w, as] = await Promise.all([
      datosCompletos(env, k, yo, op),
      f(SCRIPT, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ op: 'datos', k }) }).then(r => r.json()).then(j => { j._ms = Date.now() - tAS; return j; })
    ]);
    if (!as || !as.ok) return json({ ok: false, error: 'appsScript', msg: String((as && (as.msg || as.error)) || 'sin respuesta').slice(0, 200) }, 502);
    const a = Object.assign({}, as.datos), b = Object.assign({}, w.datos); delete a.ts; delete b.ts;
    const dif = diferencias(a, b);
    return json({ ok: true, iguales: !dif.length, diferencias: dif, tiempos: { worker: w.tiempos, appsScript: as._ms } });
  } catch (e) {
    return json({ ok: false, error: 'worker', msg: String(e.message || e).slice(0, 200) }, 502);
  }
}

/** Comparación como Tano con la clave del respaldo (ver arriba). */
async function compararConClave(env, token, f, dep) {
  const t0 = Date.now(), tiempos = {}; olvidarTitulos();
  try {
    const [cr, as] = await Promise.all([
      leerCrudo(env, f, dep.id || BASE_ID).then(x => { tiempos.base = Date.now() - t0; return x; }),
      f(SCRIPT, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ op: 'compararTano', token }) })
        .then(r => r.json()).then(j => { tiempos.appsScript = Date.now() - t0; return j; })
    ]);
    if (!as || !as.ok) return json({ ok: false, error: (as && as.error) === 'auth' ? 'auth' : 'appsScript' }, (as && as.error) === 'auth' ? 401 : 502);
    const ahora = Date.parse(as.datos.ts) || Date.now(); // el mismo "hoy" que usó Apps Script
    const w = juntar(datosParciales(cr, as.yo, ahora), as.archivos, ahora);
    const a = Object.assign({}, as.datos), b = Object.assign({}, w); delete a.ts; delete b.ts;
    const dif = diferencias(a, b);
    return json({ ok: true, iguales: !dif.length, diferencias: dif, fechas: (as.datos.fechas || []).length, tiempos });
  } catch (e) {
    return json({ ok: false, error: 'worker', msg: String(e.message || e).slice(0, 200) }, 502);
  }
}
