/* "Pago a todos" (PagoTodos.js en la Base): checklist por show de a quién ya se le pagó (staff que fue, banda, Tano y el Reparto).
 * Se abre tocando "Pago a todos" en Contabilidad, Finalizados o la liquidación. Los tildes andan sin señal (van a la cola);
 * la lista de personas se baja con señal y queda guardada. Cuando se tilda a la última persona, el show pasa solo a Pagado.
 * Tano también lo puede marcar completado (o volver a pendiente) a mano. */
const botonPT = (id, txt) => '<button class="chip pt" data-pt="abrir" data-x="' + esc(id) + '">' + esc(txt || 'Pago a todos') + ' ›</button>';

function ptVista(id) {
  const base = ((S.pagos || {})[id]) ? JSON.parse(JSON.stringify(S.pagos[id])) : null; if (!base) return null;
  S.cola.forEach(o => {
    if (o.op.tipo !== 'pago' || o.op.show !== id) return;
    if (o.op.estado) { base.estado = o.op.estado; base.pend = true; return; }
    const p = base.personas.find(x => x.nombre.toLowerCase() === o.op.persona.toLowerCase());
    if (p) { p.pagado = !!o.op.v; p.pend = true; }
  });
  base.n = base.personas.filter(p => p.pagado).length; base.de = base.personas.length;
  if (base.de && base.n === base.de && base.estado !== 'Pagado' && base.personas.some(p => p.pend)) { base.estado = 'Pagado'; base.pend = true; } // así lo va a dejar la Base
  return base;
}

async function cargarPT(id) {
  S.pagos = S.pagos || (await DB.get('pagos')) || {};
  if (!navigator.onLine) { render(); return; }
  S.ptCargando = id; render();
  try { const r = await api({ op: 'pagoTodos', show: id }, 90000); if (r.ok) { S.pagos[id] = r; await DB.set('pagos', S.pagos); } else S.ptMsg = r.msg || 'No se pudo bajar la lista.'; }
  catch (e) { S.ptMsg = 'No se pudo bajar la lista: ' + (e.message || e); }
  S.ptCargando = ''; if (S.vista === 'pagos') render();
}

function vistaPT() {
  const id = S.ptId, v = ptVista(id), i = typeof liqInfo === 'function' ? liqInfo(id) : { venue: id, artista: '' };
  let h = '<button class="volver" data-pt="volver">‹ Volver</button><div class="cab">' + avatar(i.artista || '?', 48) + '<div><h2>Pago a todos</h2><div class="t2">' + esc([i.venue, i.artista, id].filter(Boolean).join(' · ')) + '</div></div></div>';
  if (!v) return h + (S.ptCargando ? '<div class="vacio">Bajando la lista…</div>' : '<div class="banner">' + esc(S.ptMsg || 'Para ver la lista la primera vez hace falta señal.') + '</div>');
  const listo = v.estado === 'Pagado';
  h += '<div class="resu"><div><span>Pagados</span><b class="' + (v.n < v.de ? 'warn' : '') + '">' + v.n + ' de ' + v.de + '</b></div><div><span>Estado de pago</span><b class="' + (listo ? '' : 'warn') + '">' + esc(v.estado || 'Pendiente') + (v.pend ? ' ⏳' : '') + '</b></div></div>';
  h += '<div class="card">' + v.personas.map(p => '<div class="fila-liq' + (p.pagado ? ' hecha' : '') + '"><button class="tic' + (p.pagado ? ' on' : '') + '" data-pt="tic" data-n="' + esc(p.nombre) + '" aria-pressed="' + p.pagado + '" aria-label="Pagado: ' + esc(p.nombre) + '"></button>' +
    '<span class="cu"><b>' + esc(p.nombre) + (p.pend ? ' <span class="pend">⏳</span>' : '') + '</b><span>' + esc([p.rol, p.pagado && p.quien ? 'tildó ' + p.quien : ''].filter(Boolean).join(' · ')) + '</span></span></div>').join('') + '</div>';
  h += '<div class="accesos">' + (v.esTano || S.datos.yo.esTano ? (listo ? '<button data-pt="estado" data-v="Pendiente">Volver a pendiente</button>' : '<button class="pri" data-pt="estado" data-v="Pagado">Marcar completado</button>') : '') +
    '<button data-pt="todos"' + (v.n === v.de ? ' disabled' : '') + '>Tildar a todos</button><button data-pt="recargar"' + (S.ptCargando ? ' disabled' : '') + '>' + (S.ptCargando ? 'Actualizando…' : 'Actualizar lista') + '</button></div>';
  h += '<div class="t2" style="margin:8px 4px">Sale del staff que fue (con la banda fija), el Reparto de la liquidación y vos. Cuando están todos tildados, el show queda en Pagado solo (pasa a terminados, como cuando lo marcabas en la Base).</div>';
  return h;
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-pt]'); if (!t || !S.datos) return;
  ev.stopPropagation(); ev.preventDefault();
  const a = t.dataset.pt;
  if (a === 'abrir') { S.ptVolver = S.vista; S.ptId = t.dataset.x; S.ptMsg = ''; S.vista = 'pagos'; history.pushState({ pt: 1 }, ''); render(); window.scrollTo(0, 0); await cargarPT(S.ptId); return; }
  if (a === 'volver') { history.back(); return; }
  if (a === 'recargar') { await cargarPT(S.ptId); return; }
  const id = S.ptId, v = ptVista(id); if (!v) return;
  if (a === 'tic') { const p = v.personas.find(x => x.nombre === t.dataset.n); if (!p) return; await encolar({ uid: uid(), tipo: 'pago', show: id, persona: p.nombre, v: !p.pagado }, id + ' · ' + p.nombre + ': ' + (p.pagado ? 'sin pagar' : 'pagado')); return; }
  if (a === 'todos') { for (const p of v.personas.filter(x => !x.pagado)) await encolar({ uid: uid(), tipo: 'pago', show: id, persona: p.nombre, v: true }, id + ' · ' + p.nombre + ': pagado'); toast('Todos tildados.'); return; }
  if (a === 'estado') { const antes = v.estado; await encolar({ uid: uid(), tipo: 'pago', show: id, estado: t.dataset.v }, id + ' · Estado de pago: ' + t.dataset.v);
    toast(t.dataset.v === 'Pagado' ? 'Marcado como pagado a todos.' : 'Volvió a pendiente.', () => encolar({ uid: uid(), tipo: 'pago', show: id, estado: antes || 'Pendiente' }, id + ' · Estado de pago: ' + (antes || 'Pendiente'))); }
}, true);
window.addEventListener('popstate', () => { if (S.vista === 'pagos') { S.vista = S.ptVolver || 'conta'; render(); } });
