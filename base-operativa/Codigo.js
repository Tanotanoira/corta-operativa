/** Corta Producciones – automatizaciones de la Base Operativa */
const CFG = {
  hojaRutaTpl: '1-TUM5Odaa6FfrSSKJAOabU_yjClbKXvC05FfrICTcHY',
  staffTpl:    '12omkhJdUdPU29YufWlwHXZyOFLXF6OwJsu5_kWXVktM',
  liqProdTpl:  '1gCBz6idUkn_mv-_4CZRciwFnTPJav8JUjKzmjSQMpa0',
  liqMgmtTpl:  '1cVPSpfem93iJDRgYFIcgUUOG0hlQWsfy8yHuE8azcXw',
  carpetaHojas: '1a-WU-IklEKLrWNvB1jY4L9IXQazoA7wj',
  carpetaStaff: '1rpAMdFB7wR8Sx4vgLHd_GBpPzjdF_X58',
  carpetaConta: '1e7ALW2Xte5TSmmfjTQUToiIViT5_yZnI',
  filaEncabezados: 3,
  naranja: '#FF5A1F'
};

function onOpen() {
  // copia de respaldo (Respaldo.js): trae el script, pero el menú no tiene que tocar la Base real
  if (SpreadsheetApp.getActive().getId() !== BASE_ID) { SpreadsheetApp.getUi().createMenu('Corta (copia de respaldo)').addItem('Esta es una copia: el menú está apagado', 'avisoCopiaRespaldo').addToUi(); return; }
  SpreadsheetApp.getUi().createMenu('Corta')
    .addItem('Crear archivos del show (fila seleccionada)', 'crearArchivosShow')
    .addSeparator()
    .addItem('Formulario de alta de staff: crear / ver link', 'configurarFormularioStaff')
    .addSeparator()
    .addItem('Activar permisos de contabilidad (solo Tano, una vez)', 'activarPermisosContabilidad')
    .addItem('Activar recordatorios diarios (solo Tano, una vez)', 'activarRecordatorios')
    .addSeparator()
    .addItem('Planillas del equipo: crear / actualizar', 'configurarArchivosEquipo')
    .addItem('Planillas del equipo: sincronizar ahora', 'sincronizarEquipoMenu')
    .addItem('Cerrar acceso del equipo a la Base y carpetas', 'cerrarAccesoEquipo')
    .addSeparator()
    .addItem('Resumen de liquidaciones: actualizar y abrir', 'actualizarResumenMenu')
    .addSeparator()
    .addItem('Cargar fechas 2027 de La Grecia (una vez)', 'cargarFechas2027')
    .addSeparator()
    .addItem('App del celular: links del equipo', 'linksApp')
    .addItem('App del celular: renovar el link de alguien', 'renovarLinkApp')
    .addSeparator()
    .addItem('Respaldo: activar (solo Tano, una vez)', 'activarRespaldo')
    .addItem('Respaldo: hacer una copia ahora', 'respaldoDiario')
    .addToUi();
}

function linkCelda_(celda, url) {
  const estilo = SpreadsheetApp.newTextStyle().setBold(true).setUnderline(true).setForegroundColor(CFG.naranja).build();
  celda.setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir').setLinkUrl(url).setTextStyle(estilo).build());
}

/** Espera su turno si hay una sincronización en curso (en vez de descartar la edición) y avisa en pantalla. */
function lockEspera_(ss) {
  const lock = LockService.getScriptLock();
  if (lock.tryLock(3000)) return lock;
  try { (ss || SpreadsheetApp.getActive()).toast('Hay una sincronización en curso: tu cambio se aplica apenas termine (1 o 2 minutos). No hace falta volver a tocar.', 'Corta', 20); } catch (e) {}
  return lock.tryLock(300000) ? lock : null;
}

function celdaVacia_(celda) {
  return celda.getDisplayValue() === '' && celda.getFormula() === '';
}

/** Menú: crea los archivos del show de la fila seleccionada (incluye liquidación). */
function crearArchivosShow() {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() === GIRA.hoja && sh.getActiveRange().getRow() > CFG.filaEncabezados) { crearArchivosGiraMenu_(sh, sh.getActiveRange().getRow()); return; }
  if (sh.getName() !== 'Shows') { ui.alert('Pará en la pestaña Shows (o Giras), en la fila del show.'); return; }
  const fila = sh.getActiveRange().getRow();
  if (fila <= CFG.filaEncabezados) { ui.alert('Seleccioná una celda en la fila del show (de la fila 4 para abajo).'); return; }
  const r = crearArchivosFila_(sh, fila, true);
  if (r.error) { ui.alert(r.error); return; }
  try { sincronizarFila_(sh, fila); } catch (err) {}
  try { reflejarEnPersonas_([fila], false); } catch (err) { console.error(err); }
  ui.alert('Show ' + r.id, 'Creados: ' + (r.hechos.join(', ') || 'nada') + (r.salteados.length ? '\nNo creados: ' + r.salteados.join('; ') : ''), ui.ButtonSet.OK);
}

/** Crea Staff y seguro, Hoja de ruta y (si conLiquidacion) Liquidación para una fila de Shows. Sin UI. */
/** Hoja de ruta y Staff y seguro de una fila de Shows o Giras, si faltan. Devuelve '' si está todo, o por qué no se pudo.
 *  Lo usan opStaff_ (la app: cargar a la primera persona crea la planilla) y la sincronización de cada hora: el 22/12 un show cargado
 *  desde una planilla personal quedó sin archivos y no había nada que los creara después. */
function asegurarArchivosFila_(sh, fila) {
  const enc = encab_(sh), g = nm => { const c = enc.indexOf(nm) + 1; return c ? sh.getRange(fila, c).getDisplayValue().trim() : ''; };
  const falta = nm => { const c = enc.indexOf(nm) + 1; return c > 0 && celdaVacia_(sh.getRange(fila, c)); };
  if (!g('ID')) return 'La fila no tiene ID';
  if (!falta('Hoja de ruta') && !falta('Staff y seguro')) return '';
  if (!g('Artista')) return 'Falta el artista de ' + g('ID') + ': cargalo y se crea la planilla de staff';
  try {
    if (sh.getName() === GIRA.hoja) asegurarArchivosGira_(sh, g(GIRA.colGira)); else { const r = crearArchivosFila_(sh, fila, false); if (r.error) return r.error; }
    SpreadsheetApp.flush();
  } catch (e) { console.error('archivos ' + g('ID') + ': ' + e); return 'No se pudo crear la planilla de staff de ' + g('ID') + ': ' + String((e && e.message) || e).slice(0, 160); }
  return falta('Staff y seguro') ? 'No se pudo crear la planilla de staff de ' + g('ID') : '';
}

/** Cada hora: crea lo que falte en los shows activos con fecha de hoy en adelante (como mucho 3 por vez). Si falla, queda en "Problemas app". */
function repararArchivos_(ss) {
  const d = datosBase_(), hoy = soloDia_(new Date()), g = (i, nm) => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
  let n = 0;
  d.vals.forEach((r, i) => {
    const f = r[d.enc.indexOf('Fecha')], id = idFila_(d, i);
    if (n >= 3 || !id || !g(i, 'Artista') || STF.cerrados.indexOf(g(i, 'Estado')) >= 0 || !(f instanceof Date) || f < hoy) return;
    if (g(i, 'Staff y seguro') && g(i, 'Hoja de ruta')) return;
    n++;
    const mal = asegurarArchivosFila_(d.sh, CFG.filaEncabezados + 1 + i);
    if (mal) anotarProblema_({ nombre: 'Sincronización' }, { uid: 'arch-' + id + '-' + Date.now(), tipo: 'archivos', show: id }, { estado: 'error', msg: mal });
  });
  if (n) { try { subirVer_('base'); subirVer_('fin'); } catch (e) {} }
  return n;
}

function crearArchivosFila_(sh, fila, conLiquidacion) {
  const enc = sh.getRange(CFG.filaEncabezados, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const col = n => { const i = enc.indexOf(n); if (i < 0) throw new Error('No encuentro la columna "' + n + '"'); return i + 1; };
  const v = sh.getRange(fila, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const dato = n => (v[col(n) - 1] || '').trim();

  const id = dato('ID'), fecha = dato('Fecha'), artista = dato('Artista'), evento = dato('Evento / Venue'), ciudad = dato('Ciudad'), tipo = enc.indexOf('Tipo') >= 0 ? dato('Tipo') : '';
  if (!id || !artista) return { error: 'Completá al menos ID y Artista en esa fila.' };
  const base = id + ' · ' + artista + ' · ' + (evento || 'A confirmar');
  const hechos = [], salteados = [];

  // 1. Staff y seguro
  const cStaff = sh.getRange(fila, col('Staff y seguro'));
  let urlStaff = null;
  if (celdaVacia_(cStaff)) {
    const f = DriveApp.getFileById(CFG.staffTpl).makeCopy(base + ' – Staff y seguro', DriveApp.getFolderById(CFG.carpetaStaff));
    const hs = SpreadsheetApp.openById(f.getId()).getSheets()[0];
    hs.getRange('B3').setValue(id); hs.getRange('D3').setValue(artista);
    hs.getRange('F3').setValue(evento + (ciudad && ciudad !== 'A confirmar' ? ' (' + ciudad + ')' : ''));
    const fv = sh.getRange(fila, col('Fecha')).getValue(); // fecha real: el texto "dd/mm" se leería con otro año
    hs.getRange('H3').setValue(fv instanceof Date ? fv : (fecha || 'A confirmar')).setNumberFormat('dd/mm/yyyy');
    try { if (propsP_().getProperty('staffV3OK')) propsP_().setProperty('stv3_' + f.getId(), '1'); } catch (e) {} // la plantilla ya viene con el formato nuevo
    urlStaff = f.getUrl(); linkCelda_(cStaff, urlStaff); hechos.push('Staff y seguro');
  } else { salteados.push('Staff y seguro (ya tenía)'); }

  // 2. Hoja de ruta
  const cHdr = sh.getRange(fila, col('Hoja de ruta'));
  if (celdaVacia_(cHdr)) {
    const f = DriveApp.getFileById(CFG.hojaRutaTpl).makeCopy(base + ' – Hoja de ruta', DriveApp.getFolderById(CFG.carpetaHojas));
    const doc = DocumentApp.openById(f.getId()); const body = doc.getBody();
    body.replaceText('\\[Artista\\]', artista);
    body.replaceText('\\[Evento / Venue\\]', evento || 'A confirmar');
    body.replaceText('\\[Día dd/mm/aaaa\\]', fecha || 'Fecha a confirmar');
    body.replaceText('\\[Ciudad\\]', ciudad || 'Ciudad a confirmar');
    body.replaceText('\\[Sxx\\]', id);
    if (urlStaff) {
      body.replaceText('\\[link al archivo del show\\]', 'Abrir archivo de staff');
      const r = body.findText('Abrir archivo de staff');
      if (r) r.getElement().asText().setLinkUrl(r.getStartOffset(), r.getEndOffsetInclusive(), urlStaff);
    }
    doc.saveAndClose();
    linkCelda_(cHdr, f.getUrl()); hechos.push('Hoja de ruta');
  } else { salteados.push('Hoja de ruta (ya tenía)'); }

  // 3. Contabilidad (solo desde el menú de Tano)
  if (conLiquidacion) {
    const cCon = sh.getRange(fila, col('Contabilidad'));
    if (celdaVacia_(cCon)) {
      let tpl = null;
      if (tipo === 'Producción') tpl = CFG.liqProdTpl;
      else if (tipo === 'Management') tpl = CFG.liqMgmtTpl;
      if (tpl) { try {
        const f = DriveApp.getFileById(tpl).makeCopy(base + ' – Liquidación', DriveApp.getFolderById(CFG.carpetaConta));
        const hs = SpreadsheetApp.openById(f.getId()).getSheetByName('Liquidación');
        hs.getRange('B3').setValue(id); hs.getRange('D3').setValue(artista);
        hs.getRange('F3').setValue(evento); hs.getRange('H3').setValue(fecha);
        linkCelda_(cCon, f.getUrl()); hechos.push('Liquidación de ' + tipo);
      } catch (err) { salteados.push('Liquidación (la crea Tano: la carpeta de Contabilidad es privada)'); } } else { salteados.push('Liquidación (Tipo "' + (tipo || 'vacío') + '": solo se crea para Producción o Management)'); }
    } else { salteados.push('Liquidación (ya tenía)'); }
  }
  return { id: id, hechos: hechos, salteados: salteados };
}
