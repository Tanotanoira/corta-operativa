/* Prueba de B6: posteo atado a "Anunciado" (Programar anuncio desde el show, al publicar se marca solo, Deshacer). */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  const anunciado = () => p.evaluate(() => pendientes(S.datos.fechas.find(f => f.id === 'S101')).find(x => x.r === 'Anunciado').ok);
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  ok(!(await anunciado()), 'S101 arranca sin anunciar');
  await p.evaluate(() => { S.vista = 'show'; S.show = 'S101'; S.tab = 'resumen'; render(); }); await p.waitForTimeout(300);
  await p.click('[data-p="abrir"][data-i="Anunciado"]'); await p.waitForTimeout(300);
  await p.click('[data-po="anuncio"]'); await p.waitForTimeout(400);
  ok(await p.$eval('#pS', s => s.value) === 'S101' && await p.$eval('#pAn', i => i.checked) && await p.$eval('#pC', i => i.value) === 'Los Ejemplos', '"Programar anuncio" abre el posteo con el show, el tilde y la cuenta');
  await p.click('[data-po="guardar"]'); await quieto();
  const pid = await p.evaluate(() => S.post);
  ok(/^P\d+$/.test(pid) && await p.evaluate(i => posteosVista().find(x => x.id === i).anuncio, pid), 'se guarda como anuncio (' + pid + ')');
  await p.click('[data-po="publicado"]'); await quieto();
  ok(await anunciado(), 'al marcarlo publicado, S101 queda Anunciado');
  ok(/quedó como Anunciado/.test(await p.innerText('#toast')), 'avisa con Deshacer');
  await p.click('#toast .deshacer'); await quieto();
  ok(!(await anunciado()) && await p.evaluate(i => posteosVista().find(x => x.id === i).estado, pid) === 'Programado', 'Deshacer vuelve las dos cosas');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
