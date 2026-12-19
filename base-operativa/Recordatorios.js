/** Recordatorios por show al Responsable y 2° responsable.
 *  - Solo shows con fecha real en "Creado" (los cargados antes del sistema dicen "Anterior" y no reciben avisos).
 *  - Avisos: 30, 21 y 14 días antes, y todos los días desde 7 días antes hasta el día previo al show.
 *  - Se manda si algún requisito no está en Sí / Resuelto / N/A, o si la fila no se tocó desde que se creó.
 *  - Sin responsable asignado: le llega a Tano.
 *  - Lunes: resumen a Tano de shows nuevos sin fecha.
 */
const REQUISITOS = ['Rider', 'Backline', 'Logos / gráfica', 'Staff sonidista', 'Staff monitorista', 'Staff luces', 'Staff stage', 'Fotógrafo', 'Seguros AP', 'Invitados', 'Hospitality'];
const OK_REQ = ['Sí', 'Resuelto', 'N/A'];
const ESTADOS_SIN_AVISO = ['Realizado', 'Cerrado', 'Cancelado'];
const DIAS_AVISO = [30, 21, 14];
const HORA_RECORDATORIO = 9;
const GRACIA_CREACION_MS = 60 * 60 * 1000; // ediciones dentro de la 1ra hora cuentan como "carga inicial"
const POLIZA_ANTICIPO_HS = { 'vorterix': 72 }; // venue (en minúscula) -> horas de anticipación de la póliza

function activarRecordatorios() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo activa solo Tano.'); return; }
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'enviarRecordatorios') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarRecordatorios').timeBased().everyDays(1).atHour(HORA_RECORDATORIO).create();
  ui.alert('Listo', 'Recordatorios activados: salen todos los días entre las ' + HORA_RECORDATORIO + ' y las ' + (HORA_RECORDATORIO + 1) + ' hs.', ui.ButtonSet.OK);
}

function soloDia_(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmt_(d) { return Utilities.formatDate(d, 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy'); }

function enviarRecordatorios() {
  const ss = SpreadsheetApp.openById('1kEZ2IO61ljtJ34__TAKR_JjSkwEUI786BZVjuj7VjYQ');
  const mails = mailsEquipoDe_(ss);
  const archivos = {}; equipo_(ss).forEach(p => { if (p.fileId) archivos[p.mail] = p.fileId; });
  const hoy = soloDia_(new Date());
  const sinFecha = [];
  const urlBase = ss.getUrl() + '#gid=' + ss.getSheetByName('Shows').getSheetId();
  const hojas = [{ sh: ss.getSheetByName('Shows'), req: REQUISITOS }];
  if (ss.getSheetByName(GIRA.hoja)) hojas.push({ sh: ss.getSheetByName(GIRA.hoja), req: GIRA.req });

  hojas.forEach(H => {
  const sh = H.sh, REQ = H.req;
  const col = colShows_(sh);
  const ult = sh.getLastRow();
  if (ult <= CFG.filaEncabezados) return;
  const n = ult - CFG.filaEncabezados;
  const rango = sh.getRange(CFG.filaEncabezados + 1, 1, n, sh.getLastColumn());
  const vals = rango.getValues(), disp = rango.getDisplayValues();
  const urlHoja = ss.getUrl() + '#gid=' + sh.getSheetId();

  for (let i = 0; i < n; i++) {
    const v = vals[i], d = disp[i];
    const g = nombre => v[col(nombre) - 1];
    const gd = nombre => String(d[col(nombre) - 1] || '').trim();
    const fila = CFG.filaEncabezados + 1 + i;
    const creado = g('Creado');
    if (!gd('ID') || !(creado instanceof Date)) continue;
    if (ESTADOS_SIN_AVISO.indexOf(gd('Estado')) >= 0) continue;

    const fecha = g('Fecha');
    if (!(fecha instanceof Date)) { sinFecha.push(gd('ID') + ' · ' + gd('Artista') + ' · ' + (gd('Evento / Venue') || 'A confirmar')); continue; }
    const dias = Math.round((soloDia_(fecha) - hoy) / 86400000);
    if (!(DIAS_AVISO.indexOf(dias) >= 0 || (dias >= 1 && dias <= 7))) continue;

    const faltan = REQ.filter(r => OK_REQ.indexOf(gd(r)) < 0);
    const mod = g('Última modificación');
    const sinTocar = !(mod instanceof Date) || (mod - creado) < GRACIA_CREACION_MS;
    if (!faltan.length && !sinTocar) continue;

    const dest = [gd('Responsable'), gd('2° responsable')]
      .map(x => mails[x.toLowerCase()]).filter(Boolean)
      .filter((m, k, a) => a.indexOf(m) === k);
    const sinResp = !dest.length;
    if (sinResp) dest.push(OWNER);

    const titulo = gd('ID') + ' · ' + gd('Artista') + ' · ' + (gd('Evento / Venue') || 'A confirmar');
    const lineas = [];
    lineas.push('<b>' + titulo + '</b><br>' + gd('Ciudad') + ' · ' + fmt_(fecha) + ' · faltan <b>' + dias + (dias === 1 ? ' día' : ' días') + '</b>');
    if (sinResp) lineas.push('<span style="color:#b3261e">Este show no tiene Responsable asignado.</span>');
    if (faltan.length) lineas.push('Falta completar: <b>' + faltan.map(r => ETIQ_REQ[r] || r).join(', ') + '</b><br><small>Marcá Sí, Resuelto o N/A cuando esté. El staff (sonidista, monitorista, luces, stage, fotógrafo) se completa en la planilla de Staff y seguro del show: la Base se actualiza sola.</small>');
    if (sinTocar) lineas.push('La fila no tuvo cambios desde que se creó.');

    if (faltan.indexOf('Seguros AP') >= 0) {
      const venue = gd('Evento / Venue').toLowerCase();
      Object.keys(POLIZA_ANTICIPO_HS).forEach(k => {
        if (venue.indexOf(k) >= 0) {
          const lim = new Date(soloDia_(fecha).getTime() - POLIZA_ANTICIPO_HS[k] * 3600000);
          lineas.push('<span style="color:#b3261e">Pólizas AP: ' + gd('Evento / Venue') + ' las pide ' + POLIZA_ANTICIPO_HS[k] + ' hs antes → límite <b>' + fmt_(lim) + '</b> (Bruk &amp; Bruk atiende L a V de 9 a 18).</span>');
        }
      });
    }

    const links = [];
    const lHdr = idDeLink_(sh.getRange(fila, col('Hoja de ruta')));
    const lStaff = idDeLink_(sh.getRange(fila, col('Staff y seguro')));
    if (lHdr) links.push('<a href="https://docs.google.com/document/d/' + lHdr + '/edit">Hoja de ruta</a>');
    if (lStaff) links.push('<a href="https://docs.google.com/spreadsheets/d/' + lStaff + '/edit">Staff y seguro</a>');
    // Un mail por persona: cada una recibe el link a su planilla; Tano, a la fila de la Base
    dest.forEach(m => {
      const propio = m === OWNER ? '<a href="' + urlHoja + '&range=A' + fila + '">Fila en la Base</a>'
        : (archivos[m] ? '<a href="https://docs.google.com/spreadsheets/d/' + archivos[m] + '/edit">Tu planilla de shows</a>' : '');
      const ls = links.concat(propio ? [propio] : []);
      MailApp.sendEmail({
        to: m,
        subject: '[Corta] ' + titulo + ' – faltan ' + dias + (dias === 1 ? ' día' : ' días'),
        htmlBody: '<div style="font-family:Arial;font-size:14px;line-height:1.5">' + lineas.concat([ls.join(' · ')]).join('<br><br>') + '</div>',
        name: 'Corta Producciones'
      });
    });
  }
  });

  try { recordatoriosPlata_(ss); } catch (err) { console.error('cobros: ' + err); } // Plata.js: señas y saldos vencidos o por vencer (a Tano)
  try { recordatoriosPosteos_(ss, mails); } catch (err) { console.error('posteos: ' + err); } // Posteos.js: los de hoy y mañana
  if (hoy.getDay() === 1) { try { resumenStaffMail_(ss); } catch (err) { console.error('resumen staff: ' + err); } }
  if (hoy.getDay() === 1 && sinFecha.length) {
    MailApp.sendEmail({
      to: OWNER,
      subject: '[Corta] Shows sin fecha confirmada (' + sinFecha.length + ')',
      htmlBody: '<div style="font-family:Arial;font-size:14px;line-height:1.5">Estos shows no reciben recordatorios hasta que tengan fecha:<br><br>' + sinFecha.join('<br>') + '<br><br><a href="' + urlBase + '">Abrir la Base</a></div>',
      name: 'Corta Producciones'
    });
  }
}

/** Igual que mailsEquipo_ pero sin depender de la planilla activa (el disparador diario no tiene). */
function mailsEquipoDe_(ss) {
  const eq = ss.getSheetByName('Equipo');
  const m = {};
  eq.getRange(2, 1, eq.getLastRow() - 1, 3).getDisplayValues().forEach(r => { if (r[0] && r[2]) m[r[0].trim().toLowerCase()] = r[2].trim().toLowerCase(); });
  return m;
}

/** Marca Creado / Última modificación. Lo llama alEditarShows. */
function marcarFechas_(sh, filas, c0, c1) {
  const col = colShows_(sh);
  const cCre = col('Creado'), cMod = col('Última modificación');
  if (c0 >= cCre && c1 <= cMod) return; // edición de las propias marcas
  const ahora = new Date();
  filas.forEach(f => {
    if (!sh.getRange(f, col('ID')).getDisplayValue().trim()) return;
    const cc = sh.getRange(f, cCre);
    if (cc.getDisplayValue() === '') cc.setValue(ahora);
    sh.getRange(f, cMod).setValue(ahora);
  });
}
