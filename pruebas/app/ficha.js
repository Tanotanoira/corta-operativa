/* Prueba de B8: aviso de choque al asignar staff y ficha del freelancer con historial y notas (demo). */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  const dialogos = []; let acepta = false;
  p.on('dialog', d => { dialogos.push(d.message()); acepta ? d.accept() : d.dismiss(); });
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  const id = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Club Muestra').id);
  const enLuces = () => p.evaluate(i => staffVista(S.datos.fechas.find(f => f.id === i)).some(x => x.puesto === 'Luces' && x.nombre === 'Fran Inventado'), id);
  const cargar = async () => {
    await p.evaluate(i => { S.vista = 'show'; S.show = i; S.tab = 'staff'; S.agregando = ''; render(); }, id); await p.waitForTimeout(300);
    await p.click('[data-agregar="Luces"]'); await p.fill('#nuevoNom', 'Fran Inventado'); await p.click('[data-guardar-staff="Luces"]'); await p.waitForTimeout(400);
  };
  await cargar();
  ok(/Ya está en Galpón Prueba \(Fiesta Inventada\) ese día/.test(dialogos[0] || ''), 'avisa antes de guardar: ' + (dialogos[0] || 'sin aviso'));
  ok(!(await enLuces()), 'si cancelo, no se carga');
  acepta = true; await cargar(); await quieto();
  ok(await enLuces(), 'si confirmo, se carga igual');
  // ficha
  await p.evaluate(() => { S.vista = 'buscar'; S.qTodo = 'Juana'; render(); }); await p.waitForTimeout(300);
  await p.click('[data-ficha="Juana Prueba"]'); await p.waitForSelector('#fiNotas', { timeout: 10000 });
  const t = await p.innerText('#main');
  ok(/Club Pasado · Sonidista/.test(t) && /Confirmó/.test(t) && /Sin confirmar en shows pasados\s*1/.test(t), 'ficha con historial: dónde trabajó, puesto y si confirmó');
  await p.fill('#fiNotas', 'Faltó al show del 2/11. Tiene consola propia.'); await p.click('[data-fi="nota"]'); await p.waitForTimeout(600);
  ok(await p.evaluate(() => S.ficha.notas) === 'Faltó al show del 2/11. Tiene consola propia.', 'guarda notas internas');
  await p.click('[data-fi="volver"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => S.vista) === 'buscar', 'Volver lleva a Buscar');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
