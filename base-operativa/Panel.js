/**
 * Panel de Tano (B3): lo que la app no puede calcular sola con lo bajado.
 *  - Problemas de sincronización de todos (conflictos y errores): se anotan en la pestaña oculta "Problemas app" (últimos 300).
 *  - Resultado del año: del Detalle del Resumen de liquidaciones (contaApp_).
 * El resto del panel (shows por mes, % listo, vencidos por responsable, staff, cobros) lo calcula la app con lo que ya tiene.
 */
const PROB = { hoja: 'Problemas app', enc: ['Cuándo', 'Quién', 'Tipo', 'Estado', 'Qué pasó'], max: 300 };

function anotarProblema_(yo, op, r) {
  try {
    const h = hojaOculta_(base_(), PROB.hoja, PROB.enc, true);
    h.appendRow([Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH:mm'), yo.nombre, String((op && op.tipo) || ''), r.estado, String(r.msg || '').slice(0, 300)]);
    const n = h.getLastRow() - 1; if (n > PROB.max) h.deleteRows(2, n - PROB.max);
  } catch (e) { console.error('problema: ' + e); }
}

function panelApp_(yo) {
  if (!yo.esTano) return { ok: false, msg: 'El panel es solo para Tano' };
  const ss = base_(), h = ss.getSheetByName(PROB.hoja), desde = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), APP.tz, 'yyyy-MM-dd');
  const problemas = !h || h.getLastRow() < 2 ? [] : h.getRange(2, 1, h.getLastRow() - 1, PROB.enc.length).getDisplayValues()
    .filter(r => r[0] >= desde).reverse().slice(0, 60).map(r => ({ cuando: r[0], quien: r[1], tipo: r[2], estado: r[3], msg: r[4] }));
  let anio = null;
  try {
    const c = contaApp_(yo, false), y = Utilities.formatDate(new Date(), APP.tz, 'yyyy'), fs = c.filas.filter(f => (f.fecha || '').slice(0, 4) === y);
    anio = { y: y, n: fs.length, total: fs.reduce((a, f) => a + f.total, 0), corta: fs.reduce((a, f) => a + f.corta, 0), ts: c.ts };
  } catch (e) { console.error('panel resumen: ' + e); }
  return { ok: true, problemas: problemas, anio: anio, ts: Utilities.formatDate(new Date(), APP.tz, 'dd/MM HH:mm') };
}
