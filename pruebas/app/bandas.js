/* Bandas y seguros fijos: cualquiera del equipo añade una banda, con validación al lado del campo, también sin señal. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage(); const dlg = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|Failed to load|ERR_INTERNET/.test(m.text()) && errs.push(m.text())); p.on('dialog', d => { dlg.push(d.message()); d.accept(); });
  const main = () => p.innerText('#main'), quieto = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => !S.sync && !S.cola.length && !S.bfCarg, null, { timeout: 20000 }); await p.waitForTimeout(200); };
  await p.goto(URL + '/#k=otraotraotraotraotraotra'); await p.waitForFunction(() => S.datos && S.ult && !S.sync, null, { timeout: 20000 });
  await p.evaluate(() => { S.vista = 'mas'; render(); }); await p.click('[data-v="bandas"]'); await p.waitForFunction(() => S.bandas); await quieto();
  ok(await p.$('[data-bf="nueva"]') !== null, 'el equipo (no solo Tano) tiene "+ Añadir banda"');
  ok(/a 1 le faltan datos para el seguro/.test(await main()) && !(await p.$('[data-bf="editar"][data-x="Los Ejemplos"]')) && await p.$('[data-bf="editar"][data-x="Luna Ficticia"]') !== null, 'muestra a quién le faltan datos; la que no maneja no la puede editar');
  await p.click('[data-bf="nueva"]'); await p.click('[data-bf="guardar"]'); ok(/Poné el nombre de la banda/.test(await main()), 'pide el nombre de la banda');
  await p.fill('#bf_art', 'Los Nuevos'); await p.fill('#bf_0_nombre', 'Ana'); await p.click('[data-bf="guardar"]'); ok(/Nombre y apellido/.test(await p.innerText('.errm')), 'pide nombre y apellido');
  await p.fill('#bf_0_nombre', 'Ana Primera'); await p.fill('#bf_0_dni', '1234'); await p.click('[data-bf="guardar"]'); ok(/7 u 8 números/.test(await p.innerText('.errm')) && await p.inputValue('#bf_art') === 'Los Nuevos', 'un DNI mal escrito se marca en el campo y no se pierde nada');
  await p.fill('#bf_0_dni', '40.111.222'); ok(!(await p.$('.errm')), 'al corregirlo se va el aviso'); await p.fill('#bf_0_nac', '1999-03-04'); await p.screenshot({ path: cap('bf1-form') });
  await p.click('[data-bf="mas"]'); await p.fill('#bf_1_nombre', 'Beto Segundo'); await p.fill('#bf_1_dni', '40111222'); await p.click('[data-bf="guardar"]'); ok(/mismo DNI/.test(await p.innerText('.errm')), 'avisa si dos tienen el mismo DNI');
  await p.fill('#bf_1_dni', ''); await c.setOffline(true); await p.click('[data-bf="guardar"]'); await p.waitForTimeout(400);
  ok(dlg.some(x => /Beto Segundo le faltan datos/.test(x)), 'si faltan datos para el seguro, pregunta antes de guardar'); ok(/Los Nuevos/.test(await main()) && /sin subir/.test(await main()), 'sin señal queda guardada (⏳ sin subir)');
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto(); await p.waitForFunction(() => (S.bandas || []).some(x => x.artista === 'Los Nuevos'), null, { timeout: 10000 });
  ok(/2 integrantes fijos/.test(await main()), 'con señal se sube con sus dos integrantes'); await p.screenshot({ path: cap('bf2-lista') });
  ok(!(await p.evaluate(async () => JSON.stringify([S.bandas, S.datos, await DB.get('bandas')]))).includes('40111222'), 'el DNI no queda guardado en el teléfono');
  await p.click('[data-bf="editar"][data-x="Los Nuevos"]'); await p.click('[data-bf="completar"]'); ok(await p.inputValue('#bf_0_nombre') === 'Beto Segundo', 'completar los datos que faltan no pide de nuevo el nombre');
  await p.fill('#bf_0_dni', '41222333'); await p.fill('#bf_0_nac', '1998-01-02'); await p.click('[data-bf="sacar"][data-x="Ana Primera"]'); ok(await p.inputValue('#bf_0_dni') === '41222333', 'marcar a alguien para sacar no borra lo escrito'); await p.click('[data-bf="guardar"]'); await quieto(); await p.waitForFunction(() => { const x = (S.bandas || []).find(y => y.artista === 'Los Nuevos'); return x && x.fijos.length === 1; }, null, { timeout: 10000 });
  ok(await p.evaluate(() => { const x = S.bandas.find(y => y.artista === 'Los Nuevos').fijos[0]; return x.n === 'Beto Segundo' && x.completo; }), 'queda uno, con los datos completos');
  const q = await (await contexto(b)).newPage(); await q.goto(URL + '/#k=bandabandabandabandabanda'); await q.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await q.evaluate(() => { S.vista = 'mas'; render(); }); ok(!(await q.$('[data-v="bandas"]')), 'los músicos no lo ven: los datos los carga Corta');
  await b.close(); ok(!errs.length, errs.length ? 'errores: ' + errs.join(' | ') : 'Sin errores de consola'); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
