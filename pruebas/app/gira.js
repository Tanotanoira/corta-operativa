/* Prueba del modo gira en Hoy: tildar pasos a mano, cambiar un horario desde Hoy, links de la banda y la vista de un integrante (solo lectura). */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async (pg) => { pg = pg || p; await pg.waitForTimeout(300); await pg.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await pg.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  const fecha = await p.evaluate(() => S.datos.fechas.find(f => f.id === 'S101').fecha);
  await p.evaluate(f => { S.vista = 'hoy'; S.hoyDia = f; render(); }, fecha); await p.waitForTimeout(300);
  const n = (await p.$$('.gpaso')).length;
  ok(n >= 3 && (await p.$$('.gpaso [data-gp="tic"]')).length === n, 'Hoy muestra los pasos del día con tilde (' + n + ')');
  const primero = await p.$eval('.gpaso .gq b', x => x.textContent);
  await p.click('.gpaso [data-gp="tic"]'); await quieto();
  ok(await p.$('.gpaso.hecho') !== null && new RegExp('1 de ' + n + ' hechos').test(await p.innerText('#main')), 'tildar a mano el primero: ' + primero);
  ok(await p.evaluate(() => Object.keys(S.datos.pasos.S101 || {}).length) === 1, 'queda guardado en la Base');
  // cambiar horario
  await p.click('.gpaso:nth-child(2) [data-gp="hora"]'); await p.fill('#ghHora', '17:45'); await p.click('[data-gp="guardar"]'); await quieto();
  ok(/17:45/.test(await p.innerText('.gpasos')), 'cambiar el horario desde Hoy');
  // links de la banda
  await p.evaluate(() => { S.vista = 'banda'; S.bdArt = 'Los Ejemplos'; render(); }); await p.waitForTimeout(800);
  await p.fill('#bdNom', 'Integrante Demo'); await p.click('[data-gp="sumar"]'); await p.waitForTimeout(800);
  ok(/Link de Integrante Demo/.test(await p.innerText('#main')) && await p.$('[data-copiar*="#k=banda"]') !== null, 'Más → Banda: link para un integrante');
  // vista del integrante
  const q = await c.newPage(); q.on('pageerror', e => errs.push(e.message));
  await q.goto(URL + '/#k=bandabandabandabandabanda'); await q.click('[data-per="cambiar"]'); await q.waitForFunction(() => typeof S !== 'undefined' && S.datos && S.datos.yo.banda && S.ult, null, { timeout: 20000 }); await q.waitForTimeout(500);
  const nav = await q.$$eval('#nav button', xs => xs.map(x => x.dataset.v));
  ok(nav.join(',') === 'hoy,fechas', 'el integrante ve solo Hoy y Fechas: ' + nav.join(','));
  ok(await q.evaluate(() => S.datos.fechas.every(f => f.artista === 'Los Ejemplos' && !f.staff.length && !f.contactos.length)), 'solo su banda, sin staff ni contactos');
  await q.evaluate(f => { S.vista = 'hoy'; S.hoyDia = f; render(); }, fecha); await q.waitForTimeout(300);
  ok((await q.$$('[data-gp="tic"], [data-gp="hora"]')).length === 0 && await q.$('.gpaso.hecho') !== null, 've los pasos tildados pero no edita');
  await q.evaluate(() => { S.vista = 'show'; S.show = 'S101'; S.tab = 'resumen'; render(); }); await q.waitForTimeout(300);
  ok(await q.$('[data-tab="staff"]') === null && await q.$('[data-tab="hoja"]') !== null, 'en el show: sin pestaña Staff, con Hoja');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
