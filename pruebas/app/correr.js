/* Corre las pruebas de la app en la demo, cada una con la demo recién arrancada (datos inventados).
 * node pruebas/app/correr.js [altas giras posteos]   ·   DISPOSITIVO=iphone|android|pc   ·   CAPTURAS=carpeta */
const { spawn, execFileSync } = require('child_process');
const path = require('path');
const http = require('http');
const suites = process.argv.slice(2).length ? process.argv.slice(2) : ['altas', 'sinplanilla', 'giras', 'posteos', 'diseno', 'invitados', 'calendario', 'cobros', 'viajes', 'avisos', 'setlist', 'responsables', 'accesos', 'liquidacion', 'convocatorias', 'misbandas', 'hospitality', 'anuncio', 'ficha', 'recibos', 'panel', 'grilla', 'pulido', 'pagotodos', 'gira', 'sentry', 'visitas', 'logos', 'lectura', 'guia', 'bandas', 'persona'];
const espera = () => new Promise((ok, mal) => { let n = 0; const t = setInterval(() => { http.get('http://localhost:4173/', r => { r.resume(); clearInterval(t); ok(); }).on('error', () => { if (++n > 50) { clearInterval(t); mal(new Error('la demo no arrancó')); } }); }, 200); });
(async () => {
  let mal = 0;
  for (const s of suites) {
    const demo = spawn('node', [path.join(__dirname, '..', '..', 'app-corta', 'demo', 'server.js')], { env: Object.assign({}, process.env, { DEMO_SW: '1', TZ: 'America/Argentina/Buenos_Aires' }), stdio: 'ignore' });
    try {
      await espera();
      await new Promise(r => setTimeout(r, 300));
      if (demo.exitCode !== null) throw new Error('No pude arrancar la demo: ¿hay otra corriendo en el puerto 4173?');
      console.log('\n== ' + s + ' · ' + (process.env.DISPOSITIVO || 'android'));
      try { console.log(execFileSync('node', [path.join(__dirname, s + '.js')], { encoding: 'utf8', timeout: 300000 })); }
      catch (e) {
        mal++; const out = (e.stdout || '') + (e.stderr || ''); console.log(out);
        // en GitHub: cada falla como aviso visible en la corrida y en el PR
        if (process.env.GITHUB_ACTIONS) out.split('\n').filter(l => /^(FALLA|ROTO|ERRORES|Error|TypeError)/.test(l) || /Timeout|Executable/.test(l)).slice(0, 8)
          .forEach(l => console.log('::error title=' + s + ' en ' + (process.env.DISPOSITIVO || 'android') + '::' + l.replace(/\r?\n/g, ' ').slice(0, 300)));
      }
    } finally { demo.kill(); await new Promise(r => setTimeout(r, 300)); }
  }
  console.log(mal ? '\n' + mal + ' prueba(s) con fallas' : '\nTodo bien');
  process.exit(mal ? 1 : 0);
})();
