/* Lectura nueva (Fase 2, paso 6): apagada de fábrica, solo Tano, se habilita si la comparación da igual,
 * pide "fresco" después de subir cambios y vuelve sola a Apps Script si falla o tarda. /api/datos se simula. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b, { serviceWorkers: 'block' }); const p = await c.newPage(); // con el service worker activo, Safari saltea p.route y /api/datos no se puede simular
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|502|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  const pedidos = []; let modo = 'bien', cmp = { ok: true, iguales: false, diferencias: ['.fechas[0].venue'], tiempos: { worker: { total: 1200 }, appsScript: 3400 } }; let viejos = 0, vieja = false;
  await p.route('**/api/datos', async r => {
    const q = JSON.parse(r.request().postData()); pedidos.push(q);
    if (q.comparar) return r.fulfill({ json: cmp });
    if (modo === 'falla') return r.fulfill({ status: 502, json: { ok: false, error: 'worker' } });
    if (modo === 'cuelga') return; // no contesta nunca
    const j = await (await r.fetch({ url: URL + '/api-demo', postData: JSON.stringify({ op: 'datos', k: q.k }) })).json();
    return r.fulfill({ json: Object.assign(j, { tiempos: { base: 400, archivos: 700, armar: 3, total: 750 }, vieja, via: 'worker' }) });
  });
  p.on('request', q => { if (/api-demo/.test(q.url()) && /"op":"datos"/.test(q.postData() || '')) viejos++; });
  const quieto = async () => { await p.waitForTimeout(150); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 30000 }); };
  const sync = async () => { await p.evaluate(() => sincronizar()); await quieto(); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  ok(pedidos.length === 0 && viejos >= 1, 'de fábrica está apagada: baja por Apps Script');

  await p.evaluate(() => { S.vista = 'panel'; render(); }); await p.waitForSelector('[data-lec="comparar"]'); await p.waitForFunction(() => S.panel && !S.panCargando); await quieto(); await p.waitForTimeout(300); // el Panel se redibuja al terminar de cargar
  ok(await p.isDisabled('[data-lec="usar"]'), 'sin comparar no se puede prender');
  await p.click('[data-lec="comparar"]'); await p.waitForFunction(() => !S.lecCargando && /1 diferencia/.test(document.querySelector('#main').innerText));
  ok(await p.isDisabled('[data-lec="usar"]'), 'si no da igual, sigue bloqueada y dice cuántas diferencias');
  cmp = { ok: true, iguales: true, diferencias: [], tiempos: { worker: { total: 1200 }, appsScript: 3400 } };
  await p.click('[data-lec="comparar"]'); await p.waitForFunction(() => !S.lecCargando && /Iguales/.test(document.querySelector('#main').innerText));
  const t = await p.innerText('#main'); ok(/1,2 s/.test(t) && /3,4 s/.test(t), 'muestra cuánto tardó cada una');
  const tarjeta = (await p.$('[data-lec="comparar"]')); await tarjeta.scrollIntoViewIfNeeded(); await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-lectura-oscuro.png' });
  await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; }); await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-lectura-claro.png' }); await p.evaluate(() => { document.documentElement.dataset.tema = 'oscuro'; });

  pedidos.length = 0; viejos = 0; await p.click('label:has([data-lec="usar"])'); await p.waitForTimeout(300); await quieto();
  ok(pedidos.length === 1 && viejos === 0, 'prendida: baja por la lectura nueva');
  pedidos.length = 0; await sync(); ok(pedidos.length === 1 && pedidos[0].fresco === false, 'sin cambios propios, acepta la copia rápida');
  pedidos.length = 0; await p.evaluate(() => api({ op: 'pushProbar' })); await sync();
  ok(pedidos.length === 1 && pedidos[0].fresco === true, 'después de subir algo, pide lo fresco');
  pedidos.length = 0; await sync(); ok(pedidos[0].fresco === false, 'y una sola vez');

  // llegó algo viejo: se muestra y se vuelve a pedir solo
  await p.evaluate(() => { LEC.espera = 200; }); vieja = true; pedidos.length = 0; await sync(); await p.waitForTimeout(900); vieja = false; await p.waitForTimeout(700); await quieto();
  ok(pedidos.length >= 3 && pedidos[0].fresco === false && pedidos[1].fresco === false && pedidos[2].fresco === true, 'si llega algo viejo, vuelve a pedir solo; si sigue viejo, pide fresco');
  const n0 = pedidos.length; await p.waitForTimeout(700); ok(pedidos.length === n0, 'y cuando llega renovado, para');

  modo = 'falla'; pedidos.length = 0; viejos = 0; await sync();
  ok(pedidos.length === 1 && viejos === 1 && await p.evaluate(() => S.online), 'si falla, baja como siempre');
  await sync(); ok(pedidos.length === 1 && viejos === 2, 'y no insiste por 10 minutos');
  modo = 'bien'; await p.evaluate(() => { LEC.hasta = 0; }); pedidos.length = 0; await p.evaluate(() => { LEC.hasta = Date.now() + 60000; return api({ op: 'pushProbar' }); }); await sync(); await p.evaluate(() => { LEC.hasta = 0; }); await sync();
  ok(pedidos.length === 1 && pedidos[0].fresco === true, 'si subí algo mientras estaba en pausa, al volver pide fresco');
  modo = 'cuelga'; pedidos.length = 0; viejos = 0; await p.evaluate(() => { LEC.hasta = 0; LEC.max = 500; }); await sync();
  ok(pedidos.length === 1 && viejos === 1, 'si se cuelga, corta y baja como siempre');

  modo = 'bien'; cmp = { ok: true, iguales: false, diferencias: ['.x'], tiempos: {} };
  await p.evaluate(() => { S.vista = 'panel'; render(); }); await p.click('[data-lec="comparar"]'); await p.waitForFunction(() => !S.lecCargando && /1 diferencia/.test(document.querySelector('#main').innerText));
  ok(!(await p.evaluate(() => lecturaPrendida())), 'si una comparación deja de dar igual, se apaga sola');
  await p.evaluate(() => { localStorage.setItem('lecturaDirecta', '1'); LEC.hasta = 0; S.datos.yo.esTano = false; }); pedidos.length = 0; viejos = 0; await sync();
  ok(pedidos.length === 0 && viejos === 1, 'a quien no es Tano no se le usa aunque esté prendida');
  // equipo: compara desde Más, sin interruptor
  const p2 = await (await contexto(b, { serviceWorkers: 'block' })).newPage(); p2.on('pageerror', e => errs.push(e.message)); const pe = [];
  await p2.route('**/api/datos', r => { pe.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { ok: true, iguales: true, diferencias: [], tiempos: { worker: { total: 900 }, appsScript: 2500 } } }); });
  await p2.goto(URL + '/#k=otraotraotraotraotraotra'); await p2.waitForFunction(() => S.datos && S.ult && !S.sync, null, { timeout: 20000 }); await p2.evaluate(() => { S.vista = 'mas'; render(); });
  ok(await p2.$('[data-lec="comparar"]') && !(await p2.$('[data-lec="usar"]')), 'el equipo ve la comparación en Más, sin interruptor');
  await p2.click('[data-lec="comparar"]'); await p2.waitForFunction(() => !S.lecCargando && /Iguales/.test(document.querySelector('#main').innerText));
  ok(pe.length === 1 && pe[0].comparar === true, 'compara con su propio link'); await p2.locator('[data-lec="comparar"]').scrollIntoViewIfNeeded(); await p2.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-lectura-equipo.png' });
  await p2.goto('about:blank'); await p2.goto(URL + '/#k=bandabandabandabandabanda'); await p2.click('[data-per="cambiar"]'); await p2.waitForFunction(() => typeof S !== 'undefined' && S.datos && S.datos.yo.banda && !S.sync, null, { timeout: 20000 }); await p2.evaluate(() => { S.vista = 'mas'; render(); });
  ok(!(await p2.$('[data-lec]')), 'la banda no la ve');
  await b.close(); ok(!errs.length, errs.length ? 'errores: ' + errs.join(' | ') : 'Sin errores de consola');
  console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
