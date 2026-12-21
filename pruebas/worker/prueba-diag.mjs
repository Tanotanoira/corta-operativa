// Fase 2: /api/diag del Worker. Google simulado; verifica que solo devuelve cantidades y tiempos, nunca datos.
import { generateKeyPairSync } from 'node:crypto';
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
const guardado = new Map();
globalThis.caches = { default: { match: async r => guardado.get(r.url) ? guardado.get(r.url).clone() : undefined, put: async (r, x) => { guardado.set(r.url, x); } } };
const { diagLectura } = await import('../../app-corta/worker.js');
const { olvidarToken } = await import('../../app-corta/google.js');
const ctx = { e: [], waitUntil(p) { this.e.push(p); } };
let r = await (await diagLectura({}, ctx)).json(); guardado.clear(); olvidarToken();
ok(r.ok === false && /GSHEETS_SA/.test(r.error), 'sin la clave: avisa qué falta');
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GSHEETS_SA: JSON.stringify({ client_email: 'x@y.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) };
globalThis.fetch = async u => String(u).includes('oauth2') ? new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }))
  : new Response(JSON.stringify({ valueRanges: [{ values: [['ID', 'Artista'], ['S01', 'DNI 12345678 Secreto']] }, { values: [['ID']] }, { values: [] }] }));
const txt = await (await diagLectura(env, ctx)).text(); r = JSON.parse(txt);
ok(r.ok && r.filas.Shows === 2 && r.filas.Giras === 1 && r.filas.Contactos === 0, 'con la clave: cuántas filas leyó de cada pestaña');
ok(!/Secreto|12345678|Artista/.test(txt), 'no devuelve ningún dato de la Base');
globalThis.fetch = async () => { throw new Error('no debería llamar'); };
ok((await (await diagLectura(env, ctx)).json()).ok, 'el segundo pedido en 1 minuto sale de la caché');
console.log(res.join('\n')); const f = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (f.length ? f.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - f.length) + ' pruebas OK'); process.exit(f.length ? 1 : 0);
