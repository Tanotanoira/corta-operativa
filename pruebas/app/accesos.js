/* Accesos del equipo: sumar una persona, darle acceso a un show o a toda la gira (también sin señal), sacárselo y darla de baja. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage(); const dialogos = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|Failed to load|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => { dialogos.push(d.message()); d.accept(); });
  const quieto = async () => { await p.waitForTimeout(200); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(150); };
  const main = () => p.innerText('#main');
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  // sumar una persona
  await p.evaluate(() => { S.vista = 'equipo'; render(); }); await p.waitForFunction(() => S.equipo); await p.click('[data-acc="nueva"]');
  await p.click('[data-acc="sumar"]'); ok(/Falta el nombre/.test(await main()), 'sin nombre avisa al lado del campo');
  await p.fill('#eq_nombre', 'Persona Nueva'); await p.fill('#eq_mail', 'nueva'); await p.click('[data-acc="sumar"]');
  ok(/Revisá el mail/.test(await main()) && await p.inputValue('#eq_nombre') === 'Persona Nueva', 'mail mal escrito: avisa y no borra lo cargado');
  await p.screenshot({ path: cap('ac1-alta') });
  await p.fill('#eq_mail', 'nueva@example.com'); await p.fill('#eq_tel', '+54 9 11 5555 5555'); await p.click('[data-acc="sumar"]');
  await p.waitForFunction(() => S.equipo && S.equipo.some(x => x.nombre === 'Persona Nueva'));
  ok(await p.$('a[href*="wa.me/5491155555555"]') !== null, 'queda en la lista, con su link listo para mandar por WhatsApp');
  // darle acceso a toda una gira, sin señal
  const g = await p.evaluate(() => { const f = S.datos.fechas.find(x => x.gira); return { id: f.id, gira: f.gira, n: S.datos.fechas.filter(x => x.gira === f.gira).length }; });
  const verShow = id => p.evaluate(i => { S.show = i; S.tab = 'resumen'; S.vista = ancho() ? 'fechas' : 'show'; render(); }, id);
  await verShow(g.id); ok(/También con acceso\s+Nadie más/.test(await main()), 'el show dice quién más tiene acceso');
  await p.click('[data-acc="abrir"]'); ok(await p.isChecked('#acGira') && /No ven la plata/.test(await p.innerText('.panel.acc')), 'en una gira ofrece darlo para toda la gira y aclara que no ven la plata');
  await p.click('.panel.acc label:has([data-n="Persona Nueva"])'); await p.locator('.panel.acc').scrollIntoViewIfNeeded(); await p.screenshot({ path: cap('ac2-panel') });
  await c.setOffline(true); await p.click('[data-acc="guardar"]'); await p.waitForTimeout(300);
  ok(/También con acceso\s+Persona Nueva/.test(await main()) && /sin subir/.test(await main()), 'sin señal queda guardado (⏳ sin subir)');
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto();
  ok(await p.evaluate(x => S.datos.fechas.filter(f => f.gira === x.gira && (f.acc || []).includes('Persona Nueva')).length, g) === g.n, 'con señal se sube y vale para todas las fechas de la gira');
  // sacarle una fecha sola
  await p.click('[data-acc="abrir"]'); await p.click('label[for="acGira"]'); await p.click('.panel.acc label:has([data-n="Persona Nueva"])'); await p.click('[data-acc="guardar"]'); await quieto();
  ok(await p.evaluate(x => { const fs = S.datos.fechas.filter(f => f.gira === x.gira), con = fs.filter(f => (f.acc || []).includes('Persona Nueva')); return con.length === fs.length - 1 && !con.some(f => f.id === x.id); }, g), 'se le puede sacar una fecha y le quedan las otras');
  // baja
  await p.evaluate(() => { S.vista = 'equipo'; render(); });
  ok(!(await p.$('[data-acc="baja"][data-x="Persona Demo"]')), 'Tano no se puede dar de baja a sí mismo');
  await p.click('[data-acc="baja"][data-x="Otra Persona"]'); await p.waitForFunction(() => /a cargo de S01/.test($('#toast').textContent)); ok(true, 'si tiene shows a cargo, avisa y no la da de baja');
  await p.click('[data-acc="baja"][data-x="Persona Nueva"]'); await p.waitForFunction(() => !S.equipo.some(x => x.nombre === 'Persona Nueva'));
  ok(dialogos.length === 2 && /Dar de baja a Persona Nueva/.test(dialogos[1]), 'dar de baja pide confirmación y la saca de la lista');
  // el equipo no puede dar accesos
  const p2 = await (await contexto(b)).newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto(URL + '/#k=otraotraotraotraotraotra'); await p2.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 });
  await p2.evaluate(() => { S.show = S.datos.fechas[0].id; S.tab = 'resumen'; S.vista = ancho() ? 'fechas' : 'show'; render(); }); ok(!(await p2.$('[data-acc]')), 'el resto del equipo no ve el botón de dar acceso');
  await b.close(); ok(!errs.length, errs.length ? 'errores: ' + errs.join(' | ') : 'Sin errores de consola'); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
