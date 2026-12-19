/* Base de prueba: misma estructura que la Base real (estructura-base.json: solo encabezados) con datos INVENTADOS.
 * Carga todo base-operativa/*.js en el simulador y expone api(link, pedido) igual que la app.
 * Uso: const B = require('./base-prueba').armar(); B.api(B.links.tano, { op: 'datos' }) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const sim = require('./gas');

const RAIZ = path.join(__dirname, '..', '..');
const ESTR = require('./estructura-base.json');

const dia = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };

function armar(op = {}) {
  const codigo = fs.readdirSync(path.join(RAIZ, 'base-operativa')).filter(f => f.endsWith('.js')).sort()
    .map(f => '// ---- ' + f + '\n' + fs.readFileSync(path.join(RAIZ, 'base-operativa', f), 'utf8')).join('\n;\n');
  const BASE_ID = /const BASE_ID = '([^']+)'/.exec(codigo)[1];
  const g = sim.crear({ yo: 'ignacio@cortaproducciones.ar' });
  const ss = g.planilla('Base Operativa (PRUEBA)', BASE_ID);
  ss.deleteSheet(ss.getSheets()[0]);
  g.contexto._activa = ss;

  // pestañas con sus encabezados reales
  Object.keys(ESTR).forEach(nombre => {
    const h = ss.insertSheet(nombre), e = ESTR[nombre];
    e.filas.forEach((fila, i) => { if (fila.length) h.getRange(i + 1, 1, 1, fila.length).setValues([fila]); });
  });
  const enc = nombre => ESTR[nombre].filas[ESTR[nombre].filaEnc - 1];
  const fila = (nombre, obj) => { const h = ss.getSheetByName(nombre), e = enc(nombre), r = h.getLastRow() + 1; h.getRange(r, 1, 1, e.length).setValues([e.map(c => (c in obj ? obj[c] : ''))]); return r; };

  // equipo inventado (Tano + dos personas)
  const eq = ss.getSheetByName('Equipo');
  eq.getRange(2, 1, 3, 3).setValues([['Tano', '+54 9 11 0000-0000', 'ignacio@cortaproducciones.ar'], ['Ana Prueba', '+54 9 11 1111-1111', 'ana.prueba@example.com'], ['Beto Prueba', '+54 9 11 2222-2222', 'beto.prueba@example.com']]);
  const links = { tano: 'tanoTANOtanoTANOtanoTANO01', ana: 'anaANAanaANAanaANAanaANA01', beto: 'betoBETObetoBETObetoBETO01' };
  const pr = g.contexto.PropertiesService.getScriptProperties();
  pr.setProperty('tok_' + links.tano, JSON.stringify({ nombre: 'Tano', mail: 'ignacio@cortaproducciones.ar' }));
  pr.setProperty('tok_' + links.ana, JSON.stringify({ nombre: 'Ana Prueba', mail: 'ana.prueba@example.com' }));
  pr.setProperty('tok_' + links.beto, JSON.stringify({ nombre: 'Beto Prueba', mail: 'beto.prueba@example.com' }));

  // shows inventados
  const L = (t, u) => g.contexto.SpreadsheetApp.newRichTextValue().setText(t).setLinkUrl(u).build();
  const S = ss.getSheetByName('Shows');
  [['S01', dia(10), 'Banda Inventada', 'Club Prueba', 'CABA', 'Management', 'Confirmado', 'Ana Prueba'],
   ['S02', dia(20), 'Banda Inventada', 'Teatro Ficticio', 'Rosario', 'Producción', 'A confirmar', 'Beto Prueba'],
   ['S03', dia(30), 'Solista Demo', 'Sala Ejemplo', 'Córdoba', 'Management', 'Confirmado', 'Tano']].forEach(x => {
    const r = fila('Shows', { 'ID': x[0], 'Fecha': x[1], 'Artista': x[2], 'Evento / Venue': x[3], 'Ciudad': x[4], 'Tipo': x[5], 'Estado': x[6], 'Responsable': x[7], 'Estado de pago': 'Pendiente', 'Rider': 'No', 'Seguros AP': 'No' });
    const c = n => enc('Shows').indexOf(n) + 1;
    const st = g.planilla(x[0] + ' – Staff y seguro');
    S.getRange(r, c('Staff y seguro')).setRichTextValue(L('Abrir', st.getUrl()));
  });
  // una gira inventada: fila de gira + 2 fechas
  const G = ss.getSheetByName('Giras'), cG = n => enc('Giras').indexOf(n) + 1;
  fila('Giras', { 'Gira': 'G01', 'Artista': 'Banda Inventada', 'Evento / Venue': 'Gira Prueba', 'Estado': 'Confirmado', 'Responsable': 'Ana Prueba' });
  ['S04', 'S05'].forEach((id, k) => {
    const r = fila('Giras', { 'Gira': 'G01', 'ID': id, 'Fecha': dia(40 + k), 'Artista': 'Banda Inventada', 'Evento / Venue': 'Lugar ' + (k + 1), 'Ciudad': ['Mar del Plata', 'Pinamar'][k], 'Estado': 'Confirmado', 'Responsable': 'Ana Prueba' });
    G.getRange(r, cG('Staff y seguro')).setRichTextValue(L('Abrir', g.planilla(id + ' – Staff y seguro').getUrl()));
  });

  vm.runInContext(codigo, g.contexto, { filename: 'base-operativa.js' });

  const api = (k, pedido) => {
    const out = g.contexto.doPost({ postData: { contents: JSON.stringify(Object.assign({ k }, pedido)) } });
    return JSON.parse(out.getContent());
  };
  let n = 0;
  const sync = (k, ...ops) => api(k, { op: 'sync', ops: ops.map(o => Object.assign({ uid: 'prueba' + Date.now().toString(36) + (n++) + 'xxxxxxxx' }, o)) });
  const tabla = nombre => { const h = ss.getSheetByName(nombre); if (!h) return []; const f0 = ESTR[nombre] ? ESTR[nombre].filaEnc : 1, e = ESTR[nombre] ? enc(nombre) : h.getRange(1, 1, 1, h.getLastColumn()).getDisplayValues()[0]; const n2 = h.getLastRow() - f0; if (n2 < 1) return []; return h.getRange(f0 + 1, 1, n2, e.length).getDisplayValues().map(r => Object.fromEntries(e.map((c, i) => [c, r[i]]))); };
  return { g, ss, api, sync, links, tabla, enc, BASE_ID, ctx: g.contexto };
}

module.exports = { armar, dia };
