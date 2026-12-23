/* Prueba de las mejoras de diseño en la demo: Finalizados en Fechas, buscar en todo, Deshacer, borrador, tema en Más. */
const { abrir, contexto, URL, DISP, esCel } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  await p.screenshot({ path: cap('d1-hoy') });

  // barra: Posteos adentro, Finalizados afuera (vive en Fechas)
  const barra = await p.$$eval('#nav button', xs => xs.map(x => x.dataset.v));
  ok(barra.includes('posteos') && !barra.includes('fin'), 'barra: ' + barra.join(', '));
  await p.click('#nav button[data-v="fechas"]'); await p.click('[data-modo="fin"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => S.vista === 'fechas' && S.modo === 'fin' && !!document.querySelector('#main').innerText.match(/Finalizados|finaliz/i)), 'Fechas → Finalizados muestra los finalizados');
  await p.screenshot({ path: cap('d2-finalizados') });
  await p.click('[data-modo=""]');

  // buscar en todo (lupa del header)
  await p.click('#buscarB'); await p.fill('#qTodo', 'teatro'); await p.waitForTimeout(400);
  const grupos = await p.$$eval('#main h2.sec', xs => xs.map(x => x.textContent));
  ok(grupos.includes('Fechas'), 'buscar "teatro" encuentra fechas: ' + grupos.join(', '));
  await p.screenshot({ path: cap('d3-buscar') });
  await p.click('.res-busq [data-show]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !!S.show), 'tocar un resultado abre el show');
  await p.fill('#qTodo', 'zzzz').catch(() => {});

  // Deshacer: sacar a alguien del staff
  const sid = await p.evaluate(() => { const f = S.datos.fechas.find(f => (f.staff || []).some(x => x.nombre)); S.vista = 'show'; S.show = f.id; S.tab = 'staff'; render(); return f.id; });
  await p.waitForTimeout(300);
  const q = await p.$('[data-quitar]');
  if (q) {
    const quien = (await q.getAttribute('data-quitar')).split('|')[1];
    await q.click(); await p.waitForTimeout(200);
    ok(await p.$('#toast .deshacer') !== null, 'sacar a ' + quien + ' no pregunta: muestra "Deshacer"');
    await p.screenshot({ path: cap('d4-deshacer') });
    await p.click('#toast .deshacer'); await quieto();
    ok(await p.evaluate(([id, n]) => S.datos.fechas.find(f => f.id === id).staff.some(x => x.nombre === n), [sid, quien]), 'Deshacer lo vuelve a poner');
  } else ok(false, 'no encontré staff para sacar en ' + sid);

  // Borrador: empezar una alta, recargar, seguir
  await p.evaluate(() => { history.pushState({}, ''); S.vista = 'fechas'; render(); });
  await p.click('[data-al="abrir"]'); await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Borrador Inventado'); await p.fill('#aC0', 'Mendoza');
  await p.reload(); await p.waitForFunction(() => S.datos, null, { timeout: 20000 }); await quieto();
  await p.evaluate(() => { S.vista = 'fechas'; render(); }); await p.click('[data-al="abrir"]'); await p.waitForTimeout(200);
  ok(await p.inputValue('#aArt') === 'Borrador Inventado' && await p.inputValue('#aC0') === 'Mendoza', 'el borrador sobrevive a una recarga');
  await p.click('#toast .deshacer'); await p.waitForTimeout(200);
  ok(!(await p.$('#aArt')) && await p.inputValue('#aC0') === '', '"Empezar de cero" lo borra');
  await p.click('[data-al="cerrar"]'); await p.waitForTimeout(200);

  // tema desde Más
  await p.click('#masB'); await p.waitForTimeout(200);
  const antes = await p.evaluate(() => document.documentElement.dataset.tema || 'oscuro');
  await p.click('#tema'); await p.waitForTimeout(200);
  const despues = await p.evaluate(() => document.documentElement.dataset.tema || 'oscuro');
  ok(antes !== despues, 'modo claro/oscuro desde Más: ' + antes + ' → ' + despues);
  await p.click('#nav button[data-v="hoy"]'); await p.waitForTimeout(200); await p.screenshot({ path: cap('d5-hoy-claro') });

  // Posteos: en PC, lista y detalle juntos
  await p.click('#nav button[data-v="posteos"]'); await p.waitForTimeout(300);
  if (!esCel) ok(await p.$('.split .det .cab') !== null, 'PC: posteos en dos columnas (lista + detalle)');
  await p.screenshot({ path: cap('d6-posteos') });

  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
