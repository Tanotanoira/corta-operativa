/* Prueba de Responsables (detalle del show → Datos → Cambiar): Responsable, 2° y 3° (reemplazo), por fecha o para toda la gira. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 });
  const [suelta, enGira] = await p.evaluate(() => [S.datos.fechas.find(f => !f.gira).id, (S.datos.fechas.find(f => f.gira) || {}).id]);
  const abrirShow = id => p.evaluate(i => { S.show = i; S.tab = 'resumen'; S.vista = ancho() ? 'fechas' : 'show'; render(); }, id);
  await abrirShow(suelta);
  ok(await p.$('[data-rs="abrir"]') !== null, 'Tano ve "Cambiar" en Responsables');
  await p.click('[data-rs="abrir"]');
  const opciones = await p.$$eval('#rs2 option', os => os.map(o => o.textContent));
  ok(opciones.length >= 2, 'elige entre la gente del equipo (' + opciones.slice(1).join(', ') + ')');
  await p.selectOption('#rs2', { index: 1 });
  await c.setOffline(true);
  await p.click('[data-rs="guardar"]'); await p.waitForTimeout(300);
  ok(/3° \(reemplazo\)/.test(await p.innerText('#main')) && /sin subir/.test(await p.innerText('#main')), 'sin señal queda el 3° (⏳ sin subir)');
  await p.screenshot({ path: cap('rs1-responsables') });
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(i => !S.cola.length && (S.datos.fechas.find(f => f.id === i).resp3 || [])[2], suelta, { timeout: 20000 });
  ok(true, 'con señal se sube y queda en la fecha');
  if (enGira) {
    await abrirShow(enGira); await p.click('[data-rs="abrir"]');
    ok(await p.$('#rsGira') !== null && await p.isChecked('#rsGira'), 'en una fecha de gira ofrece aplicarlo a toda la gira');
    await p.selectOption('#rs2', { index: 1 }); await p.click('[data-rs="guardar"]');
    await p.waitForFunction(i => { const f = S.datos.fechas.find(x => x.id === i); return !S.cola.length && S.datos.fechas.filter(x => x.gira === f.gira).every(x => (x.resp3 || [])[2]); }, enGira, { timeout: 20000 });
    ok(true, 'el 3° queda en todas las fechas de la gira');
  }
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
