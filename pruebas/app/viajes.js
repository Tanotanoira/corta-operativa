/* Prueba de viajes y hotel como datos en la hoja de ruta + Mapa del día en Hoy (demo). */
const { abrir, contexto, URL, DISP } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir(); const c = await contexto(b);
  await c.route(/maps\.google\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>mapa de prueba</body></html>' })); // sin salir a internet
  const p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to fetch|ERR_INTERNET/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const quieto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !S.sync && !S.cola.length, null, { timeout: 20000 }); await p.waitForTimeout(300); };
  await p.goto(URL + '/#k=demodemodemodemodemodemo'); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await quieto();
  const fecha = await p.evaluate(() => S.datos.fechas.find(f => f.id === 'S101').fecha);
  await p.evaluate(() => { S.vista = 'show'; S.show = 'S101'; S.tab = 'hoja'; render(); }); await p.waitForTimeout(300);
  await p.click('[data-h="nuevo"]'); await p.waitForTimeout(200);
  const ed = (k, v) => p.fill('[data-ed="' + k + '"]', v);
  await ed('fecha', fecha); await ed('titulo', 'Día de viaje inventado'); await ed('dir', 'Av. Inventada 1234, CABA');
  await p.click('[data-h="sumar"][data-l="tramos"]'); await p.waitForTimeout(200);
  await p.selectOption('[data-ed="tramos.0.tipo"]', 'Vuelo'); await ed('tramos.0.num', 'XX1234'); await ed('tramos.0.desde', 'Aeropuerto Inventado'); await ed('tramos.0.hasta', 'Ciudad Ficticia');
  await ed('tramos.0.sale', '0810'); await p.press('[data-ed="tramos.0.sale"]', 'Tab'); await ed('tramos.0.reserva', 'RESERVA1'); await ed('tramos.0.quienes', 'Banda y técnico');
  await ed('hotel.nombre', 'Hotel Inventado'); await ed('hotel.dir', 'Calle Falsa 123, CABA'); await ed('hotel.checkin', '14'); await p.press('[data-ed="hotel.checkin"]', 'Tab'); await ed('hotel.reserva', 'HOTEL99');
  await p.screenshot({ path: cap('v1-editor'), fullPage: false });
  await p.click('[data-h="guardar"]'); await quieto();
  const txt = await p.innerText('#main');
  ok(/Vuelo XX1234 · Aeropuerto Inventado → Ciudad Ficticia/.test(txt) && /Sale 08:10/.test(txt), 'el tramo se ve como dato (tipo, número, desde → hasta, horario)');
  ok(/RESERVA1/.test(txt) && /Banda y técnico/.test(txt), 'con reserva y quiénes viajan');
  ok(/Check-in 14:00/.test(txt) && /HOTEL99/.test(txt), 'hotel con check-in y reserva');
  ok(await p.evaluate(() => JSON.stringify(Object.values(S.datos.hdrs || {})).includes('XX1234')), 'la Base lo guardó (pasa el filtro de campos)');
  await p.screenshot({ path: cap('v2-hoja') });
  const pdf = await p.evaluate(async () => (await pdfHoja(S.datos.fechas.find(f => f.id === 'S101'), true)).output());
  const ptxt = (pdf.match(/\((?:[^()\\]|\\.)*\) Tj/g) || []).map(x => x.slice(1, -4)).join(' '); // texto del PDF (jsPDF escribe palabra por palabra)
  ok(/Vuelo XX1234: Aeropuerto Inventado a Ciudad Ficticia · sale 08:10\. Reserva: RESERVA1 Viajan: Banda y t/.test(ptxt), 'el PDF de la hoja de ruta trae el tramo con reserva y quiénes viajan');
  ok(/Check-in 14:00 Reserva: HOTEL99/.test(ptxt), 'el PDF trae check-in y reserva del hotel');
  await p.click('#nav button[data-v="hoy"]'); await p.waitForTimeout(200);
  await p.evaluate(f => { S.hoyDia = f; render(); }, fecha); await p.waitForTimeout(300);
  const pts = await p.$$eval('.mapa-dia .pto .t2', xs => xs.map(x => x.textContent));
  ok(pts.includes('Aeropuerto Inventado') && pts.includes('Calle Falsa 123, CABA') && pts.includes('Av. Inventada 1234, CABA'), 'Mapa del día con viaje, hotel y lugar: ' + pts.length + ' puntos');
  const ruta = await p.getAttribute('.mapa-dia a.btn.p', 'href');
  ok(/maps\/dir\/\?api=1&origin=.+&destination=.+&waypoints=/.test(ruta), 'recorrido completo en Google Maps');
  ok((await p.$$('.mapa-dia .rapidos a.chip')).length === 6, '"Cerca del lugar": farmacia, comida, cajero…');
  await p.click('[data-mp]'); await p.waitForSelector('.mapa-emb', { timeout: 5000 });
  ok(true, '"Ver mapa" muestra el mapa (solo cuando se pide)');
  await p.screenshot({ path: cap('v3-mapa') });
  await b.close(); console.log(log.join('\n')); console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola'); process.exitCode = log.some(l => l.startsWith('FALLA')) || errs.length ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
