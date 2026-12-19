/* Worker de la app: sirve los archivos de public/ y el calendario personal /cal/<clave>.ics.
 * El .ics lo arma el script de la Base (Ics.js, doGet ?cal=); acá solo se pasa por el dominio de la app
 * (los calendarios se suscriben mejor a una URL fija y sin redirecciones) y se guarda 30 minutos en caché. */
const SCRIPT = 'https://script.google.com/macros/s/AKfycbzx_phBC_qa1C25HzTl1zuMjaJd1QEkRAUumwTnRG_wzz9I0IOalDH01AAdoLoeBvIx/exec';
const CACHE_SEG = 1800;

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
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
  }
};
