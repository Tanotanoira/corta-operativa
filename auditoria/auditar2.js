// Auditoría 2 (gira, sin señal, roles, datos vacíos, temas). Sobre la demo con service worker:
//   set DEMO_SW=1 && node app-corta/demo/server.js     y en otra terminal:   node auditoria/auditar2.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.URL || 'http://localhost:4173/';
const OUT = path.join(__dirname, 'capturas2'); fs.mkdirSync(OUT, { recursive: true });
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const res = { notas: [], chicos: {}, raros: {}, axe: {}, consola: [], tiempos: {} };
const espera = ms => new Promise(r => setTimeout(r, ms));
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, locale: 'es-AR',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };

/** Interactivos de menos de 44×44 (mide la zona tocable real: tiene en cuenta ::after) y textos con undefined/null/NaN. */
const MEDIR = () => {
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const chicos = [];
  document.querySelectorAll('button,a[href],select,input:not([type=hidden]),label.subir,[role=button],[role=radio]').forEach(el => {
    if (!vis(el) || el.closest('label.subir') && el.tagName === 'INPUT') return;
    const r = el.getBoundingClientRect(), a = getComputedStyle(el, '::after');
    let w = r.width, h = r.height;
    if (a.content && a.content !== 'none' && a.position === 'absolute') { const i = parseFloat(a.top) || 0; w -= 2 * i; h -= 2 * i; } // inset negativo agranda
    if (w < 44 || h < 44) chicos.push((el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : el.tagName.toLowerCase()) + ' «' + (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30).replace(/\s+/g, ' ') + '» ' + Math.round(w) + '×' + Math.round(h));
  });
  const txt = document.body.innerText, raros = (txt.match(/[^\n]{0,30}\b(undefined|null|NaN|\[object Object\])\b[^\n]{0,30}/g) || []);
  return { chicos: [...new Set(chicos)], raros: raros, scrollX: document.documentElement.scrollWidth > innerWidth + 1 };
};

async function nueva(browser, opts, k) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') res.consola.push(m.text()); });
  page.on('pageerror', e => res.consola.push('pageerror: ' + e.message));
  await page.goto(BASE + '#k=' + k);
  return { ctx, page };
}
async function foto(page, nombre, completa) {
  await page.screenshot({ path: path.join(OUT, nombre + '.png'), fullPage: !!completa });
  const m = await page.evaluate(MEDIR);
  res.chicos[nombre] = m.chicos; if (m.raros.length) res.raros[nombre] = m.raros; if (m.scrollX) res.notas.push('Scroll horizontal en ' + nombre);
}
async function axe(page, nombre) {
  await page.addScriptTag({ content: AXE });
  res.axe[nombre] = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ' (' + v.nodes.length + '): ' + v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' · ')));
}
const clic = async (page, sel) => { await page.locator(sel).first().click(); await espera(450); };

(async () => {
  const browser = await chromium.launch();
  // 1. Celular, dueño: primera carga, Hoy, Pendientes, Fechas, show, matriz
  let { ctx, page } = await nueva(browser, MOVIL, 'demodemodemodemodemodemo');
  await espera(150); await foto(page, '01-carga-inicial');
  const t0 = Date.now(); await page.waitForSelector('#nav button', { timeout: 30000 }); res.tiempos['primera carga hasta ver Hoy (ms)'] = Date.now() - t0;
  await espera(1200); await foto(page, '02-hoy'); await axe(page, 'Hoy');
  await clic(page, '.tira button >> nth=1'); await foto(page, '03-hoy-dia-show', true); await clic(page, '.tira button >> nth=0');
  await clic(page, 'nav [data-v=tareas]'); await foto(page, '04-pendientes', true); await axe(page, 'Pendientes');
  await clic(page, 'nav [data-v=fechas]'); await foto(page, '05-fechas');
  await clic(page, '[data-modo=cal]'); await foto(page, '06-calendario');
  await clic(page, '[data-modo=gira]'); await foto(page, '07-matriz-gira'); await axe(page, 'Matriz gira');
  res.tiempos['matriz: ancho tabla vs pantalla'] = await page.evaluate(() => { const t = document.querySelector('.matriz table'), m = document.querySelector('.matriz'); return t ? Math.round(t.scrollWidth) + ' / ' + Math.round(m.clientWidth) : 'sin matriz'; });
  await clic(page, '[data-modo=""]'); await clic(page, '.card.tap[data-show]'); await foto(page, '08-show-resumen', true);
  for (const tab of ['staff', 'hoja', 'contactos']) { await clic(page, '[data-tab=' + tab + ']'); await foto(page, '09-show-' + tab, true); }
  await axe(page, 'Show');
  // pendientes del show: rider, seguros, comidas
  await clic(page, '[data-tab=resumen]');
  for (const p of ['Rider', 'Seguros', 'Comidas']) { const b = page.locator('.pen .cu[data-i="' + p + '"]').first(); if (await b.count()) { await b.click(); await espera(400); await foto(page, '10-pend-' + p.toLowerCase(), true); await b.click(); await espera(300); } }
  await clic(page, 'nav [data-v=fin]'); await foto(page, '11-finalizados', true); await axe(page, 'Finalizados');
  await clic(page, 'nav [data-v=conta]'); await espera(800); await foto(page, '12-contabilidad', true); await axe(page, 'Contabilidad');
  await clic(page, '#masB'); await foto(page, '13-mas');
  await clic(page, '[data-v=gastos]'); await foto(page, '14-gastos', true); await axe(page, 'Gastos');

  // 2. Sin señal: recargar y cargar cambios
  await clic(page, 'nav [data-v=hoy]'); await espera(1500); // que el service worker quede instalado
  res.notas.push('Service worker activo: ' + await page.evaluate(() => !!navigator.serviceWorker.controller));
  await ctx.setOffline(true);
  const t1 = Date.now(); await page.reload(); let ok = true;
  try { await page.waitForSelector('#nav button', { timeout: 15000 }); } catch (e) { ok = false; }
  res.tiempos['recarga sin señal hasta ver Hoy (ms)'] = ok ? Date.now() - t1 : 'no levantó en 15 s';
  await espera(800); await foto(page, '15-sin-senal-recarga');
  if (ok) {
    await clic(page, 'nav [data-v=tareas]');
    const tic = page.locator('.tarea .tic').first(); if (await tic.count()) { page.once('dialog', d => d.accept()); await tic.click(); await espera(700); await foto(page, '16-sin-senal-tilde'); }
    await clic(page, 'nav [data-v=fechas]'); await clic(page, '.card.tap[data-show]'); await clic(page, '[data-tab=hoja]');
    const ed = page.locator('[data-h=editar]').first(); if (await ed.count()) { await ed.click(); await espera(500); const n = page.locator('textarea[data-ed$="notas"]').first(); if (await n.count()) { await n.fill('Nota cargada sin señal (prueba)'); } await foto(page, '17-sin-senal-editor', true); const g = page.locator('[data-h=guardar]').first(); if (await g.count()) { await g.click(); await espera(700); } await foto(page, '18-sin-senal-guardado'); }
    await clic(page, '#estado'); await foto(page, '19-por-subir', true);
    res.notas.push('Pastilla sin señal: ' + await page.locator('#estado').innerText());
  }
  await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await espera(3000);
  await foto(page, '20-vuelve-la-senal'); res.notas.push('Pastilla al volver: ' + await page.locator('#estado').innerText());
  await ctx.close();

  // 3. Roles: otra persona del equipo y una sin shows
  for (const [k, n] of [['otraotraotraotraotraotra', 'productor'], ['ajenaajenaajenaajenaajena', 'sin-shows']]) {
    ({ ctx, page } = await nueva(browser, MOVIL, k));
    try { await page.waitForSelector('#nav button', { timeout: 20000 }); } catch (e) {}
    await espera(1000); await foto(page, '21-rol-' + n);
    res.notas.push('Barra ' + n + ': ' + (await page.locator('#nav').innerText()).replace(/\s+/g, ' ') + ' · botón ⋯: ' + (await page.locator('#masB:not([hidden])').count() ? 'sí' : 'no'));
    for (const v of ['fin', 'conta']) if (await page.locator('nav [data-v=' + v + ']').count()) { await clic(page, 'nav [data-v=' + v + ']'); await espera(600); await foto(page, '22-rol-' + n + '-' + v, true); }
    await ctx.close();
  }

  // 4. Escritorio y temas
  ({ ctx, page } = await nueva(browser, { viewport: { width: 1440, height: 900 }, locale: 'es-AR' }, 'demodemodemodemodemodemo'));
  await page.waitForSelector('#nav button'); await espera(1200);
  await foto(page, '30-pc-hoy'); await clic(page, 'nav [data-v=fechas]'); await clic(page, '[data-modo=gira]'); await foto(page, '31-pc-matriz');
  await clic(page, '[data-modo=""]'); await clic(page, '.card.tap[data-show]'); await clic(page, '[data-tab=hoja]'); await foto(page, '32-pc-hoja');
  await clic(page, 'nav [data-v=conta]'); await espera(800); await foto(page, '33-pc-contabilidad'); await axe(page, 'PC Contabilidad oscuro');
  await clic(page, '#tema'); await espera(300); await foto(page, '34-pc-contabilidad-claro'); await axe(page, 'PC Contabilidad claro');
  await clic(page, 'nav [data-v=hoy]'); await foto(page, '35-pc-hoy-claro'); await axe(page, 'PC Hoy claro');
  await clic(page, 'nav [data-v=tareas]'); await foto(page, '36-pc-pendientes-claro'); await axe(page, 'PC Pendientes claro');
  await clic(page, '#tema');
  await ctx.close(); await browser.close();
  fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(res, null, 1));
  console.log('ok');
})().catch(e => { console.error(e); fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(res, null, 1)); process.exit(1); });
