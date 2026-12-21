// Fase 2: /api/diag del Worker, contra la Base de prueba del simulador (Google simulado).
// Verifica que solo devuelve cantidades y tiempos, nunca datos.
process.env.TZ = 'America/Argentina/Buenos_Aires';
import { generateKeyPairSync } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { armar } = require('../simulador/base-prueba.js');
const { googleDe } = require('./sheets-simulado.cjs');
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
const guardado = new Map();
globalThis.caches = { default: { match: async r => guardado.get(r.url) ? guardado.get(r.url).clone() : undefined, put: async (r, x) => { guardado.set(r.url, x); } } };
const { diagLectura } = await import('../../app-corta/worker.js');
const { olvidarToken } = await import('../../app-corta/google.js');
const ctx = { e: [], waitUntil(p) { this.e.push(p); } };
let r = await (await diagLectura({}, ctx)).json(); guardado.clear(); olvidarToken();
ok(r.ok === false && /GSHEETS_SA/.test(r.error), 'sin la clave: avisa qué falta');

const B = armar();
B.ss.getSheetByName('Listas').getRange(2, 1, 1, 3).setValues([['Solista Demo', '', 'Rita Road']]);
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GSHEETS_SA: JSON.stringify({ client_email: 'x@y.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) };
globalThis.fetch = googleDe(B).fetch;
const txt = await (await diagLectura(env, ctx)).text(); r = JSON.parse(txt);
ok(r.ok && r.filas.Shows === 3 && r.filas.Giras === 3 && r.filas.Contactos === 0, 'con la clave: cuántas filas leyó de cada pestaña (' + JSON.stringify(r.filas) + ')');
ok(r.links['Staff y seguro'] === 5 && r.roadManagers === 1 && r.reemplazos === 0, 'cuenta links, road managers y reemplazos');
ok(r.fechasSinReconocer === 0, 'todas las fechas se reconocieron como fecha');
ok(!/Inventada|Prueba|Club|Rita|docs\.google|S0\d|G0\d/.test(txt), 'no devuelve ningún dato de la Base');
globalThis.fetch = async () => { throw new Error('no debería llamar'); };
ok((await (await diagLectura(env, ctx)).json()).ok, 'el segundo pedido en 1 minuto sale de la caché');
console.log(res.join('\n')); const f = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (f.length ? f.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - f.length) + ' pruebas OK'); process.exit(f.length ? 1 : 0);
