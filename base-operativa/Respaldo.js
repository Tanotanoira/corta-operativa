/** Respaldo de todo lo cargado, en lugares independientes de Claude y de la app:
 *  1. Google Drive: copia completa de la Base (fórmulas, formatos, pestañas ocultas) en "Respaldos de la Base" (solo Tano):
 *     - una por día (la pide el respaldo de GitHub), y
 *     - ANTES de que la versión nueva del script toque algo: la primera vez que corre un código publicado nuevo (CODIGO_VERSION),
 *       copia la Base tal como estaba. Así cada publicación tiene su copia para volver atrás.
 *     Se guardan las últimas 90 copias; las más viejas van a la papelera.
 *  2. GitHub (repo privado corta-respaldos): cada 6 horas su workflow pide "respaldo" a la API y guarda cada pestaña en CSV,
 *     el staff de cada show y el texto de cada hoja de ruta. Cada respaldo es un commit.
 *  La clave del pedido vive en corta-respaldos (quien la lee ya ve los datos); acá solo está su huella SHA-256.
 *  Cómo recuperar: RESPALDO.md.
 */
const RESP = { carpeta: 'Respaldos de la Base', guardar: 90, hora: 4, clave: 'respaldoToken', diaria: 20 * 3600 * 1000,
  huella: 'ea001c889c614c7892b121cb21dbb3dead6ed98ac233e799d997f938d1a2ba0c' };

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
  try { respaldoDrive_(); } catch (e) { console.error('respaldo drive: ' + e); MailApp.sendEmail(OWNER, '[Corta] Falló la copia diaria de la Base', String(e)); }
}

/** Copia completa de la Base en Drive. Devuelve el link. motivo: 'diario', 'antes de <versión>', etc. */
function respaldoDrive_(motivo) {
  const base = DriveApp.getFileById(BASE_ID), raiz = base.getParents().next();
  const it = raiz.getFoldersByName(RESP.carpeta), c = it.hasNext() ? it.next() : raiz.createFolder(RESP.carpeta);
  // solo Tano: la carpeta no hereda el acceso del equipo
  try { c.getEditors().forEach(u => { if (!esOwner_(u.getEmail())) c.removeEditor(u); }); } catch (e) {}
  const nombre = 'Base Operativa · respaldo ' + Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH.mm') + (motivo ? ' · ' + motivo : '');
  const copia = base.makeCopy(nombre, c);
  // las más viejas a la papelera (quedan 30 días más ahí)
  const xs = []; const fs = c.getFiles(); while (fs.hasNext()) { const f = fs.next(); if (f.getName().indexOf('Base Operativa · respaldo ') === 0) xs.push(f); }
  xs.sort((a, b) => b.getDateCreated() - a.getDateCreated()).slice(RESP.guardar).forEach(f => { try { f.setTrashed(true); } catch (e) {} });
  return copia.getUrl();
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
