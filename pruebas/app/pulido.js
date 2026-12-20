/* Prueba del pulido: "Qué cambió desde tu última entrada", clima en Hoy (Open-Meteo simulado) y link de avance para el venue. */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b);
  // Open-Meteo simulado dentro de la página (en WebKit, con service worker, page.route no ve estos pedidos)
  await c.addInitScript(() => {
    const orig = window.fetch.bind(window); window.__clima = 0;
    window.fetch = (u, o) => {
      const t = String(u && u.url || u);
      if (/geocoding-api\.open-meteo\.com/.test(t)) { window.__clima++; return Promise.resolve(new Response(JSON.stringify({ results: [{ name: 'Ciudad Demo', admin1: 'Buenos Aires', country_code: 'AR', population: 100000, latitude: -34.6, longitude: -58.4 }] }), { headers: { 'Content-Type': 'application/json' } })); }
      if (/\/\/api\.open-meteo\.com/.test(t)) { const d = new URL(t).searchParams.get('start_date'); return Promise.resolve(new Response(JSON.stringify({ daily: { time: [d], temperature_2m_max: [31.4], temperature_2m_min: [19.2], precipitation_probability_max: [60], wind_speed_10m_max: [24], weather_code: [63] } }), { headers: { 'Content-Type': 'application/json' } })); }
      return orig(u, o);
    };
  });
  const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  ok(!(await p.$('.card.cambios')), 'la primera vez no muestra cambios (solo guarda la foto)');
  // simular que la última vez S101 estaba "A confirmar", Juana sin confirmar y había otra fecha
  await p.evaluate(async () => {
    const f = fotoDatos(S.datos), x = f.S101;
    x.e = 'A confirmar'; x.st = x.st.map(s => s.startsWith('Sonidista|Juana Prueba|') ? 'Sonidista|Juana Prueba|Pendiente' : s);
    f.S999 = { v: 'Club Viejo', a: 'Los Ejemplos', fe: '', e: 'Confirmado', r: '', st: [], ok: [], hj: '' };
    await DB.set('fotoVista', f); S.ult = null; await sincronizar();
    S.vista = 'hoy'; render();
  });
  await quieto();
  const t = await p.innerText('.card.cambios');
  ok(/Teatro Demo · Los Ejemplos: A confirmar → Confirmado/.test(t), 'avisa el cambio de estado: ' + t.split('\n')[1]);
  ok(/Juana Prueba en Sonidista → confirmó/.test(t), 'avisa quién confirmó');
  ok(/Club Viejo · Los Ejemplos ya no está en tus fechas/.test(t), 'avisa la fecha que ya no está');
  await p.click('[data-cm="listo"]'); await p.waitForTimeout(300);
  ok(!(await p.$('.card.cambios')), '"Listo, visto" la saca');
  await p.evaluate(async () => { S.ult = null; await sincronizar(); render(); }); await quieto();
  ok(!(await p.$('.card.cambios')), 'y no vuelve si no cambió nada');
  // clima: el próximo show
  await p.waitForSelector('.card.clima', { timeout: 10000 });
  const cl = await p.innerText('.card.clima');
  ok(/31°/.test(cl) && /19°/.test(cl) && /Lluvia 60%/.test(cl) && /ojo si es al aire libre/.test(cl), 'clima del show en Hoy: ' + cl.replace(/\n/g, ' '));
  const n = await p.evaluate(() => window.__clima); await c.setOffline(true); await p.evaluate(() => render()); await p.waitForTimeout(400);
  ok(await p.$('.card.clima') !== null && await p.evaluate(() => window.__clima) === n, 'sin señal queda el último clima guardado');
  await c.setOffline(false);
  // avance
  await p.evaluate(() => { S.vista = 'show'; S.show = 'S101'; S.tab = 'resumen'; render(); }); await p.waitForTimeout(300);
  await p.click('[data-avc="link"]'); await p.waitForSelector('[data-copiar*="/avance/aaaa"]', { timeout: 10000 });
  ok(true, 'Link para el venue: arma el link de solo lectura');
  await p.click('[data-avc="renovar"]'); await p.waitForSelector('[data-copiar*="/avance/bbbb"]', { timeout: 10000 });
  ok(true, 'Renovar da un link nuevo');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
