// Auditoría UX/UI de la app con Playwright (sobre la demo con datos inventados: node app-corta/demo/server.js).
// Uso: node auditoria/auditar.js  → capturas en auditoria/capturas y resultados en auditoria/capturas/resultado.json
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const URL0 = process.env.URL || 'http://localhost:4173/#k=demodemodemodemodemodemo';
const OUT = path.join(__dirname, 'capturas'); fs.mkdirSync(OUT, { recursive: true });
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const res = { pasos: [], consola: [], axe: {}, chequeos: {} };
const espera = ms => new Promise(r => setTimeout(r, ms));

/** Chequeos en la página: scroll horizontal, cosas fuera de pantalla, botones chicos, textos cortados, nombres accesibles, encabezados. */
const CHEQUEO = () => {
  const vw = innerWidth, out = { scrollX: document.documentElement.scrollWidth > vw + 1, anchoDoc: document.documentElement.scrollWidth, fuera: [], chicos: [], cortados: [], sinNombre: [], encabezados: [] };
  const desc = el => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' «' + (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().slice(0, 40).replace(/\s+/g, ' ') + '»');
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0; };
  document.querySelectorAll('body *').forEach(el => { if (!vis(el)) return; const r = el.getBoundingClientRect(); if (r.right > vw + 2 && getComputedStyle(el).position !== 'fixed' && !el.closest('.tira,.filtros,.matriz')) out.fuera.push(desc(el) + ' (borde derecho ' + Math.round(r.right) + ')'); });
  document.querySelectorAll('button,a[href],select,input:not([type=hidden]),label.subir,[role=button]').forEach(el => {
    if (!vis(el)) return; const r = el.getBoundingClientRect();
    if ((r.height < 44 || r.width < 44) && !(el.tagName === 'A' && getComputedStyle(el).display === 'inline')) out.chicos.push(desc(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    const nombre = (el.getAttribute('aria-label') || el.innerText || el.title || el.value || (el.labels && el.labels[0] && el.labels[0].innerText) || el.placeholder || '').trim();
    if (!nombre) out.sinNombre.push(desc(el));
  });
  document.querySelectorAll('.t1,.t2,small,.chip,b,span').forEach(el => { if (vis(el) && el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(getComputedStyle(el).overflow + getComputedStyle(el).textOverflow)) out.cortados.push(desc(el)); });
  document.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => { if (vis(h)) out.encabezados.push(h.tagName + ' ' + h.innerText.trim().slice(0, 40).replace(/\s+/g, ' ')); });
  out.chicos = [...new Set(out.chicos)].slice(0, 40); out.fuera = [...new Set(out.fuera)].slice(0, 20); out.cortados = [...new Set(out.cortados)].slice(0, 20); out.sinNombre = [...new Set(out.sinNombre)].slice(0, 20);
  return out;
};

async function recorrido(nombre, viewport, opts) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(Object.assign({ viewport, deviceScaleFactor: 1, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' }, opts || {}));
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') res.consola.push(nombre + ' · ' + m.type() + ': ' + m.text()); });
  page.on('pageerror', e => res.consola.push(nombre + ' · pageerror: ' + e.message));
  let n = 0;
  const foto = async (paso, nota, completa) => {
    n++; const f = nombre + '-' + String(n).padStart(2, '0') + '-' + paso + '.png';
    await page.screenshot({ path: path.join(OUT, f), fullPage: !!completa });
    const ch = await page.evaluate(CHEQUEO);
    res.pasos.push({ vp: nombre, paso, nota: nota || '', foto: f, chequeo: ch });
    return ch;
  };
  const axe = async paso => {
    await page.addScriptTag({ content: AXE });
    const r = await page.evaluate(async () => { const x = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] }); return x.violations.map(v => ({ id: v.id, impacto: v.impact, ayuda: v.help, n: v.nodes.length, ejemplos: v.nodes.slice(0, 4).map(z => z.target.join(' ') + (z.failureSummary ? ' → ' + z.failureSummary.split('\n').slice(1, 2).join(' ').trim() : '')) })); });
    res.axe[nombre + ' · ' + paso] = r;
  };
  const clic = async sel => { await page.locator(sel).first().click(); await espera(500); };
  const t0 = Date.now();
  await page.goto(URL0); await page.waitForSelector('#nav button', { timeout: 20000 }); await espera(1500);
  res.chequeos[nombre + ' carga (ms)'] = Date.now() - t0;
  await foto('hoy', 'Primera impresión'); await axe('Hoy');
  // día con show (mañana en la demo)
  if (await page.locator('.tira button').nth(1).count()) { await clic('.tira button >> nth=1'); await foto('hoy-dia-show', 'Otro día de la tira', true); await clic('.tira button >> nth=0'); }
  await clic('nav button[data-v=tareas]'); await foto('pendientes', 'Lista de tareas', true); await axe('Pendientes');
  await clic('.cuenta3 button >> nth=2'); await foto('pendientes-filtro', 'Filtro Más adelante'); await clic('.cuenta3 button >> nth=2');
  // abrir un pendiente (staff → elegir persona)
  await clic('.tarea .cu'); await foto('pendiente-abierto', 'Primer pendiente abierto', true); await axe('Show con pendiente abierto');
  // fechas
  await clic('nav button[data-v=fechas]'); await foto('fechas', 'Lista de fechas'); await axe('Fechas');
  await page.fill('#buscar', 'zzzz'); await espera(400); await foto('fechas-vacio', 'Búsqueda sin resultados (estado vacío)'); await page.fill('#buscar', ''); await espera(300);
  await clic('[data-modo=cal]'); await foto('calendario', 'Calendario mensual'); await axe('Calendario');
  await clic('[data-modo=gira]'); await foto('por-gira', 'Vista por gira');
  await clic('[data-modo=""]');
  // show: pestañas
  await clic('.card.tap[data-show]'); await foto('show-resumen', 'Detalle del show', true);
  for (const tab of ['staff', 'hoja', 'contactos']) { const b = page.locator('[data-tab=' + tab + ']').first(); if (await b.count()) { await b.click(); await espera(500); await foto('show-' + tab, 'Pestaña ' + tab, true); } }
  await axe('Show pestañas');
  // gastos: mandar vacío para ver el error
  for (const v of ['fin', 'conta']) if (await page.locator('nav button[data-v=' + v + ']').count()) { await clic('nav button[data-v=' + v + ']'); await espera(800); await foto(v, v === 'fin' ? 'Finalizados' : 'Contabilidad', true); await axe(v); }
  if (await page.locator('nav button[data-v=gastos]').count() || await page.locator('#masB:not([hidden])').count()) {
    if (!(await page.locator('nav button[data-v=gastos]').count())) { await clic('#masB'); await foto('mas', 'Menú Más'); await axe('Más'); }
    await clic('[data-v=gastos]'); await foto('gastos', 'Gastos', true); await axe('Gastos');
    const g = page.locator('[data-a=gasto], button:has-text("Guardar gasto"), button:has-text("Guardar")').first();
    if (await g.count()) { await g.click(); await espera(600); await foto('gastos-error', 'Guardar sin completar (error)'); }
  }
  // sin señal: cargar un gasto
  await ctx.setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event('offline'))); await espera(500);
  await foto('sin-senal', 'Sin señal');
  await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await espera(1500);
  await clic('#estado'); await foto('por-subir', 'Pastilla de arriba → Por subir');
  if (await page.locator('#masB:not([hidden])').count()) { await clic('#masB'); await clic('[data-v=equipo]'); await espera(800); await foto('equipo', 'Equipo'); }
  // tema claro
  await clic('nav button[data-v=hoy]'); await clic('#tema'); await foto('hoy-claro', 'Modo claro'); await axe('Hoy claro'); await clic('#tema');
  // teclado: foco visible
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  res.chequeos[nombre + ' foco'] = await page.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return a.tagName + ' «' + (a.innerText || '').trim().slice(0, 30) + '» outline=' + s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor; });
  await foto('foco-teclado', 'Foco con Tab');
  await browser.close();
}

(async () => {
  await recorrido('desktop', { width: 1440, height: 900 });
  await recorrido('mobile', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(res, null, 1));
  console.log('ok', res.pasos.length, 'capturas');
})().catch(e => { console.error(e); fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(res, null, 1)); process.exit(1); });
