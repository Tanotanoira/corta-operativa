/** Shows en Google Calendar (calendario "Fechas Corta").
 *  - Un evento de día completo por show con fecha real (no se cargan los "A confirmar" ni los Cancelados).
 *  - Shows de Tano (Responsable o 2°): naranja. El resto: gris.
 *  - Responsable y 2° responsable del equipo quedan como invitadas: les aparece en su calendario.
 */
const CAL_ID = 'f69a6d73d4aef91308db9abf7b95cac0cf21a985bfaff5947b9d524a291ea095@group.calendar.google.com';

function calendarioShow_(d, i, eq, tanoNom) {
  const id = idFila_(d, i); if (!id) return;
  const g = nm => d.vals[i][d.enc.indexOf(nm)];
  const gd = nm => String(d.disp[i][d.enc.indexOf(nm)] || '').trim();
  const props = propsP_(), clave = 'cal_' + id;
  const cal = CalendarApp.getCalendarById(CAL_ID); if (!cal) return;
  let ev = null;
  const evId = props.getProperty(clave);
  if (evId) { try { ev = cal.getEventById(evId); } catch (e) { ev = null; } }

  const fecha = g('Fecha');
  if (!(fecha instanceof Date) || gd('Estado') === 'Cancelado') {
    if (ev) { try { ev.deleteEvent(); } catch (e) {} }
    props.deleteProperty(clave);
    return;
  }

  const asig = asignados_(d, i);
  const deTano = asig.indexOf(tanoNom) >= 0;
  const invitadas = eq.filter(p => asig.indexOf(p.nombre.toLowerCase()) >= 0).map(p => p.mail);
  const titulo = id + ' · ' + (gd('Artista') || 'A confirmar') + ' – ' + (gd('Evento / Venue') || 'A confirmar');
  const lugar = [gd('Evento / Venue'), gd('Ciudad')].filter(x => x && x !== 'A confirmar').join(', ');
  const lineas = [
    'Estado: ' + (gd('Estado') || '-'),
    'Responsable: ' + (gd('Responsable') || '[sin asignar]') + (gd('2° responsable') ? ' · 2°: ' + gd('2° responsable') : ''),
    'Falta: ' + (gd('Falta') || 'nada')
  ];
  if (d.urls[i]['Hoja de ruta']) lineas.push('Hoja de ruta: ' + d.urls[i]['Hoja de ruta']);
  if (d.urls[i]['Staff y seguro']) lineas.push('Staff y seguro: ' + d.urls[i]['Staff y seguro']);
  const desc = lineas.join('\n');
  const dia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());

  if (!ev) {
    ev = cal.createAllDayEvent(titulo, dia, { description: desc, location: lugar, guests: invitadas.join(','), sendInvites: true });
    props.setProperty(clave, ev.getId());
  } else {
    if (ev.getTitle() !== titulo) ev.setTitle(titulo);
    const ini = ev.getAllDayStartDate();
    if (!ini || ini.getTime() !== dia.getTime()) ev.setAllDayDate(dia);
    if (ev.getDescription() !== desc) ev.setDescription(desc);
    if (ev.getLocation() !== lugar) ev.setLocation(lugar);
    const hoy = ev.getGuestList().map(x => x.getEmail().toLowerCase());
    hoy.filter(m => invitadas.indexOf(m) < 0 && m !== OWNER).forEach(m => { try { ev.removeGuest(m); } catch (e) {} });
    invitadas.filter(m => hoy.indexOf(m) < 0).forEach(m => { try { ev.addGuest(m); } catch (e) {} });
  }
  const color = deTano ? CalendarApp.EventColor.ORANGE : CalendarApp.EventColor.GRAY;
  if (ev.getColor() !== color) ev.setColor(color);
}

function calendarioFilas_(d, idx, eq, tanoNom) {
  idx.forEach(i => { try { calendarioShow_(d, i, eq, tanoNom); } catch (err) { console.error(err); } });
}

/** Para correr desde el editor: autoriza Calendar y sincroniza todos los shows, mostrando errores. */
function activarCalendario() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const d = datosBase_(), pers = personas_(d.ss), eq = equipo_(d.ss), tn = tanoNom_(pers);
  const errores = [];
  d.vals.forEach((_, i) => { try { calendarioShow_(d, i, eq, tn); } catch (err) { errores.push(idFila_(d, i) + ': ' + err.message); } });
  console.log(errores.length ? 'Errores:\n' + errores.join('\n') : 'Calendario sincronizado sin errores.');
}
