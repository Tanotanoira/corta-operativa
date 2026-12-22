/** Accesos del equipo (pedido de Tano, 22/12): dar acceso a cualquier show o gira a las personas que haga falta, y sumar o dar de
 *  baja gente del equipo desde la app.
 *  - Accesos extra: pestaña oculta "Accesos (app)", un renglón por persona y show (Sxx) o gira (Gxx). Quien tiene acceso ve y edita lo
 *    operativo igual que un responsable (asignados_), pero NO es responsable: no cobra como 2° ni figura en la liquidación.
 *  - El acceso extra NUNCA muestra plata: ni liquidación ni seña y saldo (soloAcceso_ en liquidacionVisible_).
 *  - Dar o sacar acceso, sumar gente y dar de baja: solo Tano.
 */
const ACCESO = { hoja: 'Accesos (app)', enc: ['ID', 'Nombre', 'Quién', 'Cuándo'] };
let ACC_ = null; // se lee una vez por ejecución

/** {id de show o gira: [nombres]} */
function accesos_() {
  if (ACC_) return ACC_;
  ACC_ = {};
  try {
    const h = hojaOculta_(base_(), ACCESO.hoja, ACCESO.enc, false), n = h ? h.getLastRow() - 1 : 0;
    if (n > 0) h.getRange(2, 1, n, 2).getDisplayValues().forEach(r => { const id = r[0].trim(), x = r[1].trim(); if (id && x) (ACC_[id] = ACC_[id] || []).push(x); });
  } catch (e) { console.error('accesos: ' + e); }
  return ACC_;
}
/** Nombres con acceso extra a una fila: los del show más los de su gira. */
function accesosFila_(d, i) {
  const a = accesos_(), cI = d.enc.indexOf('ID'), cG = typeof GIRA !== 'undefined' ? d.enc.indexOf(GIRA.colGira) : -1;
  const id = cI >= 0 ? String(d.disp[i][cI] || '').trim() : '', gid = cG >= 0 ? String(d.disp[i][cG] || '').trim() : '';
  return (a[id] || []).concat(gid ? (a[gid] || []) : []).filter((x, k, t) => t.findIndex(y => y.toLowerCase() === x.toLowerCase()) === k);
}
/** ¿Llega a esta fila solo por un acceso extra (no es responsable, 2°, 3° ni road manager)? */
function soloAcceso_(d, i, nombre) {
  const nom = String(nombre || '').toLowerCase();
  return accesosFila_(d, i).some(x => x.toLowerCase() === nom) && asignadosSinExtra_(d, i).indexOf(nom) < 0;
}

/** op sync 'acceso': {show | gira, sumar: [nombres], sacar: [nombres]}. Solo Tano. Va por diferencias: dos cambios no se pisan. */
function opAcceso_(yo, op) {
  if (!yo.esTano) return { estado: 'error', msg: 'Los accesos los da Tano.' };
  const ss = base_(), clave = String(op.gira || op.show || '');
  if (!/^[SG]\d+$/.test(clave) || !filaClave_(ss, clave)) return { estado: 'error', msg: 'No encuentro ' + clave };
  const lista = xs => (Array.isArray(xs) ? xs : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 30);
  const sumar = lista(op.sumar), sacar = lista(op.sacar).map(x => x.toLowerCase()), eq = equipo_(ss);
  const malo = sumar.find(x => !eq.some(p => p.nombre.toLowerCase() === x.toLowerCase()));
  if (malo) return { estado: 'error', msg: malo + ' no está en el equipo. Sumalo primero en Más → Equipo.' };
  const h = hojaOculta_(ss, ACCESO.hoja, ACCESO.enc, true), n = h.getLastRow() - 1;
  const filas = n > 0 ? h.getRange(2, 1, n, 2).getDisplayValues().map(r => [r[0].trim(), r[1].trim().toLowerCase()]) : [];
  // las fechas de la gira: sacar a alguien de la gira lo saca de todas; sacarlo de UNA fecha le deja las demás
  const dG = datosHoja_(ss, GIRA.hoja), deGira = g => dG ? dG.vals.map((_, i) => giraFila_(dG, i) === g ? idFila_(dG, i) : '').filter(Boolean) : [];
  const iG = dG && !op.gira ? filaIdx_(dG, clave) : -1, suGira = iG >= 0 ? giraFila_(dG, iG) : '', fechas = op.gira ? deGira(clave) : [];
  const nombreDe = x => eq.find(p => p.nombre.toLowerCase() === x.toLowerCase()).nombre, tiene = (id, x) => filas.some(r => r[0] === id && r[1] === x.toLowerCase());
  const nuevos = sumar.filter(x => !tiene(clave, x) && !(suGira && tiene(suGira, x))), poner = nuevos.map(x => [clave, nombreDe(x)]);
  if (suGira) sacar.filter(x => tiene(suGira, x) && eq.some(p => p.nombre.toLowerCase() === x)).forEach(x => deGira(suGira).filter(id => id !== clave && !tiene(id, x)).forEach(id => poner.push([id, nombreDe(x)])));
  for (let k = filas.length - 1; k >= 0; k--) {
    const [id, x] = filas[k];
    if (sacar.indexOf(x) >= 0 && (id === clave || fechas.indexOf(id) >= 0 || (suGira && id === suGira))) h.deleteRow(k + 2);
  }
  poner.forEach(r => h.appendRow([r[0], r[1], yo.nombre, String(Date.now())]));
  SpreadsheetApp.flush(); ACC_ = null;
  // los archivos de Drive se comparten ya (planilla personal, carpeta y calendario: en la sincronización de cada hora)
  try {
    [['Shows', false], [GIRA.hoja, true]].forEach(([nm, esG]) => { const d = nm === 'Shows' ? datosBase_() : datosHoja_(ss, nm); if (d) d.vals.forEach((_, i) => { if (idFila_(d, i) === clave || (esG && idFila_(d, i) && (giraFila_(d, i) === clave || (suGira && giraFila_(d, i) === suGira)))) compartirArchivosShow_(d, i, eq); }); });
  } catch (e) { console.error('compartir ' + clave + ': ' + e); }
  if (nuevos.length) { try { const f = filaClave_(ss, clave); encolarAviso_(ss, nuevos, 'asignado', 'Te dieron acceso a ' + clave, [f.artista, f.venue].filter(Boolean).join(' · '), '/', 'acc-' + op.uid); } catch (e) { console.error('aviso acceso: ' + e); } }
  const quedan = (accesos_()[clave] || []).concat(suGira ? (accesos_()[suGira] || []) : []);
  return { estado: 'ok', acc: quedan, resumen: clave + ' · con acceso: ' + (quedan.join(', ') || 'nadie más') };
}

/** op 'equipoAlta': {nombre, mail, tel}. Suma la persona a la pestaña Equipo y le crea su link. No ve ningún show hasta que se le da acceso. */
function equipoAlta_(yo, req) {
  if (!yo.esTano) return { ok: false, error: 'permiso', msg: 'Solo Tano.' };
  const nombre = String(req.nombre || '').trim().replace(/\s+/g, ' '), mail = String(req.mail || '').trim().toLowerCase(), tel = String(req.tel || '').trim();
  if (nombre.length < 2 || nombre.length > 40 || /[,;=<>"]/.test(nombre)) return { ok: false, campo: 'nombre', msg: 'Poné un nombre de 2 a 40 letras, sin comas.' };
  if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/.test(mail)) return { ok: false, campo: 'mail', msg: 'Revisá el mail.' };
  if (tel && !/^[+\d][\d\s()-]{6,24}$/.test(tel)) return { ok: false, campo: 'tel', msg: 'Revisá el teléfono: solo números.' };
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return { ok: false, msg: 'La Base está ocupada; probá en un momento.' };
  try {
    const ss = base_(), h = ss.getSheetByName('Equipo'), n = Math.max(1, h.getLastRow() - 1), v = h.getRange(2, 1, n, 3).getDisplayValues();
    const igual = (a, b) => String(a || '').trim().toLowerCase() === b.toLowerCase();
    if (esOwner_(mail) || v.some(r => igual(r[2], mail))) return { ok: false, campo: 'mail', msg: 'Ese mail ya está en el equipo.' };
    if (v.some(r => igual(r[0], nombre))) return { ok: false, campo: 'nombre', msg: 'Ya hay alguien que se llama ' + nombre + '. Agregale el apellido.' };
    if (personaBanda_(nombre, mail)) return { ok: false, msg: nombre + ' ya tiene link de banda. Dale de baja ese link primero (Más → Banda).' };
    let k = v.length; while (k > 0 && !v[k - 1][0].trim() && !v[k - 1][2].trim()) k--;
    const r = h.getRange(k + 2, 1, 1, 3); r.setNumberFormat('@'); r.setValues([[nombre, tel, mail]]);
    SpreadsheetApp.flush();
    const equipo = asegurarLinks_(); subirVer_('base'); subirVer_('fin');
    histApp_().appendRow([new Date(), yo.nombre, 'alta-' + Utilities.getUuid(), 'equipo', 'Sumó a ' + nombre + ' al equipo', '']);
    return { ok: true, equipo: equipo };
  } finally { lock.releaseLock(); }
}
/** ¿Hay un link de banda con ese nombre o ese mail? */
function personaBanda_(nombre, mail) {
  const pr = propsP_().getProperties();
  return Object.keys(pr).some(k => { if (k.indexOf('tok_') !== 0) return false; try { const o = JSON.parse(pr[k]); return !!o.banda && (String(o.nombre).toLowerCase() === nombre.toLowerCase() || (o.mail && o.mail === mail)); } catch (e) { return false; } });
}

/** Shows y giras activos donde la persona es Responsable, 2° o 3°, y artistas de los que es road manager. */
function aCargoDe_(ss, nombre) {
  const nom = nombre.toLowerCase(), out = [];
  [datosBase_(), datosHoja_(ss, GIRA.hoja)].forEach(d => { if (d) d.vals.forEach((_, i) => {
    const g = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); }, id = idFila_(d, i) || g(GIRA.colGira);
    if (id && STF.cerrados.indexOf(g('Estado')) < 0 && [g('Responsable'), g('2° responsable'), terceroFila_(d, i)].some(x => x.toLowerCase() === nom)) out.push(id);
  }); });
  const rms = roadManagers_(); Object.keys(rms).forEach(a => { if (rms[a].rm.toLowerCase() === nom) out.push('road manager de ' + rms[a].art); });
  return out;
}

/** op 'equipoBaja': {nombre}. Corta el link, los accesos extra y los archivos de Drive, y la saca de Equipo. Lo que cargó queda. */
function equipoBaja_(yo, req) {
  if (!yo.esTano) return { ok: false, error: 'permiso', msg: 'Solo Tano.' };
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return { ok: false, msg: 'La Base está ocupada; probá en un momento.' };
  try {
    const ss = base_(), nom = String(req.nombre || '').trim().toLowerCase(), p = equipo_(ss).find(x => x.nombre.toLowerCase() === nom);
    if (!p) return { ok: false, msg: 'No encuentro a esa persona en el equipo.' };
    const cargo = aCargoDe_(ss, p.nombre);
    if (cargo.length) return { ok: false, msg: p.nombre + ' figura a cargo de ' + cargo.slice(0, 6).join(', ') + (cargo.length > 6 ? ' y ' + (cargo.length - 6) + ' más' : '') + '. Poné a otra persona primero.' };
    borrarTokens_(p.nombre); // primero el link: si algo de Drive falla, ya no entra a la app
    const h = hojaOculta_(ss, ACCESO.hoja, ACCESO.enc, false), n = h ? h.getLastRow() - 1 : 0;
    if (n > 0) { const v = h.getRange(2, 2, n, 1).getDisplayValues(); for (let k = v.length - 1; k >= 0; k--) if (v[k][0].trim().toLowerCase() === nom) h.deleteRow(k + 2); }
    ACC_ = null;
    const pr = propsP_(), props = pr.getProperties(), sinAcceso = [];
    const sacar = (fn, que) => { try { fn().removeEditor(p.mail); } catch (e) { sinAcceso.push(que); console.error('baja ' + que + ': ' + e); } };
    Object.keys(props).filter(k => /^(acc|conta)_/.test(k)).forEach(k => {
      const ms = String(props[k]).split(',').filter(Boolean); if (ms.indexOf(p.mail) < 0) return;
      sacar(() => DriveApp.getFileById(k.replace(/^(acc|conta)_/, '')), 'archivo'); pr.setProperty(k, ms.filter(m => m !== p.mail).join(','));
    });
    if (p.carpetaId) sacar(() => DriveApp.getFolderById(p.carpetaId), 'carpeta');
    if (p.fileId) sacar(() => DriveApp.getFileById(p.fileId), 'planilla');
    sacar(() => carpetaPosteos_(), 'imágenes de posteos');
    ss.getSheetByName('Equipo').deleteRow(p.fila);
    SpreadsheetApp.flush(); subirVer_('base'); subirVer_('fin');
    histApp_().appendRow([new Date(), yo.nombre, 'baja-' + Utilities.getUuid(), 'equipo', 'Dio de baja a ' + p.nombre, p.mail]);
    return { ok: true, equipo: asegurarLinks_(), aviso: sinAcceso.length ? 'Ya no entra a la app, pero no pude sacarla de ' + sinAcceso.length + ' archivos de Drive: revisalos a mano.' : '' };
  } finally { lock.releaseLock(); }
}
