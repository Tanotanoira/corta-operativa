/* Prueba de punta a punta en la demo (datos inventados). La corre pruebas/app/correr.js. */
const { abrir, contexto, URL, DISP, motor } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir();
  const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text())); p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => !S.sync && !S.cola.length && !S.datos.fechas.some(f => f.nuevo || f.subido), null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 15000 }); await quieto();
  // Anunciado por fecha en la gira G1
  const an = await p.evaluate(() => gruposTareas().filter(g => g.r === 'Anunciado' && g.shows.some(f => f.gira === 'G1')).map(g => g.shows.length));
  ok(an.length >= 2 && an.every(n => n === 1), 'Anunciado: una tarea por fecha de la gira ' + JSON.stringify(an));
  const otro = await p.evaluate(() => gruposTareas().filter(g => g.r === 'Seguros' && g.shows.some(f => f.gira === 'G1')).map(g => g.shows.length));
  ok(otro.length === 1 && otro[0] > 1, 'Seguros sigue juntando la gira ' + JSON.stringify(otro));
  // fecha suelta → gira existente
  await p.click('#nav button[data-v="fechas"]'); await p.click('[data-al="abrir"]');
  await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Los Ejemplos'); await p.fill('#aF0', '2027-01-09'); await p.fill('#aC0', 'Santa Fe'); await p.fill('#aV0', 'Sala Suelta');
  await p.click('[data-al="guardar"]'); await quieto();
  const s1 = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Sala Suelta').id);
  await p.click('.card[data-show="' + s1 + '"]'); await p.waitForTimeout(200); await p.click('[data-al="agiraAbrir"]'); await p.waitForTimeout(150);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-g1-pasar.png' });
  await p.selectOption('#aGira', 'G1'); await p.click('[data-al="agiraOk"]'); await quieto();
  ok(await p.evaluate(id => S.datos.fechas.find(f => f.id === id).gira === 'G1', s1), s1 + ' pasó a G1 con el mismo ID');
  // otra suelta → gira nueva desde el detalle
  await p.evaluate(() => { S.vista = 'fechas'; render(); }); await p.click('[data-al="abrir"]');
  await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Luna Ficticia'); await p.fill('#aF0', '2027-02-01'); await p.fill('#aC0', 'Neuquén'); await p.fill('#aV0', 'Casa Sur'); await p.click('[data-al="guardar"]'); await quieto();
  const s2 = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Casa Sur').id);
  await p.click('.card[data-show="' + s2 + '"]'); await p.click('[data-al="agiraAbrir"]');
  const opts = await p.$$eval('#aGira option', xs => xs.map(x => x.textContent));
  ok(opts.length === 1 && /nueva/.test(opts[0]), 'para Luna Ficticia solo ofrece gira nueva (no la de otro artista): ' + JSON.stringify(opts));
  await p.fill('#aGNom', 'Gira Patagonia'); await p.click('[data-al="agiraOk"]'); await quieto();
  const g2 = await p.evaluate(id => { const f = S.datos.fechas.find(x => x.id === id); const g = S.datos.giras[f.gira]; return g && g.nombre + ' ' + g.gid; }, s2);
  ok(/^Gira Patagonia G\d+$/.test(g2 || ''), s2 + ' arrancó la gira nueva: ' + g2);
  // sin señal: suelta → traer desde "Sumar fecha"
  await p.evaluate(() => { S.vista = 'fechas'; render(); }); await p.click('[data-al="abrir"]');
  await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Luna Ficticia'); await p.fill('#aF0', '2027-02-03'); await p.fill('#aC0', 'Bariloche'); await p.fill('#aV0', 'Refugio'); await p.click('[data-al="guardar"]'); await quieto();
  const s3 = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Refugio').id), gid2 = g2.split(' ').pop();
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.click('[data-modo="gira"]'); await p.click('[data-al="sumar"][data-gid="' + gid2 + '"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-g2-traer.png', fullPage: true });
  await p.click('[data-al="traer"][data-id="' + s3 + '"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(([id, g]) => S.datos.fechas.find(f => f.id === id).gira === g && S.cola.length === 1, [s3, gid2]), 'sin señal: ' + s3 + ' ya se ve en la gira, 1 por subir');
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto();
  ok(await p.evaluate(([id, g]) => S.datos.fechas.find(f => f.id === id).gira === g, [s3, gid2]), 'con señal: quedó en la gira');
  // gira nueva sin señal desde una fecha, y descartarla devuelve la fecha a suelta
  await p.click('[data-al="abrir"]'); await p.click('[data-al-modo="fecha"]').catch(() => {});
  await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Los Ejemplos'); await p.fill('#aC0', 'Tigre'); await p.fill('#aV0', 'Muelle'); await p.click('[data-al="guardar"]'); await quieto();
  const s4 = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Muelle').id);
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.evaluate(() => { S.modo = ''; render(); }); await p.click('.card[data-show="' + s4 + '"]'); await p.click('[data-al="agiraAbrir"]'); await p.selectOption('#aGira', ''); await p.fill('#aGNom', 'Gira Delta'); await p.click('[data-al="agiraOk"]'); await p.waitForTimeout(300);
  const gtmp = await p.evaluate(id => S.datos.fechas.find(f => f.id === id).gira, s4);
  await p.evaluate(() => { S.vista = 'fechas'; S.modo = 'gira'; render(); }); await p.click('[data-al="descartar"][data-id="' + gtmp + '"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(id => !S.datos.fechas.find(f => f.id === id).gira && !S.cola.length, s4), 'descartar la gira nueva deja ' + s4 + ' suelta otra vez');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
