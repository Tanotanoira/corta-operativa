/* Fase 2 del plan de velocidad: quién es el dueño de un link personal, visto desde Cloudflare.
 * Le pregunta a la Base (op 'quien' de Apps Script, solo lectura) y lo guarda en la caché del Worker:
 * 10 min si el link es válido, 1 min si no. La clave de la caché es la huella SHA-256 del link: el link no queda guardado.
 * Así no hace falta otro secreto compartido entre Cloudflare y la Base (cambio acordado con el equipo el 20/12).
 * Ojo: si Tano da de baja un link, Cloudflare lo sigue aceptando hasta 10 min. */
export const SCRIPT = 'https://script.google.com/macros/s/AKfycbzx_phBC_qa1C25HzTl1zuMjaJd1QEkRAUumwTnRG_wzz9I0IOalDH01AAdoLoeBvIx/exec';
const VALIDO_SEG = 600, INVALIDO_SEG = 60;

async function huella(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/** {nombre, mail, esTano, ...} o null. f y cache se pueden reemplazar en las pruebas. */
export async function quienEs(k, f = fetch, cache = caches.default) {
  if (!k || !/^[A-Za-z0-9]{24,}$/.test(String(k))) return null;
  const clave = new Request('https://cache.corta/quien/' + (await huella(String(k))));
  const ya = await cache.match(clave);
  if (ya) { const j = await ya.json(); return j.yo || null; }
  let yo = null;
  try {
    const r = await f(SCRIPT, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ op: 'quien', k: String(k) }) });
    const j = await r.json();
    if (j && j.ok && j.yo && j.yo.nombre) yo = j.yo;
    else if (!(j && j.error === 'auth')) throw new Error('respuesta rara de la Base'); // error de la Base: no se guarda como "link inválido"
  } catch (e) { return null; } // sin respuesta: no se guarda nada, se vuelve a preguntar
  await cache.put(clave, new Response(JSON.stringify({ yo }), { headers: { 'Cache-Control': 'max-age=' + (yo ? VALIDO_SEG : INVALIDO_SEG) } }));
  return yo;
}
