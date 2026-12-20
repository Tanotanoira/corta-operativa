/* Ficha de un freelancer (B8): historial de shows (de la Base, con señal) y notas internas (solo Tano y responsables).
 * Se abre desde Buscar (Staff). Choques: al asignar a alguien que ese día ya está en otro show, avisa antes de guardar. */
const puedeFicha = () => !!S.datos && (S.datos.yo.esTano || S.datos.fechas.some(f => (f.resp || []).some(r => mismaPersona(r, S.datos.yo.nombre))));

/** Otros shows del mismo día donde ya está esa persona (sin contar "No" / "No va"). */
function choquesDe(f, nombre) {
  if (!f || !f.fecha || !nombre) return [];
  return S.datos.fechas.filter(g => g.id !== f.id && g.fecha === f.fecha && staffVista(g).some(x => x.nombre && mismaPersona(x.nombre, nombre) && x.conf !== 'No' && x.conf !== 'No va'));
}

async function abrirFicha(nombre) {
  S.ficha = { nombre: nombre, cargando: true }; S.vistaAntes = S.vista; S.vista = 'ficha'; history.pushState({ ficha: 1 }, ''); render(); window.scrollTo(0, 0);
  if (!navigator.onLine) { S.ficha = { nombre: nombre, msg: 'El historial se baja de la Base: hace falta señal.' }; render(); return; }
  try { const r = await api({ op: 'historial', nombre: nombre }, 90000); S.ficha = r.ok ? Object.assign({ nombre: nombre }, r) : { nombre: nombre, msg: r.msg || 'No se pudo bajar el historial.' }; }
  catch (e) { S.ficha = { nombre: nombre, msg: 'No se pudo bajar el historial: ' + (e.message || e) }; }
  if (S.vista === 'ficha') render();
}

function vistaFicha() {
  const x = S.ficha || {}, dir = (S.datos.staffDir || []).find(y => mismaPersona(y.n, x.nombre || '')) || {};
  let h = '<button class="volver" data-fi="volver">‹ Volver</button><div class="cab">' + avatar(x.nombre || '?', 54) + '<div><h2>' + esc(x.nombre || '') + '</h2><div class="t2">' + esc([dir.r, dir.t].filter(Boolean).join(' · ') || 'Freelancer') + '</div></div></div>';
  if (x.cargando) return h + '<div class="vacio">Bajando el historial…</div>';
  if (x.msg) return h + '<div class="banner">' + esc(x.msg) + '</div>';
  const pas = x.shows.filter(s => s.fecha && s.fecha < hoyISO()), vie = x.shows.filter(s => !s.fecha || s.fecha >= hoyISO());
  const cuenta = (xs, c) => xs.filter(s => s.conf === c).length;
  h += '<div class="card">' + kv('Shows', x.shows.length + (pas.length ? ' (' + pas.length + ' ya hechos)' : '')) + kv('Dijo que no', String(cuenta(x.shows, 'No'))) + kv('Sin confirmar en shows pasados', String(cuenta(pas, 'Pendiente'))) + '</div>';
  h += '<h2 class="sec">Notas internas</h2><div class="card"><textarea id="fiNotas" rows="4" placeholder="Solo las ven Tano y los responsables. Ej.: faltó al show del 12/10, muy puntual, tiene consola propia…">' + esc(x.notas || '') + '</textarea>' +
    (x.notasQuien ? '<div class="t2">Última nota: ' + esc(x.notasQuien) + '</div>' : '') + '<div class="accesos"><button class="pri" data-fi="nota">Guardar notas</button></div></div>';
  const fila = s => '<button class="stf" data-show="' + esc(s.id) + '"><span class="cu2"><b>' + esc((s.venue || s.id) + ' · ' + s.puesto) + '</b><span class="t2">' + esc([s.artista, s.fecha ? fechaCorta({ fecha: s.fecha }) : 'a confirmar', s.id].join(' · ')) + '</span></span>' +
    '<span class="chip ' + (s.conf === 'Sí' ? 'ok' : s.conf === 'No' ? 'bad' : 'warn') + '">' + esc(s.conf === 'Sí' ? 'Confirmó' : s.conf === 'No' ? 'Dijo que no' : s.conf) + '</span></button>';
  if (vie.length) h += '<h2 class="sec">Próximos</h2><div class="card res-busq">' + vie.map(fila).join('') + '</div>';
  h += '<h2 class="sec">Historial</h2><div class="card res-busq">' + (pas.length ? pas.map(fila).join('') : '<div class="t2">Todavía no trabajó en shows pasados.</div>') + '</div>';
  return h;
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-ficha],[data-fi]'); if (!t || !S.datos) return;
  if (t.dataset.ficha) { ev.preventDefault(); ev.stopPropagation(); await abrirFicha(t.dataset.ficha); return; }
  if (t.dataset.fi === 'volver') { history.back(); return; }
  if (t.dataset.fi === 'nota') {
    const notas = ($('#fiNotas') || {}).value || '';
    if (!navigator.onLine) { toast('Las notas se guardan con señal.'); return; }
    t.disabled = true;
    try { const r = await api({ op: 'staffNota', nombre: S.ficha.nombre, notas: notas }, 60000); if (r.ok) { S.ficha.notas = notas; S.ficha.notasQuien = S.datos.yo.nombre; toast('Notas guardadas.'); } else toast(r.msg || 'No se pudo guardar.'); }
    catch (e) { toast('No se pudo guardar: ' + (e.message || e)); }
    render();
  }
}, true);
