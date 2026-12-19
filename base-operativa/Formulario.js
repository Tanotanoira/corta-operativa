/** Formulario de alta de staff -> pestaña "Base de staff" */
const ROLES = ['Productor de campo', 'Sonidista', 'Monitorista', 'Luces', 'Stage', 'Fotógrafo', 'Diseño / flyers', 'Producción', 'Otro'];

function configurarFormularioStaff() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getDocumentProperties();
  const ss = SpreadsheetApp.getActive();
  const existente = props.getProperty('formStaffUrl');
  if (existente) {
    const id = props.getProperty('formStaffId');
    const f = FormApp.openById(id);
    try { f.setRequireLogin(false); } catch (err) {}
    const carpeta0 = DriveApp.getFileById(ss.getId()).getParents().next();
    const it = carpeta0.getFilesByName('Corta Producciones – Alta de staff');
    while (it.hasNext()) { const x = it.next(); if (x.getId() !== id) x.setTrashed(true); }
    ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'onAltaStaff' && t.getTriggerSourceId() !== id) ScriptApp.deleteTrigger(t); });
    if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'onAltaStaff')) ScriptApp.newTrigger('onAltaStaff').forForm(f).onFormSubmit().create();
    mostrarLink_(existente, 'Este es el link para mandarle al staff (cualquiera lo puede completar, no hace falta cuenta de Corta):');
    return;
  }
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(1000)) { ui.alert('Ya se está creando el formulario, esperá unos segundos.'); return; }

  const form = FormApp.create('Corta Producciones – Alta de staff');
  form.setDescription('Completá tus datos una sola vez. Los usamos para armar el equipo de cada show y sacarte el seguro de accidentes personales.')
      .setCollectEmail(false).setAllowResponseEdits(false).setLimitOneResponsePerUser(false)
      .setConfirmationMessage('¡Listo! Quedaste cargado en la base de staff de Corta.');
  try { form.setRequireLogin(false); } catch (err) {}
  form.addTextItem().setTitle('Nombre y apellido').setRequired(true);
  form.addTextItem().setTitle('DNI').setHelpText('Solo números, sin puntos.').setRequired(true)
      .setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^[0-9]{7,9}$').setHelpText('Poné solo números, sin puntos.').build());
  form.addDateItem().setTitle('Fecha de nacimiento').setRequired(true);
  form.addListItem().setTitle('Rol habitual').setChoiceValues(ROLES).setRequired(true);
  form.addTextItem().setTitle('Teléfono (WhatsApp)').setRequired(true);
  form.addTextItem().setTitle('Mail')
      .setValidation(FormApp.createTextValidation().requireTextIsEmail().build());
  form.addParagraphTextItem().setTitle('Notas (opcional)').setHelpText('Equipos propios, restricciones alimentarias, etc.');

  // Guardar el form en la misma carpeta que la Base Operativa
  const carpeta = DriveApp.getFileById(ss.getId()).getParents().next();
  DriveApp.getFileById(form.getId()).moveTo(carpeta);

  ScriptApp.newTrigger('onAltaStaff').forForm(form).onFormSubmit().create();

  // Preparar la pestaña Base de staff
  const bs = ss.getSheetByName('Base de staff');
  if (bs.getRange('A2').getValue() === 'Ejemplo Apellido') bs.deleteRow(2);
  if (bs.getRange('I1').getValue() === '') bs.getRange('I1').setValue('Alta (formulario)').setFontWeight('bold');
  bs.getRange('B:B').setNumberFormat('@');

  const url = form.getPublishedUrl();
  props.setProperties({ formStaffId: form.getId(), formStaffUrl: url });
  const eq = ss.getSheetByName('Equipo');
  if (eq) { eq.getRange('D1').setValue('Formulario de alta de staff').setFontWeight('bold'); eq.getRange('D2').setValue(url); }
  mostrarLink_(url, 'Formulario creado. Mandale este link a cada persona nueva del staff:');
}

function mostrarLink_(url, texto) {
  const html = HtmlService.createHtmlOutput('<p style="font-family:Arial">' + texto + '</p><p><a href="' + url + '" target="_blank">' + url + '</a></p>')
    .setWidth(520).setHeight(140);
  SpreadsheetApp.getUi().showModalDialog(html, 'Alta de staff');
}

function onAltaStaff(e) {
  const r = {};
  e.response.getItemResponses().forEach(ir => r[ir.getItem().getTitle()] = ir.getResponse());
  let nac = r['Fecha de nacimiento'] || '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nac); if (m) nac = m[3] + '/' + m[2] + '/' + m[1];
  const dni = String(r['DNI'] || '').replace(/\D/g, '');
  const fila = [r['Nombre y apellido'] || '', dni, nac, r['Rol habitual'] || '', r['Teléfono (WhatsApp)'] || '', r['Mail'] || '', 'Freelance', r['Notas (opcional)'] || '', new Date()];

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const bs = SpreadsheetApp.openById('1kEZ2IO61ljtJ34__TAKR_JjSkwEUI786BZVjuj7VjYQ').getSheetByName('Base de staff');
    const ult = bs.getLastRow();
    let destino = ult + 1;
    if (ult >= 2) {
      const dnis = bs.getRange(2, 2, ult - 1, 1).getDisplayValues().map(x => x[0].replace(/\D/g, ''));
      const i = dnis.indexOf(dni);
      if (i >= 0) { destino = i + 2; fila[6] = bs.getRange(destino, 7).getValue() || 'Freelance'; }
    }
    bs.getRange(destino, 2).setNumberFormat('@');
    bs.getRange(destino, 1, 1, fila.length).setValues([fila]);
    if (r['Nacionalidad']) bs.getRange(destino, 10).setValue(String(r['Nacionalidad']).trim());
  } finally { lock.releaseLock(); }
}

