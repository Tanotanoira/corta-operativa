/* Prueba de Convocatorias (Más → Convocatorias): triage de lo que trae la búsqueda semanal y carga a mano. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 });
  await p.click('#masB');
  ok(/1 nuevas/.test(await p.innerText('[data-v="conv"]')), 'Más avisa cuántas convocatorias nuevas hay');
  await p.click('[data-v="conv"]'); await p.waitForTimeout(150);
  const t = await p.innerText('#main');
  ok(/Festival Inventado/.test(t) && /Cierra en 5 días/.test(t), 'muestra la nueva con cuánto falta para el cierre');
  await c.setOffline(true);
  await p.click('[data-cv="estado"][data-cvv="Para postular"]'); await p.waitForTimeout(200);
  ok(/Para postular/.test(await p.innerText('.conv')) && /⏳/.test(await p.innerText('#main')), 'sin señal se marca "Para postular"');
  await p.click('[data-cv="nueva"]'); await p.click('[data-cv="guardar"]');
  ok(/Falta el nombre/.test(await p.innerText('#main')), 'sin nombre avisa al lado del campo');
  await p.fill('#cvNom', 'Feria de Prueba'); await p.fill('#cvLink', 'https://example.com/feria'); await p.check('[data-cva]'); await p.click('[data-cv="guardar"]'); await p.waitForTimeout(200);
  ok(/Feria de Prueba/.test(await p.innerText('#main')), 'cargar una a mano, con artista');
  await p.screenshot({ path: cap('cv1-convocatorias') });
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(() => !S.cola.length && S.datos.conv.some(x => x.nombre === 'Feria de Prueba'), null, { timeout: 20000 });
  ok(true, 'con señal se sube todo');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
