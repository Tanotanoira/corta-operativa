/** Contactos por show (pestaña "Contactos" de la Base).
 *  - Una fila por contacto: ID (S.. o G.. para toda la gira), Show (fórmula), Rol, Nombre, Empresa, Teléfono, Mail, Notas, Clave (oculta).
 *  - Cada integrante tiene "Mis contactos" con los contactos de sus shows y giras; lo que carga ahí se guarda en la Base.
 *  - "Contacto clave" de Shows y Giras se arma solo con el contacto principal (Venue / Programación o el primero).
 *  - La hoja de ruta de cada show y de cada gira tiene una sección de contactos que se actualiza sola.
 */
const CONT = {
  hoja: 'Contactos', hojaP: 'Mis contactos', clave: 'Clave',
  editables: ['ID', 'Rol', 'Nombre', 'Empresa', 'Teléfono', 'Mail', 'Notas'],
  roles: ['Venue / Programación', 'Producción', 'Técnica', 'Promotor / Organizador', 'Ventas / Ticketing', 'Prensa', 'Seguridad', 'Otro'],
  marca: 'CONTACTOS (se actualiza solo desde la Base)'
};

function nuevaClave_() { return 'C' + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function vacio_(x) { return !x || x === '[A COMPLETAR]'; }

function datosContactos_(ss) {
  const sh = ss.getSheetByName(CONT.hoja); if (!sh) return null;
  const enc = encab_(sh), n = Math.max(0, sh.getLastRow() - CFG.filaEncabezados);
  const v = n ? sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length).getDisplayValues() : [];
  const filas = [];
  v.forEach((r, k) => {
    const o = { fila: CFG.filaEncabezados + 1 + k };
    enc.forEach((nm, j) => { o[nm] = String(r[j] || '').trim(); });
    if (o.ID || o.Nombre) filas.push(o);
  });
  return { sh: sh, enc: enc, filas: filas };
}

/** Pone Clave a los contactos que no tienen. */
function asegurarClaves_(dc) {
  const c = dc.enc.indexOf(CONT.clave) + 1; if (!c) return;
  dc.filas.forEach(o => { if (!o[CONT.clave]) { o[CONT.clave] = nuevaClave_(); dc.sh.getRange(o.fila, c).setValue(o[CONT.clave]); } });
}

function ordenRol_(r) { const k = CONT.roles.indexOf(r); return k < 0 ? 99 : k; }
function porId_(dc) {
  const m = {};
  (dc ? dc.filas : []).forEach(o => { if (!o.ID) return; (m[o.ID] = m[o.ID] || []).push(o); });
  Object.keys(m).forEach(k => m[k].sort((a, b) => ordenRol_(a.Rol) - ordenRol_(b.Rol)));
  return m;
}

/** IDs (S.. y G..) de los shows y giras donde la persona es Responsable o 2°. */
function idsPersona_(ds, p) {
  const nom = p.nombre.toLowerCase(), s = {};
  ds.filter(Boolean).forEach(x => x.vals.forEach((_, i) => {
    if (asignados_(x, i).indexOf(nom) < 0) return;
    const id = idFila_(x, i);
    if (id) s[id] = true;
    else if (x.enc.indexOf(GIRA.colGira) >= 0 && giraFila_(x, i)) s[giraFila_(x, i)] = true;
  }));
  return Object.keys(s).sort((a, b) => a[0] === b[0] ? numId_(a) - numId_(b) : (a[0] < b[0] ? -1 : 1));
}

function textoContacto_(lista) {
  if (!lista || !lista.length) return '';
  const c = lista.find(o => o.Rol === CONT.roles[0]) || lista[0];
  let t = vacio_(c.Nombre) ? '[A COMPLETAR]' : c.Nombre;
  if (!vacio_(c.Empresa)) t += ' (' + c.Empresa + ')';
  if (!vacio_(c.Mail)) t += ' · ' + c.Mail;
  if (!vacio_(c['Teléfono'])) t += ' · ' + c['Teléfono'];
  if (lista.length > 1) t += ' · +' + (lista.length - 1) + ' en Contactos';
  return t;
}

/** Contacto clave automático en Shows y Giras (si el show no tiene contactos cargados, no se toca). */
function actualizarContactoClave_(ss, dc) {
  const m = porId_(dc);
  ['Shows', GIRA.hoja].forEach(nm => {
    const sh = ss.getSheetByName(nm); if (!sh) return;
    const enc = encab_(sh), cC = enc.indexOf('Contacto clave') + 1, cI = enc.indexOf('ID') + 1, cG = enc.indexOf(GIRA.colGira) + 1;
    const n = sh.getLastRow() - CFG.filaEncabezados; if (n < 1 || !cC) return;
    const v = sh.getRange(CFG.filaEncabezados + 1, 1, n, enc.length).getDisplayValues();
    v.forEach((r, k) => {
      const id = r[cI - 1].trim(), g = cG ? r[cG - 1].trim() : '';
      const lista = id ? (m[id] || (g ? m[g] : null)) : (g ? m[g] : null);
      const t = textoContacto_(lista);
      if (t && t !== r[cC - 1].trim()) sh.getRange(CFG.filaEncabezados + 1 + k, cC).setValue(t);
    });
  });
}

/* ---------- Planillas personales ---------- */

function crearContactosPersonal_(pss, nombre) {
  let sh = pss.getSheetByName(CONT.hojaP);
  if (!sh) {
    sh = base_().getSheetByName(CONT.hoja).copyTo(pss).setName(CONT.hojaP);
    const nF = sh.getMaxRows() - CFG.filaEncabezados;
    sh.getRange(CFG.filaEncabezados + 1, 1, nF, sh.getMaxColumns()).clearContent();
    sh.getRange(1, 1).setValue('CORTA PRODUCCIONES · CONTACTOS' + (nombre ? ' DE ' + nombre.toUpperCase() : ''));
    sh.getRange(2, 1).setValue('Los contactos de tus shows y giras. Para sumar uno, completá una fila vacía eligiendo el ID del show (o de la gira, si sirve para todas sus fechas): se guarda solo en la Base. Para borrar uno, borrá su ID.');
    const cK = encab_(sh).indexOf(CONT.clave) + 1; if (cK) sh.hideColumns(cK);
  }
  try { pss.setActiveSheet(sh); pss.moveActiveSheet(pss.getSheets().length); } catch (e) {}
  return sh;
}

function protegerContactosPersonal_(pss) {
  const sh = pss.getSheetByName(CONT.hojaP); if (!sh) return;
  sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(x => x.remove());
  const enc = encab_(sh), nF = sh.getMaxRows() - CFG.filaEncabezados;
  const libres = CONT.editables.map(nm => enc.indexOf(nm) + 1).filter(c => c > 0).map(c => sh.getRange(CFG.filaEncabezados + 1, c, nF, 1));
  const pr = sh.protect().setDescription('Show y Clave los completa la Base').setUnprotectedRanges(libres);
  pr.removeEditors(pr.getEditors()); pr.addEditors(OWNERS); if (pr.canDomainEdit()) pr.setDomainEdit(false);
}

function escribirContactosPersona_(dc, ids, p) {
  if (!p.fileId || p.fileId === BASE_ID) return;
  const sh = SpreadsheetApp.openById(p.fileId).getSheetByName(CONT.hojaP); if (!sh) return;
  const encP = encab_(sh), set = {}; ids.forEach(x => { set[x] = true; });
  const filas = dc.filas.filter(o => set[o.ID])
    .sort((a, b) => (a.ID === b.ID ? ordenRol_(a.Rol) - ordenRol_(b.Rol) : (a.ID < b.ID ? -1 : 1)))
    .map(o => encP.map(nm => o[nm] !== undefined ? o[nm] : ''));
  const ini = CFG.filaEncabezados + 1;
  if (sh.getMaxRows() < ini + filas.length + 20) sh.insertRowsAfter(sh.getMaxRows(), ini + filas.length + 40 - sh.getMaxRows());
  const nF = sh.getMaxRows() - CFG.filaEncabezados;
  sh.getRange(ini, 1, nF, encP.length).clearContent();
  if (filas.length) sh.getRange(ini, 1, filas.length, encP.length).setValues(filas);
  const cI = encP.indexOf('ID') + 1;
  if (cI) {
    const r = sh.getRange(ini, cI, nF, 1);
    if (ids.length) r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ids, true).setAllowInvalid(false).build());
    else r.clearDataValidations();
  }
}

/* ---------- Hojas de ruta ---------- */

function tablaContactosDoc_(docId, filas, conShow) {
  const enc = (conShow ? ['Show'] : []).concat(['Rol', 'Nombre', 'Empresa', 'Teléfono', 'Mail']);
  const datos = filas.map(o => (conShow ? [o.ID] : []).concat([o.Rol, o.Nombre, o.Empresa, o['Teléfono'], o.Mail].map(x => x || '[A COMPLETAR]')));
  const firma = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(datos), Utilities.Charset.UTF_8));
  const props = propsP_(), clave = 'hdrc_' + docId;
  if (props.getProperty(clave) === firma) return false;
  const doc = DocumentApp.openById(docId), body = doc.getBody();
  let par = null;
  const r = body.findText(CONT.marca.replace(/[()]/g, '\\$&'));
  if (r) par = r.getElement().getParent();
  if (!par || par.getType() !== DocumentApp.ElementType.PARAGRAPH) {
    par = body.appendParagraph(CONT.marca).setHeading(DocumentApp.ParagraphHeading.HEADING2);
  }
  let idx = body.getChildIndex(par);
  // borra la tabla o el aviso anterior
  while (idx + 1 < body.getNumChildren()) {
    const sig = body.getChild(idx + 1);
    if (sig.getType() === DocumentApp.ElementType.TABLE) { body.removeChild(sig); continue; }
    if (sig.getType() === DocumentApp.ElementType.PARAGRAPH && sig.asParagraph().getText().indexOf('Sin contactos cargados') === 0) { body.removeChild(sig); continue; }
    break;
  }
  if (datos.length) {
    const t = body.insertTable(idx + 1, [enc].concat(datos));
    const h = t.getRow(0);
    for (let k = 0; k < h.getNumCells(); k++) h.getCell(k).editAsText().setBold(true);
  } else {
    body.insertParagraph(idx + 1, 'Sin contactos cargados en la Base (pestaña Contactos).');
  }
  if (idx + 2 >= body.getNumChildren()) body.appendParagraph('');
  doc.saveAndClose();
  props.setProperty(clave, firma);
  return true;
}

/** Actualiza la sección de contactos de las hojas de ruta (solo las que cambiaron). soloIds: limitar a esos IDs. */
function actualizarHojasContactos_(ss, dc, soloIds) {
  const m = porId_(dc), toca = id => !soloIds || soloIds.indexOf(id) >= 0;
  const d = datosBase_();
  d.vals.forEach((_, i) => {
    const id = idFila_(d, i), fid = fidDe_(d.urls[i]['Hoja de ruta']);
    if (!id || !fid || !toca(id)) return;
    try { tablaContactosDoc_(fid, m[id] || [], false); } catch (err) { console.error(id + ': ' + err); }
  });
  const dG = datosHoja_(ss, GIRA.hoja);
  bloquesD_(dG).forEach(b => {
    const fid = fidDe_(dG.urls[b.hi]['Hoja de ruta']); if (!fid) return;
    const ids = [b.gid].concat(b.shows.map(i => idFila_(dG, i)));
    if (soloIds && !ids.some(x => soloIds.indexOf(x) >= 0)) return;
    const filas = []; ids.forEach(x => (m[x] || []).forEach(o => filas.push(o)));
    try { tablaContactosDoc_(fid, filas, true); } catch (err) { console.error(b.gid + ': ' + err); }
  });
}

/* ---------- Sincronización y ediciones ---------- */

function sincronizarContactos_(conDocs, soloIds) {
  const ss = base_(), dc = datosContactos_(ss); if (!dc) return;
  asegurarClaves_(dc);
  actualizarContactoClave_(ss, dc);
  const ds = [datosBase_(), datosHoja_(ss, GIRA.hoja)];
  equipo_(ss).forEach(p => { try { escribirContactosPersona_(dc, idsPersona_(ds, p), p); } catch (err) { console.error(err); } });
  if (conDocs) actualizarHojasContactos_(ss, dc, soloIds || null);
}

/** Tano edita la pestaña Contactos de la Base (lo llama alEditarShows). */
function alEditarContactosBase_(e) {
  if (e.range.getLastRow() <= CFG.filaEncabezados) return;
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try {
    SpreadsheetApp.flush();
    const sh = e.range.getSheet(), enc = encab_(sh);
    if (enc.indexOf(CONT.clave) < 0) { configurarContactos(); return; } // primera vez: arma todo
    const ids = sh.getRange(e.range.getRow(), enc.indexOf('ID') + 1, e.range.getNumRows(), 1).getDisplayValues().map(x => x[0].trim()).filter(Boolean);
    sincronizarContactos_(true, ids.length ? ids : null);
  } finally { lock.releaseLock(); }
}

/** El equipo edita "Mis contactos" (lo llama alEditarPersonal). */
function alEditarContactosPersonal_(e) {
  if (e.range.getLastRow() <= CFG.filaEncabezados) return;
  const lock = lockEspera_(typeof e !== 'undefined' ? e.source : null); if (!lock) return;
  try {
    const ssB = base_(), yo = equipo_(ssB).find(p => p.fileId === e.source.getId()); if (!yo) return;
    const bs = ssB.getSheetByName(CONT.hoja); if (!bs) return;
    const shP = e.range.getSheet(), encP = encab_(shP), encB = encab_(bs), cB = nm => encB.indexOf(nm) + 1;
    const permitidos = idsPersona_([datosBase_(), datosHoja_(ssB, GIRA.hoja)], yo);
    const f0 = Math.max(e.range.getRow(), CFG.filaEncabezados + 1), nR = e.range.getLastRow() - f0 + 1;
    const v = shP.getRange(f0, 1, nR, encP.length).getDisplayValues();
    const tocados = [];
    v.forEach((r, k) => {
      const o = {}; encP.forEach((nm, j) => { o[nm] = String(r[j] || '').trim(); });
      const filaP = f0 + k;
      // fila de la Base por Clave
      let filaB = 0;
      if (o[CONT.clave]) {
        const nB = bs.getLastRow() - CFG.filaEncabezados;
        const claves = nB > 0 ? bs.getRange(CFG.filaEncabezados + 1, cB(CONT.clave), nB, 1).getDisplayValues().map(x => x[0].trim()) : [];
        const j = claves.indexOf(o[CONT.clave]); if (j >= 0) filaB = CFG.filaEncabezados + 1 + j;
      }
      if (filaB && !o.ID) {
        const idViejo = bs.getRange(filaB, cB('ID')).getDisplayValue().trim();
        if (permitidos.indexOf(idViejo) >= 0) { bs.deleteRow(filaB); bs.insertRowsAfter(bs.getMaxRows(), 1); tocados.push(idViejo); }
        return;
      }
      if (!o.ID || permitidos.indexOf(o.ID) < 0) return;
      if (!filaB) {
        // primera fila libre según ID / Nombre / Clave (la columna Show tiene fórmulas hasta abajo)
        const dcB = datosContactos_(ssB);
        filaB = dcB.filas.length ? Math.max.apply(null, dcB.filas.map(x => x.fila)) + 1 : CFG.filaEncabezados + 1;
        if (filaB > bs.getMaxRows()) bs.insertRowsAfter(bs.getMaxRows(), 50);
        const cS = cB('Show');
        if (cS && !bs.getRange(filaB, cS).getFormula()) bs.getRange(CFG.filaEncabezados + 1, cS).copyTo(bs.getRange(filaB, cS));
        o[CONT.clave] = nuevaClave_();
        bs.getRange(filaB, cB(CONT.clave)).setValue(o[CONT.clave]);
        const cKP = encP.indexOf(CONT.clave) + 1; if (cKP) shP.getRange(filaP, cKP).setValue(o[CONT.clave]);
      }
      CONT.editables.forEach(nm => { if (cB(nm) && encP.indexOf(nm) >= 0) bs.getRange(filaB, cB(nm)).setValue(o[nm]); });
      tocados.push(o.ID);
    });
    if (!tocados.length) return;
    SpreadsheetApp.flush();
    const dc = datosContactos_(ssB);
    actualizarContactoClave_(ssB, dc);
    // "Show" en la fila de quien edita, y planillas completas del resto
    const cSP = encP.indexOf('Show') + 1, cKP = encP.indexOf(CONT.clave) + 1;
    if (cSP && cKP) {
      const porClave = {}; dc.filas.forEach(o => { porClave[o[CONT.clave]] = o.Show; });
      const ks = shP.getRange(f0, cKP, nR, 1).getDisplayValues();
      ks.forEach((x, k) => { const s = porClave[x[0].trim()]; shP.getRange(f0 + k, cSP).setValue(s || ''); });
    }
    const ds = [datosBase_(), datosHoja_(ssB, GIRA.hoja)];
    equipo_(ssB).forEach(p => { if (p.mail !== yo.mail) { try { escribirContactosPersona_(dc, idsPersona_(ds, p), p); } catch (err) { console.error(err); } } });
    actualizarHojasContactos_(ssB, dc, tocados);
  } finally { lock.releaseLock(); }
}

/* ---------- Desde la app ---------- */

const CONT_APP = { rol: 'Rol', nombre: 'Nombre', empresa: 'Empresa', tel: 'Teléfono', mail: 'Mail', notas: 'Notas' };

/** op: {show, k (Clave; la crea la app si es nuevo), nuevo, para (ID del show o de la gira), base: {…}, cambios: {los campos que se tocaron}} */
function opContacto_(yo, op) {
  const ss = base_(), id = String(op.show || ''), k = String(op.k || ''), s = showApp_(ss, id, yo);
  if (!s) return { estado: 'error', msg: 'No encuentro el show ' + id };
  if (!s.puede) return { estado: 'error', msg: 'No tenés asignado ' + id };
  if (!/^C[0-9a-z]{6,20}$/i.test(k)) return { estado: 'error', msg: 'Contacto desconocido' };
  const dc = datosContactos_(ss), col = nm => dc.enc.indexOf(nm) + 1;
  if (!dc || !col(CONT.clave)) return { estado: 'error', msg: 'Falta la pestaña Contactos en la Base' };
  const o = dc.filas.find(x => x[CONT.clave] === k), cG = s.enc.indexOf(GIRA.colGira) + 1, gid = cG ? s.sh.getRange(s.fila, cG).getDisplayValue().trim() : '';
  const para = o ? o.ID : String(op.para || id);
  if (para !== id) {
    if (!gid || para !== gid) return { estado: 'error', msg: 'Ese contacto no es de ' + id };
    if (!yo.esTano && idsPersona_([datosHoja_(ss, GIRA.hoja)], yo).indexOf(gid) < 0) return { estado: 'error', msg: 'Ese contacto es de toda la gira ' + gid + ' y no la tenés asignada' };
  }
  if (!o && !op.nuevo) return { estado: 'conflicto', msg: 'Mientras tanto alguien borró este contacto.', actual: null };
  const lim = x => { const t = String(x == null ? '' : x).trim().slice(0, 500); return vacio_(t) ? '' : t; }, c = op.cambios || {}, b = op.base || {}, act = {}, campos = [];
  Object.keys(CONT_APP).forEach(f => { act[f] = o ? lim(o[CONT_APP[f]]) : ''; if (f in c && lim(c[f]) !== act[f]) campos.push(f); });
  const choca = o ? campos.filter(f => lim(b[f]) !== act[f]) : [];
  if (choca.length) return { estado: 'conflicto', msg: 'Mientras tanto cambió ' + choca.map(f => CONT_APP[f].toLowerCase() + ' (ahora: ' + (act[f] || 'vacío') + ')').join(' y ') + '.', actual: act };
  if (campos.indexOf('rol') >= 0 && lim(c.rol) && CONT.roles.indexOf(lim(c.rol)) < 0) return { estado: 'error', msg: 'Rol desconocido' };
  const queda = f => f in c ? lim(c[f]) : act[f];
  if (!queda('nombre') && !queda('empresa')) return { estado: 'error', msg: 'Falta el nombre o la empresa' };
  let fila = o && o.fila, antes = campos.map(f => act[f]).filter(Boolean).join(' · ');
  if (!o) {
    // si el show tenía un "Contacto clave" escrito a mano, ahora se arma solo: queda en el historial
    const cC = s.enc.indexOf('Contacto clave') + 1; if (cC) antes = s.sh.getRange(s.fila, cC).getDisplayValue().trim();
    const f0 = CFG.filaEncabezados + 1; fila = dc.filas.length ? Math.max.apply(null, dc.filas.map(x => x.fila)) + 1 : f0;
    if (fila > dc.sh.getMaxRows()) dc.sh.insertRowsAfter(dc.sh.getMaxRows(), 50);
    const cS = col('Show'); if (cS && fila !== f0 && !dc.sh.getRange(fila, cS).getFormula()) dc.sh.getRange(f0, cS).copyTo(dc.sh.getRange(fila, cS));
    dc.sh.getRange(fila, col('ID')).setValue(para); dc.sh.getRange(fila, col(CONT.clave)).setValue(k);
  }
  campos.forEach(f => { const z = dc.sh.getRange(fila, col(CONT_APP[f])); if (f !== 'rol') z.setNumberFormat('@'); z.setValue(textoCelda_(lim(c[f]))); });
  SpreadsheetApp.flush();
  return { estado: 'ok', resumen: para + ' · contacto ' + (o ? '' : 'nuevo ') + (queda('nombre') || queda('empresa')) + ': ' + (campos.map(f => lim(c[f]) || CONT_APP[f].toLowerCase() + ' vacío').join(' · ') || 'sin cambios'), antes: antes, contacto: campos.length || !o ? para : '' };
}

/** Correr una vez desde el editor: columna Clave en la Base, "Mis contactos" en cada planilla y primera sincronización. */
function configurarContactos() {
  const ss = base_(), sh = ss.getSheetByName(CONT.hoja);
  if (!sh) throw new Error('Falta la pestaña Contactos');
  if (encab_(sh).indexOf(CONT.clave) < 0) {
    const c = sh.getLastColumn() + 1;
    if (sh.getMaxColumns() < c) sh.insertColumnsAfter(sh.getMaxColumns(), c - sh.getMaxColumns());
    sh.getRange(CFG.filaEncabezados, c - 1).copyTo(sh.getRange(CFG.filaEncabezados, c), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(CFG.filaEncabezados, c).setValue(CONT.clave);
    sh.hideColumns(c);
  }
  const dc = datosContactos_(ss); asegurarClaves_(dc);
  SpreadsheetApp.flush();
  equipo_(ss).forEach(p => {
    if (!p.fileId) return;
    const pss = SpreadsheetApp.openById(p.fileId);
    crearContactosPersonal_(pss, p.nombre); protegerContactosPersonal_(pss);
    // "Contacto clave" ya no se edita a mano: se rearman las protecciones
    try { protegerPersonal_(p.fileId, p); protegerGirasPersonal_(pss); } catch (e) { console.error(e); }
  });
  const tpl = propsP_().getProperty('persTpl');
  if (tpl) { try { crearContactosPersonal_(SpreadsheetApp.openById(tpl), ''); } catch (e) { console.error(e); } }
  SpreadsheetApp.flush();
  sincronizarContactos_(true, null);
  console.log('Contactos configurados.');
}
