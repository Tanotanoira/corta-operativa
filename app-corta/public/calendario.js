/* Corta · "Sumar a mi calendario" (Más → Calendario).
 * - Link personal de solo lectura (/cal/<clave>.ics) con los shows y fechas de gira que la persona ve en la app.
 * - Botones para Google Calendar y para iPhone/Mac/Outlook (webcal), copiar, sumar mis posteos y renovar.
 * - El link se pide una vez a la Base y queda guardado en el dispositivo (se ve sin señal).
 */
function calSus() { try { return JSON.parse(localStorage.getItem('calSus') || 'null'); } catch (e) { return null; } }
function calSusGuardar(x) { try { localStorage.setItem('calSus', JSON.stringify(x)); } catch (e) {} }
function calUrl(x) { return x.url + (x.posteos ? '?posteos=1' : ''); }

async function calPedir(renovar) {
  if (!navigator.onLine) { toast('Para ' + (renovar ? 'renovar' : 'crear') + ' el link hace falta señal.'); return; }
  S.calCargando = true; render();
  try {
    const r = await api({ op: 'calLink', renovar: !!renovar }, 60000);
    if (r.ok) { const ya = calSus() || {}; calSusGuardar({ url: r.url, mail: r.mail, invitado: r.invitado, posteos: !!ya.posteos, de: S.datos.yo.nombre }); if (renovar) toast('Link renovado. El viejo dejó de andar: volvé a sumarlo en tu calendario.'); }
    else toast(r.msg || 'No se pudo crear el link.');
  } catch (e) { toast('No se pudo crear el link: probá de nuevo con señal.'); }
  S.calCargando = false; render();
}

function vistaCalendarioSus() {
  let x = calSus(); if (x && x.de !== S.datos.yo.nombre) x = null; // otro usuario en este dispositivo
  let h = '<div class="card"><div class="t1">Tus fechas en tu calendario</div><div class="t2" style="margin-top:6px">Los shows y fechas de gira que ves en la app, en el calendario del celu o de la compu. Se actualiza solo (Google tarda unas horas; el iPhone, alrededor de una).</div>';
  if (!x) return h + '<button class="btn p" data-cs="crear"' + (S.calCargando ? ' disabled' : '') + ' style="margin-top:12px">' + (S.calCargando ? 'Creando el link…' : 'Crear mi link de calendario') + '</button></div>';
  const u = calUrl(x), web = u.replace(/^https:/, 'webcal:');
  h += '<div class="accesos col">' +
    '<a class="btn p" href="https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(web) + '" target="_blank" rel="noopener">Agregar a Google Calendar</a>' +
    '<a class="btn" href="' + esc(web) + '">Agregar al iPhone, Mac u Outlook</a>' +
    '<button class="btn" data-cs="copiar">Copiar link</button></div>' +
    '<label class="tilde" for="csPost"><input type="checkbox" id="csPost"' + (x.posteos ? ' checked' : '') + '><span>Sumar ' + (S.datos.yo.esTano ? 'los posteos programados' : 'los posteos que tengo que publicar') + '</span></label>' +
    '<div class="t2" style="margin-top:4px">Si lo cambiás, volvé a agregar el calendario.</div></div>';
  h += '<h2 class="sec">Invitaciones por mail</h2><div class="card"><div class="t2">' + (x.invitado
    ? 'Además, los shows donde sos Responsable, 2° o road manager te llegan como invitación a <b style="color:var(--tx)">' + esc(x.mail) + '</b> desde el calendario "Fechas Corta". No hace falta hacer nada.'
    : 'Tu mail no está en la pestaña Equipo de la Base: pedile a Tano que lo cargue para recibir las invitaciones de los shows a tu cargo.') + '</div></div>';
  h += '<h2 class="sec">Seguridad</h2><div class="card"><div class="t2">El link solo deja ver fechas, no cambia nada. Si lo compartiste por error, renovalo: el viejo deja de andar.</div><button class="btn peligro" data-cs="renovar" style="margin-top:10px"' + (S.calCargando ? ' disabled' : '') + '>Renovar link</button></div>';
  return h;
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-cs]'); if (!t || !S.datos) return;
  const a = t.dataset.cs;
  if (a === 'crear') { calPedir(false); return; }
  if (a === 'renovar') { if (confirm('¿Renovar el link? El que sumaste a tu calendario deja de actualizarse y vas a tener que agregarlo de nuevo.')) calPedir(true); return; }
  if (a === 'copiar') { const u = calUrl(calSus()); try { await navigator.clipboard.writeText(u); toast('Link copiado.'); } catch (e) { prompt('Copiá el link:', u); } }
});
document.addEventListener('change', e => { if (e.target.id === 'csPost') { const x = calSus(); if (x) { x.posteos = e.target.checked; calSusGuardar(x); render(); } } });
