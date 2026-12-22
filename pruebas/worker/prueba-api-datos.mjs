// Fase 2: POST /api/datos del Worker (app-corta/api-datos.js), de punta a punta contra el simulador:
// Google simulado (sheets-simulado.cjs) + Apps Script simulado (doPost del simulador) detrás del mismo fetch.
process.env.TZ = 'America/Argentina/Buenos_Aires';
import { generateKeyPairSync } from 'node:crypto';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { rutaDatos, diferencias } from '../../app-corta/api-datos.js';
import { SCRIPT } from '../../app-corta/identidad.js';
import { olvidarTitulos } from '../../app-corta/datos.js';
const require = createRequire(import.meta.url);
const { armar } = require('../simulador/base-prueba.js');
const { googleDe } = require('./sheets-simulado.cjs');
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);

const B = armar();
B.ctx.console.error = () => {};
const google = googleDe(B);
let tocarAS = null, sheetsCaido = false; // para simular que Apps Script responde distinto, o que Google no responde
const f = async (url, o) => {
  if (url === SCRIPT) {
    const p = JSON.parse(o.body), r = B.api(p.k, p);
    if (tocarAS && p.op === 'datos' && r.ok) tocarAS(r.datos);
    return new Response(JSON.stringify(r));
  }
  if (sheetsCaido && !String(url).includes('oauth2')) return new Response(JSON.stringify({ error: { message: 'Backend Error' } }), { status: 503 });
  return google.fetch(url, o);
};
const quien = async k => { const r = B.api(k, { op: 'quien' }); return r.ok ? r.yo : null; };
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GSHEETS_SA: JSON.stringify({ client_email: 'x@y.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) };
const pedir = async (cuerpo, metodo = 'POST') => {
  olvidarTitulos(); vm.runInContext("subirVer_('base'); subirVer_('fin');", B.ctx);
  const r = await rutaDatos(new Request('https://app.cortaproducciones.ar/api/datos', metodo === 'POST' ? { method: 'POST', body: JSON.stringify(cuerpo) } : { method: metodo }), env, { quien, f, id: B.BASE_ID });
  const txt = await r.text(); return { st: r.status, txt, j: JSON.parse(txt) };
};
const sinTs = d => { const o = { ...d }; delete o.ts; return o; };

ok((await pedir({}, 'GET')).st === 405, 'solo POST');
let r = await pedir({ k: 'linkInventadoQueNoExiste000000' });
ok(r.st === 401 && r.j.error === 'auth', 'link que no existe: 401 y nada de datos');
const anaAS = B.api(B.links.ana, { op: 'datos' }).datos; // primero Apps Script: crea la pestaña Convocatorias (en la Base real ya existe)
r = await pedir({ k: B.links.ana });
ok(r.st === 200 && r.j.ok && r.j.via === 'worker' && !diferencias(sinTs(anaAS), sinTs(r.j.datos)).length, 'Ana: la misma respuesta que la op datos de Apps Script' + (r.j.ok ? ' ' + JSON.stringify(diferencias(sinTs(anaAS), sinTs(r.j.datos))) : ' → ' + r.txt.slice(0, 200)));
ok(r.j.tiempos && r.j.tiempos.base >= 0 && r.j.tiempos.archivos >= 0 && r.j.tiempos.total >= 0, 'con los tiempos de cada parte (base, archivos, armar, total)');
for (const n of ['ana', 'beto']) { B.api(B.links[n], { op: 'datos' }); const c = await pedir({ k: B.links[n], comparar: true }); ok(c.j.ok && c.j.iguales === true && !('datos' in c.j), n + ' compara con sus permisos: iguales, sin devolver datos'); }
tocarAS = d => { d.fechas[0].venue = 'VENUE-DISTINTO-SECRETO'; }; { const c = await pedir({ k: B.links.ana, comparar: true }); ok(c.j.iguales === false && !/VENUE-DISTINTO/.test(c.txt), 'el equipo también ve solo dónde difiere, sin valores'); } tocarAS = null;
{ const r2 = await rutaDatos(new Request('https://app.cortaproducciones.ar/api/datos', { method: 'POST', body: JSON.stringify({ k: 'x', comparar: true }) }), env, { quien: async () => ({ nombre: 'Integrante', banda: 'La Banda' }), f, id: B.BASE_ID }); ok(r2.status === 403, 'comparar: la banda no'); }

r = await pedir({ k: B.links.tano, comparar: true });
ok(r.j.ok && r.j.iguales === true && r.j.diferencias.length === 0 && r.j.tiempos.appsScript >= 0, 'Tano comparar: iguales en el simulador · ' + r.txt.slice(0, 160));
ok(!('datos' in r.j), 'comparar no devuelve datos');
tocarAS = d => { d.fechas[0].venue = 'VENUE-DISTINTO-SECRETO'; d.fechas[1].staff = []; d.extra = 1; };
r = await pedir({ k: B.links.tano, comparar: true }); tocarAS = null;
ok(r.j.ok && r.j.iguales === false && r.j.diferencias.includes('.fechas[0].venue') && r.j.diferencias.includes('.extra (solo Apps Script)'), 'si difieren, dice dónde: ' + JSON.stringify(r.j.diferencias));
ok(!/VENUE-DISTINTO|Club|Inventad|Prueba/.test(r.txt), 'y no muestra ningún valor');

// como Tano con la clave del respaldo (lo que corre corta-respaldos cada 6 horas)
vm.runInContext("propsP_().setProperty(RESP.clave, 'claveDelRespaldoDePrueba0123456789')", B.ctx);
r = await pedir({ token: 'claveDelRespaldoDePrueba0123456789', comparar: true });
ok(r.j.ok && r.j.iguales === true && r.j.fechas > 0 && r.j.tiempos.base >= 0 && r.j.tiempos.appsScript >= 0, 'con la clave del respaldo: compara como Tano, iguales · ' + r.txt.slice(0, 160));
ok(!('datos' in r.j) && !/Club|Inventad|Prueba|S0\d/.test(r.txt), 'y no devuelve ningún dato');
r = await pedir({ token: 'claveEquivocada0000000000000000000', comparar: true });
ok(r.st === 401 && r.j.error === 'auth', 'con una clave equivocada: 401');
r = await pedir({ token: 'claveDelRespaldoDePrueba0123456789' });
ok(r.st === 401, 'la clave del respaldo sola no baja datos por el Worker (solo sirve para comparar)');
sheetsCaido = true; r = await pedir({ k: B.links.ana }); sheetsCaido = false;
ok(r.st === 502 && r.j.ok === false && r.j.error === 'worker', 'si Google no responde: 502 y la app sigue con Apps Script (no inventa datos)');
ok(diferencias({ a: 1, b: [1, 2] }, { b: [1], a: 1 }).join('|') === '(raíz) (orden de claves)|.b (largo 2 ≠ 1)', 'diferencias: orden de claves y largos');

console.log(res.join('\n')); const fa = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (fa.length ? fa.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - fa.length) + ' pruebas OK'); process.exit(fa.length ? 1 : 0);
