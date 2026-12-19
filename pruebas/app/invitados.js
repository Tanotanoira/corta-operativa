/* Prueba de la pestaña Invitados del show (demo): dos listas A→Z, alta, edición, sacar con Deshacer, sin señal, copiar y exportar. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  const nombres = lista => p.$$eval('.col-inv', (cs, l) => { const col = cs.find(x => x.querySelector('h2').textContent.startsWith(l)); return col ? [...col.querySelectorAll('.fila-inv .t1')].map(x => x.childNodes[0].textContent.trim()) : []; }, lista);
  const cuenta = lista => p.$$eval('.col-inv h2', (hs, l) => (hs.find(h => h.textContent.startsWith(l)) || {}).textContent || '', lista);
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();

  await p.evaluate(() => { const f = S.datos.fechas.find(x => x.id === 'S101'); document.querySelector('[data-show="S101"]') ? document.querySelector('[data-show="S101"]').click() : (S.vista = 'show', S.show = f.id, render()); });
  await p.waitForTimeout(300); await p.click('[data-tab="invitados"]'); await p.waitForTimeout(300);
  ok(JSON.stringify(await nombres('Invitados')) === JSON.stringify(['Diego Ficticio', 'Lucía Inventada']), 'Invitados de la A a la Z: ' + (await nombres('Invitados')).join(', '));
  ok(/3 personas/.test(await cuenta('Invitados')) && /2 personas/.test(await cuenta('Prensa')), 'cuenta personas con acompañantes: ' + (await cuenta('Invitados')) + ' / ' + (await cuenta('Prensa')));
  await p.screenshot({ path: cap('i1-lista') });

  // alta
  await p.click('[data-iv="nuevo"][data-lista="Invitados"]'); await p.fill('#iNom', 'Abril   Nueva'); await p.selectOption('#iAc', '2'); await p.fill('#iDe', 'Management');
  await p.screenshot({ path: cap('i2-form') });
  await p.click('[data-iv="guardar"]'); await quieto();
  ok((await nombres('Invitados'))[0] === 'Abril Nueva' && /6 personas/.test(await cuenta('Invitados')), 'alta: queda primera (A→Z) y suma 3 personas');

  // edición: Diego no va
  const diego = await p.$eval('.fila-inv', el => el.closest('.card').querySelectorAll('.fila-inv')[1].dataset.id);
  await p.click('[data-iv="editar"][data-id="' + diego + '"]'); await p.selectOption('#iEs', 'No va'); await p.click('[data-iv="guardar"]'); await quieto();
  ok(await p.$('.fila-inv.apagada') !== null && /5 personas/.test(await cuenta('Invitados')), '"No va" queda tachado y no cuenta');

  // sacar con Deshacer
  const lucia = await p.evaluate(() => S.datos.invitados.S101.find(x => x.nombre === 'Lucía Inventada').id);
  await p.click('[data-iv="editar"][data-id="' + lucia + '"]'); await p.click('[data-iv="sacar"]'); await p.waitForTimeout(200);
  ok(await p.$('#toast .deshacer') !== null, 'sacar no pregunta: muestra "Deshacer"'); await quieto();
  ok(!(await nombres('Invitados')).includes('Lucía Inventada'), 'Lucía sale de la lista');
  await p.click('#toast .deshacer'); await quieto();
  ok((await nombres('Invitados')).includes('Lucía Inventada'), 'Deshacer la vuelve a poner');

  // prensa sin señal
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.click('[data-iv="nuevo"][data-lista="Prensa"]'); await p.fill('#iNom', 'Bruno Prensa'); await p.fill('#iDe', 'Diario Inventado'); await p.click('[data-iv="guardar"]'); await p.waitForTimeout(400);
  ok((await nombres('Prensa')).join() === 'Bruno Prensa,Carla Ejemplo' && await p.$('.fila-inv .chip.warn') !== null, 'sin señal: la acreditación se ve con ⏳ y en orden');
  await p.screenshot({ path: cap('i3-sin-senal') });
  if (DISP !== 'iphone') { // el portapapeles en WebKit pide permiso de usuario
    await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await p.click('[data-iv="copiar"]'); await p.waitForTimeout(200);
    const txt = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(/INVITADOS \(\d+\)\n• Abril Nueva \+2\n• Lucía Inventada \+1/.test(txt) && /PRENSA/.test(txt) && !/Diego/.test(txt), 'Copiar lista anda sin señal (A→Z, sin los que no van)');
  }
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto();
  ok(await p.evaluate(() => S.datos.invitados.S101.some(x => x.nombre === 'Bruno Prensa')), 'al volver la señal se sube solo');

  // exportar
  await p.click('[data-iv="exportar"]'); await p.waitForSelector('a.btn[href*="spreadsheets"]', { timeout: 15000 });
  ok(true, 'Exportar a Sheets deja el botón "Abrir la planilla"');
  await p.screenshot({ path: cap('i4-exportada') });
  await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; render(); }); await p.screenshot({ path: cap('i5-claro') });

  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
