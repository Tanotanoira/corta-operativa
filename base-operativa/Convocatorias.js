/** Convocatorias: festivales a los que postular, mercados (BIME, FIM, MICA…) y convocatorias abiertas.
 *  - Pestaña "Convocatorias" de la Base. Estados: Nueva → Para postular → Postulado → Quedamos / No quedamos, o Descartado.
 *  - Búsqueda automática semanal SIN Claude: un workflow de GitHub (convocatorias.yml, lunes 9 hs) busca en Google Noticias
 *    y manda lo que encuentra (op convocatoriasCarga, con CONVOCATORIAS_TOKEN; acá solo su huella SHA-256). Lo repetido no entra.
 *  - El equipo las ve en la app (Más → Convocatorias) y las mueve de estado, con artistas, cierre y notas.
 *  - Postulaciones (app: Más → Postulaciones) son las de Tipo Mercado: se tildan como hechas (columna Hecho: quién · cuándo).
 *  - La primera vez la pestaña arranca con los mercados de referencia que ya sabemos (fechas que no estén confirmadas: [A COMPLETAR]).
 */
const CONV = {
  hoja: 'Convocatorias', huella: 'c1c0f4b3bedf82f0913fd550bfa0865d2afa2336723a699acb9d65e64efcea57',
  enc: ['ID', 'Nombre', 'Tipo', 'Dónde', 'Fecha del evento', 'Cierre', 'Link', 'Fuente', 'Estado', 'Artistas', 'Notas', 'Encontrado', 'Cuándo', 'Rev', 'Hecho'],
  estados: ['Nueva', 'Para postular', 'Postulado', 'Quedamos', 'No quedamos', 'Descartado'], tipos: ['Festival', 'Mercado', 'Convocatoria', 'Otro'],
  semilla: [
    ['PortAmérica FIMM 2027', 'Mercado', 'México', 'Marzo 2027', '2026-12-20', 'https://www.surveymonkey.com/r/MJSHLT5', 'CIMA: misión a PortAmérica FIMM (call for artists hasta el 20/12)'],
    ['BIME Bogotá 2027', 'Mercado', 'Bogotá, Colombia', '4 al 6 de mayo de 2027', '', 'https://www.bime.org', 'Showcases: cierre [A COMPLETAR]'],
    ['BIME Bilbao 2027', 'Mercado', 'Bilbao, España', 'Octubre 2027 [A COMPLETAR]', '', 'https://www.bime.org', 'En 2026 abrió convocatoria a proyectos de América Latina'],
    ['FIM Guadalajara 2027 (showcases)', 'Mercado', 'Guadalajara, México', '[A COMPLETAR]', '', 'https://fimguadalajara.mx', 'Convocatoria de showcases (Eleva, Conexión México, Sin Algoritmos…)'],
    ['MICA 2027 (Mercado de Industrias Culturales Argentinas)', 'Mercado', 'CABA', '[A COMPLETAR] (2026: 24 al 27 de septiembre)', '', 'https://www.argentina.gob.ar/cultura', 'Secretaría de Cultura de la Nación'],
    ['MICSUR (Mercado de Industrias Culturales del Sur)', 'Mercado', 'Paraguay (2026)', '[A COMPLETAR]', '', 'https://www.argentina.gob.ar/cultura/convocatorias/17477', 'Convocatoria a la delegación argentina']
  ]
};
const CONV_CAMPO = { nombre: 'Nombre', tipo: 'Tipo', donde: 'Dónde', fecha: 'Fecha del evento', cierre: 'Cierre', link: 'Link', fuente: 'Fuente', estado: 'Estado', artistas: 'Artistas', notas: 'Notas' };

function hojaConv_(ss) {
  let h = ss.getSheetByName(CONV.hoja);
  if (h) { // pestañas viejas: suma la columna Hecho al final
    const n = CONV.enc.length;
    if (h.getMaxColumns() < n) h.insertColumnsAfter(h.getMaxColumns(), n - h.getMaxColumns());
    if (String(h.getRange(1, n).getValue()) !== 'Hecho') { h.getRange(1, n).setValue('Hecho').setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff'); h.getRange(1, n, h.getMaxRows(), 1).setNumberFormat('@'); h.setColumnWidth(n, 160); }
    return h;
  }
  h = ss.insertSheet(CONV.hoja);
  const c = nm => CONV.enc.indexOf(nm) + 1;
  h.getRange(1, 1, 1, CONV.enc.length).setValues([CONV.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  h.setFrozenRows(1); h.getRange(1, 1, h.getMaxRows(), CONV.enc.length).setNumberFormat('@');
  h.getRange(2, c('Estado'), h.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CONV.estados, true).setAllowInvalid(false).build());
  h.getRange(2, c('Tipo'), h.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CONV.tipos, true).setAllowInvalid(true).build());
  h.setColumnWidth(c('Nombre'), 280); h.setColumnWidth(c('Notas'), 300); h.hideColumns(c('Rev'));
  const ahora = String(Date.now());
  const filas = CONV.semilla.map((x, k) => ['C-semilla' + (k + 1), x[0], x[1], x[2], x[3], x[4], x[5], x[6], 'Nueva', '', '', 'Lista inicial', ahora, '1', '']);
  h.getRange(2, 1, filas.length, CONV.enc.length).setValues(filas);
  return h;
}

function leerConv_(ss) {
  const h = ss.getSheetByName(CONV.hoja); if (!h) return [];
  const n = h.getLastRow() - 1; if (n < 1) return [];
  const v = h.getRange(2, 1, n, CONV.enc.length).getDisplayValues(), c = nm => CONV.enc.indexOf(nm);
  return v.map((r, k) => {
    const o = { fila: k + 2, id: r[c('ID')].trim(), encontrado: r[c('Encontrado')], cuando: Number(r[c('Cuándo')]) || 0, rev: Number(r[c('Rev')]) || 0, hecho: r[c('Hecho')] || '' };
    Object.keys(CONV_CAMPO).forEach(x => { o[x] = r[c(CONV_CAMPO[x])]; });
    return o;
  }).filter(x => x.id);
}
function convocatoriasApp_(ss) {
  try { hojaConv_(ss); } catch (e) { console.error('convocatorias: ' + e); }
  return leerConv_(ss).map(x => { const o = Object.assign({}, x); delete o.fila; return o; });
}

const normConv_ = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function valorConv_(campo, v) {
  if (campo === 'estado') return CONV.estados.indexOf(v) >= 0 ? v : 'Nueva';
  if (campo === 'tipo') return CONV.tipos.indexOf(v) >= 0 ? v : 'Convocatoria';
  if (campo === 'cierre') return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '';
  if (campo === 'link') return /^https?:\/\//.test(String(v)) ? String(v).slice(0, 500) : '';
  return textoCelda_(String(v == null ? '' : v).trim().slice(0, campo === 'notas' ? 800 : 200));
}

/** op.tipo 'conv': accion crear {id, datos} | editar {id, base, cambios}. Cualquiera del equipo. */
function opConv_(yo, op) {
  const ss = base_(), h = hojaConv_(ss), id = String(op.id || ''), c = nm => CONV.enc.indexOf(nm) + 1;
  if (!/^C-[A-Za-z0-9]{4,}$/.test(id)) return { estado: 'error', msg: 'Falta el ID' };
  const todas = leerConv_(ss), ya = todas.find(x => x.id === id);
  if (op.accion === 'crear') {
    if (ya) return { estado: 'ok', conv: ya, resumen: 'Convocatoria ya cargada' };
    const x = { id: id }; Object.keys(CONV_CAMPO).forEach(k => { x[k] = valorConv_(k, (op.datos || {})[k]); });
    if (!x.nombre) return { estado: 'error', msg: 'Falta el nombre' };
    h.appendRow(CONV.enc.map(nm => { const k = Object.keys(CONV_CAMPO).find(z => CONV_CAMPO[z] === nm); return k ? x[k] : nm === 'ID' ? id : nm === 'Encontrado' ? 'Cargada por ' + yo.nombre : nm === 'Cuándo' ? String(Date.now()) : nm === 'Rev' ? '1' : ''; }));
    return { estado: 'ok', conv: Object.assign(x, { rev: 1, encontrado: 'Cargada por ' + yo.nombre }), resumen: 'Convocatoria nueva: ' + x.nombre };
  }
  if (!ya) return { estado: 'error', msg: 'No encuentro esa convocatoria' };
  if (op.accion === 'hecho') { // tilde de hecho: no pide versión (no pisa nada de lo que edita otro)
    const v = op.v ? yo.nombre + ' · ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy') : '';
    if (!!ya.hecho !== !!op.v) h.getRange(ya.fila, c('Hecho')).setValue(v);
    const x = Object.assign({}, ya, { hecho: op.v ? (ya.hecho || v) : '' }); delete x.fila;
    return { estado: 'ok', conv: x, resumen: ya.nombre + (op.v ? ': hecha' : ': otra vez por hacer') };
  }
  if (Number(op.base) !== ya.rev) return { estado: 'conflicto', msg: 'Mientras tanto alguien cambió "' + ya.nombre + '" (ahora: ' + ya.estado + ').', actual: ya };
  const nuevo = Object.assign({}, ya), antes = []; delete nuevo.fila;
  Object.keys(op.cambios || {}).filter(k => CONV_CAMPO[k]).forEach(k => { const v = valorConv_(k, op.cambios[k]); if (String(v) !== String(ya[k])) { antes.push(CONV_CAMPO[k] + ': ' + (ya[k] || 'vacío')); nuevo[k] = v; h.getRange(ya.fila, c(CONV_CAMPO[k])).setValue(v); } });
  h.getRange(ya.fila, c('Rev')).setValue(String(ya.rev + 1)); nuevo.rev = ya.rev + 1;
  return { estado: 'ok', conv: nuevo, resumen: ya.nombre + ' · ' + nuevo.estado + (nuevo.artistas ? ' · ' + nuevo.artistas : ''), antes: antes.join(' · ') };
}

/** op convocatoriasCarga (workflow semanal de GitHub): suma lo nuevo como "Nueva". items: [{titulo, link, fecha, fuente, query}] */
function cargaConvApp_(token, items) {
  if (!token || !mismaClave_(huella_(token), CONV.huella)) return null;
  const ss = base_(), h = hojaConv_(ss), ya = leerConv_(ss), links = {}, nombres = {};
  ya.forEach(x => { if (x.link) links[x.link.split('?')[0]] = true; nombres[normConv_(x.nombre)] = true; });
  const tipo = t => /mercado|showcase|feria|bime|fim |micsur|mica|circulart|fimpro|music ?mex/i.test(t) ? 'Mercado' : /festival|fest\b/i.test(t) ? 'Festival' : 'Convocatoria';
  const ahora = String(Date.now()), nuevas = [];
  (items || []).slice(0, 80).forEach((it, k) => {
    const t = String(it.titulo || '').replace(/\s+-\s+[^-]+$/, '').trim().slice(0, 200), l = String(it.link || ''), n = normConv_(t);
    if (!t || !/^https?:\/\//.test(l) || links[l.split('?')[0]] || nombres[n]) return;
    links[l.split('?')[0]] = true; nombres[n] = true;
    nuevas.push(['C-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), textoCelda_(t), tipo(t), '', '', '', l.slice(0, 500), textoCelda_(String(it.fuente || '').slice(0, 120) + (it.fecha ? ' · ' + String(it.fecha).slice(0, 16) : '')),
      'Nueva', '', '', 'Búsqueda semanal' + (it.query ? ': ' + String(it.query).slice(0, 80) : ''), ahora, '1', '']);
  });
  if (nuevas.length) h.getRange(h.getLastRow() + 1, 1, nuevas.length, CONV.enc.length).setValues(nuevas);
  return { nuevas: nuevas.length, revisadas: (items || []).length };
}
