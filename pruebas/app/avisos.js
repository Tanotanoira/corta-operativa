/* Prueba de Avisos push (Más → Avisos) en la demo y de abrir un show desde un aviso (/#show=…). */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  if (DISP !== 'iphone') { try { await c.grantPermissions(['notifications'], { origin: URL }); } catch (e) {} }
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET|push service|incognito|AbortError|Registration failed/i.test(m.text()) && errs.push(m.text()));
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 });
  await p.click('#masB'); await p.click('[data-v="avisos"]'); await p.waitForTimeout(200);
  const txt = await p.innerText('#main');
  if (DISP === 'iphone') ok(/Agregar a inicio/.test(txt), 'en iPhone sin instalar explica que primero hay que instalar la app');
  else {
    ok(await p.$('[data-av="on"]') !== null, 'ofrece activar los avisos');
    await p.click('[data-av="on"]');
    await p.waitForFunction(() => !S.avOcupado, null, { timeout: 20000 });
    const on = await p.evaluate(() => !!(avCfg() && avCfg().on)), t2 = await p.innerText('body');
    // el navegador de prueba a veces no tiene servicio de push: en ese caso tiene que avisar, no romperse
    ok(on ? (await p.$('[data-avt="asignado"]')) !== null && (await p.$('[data-avt="cobro"]')) !== null : /No se pudieron activar/.test(t2), on ? 'activa y muestra qué avisos (Tano ve también cobros)' : 'sin servicio de push avisa que no se pudo');
    if (on) {
      await p.uncheck('[data-avt="posteo"]'); await p.waitForTimeout(300);
      ok(await p.evaluate(() => avCfg().tipos.posteo === false), 'apagar un tipo queda guardado');
      await p.click('[data-av="probar"]'); await p.waitForTimeout(800);
      ok(/te llega/.test(await p.innerText('body')), 'probar aviso responde');
    }
  }
  await p.screenshot({ path: cap('av1-avisos') });
  // abrir un show desde un aviso
  const id = await p.evaluate(() => S.datos.fechas[0].id);
  await p.goto(URL + '/#show=' + id); await p.reload(); await p.waitForFunction(i => S.show === i && (S.vista === 'show' || S.vista === 'fechas'), id, { timeout: 20000 });
  ok(true, 'abrir la app desde un aviso lleva al show');
  ok(!/show=/.test(await p.evaluate(() => location.hash)), 'y limpia la dirección');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
