/* Corta · buscar en todo: fechas, giras, staff, contactos, lugares y posteos. Busca en lo guardado en el teléfono (anda sin señal).
 * Se abre con la lupa del header; en PC también con la tecla "/". */
function resultadosBusqueda(q) {
  q = norm(q).trim(); if (q.length < 2) return [];
  const d = S.datos, out = [], en = (...xs) => norm(xs.join(' ')).indexOf(q) >= 0;
  d.fechas.forEach(f => { if (en(f.venue, f.ciudad, f.artista, f.id, f.formato)) out.push({ g: 'Fechas', t: (f.venue || '[A COMPLETAR]'), s: [f.artista, f.ciudad, fechaCorta(f), f.id].filter(Boolean).join(' · '), a: 'data-show="' + esc(f.id) + '"' }); });
  Object.values(d.giras || {}).forEach(g => { if (en(g.nombre, g.artista, g.gid)) out.push({ g: 'Giras', t: g.nombre || g.gid, s: g.artista + ' · ' + d.fechas.filter(f => f.gira === g.gid).length + ' fechas', a: 'data-bq="gira" data-x="' + esc(g.gid) + '"' }); });
  const vistos = new Set();
  d.fechas.forEach(f => (f.staff || []).forEach(x => { const k = 'p' + norm(x.nombre); if (x.nombre && !vistos.has(k) && en(x.nombre, x.puesto)) { vistos.add(k); out.push({ g: 'Staff', t: x.nombre, s: x.puesto + (x.tel ? ' · ' + x.tel : ''), a: puedeFicha() ? 'data-ficha="' + esc(x.nombre) + '"' : 'data-show="' + esc(f.id) + '" data-tab-ir="staff"' }); } }));
  (d.staffDir || []).forEach(x => { const k = 'p' + norm(x.n); if (!vistos.has(k) && en(x.n, x.r)) { vistos.add(k); out.push({ g: 'Staff', t: x.n, s: (x.r || 'Base de staff') + (x.t ? ' · ' + x.t : ''), a: puedeFicha() ? 'data-ficha="' + esc(x.n) + '"' : x.t ? 'href="tel:' + esc(x.t) + '"' : '' }); } });
  d.fechas.forEach(f => (f.contactos || []).forEach(c => { const k = 'c' + norm(c.nombre) + f.id; if (c.nombre && !vistos.has(k) && en(c.nombre, c.rol, c.tel, c.mail)) { vistos.add(k); out.push({ g: 'Contactos', t: c.nombre, s: [c.rol, f.venue || f.id].filter(Boolean).join(' · '), a: 'data-show="' + esc(f.id) + '" data-tab-ir="contactos"' }); } }));
  Object.entries(d.lugares || {}).forEach(([k, l]) => { if (en(l.nombre, l.dir, l.ciudad, k)) out.push({ g: 'Lugares', t: l.nombre || k, s: [l.dir, l.ciudad].filter(Boolean).join(' · '), a: '' }); });
  if (typeof posteosVista === 'function') posteosVista().forEach(p => { if (en(p.cuenta, p.copy, p.colab, p.id)) out.push({ g: 'Posteos', t: (p.cuenta || 'Posteo') + (p.fecha ? ' · ' + diaLargo(p.fecha) : ''), s: (p.copy || '').split('\n')[0], a: 'data-po="ver" data-id="' + esc(p.id) + '"' }); });
  return out.slice(0, 80);
}

function vistaBuscar() {
  const xs = resultadosBusqueda(S.qTodo || '');
  let h = '<input id="qTodo" type="search" placeholder="Fechas, staff, contactos, lugares, posteos" aria-label="Buscar en todo" value="' + esc(S.qTodo || '') + '" autocomplete="off">';
  if ((S.qTodo || '').trim().length < 2) return h + '<div class="vacio">Escribí al menos 2 letras. Busca en lo guardado en el teléfono: anda sin señal.</div>';
  if (!xs.length) return h + '<div class="vacio">No encontré nada con "' + esc(S.qTodo) + '".</div>';
  let g = '';
  xs.forEach(x => {
    if (x.g !== g) { if (g) h += '</div>'; g = x.g; h += '<h2 class="sec">' + esc(g) + '</h2><div class="card res-busq">'; }
    const tag = /^href/.test(x.a) ? 'a' : 'button';
    h += '<' + tag + ' class="stf" ' + x.a + '><span class="cu2"><b>' + esc(x.t) + '</b><span class="t2">' + esc(x.s) + '</span></span><span class="t2">›</span></' + tag + '>';
  });
  return h + '</div>';
}

document.addEventListener('input', e => {
  if (e.target.id !== 'qTodo') return;
  S.qTodo = e.target.value; clearTimeout(vistaBuscar.t); vistaBuscar.t = setTimeout(render, 120);
});
document.addEventListener('click', e => {
  const t = e.target.closest('[data-bq],[data-tab-ir]'); if (!t || !S.datos) return;
  if (t.dataset.tabIr) S.tab = t.dataset.tabIr; // el clic en data-show abre el show; esto elige la pestaña
  if (t.dataset.bq === 'gira') { S.vista = 'fechas'; S.modo = 'gira'; render(); window.scrollTo(0, 0); }
}, true);
document.addEventListener('keydown', e => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && S.datos) {
    e.preventDefault(); S.vista = 'buscar'; render(); const i = $('#qTodo'); if (i) i.focus();
  }
});
