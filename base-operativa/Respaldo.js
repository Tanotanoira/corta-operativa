/** Respaldo de todo lo cargado, en lugares independientes de Claude y de la app:
 *  1. Google Drive: copia completa de la Base (fórmulas, formatos, pestañas ocultas) en "Respaldos de la Base" (solo Tano):
 *     - una por día: la pide el respaldo de GitHub o, si GitHub no corre, el aviso de Cloudflare de cada 5 minutos (respaldoDiarioAparte_), y
 *     - ANTES de que la versión nueva del script toque algo: la primera vez que corre un código publicado nuevo (CODIGO_VERSION),
 *       copia la Base tal como estaba. Así cada publicación tiene su copia para volver atrás.
 *     Se guardan las últimas 90 copias; las más viejas van a la papelera.
 *  2. GitHub (repo privado corta-respaldos): cada 6 horas su workflow pide "respaldo" a la API y guarda cada pestaña en CSV,
 *     el staff de cada show y el texto de cada hoja de ruta. Cada respaldo es un commit.
 *  3. Liquidaciones de cada show y gira, Staff y seguro, hojas de ruta y lo que haya en la carpeta de cada integrante:
 *     copia en Drive cada vez que cambian, como mucho una por archivo por día, en "Respaldos de la Base/Liquidaciones y equipo/<fecha>".
 *     Corre en cada pedido de GitHub (cada 6 horas) y con la copia diaria. No borra copias viejas.
 *  La clave del pedido vive en corta-respaldos (quien la lee ya ve los datos); acá solo está su huella SHA-256.
 *  Cómo recuperar: RESPALDO.md.
 */
const RESP = { carpeta: 'Respaldos de la Base', guardar: 90, hora: 4, clave: 'respaldoToken', diaria: 20 * 3600 * 1000,
  huella: 'ea001c889c614c7892b121cb21dbb3dead6ed98ac233e799d997f938d1a2ba0c' };
// Liquidaciones, staff y seguro, hojas de ruta y lo que haya en las carpetas del equipo.
// tope: tiempo máximo por pedido (lo que no entra sale en el siguiente). minimo: una copia por archivo por día.
const RESP_ARCH = { carpeta: 'Liquidaciones y equipo', tope: 45 * 1000, minimo: 20 * 3600 * 1000, prefijo: 'respArch_', avisoUlt: 'respArchAviso',
  maxBytes: 25 * 1024 * 1024 }; // archivos subidos de más de 25 MB (videos) no se copian

/** Menú (solo Tano, una vez): disparador diario de la copia en Drive y la clave para GitHub. */
function activarRespaldo() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo activa solo Tano.'); return; }
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'respaldoDiario') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('respaldoDiario').timeBased().everyDays(1).atHour(RESP.hora).create();
  const pr = propsP_();
  let k = pr.getProperty(RESP.clave);
  if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); pr.setProperty(RESP.clave, k); }
  const url = respaldoDrive_();
  const html = HtmlService.createHtmlOutput('<div style="font-family:Arial;font-size:13px;line-height:1.6">' +
    '<b>1. Copia diaria en Drive: activada.</b> Sale todos los días a las ' + RESP.hora + ' hs. Primera copia: <a href="' + url + '" target="_blank">abrir</a>.<br><br>' +
    '<b>2. Respaldo en GitHub.</b> En el repo <b>corta-operativa</b> → Settings → Secrets and variables → Actions → New repository secret:<br>' +
    'Nombre: <code>RESPALDO_TOKEN</code><br>Valor (copialo entero, no lo compartas):<br>' +
    '<textarea readonly style="width:100%;height:48px;font-family:monospace" onclick="this.select()">' + k + '</textarea><br>' +
    'Los demás pasos están en RESPALDO.md del repo.</div>').setWidth(620).setHeight(330);
  ui.showModalDialog(html, 'Respaldo');
}

/** Disparador diario. */
function respaldoDiario() {
  try { respaldoDrive_('diario'); propsP_().setProperty('respaldoDriveUlt', String(Date.now())); } catch (e) { console.error('respaldo drive: ' + e); MailApp.sendEmail(OWNER, '[Corta] Falló la copia diaria de la Base', String(e)); }
  try { respaldoArchivos_(); } catch (e) { console.error('respaldo liquidaciones y equipo: ' + e); }
}

/** La copia diaria no depende de GitHub (22/12: sus minutos gratis se acabaron y la copia diaria dejó de salir). Lo llama la op
 *  pushCola, que Cloudflare pide cada 5 minutos: si pasaron más de 20 horas de la última, programa la copia en una tarea aparte
 *  para no demorar los avisos. Si falla, se reintenta a la hora y avisa por mail a Tano (una vez por día). */
function respaldoDiarioAparte_() {
  const pr = propsP_(), ahora = Date.now();
  if (ahora - Number(pr.getProperty('respaldoDriveUlt') || 0) <= RESP.diaria) return false;
  if (ahora - Number(pr.getProperty('respaldoDiarioProg') || 0) < 3600 * 1000) return false; // ya programada, o falló hace menos de una hora
  pr.setProperty('respaldoDiarioProg', String(ahora));
  ScriptApp.newTrigger('respaldoDiarioAhora').timeBased().after(1000).create();
  return true;
}
function respaldoDiarioAhora() {
  const pr = propsP_();
  try {
    ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'respaldoDiarioAhora') ScriptApp.deleteTrigger(t); });
    if (Date.now() - Number(pr.getProperty('respaldoDriveUlt') || 0) <= RESP.diaria) return; // ya la hizo GitHub
    respaldoDrive_('diario'); pr.setProperty('respaldoDriveUlt', String(Date.now()));
  } catch (e) {
    console.error('copia diaria: ' + e);
    if (Date.now() - Number(pr.getProperty('respaldoDiarioAviso') || 0) > RESP.diaria) {
      pr.setProperty('respaldoDiarioAviso', String(Date.now()));
      try { MailApp.sendEmail(OWNER, '[Corta] Falló la copia diaria de la Base', String(e)); } catch (e2) {}
    }
  }
  // sin GitHub esto corre una vez por día y no cada 6 horas: se repite hasta terminar (cada vuelta tiene tope de tiempo)
  try { for (let i = 0; i < 3 && respaldoArchivos_().pendientes > 0; i++) {} } catch (e) { console.error('respaldo liquidaciones y equipo: ' + e); }
}

/** Copia completa de la Base en Drive. Devuelve el link. motivo: 'diario', 'antes de <versión>', etc. */
function respaldoDrive_(motivo) {
  const base = DriveApp.getFileById(BASE_ID), c = carpetaResp_();
  const nombre = 'Base Operativa · respaldo ' + Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH.mm') + (motivo ? ' · ' + motivo : '');
  const copia = base.makeCopy(nombre, c);
  // las más viejas a la papelera (quedan 30 días más ahí)
  const xs = []; const fs = c.getFiles(); while (fs.hasNext()) { const f = fs.next(); if (f.getName().indexOf('Base Operativa · respaldo ') === 0) xs.push(f); }
  xs.sort((a, b) => b.getDateCreated() - a.getDateCreated()).slice(RESP.guardar).forEach(f => { try { f.setTrashed(true); } catch (e) {} });
  return copia.getUrl();
}

/** Carpeta "Respaldos de la Base" (junto a la Base), solo Tano. */
function carpetaResp_() {
  const raiz = DriveApp.getFileById(BASE_ID).getParents().next();
  const it = raiz.getFoldersByName(RESP.carpeta), c = it.hasNext() ? it.next() : raiz.createFolder(RESP.carpeta);
  soloTano_(c);
  return c;
}

/** Saca de una carpeta a cualquiera que no sea Tano (la carpeta no hereda el acceso del equipo). */
function soloTano_(c) {
  try { c.getEditors().forEach(u => { if (!esOwner_(u.getEmail())) c.removeEditor(u); }); } catch (e) {}
  try { c.getViewers().forEach(u => { if (!esOwner_(u.getEmail())) c.removeViewer(u); }); } catch (e) {}
}

/** Subcarpeta del día para las copias de liquidaciones, staff, hojas de ruta y carpetas del equipo. */
function carpetaRespArch_() {
  const sub = (padre, nombre) => { const it = padre.getFoldersByName(nombre); return it.hasNext() ? it.next() : padre.createFolder(nombre); };
  const c = sub(carpetaResp_(), RESP_ARCH.carpeta); soloTano_(c);
  const d = sub(c, Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd')); soloTano_(d);
  return d;
}

/** Archivos fuera de la Base que hay que respaldar: {id: tipo}.
 *  No entran la Base, el Resumen de liquidaciones ni las planillas "Shows de …": esos los copia todas las semanas
 *  el script aparte de Tano (carpeta "Respaldos Corta"). */
function archivosParaRespaldo_() {
  const pr = propsP_(), ss = base_(), resumen = pr.getProperty('resumenId'), eq = equipo_(ss), planillas = {};
  eq.forEach(p => { if (p.fileId) planillas[p.fileId] = true; });
  const ids = {}, sumar = (id, tipo) => { if (id && id !== BASE_ID && id !== resumen && !planillas[id] && !ids[id]) ids[id] = tipo; };
  // liquidaciones: toda la carpeta de Contabilidad (incluye las plantillas) y lo que linkea la Base
  const fs = DriveApp.getFolderById(CFG.carpetaConta).getFilesByType(MimeType.GOOGLE_SHEETS);
  while (fs.hasNext()) sumar(fs.next().getId(), 'liquidación');
  // por cada show y gira (activos y terminados): liquidación, staff y seguro, hoja de ruta
  ['Shows', PAGO.hoja, GIRA.hoja, GIRA.hojaTerm].forEach(nm => {
    const d = datosHoja_(ss, nm); if (!d) return;
    d.urls.forEach(u => { sumar(fidDe_(u['Contabilidad']), 'liquidación'); sumar(fidDe_(u['Staff y seguro']), 'staff'); sumar(fidDe_(u['Hoja de ruta']), 'hoja de ruta'); });
  });
  // lo que cada integrante tenga en su carpeta (los accesos directos apuntan a archivos que ya están arriba)
  const recorrer = (c, prof) => {
    const it = c.getFiles();
    while (it.hasNext()) { const f = it.next(); if (f.getMimeType() !== MimeType.SHORTCUT && f.getSize() < RESP_ARCH.maxBytes) sumar(f.getId(), 'carpeta del equipo'); }
    if (prof < 3) { const sub = c.getFolders(); while (sub.hasNext()) recorrer(sub.next(), prof + 1); }
  };
  eq.forEach(p => { if (!p.carpetaId) return; try { recorrer(DriveApp.getFolderById(p.carpetaId), 0); } catch (e) { console.error('carpeta de ' + p.nombre + ': ' + e); } });
  return ids;
}

/** Copia en Drive los archivos de archivosParaRespaldo_ que cambiaron desde su última copia (como mucho una por día cada una). */
function respaldoArchivos_() {
  const t0 = Date.now(), pr = propsP_(), ids = archivosParaRespaldo_(), errores = [];
  let destino = null, copias = 0, pendientes = 0;
  Object.keys(ids).forEach(id => {
    if (Date.now() - t0 > 2 * RESP_ARCH.tope) { pendientes++; return; } // revisar también tiene un tope: el resto, en el próximo pedido
    try {
      const f = DriveApp.getFileById(id), u = f.getLastUpdated().getTime();
      const prev = JSON.parse(pr.getProperty(RESP_ARCH.prefijo + id) || '{}');
      if (prev.u && prev.u >= u) return;                              // sin cambios desde la última copia
      if (prev.t && Date.now() - prev.t < RESP_ARCH.minimo) return;   // ya tiene su copia de hoy
      if (Date.now() - t0 > RESP_ARCH.tope) { pendientes++; return; } // sale en el próximo pedido
      if (!destino) destino = carpetaRespArch_();
      f.makeCopy(f.getName() + ' · respaldo ' + Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH.mm'), destino);
      pr.setProperty(RESP_ARCH.prefijo + id, JSON.stringify({ u: u, t: Date.now() }));
      copias++;
    } catch (e) { errores.push(ids[id] + ' ' + id + ': ' + e); }
  });
  if (errores.length) {
    console.error('respaldo de liquidaciones y equipo: ' + errores.join(' | '));
    // un mail por día como mucho
    if (Date.now() - Number(pr.getProperty(RESP_ARCH.avisoUlt) || 0) > RESP_ARCH.minimo) {
      pr.setProperty(RESP_ARCH.avisoUlt, String(Date.now()));
      try { MailApp.sendEmail(OWNER, '[Corta] No se pudieron respaldar ' + errores.length + ' archivos (liquidaciones, staff, hojas de ruta)', errores.join('\n')); } catch (e) {}
    }
  }
  return { copias: copias, pendientes: pendientes, errores: errores.length };
}

/** Primera vez que corre un código publicado nuevo: copia la Base antes de que ese código escriba nada. */
function respaldoSiNuevaVersion_() {
  if (typeof CODIGO_VERSION === 'undefined' || CODIGO_VERSION === 'dev') return;
  const pr = propsP_(); if (pr.getProperty('respaldoVersion') === CODIGO_VERSION) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(60000)) return;
  try {
    if (pr.getProperty('respaldoVersion') === CODIGO_VERSION) return;
    pr.setProperty('respaldoVersion', CODIGO_VERSION); // antes de copiar: si la copia falla, no se reintenta en cada pedido
    respaldoDrive_('antes de ' + CODIGO_VERSION);
  } catch (e) { console.error('respaldo de versión: ' + e); } finally { lock.releaseLock(); }
}

/** Fase 1 (B): si el pedido solo lee, la copia de una versión nueva no lo demora (antes el primer pedido después de
 *  publicar tardaba ~35 s): se programa una tarea que la hace enseguida. Si antes llega un pedido que escribe,
 *  ese pedido la hace primero (respaldoSiNuevaVersion_), como siempre. */
function respaldoVersionAparte_() {
  if (typeof CODIGO_VERSION === 'undefined' || CODIGO_VERSION === 'dev') return;
  const pr = propsP_();
  if (pr.getProperty('respaldoVersion') === CODIGO_VERSION || pr.getProperty('respaldoProgramado') === CODIGO_VERSION) return;
  pr.setProperty('respaldoProgramado', CODIGO_VERSION);
  ScriptApp.newTrigger('respaldoVersionAhora').timeBased().after(1000).create();
}
function respaldoVersionAhora() {
  try { respaldoSiNuevaVersion_(); }
  finally { ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'respaldoVersionAhora') ScriptApp.deleteTrigger(t); }); }
}

/** Huella SHA-256 en hexadecimal. */
function huella_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }

/** Comparación de claves sin cortar en el primer carácter distinto. */
function mismaClave_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** op "respaldo" (GitHub Actions): todas las pestañas + staff de cada show + texto de las hojas de ruta. */
function respaldoApp_(token) {
  if (!token || !(mismaClave_(huella_(token), RESP.huella) || mismaClave_(token, propsP_().getProperty(RESP.clave)))) return null;
  const pr = propsP_(), ult = Number(pr.getProperty('respaldoDriveUlt') || 0);
  if (Date.now() - ult > RESP.diaria) { try { respaldoDrive_('diario'); pr.setProperty('respaldoDriveUlt', String(Date.now())); } catch (e) { console.error('copia diaria: ' + e); } }
  try { respaldoArchivos_(); } catch (e) { console.error('respaldo liquidaciones y equipo: ' + e); }
  const ss = base_(), hojas = {}, links = {};
  ss.getSheets().forEach(sh => {
    const n = sh.getLastRow(), m = sh.getLastColumn(); if (!n || !m) { hojas[sh.getName()] = []; return; }
    const rg = sh.getRange(1, 1, n, m), disp = rg.getDisplayValues(), rich = rg.getRichTextValues(), forms = rg.getFormulas(), ls = {};
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = urlCelda_(rich[i][j], forms[i][j]); if (u) ls[(i + 1) + ',' + (j + 1)] = u; }
    hojas[sh.getName()] = disp;
    if (Object.keys(ls).length) links[sh.getName()] = ls;
  });
  // staff y hojas de ruta de lo activo (las planillas por show y los Docs viven fuera de la Base)
  const staff = {}, hdr = {};
  ['Shows', GIRA.hoja].forEach(nm => {
    const d = datosHoja_(ss, nm); if (!d) return;
    d.vals.forEach((_, i) => {
      const id = idFila_(d, i) || giraFila_(d, i); if (!id) return;
      const sf = fidDe_(d.urls[i]['Staff y seguro']), hf = fidDe_(d.urls[i]['Hoja de ruta']);
      if (sf && idFila_(d, i)) { try { staff[id] = staffApp_(sf).map(x => ({ puesto: x.puesto, nombre: x.nombre, conf: x.conf, seguro: x.seguro, nota: x.nota })); } catch (e) { staff[id] = { error: String(e) }; } }
      if (hf && !hdr[hf]) { try { hdr[hf] = { id: id, texto: hojaRutaApp_(hf) }; } catch (e) {} }
    });
  });
  return { ts: new Date().toISOString(), base: ss.getUrl(), hojas: hojas, links: links, staff: staff, hojasDeRuta: hdr };
}

/** Menú de una copia de respaldo. */
function avisoCopiaRespaldo() { SpreadsheetApp.getUi().alert('Esta planilla es una copia de respaldo. Para trabajar usá la Base Operativa. Para recuperar datos, mirá RESPALDO.md.'); }
