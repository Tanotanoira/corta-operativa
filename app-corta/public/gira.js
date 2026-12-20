/* Modo gira en Hoy (GiraDia.js en la Base): cada paso del cronograma se tilda a mano (road manager y responsables),
 * el horario se cambia desde Hoy, y a responsables, Tano y la banda les llega aviso de cada paso y cada cambio.
 * Integrantes de banda: entran con su link (solo lectura) y ven lo de su banda. Desde Más → Banda se arman sus links. */
const esBanda = () => !!(S.datos && S.datos.yo.banda);
const pasoK = q => String(q || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
function puedeGira(clave) {
  if (!S.datos || esBanda()) return false;
  if (S.datos.yo.esTano) return true;
  return S.datos.fechas.some(f => (f.gira || f.id) === clave && (f.equipo || f.resp || []).some(n => mismaPersona(n, S.datos.yo.nombre)));
}
function pasoVista(clave, iso, q) {
  const k = pasoK(q); let x = Object.assign({}, (((S.datos.pasos || {})[clave] || {})[iso] || {})[k]);
  S.cola.forEach(o => { if (o.op.tipo === 'paso' && o.op.clave === clave && o.op.fecha === iso && pasoK(o.op.paso) === k) x = { hecho: !!o.op.v, quien: S.datos.yo.nombre, pend: true }; });
  return x;
}

/** Cronograma con tildes (reemplaza al de solo lectura en Hoy). */
function cronoGira(clave, iso, filas, esHoy, titulo) {
  if (!clave) return cronograma(filas, esHoy, titulo);
  const puede = puedeGira(clave), est = filas.map(r => pasoVista(clave, iso, r.q)), n = est.filter(x => x.hecho).length;
  const sig = est.findIndex(x => !x.hecho);
  let h = '<div class="fila" style="justify-content:space-between;margin-bottom:8px"><div class="t1">Cronograma' + (titulo ? ' · ' + esc(titulo) : '') + '</div><span class="t2">' + n + ' de ' + filas.length + ' hechos</span></div><div class="gpasos">';
  filas.forEach((r, i) => {
    const x = est[i], ed = S.ghEd && S.ghEd.clave === clave && S.ghEd.iso === iso && S.ghEd.i === i;
    h += '<div class="gpaso' + (x.hecho ? ' hecho' : '') + (i === sig ? ' sig' : '') + '">' +
      (puede ? '<button class="tic' + (x.hecho ? ' on' : '') + '" data-gp="tic" data-c="' + esc(clave) + '" data-f="' + iso + '" data-i="' + i + '" aria-pressed="' + !!x.hecho + '" aria-label="' + (x.hecho ? 'Desmarcar: ' : 'Hecho: ') + esc(r.q) + '"></button>' : '<span class="tic' + (x.hecho ? ' on' : '') + '" aria-hidden="true"></span>') +
      (ed ? '<span class="gh-ed"><input type="time" id="ghHora" value="' + esc(r.h) + '" aria-label="Nuevo horario de ' + esc(r.q) + '"><button class="btn s pri" data-gp="guardar">Guardar</button><button class="btn s" data-gp="cancelar">✕</button></span>'
        : (puede ? '<button class="gh" data-gp="hora" data-c="' + esc(clave) + '" data-f="' + iso + '" data-i="' + i + '" aria-label="Cambiar el horario de ' + esc(r.q) + '">' + esc(r.h) + '</button>' : '<span class="gh">' + esc(r.h) + '</span>')) +
      '<span class="gq"><b>' + esc(r.q) + (x.pend ? ' <span class="pend">⏳</span>' : '') + '</b>' + (x.hecho && x.quien ? '<span class="t2">' + esc(x.quien + (x.cuando ? ' · ' + x.cuando.slice(11) : '')) + '</span>' : i === sig && esHoy ? '<span class="t2">Lo próximo</span>' : '') + '</span></div>';
  });
  h += '</div>' + (puede ? '<div class="t2" style="margin-top:6px">Tildá cada paso cuando se hace. Tocá la hora para cambiarla: a todos les llega el aviso.</div>' : '');
  return h;
}

function filasDe(clave, iso) { const x = filasDia(clave, iso); return x ? x.filas : []; }

/* ---------- Banda (Más → Banda) ---------- */
function vistaBanda() {
  const arts = [...new Set(S.datos.fechas.filter(f => S.datos.yo.esTano || (f.equipo || f.resp || []).some(n => mismaPersona(n, S.datos.yo.nombre))).map(f => f.artista).filter(Boolean))].sort();
  if (!arts.length) return '<div class="vacio">No tenés artistas a cargo.</div>';
  if (arts.indexOf(S.bdArt) < 0) S.bdArt = arts[0];
  if (!S.bdLista || S.bdLista.art !== S.bdArt) { S.bdLista = { art: S.bdArt, cargando: true }; setTimeout(async () => { try { const r = await api({ op: 'bandaLista', artista: S.bdArt }, 60000); S.bdLista = { art: S.bdArt, nombres: r.ok ? r.nombres : [], msg: r.ok ? '' : r.msg }; } catch (e) { S.bdLista = { art: S.bdArt, nombres: [], msg: 'Hace falta señal.' }; } if (S.vista === 'banda') render(); }, 0); }
  let h = '<div class="chips-cuenta">' + arts.map(a => '<button class="chip' + (a === S.bdArt ? ' on' : '') + '" data-gp="art" data-x="' + esc(a) + '">' + esc(a) + '</button>').join('') + '</div>';
  h += '<div class="card"><div class="t1">Integrantes con la app</div><div class="t2">Ven las fechas, horarios, hoja de ruta y setlist de ' + esc(S.bdArt) + ', y les llegan los avisos de cada paso y cambio. No ven plata, staff ni contactos, y no editan nada.</div>';
  const L = S.bdLista;
  h += L.cargando ? '<div class="t2" style="margin-top:8px">Cargando…</div>' : (L.msg ? '<div class="banner">' + esc(L.msg) + '</div>' : '') + (L.nombres || []).map(n => '<div class="kv"><span>' + esc(n) + '</span><span><button class="btn s" data-gp="link" data-n="' + esc(n) + '">Link nuevo</button> <button class="btn s peligro" data-gp="baja" data-n="' + esc(n) + '">Sacar</button></span></div>').join('');
  h += '<label for="bdNom">Sumar integrante</label><div class="fila" style="gap:8px"><input id="bdNom" placeholder="Nombre y apellido" autocomplete="off"><button class="btn pri" data-gp="sumar">Sumar</button></div>';
  if (S.bdUrl) h += '<div class="card" style="margin-top:10px"><div class="t1">Link de ' + esc(S.bdUrl.nombre) + '</div><div class="t2">Mandáselo por WhatsApp. Funciona como una contraseña: no lo publiques.</div><div class="accesos"><button class="pri" data-copiar="' + esc(S.bdUrl.url) + '">Copiar link</button></div></div>';
  return h + '</div>';
}

async function guardarHora() {
  const e = S.ghEd; if (!e) return;
  const nueva = ($('#ghHora') || {}).value || ''; if (!/^\d{2}:\d{2}$/.test(nueva)) { toast('Poné un horario.'); return; }
  const dia = diasHoja(e.clave).find(x => x.d.fecha === e.iso); if (!dia) { toast('No encuentro la hoja de ese día.'); return; }
  const d = JSON.parse(JSON.stringify(dia.d)), filas = d.bloques.flatMap(b => b.filas).filter(r => r.h), r = filas[e.i]; if (!r) return;
  const vieja = r.h; if (vieja === nueva) { S.ghEd = null; render(); return; }
  r.h = nueva; S.ghEd = null;
  const f = S.datos.fechas.find(x => (x.gira || x.id) === e.clave), donde = f ? [f.artista, f.venue].filter(Boolean).join(' · ') : e.clave;
  await encolar({ uid: uid(), tipo: 'hoja', clave: e.clave, parte: dia.parte, base: dia.rev, datos: d, avisar: r.q + ': ' + vieja + ' → ' + nueva + ' · ' + donde }, 'Horario · ' + r.q + ': ' + vieja + ' → ' + nueva);
  toast('Horario cambiado. Les llega el aviso a todos.');
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-gp]'); if (!t || !S.datos) return;
  const a = t.dataset.gp;
  if (a === 'tic') {
    const c = t.dataset.c, iso = t.dataset.f, r = filasDe(c, iso)[+t.dataset.i]; if (!r) return;
    const x = pasoVista(c, iso, r.q);
    await encolar({ uid: uid(), tipo: 'paso', clave: c, fecha: iso, paso: r.q, hora: r.h, v: !x.hecho }, (x.hecho ? 'Sin hacer · ' : 'Hecho · ') + r.q);
    return;
  }
  if (a === 'hora') { S.ghEd = { clave: t.dataset.c, iso: t.dataset.f, i: +t.dataset.i }; render(); const i = $('#ghHora'); if (i) i.focus(); return; }
  if (a === 'cancelar') { S.ghEd = null; render(); return; }
  if (a === 'guardar') { await guardarHora(); return; }
  if (a === 'art') { S.bdArt = t.dataset.x; S.bdUrl = null; render(); return; }
  if (a === 'sumar' || a === 'link' || a === 'baja') {
    if (!navigator.onLine) { toast('Hace falta señal.'); return; }
    const nombre = a === 'sumar' ? (($('#bdNom') || {}).value || '').trim() : t.dataset.n;
    if (!nombre) { marcarFalta(['#bdNom'], 'Poné el nombre.'); return; }
    if (a === 'baja' && !confirm('¿Sacar a ' + nombre + '? Su link deja de andar.')) return;
    try {
      const r = await api(a === 'baja' ? { op: 'bandaBaja', artista: S.bdArt, nombre: nombre } : { op: 'bandaLink', artista: S.bdArt, nombre: nombre, renovar: a === 'link' }, 60000);
      if (!r.ok) { toast(r.msg || 'No se pudo.'); return; }
      if (a !== 'baja') S.bdUrl = { nombre: nombre, url: r.url }; else S.bdUrl = null;
      S.bdLista = null; toast(a === 'baja' ? nombre + ' ya no tiene acceso.' : 'Link listo para ' + nombre + '.');
    } catch (e) { toast('No se pudo: ' + (e.message || e)); }
    render();
  }
});
