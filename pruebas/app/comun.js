/* Navegador para las pruebas de la app: el dispositivo sale de DISPOSITIVO (iphone | android | pc).
 * iphone = Safari (WebKit) con pantalla, toque y user agent de iPhone 14; android = Chrome de un Pixel 7; pc = Chrome de escritorio.
 * Local: CHROME=/ruta/a/chrome para usar un Chrome instalado. */
const pw = require('playwright');
const DISP = process.env.DISPOSITIVO || 'android';
const PERFIL = {
  iphone: { motor: 'webkit', ...pw.devices['iPhone 14'] },
  android: { motor: 'chromium', ...pw.devices['Pixel 7'] },
  pc: { motor: 'chromium', viewport: { width: 1280, height: 800 } }
}[DISP];
const URL = process.env.DEMO_URL || 'http://localhost:4173';
async function abrir() {
  const op = { args: PERFIL.motor === 'chromium' ? ['--no-sandbox'] : [] };
  if (process.env.CHROME && PERFIL.motor === 'chromium') op.executablePath = process.env.CHROME;
  return pw[PERFIL.motor].launch(op);
}
async function contexto(b, extra) {
  const { motor, ...p } = PERFIL, { conGuia, ...mas } = extra || {};
  const c = await b.newContext(Object.assign({ timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR' }, p, mas));
  // las pruebas no salen a internet: el clima (Open-Meteo) responde vacío salvo que la prueba lo simule
  await c.addInitScript(() => {
    const orig = window.fetch.bind(window);
    window.fetch = (u, o) => /open-meteo\.com/.test(String(u && u.url || u)) ? Promise.resolve(new Response('{"results":[]}', { headers: { 'Content-Type': 'application/json' } })) : orig(u, o);
  });
  if (!(extra && extra.conGuia)) await c.addInitScript(() => { try { localStorage.setItem('guiaVista', '1'); } catch (e) {} }); // la guía de la primera vez taparía la pantalla: la prueba guia.js
  return c;
}
const esCel = DISP !== 'pc';
module.exports = { abrir, contexto, URL, DISP, esCel, motor: PERFIL.motor };
