/* Prueba de "Pago a todos": entrar desde Finalizados, tildar a cada uno (también sin señal), completado solo al tildar a todos, y a mano. */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  // Finalizados → tocar el show → Pago a todos
  await p.evaluate(() => { S.vista = 'fin'; render(); }); await p.waitForTimeout(300);
  await p.click('[data-fin="S090"], .fin [data-x="S090"], [data-c="abrirFin"][data-x="S090"]').catch(async () => { await p.evaluate(() => { S.finAb = 'S090'; render(); }); });
  await p.waitForTimeout(300);
  let boton = await p.$('[data-pt="abrir"][data-x="S090"]');
  if (!boton) { await p.evaluate(() => { S.liqId = 'S090'; S.liqTab = 'balance'; S.vista = 'liq'; render(); }); await p.waitForTimeout(200); boton = await p.$('[data-pt="abrir"][data-x="S090"]'); }
  ok(!!boton, 'hay un botón "Pago a todos" para entrar');
  await boton.click(); await p.waitForSelector('[data-pt="tic"]', { timeout: 10000 });
  let t = await p.innerText('#main');
  ok(/0 de 4/.test(t) && /Juana Prueba/.test(t) && /Persona Demo/.test(t) && /Pendiente/.test(t), 'lista: staff que fue, banda y Tano (0 de 4, Pendiente)');
  await p.click('[data-pt="tic"][data-n="Fran Inventado"]'); await quieto();
  ok(/1 de 4/.test(await p.innerText('#main')), 'tildar a uno');
  await c.setOffline(true);
  await p.click('[data-pt="tic"][data-n="Juana Prueba"]'); await p.waitForTimeout(300);
  t = await p.innerText('#main');
  ok(/2 de 4/.test(t) && /⏳/.test(t), 'sin señal también (queda ⏳)');
  await c.setOffline(false); await p.evaluate(() => sincronizar()); await quieto();
  await p.click('[data-pt="tic"][data-n="Beto Ejemplo"]'); await p.click('[data-pt="tic"][data-n="Persona Demo"]'); await quieto();
  await p.click('[data-pt="recargar"]'); await p.waitForTimeout(800);
  t = await p.innerText('#main');
  ok(/4 de 4/.test(t) && /Estado de pago\s*Pagado/.test(t), 'al tildar a todos queda Pagado solo');
  await p.click('[data-pt="estado"][data-v="Pendiente"]'); await quieto();
  ok(/Estado de pago\s*Pendiente/.test(await p.innerText('#main')), 'Tano lo puede volver a pendiente a mano');
  await p.click('[data-pt="estado"][data-v="Pagado"]'); await quieto();
  ok(/Estado de pago\s*Pagado/.test(await p.innerText('#main')), 'y marcarlo completado a mano');
  await p.click('[data-pt="volver"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => S.vista) !== 'pagos', 'Volver sale de la lista');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
