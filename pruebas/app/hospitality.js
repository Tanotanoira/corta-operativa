/* Prueba del pedido de hospitality (B5): cuenta del staff que va + restricciones, [A COMPLETAR], copiar y exportar (demo). */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  await p.evaluate(() => { S.vista = 'show'; S.show = 'S101'; S.tab = 'resumen'; render(); }); await p.waitForTimeout(300);
  let t = await p.innerText('.card.hosp');
  ok(/Hospitality · 5 comidas/.test(t) && /1 vegetarianas/.test(t), 'Resumen: 5 comidas (el que "No va" no cuenta) y 1 vegetariana');
  ok(/\[A COMPLETAR\] Falta la restricción de Fran Inventado, Beto Ejemplo, Caro Demo, Dani Ficticio/.test(t), 'los que no tienen la restricción cargada van [A COMPLETAR]');
  await p.evaluate(() => { Object.assign(S.datos.alim, { 'fran inventado': { r: 'Otro', d: 'sin lactosa' }, 'beto ejemplo': { r: '', d: '' }, 'caro demo': { r: 'Celíaco', d: '' }, 'dani ficticio': { r: '', d: '' } }); render(); });
  t = await p.innerText('.card.hosp');
  ok(/2 comunes · 1 vegetarianas · 1 sin tacc \(celíacos\) · 1 otras/.test(t) && !/A COMPLETAR/.test(t), 'con todo cargado: comunes, vegetariana, sin TACC y otra');
  const txt = await p.evaluate(() => hospTexto(S.datos.fechas.find(f => f.id === 'S101'), false));
  ok(/Comidas: 5/.test(txt) && /Otras: 1 \(sin lactosa\)/.test(txt) && !/Juana/.test(txt), 'texto para el venue sin nombres');
  ok(/Vegetarianas: 1 · Juana Prueba/.test(await p.evaluate(() => hospTexto(S.datos.fechas.find(f => f.id === 'S101'), true))), 'con nombres solo si se tilda');
  await p.click('.card.hosp [data-hosp="copiar"]'); await p.waitForTimeout(300);
  await p.click('.card.hosp [data-hosp="sheet"]'); await p.waitForSelector('.card.hosp a[href*="demo-hosp-S101"]', { timeout: 10000 });
  ok(true, 'Exportar a Sheets deja el link a la planilla');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
