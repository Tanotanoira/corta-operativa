/* Guía de la primera vez: se abre sola una sola vez, marca lo que nombra, cambia según el rol, se puede saltar y no carga nada. */
const { abrir, contexto, URL, DISP, motor } = require('./comun');
const log = [], errs = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
const cap = n => (process.env.CAPTURAS || '/tmp') + '/' + DISP + '-' + n + '.png';
(async () => {
  const b = await abrir();
  const nueva = async (k, instalada = true) => {
    const c = await contexto(b, { conGuia: true }); if (instalada) await c.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.syncs = 0; p.on('request', q => { if (/"op":"sync"/.test(q.postData() || '')) p.syncs++; });
    await p.goto(URL + '/#k=' + k); await p.waitForFunction(() => S.datos && S.ult, null, { timeout: 20000 }); await p.waitForTimeout(900); return p;
  };
  const visible = p => p.evaluate(() => !$('#guia').hidden), titulo = p => p.innerText('#guiaT');
  const recorrer = async (p, pre) => {
    const ts = []; for (let i = 0; i < 15; i++) {
      await p.waitForFunction(() => $(GUIA.pasos[GUIA.i].en), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(450); const x = await p.evaluate(() => { const s = GUIA.pasos[GUIA.i], e = $(s.en), r = e && e.getBoundingClientRect(), c = $('#guia .paso').getBoundingClientRect(); return { t: s.t, esta: !!(r && r.width), pisa: !!r && !(c.bottom <= r.top || c.top >= r.bottom), fuera: c.top < 0 || c.bottom > innerHeight + 1 || c.left < 0 || c.right > innerWidth + 1 }; });
      ts.push(x); if (pre) await p.screenshot({ path: cap(pre + (i + 1)) }); const ult = await p.evaluate(() => GUIA.i === GUIA.pasos.length - 1); if (ult) break; await p.click('[data-guia="sigue"]');
    } return ts;
  };
  const p = await nueva('demodemodemodemodemodemo');
  ok(await visible(p) && /Hola, Persona/.test(await titulo(p)), 'la primera vez se abre sola y saluda por el nombre');
  const ts = await recorrer(p, 'guia');
  ok(ts.length >= 8 && ts.every(x => x.esta), 'cada paso marca algo que está en la pantalla: ' + ts.filter(x => !x.esta).map(x => x.t).join(', '));
  ok(ts.every(x => !x.pisa && !x.fuera), 'el texto nunca tapa lo que marca ni se sale de la pantalla: ' + ts.filter(x => x.pisa || x.fuera).map(x => x.t).join(', '));
  ok(ts.some(x => /Tu equipo/.test(x.t)), 'a Tano le muestra cómo sumar gente');
  await p.click('[data-guia="atras"]'); await p.click('[data-guia="sigue"]'); await p.click('[data-guia="sigue"]');
  ok(!(await visible(p)) && await p.evaluate(() => S.vista === 'hoy') && p.syncs === 0, 'al terminar vuelve a Hoy y no cambió ningún dato');
  await p.reload(); await p.waitForFunction(() => S.datos && S.ult); await p.waitForTimeout(900); ok(!(await visible(p)), 'no se abre de nuevo');
  await p.evaluate(() => { S.vista = 'mas'; render(); }); await p.click('[data-guia="abrir"]'); ok(await visible(p), 'se puede volver a ver desde Más');
  await p.keyboard.press('Tab'); ok(await p.evaluate(() => !!document.activeElement.closest('#guia')), 'el teclado no se sale de la guía'); await p.keyboard.press('Escape'); ok(!(await visible(p)), 'Escape la cierra');
  const e = await nueva('otraotraotraotraotraotra'), te = await recorrer(e); ok(te.every(x => x.esta) && !te.some(x => /Tu equipo/.test(x.t)) && te.some(x => /Staff/.test(x.t)), 'equipo: ve lo suyo, sin la parte de Tano');
  await e.click('[data-guia="avisos"]'); ok(await e.evaluate(() => S.vista === 'avisos'), 'el último paso lleva a activar los avisos');
  const bd = await nueva('bandabandabandabandabanda'), tb = await recorrer(bd); ok(tb.every(x => x.esta) && !tb.some(x => /Staff|Pendientes|equipo/.test(x.t)), 'banda: solo Hoy, fechas y hoja de ruta (' + tb.length + ' pasos)' + tb.filter(x => !x.esta).map(x => x.t).join());
  const sz = await nueva('otraotraotraotraotraotra'); await sz.click('[data-guia="saltar"]'); ok(!(await visible(sz)), 'se puede saltar');
  if (motor === 'webkit') { const s = await nueva('otraotraotraotraotraotra', false); ok(/instalá la app/.test(await titulo(s)) && await s.evaluate(() => GUIA.pasos.length) === 1, 'iPhone sin instalar: primero explica cómo instalarla'); await s.click('[data-guia="saltar"]'); ok(!(await s.evaluate(() => localStorage.getItem('guiaVista'))), 'y la guía completa queda para cuando esté instalada'); }
  await b.close(); ok(!errs.length, errs.length ? 'errores: ' + errs.join(' | ') : 'Sin errores de consola'); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
