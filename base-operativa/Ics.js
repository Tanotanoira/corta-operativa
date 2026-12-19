/** Calendario personal para suscribirse (iPhone, Google, Outlook): https://app.cortaproducciones.ar/cal/<clave>.ics
 *  - Complementa el calendario "Fechas Corta" (Calendario.js), que ya invita por mail a Responsable, 2° y road manager.
 *    Este link lo puede sumar cualquiera del equipo, en cualquier calendario, aunque no tenga Gmail.
 *  - Muestra los shows y fechas de gira que la persona ve en la app (Tano: todos), sin cancelados ni terminados,
 *    y opcionalmente sus posteos (?posteos=1). Solo lectura.
 *  - La clave es aparte del link de la app (no da acceso a nada más) y se puede renovar desde la app.
 *  - El Worker de Cloudflare (app-corta/worker.js) la sirve desde el dominio de la app con caché de 30 minutos.
 */
const ICS = { pre: 'ics_', porMail: 'icsDe_', meses: 14, diasAtras: 30 };

/** op 'calLink' desde la app: devuelve (o renueva) la clave del calendario de la persona. */
function calLinkApp_(yo, renovar) {
  const pr = propsP_(), k = ICS.porMail + yo.mail;
  let t = pr.getProperty(k);
  if (t && renovar) { pr.deleteProperty(ICS.pre + t); t = ''; }
  if (!t) {
    t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 32);
    pr.setProperty(ICS.pre + t, JSON.stringify({ nombre: yo.nombre, mail: yo.mail }));
    pr.setProperty(k, t);
  }
  const eq = equipo_(base_()).some(p => p.mail === String(yo.mail || '').toLowerCase());
  return { ok: true, url: APP.url + 'cal/' + t + '.ics', mail: yo.mail || '', invitado: eq || esOwner_(yo.mail) };
}

const icsTxt_ = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Líneas largas se cortan (RFC 5545 pide 75 bytes; con tildes queda algo más, y los calendarios lo aceptan). */
const icsLinea_ = l => { const out = []; let s = l; while (s.length > 70) { out.push(s.slice(0, 70)); s = ' ' + s.slice(70); } out.push(s); return out.join('\r\n'); };
const icsDia_ = d => Utilities.formatDate(d, APP.tz, 'yyyyMMdd');

/** Texto del .ics para la clave; null si la clave no existe. */
function icsCalendario_(clave, conPosteos) {
  if (!/^[a-f0-9]{24,}$/i.test(String(clave || ''))) return null;
  const v = propsP_().getProperty(ICS.pre + clave); if (!v) return null;
  const p = JSON.parse(v), yo = { nombre: p.nombre, mail: p.mail, esTano: esOwner_(p.mail) }, nom = yo.nombre.toLowerCase();
  const ss = base_(), hoy = new Date(), desde = new Date(hoy.getTime() - ICS.diasAtras * 86400000), hasta = new Date(hoy.getTime() + ICS.meses * 31 * 86400000);
  const ahora = Utilities.formatDate(hoy, 'UTC', "yyyyMMdd'T'HHmmss'Z'");
  const ev = [];
  const leer = (d, esGira) => {
    if (!d) return;
    d.vals.forEach((_, i) => {
      const id = idFila_(d, i); if (!id) return; // fila de la gira (no es una fecha)
      if (!yo.esTano && asignados_(d, i).indexOf(nom) < 0) return;
      const g = nm => { const c = d.enc.indexOf(nm); return c < 0 ? '' : String(d.disp[i][c] || '').trim(); };
      const f = d.vals[i][d.enc.indexOf('Fecha')], est = g('Estado');
      if (!(f instanceof Date) || f < desde || f > hasta || est === 'Cancelado' || STF.cerrados.indexOf(est) >= 0) return;
      const fin = new Date(f.getFullYear(), f.getMonth(), f.getDate() + 1);
      const lugar = [g('Evento / Venue'), g('Ciudad')].filter(x => x && x !== 'A confirmar').join(', ');
      const desc = ['Estado: ' + (est || '-'), 'Responsable: ' + (g('Responsable') || '[sin asignar]') + (g('2° responsable') ? ' · 2°: ' + g('2° responsable') : ''),
        g('Falta') ? 'Falta: ' + g('Falta') : '', esGira ? 'Gira ' + giraFila_(d, i) : '', 'En la app: ' + APP.url].filter(Boolean).join('\n');
      ev.push(['BEGIN:VEVENT', 'UID:' + id + '@cortaproducciones.ar', 'DTSTAMP:' + ahora, 'DTSTART;VALUE=DATE:' + icsDia_(f), 'DTEND;VALUE=DATE:' + icsDia_(fin),
        'SUMMARY:' + icsTxt_((g('Artista') || 'Sin artista') + ' · ' + (g('Evento / Venue') || 'Lugar [A COMPLETAR]')), lugar ? 'LOCATION:' + icsTxt_(lugar) : '',
        'DESCRIPTION:' + icsTxt_(desc), 'STATUS:' + (/confirm/i.test(est) && !/a confirmar/i.test(est) ? 'CONFIRMED' : 'TENTATIVE'), 'TRANSP:TRANSPARENT', 'END:VEVENT'].filter(Boolean));
    });
  };
  leer(datosBase_(), false);
  leer(datosHoja_(ss, GIRA.hoja), true);
  if (conPosteos) {
    leerPosteos_(ss).filter(x => x.estado === 'Programado' && x.fecha && (yo.esTano || (x.resp || '').toLowerCase() === nom)).forEach(x => {
      const [a, m, dd] = x.fecha.split('-').map(Number), hm = /^(\d{1,2}):(\d{2})/.exec(x.hora || '');
      const ini = hm ? Utilities.formatDate(new Date(a, m - 1, dd, +hm[1], +hm[2]), 'UTC', "yyyyMMdd'T'HHmmss'Z'") : '';
      const fin = hm ? Utilities.formatDate(new Date(a, m - 1, dd, +hm[1], +hm[2] + 15), 'UTC', "yyyyMMdd'T'HHmmss'Z'") : '';
      ev.push(['BEGIN:VEVENT', 'UID:' + x.id + '-posteo@cortaproducciones.ar', 'DTSTAMP:' + ahora,
        ini ? 'DTSTART:' + ini : 'DTSTART;VALUE=DATE:' + x.fecha.replace(/-/g, ''), ini ? 'DTEND:' + fin : 'DTEND;VALUE=DATE:' + icsDia_(new Date(a, m - 1, dd + 1)),
        'SUMMARY:' + icsTxt_('Postear · ' + (x.cuenta || 'Sin cuenta') + ' · ' + x.formato),
        'DESCRIPTION:' + icsTxt_((x.copy || '').slice(0, 400) + '\n\nEn la app (Posteos): ' + APP.url), 'END:VEVENT']);
    });
  }
  const cab = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Corta Producciones//App//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Corta · ' + icsTxt_(yo.nombre), 'X-WR-TIMEZONE:' + APP.tz, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  return cab.concat(...ev, ['END:VCALENDAR']).map(icsLinea_).join('\r\n') + '\r\n';
}
