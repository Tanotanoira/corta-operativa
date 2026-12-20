/* Prueba de B3: Panel de Tano (números, barras, detalle al tocar, datos de la Base). */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await p.waitForTimeout(500);
  await p.evaluate(() => { S.vista = 'mas'; render(); }); await p.waitForTimeout(200);
  await p.click('[data-v="panel"]'); await p.waitForFunction(() => S.panel && S.panel.anio, null, { timeout: 15000 }); await p.waitForTimeout(300);
  const t = await p.innerText('#main');
  ok(/\$ 4\.200\.000/.test(t) && /resultado Corta 2026/.test(t), 'resultado del año desde el Resumen');
  ok(/pendientes vencidos/.test(t) && /staff sin cubrir/.test(t) && /cobros vencidos o por vencer/.test(t) && /listo en promedio/.test(t), 'los números de la operativa');
  ok((await p.$$('.pbar')).length >= 3, 'barras de shows por mes y por artista');
  ok(/VELOCIDAD|Velocidad/.test(t) && /Abrir o actualizar \(mediana de \d+\)/.test(t), "Panel: velocidad de abrir/actualizar medida en este dispositivo");
  await p.click('[data-pn="prob"]'); await p.waitForTimeout(200);
  ok(/Conflicto · staff/.test(await p.innerText('#main')), 'tocar el número abre el detalle (problemas de sincronización)');
  await p.click('[data-pn="staff"]'); await p.waitForTimeout(200);
  ok(await p.$('.card.pdet [data-show]') !== null, 'staff sin cubrir lleva a los shows');
  await c.setOffline(true); await p.evaluate(() => { S.panel = null; S.panLeido = false; S.vista = 'panel'; render(); }); await p.waitForTimeout(600);
  ok(/4\.200\.000/.test(await p.innerText('#main')), 'sin señal muestra lo último guardado');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
