/** Nacionalidad para el seguro de accidentes personales.
 *  - Base de staff, columna J "Nacionalidad" (al final para no correr las columnas que leen otras partes).
 *  - Pasa a la lista oculta _staff de cada planilla de Staff y seguro (columna I) y al texto
 *    "Para la aseguradora (copiar y pegar)": nombre, DNI, nacimiento y nacionalidad de quien no tiene póliza.
 *  - El formulario de alta suma la pregunta.
 */
const NAC = { col: 10, enc: 'Nacionalidad', celdaSeguro: 'J9' };

/** Filas de la Base de staff para la lista _staff: las 8 columnas de siempre + nacionalidad. */
function staffConNacionalidad_(ss) {
  const bs = ss.getSheetByName('Base de staff'), n = bs.getLastRow() - 1; if (n < 1) return [];
  return bs.getRange(2, 1, n, NAC.col).getValues().map(r => r.slice(0, 8).concat([r[NAC.col - 1]]));
}

/** Texto para la aseguradora con la nacionalidad (una vez por planilla). */
function textoSeguroConNac_(sss, st, fid) {
  const pr = propsP_(), k = 'stnac_' + fid; if (pr.getProperty(k)) return;
  const c = st.getRange(NAC.celdaSeguro);
  if (/FILTER\(/i.test(c.getFormula()) || !c.getDisplayValue()) {
    const sep = sepF_(sss), L = "'" + STF.hojaLista + "'!$A:$I";
    c.setFormula(('=IFERROR(TEXTJOIN(CHAR(10);TRUE;FILTER(B9:B30&" "&C9:C30&" "&TEXT(D9:D30;"dd/mm/yyyy")&IFERROR(" "&VLOOKUP(B9:B30;' + L + ';9;FALSE);"");B9:B30<>"";G9:G30<>"Póliza OK"));"Nadie pendiente")').replace(/;/g, sep));
    if (!st.getRange('J8').getDisplayValue()) st.getRange('J8').setValue('Para la aseguradora (copiar y pegar)');
  }
  pr.setProperty(k, '1');
}

/** Una vez: encabezado en la Base de staff, plantilla de staff y pregunta en el formulario de alta. */
function configurarNacionalidad_() {
  const pr = propsP_(); if (pr.getProperty('nacOK')) return;
  const ss = base_(), bs = ss.getSheetByName('Base de staff');
  if (bs.getRange(1, NAC.col).getDisplayValue() !== NAC.enc) bs.getRange(1, NAC.col).setValue(NAC.enc).setFontWeight('bold');
  try { const t = SpreadsheetApp.openById(CFG.staffTpl); textoSeguroConNac_(t, hojaStaffShow_(t), CFG.staffTpl); } catch (e) { console.error('plantilla staff: ' + e); }
  try {
    const id = PropertiesService.getDocumentProperties().getProperty('formStaffId');
    if (id) {
      const f = FormApp.openById(id);
      if (!f.getItems().some(x => x.getTitle() === NAC.enc)) {
        const it = f.addTextItem().setTitle(NAC.enc).setRequired(true);
        const nac = f.getItems().find(x => x.getTitle() === 'Fecha de nacimiento');
        if (nac) f.moveItem(it.getIndex(), nac.getIndex() + 1);
      }
    }
  } catch (e) { console.error('formulario: ' + e); }
  pr.setProperty('nacOK', '1');
}
