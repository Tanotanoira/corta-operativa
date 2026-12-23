/* Prueba de punta a punta en la demo (datos inventados). La corre pruebas/app/correr.js. */
const { abrir, contexto, URL, DISP, motor } = require('./comun');
const U = URL + '/#k=demodemodemodemodemodemo';
const log = [], errs = [];
const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir();
  const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const nav = async v => { await p.click('#nav button[data-v="' + v + '"]'); await p.waitForTimeout(300); };
  const quieto = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => !S.sync && !S.cola.length && !S.datos.fechas.some(f => f.nuevo || f.subido), null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(U); await p.waitForFunction(() => S.datos, null, { timeout: 15000 }); await quieto();
  // 1) fecha suelta
  await nav('fechas'); await p.click('[data-al="abrir"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-a1-form-fecha.png', fullPage: true });
  await p.click('[data-al="guardar"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => S.vista === 'alta'), 'sin artista no guarda');
  await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Luna Ficticia'); await p.fill('#aF0', '2027-03-14'); await p.fill('#aC0', 'Tandil'); await p.fill('#aV0', 'Club Nuevo');
  ok(await p.evaluate(() => [...document.querySelectorAll('#aForm option')].map(o => o.value).join() === 'Show propio,Festival propio'), 'de Corta: Formato se elige entre Show propio y Festival propio'); await p.selectOption('#aForm', 'Festival propio');
  await p.click('[data-al="guardar"]'); await quieto();
  const nueva = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Club Nuevo'));
  ok(nueva && /^S\d+$/.test(nueva.id) && !nueva.nuevo, 'fecha suelta creada en la Base como ' + (nueva && nueva.id)); ok(nueva && nueva.formato === 'Festival' && nueva.tipo === 'Producción' && await p.evaluate(id => formatoTxt(S.datos.fechas.find(f => f.id === id)), nueva.id) === 'Festival propio', 'con su formato: se ve Festival propio');
  // 2) gira con 2 fechas (y una de más que se saca)
  await p.click('[data-al="abrir"]'); await p.click('[data-al-modo="gira"]');
  await p.fill('#aArt', 'Los Ejemplos'); await p.fill('#aNom', 'Gira Costa');
  await p.fill('#aF0', '2027-01-10'); await p.fill('#aC0', 'Pinamar'); await p.fill('#aV0', 'Playa Uno');
  await p.click('[data-al="otra"]'); await p.fill('#aF1', '2027-01-11'); await p.fill('#aC1', 'Gesell'); await p.fill('#aV1', 'Anfi Dos');
  await p.click('[data-al="otra"]'); await p.fill('#aC2', 'Borrar');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-a2-form-gira.png', fullPage: true });
  await p.click('[data-al-sacar="2"]');
  ok(await p.evaluate(() => S.alta.n === 2 && document.querySelector('#aC1').value === 'Gesell'), 'sacar renglón conserva lo escrito');
  await p.click('[data-al="guardar"]'); await quieto();
  const gira = await p.evaluate(() => { const g = Object.values(S.datos.giras).find(x => x.nombre === 'Gira Costa'); return g && { gid: g.gid, n: S.datos.fechas.filter(f => f.gira === g.gid).length }; });
  ok(gira && /^G\d+$/.test(gira.gid) && gira.n === 2, 'gira creada ' + JSON.stringify(gira));
  // 3) sumar fecha a la gira
  ok(await p.evaluate(() => S.modo === 'gira'), 'después de guardar la gira muestra Por gira');
  await p.click('[data-al="sumar"][data-gid="' + gira.gid + '"]'); await p.fill('#aF0', '2027-01-12'); await p.fill('#aC0', 'Mar del Plata');
  await p.click('[data-al="guardar"]'); await quieto();
  ok(await p.evaluate(g => S.datos.fechas.filter(f => f.gira === g).length === 3, gira.gid), 'fecha sumada a la gira');
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-a3-por-gira.png', fullPage: true });
  // 4) eliminar fecha suelta desde su detalle
  await p.click('[data-modo=""]'); await p.click('.card[data-show="' + nueva.id + '"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-a4-detalle.png', fullPage: true });
  await p.click('[data-al="borrar"]'); await quieto();
  ok(await p.evaluate(id => !S.datos.fechas.some(f => f.id === id) && S.vista !== 'show', nueva.id), 'fecha eliminada y vuelve a la lista');
  // 5) eliminar gira de ejemplo
  await p.click('[data-modo="gira"]'); await p.click('[data-al="borrarGira"][data-gid="G1"]'); await quieto();
  ok(await p.evaluate(() => !S.datos.giras.G1 && !S.datos.fechas.some(f => f.gira === 'G1')), 'gira G1 eliminada con sus fechas');
  // 6) sin señal: se ve como sin subir y se puede descartar
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.click('[data-al="abrir"]'); await p.click('[data-al-de="Producción"]'); await p.fill('#aArt', 'Fiesta Inventada'); await p.fill('#aV0', 'Galpón Sin Señal');
  await p.click('[data-al="guardar"]'); await p.waitForTimeout(500); await p.click('[data-modo=""]'); await p.waitForTimeout(200);
  const prov = await p.evaluate(() => S.datos.fechas.find(f => f.venue === 'Galpón Sin Señal'));
  ok(prov && prov.nuevo && (await p.textContent('#estado')).includes('Sin señal'), 'sin señal: queda provisoria (' + (prov && prov.id) + ') y el estado dice ' + await p.textContent('#estado'));
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-a5-sin-senal-lista.png', fullPage: true });
  await p.click('.card[data-show="' + prov.id + '"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-a6-sin-senal-detalle.png' });
  await p.click('[data-al="descartar"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !S.datos.fechas.some(f => f.venue === 'Galpón Sin Señal') && !S.cola.length), 'descartar sin subir la saca de la cola');
  // 6b) gira sin señal + fecha sumada a esa gira provisoria; al volver la señal sube todo en orden
  await nav('fechas'); await p.click('[data-al="abrir"]'); await p.click('[data-al-modo="gira"]'); await p.fill('#aArt', 'Luna Ficticia'); await p.fill('#aNom', 'Gira Offline'); await p.fill('#aC0', 'Salta');
  await p.click('[data-al="guardar"]'); await p.waitForTimeout(300);
  const gp = await p.evaluate(() => Object.values(S.datos.giras).find(x => x.nombre === 'Gira Offline').gid);
  await p.click('[data-al="sumar"][data-gid="' + gp + '"]'); await p.fill('#aC0', 'Jujuy'); await p.click('[data-al="guardar"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(g => S.datos.fechas.filter(f => f.gira === g).length === 2 && S.cola.length === 2, gp), 'gira provisoria con fecha sumada, 2 por subir');
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await quieto();
  ok(await p.evaluate(() => { const g = Object.values(S.datos.giras).find(x => x.nombre === 'Gira Offline'); return g && /^G\d/.test(g.gid) && S.datos.fechas.filter(f => f.gira === g.gid).length === 2; }), 'con señal: gira y fecha sumada quedan en la Base');
  // 7) otra persona no ve "Eliminar" en fechas que no son suyas
  const c2 = await contexto(b); const p2 = await c2.newPage(); p2.on('pageerror', e => errs.push('otra: ' + e.message));
  await p2.goto(URL + '/#k=otraotraotraotraotraotra'); await p2.waitForFunction(() => S.datos && S.ult && !S.sync, null, { timeout: 15000 });
  await p2.evaluate(() => { S.vista = 'show'; S.show = S.datos.fechas.find(f => !f.nuevo).id; render(); });
  ok(!(await p2.$('[data-al="borrar"]')), 'otra persona: sin botón Eliminar en una fecha ajena');
  const r2 = await p2.evaluate(async () => (await api({ op: 'sync', ops: [{ uid: uid(), tipo: 'fecha', accion: 'borrar', show: S.datos.fechas.find(f => !f.nuevo).id }] })).res[0]);
  ok(r2.estado === 'error', 'otra persona: la Base rechaza eliminar una fecha ajena (' + r2.msg + ')');
  await b.close();
  console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
