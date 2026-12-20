/* Prueba de B4: grilla de Instagram por cuenta, orden con ↑↓ intercambiando día y hora, Deshacer. */
const { abrir, contexto, URL } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  // dos programados más en la misma cuenta
  await p.evaluate(async () => {
    const d = n => { const x = new Date(Date.now() + n * 86400000); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    await encolar({ uid: uid(), tipo: 'posteo', accion: 'crear', cid: cidNuevo(), datos: { fecha: d(3), hora: '19:00', cuenta: 'Cuenta Grilla', formato: 'Post', resp: S.datos.yo.nombre } }, 'g1');
    await encolar({ uid: uid(), tipo: 'posteo', accion: 'crear', cid: cidNuevo(), datos: { fecha: d(5), hora: '20:30', cuenta: 'Cuenta Grilla', formato: 'Reel', resp: S.datos.yo.nombre } }, 'g2');
  });
  await quieto();
  await p.evaluate(() => { S.vista = 'posteos'; S.post = null; S.pModo = 'grilla'; S.pCuenta = 'Cuenta Grilla'; render(); }); await p.waitForTimeout(300);
  const orden = () => p.evaluate(() => [...document.querySelectorAll('.gcel .gpie span:first-child')].map(x => x.textContent));
  const antes = await orden();
  ok((await p.$$('.gcel')).length === 2 && (await p.$$('.gcel.prog')).length === 2, 'grilla de la cuenta, programados marcados');
  ok(await p.$eval('.grilla', g => getComputedStyle(g).gridTemplateColumns.split(' ').length) === 3, '3 columnas como el perfil');
  const reel = await p.evaluate(() => posteosVista().find(x => x.cuenta === 'Cuenta Grilla' && x.formato === 'Reel'));
  await p.click('[data-gr="baja"][data-x="' + reel.id + '"]'); await quieto();
  const r2 = await p.evaluate(i => posteosVista().find(x => x.id === i), reel.id);
  ok(r2.hora === '19:00' && r2.fecha < reel.fecha, '↓ intercambia día y hora con el de al lado');
  ok(JSON.stringify(await orden()) === JSON.stringify(antes), 'la grilla sigue de lo más nuevo a lo más viejo');
  await p.evaluate(() => { const t = document.querySelector('#toast .deshacer'); if (t) t.click(); }); await quieto();
  const r3 = await p.evaluate(i => posteosVista().find(x => x.id === i), reel.id);
  ok(r3.hora === '20:30' && r3.fecha === reel.fecha, 'Deshacer vuelve al orden de antes');
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
