/* Prueba de B7: botón Recibo en la liquidación (pago a una persona) y en la seña cobrada (demo). */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await p.waitForTimeout(500);
  await p.evaluate(() => {
    (S.datos.liq = S.datos.liq || {}).S101 = [{ id: 'L-rec1', show: 'S101', tipo: 'Reparto', persona: 'Juana Prueba', rol: 'Sonidista', monto: 50000, modo: 'fijo', moneda: 'ARS', rev: 1, orden: 1 },
      { id: 'L-rec2', show: 'S101', tipo: 'Gasto', concepto: 'Peajes', monto: 12000, modo: 'fijo', rev: 1, orden: 2 }];
    S.liqId = 'S101'; S.liqTab = 'Reparto'; S.vista = 'liq'; render();
  });
  await p.waitForTimeout(300);
  ok(await p.$('[data-rec="pago"][data-x="L-rec1"]') !== null, 'Reparto: botón Recibo en el pago a Juana');
  await p.evaluate(() => { S.liqTab = 'Gasto'; render(); }); await p.waitForTimeout(200);
  ok(await p.$('[data-rec="pago"][data-x="L-rec2"]') === null, 'un gasto sin persona no tiene recibo');
  await p.evaluate(() => { S.liqTab = 'Reparto'; render(); }); await p.waitForTimeout(200);
  await p.click('[data-rec="pago"][data-x="L-rec1"]'); await p.waitForSelector('a[href*="demo-recibo-L-rec1"]', { timeout: 10000 });
  ok(/Recibo R-2026-0001 listo. Ojo: faltan datos de Corta \(CUIT\)/.test(await p.innerText('#toast')), 'arma el recibo numerado y avisa si faltan datos de Corta');
  await p.evaluate(() => { const f = S.datos.fechas.find(x => x.id === 'S101'); f.plata = { sena: 100000, senaVence: '', senaCob: '2026-12-01', saldo: 200000, saldoVence: '', saldoCob: '', moneda: 'ARS', v: 'Parcial' }; S.vista = 'show'; S.show = 'S101'; S.tab = 'resumen'; render(); });
  await p.waitForTimeout(300);
  ok(await p.$('[data-rec="cobro"][data-x="sena"]') !== null && await p.$('[data-rec="cobro"][data-x="saldo"]') === null, 'comprobante solo para lo cobrado (seña sí, saldo todavía no)');
  await p.click('[data-rec="cobro"][data-x="sena"]'); await p.waitForSelector('a[href*="demo-recibo-sena"]', { timeout: 10000 });
  ok(true, 'comprobante de cobro de la seña');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
