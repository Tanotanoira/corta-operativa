/* Sentry: solo en app.cortaproducciones.ar, sin la clave del link, sin consola, sin usuario. Se simula el dominio
 * real apuntando a la demo y se atrapa lo que se mandaría a Sentry (no sale nada a internet). */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b, { serviceWorkers: 'block' }); // los pedidos del service worker no pasan por route()
  const enviados = [];
  // Sentry manda con keepalive, que Playwright no intercepta: la prueba se engancha al final de beforeSend (evento ya limpio, no sale)
  await c.exposeFunction('__guardarEvento', e => enviados.push(JSON.stringify(e)));
  await c.addInitScript(() => { window.__sentryPrueba = e => window.__guardarEvento(e); });
  await c.route(/ingest\.us\.sentry\.io/, async r => { enviados.push(r.request().postData() || ''); await r.fulfill({ status: 200, body: '{}' }); });
  await c.route('https://app.cortaproducciones.ar/**', async r => {
    const u = new globalThis.URL(r.request().url());
    const resp = await r.fetch({ url: URL + u.pathname + u.search });
    await r.fulfill({ response: resp });
  });
  // en la demo (localhost) no manda nada
  const p0 = await c.newPage(); await p0.goto(URL + '/#k=demodemodemodemodemodemo'); await p0.waitForFunction(() => typeof S !== 'undefined' && S.datos, null, { timeout: 20000 });
  await p0.evaluate(() => setTimeout(() => { throw new Error('error en la demo'); }));
  await p0.waitForTimeout(1500);
  ok(enviados.length === 0, 'en la demo no se manda nada a Sentry');
  await p0.close();
  // "en producción"
  const p = await c.newPage(); p.on('pageerror', () => {});
  await p.goto('https://app.cortaproducciones.ar/#k=CLAVESECRETA1234567890abcd');
  await p.waitForFunction(() => window.Sentry && typeof S !== 'undefined' && S.datos, null, { timeout: 30000 });
  await p.evaluate(() => { console.log('dato privado de la consola DNI 99888777'); setTimeout(() => { throw new Error('falla de prueba con #k=CLAVESECRETA1234567890abcd'); }); });
  for (let i = 0; i < 20 && !enviados.length; i++) await p.waitForTimeout(500);
  const todo = enviados.join('\n');
  ok(enviados.length >= 1 && /falla de prueba/.test(todo), 'en producción el error llega a Sentry');
  ok(!/CLAVESECRETA/.test(todo) && /k=\[oculto\]/.test(todo), 'sin la clave del link: la dirección y el mensaje llegan con k=[oculto]');
  ok(!/99888777|dato privado/.test(todo), 'sin los mensajes de la consola');
  ok(!/"user":\{/.test(todo) && !/ip_address/.test(todo.replace(/"ip_address":null/g, '')), 'sin usuario ni IP');
  ok(!/"type":"replay|replay_event|"spans":\[/.test(todo), 'sin repetición de sesión ni rendimiento');
  await b.close(); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
