// Fase 2, paso 5: copia rápida de 60 s (app-corta/copia.js) y su uso en POST /api/datos, contra el simulador.
process.env.TZ = 'America/Argentina/Buenos_Aires';
import { generateKeyPairSync } from 'node:crypto';
import { createRequire } from 'node:module';
import { deepStrictEqual } from 'node:assert';
import { rutaDatos, diferencias } from '../../app-corta/api-datos.js';
import { aTexto, deTexto, conCopia } from '../../app-corta/copia.js';
import { SCRIPT } from '../../app-corta/identidad.js';
import { leerCrudo } from '../../app-corta/datos.js';
const require = createRequire(import.meta.url);
const { armar } = require('../simulador/base-prueba.js');
const { googleDe } = require('./sheets-simulado.cjs');
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
const nuevaCache = () => { const mem = new Map(); return { mem, match: async r => mem.has(r.url) ? new Response(mem.get(r.url)) : undefined, put: async (r, x) => { mem.set(r.url, await x.text()); } }; };

const B = armar(); B.ctx.console.error = () => {};
const google = googleDe(B); let nG = 0, nA = 0, caido = false;
const f = async (url, o) => {
  if (url === SCRIPT) { const p = JSON.parse(o.body); if (p.op === 'archivos') nA++; return new Response(JSON.stringify(B.api(p.k, p))); }
  if (!String(url).includes('oauth2')) { nG++; if (caido) return new Response(JSON.stringify({ error: { message: 'caido' } }), { status: 503 }); }
  return google.fetch(url, o);
};
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GSHEETS_SA: JSON.stringify({ client_email: 'x@y.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) };
const quien = async k => { const r = B.api(k, { op: 'quien' }); return r.ok ? r.yo : null; };
let aparte; const pedir = async (k, cache, mas) => JSON.parse(await (await rutaDatos(new Request('https://app.cortaproducciones.ar/api/datos', { method: 'POST', body: JSON.stringify(Object.assign({ k }, mas)) }), env, { quien, f, id: B.BASE_ID, cache, aparte })).text());
const sinTs = d => { const o = { ...d }; delete o.ts; return o; }, igual = (a, b) => !diferencias(sinTs(a), sinTs(b)).length;

const cr = await leerCrudo(env, f, B.BASE_ID);
let mismo = true; try { deepStrictEqual(deTexto(aTexto(cr)), JSON.parse(JSON.stringify(cr)) && cr); } catch (e) { mismo = false; }
ok(mismo && cr.dS.vals.some(r => r.some(x => x instanceof Date)), 'lo crudo de la Base se guarda y vuelve idéntico, con las fechas como fechas');

B.api(B.links.ana, { op: 'datos' }); // crea las pestañas que se crean solas
const c = nuevaCache(), a1 = await pedir(B.links.ana, c, { fresco: true }); nG = nA = 0;
const a2 = await pedir(B.links.ana, c);
ok(a1.datos.conv.length > 0, 'fresco ve una pestaña recién creada (Convocatorias)');
ok(a2.ok && nG === 0 && nA === 0 && a2.copia.base && a2.copia.archivos, 'segunda lectura en menos de 60 s: sale de la copia, sin preguntarle a Google ni a Apps Script');
ok(igual(a1.datos, a2.datos), 'y da exactamente lo mismo');
const t1 = await pedir(B.links.tano, c), b1 = await pedir(B.links.beto, c);
ok(t1.copia.base && !t1.copia.archivos && !b1.copia.archivos, 'la Base cruda se comparte; lo de otros archivos es de cada persona');
for (const [n, r] of [['tano', t1], ['beto', b1], ['ana', a2]]) ok(igual(B.api(B.links[n], { op: 'datos' }).datos, r.datos), n + ': con la copia recibe lo mismo que por Apps Script (sus permisos, no los de otro)');
ok(![...c.mem.keys()].some(k => Object.values(B.links).some(l => k.includes(l))), 'los links personales no quedan escritos en la copia');

nG = nA = 0; const a3 = await pedir(B.links.ana, c, { fresco: true });
ok(nG > 0 && nA === 1 && !a3.copia.base && !a3.copia.archivos, 'fresco: lee todo de nuevo');
nG = 0; await pedir(B.links.tano, c); ok(nG === 0, 'y deja la copia renovada para los demás');
nG = 0; const cmp = await pedir(B.links.tano, c, { comparar: true }); ok(cmp.iguales && nG > 0, 'comparar no usa la copia');

caido = true; const c2 = nuevaCache(), e = await pedir(B.links.ana, c2); caido = false;
ok(!e.ok && ![...c2.mem.keys()].some(k => /base/.test(k)), 'si Google falla, el error no se guarda');
const rota = { match: async () => { throw new Error('x'); }, put: async () => { throw new Error('x'); } };
ok((await pedir(B.links.ana, rota)).ok, 'si falla la caché, se lee igual');
let reloj = 1000000; const c3 = nuevaCache(), h = () => reloj; let v = 'viejo';
await conCopia(c3, 'https://cache.corta/p', false, async () => v, h); v = 'nuevo'; reloj += 59000;
ok((await conCopia(c3, 'https://cache.corta/p', false, async () => v, h)).x === 'viejo', 'a los 59 s todavía sirve la copia'); reloj += 2000;
ok((await conCopia(c3, 'https://cache.corta/p', false, async () => v, h)).x === 'nuevo', 'pasados los 60 s se vuelve a leer');
let soltar; const lenta = conCopia(c3, 'https://cache.corta/p', true, () => new Promise(r => { soltar = () => r('lectura vieja'); }), h);
await new Promise(r => setTimeout(r, 5)); reloj += 1000; await conCopia(c3, 'https://cache.corta/p', true, async () => 'después de subir', h); soltar(); await lenta;
ok((await conCopia(c3, 'https://cache.corta/p', false, async () => 'x', h)).x === 'después de subir', 'una lectura lenta que arrancó antes no pisa la que se hizo después de subir cambios');

// lo de otros archivos, viejo al instante y renovado por detrás
const c4 = nuevaCache(), detras = []; aparte = p => detras.push(p);
await pedir(B.links.ana, c4, { fresco: true });
const envejecer = h2 => { for (const [u, t] of c4.mem) { const o = JSON.parse(t); o.desde -= h2 * 3600000; c4.mem.set(u, JSON.stringify(o)); } };
envejecer(2); nG = nA = 0; let vj = await pedir(B.links.ana, c4);
ok(vj.ok && vj.vieja === true && vj.copia.archivos && !vj.copia.base && nG > 0 && detras.length === 1, 'con 2 horas: la Base se lee de nuevo y lo de otros archivos sale al instante, avisando que es viejo');
await Promise.all(detras); nA = 0; vj = await pedir(B.links.ana, c4);
ok(vj.vieja === false && nA === 0 && igual(B.api(B.links.ana, { op: 'datos' }).datos, vj.datos), 'a los segundos ya está renovado, igual que Apps Script');
envejecer(2); detras.length = 0; nA = 0; vj = await pedir(B.links.ana, c4, { fresco: true });
ok(!vj.vieja && nA === 1 && !detras.length, 'fresco nunca devuelve algo viejo');
envejecer(7); vj = await pedir(B.links.ana, c4); ok(!vj.vieja && !vj.copia.archivos, 'con más de 6 horas no se muestra: se lee en el momento');
const bt = await pedir(B.links.beto, c4); ok(!bt.copia.archivos && igual(B.api(B.links.beto, { op: 'datos' }).datos, bt.datos), 'lo viejo de una persona nunca le sale a otra');

console.log(res.join('\n')); const fa = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (fa.length ? fa.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - fa.length) + ' pruebas OK'); process.exit(fa.length ? 1 : 0);
