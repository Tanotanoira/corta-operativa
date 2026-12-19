/** Carga única de las fechas 2027 de La Grecia (repaso del calendario del 18/12/2026).
 *  Menú: Corta → Cargar fechas 2027 de La Grecia (una vez). Se puede correr de nuevo: no duplica (marca cada fecha cargada).
 */
const CARGA27 = [
  { k: 'funes',    gira: 'G02', fecha: [2027, 2, 6],  venue: 'Funes', ciudad: 'Funes (Rosario)', formato: '', estado: 'A confirmar', notas: 'TBC en el calendario (nacho MA).' },
  { k: 'mardelpop', nueva: 'Festi Mar del Pop', fecha: [2027, 2, 12], venue: 'Festi Mar del Pop', ciudad: 'Mar del Plata', formato: 'Festival', estado: 'Confirmado', notas: '' },
  { k: 'sur',      nueva: 'Fechas Sur', fecha: [2027, 2, 25], venue: 'Fechas Sur', ciudad: 'A confirmar', formato: '', estado: 'A confirmar', notas: 'TBC: del 25/2 al 1/3 según el calendario. Fechas y ciudades a definir.' },
  { k: 'fimm',     nueva: 'FIMM México', fecha: [2027, 3, 9], venue: 'FIMM (Mercado México)', ciudad: 'México', formato: '', estado: 'A confirmar', notas: 'TBC: del 9 al 14/3 según el calendario.' },
  { k: 'baradero', show: true, fecha: [2027, 3, 27], venue: 'Rock en Baradero', ciudad: 'Baradero', formato: 'Festival', estado: 'Confirmado', notas: 'Ida y vuelta en auto en el día.' },
  { k: 'vuela',    nueva: 'Festival Vuela', fecha: [2027, 4, 3], venue: 'Festival Vuela', ciudad: 'Santa Fe', formato: '', estado: 'A confirmar', notas: 'TBC en el calendario (nacho MA).' },
  { k: 'quilmes',  show: true, fecha: [2027, 4, 16], venue: 'Quilmes Rock', ciudad: 'A confirmar', formato: 'Festival', estado: 'Confirmado', notas: '' },
  { k: 'bime',     nueva: 'BIME Bogotá', fecha: [2027, 5, 4], venue: 'BIME', ciudad: 'Bogotá (Colombia)', formato: '', estado: 'A confirmar', notas: 'TBC: del 4 al 7/5 según el calendario.' },
  { k: 'chori',    show: true, fecha: [2027, 5, 8], venue: 'Chori ride', ciudad: 'A confirmar', formato: '', estado: 'A confirmar', notas: 'TBC en el calendario.' }
];

function cargarFechas2027() {
  const ui = SpreadsheetApp.getUi();
  if (!esOwner_(Session.getEffectiveUser().getEmail())) { ui.alert('Esto lo hace solo Tano.'); return; }
  const lock = lockEspera_(SpreadsheetApp.getActive()); if (!lock) return;
  const hechas = [];
  try {
    const ss = base_(), pr = propsP_(), quien = tanoP_(ss), art = 'La Grecia';
    const g = ss.getSheetByName(GIRA.hoja), bs = ss.getSheetByName('Shows');
    const fd = a => new Date(a[0], a[1] - 1, a[2]);
    CARGA27.forEach(x => {
      if (pr.getProperty('c27_' + x.k)) return;
      if (x.show) {
        const s = nuevoShow_(quien); SpreadsheetApp.flush();
        const enc = encab_(bs), c = nm => enc.indexOf(nm) + 1, set = (nm, v) => { if (c(nm)) bs.getRange(s.fila, c(nm)).setValue(v); };
        set('Fecha', fd(x.fecha)); set('Artista', art); set('Evento / Venue', x.venue); set('Ciudad', x.ciudad);
        set('Formato', x.formato); set('Tipo', 'Management'); set('Estado', x.estado); set('Notas', x.notas || 'Cargado desde el calendario de La Grecia.');
        SpreadsheetApp.flush();
        try { crearArchivosFila_(bs, s.fila, true); } catch (e) { console.error(x.k + ': ' + e); }
        try { sincronizarFila_(bs, s.fila); } catch (e) {}
        hechas.push(s.id + ' ' + x.venue);
      } else {
        let gid = x.gira, id;
        if (!gid) { gid = nuevaGira_(g, quien); id = bloquesSh_(g)[gid].shows.map(f => g.getRange(f, encab_(g).indexOf('ID') + 1).getDisplayValue())[0]; }
        else id = agregarShowGira_(g, gid, quien);
        SpreadsheetApp.flush();
        const enc = encab_(g), c = nm => enc.indexOf(nm) + 1, b = bloquesSh_(g)[gid];
        if (x.nueva) {
          g.getRange(b.header, c('Artista')).setValue(art);
          g.getRange(b.header, c('Evento / Venue')).setValue(x.nueva);
          g.getRange(b.header, c('Estado')).setValue(x.estado);
          g.getRange(b.header, c('Notas')).setValue('Cargada desde el calendario de La Grecia.');
        }
        const fila = b.shows.find(f => g.getRange(f, c('ID')).getDisplayValue().trim() === id);
        const set = (nm, v) => { if (c(nm)) g.getRange(fila, c(nm)).setValue(v); };
        set('Fecha', fd(x.fecha)); set('Evento / Venue', x.venue); set('Ciudad', x.ciudad); set('Formato', x.formato); set('Estado', x.estado);
        set('Notas', x.notas || 'Cargado desde el calendario de La Grecia.');
        g.getRange(fila, c('Fecha')).setNumberFormat('ddd dd/mm');
        SpreadsheetApp.flush();
        try { asegurarArchivosGira_(g, gid); } catch (e) { console.error(x.k + ': ' + e); }
        hechas.push(gid + ' · ' + id + ' ' + x.venue);
      }
      pr.setProperty('c27_' + x.k, '1');
      SpreadsheetApp.flush();
    });
  } finally { lock.releaseLock(); }
  ui.alert('Fechas 2027 de La Grecia', (hechas.length ? 'Cargadas:\n' + hechas.join('\n') : 'Ya estaban todas cargadas.') +
    '\n\nLas planillas del equipo se actualizan en la próxima sincronización (o con "sincronizar ahora").', ui.ButtonSet.OK);
}
