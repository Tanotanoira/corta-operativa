/* Fase 2, paso 5 del plan de velocidad: copia rápida de lo leído, 60 segundos.
 * - Va en la caché del Worker (como identidad.js y /avance/), no en KV: KV tarda hasta 60 s en mostrar un cambio en todos lados
 *   y no asegura leer lo recién guardado, que es justo lo que hace falta después de subir algo. Tampoco hay que crear nada en Cloudflare.
 * - La Base cruda es una sola copia para todos (los permisos se aplican DESPUÉS, en cada pedido). Lo de otros archivos ya viene
 *   filtrado por persona: su clave es la huella del link, así nadie recibe lo de otro.
 * - fresco: saltea la copia y la renueva. La app lo pide después de subir cambios.
 * - Si la caché falla, se lee como si no existiera: nunca rompe un pedido. */
export const COPIA_SEG = 60;
/* Lo de otros archivos (Apps Script, lo más lento) se puede mostrar viejo hasta 6 h mientras se renueva por detrás: la respuesta sale
 * al instante con `vieja: true` y la app vuelve a pedir a los segundos. Lo que se ve de cada fecha sale siempre de la Base. */
export const VIEJA_SEG = 6 * 3600;

/** JSON que conserva las fechas (Date), porque lo crudo de la Base las trae. */
export const aTexto = x => JSON.stringify(x, function (k, v) { const o = this[k]; return o instanceof Date ? { $fecha: o.getTime() } : v; });
export const deTexto = s => JSON.parse(s, (k, v) => v && typeof v === 'object' && typeof v.$fecha === 'number' && Object.keys(v).length === 1 ? new Date(v.$fecha) : v);

async function huella(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const claveBase = id => 'https://cache.corta/datos/base/' + encodeURIComponent(id);
export const claveArchivos = async k => 'https://cache.corta/datos/archivos/' + (await huella(String(k)));

const abrir = async (cache, clave) => { try { const r = await cache.match(new Request(clave)); return r ? deTexto(await r.text()) : null; } catch (e) { return null; } };

/** {x, copia, vieja}: lo guardado si tiene menos de 60 s; si no, leer() y se guarda. Un error de leer() no se guarda.
 *  op.aparte (ctx.waitUntil): lo guardado hace menos de op.vieja segundos se devuelve igual, con vieja: true, y se renueva aparte. */
export async function conCopia(cache, clave, fresco, leer, ahora = Date.now, op = {}) {
  const dura = Math.max(COPIA_SEG, op.aparte && op.vieja || 0);
  const vieja = fresco || !cache ? null : await abrir(cache, clave);
  if (vieja && ahora() - vieja.desde < COPIA_SEG * 1000) return { x: vieja.x, copia: true, vieja: false };
  if (vieja && op.aparte && ahora() - vieja.desde < dura * 1000) {
    op.aparte(conCopia(cache, clave, true, leer, ahora, op).catch(() => {}));
    return { x: vieja.x, copia: true, vieja: true };
  }
  const desde = ahora(), x = await leer();
  if (cache) {
    // una lectura que arrancó antes que la guardada (y tardó más) no pisa a la más nueva
    const ya = await abrir(cache, clave);
    if (!ya || ya.desde <= desde) { try { await cache.put(new Request(clave), new Response(aTexto({ desde, x }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=' + dura } })); } catch (e) {} }
  }
  return { x, copia: false, vieja: false };
}
