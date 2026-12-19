/** Respaldo de todo lo cargado, en dos lugares independientes de Claude y de la app:
 *  1. Google Drive: todos los días a la madrugada, una copia completa de la Base (con fórmulas, formatos y pestañas ocultas)
 *     en la carpeta "Respaldos de la Base" (solo Tano). Se guardan las últimas 90 copias; las más viejas van a la papelera.
 *  2. GitHub (repo privado aparte, corta-respaldos): cada 6 horas, GitHub Actions pide "respaldo" a la API con su propia clave
 *     y guarda cada pestaña en CSV, el staff de cada show y el texto de cada hoja de ruta. El historial del repo guarda cada versión.
 *  Se activa una vez desde el menú Corta → "Respaldo: activar" (solo Tano). Cómo recuperar: RESPALDO.md.
 */
const RESP = { carpeta: 'Respaldos de la Base', guardar: 90, hora: 4, clave: 'respaldoToken' };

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

/** Copia completa de la Base en Drive. Devuelve el link. */
function respaldoDrive_() {
  const base = DriveApp.getFileById(BASE_ID), raiz = base.getParents().next();
  const it = raiz.getFoldersByName(RESP.carpeta), c = it.hasNext() ? it.next() : raiz.createFolder(RESP.carpeta);
  // solo Tano: la carpeta no hereda el acceso del equipo
  try { c.getEditors().forEach(u => { if (!esOwner_(u.getEmail())) c.removeEditor(u); }); } catch (e) {}
  const nombre = 'Base Operativa · respaldo ' + Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH.mm');
  const copia = base.makeCopy(nombre, c);
  // las más viejas a la papelera (quedan 30 días más ahí)
  const xs = []; const fs = c.getFiles(); while (fs.hasNext()) { const f = fs.next(); if (f.getName().indexOf('Base Operativa · respaldo ') === 0) xs.push(f); }
  xs.sort((a, b) => b.getDateCreated() - a.getDateCreated()).slice(RESP.guardar).forEach(f => { try { f.setTrashed(true); } catch (e) {} });
  return copia.getUrl();
}

/** Comparación de claves sin cortar en el primer carácter distinto. */
function mismaClave_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** op "respaldo" (GitHub Actions): todas las pestañas + staff de cada show + texto de las hojas de ruta. */
function respaldoApp_(token) {
  if (!mismaClave_(token, propsP_().getProperty(RESP.clave))) return null;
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
