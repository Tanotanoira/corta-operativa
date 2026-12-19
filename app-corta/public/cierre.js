/* Finalizados (shows y giras terminadas, con el cobro), Contabilidad (solo Tano) y el menú "Más". */

ICO.fin = svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>');
ICO.conta = svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>');
ICO.mas = svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>');
const COBROS = ['Sin cobrar', 'Parcial', 'Cobrado'], NIVEL_COBRO = { 'Sin cobrar': 'bad', Parcial: 'warn', Cobrado: 'ok' };
const TITULOS = { hoy: 'Hoy', tareas: 'Pendientes', fechas: 'Fechas', fin: 'Finalizados', conta: 'Contabilidad', gastos: 'Gastos', equipo: 'Equipo', pend: 'Por subir', mas: 'Más' };

/* ---------- Avisos de error junto al campo ---------- */
function marcarFalta(sels, msg) {
  const els = sels.map(s => typeof s === 'string' ? $(s) : s).filter(Boolean); if (!els.length) { toast(msg); return; }
  document.querySelectorAll('.errm').forEach(x => x.remove());
  els.forEach((el, k) => {
    el.setAttribute('aria-invalid', 'true'); el.classList.add('err');
    el.addEventListener('input', () => { el.removeAttribute('aria-invalid'); el.classList.remove('err'); const m = el.parentNode.querySelector('.errm'); if (m && !el.parentNode.querySelector('.err')) m.remove(); }, { once: true });
    if (!k) { const m = document.createElement('div'); m.className = 'errm'; m.setAttribute('role', 'alert'); m.textContent = msg; el.insertAdjacentElement('afterend', m); }
  });
  els[0].focus();
}

/* ---------- Finalizados ---------- */
function cobroVista(x) {
  const c = { v: x.cobro || 'Sin cobrar', notas: x.notas || '' };
  S.cola.forEach(o => { if (o.op.tipo === 'cobro' && o.op.show === x.id) { Object.assign(c, o.op.cambios); c.pend = true; } });
  return c;
}
const finLista = () => (S.datos.fin && S.datos.fin.shows) || [];
function vistaFinalizados() {
  if (!S.datos.fin) return '<div class="vacio">Abrí la app con señal para bajar los finalizados.</div>';
  const tano = S.datos.yo.esTano, xs = finLista(), cnt = v => xs.filter(x => cobroVista(x).v === v).length;
  let h = '';
  if (tano) h += '<div class="cuenta3">' + [['Sin cobrar', 'r'], ['Parcial', 'a'], ['Cobrado', '']].map(c => '<button data-c="filtroFin" data-x="' + c[0] + '" class="' + c[1] + (S.fF === c[0] ? ' on' : '') + '" aria-pressed="' + (S.fF === c[0]) + '"><b>' + cnt(c[0]) + '</b><span>' + c[0] + '</span></button>').join('') + '</div>';
  const ys = xs.filter(x => !S.fF || cobroVista(x).v === S.fF);
  if (!ys.length) return h + '<div class="vacio">' + (S.fF ? 'Nada en "' + esc(S.fF) + '". <button class="btn s" data-c="filtroFin" data-x="' + esc(S.fF) + '">Ver todo</button>' : 'Todavía no hay shows terminados.') + '</div>';
  let mes = '';
  ys.forEach(x => {
    const d = fechaDe(x.fecha), m = MESES[d.getMonth()] + ' ' + d.getFullYear();
    if (m !== mes) { mes = m; h += '<h2 class="sec">' + esc(m) + '</h2>'; }
    h += tarjetaFin(x, tano);
  });
  return h;
}
function tarjetaFin(x, tano) {
  const d = fechaDe(x.fecha), c = tano ? cobroVista(x) : null, abierto = S.finEd === x.id, g = x.gira && S.datos.fin.giras[x.gira];
  let h = '<div class="card"><' + (tano ? 'button class="fila finb" data-c="abrirFin" data-x="' + esc(x.id) + '" aria-expanded="' + abierto + '"' : 'div class="fila"') + '>' +
    '<div class="dia"><div class="d">' + d.getDate() + '</div><div class="s">' + DIAS[d.getDay()] + '</div></div>' + avatar(x.cat || x.artista, 36) +
    '<div style="flex:1;min-width:0;text-align:left"><div class="t1">' + esc(x.venue || 'A confirmar') + '</div><div class="t2">' + esc([x.artista, x.ciudad, g ? g.nombre || x.gira : ''].filter(Boolean).join(' · ')) + '</div>' +
    (c && c.notas && !abierto ? '<div class="t2 nota-c">' + esc(c.notas) + '</div>' : '') + '</div>' +
    (c ? '<span class="chip ' + NIVEL_COBRO[c.v] + '">' + esc(c.v) + (c.pend ? ' ⏳' : '') + '</span>' : '') + '</' + (tano ? 'button' : 'div') + '>';
  if (abierto) {
    h += '<div class="panel"><label>Cobro</label><div class="seg" role="radiogroup" aria-label="Cobro">' + COBROS.map(v => '<button role="radio" aria-checked="' + (S.finV === v) + '" data-c="finV" data-x="' + v + '" class="' + (S.finV === v ? 'on' : '') + '">' + v + '</button>').join('') + '</div>' +
      (S.finV !== 'Sin cobrar' || c.notas ? '<label for="finNota">' + (S.finV === 'Parcial' ? 'Qué se pagó y qué falta' : 'Notas') + '</label><textarea id="finNota" placeholder="Ej.: cobramos la seña de $ 500.000; falta el saldo, lo paga el lunes por transferencia">' + esc(c.notas) + '</textarea>' : '') +
      (x.conta ? '<div class="links"><a href="' + esc(x.conta) + '" target="_blank" rel="noopener">Liquidación</a>' + (x.pago ? '<span class="chip">Pago a todos: ' + esc(x.pago) + '</span>' : '') + '</div>' : '') +
      '<div class="accesos"><button data-c="cerrarFin">Cancelar</button><button class="pri" data-c="guardarFin" data-x="' + esc(x.id) + '">Guardar</button></div></div>';
  }
  return h + '</div>';
}

/* ---------- Contabilidad ---------- */
async function cargarConta(actualizar) {
  if (S.contaCargando) return;
  if (!navigator.onLine) { toast('Sin señal: se muestra lo último que bajó.'); return; }
  S.contaCargando = true; render();
  try {
    const r = await api({ op: 'conta', actualizar: !!actualizar }, actualizar ? 330000 : 90000);
    if (r.ok) { S.conta = r.conta; await DB.set('conta', S.conta); } else toast(r.msg || 'No pude traer la contabilidad.');
  } catch (e) { toast(actualizar ? 'Tardó demasiado. El resumen se sigue armando: probá en un rato.' : 'No pude traer la contabilidad: probá con mejor señal.'); }
  S.contaCargando = false; render();
}
const sumar = (xs, k) => xs.reduce((a, x) => a + (x[k] || 0), 0);
function vistaConta() {
  if (!S.datos.yo.esTano) return '<div class="vacio">La contabilidad la ve solo Tano.</div>';
  if (!S.conta && !S.contaCargando) { DB.get('conta').then(c => { if (c && !S.conta) { S.conta = c; render(); } }); cargarConta(); }
  if (!S.conta) return '<div class="card"><div class="t1">Bajando la contabilidad…</div><div class="t2">Sale del resumen de liquidaciones.</div></div>';
  const todas = S.conta.filas, anios = [...new Set(todas.map(x => (x.fecha || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  if (!S.anio || anios.indexOf(S.anio) < 0) S.anio = anios.indexOf(hoyISO().slice(0, 4)) >= 0 ? hoyISO().slice(0, 4) : anios[0] || '';
  const xs = todas.filter(x => !S.anio || (x.fecha || '').slice(0, 4) === S.anio).map(x => { const fy = finLista().find(z => z.id === x.id); return Object.assign({}, x, { paso: !!x.fecha && x.fecha < hoyISO(), cobro: cobroVista(fy || { id: x.id, cobro: x.cobro, notas: x.notas }).v }); }), ya = xs.filter(x => x.paso);
  let h = (anios.length > 1 ? '<div class="seg">' + anios.map(a => '<button data-c="anio" data-x="' + a + '" class="' + (a === S.anio ? 'on' : '') + '">' + a + '</button>').join('') + '</div>' : '') +
    '<div class="resu"><div><span>Total productora</span><b>' + plata(sumar(xs, 'total')) + '</b></div><div><span>Para Corta</span><b>' + plata(sumar(xs, 'corta')) + '</b></div>' +
    '<div><span>Shows</span><b>' + xs.length + '</b></div><div><span>Ya hechos: sin cobrar / parcial</span><b class="' + (ya.some(x => x.cobro !== 'Cobrado') ? 'warn' : '') + '">' + ya.filter(x => x.cobro === 'Sin cobrar').length + ' / ' + ya.filter(x => x.cobro === 'Parcial').length + '</b></div></div>';
  const arts = [...new Set(xs.map(x => x.artista || 'Sin artista'))].map(a => { const ys = xs.filter(x => (x.artista || 'Sin artista') === a); return { a: a, n: ys.length, total: sumar(ys, 'total'), corta: sumar(ys, 'corta') }; }).sort((a, b) => b.corta - a.corta);
  h += '<h2 class="sec">Por banda</h2><div class="card"><table class="tabla"><thead><tr><th>Artista</th><th>Shows</th><th>Total</th><th>Corta</th></tr></thead><tbody>' +
    arts.map(r => '<tr><th scope="row"><span class="fila" style="gap:8px">' + avatar(r.a, 24) + esc(r.a) + '</span></th><td>' + r.n + '</td><td>' + plata(r.total) + '</td><td>' + plata(r.corta) + '</td></tr>').join('') + '</tbody></table></div>';
  h += '<h2 class="sec">Por show</h2>' + (xs.length ? xs.map(x => { const d = fechaDe(x.fecha);
    return '<div class="card"><div class="fila"><div class="dia"><div class="d">' + (d ? d.getDate() : '–') + '</div><div class="s">' + (d ? MESES[d.getMonth()].slice(0, 3) : '') + '</div></div><div style="flex:1;min-width:0"><div class="t1">' + esc(x.evento || x.id) + '</div><div class="t2">' + esc([x.artista, x.tipo, x.id].filter(Boolean).join(' · ')) + '</div></div>' +
      '<div class="montos"><b>' + plata(x.corta) + '</b><span>de ' + plata(x.total) + '</span></div></div><div class="faltan">' + (x.paso ? '<span class="chip ' + NIVEL_COBRO[x.cobro] + '">' + esc(x.cobro) + '</span>' : '<span class="chip">Todavía no se hizo</span>') + (x.pago ? '<span class="chip">Pago a todos: ' + esc(x.pago) + '</span>' : '') +
      (x.url ? '<a class="chip" href="' + esc(x.url) + '" target="_blank" rel="noopener">Liquidación</a>' : '') + '</div></div>'; }).join('') : '<div class="vacio">No hay liquidaciones de ' + esc(S.anio) + '.</div>');
  return h + '<div class="t2" style="margin:14px 4px">Resumen de liquidaciones · actualizado ' + esc(S.conta.ts || '') + '. Se arma solo todos los días a las 7.</div>' +
    '<div class="accesos"><button data-c="contaAct"' + (S.contaCargando ? ' disabled' : '') + '>' + (S.contaCargando ? 'Actualizando…' : 'Actualizar ahora') + '</button>' + (S.conta.url ? '<a href="' + esc(S.conta.url) + '" target="_blank" rel="noopener">Abrir en Sheets</a>' : '') + '</div>';
}

/* ---------- Más ---------- */
function vistaMas() {
  const xs = S.extra || [];
  return '<div class="card">' + xs.map(t => '<button class="stf" data-v="' + t[0] + '"><span class="fila" style="gap:12px">' + t[2] + '<span>' + t[1] + '</span></span><span class="t2">›</span></button>').join('') +
    '<button class="stf" data-v="pend"><span class="fila" style="gap:12px">' + ICO.nube + '<span>Por subir</span></span><span class="t2">' + (S.cola.length ? S.cola.length + ' ›' : '›') + '</span></button></div>';
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-c]'); if (!t || !S.datos) return;
  const a = t.dataset.c, x = t.dataset.x;
  if (a === 'filtroFin') { S.fF = S.fF === x ? '' : x; render(); return; }
  if (a === 'abrirFin') { if (S.finEd === x) { S.finEd = ''; } else { const y = finLista().find(z => z.id === x); S.finEd = x; S.finV = cobroVista(y).v; } render(); return; }
  if (a === 'finV') { S.finV = x; render(); const n = $('#finNota'); if (n && x === 'Parcial') n.focus(); return; }
  if (a === 'cerrarFin') { S.finEd = ''; render(); return; }
  if (a === 'guardarFin') {
    const y = finLista().find(z => z.id === x); if (!y) return;
    const c = cobroVista(y), nota = $('#finNota') ? $('#finNota').value.trim() : c.notas, nuevo = { v: S.finV, notas: nota }, cambios = {};
    if (nuevo.v === 'Parcial' && !nota) { marcarFalta(['#finNota'], 'Anotá qué se pagó y qué falta.'); return; }
    Object.keys(nuevo).forEach(k => { if (nuevo[k] !== c[k]) cambios[k] = nuevo[k]; });
    S.finEd = '';
    if (!Object.keys(cambios).length) { render(); return; }
    await encolar({ uid: uid(), tipo: 'cobro', show: y.id, base: { v: y.cobro || 'Sin cobrar', notas: y.notas || '' }, cambios: cambios }, (y.venue || y.id) + ' · cobro: ' + nuevo.v); return;
  }
  if (a === 'anio') { S.anio = x; render(); return; }
  if (a === 'contaAct') { cargarConta(true); return; }
});
