/** Agrega a las liquidaciones el reparto con el 2° responsable (fijo por fecha cuando Tano es el Responsable).
 *  Se corre una vez desde el editor (migrarLiquidaciones); es idempotente. */

const TANO_F = 'OR(H12="";LOWER(TRIM(H12))="tano")';

function migrarProduccion_(sh) {
  if (String(sh.getRange('G13').getValue()).trim() === '2° responsable') return false;
  const resp = String(sh.getRange('H12').getValue() || 'Tano');
  const pctAnt = sh.getRange('H13').getValue();
  const pct = typeof pctAnt === 'number' && pctAnt > 0 && pctAnt < 1 ? pctAnt : 0.3;
  sh.getRange('G16:H16').breakApart();
  sh.getRange('G12:H19').clear();
  sh.getRange('G11').setValue('Resultado productora');
  sh.getRange('G10:H10').copyTo(sh.getRange('G12:H18'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange('G11:H11').copyTo(sh.getRange('G16:H16'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange('G12:G18').setValues([['Responsable del show'], ['2° responsable'], ['% para Corta (si la responsable es del equipo)'],
    ['Fijo 2° responsable (si Tano es el responsable)'], ['Para Corta Producciones'], ['Para la responsable'], ['Para 2° responsable']]);
  sh.getRange('H12').setNumberFormat('@').setValue(resp).setHorizontalAlignment('right');
  sh.getRange('H13').setNumberFormat('@').setValue('').setHorizontalAlignment('right');
  sh.getRange('H14').setValue(pct).setNumberFormat('0%');
  sh.getRange('H15').setValue(0).setBackground('#FFF2CC');
  sh.getRange('H16').setFormula('=IF(' + TANO_F + ';H11-H18;(H11-H18)*H14)');
  sh.getRange('H17').setFormula('=IF(' + TANO_F + ';0;H11-H18-H16)');
  sh.getRange('H18').setFormula('=IF(H13<>"";H15;0)');
  sh.getRange('G19:H19').merge().setValue('Si la Responsable es del equipo: 30% para Corta y el resto para ella. Si Tano es el Responsable: todo para Corta menos el fijo del 2° responsable (celda amarilla, se define por fecha).')
    .setFontStyle('italic').setFontSize(8).setFontColor('#737373').setWrap(true);
  sh.setRowHeight(19, 42);
  return true;
}

function migrarManagement_(sh) {
  if (String(sh.getRange('G10').getValue()).trim() === '2° responsable') return false;
  sh.getRange('G10:H14').clear();
  sh.getRange('G9:H9').copyTo(sh.getRange('G10:H12'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange('G8:H8').copyTo(sh.getRange('G13:H13'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange('G10:G13').setValues([['2° responsable'], ['Fijo 2° responsable'], ['Para 2° responsable'], ['Comisión neta para Corta']]);
  sh.getRange('H10').setNumberFormat('@').setValue('').setHorizontalAlignment('right');
  sh.getRange('H11').setValue(0).setBackground('#FFF2CC');
  sh.getRange('H12').setFormula('=IF(H10="";0;H11)');
  sh.getRange('H13').setFormula('=H8-H12');
  sh.getRange('G14:H14').merge().setValue('El fijo del 2° responsable (celda amarilla) se define por fecha y sale de la comisión de Corta.')
    .setFontStyle('italic').setFontSize(8).setFontColor('#737373').setWrap(true);
  return true;
}

function migrarArchivo_(fid, tipo) {
  const sh = SpreadsheetApp.openById(fid).getSheetByName('Liquidación'); if (!sh) return 'sin hoja';
  if (tipo === 'Management') return migrarManagement_(sh) ? 'ok' : 'ya estaba';
  return migrarProduccion_(sh) ? 'ok' : 'ya estaba';
}

function migrarLiquidaciones() {
  const log = [];
  log.push('Plantilla Producción: ' + migrarArchivo_(CFG.liqProdTpl, 'Producción'));
  log.push('Plantilla Management: ' + migrarArchivo_(CFG.liqMgmtTpl, 'Management'));
  const d = datosBase_();
  d.vals.forEach((_, i) => {
    const fid = fidDe_(d.urls[i]['Contabilidad']); if (!fid) return;
    const tipo = String(d.disp[i][d.enc.indexOf('Tipo')] || '').trim();
    try { log.push(idFila_(d, i) + ' (' + tipo + '): ' + migrarArchivo_(fid, tipo)); } catch (e) { log.push(idFila_(d, i) + ': ERROR ' + e.message); }
    try { sincronizarFila_(d.sh, i + CFG.filaEncabezados + 1); } catch (e) {}
  });
  console.log(log.join('\n'));
}

/** El fijo del 2° responsable se descuenta del resultado ANTES de repartir 30/70 (o todo para Corta si es Tano). */
function formulasFijo_(sh) {
  if (String(sh.getRange('G13').getValue()).trim() !== '2° responsable') return 'sin sección';
  sh.getRange('G15').setValue('Fijo 2° responsable (se descuenta antes de repartir)');
  sh.getRange('H18').setFormula('=IF(H13<>"";H15;0)');
  sh.getRange('H16').setFormula('=IF(' + TANO_F + ';H11-H18;(H11-H18)*H14)');
  sh.getRange('H17').setFormula('=IF(' + TANO_F + ';0;H11-H18-H16)');
  sh.getRange('G19').setValue('Si hay 2° responsable, su fijo (celda amarilla, por fecha) se descuenta primero. Lo que queda: si la Responsable es del equipo, 30% para Corta y el resto para ella; si es Tano, todo para Corta.');
  return 'ok';
}

function actualizarFormulasFijo() {
  const log = ['Plantilla Producción: ' + formulasFijo_(SpreadsheetApp.openById(CFG.liqProdTpl).getSheetByName('Liquidación'))];
  const d = datosBase_();
  d.vals.forEach((_, i) => {
    const fid = fidDe_(d.urls[i]['Contabilidad']); if (!fid) return;
    if (String(d.disp[i][d.enc.indexOf('Tipo')] || '').trim() !== 'Producción') return;
    try { log.push(idFila_(d, i) + ': ' + formulasFijo_(SpreadsheetApp.openById(fid).getSheetByName('Liquidación'))); } catch (e) { log.push(idFila_(d, i) + ': ERROR ' + e.message); }
  });
  console.log(log.join('\n'));
}
