/* El link de otra persona no cambia de usuario sin preguntar, y el alta deja elegir de quién es el show (con banda nueva incluida). */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const main = () => p.innerText('#main'), listo = () => p.waitForFunction(() => S.datos && S.ult && !S.sync && !S.cola.length, null, { timeout: 20000 });
  const abre = async k => { await p.goto('about:blank'); await p.goto(URL + '/#k=' + k); await listo(); };
  await abre('demodemodemodemodemodemo'); const n0 = await p.evaluate(() => S.datos.fechas.length);
  await abre('otraotraotraotraotraotra'); await p.waitForFunction(() => S.linkOtro && S.linkOtro.nombre, null, { timeout: 10000 });
  ok(/Abriste el link de Otra Persona/.test(await main()) && await p.evaluate(() => S.datos.yo.nombre) === 'Persona Demo', 'abrir el link de otra persona pregunta y no cambia de usuario'); await p.screenshot({ path: cap('pe1-pregunta') });
  await p.click('[data-per="seguir"]'); await p.reload(); await listo();
  ok(await p.evaluate(n => S.datos.yo.nombre === 'Persona Demo' && S.datos.fechas.length === n && !S.linkOtro, n0), 'seguir como estaba: quedan sus shows, también al volver a abrir');
  await abre('otraotraotraotraotraotra'); await p.click('[data-per="cambiar"]'); await p.waitForFunction(() => window.S !== null && typeof S !== 'undefined' && S.datos && S.datos.yo.nombre === 'Otra Persona' && !S.sync, null, { timeout: 20000 });
  ok(true, 'si elige cambiar, entra como la otra persona');
  await p.evaluate(() => { S.vista = 'mas'; render(); }); ok(/Entraste como Otra Persona/.test(await main()), 'Más dice con quién entraste');
  await p.click('[data-per="otro"]'); await p.fill('#linkIn', URL + '/#k=demodemodemodemodemodemo'); await p.click('[data-a="entrar"]'); await p.waitForFunction(() => typeof S !== 'undefined' && S.datos && S.datos.yo.nombre === 'Persona Demo' && !S.sync, null, { timeout: 20000 });
  ok(true, 'desde Más se vuelve con el link propio');
  await p.evaluate(() => { S.datos.fechas = []; S.srv = null; S.vista = 'hoy'; render(); }); ok(/Todavía no tenés shows a cargo/.test(await main()), 'sin shows, dice con qué nombre entraste y cómo corregirlo');
  // de quién es el show, como alguien del equipo
  const q = await (await contexto(b)).newPage(); q.on('pageerror', e => errs.push('equipo: ' + e.message)); q.on('dialog', d => d.accept());
  await q.goto(URL + '/#k=otraotraotraotraotraotra'); await q.waitForFunction(() => S.datos && S.ult && !S.sync, null, { timeout: 20000 });
  await q.evaluate(() => { S.vista = 'fechas'; render(); }); await q.click('[data-al="abrir"]'); await q.waitForFunction(() => S.bfLeido);
  ok(await q.$$eval('[data-al-de]', xs => xs.map(x => x.textContent).join()) === 'Corta Producciones,Management', 'el equipo elige entre Corta Producciones y Management');
  await q.fill('#aV0', 'Sala Mgmt'); await q.click('[data-al="guardar"]'); ok(/Elegí si es de Corta o de management/.test(await q.innerText('#main')), 'no deja guardar sin elegir');
  await q.click('[data-al-de="Management"]'); ok(await q.$eval('#aBan', s => [...s.options].some(o => o.value === 'Los Ejemplos') && s.options[s.options.length - 1].text === '+ Añadir banda') && await q.inputValue('#aV0') === 'Sala Mgmt', 'Management: elige la banda de la lista, sin perder lo escrito'); await q.screenshot({ path: cap('pe2-alta') });
  await q.selectOption('#aBan', '+'); await q.fill('#bf_art', 'Banda Desde Alta'); await q.fill('#bf_0_nombre', 'Nora Nueva'); await q.click('[data-bf="guardar"]'); await q.waitForSelector('#aBan');
  ok(await q.inputValue('#aBan') === 'Banda Desde Alta' && await q.inputValue('#aV0') === 'Sala Mgmt', 'si la banda no está, la añade ahí mismo y vuelve al show con ella elegida');
  await q.click('[data-al="guardar"]'); await q.waitForFunction(() => S.vista !== 'alta' && !S.sync && !S.cola.length && S.datos.fechas.some(x => x.venue === 'Sala Mgmt' && !x.nuevo && !x.subido), null, { timeout: 20000 });
  ok(await q.evaluate(() => { const f = S.datos.fechas.find(x => x.venue === 'Sala Mgmt'); return /^S\d/.test(f.id) && f.artista === 'Banda Desde Alta' && f.tipo === 'Management'; }), 'el show queda como Management de esa banda');
  await b.close(); ok(!errs.length, errs.length ? 'errores: ' + errs.join(' | ') : 'Sin errores de consola'); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
