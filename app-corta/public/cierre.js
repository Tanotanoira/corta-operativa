/* Finalizados (shows y giras terminadas, con el cobro), Contabilidad (solo Tano) y el menú "Más". */

ICO.fin = svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>');
ICO.conta = svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>');
ICO.mas = svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>');
const COBROS = ['Sin cobrar', 'Parcial', 'Cobrado'], NIVEL_COBRO = { 'Sin cobrar': 'bad', Parcial: 'warn', Cobrado: 'ok' };
const TITULOS = { hoy: 'Hoy', tareas: 'Pendientes', fechas: 'Fechas', fin: 'Finalizados', conta: 'Contabilidad', gastos: 'Gastos', equipo: 'Equipo', pend: 'Por subir', mas: 'Más', posteos: 'Posteos', buscar: 'Buscar', calsus: 'Calendario', avisos: 'Avisos', liq: 'Liquidación', conv: 'Convocatorias', post: 'Postulaciones', pagos: 'Pago a todos', bandas: 'Bandas', banda: 'Banda', panel: 'Panel', mb: 'Mis bandas' };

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

/* ---------- Cobro (Finalizados y Contabilidad) ----------
 * Lo marca Tano y, en sus producciones (no management), el responsable: la Base solo manda "cobro" a quien puede verlo. */
function cobroVista(x) {
  const c = { v: x.cobro || 'Sin cobrar', notas: x.notas || '' };
  S.cola.forEach(o => { if (o.op.tipo === 'cobro' && o.op.show === x.id) { Object.assign(c, o.op.cambios); c.pend = true; } });
  return c;
}
const finLista = () => (S.datos.fin && S.datos.fin.shows) || [];
/** El show con su cobro: de Finalizados o, si no está ahí, de la Contabilidad. */
const conCobro = id => finLista().find(z => z.id === id && z.liq) || (S.conta && S.conta.filas.find(z => z.id === id));
function panelCobro(x) {
  const c = cobroVista(x);
  return '<div class="panel"><label id="lc' + esc(x.id) + '">Cobro</label><div class="seg" role="radiogroup" aria-labelledby="lc' + esc(x.id) + '">' + COBROS.map(v => '<button role="radio" aria-checked="' + (S.finV === v) + '" data-c="finV" data-x="' + v + '" class="' + (S.finV === v ? 'on' : '') + '">' + v + '</button>').join('') + '</div>' +
    (S.finV !== 'Sin cobrar' || c.notas ? '<label for="finNota">' + (S.finV === 'Parcial' ? 'Qué se pagó y qué falta' : 'Notas') + '</label><textarea id="finNota" placeholder="Ej.: cobramos la seña de $ 500.000; falta el saldo, lo paga el lunes por transferencia">' + esc(c.notas) + '</textarea>' : '') +
    ((x.conta || x.url) ? '<div class="links"><a href="' + esc(x.conta || x.url) + '" target="_blank" rel="noopener">Liquidación</a>' + botonPT(x.id, 'Pago a todos' + (x.pago ? ': ' + x.pago : '')) + '</div>' : '<div class="links">' + botonPT(x.id) + '</div>') +
    (puedeLiqId(x.id) ? '<div class="links">' + botonLiq(x.id) + '</div>' : '') +
    '<div class="accesos"><button data-c="cerrarFin">Cancelar</button><button class="pri" data-c="guardarFin" data-x="' + esc(x.id) + '">Guardar</button></div></div>';
}

/* ---------- Finalizados ---------- */
function vistaFinalizados() {
  if (!S.datos.fin) {
    if (S.online && !S.sync) sincronizar();
    return S.online ? '<div class="esq" aria-hidden="true"><i></i><i></i></div><div class="vacio">Bajando los finalizados…</div>' : '<div class="vacio">Sin señal: los finalizados bajan la próxima vez que haya señal.</div>';
  }
  const xs = finLista(), conC = xs.filter(x => x.liq), cnt = v => conC.filter(x => cobroVista(x).v === v).length;
  let h = '';
  if (conC.length) h += '<div class="cuenta3">' + [['Sin cobrar', 'r'], ['Parcial', 'a'], ['Cobrado', '']].map(c => '<button data-c="filtroFin" data-x="' + c[0] + '" class="' + c[1] + (S.fF === c[0] ? ' on' : '') + '" aria-pressed="' + (S.fF === c[0]) + '"><b>' + cnt(c[0]) + '</b><span>' + c[0] + '</span></button>').join('') + '</div>';
  const ys = xs.filter(x => !S.fF || (x.liq && cobroVista(x).v === S.fF));
  if (!ys.length) return h + '<div class="vacio">' + (S.fF ? 'Nada en "' + esc(S.fF) + '". <button class="btn s" data-c="filtroFin" data-x="' + esc(S.fF) + '">Ver todo</button>' : 'Todavía no hay shows terminados.') + '</div>';
  let mes = '';
  ys.forEach(x => {
    const d = fechaDe(x.fecha), m = MESES[d.getMonth()] + ' ' + d.getFullYear();
    if (m !== mes) { mes = m; h += '<h2 class="sec">' + esc(m) + '</h2>'; }
    h += tarjetaFin(x);
  });
  return h;
}
function tarjetaFin(x) {
  const d = fechaDe(x.fecha), c = x.liq ? cobroVista(x) : null, abierto = S.finEd === x.id, g = x.gira && S.datos.fin.giras[x.gira];
  return '<div class="card"><' + (c ? 'button class="fila finb" data-c="abrirFin" data-x="' + esc(x.id) + '" aria-expanded="' + abierto + '"' : 'div class="fila"') + '>' +
    '<div class="dia"><div class="d">' + d.getDate() + '</div><div class="s">' + DIAS[d.getDay()] + '</div></div>' + avatar(x.cat || x.artista, 36) +
    '<div style="flex:1;min-width:0;text-align:left"><div class="t1">' + esc(x.venue || '[A COMPLETAR]') + '</div><div class="t2">' + esc([x.artista, x.ciudad, g ? g.nombre || x.gira : ''].filter(Boolean).join(' · ')) + '</div>' +
    (c && c.notas && !abierto ? '<div class="t2 nota-c">' + esc(c.notas) + '</div>' : '') + '</div>' +
    (c ? (() => { const p = pagoATodos(x.id); return p ? '<span class="chip ' + (p.n < p.de ? 'warn' : 'ok') + '">Pagado ' + p.n + '/' + p.de + '</span>' : ''; })() + '<span class="chip ' + NIVEL_COBRO[c.v] + '">' + esc(c.v) + (c.pend ? ' ⏳' : '') + '</span>' : '') + '</' + (c ? 'button' : 'div') + '>' + (abierto && c ? panelCobro(x) : '') + '</div>';
}

/* ---------- Contabilidad ----------
 * Tano: todo (total, por banda, por persona y por show). El equipo: solo sus producciones (no management), con lo que le toca. */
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
const PRODU = ['Producción', 'Booking'];
function vistaConta() {
  const tano = S.datos.yo.esTano;
  if (!tano && !S.datos.yo.conta) return '<div class="vacio">Acá vas a ver la liquidación de las producciones donde seas responsable.</div>';
  if (!S.conta && !S.contaCargando) { DB.get('conta').then(c => { if (c && !S.conta) { S.conta = c; render(); } }); cargarConta(); }
  if (!S.conta) return '<div class="esq" aria-hidden="true"><i></i><i></i></div><div class="vacio">Bajando la contabilidad…</div>';
  const todas = S.conta.filas, anios = [...new Set(todas.map(x => (x.fecha || '').slice(0, 4)).filter(Boolean))].sort().reverse(), hoy = hoyISO();
  if (!S.anio || anios.indexOf(S.anio) < 0) S.anio = anios.indexOf(hoy.slice(0, 4)) >= 0 ? hoy.slice(0, 4) : anios[0] || '';
  const xs = todas.filter(x => !S.anio || (x.fecha || '').slice(0, 4) === S.anio).map(x => Object.assign({}, x, { paso: !!x.fecha && x.fecha < hoy, cobro: cobroVista(conCobro(x.id) || x).v })), ya = xs.filter(x => x.paso);
  let h = anios.length > 1 ? '<div class="seg">' + anios.map(a => '<button data-c="anio" data-x="' + a + '" class="' + (a === S.anio ? 'on' : '') + '">' + a + '</button>').join('') + '</div>' : '';
  h += '<div class="resu"><div><span>' + (tano ? 'Total productora' : 'Total de tus producciones') + '</span><b>' + plata(sumar(xs, 'total')) + '</b></div><div><span>' + (tano ? 'Para Corta' : 'Para vos') + '</span><b>' + plata(sumar(xs, tano ? 'corta' : 'tuyo')) + '</b></div>' +
    '<div><span>Shows</span><b>' + xs.length + '</b></div><div><span>Ya hechos: sin cobrar / parcial</span><b class="' + (ya.some(x => x.cobro !== 'Cobrado') ? 'warn' : '') + '">' + ya.filter(x => x.cobro === 'Sin cobrar').length + ' / ' + ya.filter(x => x.cobro === 'Parcial').length + '</b></div></div>';
  if (tano) {
    const arts = [...new Set(xs.map(x => x.artista || 'Sin artista'))].map(a => { const ys = xs.filter(x => (x.artista || 'Sin artista') === a); return { a: a, n: ys.length, total: sumar(ys, 'total'), corta: sumar(ys, 'corta') }; }).sort((a, b) => b.corta - a.corta);
    h += '<h2 class="sec">Por banda</h2><div class="card"><table class="tabla"><thead><tr><th>Artista</th><th>Shows</th><th>Total</th><th>Corta</th></tr></thead><tbody>' +
      arts.map(r => '<tr><th scope="row"><span class="fila" style="gap:8px">' + avatar(r.a, 24) + esc(r.a) + '</span></th><td>' + r.n + '</td><td>' + plata(r.total) + '</td><td>' + plata(r.corta) + '</td></tr>').join('') + '</tbody></table></div>';
    // producciones fuera de management, por responsable del equipo
    const pr = xs.filter(x => PRODU.indexOf(x.tipo) >= 0), yo = S.datos.yo.nombre.toLowerCase();
    const gente = [...new Set(pr.flatMap(x => [x.respNom, x.segNom]).filter(n => n && n.toLowerCase() !== yo))].sort();
    h += '<h2 class="sec">Producciones del equipo (fuera de management)</h2>' + (gente.length ? '<div class="card"><table class="tabla"><thead><tr><th>Persona</th><th>Shows</th><th>Total</th><th>Para la persona</th></tr></thead><tbody>' +
      gente.map(n => { const ys = pr.filter(x => [x.respNom, x.segNom].indexOf(n) >= 0), p = ys.reduce((a, x) => a + (x.respNom === n ? x.resp : 0) + (x.segNom === n ? x.seg : 0), 0);
        return '<tr><th scope="row">' + esc(n) + '</th><td>' + ys.length + '</td><td>' + plata(sumar(ys, 'total')) + '</td><td>' + plata(p) + '</td></tr>'; }).join('') + '</tbody></table></div>'
      : '<div class="card"><div class="t2">En ' + esc(S.anio) + ' no hay producciones con alguien del equipo como responsable.</div></div>');
  }
  h += '<h2 class="sec">' + (tano ? 'Por show' : 'Tus producciones') + '</h2>' + (xs.length ? xs.map(x => {
    const d = fechaDe(x.fecha), y = conCobro(x.id) || x, abierto = S.finEd === x.id;
    return '<div class="card"><div class="fila"><div class="dia"><div class="d">' + (d ? d.getDate() : '–') + '</div><div class="s">' + (d ? MESES[d.getMonth()].slice(0, 3) : '') + '</div></div><div style="flex:1;min-width:0"><div class="t1">' + esc(x.evento || x.id) + '</div><div class="t2">' + esc([x.artista, x.tipo, x.respNom && PRODU.indexOf(x.tipo) >= 0 ? 'resp. ' + x.respNom : '', x.id].filter(Boolean).join(' · ')) + '</div></div>' +
      '<div class="montos"><b>' + plata(tano ? x.corta : x.tuyo) + '</b><span>de ' + plata(x.total) + '</span></div></div>' +
      (cobroVista(y).notas && !abierto ? '<div class="t2 nota-c">' + esc(cobroVista(y).notas) + '</div>' : '') +
      '<div class="faltan">' + '<button class="chip ' + (x.paso ? NIVEL_COBRO[x.cobro] : x.cobro === 'Sin cobrar' ? '' : NIVEL_COBRO[x.cobro]) + '" data-c="abrirFin" data-x="' + esc(x.id) + '" aria-expanded="' + abierto + '">' + (x.paso ? '' : 'Antes del show (seña): ') + esc(x.cobro) + ' · cambiar</button>' + botonLiq(x.id, true) +
      botonPT(x.id, 'Pago a todos' + (x.pago ? ': ' + x.pago : '')) + (x.url ? '<a class="chip" href="' + esc(x.url) + '" target="_blank" rel="noopener">Liquidación</a>' : '') + '</div>' +
      (abierto ? panelCobro(Object.assign({}, y, { url: x.url, pago: x.pago })) : '') + '</div>'; }).join('') : '<div class="vacio">No hay liquidaciones de ' + esc(S.anio) + '.</div>');
  return h + '<div class="t2" style="margin:14px 4px">Resumen de liquidaciones · actualizado ' + esc(S.conta.ts || '') + '. Se arma solo todos los días a las 7.</div>' +
    (tano ? '<div class="accesos"><button data-c="contaAct"' + (S.contaCargando ? ' disabled' : '') + '>' + (S.contaCargando ? 'Actualizando…' : 'Actualizar ahora') + '</button>' + (S.conta.url ? '<a href="' + esc(S.conta.url) + '" target="_blank" rel="noopener">Abrir en Sheets</a>' : '') + '</div>' : '');
}

/* ---------- Más ---------- */
function vistaMas() {
  const xs = S.extra || [];
  return quienSoy() + (S.datos && S.datos.yo.esTano ? '<div class="card"><button class="stf" data-v="panel"><span class="fila" style="gap:12px">' + svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>') + '<span>Panel</span></span><span class="t2">></span></button></div>' : '') +
    '<div class="card">' + xs.map(t => '<button class="stf" data-v="' + t[0] + '"><span class="fila" style="gap:12px">' + t[2] + '<span>' + t[1] + '</span></span><span class="t2">›</span></button>').join('') +
    '<button class="stf" data-v="pend"><span class="fila" style="gap:12px">' + ICO.nube + '<span>Por subir</span></span><span class="t2">' + (S.cola.length ? S.cola.length + ' ›' : '›') + '</span></button>' +
    (esBanda() ? '' : '<button class="stf" data-v="bandas"><span class="fila" style="gap:12px">' + svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>') + '<span>Bandas: integrantes y seguro fijo</span></span><span class="t2">›</span></button>') +
    (esBanda() ? '' : '<button class="stf" data-v="banda"><span class="fila" style="gap:12px">' + ICO.gente + '<span>Banda: acceso a la app</span></span><span class="t2">></span></button>') +
    (esBanda() ? '' : '<button class="stf" data-v="conv"><span class="fila" style="gap:12px">' + svg('<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>') + '<span>Convocatorias y festivales</span></span><span class="t2">' + (typeof convNuevas === 'function' && convNuevas() ? convNuevas() + ' nuevas >' : '>') + '</span></button>') +
    (esBanda() ? '' : '<button class="stf" data-v="post"><span class="fila" style="gap:12px">' + svg('<path d="M5 12.5l4 4L19 6.5"/><path d="M4 20h16"/>') + '<span>Postulaciones: mercados y showcases</span></span><span class="t2">' + (typeof postPorHacer === 'function' && postPorHacer() ? postPorHacer() + ' por hacer >' : '>') + '</span></button>') +
    '<button class="stf" data-v="avisos"><span class="fila" style="gap:12px">' + svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>') + '<span>Avisos</span></span><span class="t2">' + (typeof avCfg === 'function' && avCfg() && avCfg().on ? 'Activados >' : '>') + '</span></button>' +
    '<button class="stf" data-v="calsus"><span class="fila" style="gap:12px">' + ICO.cal + '<span>Sumar a mi calendario</span></span><span class="t2">›</span></button>' +
    '<button class="stf" data-guia="abrir"><span class="fila" style="gap:12px">' + svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.8v.1"/>') + '<span>Cómo se usa la app</span></span><span class="t2">›</span></button>' +
    '<button class="stf" id="tema"><span class="fila" style="gap:12px">' + svg('<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>') + '<span>' + (document.documentElement.dataset.tema === 'claro' ? 'Pasar a modo oscuro' : 'Pasar a modo claro') + '</span></span><span class="t2">›</span></button></div>' +
    (S.datos && !S.datos.yo.esTano && !esBanda() ? cardLectura() : ''); // lectura.js: el equipo compara con sus permisos
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-c]'); if (!t || !S.datos) return;
  const a = t.dataset.c, x = t.dataset.x;
  if (a === 'filtroFin') { S.fF = S.fF === x ? '' : x; render(); return; }
  if (a === 'abrirFin') { if (S.finEd === x) S.finEd = ''; else { const y = conCobro(x); if (!y) return; S.finEd = x; S.finV = cobroVista(y).v; } render(); return; }
  if (a === 'finV') { S.finV = x; render(); const n = $('#finNota'); if (n && x === 'Parcial') n.focus(); return; }
  if (a === 'cerrarFin') { S.finEd = ''; render(); return; }
  if (a === 'guardarFin') {
    const y = conCobro(x); if (!y) return;
    const c = cobroVista(y), nota = $('#finNota') ? $('#finNota').value.trim() : c.notas, nuevo = { v: S.finV, notas: nota }, cambios = {};
    if (nuevo.v === 'Parcial' && !nota) { marcarFalta(['#finNota'], 'Anotá qué se pagó y qué falta.'); return; }
    Object.keys(nuevo).forEach(k => { if (nuevo[k] !== c[k]) cambios[k] = nuevo[k]; });
    S.finEd = '';
    if (!Object.keys(cambios).length) { render(); return; }
    await encolar({ uid: uid(), tipo: 'cobro', show: y.id, base: { v: y.cobro || 'Sin cobrar', notas: y.notas || '' }, cambios: cambios }, (y.venue || y.evento || y.id) + ' · cobro: ' + nuevo.v); return;
  }
  if (a === 'anio') { S.anio = x; render(); return; }
  if (a === 'contaAct') { cargarConta(true); return; }
});
