/* Worker de la app: sirve los archivos de public/, el calendario personal /cal/<clave>.ics y los avisos push.
 * - El .ics lo arma el script de la Base (Ics.js, doGet ?cal=); acá solo se pasa por el dominio de la app
 *   (los calendarios se suscriben mejor a una URL fija y sin redirecciones) y se guarda 30 minutos en caché.
 * - Avisos push (push.js): /push/clave da la clave pública; cada 5 minutos (cron) se manda la cola de la Base;
 *   /push/ya adelanta ese envío (lo usa "Probar aviso").
 * - /avance/<clave>: página de solo lectura para el venue (Avance.js en la Base), con caché de 5 minutos. Secretos en Cloudflare: VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT, PUSH_TOKEN. */
import { procesarCola } from './push.js';
import { tokenGoogle } from './google.js';
import { leerCrudo } from './datos.js';
import { quienEs } from './identidad.js';
import { paginaAvance } from './avance.js';
import { rutaDatos } from './api-datos.js';
const SCRIPT = 'https://script.google.com/macros/s/AKfycbzx_phBC_qa1C25HzTl1zuMjaJd1QEkRAUumwTnRG_wzz9I0IOalDH01AAdoLoeBvIx/exec';
const CACHE_SEG = 1800;
const json = (x, st) => new Response(JSON.stringify(x), { status: st || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname === '/api/yo' && req.method === 'POST') { // Fase 2: ¿Cloudflare reconoce este link? (nombre y si es Tano, nada más)
      let k = ''; try { k = (await req.json()).k; } catch (e) {}
      const yo = await quienEs(k);
      return new Response(JSON.stringify(yo ? { ok: true, nombre: yo.nombre, esTano: !!yo.esTano } : { ok: false, error: 'auth' }), { status: yo ? 200 : 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    if (u.pathname === '/api/datos') return rutaDatos(req, env, { aparte: p => ctx.waitUntil(p) }); // Fase 2: los datos armados en el Worker (la app lo usa si Tano lo activa en su Panel)
    if (u.pathname === '/api/diag') return diagLectura(env, ctx); // Fase 2: ¿la cuenta de servicio lee la Base? (solo cantidades y tiempos)
    if (u.pathname === '/push/clave') return env.VAPID_PUBLIC ? json({ key: env.VAPID_PUBLIC }) : json({ error: 'sin claves' }, 503);
    if (u.pathname === '/push/ya') {
      if (req.method !== 'POST') return new Response('Método no permitido', { status: 405 });
      // como mucho una vez cada 20 segundos (no hace falta clave: solo adelanta lo que el cron haría igual)
      const marca = new Request('https://cache.corta/push/ya'), cache = caches.default;
      if (await cache.match(marca)) return json({ ok: true, espera: true });
      ctx.waitUntil(cache.put(marca, new Response('1', { headers: { 'Cache-Control': 'max-age=20' } })));
      ctx.waitUntil(procesarCola(env, SCRIPT).catch(() => {}));
      return json({ ok: true });
    }
    const av = /^\/avance\/([a-f0-9]{24,64})\/?$/i.exec(u.pathname);
    if (av) {
      const clave = new Request('https://cache.corta/avance/' + av[1]), cache = caches.default, ya = await cache.match(clave);
      if (ya) return ya;
      let d = null;
      try { d = await (await fetch(SCRIPT + '?avance=' + av[1], { redirect: 'follow' })).json(); } catch (e) { return new Response('La Base no respondió; probá en un rato.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
      if (!d || !d.ok) return new Response('Este link de avance no existe o se renovó. Pedile el nuevo a la producción.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      const resp = new Response(paginaAvance(d.avance), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
      ctx.waitUntil(cache.put(clave, resp.clone()));
      return resp;
    }
    const m = /^\/cal\/([a-f0-9]{24,64})\.ics$/i.exec(u.pathname);
    if (!m) return env.ASSETS.fetch(req);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Método no permitido', { status: 405 });
    const posteos = u.searchParams.get('posteos') === '1' ? '1' : '';
    const clave = new Request('https://cache.corta/cal/' + m[1] + (posteos ? '?p=1' : ''));
    const cache = caches.default;
    const ya = await cache.match(clave);
    if (ya) return ya;
    let r;
    try { r = await fetch(SCRIPT + '?cal=' + m[1] + (posteos ? '&posteos=1' : ''), { redirect: 'follow' }); }
    catch (e) { return new Response('La Base no respondió; probá más tarde.', { status: 503 }); }
    const txt = await r.text();
    if (!/^BEGIN:VCALENDAR/.test(txt)) return new Response('Calendario no encontrado (¿renovaste el link?).', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const resp = new Response(txt, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'public, max-age=' + CACHE_SEG, 'Content-Disposition': 'inline; filename="corta.ics"' } });
    ctx.waitUntil(cache.put(clave, resp.clone()));
    return resp;
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(procesarCola(env, SCRIPT)); }
};

/* Fase 2 del plan de velocidad: diagnóstico de la lectura directa. No devuelve datos de la Base, solo cantidades y tiempos:
 * si la cuenta de servicio pudo leer, cuántas filas trajo de cada pestaña, cuántas tienen links, cuántos road managers y
 * reemplazos hay, y cuántas celdas de "Fecha" con número NO se reconocieron como fecha (tiene que dar 0; si no, hay un
 * formato de fecha que datos.js no conoce). 1 minuto en caché. */
export async function diagLectura(env, ctx) {
  const marca = new Request('https://cache.corta/api/diag'), cache = caches.default, ya = await cache.match(marca);
  if (ya) return ya;
  const t0 = Date.now(); let out;
  try {
    await tokenGoogle(env); const t1 = Date.now();
    const cr = await leerCrudo(env);
    const fechasNum = d => { const c = d.enc.indexOf('Fecha'); return c < 0 ? 0 : d.vals.filter(r => typeof r[c] === 'number').length; };
    const conLink = (d, nm) => d.urls.filter(u => u[nm]).length;
    out = { ok: true, tokenMs: t1 - t0, lecturaMs: Date.now() - t1,
      filas: { Shows: cr.dS.vals.length, Giras: cr.dG.vals.length, Contactos: cr.dc.filas.length },
      links: Object.fromEntries(['Hoja de ruta', 'Staff y seguro', 'Contabilidad'].map(nm => [nm, conLink(cr.dS, nm) + conLink(cr.dG, nm)])),
      roadManagers: Object.keys(cr.rms).length, reemplazos: Object.keys(cr.terceros).length,
      fechasSinReconocer: fechasNum(cr.dS) + fechasNum(cr.dG) };
  } catch (e) { out = { ok: false, error: String(e.message || e).slice(0, 300), ms: Date.now() - t0 }; }
  const resp = new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' } });
  ctx.waitUntil(cache.put(marca, resp.clone()));
  return resp;
}
