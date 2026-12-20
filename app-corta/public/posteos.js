/* Corta · Posteos programados (sección propia, con su calendario aparte del de las fechas).
 * - Cada posteo: día y hora, cuenta, formato, copy, colaboradores, responsable, show relacionado (opcional), imágenes, link al material y notas.
 * - Lo ve y carga todo el equipo. Editan o borran Tano, quien lo cargó o el responsable; "Publicado" lo marca cualquiera.
 * - Funciona sin señal: lo cargado se ve con "⏳ sin subir" y se sube solo. Las imágenes suben de a una.
 * - En Hoy aparece solo si ese día hay algo para postear.
 */
const FORMATOS_P = ['Post', 'Carrusel', 'Reel', 'Historia'];
const MAX_COPY = 2200; // límite de Instagram

/* ---------- Vista con lo pendiente aplicado ---------- */
function posteosVista() {
  const base = ((S.datos && S.datos.posteos) || []).map(p => Object.assign({}, p, { imgs: p.imgs.slice() }));
  const yo = S.datos.yo.nombre;
  S.cola.forEach(o => {
    const op = o.op;
    if (op.tipo === 'posteo' && op.accion === 'crear') base.push(Object.assign({ id: op.cid, nuevo: true, estado: 'Programado', quien: yo, rev: 0, imgs: [], mini: '', link: '' }, op.datos));
    const ref = ((S.datos.posteos || {}).cids || {})[op.post] || op.post;
    const p = (op.tipo === 'posteo' || op.tipo === 'posteoImg') && op.accion !== 'crear' ? base.find(x => x.id === ref) : null;
    if (!p) return;
    p.pend = true;
    if (op.tipo === 'posteo' && op.accion === 'editar') Object.assign(p, op.cambios);
    if (op.tipo === 'posteo' && op.accion === 'estado') { p.estado = op.v; if (op.link != null) p.link = op.link; }
    if (op.tipo === 'posteo' && op.accion === 'borrar') p.estado = 'Cancelado';
    if (op.tipo === 'posteoImg' && op.accion === 'agregar') { p.imgs.push('local:' + op.uid); if (!p.mini) p.mini = op.mini; }
    if (op.tipo === 'posteoImg' && op.accion === 'quitar') p.imgs = p.imgs.filter(u => u !== op.url);
  });
  return base.sort((a, b) => ((a.fecha || '9999') + (a.hora || '')).localeCompare((b.fecha || '9999') + (b.hora || '')));
}
const puedeEditarPost = p => p.nuevo || S.datos.yo.esTano || [p.quien, p.resp].some(n => mismaPersona(n, S.datos.yo.nombre));
const atrasado = p => p.estado === 'Programado' && p.fecha && p.fecha < hoyISO();
const miniSrc = p => p.mini ? 'data:image/jpeg;base64,' + p.mini : '';
const urlImg = u => String(u).split('#')[0];

/* ---------- Piezas ---------- */
function chipPost(p) {
  if (p.estado === 'Publicado') return '<span class="chip ok">Publicado</span>';
  if (p.estado === 'Cancelado') return '<span class="chip">Cancelado</span>';
  if (atrasado(p)) return '<span class="chip bad">Sin publicar</span>';
  return '<span class="chip warn">Programado</span>';
}
function filaPost(p) {
  const m = miniSrc(p);
  return '<button class="post tap" data-po="ver" data-id="' + esc(p.id) + '">' +
    (m ? '<img class="mini" alt="" src="' + m + '">' : '<span class="mini vacia" aria-hidden="true">' + (p.imgs.length ? '⋯' : 'Sin imagen') + '</span>') +
    '<span class="cu"><b>' + esc((p.hora ? p.hora + ' · ' : '') + (p.cuenta || 'Sin cuenta')) + '</b><span class="cp">' + esc((p.copy || 'Sin copy').split('\n')[0]) + '</span>' +
    '<span class="chs">' + chipPost(p) + '<span class="chip">' + esc(p.formato || 'Post') + '</span>' + (p.imgs.length > 1 ? '<span class="chip">' + p.imgs.length + ' imágenes</span>' : '') +
    (p.nuevo || p.pend ? '<span class="chip n">⏳ sin subir</span>' : '') + '</span></span></button>';
}
const diaLargo = iso => { const d = fechaDe(iso); return d ? DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()] : 'Sin fecha'; };

/** Tarjeta para Hoy: solo si ese día hay posteos programados. */
function cardPosteosDia(iso) {
  const ps = posteosVista().filter(p => p.fecha === iso && p.estado === 'Programado');
  if (!ps.length) return '';
  return '<h2 class="sec">Para postear ' + (iso === hoyISO() ? 'hoy' : 'el ' + esc(diaLargo(iso))) + '</h2><div class="card posts">' + ps.map(filaPost).join('') + '</div>';
}

/* ---------- Sección Posteos ---------- */
function vistaPosteos() {
  if (S.ped) return formPost();
  if (ancho()) { // PC: lista a la izquierda, detalle a la derecha (como Fechas)
    const ps = posteosVista(); if (!S.post || !ps.some(p => p.id === S.post)) { const p0 = ps.find(p => p.fecha >= hoyISO() && p.estado !== 'Cancelado') || ps[0]; S.post = p0 ? p0.id : null; }
    return '<div class="split"><div>' + listaPosteos() + '</div><div class="det">' + (S.post ? detallePost() : '<div class="vacio">Elegí un posteo.</div>') + '</div></div>';
  }
  return '<div class="col-post">' + (S.post ? detallePost() : listaPosteos()) + '</div>';
}
function listaPosteos() {
  const ps = posteosVista(), hoy = hoyISO();
  let h = '<div class="fila-buscar"><div class="seg" style="flex:1;margin:0">' + [['', 'Próximos'], ['cal', 'Calendario'], ['grilla', 'Grilla']].map(x => '<button data-po="modo" data-x="' + x[0] + '" class="' + ((S.pModo || '') === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
    '<button class="btn p" data-po="nuevo" aria-label="Programar un posteo">+ Nuevo</button></div>';
  if (S.pModo === 'cal') return h + calPosteos(ps);
  if (S.pModo === 'grilla') return h + grillaPosteos(ps);
  const atras = ps.filter(atrasado), vienen = ps.filter(p => p.fecha >= hoy && p.estado !== 'Cancelado'), sin = ps.filter(p => !p.fecha && p.estado === 'Programado');
  if (atras.length) h += '<h2 class="sec mal">Atrasados sin publicar</h2><div class="card posts">' + atras.map(filaPost).join('') + '</div>';
  let dia = '';
  vienen.forEach(p => {
    if (p.fecha !== dia) { if (dia) h += '</div>'; dia = p.fecha; h += '<h2 class="sec">' + (p.fecha === hoy ? 'Hoy' : esc(diaLargo(p.fecha))) + '</h2><div class="card posts">'; }
    h += filaPost(p);
  });
  if (dia) h += '</div>';
  if (sin.length) h += '<h2 class="sec">Sin fecha</h2><div class="card posts">' + sin.map(filaPost).join('') + '</div>';
  if (!atras.length && !vienen.length && !sin.length) h += '<div class="vacio">No hay posteos programados. Tocá <b>+ Nuevo</b> para dejar uno listo con copy, imagen y colaboradores.</div>';
  return h;
}

function calPosteos(ps) {
  if (!S.pMes) S.pMes = hoyISO().slice(0, 7);
  const [y, m] = S.pMes.split('-').map(Number), n = new Date(y, m, 0).getDate(), hueco = (new Date(y, m - 1, 1).getDay() + 6) % 7, hoy = hoyISO();
  const iso = d => S.pMes + '-' + String(d).padStart(2, '0'), de = {};
  ps.filter(p => p.fecha && p.estado !== 'Cancelado').forEach(p => (de[p.fecha] = de[p.fecha] || []).push(p));
  let h = '<div class="card cal"><div class="cmes"><button class="icono" data-po="mes" data-x="-1" aria-label="Mes anterior">‹</button><div class="t1">' + MESES[m - 1] + ' ' + y + '</div><button class="icono" data-po="mes" data-x="1" aria-label="Mes siguiente">›</button></div><div class="grilla">' +
    ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => '<span class="ds">' + d + '</span>').join('') + '<span></span>'.repeat(hueco);
  for (let d = 1; d <= n; d++) {
    const k = iso(d), xs = de[k] || [];
    h += '<button data-po="dia" data-x="' + k + '" class="' + [k === hoy ? 'hoyd' : '', k === S.pDia ? 'on' : '', k < hoy ? 'pas' : '', xs.length ? 'con' : ''].filter(Boolean).join(' ') + '" aria-label="' + esc(d + ' de ' + MESES[m - 1] + (xs.length ? ': ' + xs.length + ' posteo' + (xs.length > 1 ? 's' : '') : '')) + '"><b>' + d + '</b><span class="pts">' +
      xs.slice(0, 3).map(p => '<i style="--c:' + colorCat(p.cuenta || '') + '" class="' + (p.estado === 'Publicado' ? '' : 'aconf') + '"></i>').join('') + '</span></button>';
  }
  const cuentas = [...new Set(ps.filter(p => (p.fecha || '').slice(0, 7) === S.pMes && p.estado !== 'Cancelado').map(p => p.cuenta || ''))];
  h += '</div><div class="ley">' + cuentas.map(c => '<span><i style="--c:' + colorCat(c) + '"></i>' + esc(c || 'Sin cuenta') + '</span>').join('') + (cuentas.length ? '<span><i class="aconf" style="--c:var(--mut)"></i>Sin publicar</span>' : '') + '</div>' +
    (S.pMes !== hoy.slice(0, 7) ? '<button class="btn s" data-po="mesHoy" style="margin-top:10px">Volver a este mes</button>' : '') + '</div>';
  const dias = S.pDia ? [S.pDia] : Object.keys(de).filter(k => k.slice(0, 7) === S.pMes).sort();
  const l = dias.map(k => (de[k] || []).length ? '<h2 class="sec">' + esc(diaLargo(k)) + '</h2><div class="card posts">' + de[k].map(filaPost).join('') + '</div>' : '').join('');
  return h + (l || '<div class="vacio">' + (S.pDia ? 'Nada programado el ' + esc(diaLargo(S.pDia)) + '.' : 'No hay posteos en ' + MESES[m - 1] + '.') + '</div>');
}

function detallePost() {
  const p = posteosVista().find(x => x.id === S.post);
  if (!p) { S.post = null; return vistaPosteos(); }
  const f = p.show && S.datos.fechas.find(x => x.id === p.show), m = miniSrc(p), ed = puedeEditarPost(p);
  let h = (ancho() ? '' : '<button class="volver" data-po="cerrar">‹ Posteos</button>') +
    '<div class="cab">' + avatar(p.cuenta || '?', 54) + '<div><h2>' + esc(p.cuenta || 'Sin cuenta') + '</h2><div class="t2">' + esc(diaLargo(p.fecha) + (p.hora ? ' · ' + p.hora : '') + ' · ' + (p.formato || 'Post')) + '</div></div></div>' +
    '<div class="chs">' + chipPost(p) + (p.nuevo || p.pend ? '<span class="chip n">⏳ sin subir</span>' : '') + '</div>';
  if (m || p.imgs.length) h += '<div class="card imgs">' + (m ? '<img class="grande" alt="Imagen del posteo" src="' + m + '">' : '') +
    '<div class="links">' + p.imgs.map((u, k) => /^local:/.test(u) ? '<span class="chip n">Imagen ' + (k + 1) + ' ⏳</span>' : '<a href="' + esc(urlImg(u)) + '" target="_blank" rel="noopener">Abrir imagen ' + (k + 1) + '</a>').join('') + '</div></div>';
  else h += '<div class="banner">Sin imagen cargada.' + (ed ? ' <button class="btn s" data-po="editar">Cargar</button>' : '') + '</div>';
  h += '<h2 class="sec">Copy</h2><div class="card"><div class="copy">' + (esc(p.copy) || '<span class="t2">Sin copy</span>') + '</div>' +
    (p.copy ? '<div class="t2" style="margin-top:8px">' + p.copy.length + ' / ' + MAX_COPY + ' caracteres</div><button class="btn ancho" data-po="copiar" style="margin-top:10px">Copiar copy</button>' : '') + '</div>';
  h += '<div class="card">' + kv('Colaboradores', p.colab) + kv('Responsable', p.resp || 'Sin asignar') + kv('Show', f ? f.artista + ' · ' + (f.venue || 'a confirmar') + ' · ' + fechaCorta(f) + (p.anuncio ? ' · es el anuncio' : '') : p.show) + kv('Cargó', p.quien) + kv('Notas', p.notas) + '</div>';
  if (p.colab) h += '<button class="btn ancho" data-po="copiarColab">Copiar colaboradores</button>';
  h += '<div class="links">' + (p.material ? '<a href="' + esc(p.material) + '" target="_blank" rel="noopener">Material</a>' : '') + (p.link ? '<a href="' + esc(p.link) + '" target="_blank" rel="noopener">Ver publicado</a>' : '') + (f ? '<button class="btn" data-show="' + esc(f.id) + '">Ir al show</button>' : '') + '</div>';
  h += '<div class="guardar">' + (p.estado === 'Programado' ? '<button class="btn p" data-po="publicado">Marcar publicado</button>' : '<button class="btn" data-po="reprogramar">Volver a programado</button>') + (ed ? '<button class="btn" data-po="editar">Editar</button>' : '') + '</div>';
  if (ed && p.estado !== 'Cancelado') h += '<div class="zona-borrar"><button class="btn peligro ancho" data-po="borrar">' + (p.nuevo ? 'Descartar' : 'Borrar posteo') + '</button>' + (p.nuevo ? '' : '<p class="t2">Queda como Cancelado en la pestaña Posteos de la Base.</p>') + '</div>';
  return h;
}

/* ---------- Formulario ---------- */
function abrirFormPost(p) {
  const d = p ? { fecha: p.fecha, hora: p.hora, cuenta: p.cuenta, formato: p.formato, copy: p.copy, colab: p.colab, resp: p.resp, show: p.show, material: p.material, notas: p.notas, anuncio: !!p.anuncio }
    : { fecha: S.pDia || hoyISO(), hora: '', cuenta: '', formato: 'Post', copy: '', colab: '', resp: S.datos.yo.nombre, show: '', material: '', notas: '', anuncio: false };
  S.ped = { id: p ? p.id : '', base: p ? p.rev : null, orig: Object.assign({}, d), v: d, nuevas: [], quitar: [], imgs: p ? p.imgs.slice() : [], rev: 1 };
  const b = !p && borradorLeer('borradorPost');
  if (b && Object.keys(b).some(k => k !== 'fecha' && k !== 'formato' && k !== 'resp' && String(b[k] || '').trim())) {
    Object.assign(S.ped.v, b);
    setTimeout(() => toast('Seguís con el posteo que habías empezado (sin las imágenes).', () => { borradorGuardar('borradorPost', null); S.ped.v = Object.assign({}, S.ped.orig); S.ped.rev++; render(); }, 'Empezar de cero'), 50);
  }
  render(); window.scrollTo(0, 0);
}
function leerFormPost() {
  const v = S.ped.v, q = id => $('#' + id);
  [['fecha', 'pF'], ['hora', 'pH'], ['cuenta', 'pC'], ['formato', 'pFo'], ['copy', 'pCo'], ['colab', 'pCl'], ['resp', 'pR'], ['show', 'pS'], ['material', 'pM'], ['notas', 'pN']].forEach(x => { if (q(x[1])) v[x[0]] = q(x[1]).value; });
  if (q('pAn')) v.anuncio = !!v.show && q('pAn').checked;
}
function formPost() {
  const e = S.ped, v = e.v, cuentas = [...new Set(['Corta Producciones'].concat(S.datos.fechas.map(f => f.artista), posteosVista().map(p => p.cuenta)).filter(Boolean))];
  const eq = [...new Set((S.datos.equipo || []).concat(S.datos.yo.nombre, v.resp ? [v.resp] : []))];
  const fs = S.datos.fechas.filter(f => !f.nuevo && (diasA(f) === null || diasA(f) >= -7));
  const op = (val, t, sel) => '<option value="' + esc(val) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>';
  const imgs = e.imgs.filter(u => e.quitar.indexOf(u) < 0);
  let h = '<div class="alta"><button class="volver" data-po="cancelar">‹ ' + (e.id ? 'Posteo' : 'Posteos') + '</button><h2 class="tit-alta">' + (e.id ? 'Editar posteo' : 'Nuevo posteo') + '</h2><div class="card">' +
    '<div class="r2i"><div><label for="pF">Día</label><input id="pF" type="date" value="' + esc(v.fecha) + '"></div><div><label for="pH">Hora</label><input id="pH" type="time" value="' + esc(v.hora) + '"></div></div>' +
    '<label for="pC">Cuenta</label><input id="pC" list="pCs" value="' + esc(v.cuenta) + '" placeholder="Dónde se publica" autocomplete="off"><datalist id="pCs">' + cuentas.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist>' +
    '<div class="r2i"><div><label for="pFo">Formato</label><select id="pFo">' + FORMATOS_P.map(x => op(x, x, v.formato === x)).join('') + '</select></div>' +
    '<div><label for="pR">Responsable</label><select id="pR">' + op('', 'Sin asignar', !v.resp) + eq.map(n => op(n, n, n === v.resp)).join('') + '</select></div></div>' +
    '<label for="pCo">Copy <span class="opc" id="pCuenta">' + (v.copy || '').length + ' / ' + MAX_COPY + '</span></label><textarea id="pCo" rows="7" maxlength="' + MAX_COPY + '" placeholder="Texto del posteo, con hashtags y menciones">' + esc(v.copy) + '</textarea>' +
    '<label for="pCl">Colaboradores</label><input id="pCl" value="' + esc(v.colab) + '" placeholder="@cuenta1, @cuenta2" autocomplete="off" autocapitalize="off">' +
    '<label for="pS">Show relacionado <span class="opc">(opcional)</span></label><select id="pS">' + op('', 'Ninguno', !v.show) + fs.map(f => op(f.id, f.artista + ' · ' + (f.venue || 'a confirmar') + ' · ' + fechaCorta(f), v.show === f.id)).join('') + '</select>' +
    '<label class="tilde"><input type="checkbox" id="pAn"' + (v.anuncio ? ' checked' : '') + '> Es el anuncio de este show <span class="opc">(al publicarlo se marca Anunciado)</span></label></div>';
  h += '<h2 class="sec">Imágenes</h2><div class="card"><div class="tiras">' +
    imgs.map(u => '<span class="tim">' + (/^local:/.test(u) ? '<span class="mini vacia">⏳</span>' : '<a class="mini vacia" href="' + esc(urlImg(u)) + '" target="_blank" rel="noopener">Ver</a>') + '<button class="btn s peligro" data-po="sacarImg" data-u="' + esc(u) + '" aria-label="Sacar imagen">✕</button></span>').join('') +
    e.nuevas.map((x, k) => '<span class="tim"><img class="mini" alt="" src="data:image/jpeg;base64,' + x.mini + '"><button class="btn s peligro" data-po="sacarNueva" data-k="' + k + '" aria-label="Sacar imagen">✕</button></span>').join('') +
    '</div><label class="subir btn">+ Agregar imágenes<input id="pImg" type="file" accept="image/*" multiple aria-label="Agregar imágenes"></label>' +
    '<div class="t2" style="margin-top:8px">Se guardan en alta calidad en la carpeta "Posteos (app)" de Drive. Para videos, pegá el link abajo.</div>' +
    '<label for="pM">Link al material <span class="opc">(Drive, video, carpeta)</span></label><input id="pM" value="' + esc(v.material) + '" placeholder="https://" autocomplete="off" autocapitalize="off" inputmode="url">' +
    '<label for="pN">Notas</label><input id="pN" value="' + esc(v.notas) + '" autocomplete="off"></div>';
  h += '<p class="t2 nota-alta">El día del posteo aparece en Hoy y le llega un mail al responsable (ese día y el anterior). Sin señal queda guardado en el teléfono.</p>' +
    '<div class="guardar"><button class="btn" data-po="cancelar">Cancelar</button><button class="btn p" data-po="guardar">Guardar posteo</button></div></div>';
  return h;
}

/** Imagen → base64 JPEG del tamaño pedido (alta calidad para publicar; miniatura para verla sin señal). */
async function imgB64(file, max, q) {
  const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(file); });
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q).split(',')[1];
}

async function guardarPost(btn) {
  leerFormPost();
  const e = S.ped, v = Object.assign({}, e.v);
  ['cuenta', 'colab', 'material', 'notas', 'hora'].forEach(k => { v[k] = String(v[k] || '').trim(); });
  if (!v.cuenta) { marcarFalta(['#pC'], 'Poné en qué cuenta se publica.'); return; }
  const fA = v.anuncio && S.datos.fechas.find(f => f.id === v.show);
  if (fA && fA.estado !== 'Confirmado') toast('Ojo: ' + (fA.venue || fA.id) + ' todavía está ' + (fA.estado || 'a confirmar').toLowerCase() + '. No anuncies antes de que se confirme.');
  if (btn) btn.disabled = true;
  let ref = e.id;
  const titulo = (v.cuenta || '') + ' · ' + (v.fecha ? diaLargo(v.fecha) : 'sin fecha') + (v.hora ? ' ' + v.hora : '');
  if (!e.id) {
    ref = cidNuevo();
    await encolar({ uid: uid(), tipo: 'posteo', accion: 'crear', cid: ref, datos: v }, 'Posteo nuevo · ' + titulo);
  } else {
    const cambios = {}; Object.keys(v).forEach(k => { if (String(v[k] || '') !== String(e.orig[k] || '')) cambios[k] = v[k]; });
    const creado = S.cola.find(o => o.op.tipo === 'posteo' && o.op.accion === 'crear' && o.op.cid === e.id);
    const yaEd = S.cola.find(o => o.op.tipo === 'posteo' && o.op.accion === 'editar' && o.op.post === e.id);
    if (!Object.keys(cambios).length) { /* nada que mandar */ }
    else if (creado) { creado.op.datos = Object.assign({}, creado.op.datos, cambios); creado.desc = 'Posteo nuevo · ' + titulo; await DB.encolar(creado); S.cola = await DB.cola(); } // todavía no subió: se corrige el alta
    else if (yaEd) { yaEd.op.cambios = Object.assign({}, yaEd.op.cambios, cambios); await DB.encolar(yaEd); S.cola = await DB.cola(); sincronizar(); } // se junta con la edición que espera
    else await encolar({ uid: uid(), tipo: 'posteo', accion: 'editar', post: e.id, base: e.base, cambios: cambios }, 'Editar posteo ' + e.id + ' · ' + titulo);
  }
  for (const u of e.quitar) await encolar({ uid: uid(), tipo: 'posteoImg', accion: 'quitar', post: ref, url: u, mini: '' }, 'Sacar imagen de ' + titulo);
  for (const x of e.nuevas) await encolar({ uid: uid(), tipo: 'posteoImg', accion: 'agregar', post: ref, b64: x.b64, mime: 'image/jpeg', mini: x.mini }, 'Imagen para ' + titulo, true);
  if (!e.id) borradorGuardar('borradorPost', null);
  S.ped = null; S.post = ref;
  toast(navigator.onLine ? 'Posteo guardado. Subiendo…' : 'Posteo guardado en el teléfono. Se sube cuando haya señal.');
  render(); window.scrollTo(0, 0);
}

/** Subió bien: se sigue viendo con su ID definitivo hasta que bajen los datos nuevos. */
function posteoSubido(op, x) {
  const ps = S.datos.posteos = S.datos.posteos || [];
  if (op.tipo === 'posteo' && op.accion === 'crear' && x.id && !ps.some(p => p.id === x.id)) {
    ps.push(Object.assign({ id: x.id, estado: 'Programado', quien: S.datos.yo.nombre, rev: 1, imgs: [], mini: '', link: '' }, op.datos));
    if (S.post === op.cid) S.post = x.id;
  }
  if (op.tipo === 'posteoImg' && x.imgs) {
    const p = ps.find(y => y.id === op.post) || ps.find(y => y.id === (S.datos.posteos.cids || {})[op.post]);
    if (p) { p.imgs = x.imgs; if (!p.mini && op.mini) p.mini = op.mini; }
  }
  if (op.tipo === 'posteo' && op.accion === 'crear' && x.id) (ps.cids = ps.cids || {})[op.cid] = x.id;
}

/* ---------- Toques ---------- */
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-po]'); if (!t || !S.datos) return;
  const a = t.dataset.po, p = S.post && posteosVista().find(x => x.id === S.post);
  if (a === 'modo') { S.pModo = t.dataset.x; render(); }
  else if (a === 'mes') { const [y, m] = S.pMes.split('-').map(Number), d = new Date(y, m - 1 + Number(t.dataset.x), 1); S.pMes = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); S.pDia = ''; render(); }
  else if (a === 'mesHoy') { S.pMes = hoyISO().slice(0, 7); S.pDia = ''; render(); }
  else if (a === 'dia') { S.pDia = S.pDia === t.dataset.x ? '' : t.dataset.x; render(); }
  else if (a === 'ver') {
    if (S.vista !== 'posteos') { S.volverPost = S.vista; S.vista = 'posteos'; } else S.volverPost = '';
    S.post = t.dataset.id; history.pushState({ post: 1 }, ''); render(); window.scrollTo(0, 0);
  }
  else if (a === 'cerrar') history.back();
  else if (a === 'nuevo') { history.pushState({ post: 1 }, ''); abrirFormPost(null); }
  else if (a === 'anuncio') { // desde el pendiente Anunciado de un show
    const f = S.datos.fechas.find(x => x.id === t.dataset.x); if (!f) return;
    S.vista = 'posteos'; S.post = null; history.pushState({ post: 1 }, ''); abrirFormPost(null);
    Object.assign(S.ped.v, { show: f.id, anuncio: true, cuenta: S.ped.v.cuenta || f.artista }); S.ped.rev++; render();
  }
  else if (a === 'editar' && p) abrirFormPost(p);
  else if (a === 'cancelar') { if (!S.post) { borradorGuardar('borradorPost', null); history.back(); } else { S.ped = null; render(); } } // nuevo: Atrás lo cierra
  else if (a === 'guardar') await guardarPost(t);
  else if (a === 'copiar' && p) { try { await navigator.clipboard.writeText(p.copy); toast('Copy copiado.'); } catch (e) { prompt('Copiá el copy:', p.copy); } }
  else if (a === 'copiarColab' && p) { try { await navigator.clipboard.writeText(p.colab); toast('Colaboradores copiados.'); } catch (e) { prompt('Copiá:', p.colab); } }
  else if (a === 'publicado' && p) {
    const link = prompt('Link del posteo publicado (opcional):', '');
    if (link === null) return;
    await encolar({ uid: uid(), tipo: 'posteo', accion: 'estado', post: p.id, v: 'Publicado', link: link.trim() }, p.id.replace(/^n.*/, 'Posteo') + ' publicado · ' + (p.cuenta || ''));
    const fA = p.anuncio && p.show && S.datos.fechas.find(f => f.id === p.show), xA = fA && pendientes(fA).find(x => x.r === 'Anunciado');
    if (xA && !xA.ok) {
      await cambiarPend(fA, xA, { v: 'Resuelto', d: xA.d || 'Posteo ' + (p.cuenta || '') + (link.trim() ? ': ' + link.trim() : ''), resp: xA.resp, vence: xA.vence });
      toast('Publicado. ' + (fA.venue || fA.id) + ' quedó como Anunciado.', async () => {
        const y = pendientes(fA).find(x => x.r === 'Anunciado'); if (y && y.ok) await cambiarPend(fA, y, { v: 'No', d: xA.d, resp: y.resp, vence: y.vence });
        await encolar({ uid: uid(), tipo: 'posteo', accion: 'estado', post: p.id, v: 'Programado' }, (p.nuevo ? 'Posteo' : p.id) + ' vuelve a programado');
      });
    } else toast('Marcado como publicado.');
  }
  else if (a === 'reprogramar' && p) await encolar({ uid: uid(), tipo: 'posteo', accion: 'estado', post: p.id, v: 'Programado' }, (p.nuevo ? 'Posteo' : p.id) + ' vuelve a programado');
  else if (a === 'borrar' && p) {
    if (p.nuevo) {
      if (!confirm('¿Descartar este posteo? Todavía no se subió.')) return;
      for (const o of S.cola.filter(o => (o.op.tipo === 'posteo' && o.op.cid === p.id) || (o.op.post === p.id))) await DB.sacar(o.uid);
      S.cola = await DB.cola();
    } else {
      if (!confirm('¿Borrar el posteo de ' + (p.cuenta || '') + ' del ' + diaLargo(p.fecha) + '? Queda como Cancelado en la Base.')) return;
      await encolar({ uid: uid(), tipo: 'posteo', accion: 'borrar', post: p.id }, 'Borrar posteo ' + p.id + ' · ' + (p.cuenta || ''));
    }
    history.back();
  }
  else if (a === 'sacarImg') { leerFormPost(); S.ped.quitar.push(t.dataset.u); S.ped.rev++; render(); }
  else if (a === 'sacarNueva') { leerFormPost(); S.ped.nuevas.splice(+t.dataset.k, 1); S.ped.rev++; render(); }
});
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'pImg' || !S.ped) return;
  leerFormPost();
  const fs = [...ev.target.files].slice(0, 10);
  toast('Preparando ' + fs.length + (fs.length === 1 ? ' imagen…' : ' imágenes…'));
  for (const f of fs) { try { S.ped.nuevas.push({ b64: await imgB64(f, 2160, 0.9), mini: await imgB64(f, 240, 0.6) }); } catch (e) { toast('No pude leer ' + f.name); } }
  S.ped.rev++; render();
});
document.addEventListener('input', ev => { if (S.ped && !S.ped.id && ev.target.closest('.alta')) { leerFormPost(); borradorGuardar('borradorPost', S.ped.v); } });
document.addEventListener('input', ev => { if (ev.target.id === 'pCo') { const c = $('#pCuenta'); if (c) c.textContent = ev.target.value.length + ' / ' + MAX_COPY; } });
window.addEventListener('popstate', () => { if (S.vista === 'posteos' && (S.post || S.ped)) { S.ped = null; S.post = null; if (S.volverPost) { S.vista = S.volverPost; S.volverPost = ''; } render(); window.scrollTo(0, 0); } });
/** Para el número de la barra: posteos de hoy sin publicar. */
const nPosteosHoy = () => S.datos ? posteosVista().filter(p => p.fecha === hoyISO() && p.estado === 'Programado').length : 0;
