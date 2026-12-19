// Prueba del Worker (app-corta/worker.js) con Cloudflare y la Base simulados: calendario, caché y archivos de la app.
import w from '../../app-corta/worker.js';
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
const guardado = new Map(); let pedidos = [];
globalThis.caches = { default: { match: async r => guardado.get(r.url) ? guardado.get(r.url).clone() : undefined, put: async (r, x) => { guardado.set(r.url, x); } } };
globalThis.fetch = async u => { pedidos.push(String(u)); return new Response(/cal=a{32}/.test(u) ? 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' : 'No existe'); };
const env = { ASSETS: { fetch: async r => new Response('archivo ' + new URL(r.url).pathname) } };
const ctx = { esperar: [], waitUntil(p) { this.esperar.push(p); } };
const pedir = async (p, m) => { const r = await w.fetch(new Request('https://app.cortaproducciones.ar' + p, { method: m || 'GET' }), env, ctx); await Promise.all(ctx.esperar); return r; };

let r = await pedir('/cal/' + 'a'.repeat(32) + '.ics');
ok(r.status === 200 && /text\/calendar/.test(r.headers.get('content-type')) && /BEGIN:VCALENDAR/.test(await r.text()), 'sirve el .ics con el tipo de calendario');
ok(pedidos.length === 1 && /\?cal=a{32}$/.test(pedidos[0]), 'le pide el calendario a la Base');
await pedir('/cal/' + 'a'.repeat(32) + '.ics');
ok(pedidos.length === 1, 'la segunda vez sale de la caché (no molesta a la Base)');
await pedir('/cal/' + 'a'.repeat(32) + '.ics?posteos=1');
ok(pedidos.length === 2 && /posteos=1/.test(pedidos[1]), 'con posteos es otra entrada de caché');
r = await pedir('/cal/' + 'b'.repeat(32) + '.ics');
ok(r.status === 404, 'clave que no existe: 404');
r = await pedir('/cal/../index.html');
ok((await r.text()).startsWith('archivo'), 'cualquier otra ruta va a los archivos de la app');
r = await pedir('/cal/' + 'a'.repeat(32) + '.ics', 'POST');
ok(r.status === 405, 'solo lectura');
console.log(res.join('\n')); const f = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (f.length ? f.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - f.length) + ' pruebas OK'); process.exit(f.length ? 1 : 0);
