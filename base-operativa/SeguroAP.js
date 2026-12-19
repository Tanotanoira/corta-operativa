/** Planilla "Sxx · Artista · Seguro AP" (Google Sheets) para pedir el seguro de accidentes personales.
 *  La arma la app a pedido (con señal): todos los que van al show (banda, management y staff que no dijo que no),
 *  con nombre, DNI, nacimiento, nacionalidad, rol y estado del seguro. Queda en Staff y seguros → Adjuntos (app) → ID del show.
 *  Los DNI no bajan al celular: la app solo recibe el link. Desde Sheets se descarga en Excel o PDF.
 */
function planillaSeguro_(yo, id) {
  const ss = base_(), s = showApp_(ss, id, yo);
  if (!s) throw new Error('No encuentro el show ' + id);
  if (!s.puede) throw new Error('No tenés asignado ' + id);
  const g = nm => { const c = s.enc.indexOf(nm) + 1; return c ? s.sh.getRange(s.fila, c).getDisplayValue().trim() : ''; };
  const fid = idDeLink_(s.sh.getRange(s.fila, s.enc.indexOf('Staff y seguro') + 1));
  if (!fid) throw new Error(id + ' todavía no tiene planilla de staff');
  try { staffDeShow_(s.sh, s.enc, s.fila, fid, listaStaff_(ss)); } catch (e) { console.error('seguro ' + id + ': ' + e); } // suma a los fijos si faltan
  const st = hojaStaffShow_(SpreadsheetApp.openById(fid)), v = st.getRange(STF.fila0, 1, STF.nFilas, STF.nCols).getDisplayValues(), base = {};
  staffConNacionalidad_(ss).forEach(r => {
    base[String(r[0]).trim().toLowerCase()] = { dni: String(r[1] || '').trim(), nac: r[2] instanceof Date ? Utilities.formatDate(r[2], APP.tz, 'dd/MM/yyyy') : String(r[2] || '').trim(), pais: String(r[8] || '').trim() };
  });
  const falta = '[A COMPLETAR]', vistos = {};
  const filas = v.filter(r => r[1].trim() && ['No', 'No va'].indexOf(r[5].trim()) < 0 && !vistos[r[1].trim().toLowerCase()] && (vistos[r[1].trim().toLowerCase()] = 1)).map(r => {
    const b = base[r[1].trim().toLowerCase()] || {};
    return [r[1].trim(), r[2].trim() || b.dni || falta, r[3].trim() || b.nac || falta, b.pais || falta, r[0].trim(), r[6].trim() || 'Pendiente'];
  });
  const pr = propsP_(), k = 'segAP_' + id; let f = null;
  const ya = pr.getProperty(k); if (ya) { try { f = SpreadsheetApp.openById(ya); } catch (e) { f = null; } }
  const nombre = id + ' · ' + (g('Artista') || 'Show') + ' · Seguro AP';
  if (!f) { f = SpreadsheetApp.create(nombre); DriveApp.getFileById(f.getId()).moveTo(carpetaAdj_(id)); pr.setProperty(k, f.getId()); }
  else if (f.getName() !== nombre) f.rename(nombre);
  zonaBA_(f);
  const h = f.getSheets()[0]; h.setName('Seguro AP'); h.clear();
  const lugar = (g('Evento / Venue') || 'A confirmar') + (g('Ciudad') ? ' · ' + g('Ciudad') : '');
  h.getRange(1, 1).setValue('SEGURO DE ACCIDENTES PERSONALES').setFontWeight('bold').setFontSize(13);
  h.getRange(2, 1, 4, 2).setValues([['Evento', lugar], ['Artista', g('Artista')], ['Fecha', g('Fecha') || 'A confirmar'], ['Personas', filas.length]]);
  h.getRange(2, 1, 4, 1).setFontWeight('bold');
  h.getRange(7, 1, 1, 6).setValues([['Nombre y apellido', 'DNI', 'Fecha de nacimiento', 'Nacionalidad', 'Rol', 'Seguro']]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  if (filas.length) { h.getRange(8, 2, filas.length, 3).setNumberFormat('@'); h.getRange(8, 1, filas.length, 6).setValues(filas); }
  h.setFrozenRows(7); h.autoResizeColumns(1, 6);
  const nFalta = filas.filter(r => r.slice(1, 4).indexOf(falta) >= 0).map(r => r[0]);
  return { url: f.getUrl(), n: filas.length, faltan: nFalta, ts: new Date().toISOString() };
}
