/* Prueba del setlist por show (Hoja → Setlist): pegar, ordenar, bis, guardar sin señal, copiar de otro show y el PDF como el ejemplo. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
const LISTA = ['Descansar', 'Cable a tierra', 'Punki fashon', 'Me muero', 'Tan fácil', 'Tu pollera', 'Chica garronera', 'Una lapicera clavada en el corazón', 'Su vida',
  'Ángel de la guarda', 'No quiere mi amor', 'Johnny B. Goode', 'Pequeño RNR', 'Ya fue', 'No pares', 'Bis', 'Borracho', 'Dámelo'];
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 });
  const [id, otro] = await p.evaluate(() => { const fs = S.datos.fechas.filter(f => f.artista === S.datos.fechas[0].artista); return [fs[0].id, (fs[1] || fs[0]).id]; });
  await p.evaluate(i => { S.show = i; S.tab = 'hoja'; S.vista = ancho() ? 'fechas' : 'show'; render(); }, id);
  await p.click('[data-sl="editar"]');
  await p.fill('#slPegar', LISTA.map((t, k) => (k < 9 ? '0' : '') + (k + 1) + '. ' + t).join('\n').replace(/\d+\. Bis/, 'Bis'));
  await p.click('[data-sl="pegar"]');
  ok(await p.locator('[data-slt]').count() === 17, 'pegar una lista entera (con números y la palabra "Bis") deja 17 canciones');
  ok(await p.isChecked('[data-slb="15"]') && !(await p.isChecked('[data-slb="14"]')), 'lo que va después de "Bis" queda marcado como bis');
  await p.click('[data-sl="baja"][data-k="0"]');
  ok(await p.inputValue('[data-slt="0"]') === 'Cable a tierra', 'las flechas cambian el orden');
  await p.click('[data-sl="sube"][data-k="1"]');
  await c.setOffline(true);
  await p.click('[data-sl="guardar"]'); await p.waitForTimeout(300);
  ok((await p.innerText('.setlist')).includes('sin subir') && await p.locator('.sl-lista li:not(.sl-bis)').count() === 17, 'sin señal se guarda y se ve (⏳ sin subir)');
  ok(await p.locator('.sl-bis').count() === 1, 'el bis va separado con una raya');
  await p.screenshot({ path: cap('sl1-setlist') });
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(i => S.datos.setlists && S.datos.setlists[i] && !S.cola.length, id, { timeout: 20000 });
  ok(true, 'con señal se sube a la Base');
  // PDF como el ejemplo
  const r = await p.evaluate(async i => { const doc = await setlistPdf(S.datos.fechas.find(f => f.id === i), true); return { n: doc.getNumberOfPages(), t: doc.output(), tam: [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()] }; }, id);
  ok(Math.round(r.tam[0]) === 595 && Math.round(r.tam[1]) === 842, 'A4 vertical');
  ok(r.n === 2 && /\(1 \/ 2\)/.test(r.t) && /\(2 \/ 2\)/.test(r.t), 'dos hojas con "1 / 2" y "2 / 2"');
  ok(/EN .*\d\d\/\d\d\)/.test(r.t) && /\(01\.\)/.test(r.t) && /\(17\.\)/.test(r.t), 'encabezado ARTISTA EN CIUDAD DD/MM y numeración 01. a 17.');
  ok(/\(09\.\)[\s\S]*\(2 \/ 2\)|\(2 \/ 2\)[\s\S]*\(09\.\)/.test(r.t) && r.t.indexOf('(09.)') > r.t.indexOf('(2 / 2)'), 'pasa de hoja en la canción 9 (la 8 ocupa dos renglones)');
  ok(/\(CORAZ.N\)|EN EL CORAZ/.test(r.t), 'el título largo se corta en dos renglones');
  // copiar a otro show
  if (otro !== id) {
    await p.evaluate(i => { S.show = i; S.tab = 'hoja'; render(); }, otro);
    ok(await p.$('[data-sl="copiar"]') !== null, 'en otro show del mismo artista ofrece copiar el último');
    await p.click('[data-sl="copiar"]'); ok(await p.locator('[data-slt]').count() === 17, 'copiar trae la lista para revisar');
    await p.click('[data-sl="cancelar"]');
  }
  await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; render(); }); await p.screenshot({ path: cap('sl2-claro') });
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
