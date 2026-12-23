/* Mis bandas (solo Tano): por banda, sus archivos (riders, fotos, gráfica, prensa), el merch, las tarifas y acuerdos, y la prensa y los lanzamientos.
 * Todo vive en Drive (MisBandas.js en la Base): acá se ve lo último bajado, también sin señal, y se carga lo del día por la cola de siempre. */
ICO.disco = svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.8 12A5.2 5.2 0 0 1 12 6.8"/>');
const MB_TABS = [['archivos', 'Archivos'], ['merch', 'Merch'], ['tarifas', 'Tarifas'], ['prensa', 'Prensa']];
const MB_PLAN = { merch: 'Merch', tarifas: 'Tarifas y acuerdos', prensa: 'Prensa y lanzamientos' };
const mbDia = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1].slice(2) : s || ''; };
const mbA = (u, t, cls) => /^https:\/\//.test(u || '') ? '<a class="' + (cls || 'stf') + '" style="text-decoration:none" href="' + esc(u) + '" target="_blank" rel="noopener">' + t + '</a>' : '<div class="' + (cls || 'stf') + '">' + t + '</div>';
const mbFila = (a, b, der) => '<span class="cu2" style="min-width:0;overflow-wrap:anywhere"><b>' + esc(a) + '</b>' + (b ? '<span class="t2">' + esc(b) + '</span>' : '') + '</span>' + (der || '<span class="t2">›</span>');
const mbChip = (t, c) => '<span class="chip ' + (c || '') + '" style="margin:0;flex:none">' + esc(t) + '</span>';
const mbCola = que => S.cola.filter(o => o.op.tipo === 'mb' && o.op.artista === S.mbArt && (!que || o.op.que === que));

/** Bandas: las de Listas que ya bajaron o, la primera vez, las de las fechas. */
function mbBandas() {
  const l = S.mbArts || [...new Set(S.datos.fechas.map(f => f.artista).filter(a => a && a !== 'Corta Producciones'))].sort((a, b) => a.localeCompare(b, 'es'));
  return l.length ? l : ['La Grecia'];
}
async function cargarMb(actualizar) {
  const art = S.mbArt; if (!art || !navigator.onLine) return;
  if ((S.mbCarg || {})[art]) { S.mbOtra = art; return; } // ya hay una en camino: se pide otra al terminar, así entra lo recién subido
  (S.mbCarg = S.mbCarg || {})[art] = true; S.mbMsg = ''; if (S.vista === 'mb') render(true);
  try {
    const r = await api({ op: 'mb', artista: art, actualizar: !!actualizar }, 180000);
    if (r.artistas) { S.mbArts = r.artistas; await DB.set('mbArts', r.artistas); }
    if (r.ok) { const ant = (S.mb || {})[art] || {}; (r.errores || []).forEach(p => { r[p] = ant[p] || null; }); (S.mb = S.mb || {})[art] = r; await DB.set('mb', S.mb); }
    else S.mbMsg = r.msg || 'No pude traer los datos de la banda.';
  } catch (e) { S.mbMsg = 'No pude actualizar. ' + ((S.mb || {})[art] ? 'Ves lo último guardado.' : 'Probá de nuevo con señal.'); }
  S.mbCarg[art] = false; if (S.mbOtra === art) { S.mbOtra = ''; cargarMb(); return; }
  S.mbFresca = false; if (S.vista === 'mb') render(true);
}
function alSubirMb(op) {
  if (op.que === 'vigente') { const d = (S.mb || {})[op.artista], c = d && d.archivos && d.archivos.carpetas.find(x => x.id === op.v.carpeta); if (c) { c.vig = op.v.archivo; DB.set('mb', S.mb); } return; }
  S.mbFresca = true; clearTimeout(S.mbT); S.mbT = setTimeout(() => { if (S.mbArt === op.artista) cargarMb(); else S.mbFresca = false; }, 800);
}

function vistaMb() {
  if (!S.datos.yo.esTano) return '<div class="vacio">Mis bandas es solo para Tano.</div>';
  if (!S.mbLeido) {
    S.mbLeido = true; setTimeout(async () => {
      S.mb = (await DB.get('mb')) || {}; S.mbArts = (await DB.get('mbArts')) || null; let u = ''; try { u = localStorage.getItem('mbArt') || ''; } catch (e) {}
      const l = mbBandas(); S.mbArt = l.find(a => a === u) || l.find(a => a === 'La Grecia') || l[0]; render(); cargarMb();
    }, 0);
  }
  if (!S.mbArt) return '<div class="vacio">Cargando…</div>';
  S.mbTab = S.mbTab || 'archivos';
  const d = (S.mb || {})[S.mbArt], carg = (S.mbCarg || {})[S.mbArt], pend = mbCola().length;
  let h = '<div class="mbv"><div class="filtros">' + mbBandas().map(a => '<button class="filtro' + (a === S.mbArt ? ' on' : '') + '" aria-pressed="' + (a === S.mbArt) + '" data-mb="art" data-x="' + esc(a) + '">' + avatar(a, 24) + esc(a) + '</button>').join('') + '</div>' +
    '<div class="seg" role="tablist" style="margin-top:0">' + MB_TABS.map(t => '<button role="tab" aria-selected="' + (S.mbTab === t[0]) + '" class="' + (S.mbTab === t[0] ? 'on' : '') + '" data-mb="tab" data-x="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
    (S.mbMsg ? '<div class="banner">' + esc(S.mbMsg) + '</div>' : '') + (pend ? '<div class="banner info">⏳ ' + pend + (pend === 1 ? ' carga sin subir.' : ' cargas sin subir.') + ' Los totales se actualizan cuando sube.</div>' : S.mbFresca ? '<div class="banner info">Subido. Actualizando los totales…</div>' : '');
  if (!d) return h + '<div class="vacio">' + (carg ? 'Buscando en tu Drive… la primera vez tarda unos segundos.' : S.online ? 'Sin datos todavía.' : 'Sin señal: abrí esta banda una vez con internet y queda guardada.') + '</div>' + mbPie(d, carg) + '</div>';
  if ((d.errores || []).includes(S.mbTab)) h += '<div class="banner">No pude leer esta parte. ' + (d[S.mbTab] ? 'Ves lo último guardado.' : 'Tocá Actualizar.') + '</div>';
  h += S.mbF ? mbForm(d) : S.mbTab === 'archivos' ? mbArchivos(d.archivos) : !d[S.mbTab] ? mbSinPlan(d) : S.mbTab === 'merch' ? mbMerch(d.merch) : S.mbTab === 'tarifas' ? mbTarifas(d.tarifas) : mbPrensa(d.prensa);
  return h + (S.mbF ? '' : mbPie(d, carg)) + '</div>';
}
const mbPie = (d, carg) => '<div class="accesos"><button data-mb="actualizar"' + (carg ? ' disabled' : '') + '>' + (carg ? 'Actualizando…' : 'Actualizar') + '</button></div>' + (d ? '<div class="t2" style="margin:8px 4px">Actualizado ' + esc(d.ts || '') + '. Solo lo ves vos.</div>' : '');
const mbSinPlan = d => (d.errores || []).includes(S.mbTab) ? '' : '<div class="vacio">' + esc(S.mbArt) + ' todavía no tiene planilla.<br><span class="t2">Cuando exista en tu Drive con el nombre "' + esc(S.mbArt + ' – ' + MB_PLAN[S.mbTab]) + '", aparece acá sola.</span></div>';
const mbBotones = (u, bs) => '<div class="accesos" style="margin:0 0 12px">' + bs.map((b, i) => '<button class="' + (i ? '' : 'pri') + '" data-mb="form" data-x="' + b[0] + '">' + b[1] + '</button>').join('') + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">Abrir planilla</a>' : '') + '</div>';

/* ---------- Archivos ---------- */
function mbArchivos(a) {
  if (!a) return '';
  let h = '';
  a.carpetas.forEach(c => {
    const k = 'c' + c.id, vac = !c.total && !c.subs.length, esR = c.puede, cola = mbCola('vigente').filter(o => o.op.v.carpeta === c.id).pop(), vig = cola ? cola.op.v.archivo : c.vig, fs = esR && vig ? c.files.slice().sort((x, y) => (y.id === vig) - (x.id === vig)) : c.files;
    h += '<div class="card"><button class="stf" style="border-top:0" data-mb="abrir" data-x="' + esc(k) + '" aria-expanded="' + (S.mbAb === k) + '">' + mbFila(c.n, vac ? 'Vacía' : [c.total ? c.total + (c.total === 1 ? ' archivo' : ' archivos') : '', c.subs.length ? c.subs.length + (c.subs.length === 1 ? ' carpeta' : ' carpetas') : ''].filter(Boolean).join(' · '), vac ? mbChip('Falta cargar', 'warn') : '<span class="t2">' + (S.mbAb === k ? '⌃' : '⌄') + '</span>') + '</button>' +
      (S.mbAb !== k && vig && fs[0] && fs[0].id === vig ? mbA(fs[0].u, mbFila(fs[0].n, mbDia(fs[0].f), mbChip('Vigente', 'ok'))) : '');
    if (S.mbAb === k) h += c.subs.map(s => mbA(s.u, mbFila(s.n, 'Carpeta'))).join('') +
      fs.map(f => mbA(f.u, mbFila(f.n, mbDia(f.f), f.id === vig ? mbChip('Vigente', 'ok') : '')) + (esR ? '<div class="accesos" style="margin:0 0 8px"><button data-mb="vig" data-x="' + esc(c.id) + '" data-y="' + esc(f.id === vig ? '' : f.id) + '">' + (f.id === vig ? 'Sacar la marca de vigente' : 'Marcar como vigente') + '</button><button data-mb="copiar" data-x="' + esc(f.u) + '">Copiar link</button></div>' : '')).join('') +
      (c.total > c.files.length ? '<div class="t2" style="padding:8px 0">Se ven los ' + c.files.length + ' más nuevos.</div>' : '') +
      '<div class="accesos"><a href="' + esc(c.u) + '" target="_blank" rel="noopener">Abrir carpeta</a>' + '<button data-mb="copiar" data-x="' + esc(c.u) + '">Copiar link</button></div>';
    h += '</div>';
  });
  if (!a.carpetas.length) h += '<div class="vacio">No encuentro la carpeta de ' + esc(S.mbArt) + ' dentro de "Artistas" en tu Drive.</div>';
  if (a.compartidas.length) h += '<h2 class="sec">Carpetas que te compartieron</h2><div class="card">' + a.compartidas.map(x => mbA(x.u, mbFila(x.n, [x.de, mbDia(x.f)].filter(Boolean).join(' · '), mbChip('De otra cuenta')))).join('') + '<p class="t2">Si la otra persona las borra o te saca el acceso, se pierden. Lo que uses, copialo a Fotos.</p></div>';
  if (a.sueltos.length) h += '<h2 class="sec">Sueltos en tu Drive</h2><div class="card">' + a.sueltos.map(x => mbA(x.u, mbFila(x.n, mbDia(x.f)))).join('') + '<p class="t2">Tienen el nombre de la banda y no están en su carpeta.</p></div>';
  return h + (a.url ? '<div class="accesos"><a href="' + esc(a.url) + '" target="_blank" rel="noopener">Abrir la carpeta de ' + esc(S.mbArt) + '</a></div>' : '');
}

/* ---------- Merch ---------- */
function mbMerch(m) {
  const t = k => m.shows.reduce((a, x) => a + (x[k] || 0), 0), dif = m.prov.remCompradas - m.prov.remSalieron, c = (n, l, x) => '<div><span>' + l + '</span><b' + (x ? ' style="color:var(--' + x + ')"' : '') + '>' + n + '</b></div>';
  let h = mbBotones(m.url, [['venta', '+ Venta'], ['proveedor', '+ Proveedor']]) + '<div class="resu">' + c(plata(t('vendido')), 'Vendido') + c(plata(m.prov.saldo), 'Se le debe al proveedor', m.prov.saldo > 0 ? 'warn' : '') + c(t('rem') + (t('otros') ? ' + ' + t('otros') : ''), t('otros') ? 'Remeras + otros' : 'Remeras vendidas') + c(t('reg'), 'Regalos y robos') + '</div>';
  if (dif < 0) h += '<div class="banner">Salieron <b>' + -dif + ' remeras más</b> de las que figuran compradas: falta cargar una compra o hay ventas de más.</div>';
  h += '<h2 class="sec">Por show</h2><div class="card">' + (m.shows.slice().reverse().map(x => {
    const k = 's' + x.n, ab = S.mbAb === k, sin = x.vendido && x.ef === null && x.tr === null;
    return '<button class="stf" data-mb="abrir" data-x="' + esc(k) + '" aria-expanded="' + ab + '">' + mbFila(x.n, x.rem + ' remeras' + (x.otros ? ' · ' + x.otros + ' otros' : ''), '<span class="chs">' + (sin ? mbChip('Sin cobro cargado', 'warn') : x.dif ? mbChip('Diferencia ' + mbSigno(x.dif), 'warn') : '') + '<b style="font-variant-numeric:tabular-nums;white-space:nowrap">' + plata(x.vendido) + '</b></span>') + '</button>' + (ab ? '<div class="pdet">' +
      [['Efectivo', x.ef === null ? '' : plata(x.ef) + (x.quien ? ' · lo tiene ' + x.quien : '')], ['Transferencias', x.tr === null ? '' : plata(x.tr) + (x.cuenta ? ' · ' + x.cuenta : '')], ['Diferencia', sin ? '' : mbSigno(x.dif)], ['Comisión de la encargada', x.com ? plata(x.com) + (x.pagada === 'Sí' ? ' · pagada' : ' · sin pagar') : ''], ['Regalos y robos', String(x.reg || 0)], ['Notas', x.notas]].filter(r => r[1] || r[0] !== 'Notas').map(r => '<div class="kv"><span>' + r[0] + '</span><span style="text-align:right">' + (r[1] ? esc(r[1]) : '<span class="t2">[A COMPLETAR]</span>') + '</span></div>').join('') +
      '<div class="accesos"><button data-mb="form" data-x="venta">+ Venta</button><button data-mb="form" data-x="cobro">Cargar lo cobrado</button></div></div>' : ''); }).join('') || '<div class="t2">Sin ventas cargadas.</div>') + '</div>';
  h += '<h2 class="sec">Cuenta del proveedor</h2><div class="card"><div class="kv"><span>Comprado</span><span>' + plata(m.prov.compras) + '</span></div><div class="kv"><span>Pagado</span><span>' + plata(m.prov.pagos) + '</span></div><div class="kv"><span>Se debe</span><b>' + plata(m.prov.saldo) + '</b></div>' +
    '<details><summary>Ver movimientos</summary>' + m.prov.mov.map(x => '<div class="kv"><span>' + esc([mbDia(x.fecha), x.tipo, x.det].filter(Boolean).join(' · ')) + '</span><span style="white-space:nowrap">' + plata(x.tipo === 'Pago' ? -x.pago : x.cant * x.costo).replace('$ -', '– $ ') + '</span></div>').join('') + '</details></div>';
  return h + '<h2 class="sec">Productos</h2><div class="card">' + m.prods.map(p => '<div class="kv"><span>' + esc(p.n) + '</span><span style="text-align:right">' + (p.precio === null ? '[A COMPLETAR]' : plata(p.precio)) + ' <span class="t2">· costo ' + (p.costo === null ? '[A COMPLETAR]' : plata(p.costo)) + '</span></span></div>').join('') + '</div>';
}
const mbSigno = n => !n ? '$ 0' : (n < 0 ? '– ' : '+ ') + plata(Math.abs(n));

/* ---------- Tarifas y acuerdos ---------- */
function mbTarifas(t) {
  const per = {}; t.lista.forEach(x => { const k = x.persona + '|' + x.rol; (per[k] = per[k] || []).push(x); });
  let h = mbBotones(t.url, [['tarifa', '+ Tarifa']]) + '<h2 class="sec">Vigentes</h2><div class="card">';
  h += Object.keys(per).map((k, i) => {
    const xs = per[k].slice().sort((a, b) => (a.desde < b.desde ? 1 : -1)), v = xs.filter(x => x.estado !== 'Anterior'), ab = S.mbAb === 't' + i, r = v[0] || xs[0];
    return '<button class="stf" data-mb="abrir" data-x="t' + i + '" aria-expanded="' + ab + '">' + mbFila(r.persona, r.rol, '<b style="font-variant-numeric:tabular-nums;white-space:nowrap">' + plata(r.monto) + (v.length > 1 ? ' +' + (v.length - 1) : '') + '</b>') + '</button>' +
      (ab ? '<div class="pdet">' + xs.map(x => '<div class="kv"><span>' + esc([x.tipo, x.desde ? 'desde ' + mbDia(x.desde) : 'sin fecha', x.show].filter(Boolean).join(' · ')) + (x.notas ? '<br>' + esc(x.notas) : '') + '</span><span style="white-space:nowrap;text-align:right">' + plata(x.monto) + '<br>' + mbChip(x.estado || 'Vigente', x.estado === 'Anterior' ? '' : 'ok') + '</span></div>').join('') + '<div class="accesos"><button data-mb="form" data-x="tarifa" data-p="' + esc(r.persona) + '" data-r="' + esc(r.rol) + '">Actualizar tarifa</button></div></div>' : ''); }).join('') || '<div class="t2">Sin tarifas cargadas.</div>';
  return h + '</div><h2 class="sec">Acuerdos</h2><div class="card">' + (t.acuerdos.map(a => mbA(a.url, mbFila(a.con + (a.tema ? ' · ' + a.tema : ''), a.txt + (a.notas ? ' · ' + a.notas : '') + ' · Por escrito: ' + (a.escrito || '[A COMPLETAR]'), a.estado ? mbChip(a.estado, a.estado === 'Vigente' ? 'ok' : a.estado === 'A confirmar' ? 'warn' : '') : ' '))).join('') || '<div class="t2">Sin acuerdos cargados.</div>') + '</div>';
}

/* ---------- Prensa y lanzamientos ---------- */
const mbPaso = p => mbChip(p.p + ': ' + (p.v || 'sin cargar').toLowerCase(), p.v === 'Listo' ? 'ok' : p.v === 'Falta' ? 'bad' : p.v === 'En curso' ? 'warn' : '');
function mbPrensa(p) {
  const hoy = hoyISO(), g = p.graf.filter(x => !x.fecha || x.fecha >= hoy);
  let h = mbBotones(p.url, [['prensa', '+ Nota o pedido']]) + '<h2 class="sec">Gráfica de los próximos shows</h2><div class="card">' + (g.map(x => {
    const tarde = x.hasta && x.hasta < hoy && !/^(Anunciado|Lo anuncia otro)$/.test(x.estado);
    return '<div class="stf" style="cursor:default;display:block;padding:10px 0"><div class="fila" style="justify-content:space-between">' + mbFila([x.id, x.n].filter(Boolean).join(' · '), [mbDia(x.fecha), x.hasta ? 'anunciar antes del ' + mbDia(x.hasta) : '', x.dis ? 'diseña ' + x.dis : ''].filter(Boolean).join(' · '), mbChip(x.estado || 'Sin estado', tarde ? 'bad' : x.estado === 'Anunciado' ? 'ok' : '')) + '</div><div class="chs" style="margin:8px 0 0;justify-content:flex-start">' + x.piezas.map(mbPaso).join('') + '</div>' + (x.url ? '<div class="accesos"><a href="' + esc(x.url) + '" target="_blank" rel="noopener">Abrir carpeta</a></div>' : '') + '</div>'; }).join('') || '<div class="t2">Sin shows próximos cargados.</div>') + '</div>';
  h += '<h2 class="sec">Lanzamientos</h2><div class="card">' + (p.lanz.map(x => '<div class="stf" style="cursor:default;display:block;padding:10px 0"><div class="fila" style="justify-content:space-between">' + mbFila(x.t, [x.formato, mbDia(x.fecha), x.sello].filter(Boolean).join(' · '), x.estado ? mbChip(x.estado, x.estado === 'Publicado' ? 'ok' : 'warn') : ' ') + '</div>' + (x.estado === 'Publicado' && !x.pasos.some(y => y.v) ? '' : '<div class="chs" style="margin:8px 0 0;justify-content:flex-start">' + x.pasos.map(mbPaso).join('') + '</div>') + (x.notas ? '<div class="t2" style="margin-top:6px">' + esc(x.notas) + '</div>' : '') + '</div>').join('') || '<div class="t2">Sin lanzamientos cargados.</div>') + '</div>';
  h += '<h2 class="sec">Prensa</h2><div class="card">' + (p.lista.map(x => mbA(x.url, mbFila(x.medio, [mbDia(x.fecha), x.tipo, x.tema].filter(Boolean).join(' · '), x.estado ? mbChip(x.estado, /^(Publicado|Entregado)$/.test(x.estado) ? 'ok' : x.estado === 'Caído' ? '' : 'warn') : ' '))).join('') || '<div class="t2">Sin notas cargadas.</div>') + '</div>';
  return h + (p.cont.length ? '<h2 class="sec">Contactos</h2><div class="card">' + p.cont.map(x => { const t = mbFila(x.n || x.emp, [x.n ? x.emp : '', x.rol, x.mail].filter(Boolean).join(' · '), x.mail ? '<span class="t2">Mail ›</span>' : ' '); return x.mail ? '<a class="stf" style="text-decoration:none" href="mailto:' + esc(x.mail) + '">' + t + '</a>' : '<div class="stf">' + t + '</div>'; }).join('') + '</div>' : '');
}

/* ---------- Cargas ---------- */
const mbIn = (id, t, tipo, v, extra) => '<div><label for="mb_' + id + '">' + t + '</label><input id="mb_' + id + '" type="' + (tipo || 'text') + '" value="' + esc(v === null || v === undefined ? '' : v) + '" autocomplete="off" ' + (extra || '') + '></div>';
const mbSel = (id, t, xs, v) => '<div><label for="mb_' + id + '">' + t + '</label><select id="mb_' + id + '">' + xs.map(x => { const [a, b] = Array.isArray(x) ? x : [x, x]; return '<option value="' + esc(a) + '"' + (a === v ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>';
const MB_NUM = 'inputmode="numeric" maxlength="14"';
/** Shows para cargar ventas: los de la planilla y los de la Base que todavía no están ahí. */
function mbShows(m) {
  const ids = new Set(m.shows.map(x => x.id).filter(Boolean)), out = m.shows.slice().reverse().map(x => [x.n, x.n]);
  const nuevos = S.datos.fechas.concat(S.datos.fin && S.datos.fin.shows || []).filter(f => f.artista === S.mbArt && f.fecha && !ids.has(f.id) && diasA(f) <= 7 && diasA(f) >= -30).map(f => { const n = (f.venue || f.evento || f.id) + ' ' + f.fecha.slice(8, 10) + '/' + f.fecha.slice(5, 7); return [n, n + ' (nuevo)', f.id, f.fecha]; }).filter(x => !out.some(y => y[0].toLowerCase() === x[0].toLowerCase()));
  return nuevos.concat(out);
}
function mbForm(d) {
  const q = S.mbF, m = d.merch, abierto = (S.mbAb || '').slice(1), P = S.mbPre || {};
  let t = '', c = '';
  if (q === 'venta') { t = 'Venta de merch'; c = mbSel('show', 'Show', mbShows(m), abierto) + '<div class="grid2">' + mbSel('tipo', 'Qué fue', ['Venta', 'Regalo', 'Robo']) + mbSel('producto', 'Producto', m.prods.map(p => p.n)) + mbSel('talle', 'Talle', [['', 'Sin talle'], 'S', 'M', 'L', 'XL', 'XXL']) + mbSel('color', 'Color', [['', 'Sin aclarar'], 'Negro', 'Blanco', 'Gris', 'Gris oscuro', 'Rojo', 'Marrón desierto']) + mbIn('cantidad', 'Cantidad', 'text', '1', MB_NUM) + mbIn('total', 'Total cobrado', 'text', '', MB_NUM) + '</div>' + mbSel('moneda', 'Moneda', [['ARS', 'Pesos argentinos'], ['UYU', 'Pesos uruguayos'], ['USD', 'Dólares']]) + mbIn('notas', 'Notas (opcional)', 'text', '', 'maxlength="200"'); }
  if (q === 'cobro') { const x = m.shows.find(y => y.n === abierto) || {}; t = 'Lo cobrado · ' + abierto; c = '<div class="t2">Vendido según lo cargado: ' + plata(x.vendido) + '</div><div class="grid2">' + mbIn('ef', 'Efectivo', 'text', x.ef, MB_NUM) + mbIn('quien', 'Quién lo tiene', 'text', x.quien, 'maxlength="60"') + mbIn('tr', 'Transferencias', 'text', x.tr, MB_NUM) + mbIn('cuenta', 'A qué cuenta', 'text', x.cuenta, 'maxlength="60"') + '</div>' + mbSel('pagada', 'Comisión pagada', [['', 'Sin aclarar'], 'Sí', 'No'], x.pagada); }
  if (q === 'proveedor') { t = 'Cuenta del proveedor'; const tp = S.mbTipoP || 'Pago'; c = '<div class="seg" role="group" aria-label="Tipo">' + ['Pago', 'Compra'].map(x => '<button data-mb="tipoP" data-x="' + x + '" aria-pressed="' + (tp === x) + '" class="' + (tp === x ? 'on' : '') + '">' + x + '</button>').join('') + '</div>' + mbIn('fecha', 'Fecha', 'date', hoyISO()) + mbIn('det', 'Detalle', 'text', '', 'maxlength="120"') + (tp === 'Pago' ? mbIn('pago', 'Cuánto se pagó', 'text', '', MB_NUM) : mbSel('rubro', 'Qué se compró', ['Remera', 'Gorra', 'Buzo', 'Sticker', 'Púa']) + '<div class="grid2">' + mbIn('cantidad', 'Cantidad', 'text', '', MB_NUM) + mbIn('costo', 'Costo por unidad', 'text', '', MB_NUM) + '</div>'); }
  if (q === 'tarifa') { t = P.p ? 'Actualizar tarifa' : 'Tarifa nueva'; c = '<div class="grid2">' + mbIn('persona', 'Persona', 'text', P.p, 'maxlength="60"') + mbIn('rol', 'Rol', 'text', P.r, 'maxlength="60"') + mbSel('tipo', 'Por qué se paga', ['Show', 'Ensayo', 'Show y ensayos', 'Gira por día', 'Mensual']) + mbIn('monto', 'Monto en pesos', 'text', '', MB_NUM) + mbIn('desde', 'Desde', 'date', hoyISO()) + mbIn('show', 'Show (opcional)', 'text', '', 'maxlength="60"') + '</div>' + mbIn('notas', 'Notas (opcional)', 'text', '', 'maxlength="200"') + '<p class="t2">La anterior no se borra: queda en el historial de la persona.</p>'; }
  if (q === 'prensa') { t = 'Nota o pedido de prensa'; c = mbIn('medio', 'Medio', 'text', '', 'maxlength="80"') + '<div class="grid2">' + mbIn('fecha', 'Fecha', 'date', hoyISO()) + mbSel('tipo', 'Tipo', ['Nota', 'Entrevista', 'Reseña', 'Radio', 'TV o streaming', 'Pedido de material']) + mbSel('estado', 'Estado', ['Contactado', 'Confirmado', 'Entregado', 'Publicado', 'Caído']) + mbIn('contacto', 'Contacto', 'text', '', 'maxlength="120"') + '</div>' + mbIn('tema', 'Tema', 'text', '', 'maxlength="160"') + mbIn('url', 'Link (opcional)', 'url', '', 'maxlength="1500"') + mbIn('notas', 'Notas (opcional)', 'text', '', 'maxlength="300"'); }
  return '<button class="volver" data-mb="cancelar">‹ ' + MB_TABS.find(x => x[0] === S.mbTab)[1] + '</button><h2>' + esc(t) + '</h2><div class="card">' + c + '</div><div class="guardar"><button class="btn" data-mb="cancelar">Cancelar</button><button class="btn p" data-mb="guardar">Guardar</button></div>';
}
/** "$ 1.250.000" → 1250000. null si no es un número entero. */
const mbNumero = s => { s = String(s).replace(/[$\s]/g, ''); if (s === '') return ''; return /^\d+$/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : null; };

async function mbGuardar() {
  const q = S.mbF, d = S.mb[S.mbArt], v = {}; document.querySelectorAll('[id^="mb_"]').forEach(x => { v[x.id.slice(3)] = x.value.trim(); });
  const mal = (k, msg) => { marcarFalta(['#mb_' + k], msg); return true; };
  const num = (k, falta) => { const n = mbNumero(v[k]); if (n === null) return mal(k, 'Poné solo números, sin centavos.'); if (falta && !n) return mal(k, falta); v[k] = n; return false; };
  let desc = '', base;
  if (q === 'venta') {
    if (num('cantidad', 'Poné cuántas fueron.')) return; if (v.tipo === 'Venta') { if (num('total', 'Poné cuánto se cobró en total.')) return; } else v.total = '';
    const s = mbShows(d.merch).find(x => x[0] === v.show); if (!s) { mal('show', 'Elegí el show.'); return; } if (s[2]) { v.id = s[2]; v.fecha = s[3]; } desc = v.tipo + ' ' + v.cantidad + ' ' + v.producto + ' · ' + v.show;
  }
  if (q === 'cobro') { if (num('ef') || num('tr')) return; v.show = S.mbAb.slice(1); const x = d.merch.shows.find(y => y.n === v.show); base = { ef: x.ef, quien: x.quien, tr: x.tr, cuenta: x.cuenta, pagada: x.pagada }; desc = 'cobrado en ' + v.show; }
  if (q === 'proveedor') { v.tipo = S.mbTipoP || 'Pago'; if (!v.det) { mal('det', 'Poné de qué fue.'); return; } if (v.tipo === 'Pago' ? num('pago', 'Poné cuánto se pagó.') : num('cantidad', 'Poné cuántas fueron.') || num('costo', 'Poné el costo por unidad.')) return; desc = v.tipo + ' al proveedor · ' + v.det; }
  if (q === 'tarifa') { if (!v.persona) { mal('persona', 'Poné la persona.'); return; } if (!v.rol) { mal('rol', 'Poné el rol.'); return; } if (num('monto', 'Poné el monto.')) return; if (!v.desde) { mal('desde', 'Poné desde cuándo corre.'); return; } desc = 'tarifa de ' + v.persona; }
  if (q === 'prensa') { if (!v.medio) { mal('medio', 'Poné el medio.'); return; } if (v.url && !/^https?:\/\/\S+$/i.test(v.url)) { mal('url', 'El link tiene que empezar con https://'); return; } desc = 'prensa · ' + v.medio; }
  const op = { uid: uid(), tipo: 'mb', artista: S.mbArt, que: q, v: v }; if (base) op.base = base;
  S.mbF = ''; S.mbPre = null; window.scrollTo(0, 0); await encolar(op, S.mbArt + ' · ' + desc); toast('Guardado.');
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-mb]'); if (!t || !S.datos || !S.datos.yo.esTano) return;
  const a = t.dataset.mb, x = t.dataset.x; S.mbRev = S.mbRev || 0;
  if (a === 'art') { S.mbArt = x; S.mbF = ''; S.mbAb = ''; S.mbMsg = ''; try { localStorage.setItem('mbArt', x); } catch (e) {} render(); cargarMb(); return; }
  if (a === 'tab') { S.mbTab = x; S.mbF = ''; S.mbAb = ''; render(); return; }
  if (a === 'actualizar') { cargarMb(true); return; }
  if (a === 'abrir') { S.mbAb = S.mbAb === x ? '' : x; render(); return; }
  if (a === 'form') { S.mbF = x; S.mbRev++; S.mbPre = t.dataset.p ? { p: t.dataset.p, r: t.dataset.r } : null; render(); window.scrollTo(0, 0); return; }
  if (a === 'tipoP') { S.mbTipoP = x; S.mbRev++; render(); return; }
  if (a === 'cancelar') { S.mbF = ''; S.mbPre = null; render(); return; }
  if (a === 'guardar') { await mbGuardar(); return; }
  if (a === 'copiar') { try { await navigator.clipboard.writeText(x); toast('Link copiado.'); } catch (e) { toast('No pude copiar el link.'); } return; }
  if (a === 'vig') { const c = S.mb[S.mbArt].archivos.carpetas.find(y => y.id === x), f = c && c.files.find(y => y.id === t.dataset.y); await encolar({ uid: uid(), tipo: 'mb', artista: S.mbArt, que: 'vigente', v: { carpeta: x, archivo: t.dataset.y } }, S.mbArt + ' · ' + (f ? 'vigente: ' + f.n : 'sin vigente en ' + c.n)); }
});
