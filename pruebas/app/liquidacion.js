/* Prueba de la liquidación en la app (Balance · Gastos · Ingresos · Reparto) y "Pago a todos". */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 });
  const id = await p.evaluate(() => S.datos.fechas[0].id);
  await p.evaluate(i => { S.show = i; S.tab = 'resumen'; S.vista = ancho() ? 'fechas' : 'show'; render(); }, id);
  ok(await p.$('[data-lq="abrir"]') !== null, 'el show tiene el botón Liquidación (Tano)');
  await p.click('[data-lq="abrir"]');
  const carga = async (tab, campos) => {
    await p.click('[data-lq="tab"][data-x="' + tab + '"]'); await p.click('[data-lq="nuevo"]');
    for (const k of Object.keys(campos)) { if (k === '#lqModo') await p.selectOption(k, campos[k]); else await p.fill(k, campos[k]); }
    await p.click('[data-lq="guardar"]'); await p.waitForTimeout(150);
  };
  await c.setOffline(true);
  await carga('Ingreso', { '#lqCon': 'Cachet', '#lqMonto': '1.500.000' });
  await carga('Gasto', { '#lqCon': 'Sonido', '#lqMonto': '300000' });
  await p.click('[data-lq="tab"][data-x="Reparto"]'); await p.click('[data-lq="nuevo"]');
  await p.fill('#lqPer', 'Otra Persona'); await p.fill('#lqRol', 'Banda'); await p.selectOption('#lqModo', 'fijo'); await p.selectOption('#lqModo', '%'); // cambiar el modo re-dibuja el form sin perder lo escrito
  ok(await p.inputValue('#lqPer') === 'Otra Persona', 'cambiar "Cómo" no borra lo escrito');
  await p.fill('#lqMonto', '50'); await p.click('[data-lq="guardar"]'); await p.waitForTimeout(150);
  const rep = await p.innerText('#main');
  ok(/600\.000/.test(rep), 'el 50% del resultado da $ 600.000 (sin señal)');
  await p.click('[data-lq="hecho"]'); await p.waitForTimeout(150);
  await p.click('[data-lq="tab"][data-x="balance"]');
  const bal = await p.innerText('#main');
  ok(/1\.500\.000/.test(bal) && /300\.000/.test(bal) && /1\.200\.000/.test(bal), 'balance: ingresos, gastos y resultado');
  ok(/1 de 1/.test(bal), '"Pago a todos" cuenta los tildados');
  await p.screenshot({ path: cap('lq1-balance') });
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(i => !S.cola.length && (S.datos.liq[i] || []).length === 3, id, { timeout: 20000 });
  ok(true, 'con señal se sube todo');
  await p.click('[data-lq="exportar"]'); await p.waitForSelector('a[href*="demo-liq-"]', { timeout: 15000 });
  ok(true, 'exportar a Sheets deja el link de la planilla');
  await p.click('[data-lq="tab"][data-x="Gasto"]'); await p.click('[data-lq="editar"]'); await p.fill('#lqMonto', 'abc'); await p.click('[data-lq="guardar"]');
  ok(/solo el número/.test(await p.innerText('#main')), 'un monto que no es número avisa al lado del campo');
  await p.click('[data-lq="cancelar"]');
  await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; render(); }); await p.screenshot({ path: cap('lq2-claro') });
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
