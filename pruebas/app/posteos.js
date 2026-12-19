/* Prueba de punta a punta en la demo (datos inventados). La corre pruebas/app/correr.js. */
const { abrir, contexto, URL, DISP, motor } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir();
  const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  let respPrompt = 'https://instagram.com/p/demo'; p.on('dialog', d => d.type() === 'prompt' ? d.accept(respPrompt) : d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 30000 }); await p.waitForTimeout(400); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 15000 }); await quieto();
  // Hoy: posteo de hoy aparece; nav con Posteos y badge
  ok(await p.$('.posts [data-id="P01"]') !== null, 'Hoy muestra el posteo de hoy');
  ok((await p.textContent('#nav')).includes('Posteos'), 'barra con Posteos: ' + (await p.$$eval('#nav button span', xs => xs.map(x => x.textContent).join(' | '))));
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-p1-hoy.png' });
  // tocar mañana en la tira: no hay posteos → no aparece la tarjeta
  const tiene = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); const iso = d.toISOString().slice(0, 10); return cardPosteosDia(iso) === ''; });
  ok(tiene, 'día sin posteos: no aparece en Hoy');
  // sección
  await p.click('#nav button[data-v="posteos"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-p2-lista.png', fullPage: true });
  // nuevo posteo con 2 imágenes
  await p.click('[data-po="nuevo"]'); await p.waitForTimeout(200);
  await p.click('[data-po="guardar"]'); ok(await p.evaluate(() => !!S.ped), 'sin cuenta no guarda');
  await p.fill('#pF', await p.evaluate(() => hoyISO())); await p.fill('#pH', '21:15'); await p.fill('#pC', 'Luna Ficticia');
  await p.selectOption('#pFo', 'Carrusel'); await p.fill('#pCo', 'Hoy 21 h en vivo 🌙\nLink en bio'); await p.fill('#pCl', '@clubmuestra');
  await p.setInputFiles('#pImg', [require('path').join(__dirname, 'imagenes', 'flyer.jpg'), require('path').join(__dirname, 'imagenes', 'flyer2.jpg')]); await p.waitForFunction(() => S.ped && S.ped.nuevas.length === 2, null, { timeout: 10000 });
  ok(await p.inputValue('#pCo') === 'Hoy 21 h en vivo 🌙\nLink en bio', 'el copy se conserva al agregar imágenes');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-p3-form.png', fullPage: true });
  const tam = await p.evaluate(() => S.ped.nuevas.map(x => [x.b64.length, x.mini.length]));
  ok(tam.every(x => x[1] < 45000), 'miniaturas livianas ' + JSON.stringify(tam));
  await p.click('[data-po="guardar"]'); await quieto();
  const np = await p.evaluate(() => S.datos.posteos.find(x => x.cuenta === 'Luna Ficticia'));
  ok(np && /^P\d+$/.test(np.id) && np.imgs.length === 2 && np.mini && np.formato === 'Carrusel', 'posteo creado con 2 imágenes: ' + (np && np.id + ' ' + np.imgs.length));
  ok(await p.evaluate(id => S.post === id, np.id), 'quedó abierto el detalle con el ID definitivo');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-p4-detalle.png', fullPage: true });
  // copiar copy y marcar publicado
  if (motor === 'chromium') await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  if (motor === 'chromium') { await p.click('[data-po="copiar"]'); ok((await p.evaluate(() => navigator.clipboard.readText())).startsWith('Hoy 21 h'), 'Copiar copy'); }
  await p.click('[data-po="publicado"]'); await quieto();
  ok(await p.evaluate(id => { const x = S.datos.posteos.find(y => y.id === id); return x.estado === 'Publicado' && x.link.includes('instagram'); }, np.id), 'marcado publicado con link');
  // editar sin señal dos veces seguidas: se junta en un solo cambio
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.evaluate(() => { S.post = 'P02'; render(); }); await p.click('[data-po="editar"]'); await p.fill('#pH', '13:00'); await p.click('[data-po="guardar"]'); await p.waitForTimeout(200);
  await p.click('[data-po="editar"]'); await p.fill('#pCl', '@fiestainventada, @galponprueba'); await p.click('[data-po="guardar"]'); await p.waitForTimeout(200);
  const cola = await p.evaluate(() => S.cola.map(o => o.op.accion + ':' + Object.keys(o.op.cambios || {}).join(',')));
  ok(cola.length === 1 && cola[0] === 'editar:hora,colab', 'dos ediciones sin señal = un cambio ' + JSON.stringify(cola));
  ok(await p.evaluate(() => posteosVista().find(x => x.id === 'P02').hora === '13:00'), 'sin señal ya se ve la hora nueva');
  // posteo nuevo sin señal, corregido antes de subir
  await p.evaluate(() => { S.post = null; render(); }); await p.click('[data-po="nuevo"]'); await p.fill('#pC', 'Corta Producciones'); await p.fill('#pCo', 'borrador'); await p.click('[data-po="guardar"]'); await p.waitForTimeout(200);
  await p.click('[data-po="editar"]'); await p.fill('#pCo', 'versión final'); await p.click('[data-po="guardar"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => S.cola.filter(o => o.op.accion === 'crear').length === 1 && S.cola.find(o => o.op.accion === 'crear').op.datos.copy === 'versión final'), 'corregir un posteo sin subir corrige el alta');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-p5-sinsenal.png' });
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto();
  ok(await p.evaluate(() => S.datos.posteos.some(x => x.copy === 'versión final') && S.datos.posteos.find(x => x.id === 'P02').colab.includes('galpon')), 'con señal sube todo');
  // calendario
  await p.evaluate(() => { S.post = null; S.pModo = 'cal'; render(); }); await p.waitForTimeout(200);
  ok(await p.$$eval('.cal .grilla button.con', xs => xs.length) >= 2, 'calendario de posteos con días marcados');
  ok(!(await p.$('#main .card[data-show]')), 'el calendario de posteos no mezcla fechas de shows');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-p6-cal.png', fullPage: true });
  // conflicto: otra persona cambia P02 mientras yo edito con versión vieja
  const c2 = await contexto(b); const p2 = await c2.newPage(); await p2.goto(URL + '/#k=otraotraotraotraotraotra'); await p2.waitForFunction(() => S.datos && S.ult && !S.sync, null, { timeout: 15000 });
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.evaluate(() => { S.pModo = ''; S.post = 'P02'; render(); }); await p.click('[data-po="editar"]'); await p.fill('#pN', 'mía'); await p.click('[data-po="guardar"]');
  await p2.evaluate(async () => { const x = S.datos.posteos.find(y => y.id === 'P02'); await api({ op: 'sync', ops: [{ uid: uid(), tipo: 'posteo', accion: 'editar', post: 'P02', base: x.rev, cambios: { notas: 'de otra' } }] }); });
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto();
  ok(await p.evaluate(() => S.conflictos.some(x => x.op.tipo === 'posteo')), 'si otra persona lo cambió, queda como conflicto para decidir');
  await p.evaluate(() => { S.vista = 'pend'; S.post = null; render(); }); await p.click('[data-c-mio]'); await quieto();
  ok(await p.evaluate(() => S.datos.posteos.find(x => x.id === 'P02').notas === 'mía' && !S.conflictos.length), '"quedarme con lo mío" lo vuelve a subir');
  // otra persona no puede editar un posteo ajeno
  const r = await p2.evaluate(async () => (await api({ op: 'sync', ops: [{ uid: uid(), tipo: 'posteo', accion: 'borrar', post: 'P01' }] })).res[0]);
  ok(r.estado === 'error', 'otra persona no puede borrar uno ajeno: ' + r.msg);
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
