/* Show sin planilla de staff (captura de Tano, 22/12): igual se puede cargar gente, desde Staff y desde Pendientes. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to load/.test(m.text()) && errs.push(m.text()));
  const quieto = async () => { await p.waitForTimeout(200); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(150); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  const id = await p.evaluate(() => { const f = S.datos.fechas.find(x => !x.gira); f.staffUrl = ''; f.staff = []; S.show = f.id; S.tab = 'staff'; S.vista = ancho() ? 'fechas' : 'show'; render(); return f.id; });
  const t = await p.innerText('#main');
  ok(/se crea sola cuando cargás a la primera persona/.test(t) && await p.$('[data-agregar="Sonidista"]') !== null, 'sin planilla muestra los puestos con + Agregar');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-sinplanilla.png' });
  await p.click('[data-agregar="Sonidista"]'); await p.fill('#nuevoNom', 'Juana Prueba'); await p.click('[data-guardar-staff="Sonidista"]'); await quieto();
  ok(await p.evaluate(i => S.datos.fechas.find(f => f.id === i).staff.some(x => x.nombre === 'Juana Prueba'), id), 'la primera persona se carga y se sube');
  await p.evaluate(i => { const f = S.datos.fechas.find(x => x.id === i); f.staffUrl = ''; f.staff = []; S.tab = 'resumen'; S.pen = 'Luces'; render(); }, id);
  ok(await p.$('.panel [data-agregar="Luces"], .panel #nuevoNom') !== null, 'desde Pendientes también se puede elegir a la persona');
  await b.close(); ok(!errs.length, errs.length ? 'errores: ' + errs.join(' | ') : 'Sin errores de consola'); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
