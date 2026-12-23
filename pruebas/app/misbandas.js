/* Mis bandas (solo Tano): archivos con el rider vigente, merch, tarifas y prensa; cargas por la cola y todo a la vista sin señal. */
const { abrir, contexto, URL, esCel, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET|access control/.test(m.text()) && errs.push(m.text()));
  const txt = () => p.innerText('#main'), tab = async x => { await p.click('[data-mb="tab"][data-x="' + x + '"]'); await p.waitForTimeout(150); };
  const subido = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => !S.cola.length && !S.sync, null, { timeout: 15000 }); await p.waitForFunction(() => !S.mbFresca && !(S.mbCarg || {})[S.mbArt], null, { timeout: 15000 }); await p.waitForTimeout(100); };
  const foto = async n => { if (!process.env.CAPTURAS) return; for (const t of ['oscuro', 'claro']) { await p.evaluate(x => { document.documentElement.dataset.tema = x; }, t); await p.screenshot({ path: process.env.CAPTURAS + '/mb-' + n + '-' + DISP + '-' + t + '.png', fullPage: true }); } await p.evaluate(() => { document.documentElement.dataset.tema = 'oscuro'; }); };
  const cabe = () => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const cayo = () => p.evaluate(() => [...document.querySelectorAll('.mbv button, .mbv a')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.5).map(x => x.innerText.slice(0, 30)));
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await p.waitForTimeout(400);
  if (esCel) { await p.evaluate(() => { S.vista = 'mas'; render(); }); await p.waitForTimeout(200); await p.click('#main [data-v="mb"]'); } else await p.click('#nav [data-v="mb"]');
  await p.waitForFunction(() => S.mb && S.mb['Los Ejemplos'], null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(300);
  if (!(await p.evaluate(() => S.mbArt === 'Los Ejemplos'))) { await p.click('[data-mb="art"][data-x="Los Ejemplos"]'); await p.waitForFunction(() => S.mb['Los Ejemplos'], null, { timeout: 15000 }); await p.waitForTimeout(200); }
  let t = await txt();
  ok(/Riders/.test(t) && /Falta cargar/.test(t) && /De otra cuenta/.test(t) && /Backline Los Ejemplos/.test(t), 'archivos: carpetas, vacías marcadas, compartidas y sueltos');
  await p.click('[data-mb="abrir"][data-x="cexRiders"]'); await p.waitForTimeout(150); await foto('archivos');
  await p.click('[data-mb="vig"][data-y="r1"]'); await subido();
  ok(await p.evaluate(() => S.mb['Los Ejemplos'].archivos.carpetas.find(x => x.n === 'Riders').vig === 'r1') && /Vigente/.test(await txt()), 'marca el rider vigente');
  ok(await cabe(), 'archivos entra en la pantalla'); let ch = await cayo(); ok(!ch.length, 'áreas táctiles de 44px' + (ch.length ? ': ' + ch.join(', ') : ''));
  await tab('merch'); t = await txt();
  ok(/\$ 1\.130\.000/.test(t) && /\$ 100\.000/.test(t) && /6 remeras más/.test(t) && /Sin cobro cargado/.test(t), 'merch: vendido, saldo del proveedor y avisos');
  await p.click('[data-mb="abrir"][data-x="sSala Nueva 01/12"]'); await p.waitForTimeout(150); await foto('merch'); ok(await cabe(), 'merch entra en la pantalla');
  await p.click('.pdet [data-x="cobro"]'); await p.fill('#mb_ef', '1.5'); await p.click('[data-mb="guardar"]');
  ok(/solo números/.test(await txt()), 'un monto mal escrito avisa al lado del campo');
  await p.fill('#mb_ef', '150.000'); await p.fill('#mb_tr', '$ 200000'); await p.click('[data-mb="guardar"]'); await subido();
  ok(await p.evaluate(() => { const x = S.mb['Los Ejemplos'].merch.shows.find(y => y.n === 'Sala Nueva 01/12'); return x.ef === 150000 && x.tr === 200000 && x.dif === 0; }), 'lo cobrado se guarda');
  await p.click('.accesos .pri'); await foto('venta'); await p.click('[data-mb="guardar"]'); ok(/cuánto se cobró/.test(await txt()), 'una venta sin total no se guarda');
  await p.selectOption('#mb_show', 'Club Pasado 12/10'); await p.fill('#mb_cantidad', '2'); await p.fill('#mb_total', '70000');
  await c.setOffline(true); await p.click('[data-mb="guardar"]'); await p.waitForTimeout(400);
  ok(/1 carga sin subir/.test(await txt()) && /\$ 1\.130\.000/.test(await txt()), 'sin señal: queda en la cola y avisa que falta subir');
  await c.setOffline(false); await p.evaluate(() => { S.online = true; sincronizar(); }); await subido(); ok(/\$ 1\.200\.000/.test(await txt()), 'con señal sube y el total se actualiza');
  await p.click('[data-mb="form"][data-x="proveedor"]'); await p.fill('#mb_det', 'Saldo'); await p.fill('#mb_pago', '100.000'); await p.click('[data-mb="guardar"]'); await subido();
  ok(await p.evaluate(() => S.mb['Los Ejemplos'].merch.prov.saldo === 0), 'pago al proveedor');
  await tab('tarifas'); await p.click('[data-mb="abrir"][data-x="t0"]'); await p.waitForTimeout(100); await foto('tarifas'); ok(/\$ 150\.000/.test(await txt()) && /Anterior/.test(await txt()), 'tarifas con su historial');
  await p.click('[data-p="Leo Inventado"]'); ok(await p.inputValue('#mb_persona') === 'Leo Inventado', 'actualizar una tarifa trae la persona'); await p.fill('#mb_monto', '180.000'); await p.click('[data-mb="guardar"]'); await subido(); ok(/\$ 180\.000/.test(await txt()), 'tarifa nueva vigente');
  await tab('prensa'); await foto('prensa'); t = await txt(); ok(/Gacetilla: falta/.test(t) && /Radio Ficticia/.test(t) && /Contacto Demo/.test(t) && await cabe(), 'prensa: gráfica, lanzamientos, notas y contactos');
  await p.click('[data-mb="form"][data-x="prensa"]'); await p.fill('#mb_medio', 'Revista Inventada'); await p.click('[data-mb="guardar"]'); await subido(); ok(/Revista Inventada/.test(await txt()), 'nota de prensa cargada');
  await p.click('[data-mb="art"][data-x="Luna Ficticia"]'); await p.waitForFunction(() => S.mb['Luna Ficticia'], null, { timeout: 15000 }); await p.waitForTimeout(200); ok(/todavía no tiene planilla/.test(await txt()), 'una banda sin planilla lo dice claro');
  await c.setOffline(true); await p.evaluate(() => { S.mb = null; S.mbLeido = false; S.mbArt = ''; S.mbTab = 'merch'; localStorage.setItem('mbArt', 'Los Ejemplos'); render(); }); await p.waitForTimeout(600);
  ok(/\$ 1\.200\.000/.test(await txt()), 'sin señal muestra lo último guardado'); await foto('sinsenal'); await c.setOffline(false);
  const p2 = await (await contexto(b)).newPage(); await p2.goto(URL + '/#k=' + 'otraOtraPersona'.padEnd(26, 'x')); await p2.waitForFunction(() => S.datos, null, { timeout: 20000 }).catch(() => {}); await p2.waitForTimeout(300);
  if (await p2.evaluate(() => !!S.datos && !S.datos.yo.esTano)) { await p2.evaluate(() => { S.vista = 'mas'; render(); }); ok(!(await p2.$('[data-v="mb"]')), 'el equipo no la ve en Más'); await p2.evaluate(() => { S.vista = 'mb'; render(); }); ok(/solo para Tano/.test(await p2.innerText('#main')), 'ni entrando directo'); }
  else ok(false, 'no pude entrar como equipo');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
