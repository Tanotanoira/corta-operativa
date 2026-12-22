/* Logos de cada evento (pedido de Tano, 21/12): isotipo de Corta en lo de la productora y logo de La Grecia en lo suyo,
 * en la tarjeta del show, en el encabezado del show y en Hoy; en modo oscuro y claro, y sin señal.
 * La demo no tiene La Grecia (datos inventados): la prueba renombra un artista inventado en el navegador. */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b); const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  const comoLaGrecia = () => p.evaluate(() => {
    S.datos.fechas.forEach(f => { if (f.artista === 'Los Ejemplos') { f.artista = 'La Grecia'; f.cat = 'La Grecia'; } });
    Object.values(S.datos.giras || {}).forEach(g => { if (g.artista === 'Los Ejemplos') g.artista = 'La Grecia'; });
    render();
  });
  // ¿los logos de este lugar de la pantalla están cargados (no rotos)?
  const logos = sel => p.$$eval(sel + ' .av-logo img', xs => xs.map(i => ({ src: i.getAttribute('src'), cargado: i.complete && i.naturalWidth > 0, w: i.getBoundingClientRect().width })));
  const esperarImgs = () => p.waitForFunction(() => [...document.querySelectorAll('.av-logo img')].every(i => i.complete), null, { timeout: 10000 }).catch(() => {});

  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  await comoLaGrecia(); await esperarImgs();

  // Hoy: la próxima fecha es de La Grecia
  let l = await logos('#main');
  ok(l.some(x => /la-grecia/.test(x.src) && x.cargado), 'Hoy: logo de La Grecia en la próxima fecha');
  await p.screenshot({ path: cap('l1-hoy-oscuro') });

  // Fechas: tarjeta del show con su logo; lo de la productora con el isotipo
  await p.click('#nav button[data-v="fechas"]'); await p.waitForTimeout(250); await esperarImgs();
  l = await logos('#main');
  ok(l.some(x => /la-grecia/.test(x.src) && x.cargado) && l.some(x => /corta-isotipo/.test(x.src) && x.cargado), 'Fechas: tarjetas con el logo de La Grecia y el isotipo de Corta');
  ok(l.every(x => x.cargado && x.w > 0), 'ningún logo roto ni vacío (' + l.length + ')');
  ok(await p.evaluate(() => [...document.querySelectorAll('.av-logo')].every(a => a.getAttribute('aria-hidden') === 'true' && a.querySelector('img').alt === '')), 'los logos son decorativos para el lector de pantalla (el nombre ya está escrito al lado)');
  ok(await p.evaluate(() => [...document.querySelectorAll('.av:not(.av-logo)')].length > 0), 'los demás artistas siguen con sus iniciales');
  await p.screenshot({ path: cap('l2-fechas-oscuro') });

  // Encabezado del show
  const idLG = await p.evaluate(() => S.datos.fechas.find(f => f.artista === 'La Grecia').id);
  await p.click('[data-show="' + idLG + '"]'); await p.waitForTimeout(300); await esperarImgs();
  l = await logos('.cab');
  ok(l.length === 1 && /la-grecia/.test(l[0].src) && l[0].cargado, 'encabezado del show: logo de La Grecia');
  await p.screenshot({ path: cap('l3-show-oscuro') });
  const idCorta = await p.evaluate(() => S.datos.fechas.find(f => f.cat === 'Corta Producciones').id);
  await p.click('#nav button[data-v="fechas"]'); await p.waitForTimeout(250);
  await p.click('[data-show="' + idCorta + '"]'); await p.waitForTimeout(300);
  await esperarImgs(); l = await logos('.cab');
  ok(l.length === 1 && /corta-isotipo/.test(l[0].src) && l[0].cargado, 'encabezado de una producción: isotipo de Corta');
  ok(await p.evaluate(() => { const a = document.querySelector('.cab .av-logo'); return a && getComputedStyle(a).backgroundColor === 'rgb(204, 68, 16)' && parseFloat(getComputedStyle(a).borderRadius) < a.offsetWidth / 2; }), 'Corta sigue siendo el cuadrado naranja (DESIGN.md)');

  // Modo claro: el fondo del logo no cambia, así el logo blanco se sigue leyendo
  await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; render(); }); await p.waitForTimeout(200);
  await p.click('#nav button[data-v="fechas"]'); await p.waitForTimeout(250); await esperarImgs();
  ok(await p.evaluate(() => [...document.querySelectorAll('.av-logo')].every(a => ['rgb(204, 68, 16)', 'rgb(20, 20, 22)'].includes(getComputedStyle(a).backgroundColor) && getComputedStyle(a.querySelector('img')).filter === 'none')), 'modo claro: mismo fondo oscuro o naranja detrás del logo blanco, sin invertir');
  await p.screenshot({ path: cap('l4-fechas-claro') });
  await p.evaluate(() => { document.documentElement.dataset.tema = 'oscuro'; render(); });

  // Sin señal: los logos salen de la caché de la app (están en el SHELL de sw.js)
  const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); });
  if (sw) {
    await c.setOffline(true);
    await p.reload(); await p.waitForFunction(() => S.datos, null, { timeout: 20000 }); await p.waitForTimeout(500);
    await comoLaGrecia(); await p.click('#nav button[data-v="fechas"]'); await p.waitForTimeout(300); await esperarImgs();
    l = await logos('#main');
    ok(l.length > 0 && l.every(x => x.cargado), 'sin señal: los logos se ven igual (' + l.length + ')');
    await p.screenshot({ path: cap('l5-sin-senal') });
    await c.setOffline(false);
  } else ok(true, '(sin service worker en este navegador: no se prueba sin señal)');

  ok(!errs.length, errs.length ? 'errores de consola: ' + errs.slice(0, 3).join(' | ') : 'Sin errores de consola');
  await b.close();
  console.log(log.join('\n')); const f = log.filter(x => x.startsWith('FALLA'));
  if (f.length) { console.log('\n' + f.length + ' FALLAS'); process.exit(1); }
})().catch(e => { console.log('ROTO ' + e.message); process.exit(1); });
