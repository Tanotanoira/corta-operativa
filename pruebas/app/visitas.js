/* Cloudflare Web Analytics: carga solo en app.cortaproducciones.ar, con el token del panel, sin "spa", y nunca ve
 * la clave del link. Se simula el dominio real con la demo y el script de Cloudflare se reemplaza por uno que anota
 * qué dirección vio al cargar (no sale nada a internet). */
const fs = require('fs'), path = require('path');
const { abrir, contexto, URL } = require('./comun');
const log = []; const ok = (c, m) => log.push((c ? 'OK   ' : 'FALLA ') + m);
(async () => {
  const b = await abrir(); const c = await contexto(b, { serviceWorkers: 'block' });
  const vistos = [];
  await c.exposeFunction('__beaconVio', x => vistos.push(x));
  await c.route(/static\.cloudflareinsights\.com/, r => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: "const s=document.querySelector('script[data-cf-beacon]'); window.__beaconVio({ url: location.href, conf: s && s.getAttribute('data-cf-beacon') });" }));
  await c.route('https://app.cortaproducciones.ar/**', async r => { const u = new globalThis.URL(r.request().url()); await r.fulfill({ response: await r.fetch({ url: URL + u.pathname + u.search }) }); });
  const p0 = await c.newPage(); await p0.goto(URL + '/#k=demodemodemodemodemodemo'); await p0.waitForFunction(() => typeof S !== 'undefined' && S.datos, null, { timeout: 20000 }); await p0.waitForTimeout(1000);
  ok(vistos.length === 0 && !(await p0.$('script[data-cf-beacon]')), 'en la demo no carga');
  await p0.close();
  const p = await c.newPage();
  await p.goto('https://app.cortaproducciones.ar/#k=CLAVESECRETA1234567890abcd');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.datos, null, { timeout: 30000 });
  for (let i = 0; i < 20 && !vistos.length; i++) await p.waitForTimeout(250);
  ok(vistos.length === 1, 'en la app real carga una vez');
  ok(vistos.length && !/CLAVESECRETA|k=/.test(vistos[0].url), 'cuando carga, la dirección ya no tiene la clave (' + (vistos[0] || {}).url + ')');
  const conf = vistos.length ? JSON.parse(vistos[0].conf) : {};
  ok(conf.token === 'cc9e7f2dcb1245fea2ca46788acdc8e5' && !('spa' in conf), 'con el token del panel y sin "spa"');
  const sw = fs.readFileSync(path.join(__dirname, '../../app-corta/public/sw.js'), 'utf8'), av = fs.readFileSync(path.join(__dirname, '../../app-corta/avance.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, '../../app-corta/public/index.html'), 'utf8');
  ok(!/cloudflareinsights/.test(sw), 'fuera del SHELL del service worker');
  ok(!/cloudflareinsights/.test(av) && !/cloudflareinsights/.test(html), 'las páginas /avance/ y el HTML no lo cargan solos (lo agrega la app después de limpiar la dirección)');
  await b.close(); console.log(log.join('\n')); process.exitCode = log.some(l => l.startsWith('FALLA')) ? 1 : 0;
})().catch(e => { console.log(log.join('\n')); console.log('ROTO', e.message); process.exit(1); });
