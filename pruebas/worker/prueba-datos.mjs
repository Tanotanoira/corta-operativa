// Fase 2, paso 3: app-corta/datos.js tiene que leer y filtrar EXACTAMENTE igual que Apps Script (base-operativa/).
// Misma Base de prueba (simulador, datos inventados) para los dos lados: Apps Script la lee con SpreadsheetApp y
// el Worker con la API de Sheets simulada (sheets-simulado.cjs). Las salidas se comparan campo por campo.
process.env.TZ = 'America/Argentina/Buenos_Aires'; // como el script real
import { createRequire } from 'node:module';
import { generateKeyPairSync } from 'node:crypto';
import vm from 'node:vm';
import { leerCrudo, asignados, ve, idFila, giraFila, porId, valorCrudo, letra, fechasDe } from '../../app-corta/datos.js';
import { olvidarToken } from '../../app-corta/google.js';
const require = createRequire(import.meta.url);
const { armar, dia } = require('../simulador/base-prueba.js');
const { googleDe } = require('./sheets-simulado.cjs');

const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
/** Primera diferencia entre dos valores (ruta y los dos lados), o '' si son iguales. */
function dif(a, b, ruta = '') {
  const ta = Object.prototype.toString.call(a), tb = Object.prototype.toString.call(b);
  if (ta !== tb) return ruta + ': tipo ' + ta + ' ≠ ' + tb + ' (' + JSON.stringify(a) + ' / ' + JSON.stringify(b) + ')';
  if (ta === '[object Date]') return a.getTime() === b.getTime() ? '' : ruta + ': ' + a.toISOString() + ' ≠ ' + b.toISOString();
  if (ta === '[object Array]') { if (a.length !== b.length) return ruta + ': largo ' + a.length + ' ≠ ' + b.length; for (let i = 0; i < a.length; i++) { const x = dif(a[i], b[i], ruta + '[' + i + ']'); if (x) return x; } return ''; }
  if (ta === '[object Object]') {
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.join('|') !== kb.join('|')) return ruta + ': claves ' + ka.join(',') + ' ≠ ' + kb.join(',');
    for (const k of ka) { const x = dif(a[k], b[k], ruta + '.' + k); if (x) return x; }
    return '';
  }
  return a === b ? '' : ruta + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b);
}
// Los objetos de Apps Script vienen de otro contexto (vm): se pasan a objetos de acá sin perder las fechas
const deVm = x => x instanceof Object && typeof x.getTime === 'function' && Object.prototype.toString.call(x) === '[object Date]' ? new Date(x.getTime())
  : Array.isArray(x) ? x.map(deVm) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).map(k => [k, deVm(x[k])])) : x;

/* ---------- Base de prueba, con lo que la Base de base-prueba.js no trae ---------- */
const B = armar();
const as = codigo => vm.runInContext(codigo, B.ctx);
const reiniciarAS = () => as("TERC_ = null; RM_CACHE_ = null; subirVer_('base');"); // cachés por ejecución de Apps Script
const S = B.ss.getSheetByName('Shows'), G = B.ss.getSheetByName('Giras'), cS = n => B.enc('Shows').indexOf(n) + 1, cG = n => B.enc('Giras').indexOf(n) + 1;
const filaDe = (h, c, id) => h.getRange(4, c, h.getLastRow() - 3, 1).getDisplayValues().findIndex(r => r[0] === id) + 4;
// links de los tres tipos: texto con link (ya están en Staff y seguro), =HYPERLINK y Contabilidad
S.getRange(filaDe(S, cS('ID'), 'S01'), cS('Hoja de ruta')).setFormula('=HYPERLINK("https://docs.google.com/document/d/HDRs01xxxxxxxxxxxxxxxxx/edit";"Abrir")');
S.getRange(filaDe(S, cS('ID'), 'S02'), cS('Contabilidad')).setRichTextValue(B.ctx.SpreadsheetApp.newRichTextValue().setText('Liquidación').setLinkUrl('https://docs.google.com/spreadsheets/d/LIQs02xxxxxxxxxxxxxxxx/edit').build());
// fecha con hora, un número que no es fecha, un tilde y un texto con espacios
const fS1 = filaDe(S, cS('ID'), 'S01');
S.getRange(fS1, cS('Creado')).setValue(new Date(2026, 10, 3, 18, 45)).setNumberFormat('dd/mm/yyyy hh:mm');
S.getRange(fS1, cS('% listo')).setValue(0.75);
S.getRange(fS1, cS('Rider')).setValue(true);
S.getRange(fS1, cS('Notas')).setValue('  con espacios  ');
// un show sin responsables que solo ve el road manager del artista, y uno cerrado
[['S06', dia(15), 'Solista Demo', 'Bar Inventado', 'La Plata', 'Confirmado', ''], ['S07', dia(5), 'Banda Inventada', 'Viejo Club', 'CABA', 'Cancelado', 'Ana Prueba']].forEach(x => {
  const r = S.getLastRow() + 1, e = B.enc('Shows');
  S.getRange(r, 1, 1, e.length).setValues([e.map(c => ({ ID: x[0], Fecha: x[1], Artista: x[2], 'Evento / Venue': x[3], Ciudad: x[4], Tipo: 'Management', Estado: x[5], Responsable: x[6] }[c] ?? ''))]);
});
// parte 3: fechas pasadas (la de hace 2 días todavía se ve, la de hace 3 no), un Booking a cargo de Tano con Ana de 2°,
// requisitos con detalle, contacto clave, y el nombre real de Tano en Equipo (lo usa "equipo" de cada fecha)
[['S08', dia(-3), 'Banda Inventada', 'Club Viejo', 'CABA', 'Confirmado', 'Ana Prueba', '', 'Management'],
 ['S09', dia(-2), 'Banda Inventada', 'Club Justo', 'CABA', 'Confirmado', 'Ana Prueba', '', 'Management'],
 ['S10', dia(-1), 'Solista Demo', 'A confirmar', 'A confirmar', 'A confirmar', '', '', 'Management'],
 ['S11', dia(12), '', 'Fiesta Corta', 'San Isidro', 'Confirmado', 'Ignacio Tanoira', 'Ana Prueba', 'Booking'],
 ['S12', '', 'Banda Inventada', 'Sin fecha todavía', 'Tucumán', 'A confirmar', 'Beto Prueba', '', 'Producción']].forEach(x => {
  const r = S.getLastRow() + 1, e = B.enc('Shows');
  S.getRange(r, 1, 1, e.length).setValues([e.map(c => ({ ID: x[0], Fecha: x[1], Artista: x[2], 'Evento / Venue': x[3], Ciudad: x[4], Estado: x[5], Responsable: x[6], '2° responsable': x[7], Tipo: x[8],
    Rider: 'Sí', 'Detalle Rider': 'mandado por mail', 'Contacto clave': 'Vera · 11 5555', 'Estado de pago': 'Datos enviados', Falta: 'Backline', Notas: 'nota ' + x[0] }[c] ?? ''))]);
});
S.getRange(filaDe(S, cS('ID'), 'S11'), cS('Contabilidad')).setRichTextValue(B.ctx.SpreadsheetApp.newRichTextValue().setText('Liq').setLinkUrl('https://docs.google.com/spreadsheets/d/LIQs11xxxxxxxxxxxxxxxx/edit').build());
S.getRange(filaDe(S, cS('ID'), 'S12'), cS('Contabilidad')).setRichTextValue(B.ctx.SpreadsheetApp.newRichTextValue().setText('Liq').setLinkUrl('https://docs.google.com/spreadsheets/d/LIQs12xxxxxxxxxxxxxxxx/edit').build());
{ const fG = filaDe(G, cG('ID'), 'S04'); G.getRange(fG, cG('Arreglo')).setValue('70/30'); G.getRange(fG, cG('Comidas')).setValue('No'); G.getRange(fG, cG('Detalle Comidas')).setValue('vegano x2'); G.getRange(fG, cG('Estado de pago')).setValue('Pagado'); }
B.ss.getSheetByName('Equipo').getRange(2, 1).setValue('Ignacio Tanoira');
// una fila vacía en el medio de Giras (la API la manda como fila vacía)
G.getRange(G.getLastRow() + 2, cG('Gira'), 1, 3).setValues([['G02', '', '']]);
G.getRange(G.getLastRow(), cG('Artista'), 1, 2).setValues([['Solista Demo', 'Gira Chica']]);
// Contactos (encabezados en la fila 3, como la Base real)
const C = B.ss.getSheetByName('Contactos');
C.getRange(3, 1, 1, 9).setValues([['ID', 'Show', 'Rol', 'Nombre', 'Empresa', 'Teléfono', 'Mail', 'Notas', 'Clave']]);
C.getRange(4, 1, 4, 9).setValues([
  ['S01', '', 'Técnica', 'Tito Técnico', 'Sonido SA', '+54 9 11 3333-3333', 'tito@example.com', '', 'C0000000001'],
  ['S01', '', 'Venue / Programación', ' Vera Venue ', 'Club Prueba', '', '', 'llamar tarde', 'C0000000002'],
  ['', '', '', '', '', '', '', '', ''],
  ['G01', '', 'Rol inventado', 'Gina Gira', '', '', '', '', 'C0000000003']]);
// road manager de Solista Demo (Listas, columna C)
B.ss.getSheetByName('Listas').getRange(2, 1, 1, 3).setValues([['Solista Demo', '', 'Rita Road']]);

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GSHEETS_SA: JSON.stringify({ client_email: 'lector@prueba.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) };
const google = googleDe(B);
const ASCrudo = () => { reiniciarAS(); return deVm(as('(() => { const ss = base_(); return { dS: datosBase_(), dG: datosHoja_(ss, GIRA.hoja), dc: datosContactos_(ss), rms: roadManagers_(), terceros: terceros_() }; })()')); };
const sinHoja = d => d && { enc: d.enc, vals: d.vals, disp: d.disp, urls: d.urls }; // sh y ss son de Apps Script

async function comparar(titulo) {
  olvidarToken(); google.pedidos.length = 0;
  const w = await leerCrudo(env, google.fetch, B.BASE_ID), a = ASCrudo();
  const partes = [['Shows', sinHoja(a.dS), w.dS], ['Giras', sinHoja(a.dG), w.dG], ['Contactos', { enc: a.dc.enc, filas: a.dc.filas }, w.dc], ['road managers (Listas)', a.rms, w.rms], ['3° responsables', a.terceros, w.terceros]];
  partes.forEach(([n, x, y]) => { const d = dif(x, y); ok(!d, titulo + ': ' + n + ' igual que Apps Script' + (d ? ' → ' + d : '')); });
  return { w, a };
}

/* ---------- 1. Lo crudo ---------- */
let { w } = await comparar('sin reemplazos');
ok(google.pedidos.filter(u => !u.includes('oauth2')).length === 8 && google.pedidos.filter(u => u.includes('oauth2')).length === 1, 'lee todo en 8 pedidos a Google (2 tandas en paralelo) y pide el token una sola vez: ' + google.pedidos.length + ' pedidos');
{ // control: la comparación detecta una diferencia (si no, las pruebas de igualdad no prueban nada)
  const a = sinHoja(ASCrudo().dS), b = JSON.parse(JSON.stringify(sinHoja(w.dS)));
  b.disp[1][3] += 'x';
  const c = sinHoja(w.dS), fechaCorrida = { ...c, vals: c.vals.map((r, i) => i ? r : r.map(v => v instanceof Date ? new Date(v.getTime() + 3600000) : v)) };
  ok(!!dif(a, b) && !!dif(a, fechaCorrida), 'control: una celda o una fecha distinta en una hora se detecta como diferencia');
}
ok(w.dS.vals.some(r => r[w.dS.enc.indexOf('Fecha')] instanceof Date) && w.dS.vals[0][w.dS.enc.indexOf('Creado')] instanceof Date, 'las fechas (con y sin hora) llegan como fechas, no como número de serie');
ok(w.dS.vals[0][w.dS.enc.indexOf('% listo')] === 0.75 && w.dS.vals[0][w.dS.enc.indexOf('Rider')] === true, 'números y tildes quedan como número y verdadero/falso');
ok(w.dS.urls[0]['Hoja de ruta'] && w.dS.urls[0]['Staff y seguro'] && w.dS.urls[1]['Contabilidad'], 'los tres tipos de link (texto con link, =HYPERLINK, Contabilidad)');
const terc = B.ctx.ponerTercero_ ? 'ponerTercero_' : null;
ok(!!terc, 'existe ponerTercero_ (Responsables.js)');
as("ponerTercero_(base_(), 'S02', 'Ana Prueba', { nombre: 'Tano' }); ponerTercero_(base_(), 'G02', 'Beto Prueba', { nombre: 'Tano' });");
({ w } = await comparar('con reemplazos'));
ok(w.terceros.S02 === 'Ana Prueba' && w.terceros.G02 === 'Beto Prueba', 'lee los 3° responsables cuando existe la pestaña');
const pid = porId(w.dc), pidAS = deVm(as('porId_(datosContactos_(base_()))'));
ok(!dif(pidAS, pid), 'contactos por show, ordenados por rol, igual que porId_' + (dif(pidAS, pid) ? ' → ' + dif(pidAS, pid) : ''));
ok(pid.S01[0].Nombre === 'Vera Venue', 'el contacto de Venue va primero y sin espacios');

// casos sueltos de la conversión
ok(valorCrudo(46376, '$ 46.376,00') === 46376 && valorCrudo(1500.5, '1.500,50') === 1500.5 && valorCrudo(0.5, '50%') === 0.5, 'un monto o un porcentaje no se confunde con una fecha');
ok(valorCrudo(46376, '20/12/2026') instanceof Date && valorCrudo(46376.75, '20/12/2026 18:00') instanceof Date && valorCrudo(46376, '20 de dic. de 2026') instanceof Date, 'fechas con distintos formatos sí');
ok(valorCrudo(undefined, '') === '' && valorCrudo('S01', 'S01') === 'S01', 'celda vacía → "" y texto tal cual');
ok(letra(0) === 'A' && letra(25) === 'Z' && letra(26) === 'AA' && letra(41) === 'AP', 'letras de columna');

/* ---------- 2. Quién ve qué ---------- */
reiniciarAS();
const asigAS = deVm(as('[datosBase_(), datosHoja_(base_(), GIRA.hoja)].map(d => d.vals.map((_, i) => asignados_(d, i)))'));
const asigW = [w.dS, w.dG].map(d => d.vals.map((_, i) => asignados(w, d, i)));
ok(!dif(asigAS, asigW), 'asignados de cada fila (Responsable, 2°, road manager y 3°) igual que asignados_' + (dif(asigAS, asigW) ? ' → ' + dif(asigAS, asigW) : ''));

const gente = {
  Tano: { nombre: 'Tano', mail: 'ignacio@cortaproducciones.ar', esTano: true },
  Ana: { nombre: 'Ana Prueba', mail: 'ana.prueba@example.com', esTano: false },
  Beto: { nombre: 'Beto Prueba', mail: 'beto.prueba@example.com', esTano: false },
  'road manager': { nombre: 'Rita Road', mail: 'rita@example.com', esTano: false },
  'integrante de banda': { nombre: 'Bruno Banda', banda: 'Banda Inventada', esTano: false },
  'sin nada asignado': { nombre: 'Nadie Asignado', mail: 'nadie@example.com', esTano: false }
};
const cerrados = ['Realizado', 'Cerrado', 'Cancelado'];
for (const [quien, yo] of Object.entries(gente)) {
  reiniciarAS();
  const d = deVm(as('datosApp_(' + JSON.stringify(yo) + ')'));
  const ids = [], gids = [];
  [[w.dS, false], [w.dG, true]].forEach(([t, esGira]) => t.vals.forEach((_, i) => {
    if (!ve(w, t, i, yo)) return;
    const id = idFila(t, i);
    if (esGira && !id) gids.push(giraFila(t, i)); else if (id) ids.push(id);
  }));
  // el paso 3.3 (estado cerrado, fecha pasada) todavía no está portado: acá se aplica a mano para comparar
  const est = (t, id) => { const i = t.vals.findIndex((_, k) => idFila(t, k) === id); return i < 0 ? null : t.disp[i][t.enc.indexOf('Estado')].trim(); };
  const abiertos = ids.filter(id => cerrados.indexOf(est(w.dS, id) ?? est(w.dG, id)) < 0);
  const fAS = d.fechas.map(f => f.id).sort(), gAS = Object.keys(d.giras).sort();
  // las fechas pasadas las saca la parte 3: acá alcanza con que Apps Script no muestre nada que el filtro de la parte 2 no deje ver
  ok(fAS.every(id => abiertos.includes(id)) && !dif(gAS, gids.slice().sort()), quien + ': ve las mismas giras y ninguna fecha de más (' + fAS.join(' ') + ' · ' + gAS.join(' ') + ')' + (dif(gAS, gids.slice().sort()) ? ' → giras: Worker ' + gids.join(' ') : ''));
}
const vis = yo => [w.dS, w.dG].flatMap(t => t.vals.map((_, i) => ve(w, t, i, yo) ? idFila(t, i) || giraFila(t, i) : null)).filter(Boolean);
ok(vis(gente['road manager']).join(' ') === 'S03 S06 S10 G02', 'el road manager ve todo su artista, aunque no sea responsable (' + vis(gente['road manager']).join(' ') + ')');
ok(vis(gente.Ana).includes('S02') && vis(gente.Beto).includes('G02'), 'el 3° responsable ve el show (por ID) y la gira entera (por ID de gira)');
ok(vis(gente['integrante de banda']).every(x => !['S03', 'S06', 'G02'].includes(x)) && vis(gente['integrante de banda']).includes('S01'), 'la banda ve solo su artista');
ok(vis(gente['sin nada asignado']).length === 0, 'quien no tiene nada asignado no ve nada');

/* ---------- 3. Cada fecha ---------- */
gente.Tano.nombre = 'Ignacio Tanoira';
ok(w.tano === 'Ignacio Tanoira' && w.tano === deVm(as('tanoP_(base_()).nombre')), 'nombre de Tano desde Equipo, igual que tanoP_');
for (const [quien, yo] of Object.entries(gente)) {
  reiniciarAS();
  const d = deVm(as('datosApp_(' + JSON.stringify(yo) + ')'));
  const a = { fechas: d.fechas.map(f => { const o = { ...f, staff: [] }; delete o.plata; return o; }), giras: d.giras, tano: d.tano }; // staff y plata (Plata.js) son de la parte 4
  const x = fechasDe(w, yo), e = dif(a, x);
  ok(!e, quien + ': cada fecha y gira igual que datosApp_, campo por campo (' + x.fechas.map(f => f.id).join(' ') + ')' + (e ? ' → ' + e : ''));
}
{
  const t = fechasDe(w, gente.Tano), an = fechasDe(w, gente.Ana), be = fechasDe(w, gente.Beto), rm = fechasDe(w, gente['road manager']);
  const ids = r => r.fechas.map(f => f.id);
  ok(!ids(t).includes('S08') && ids(t).includes('S09') && ids(t).includes('S10') && !ids(t).includes('S07'), 'se ven las fechas de hasta 2 días atrás; las de 3 días y las canceladas no');
  ok(t.fechas.every(f => 'arreglo' in f && 'pago' in f && 'conta' in f) && t.fechas.find(f => f.id === 'S04').arreglo === '70/30', 'Tano ve arreglo, estado de pago y liquidación');
  ok(an.fechas.every(f => !('arreglo' in f) && !('pago' in f)) && !('conta' in an.fechas.find(f => f.id === 'S11')), 'Ana no ve arreglo ni pago, ni la liquidación del Booking a cargo de Tano');
  ok(be.fechas.find(f => f.id === 'S02').conta && be.fechas.find(f => f.id === 'S12').conta, 'Beto ve la liquidación de sus producciones');
  ok(rm.fechas.every(f => !f.conta), 'el road manager nunca ve liquidaciones');
  ok(an.fechas.find(f => f.id === 'S01').equipo.join('|') === 'Ana Prueba|Ignacio Tanoira' && t.fechas.find(f => f.id === 'S03').equipo.includes('Rita Road'), 'equipo de cada fecha: responsables, road manager y Tano, sin repetir');
  ok(t.fechas.find(f => f.id === 'S10').lug === '' && t.fechas.find(f => f.id === 'S12').fecha === '', 'lugar "A confirmar" sin clave y fecha vacía al final');
}
// el Worker corre en UTC: el "hoy" y las fechas tienen que salir en hora de Buenos Aires igual
import { spawnSync } from 'node:child_process';
const enUTC = spawnSync(process.execPath, ['--input-type=module', '-e', `
  import { desdeDe, diaTxt, valorCrudo } from ${JSON.stringify(new URL('../../app-corta/datos.js', import.meta.url).href)};
  const t = Date.UTC(2026, 11, 21, 1); // 20/12 a las 22 en Buenos Aires
  console.log(JSON.stringify([desdeDe(t).toISOString(), diaTxt(new Date(t)), diaTxt(valorCrudo(46376, '20/12/2026'))]));`], { env: { ...process.env, TZ: 'UTC' }, encoding: 'utf8' });
ok(enUTC.stdout.trim() === JSON.stringify(['2026-12-18T03:00:00.000Z', '2026-12-20', '2026-12-20']), 'con el reloj en UTC (como Cloudflare): "hoy" y las fechas en hora de Buenos Aires · ' + (enUTC.stdout.trim() || enUTC.stderr.slice(0, 200)));

/* ---------- La lectura nunca escribe ---------- */
ok(google.pedidos.every(u => !/:batchUpdate|values\/[^?]+\?.*valueInputOption|method=POST/.test(u)), 'el Worker solo hizo lecturas');

console.log(res.join('\n')); const fa = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (fa.length ? fa.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - fa.length) + ' pruebas OK'); process.exit(fa.length ? 1 : 0);
