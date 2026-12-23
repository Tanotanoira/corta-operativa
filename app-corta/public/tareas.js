/* Hoy (la jornada), Pendientes (todo lo que falta como lista de tareas),
 * archivos y links de los pendientes y restricciones alimentarias del staff. Todo funciona también sin señal. */

ICO.tarea = svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.2 2.6 2.6L16 9.5"/>');
const ADJ_ITEMS = { 'Flyer/logos enviados': 'La pieza (flyer, logos)', Rider: 'Lo que mandó el lugar', Backline: 'Lo que mandó el lugar', Seguros: 'Pólizas', Pasajes: 'Pasajes' };
const ALIM_OP = ['Celíaco', 'Vegetariano', 'Vegano', 'Otro'];
const ALIM_PL = { Celíaco: ['celíaco', 'celíacos'], Vegetariano: ['vegetariano', 'vegetarianos'], Vegano: ['vegano', 'veganos'], Otro: ['con otra restricción', 'con otras restricciones'] };
const dm = f => { const d = fechaDe(f.fecha); return d ? d.getDate() + '/' + (d.getMonth() + 1) : 'a conf.'; };

/* ---------- Hoy ---------- */
/** Renglones con hora de la hoja de ruta para ese día. */
function filasDia(clave, iso) {
  const x = diasHoja(clave).find(y => y.d.fecha === iso);
  return x ? { d: x.d, filas: x.d.bloques.flatMap(b => b.filas).filter(r => r.h) } : null;
}
const enRato = m => m < 1 ? 'ahora' : 'en ' + (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min');
const ahoraMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
function accesosShow(f, primero) {
  const m = lugar(f) ? '<a' + (primero === 'mapa' ? ' class="pri"' : '') + ' href="' + esc(mapa(f)) + '" target="_blank" rel="noopener">Cómo llegar</a>' : '';
  const hj = '<button' + (primero === 'hoja' ? ' class="pri"' : '') + ' data-show="' + esc(f.id) + '" data-tab="hoja">Hoja de ruta</button>', ct = '<button data-show="' + esc(f.id) + '" data-tab="contactos">Contactos</button>';
  return '<div class="accesos">' + (primero === 'hoja' ? hj + m + ct : m + ct + hj) + '</div>';
}
/** Cronograma del día: lo que ya pasó en gris, lo próximo marcado. */
function cronograma(filas, esHoy, titulo) {
  const ya = ahoraMin(), sig = esHoy ? filas.findIndex(r => minutos(r.h) !== null && minutos(r.h) >= ya) : -1;
  return '<div class="fila" style="justify-content:space-between;margin-bottom:8px"><div class="t1">Cronograma</div>' + (titulo ? '<span class="t2">' + esc(titulo) + '</span>' : '') + '</div><div class="linea">' +
    filas.map((r, i) => filaHoja(r, i === sig ? ' sig' : esHoy && (sig < 0 || i < sig) ? ' ya' : '')).join('') + '</div>';
}
function cardAhora(f, esHoy, filas) {
  let k = enDias(diasA(f)) + ' · ' + fechaCorta(f), q = f.venue || SIN_LUGAR;
  if (esHoy && filas.length) {
    const ya = ahoraMin(), r = filas.find(x => minutos(x.h) !== null && minutos(x.h) >= ya);
    if (r) { k = 'Lo próximo · ' + enRato(minutos(r.h) - ya); q = r.q + ' ' + r.h; } else k = 'Hoy · cronograma terminado';
  }
  return '<div class="card ahora tap" data-show="' + esc(f.id) + '"><div class="k">' + esc(k) + '</div><div class="q">' + esc(q) + '</div><div class="h">' + esc([q !== f.venue ? f.venue : '', f.artista, f.ciudad].filter(Boolean).join(' · ')) + '</div></div>';
}
function cardStaff(f, titulo) {
  const ps = hayPend() && !f.nuevo ? pendientes(f).filter(x => x.staff) : []; if (!ps.length) return '';
  const st = staffVista(f), act = ps.filter(x => x.v !== 'N/A');
  return '<div class="card"><div class="fila" style="justify-content:space-between"><div class="t1">' + esc(titulo) + '</div><span class="t2">' + act.filter(x => x.ok).length + ' de ' + act.length + ' confirmados</span></div>' + ps.map(x => {
    const g = st.filter(y => y.puesto === x.r && y.nombre && y.conf !== 'No' && y.conf !== 'No va');
    const ch = x.v === 'N/A' ? '<span class="chip">No va</span>' : !g.length ? '<span class="chip bad">Sin asignar</span>' :
      g.map(y => '<span class="chip ' + (y.conf === 'Sí' ? 'ok' : 'warn') + '">' + esc(y.nombre.split(' ')[0]) + (y.conf === 'Sí' ? ' ✓' : ' · sin confirmar') + '</span>').join('');
    return '<button class="stf" data-show="' + esc(f.id) + '" data-pen="' + esc(x.r) + '"><span>' + esc(x.r) + (x.pend ? ' <span class="pend">⏳</span>' : '') + '</span><span class="chs">' + ch + '</span></button>';
  }).join('') + '</div>';
}
/** Aviso que lleva a Pendientes. */
function avisoVenc(fs, uno) {
  const gs = gruposTareas().filter(g => g.xs.some(y => fs.indexOf(y.f) >= 0)), v = gs.filter(g => g.cat === 'v').length, s = gs.filter(g => g.cat === 's').length; // misma cuenta que Pendientes
  if (!v && !s) return '';
  return '<button class="card aviso' + (v ? ' mal' : '') + '" data-v="tareas"><span>' + (v ? '<b>' + v + (v === 1 ? ' urgente' : ' urgentes') + '</b>' : '') + (v && s ? ' · ' : '') + (s ? s + ' de staff sin cubrir' : '') + (uno ? ' en este show' : '') + '</span><span class="ir">Pendientes ›</span></button>';
}

function vistaHoy() {
  const hoy = hoyISO(), prox = S.datos.fechas.filter(f => { const n = diasA(f); return n !== null && n >= 0; });
  const claves = [...new Set(S.datos.fechas.map(claveHoja))], hojaDe = iso => claves.map(c => { const x = filasDia(c, iso); return x && Object.assign(x, { clave: c }); }).filter(Boolean);
  const viajes = claves.flatMap(c => diasHoja(c).map(x => x.d.fecha)).filter(d => d && d >= hoy);
  const dias = [...new Set([hoy].concat(prox.map(f => f.fecha), viajes))].sort().slice(0, 10);
  const sel = dias.indexOf(S.hoyDia) >= 0 ? S.hoyDia : hoy, esHoy = sel === hoy, shows = prox.filter(f => f.fecha === sel);
  let h = '<div class="tira">' + dias.map(iso => {
    const d = fechaDe(iso), fs = prox.filter(f => f.fecha === iso), hj = hojaDe(iso)[0];
    const t = fs.length ? fs.map(f => f.venue || f.artista).join(' · ') : hj ? hj.d.titulo || 'Viaje' : iso === hoy ? 'Sin show' : '';
    return '<button data-t="dia" data-x="' + iso + '" class="' + (iso === sel ? 'on' : '') + '" aria-pressed="' + (iso === sel) + '"><span>' + (iso === hoy ? 'Hoy' : DIAS[d.getDay()]) + '</span><b>' + d.getDate() + '</b><small>' + esc(t) + '</small></button>';
  }).join('') + '</div>';
  let izq = '', der = '';
  if (shows.length) shows.forEach(f => {
    const hj = filasDia(claveHoja(f), sel), filas = hj ? hj.filas : [];
    izq += cardAhora(f, esHoy, filas);
    izq += '<div class="card hoja">' + (filas.length ? cronoGira(claveHoja(f), sel, filas, esHoy, shows.length > 1 ? f.venue : '') : '<div class="t1">Cronograma</div><div class="t2" style="margin:4px 0 2px">Todavía no hay horarios cargados para este día.</div>') +
      accesosShow(f, 'mapa') + (filas.length ? '' : '<button class="btn s" style="margin-top:10px" data-show="' + esc(f.id) + '" data-tab="hoja">Cargar horarios</button>') + '</div>';
    der += cardClima(f) + cardStaff(f, esHoy ? 'Staff de hoy' : 'Staff · ' + fechaCorta(f)) + (esHoy ? cardHosp(f, true) : '') + avisoVenc([f], shows.length > 1);
  });
  else {
    hojaDe(sel).forEach(hj => { izq += '<div class="card hoja">' + cronoGira(hj.clave, sel, hj.filas, esHoy, hj.d.titulo) + '</div>'; });
    const nx = prox.find(f => f.fecha > sel);
    if (nx) {
      izq += '<div class="card prox"><div class="tap" data-show="' + esc(nx.id) + '"><div class="cuenta">Próximo show · ' + esc(enDias(diasA(nx)).toLowerCase()) + '</div><div class="q">' + esc(nx.venue || SIN_LUGAR) + '</div>' +
        '<div class="fila" style="margin-top:6px">' + avatar(nx.cat || nx.artista, 30) + '<div class="t2">' + esc([nx.artista, nx.ciudad, fechaCorta(nx)].filter(Boolean).join(' · ')) + '</div></div></div>' + accesosShow(nx, 'hoja') + '</div>';
      der += cardClima(nx) + cardStaff(nx, 'Staff del próximo show');
    } else if (!izq) izq += '<div class="vacio">No tenés fechas próximas.</div>';
    der += avisoVenc(prox.filter(f => diasA(f) <= DIAS_RESOLVER));
  }
  if (ancho() && hayPend()) { const gs = TAREAS = gruposTareas(); if (gs.length) der += '<h2 class="sec">Para resolver</h2><div class="card">' + gs.slice(0, 6).map((g, i) => filaTarea(g, i)).join('') + (gs.length > 6 ? '<button class="btn s" data-v="tareas" style="margin-top:8px">Ver los ' + gs.length + '</button>' : '') + '</div>'; }
  const ch = choques();
  if (ch.length) der += '<h2 class="sec">Choques de agenda</h2>' + ch.map(c => '<div class="card alerta"><div class="t1">' + esc(c.nombre) + ' está en ' + c.shows.length + ' shows el ' + esc(fechaCorta(c.shows[0])) + '</div><div class="links">' + c.shows.map(f => '<button class="btn s" data-show="' + esc(f.id) + '" data-tab="staff">' + esc(f.venue || f.artista) + '</button>').join('') + '</div></div>').join('');
  izq += cardMapaDia(claves.flatMap(c => diasHoja(c).filter(x => x.d.fecha === sel).map(x => x.d)), shows, sel); // mapa.js: los lugares del día (todas las hojas)
  izq = cardCambios() + cardPosteosDia(sel) + (sel === hoyISO() ? cardCobrosHoy() : '') + izq; // posteos.js: solo si ese día hay algo para postear
  return h + '<div class="hoy"><div>' + izq + '</div><div>' + der + '</div></div>';
}

/* ---------- Pendientes ---------- */
let TAREAS = [];
/** Lo que falta en los próximos días. Se junta el mismo pendiente en las fechas de una gira, y el staff sin cubrir de un show (o gira) en una sola tarea. */
function gruposTareas() {
  const out = [], idx = {};
  S.datos.fechas.forEach(f => {
    const n = diasA(f); if (n === null || n < 0) return;
    // los de plazo largo (Anunciado, 60 días) entran a la lista aunque el show esté a más de 30 días
    faltantes(f).filter(x => (!S.mio || esMio(f, x)) && (n <= DIAS_RESOLVER || (x.faltan !== null && x.faltan <= DIAS_EXTRA))).forEach(x => {
      const key = (x.staff ? 'staff' : x.r) + '|' + (x.porFecha ? f.id : f.gira || f.id); // Anunciado: una tarea por fecha, también en giras
      if (!idx[key]) out.push(idx[key] = { r: x.staff ? 'Staff' : x.r, staff: x.staff, xs: [] });
      idx[key].xs.push({ f: f, x: x });
    });
  });
  out.forEach(g => {
    g.xs.sort((a, b) => (a.x.limite || '9999').localeCompare(b.x.limite || '9999'));
    g.peor = g.xs[0]; g.lim = g.peor.x.limite || '9999';
    g.venc = g.xs.some(y => nivel(y.x) === 'bad');
    g.cat = g.venc ? 'v' : g.staff ? 's' : 'p';
    g.shows = [...new Map(g.xs.map(y => [y.f.id, y.f])).values()];
    if (g.staff) g.puestos = [...new Set(g.xs.map(y => y.x.r))];
  });
  return out.sort((a, b) => a.lim.localeCompare(b.lim));
}
const nVencidos = () => S.datos && hayPend() ? gruposTareas().filter(g => g.venc).length : 0;
function filaTarea(g, i) {
  const p = g.peor, arts = [...new Set(g.shows.map(f => f.artista).filter(Boolean))].join(', ');
  const det = [g.shows.map(f => (f.venue || f.ciudad || f.id) + ' ' + dm(f)).join(' · '), g.staff ? '' : p.x.resp, textoLimite(p.x)].filter(Boolean).join(' · ');
  const n = g.shows.length, chip = g.venc ? '<span class="chip bad">Urgente</span>' : n > 1 ? '<span class="chip ' + (g.staff ? 'warn' : '') + '">' + n + ' fechas</span>' : g.staff ? '<span class="chip warn">Asignar</span>' : '';
  const titulo = g.staff ? (g.puestos.length === 1 ? g.puestos[0] : 'Staff: ' + g.puestos.join(', ')) : g.r;
  // staff: abre el puesto si es uno solo; si son varios, la pestaña Staff del show
  const abrir = g.staff && g.puestos.length > 1 ? ' data-show="' + esc(p.f.id) + '" data-tab="staff"' : ' data-show="' + esc(p.f.id) + '" data-pen="' + esc(g.staff ? g.puestos[0] : g.r) + '"';
  const pend = g.xs.some(y => y.x.pend) ? ' <span class="pend">⏳</span>' : '';
  return '<div class="tarea">' + (g.staff ? '<button class="q2"' + abrir + ' aria-label="Elegir persona: ' + esc(titulo) + '">+</button>' : '<button class="tic" data-t="tic" data-x="' + i + '" aria-label="Marcar resuelto: ' + esc(g.r) + '"></button>') +
    '<button class="cu"' + abrir + '><b>' + esc(titulo) + pend + '</b><span>' + esc((arts ? arts + ' · ' : '') + det) + '</span></button>' + chip + '</div>';
}
function vistaTareas() {
  if (!hayPend()) return '<div class="vacio">Abrí la app con señal para bajar los pendientes.</div>';
  const gs = TAREAS = gruposTareas(), c = k => gs.filter(g => g.cat === k).length;
  const sinResp = S.mio ? [] : S.datos.fechas.filter(f => { const n = diasA(f); return n !== null && n >= 0 && n <= DIAS_RESOLVER && !f.resp.length; });
  let h = '<div class="cuenta3">' + [['v', 'Urgentes', 'r'], ['s', 'Staff sin cubrir', 'a'], ['p', 'Más adelante', '']].map(x => '<button data-t="filtro" data-x="' + x[0] + '" class="' + x[2] + (S.tF === x[0] ? ' on' : '') + '" aria-pressed="' + (S.tF === x[0]) + '"><b>' + c(x[0]) + '</b><span>' + x[1] + '</span></button>').join('') + '</div>';
  if (S.datos.fechas.some(f => (f.equipo || f.resp).length > 1)) h += '<div class="seg" style="margin-top:0"><button data-p="mio" data-x="" class="' + (S.mio ? '' : 'on') + '">Todo</button><button data-p="mio" data-x="1" class="' + (S.mio ? 'on' : '') + '">A mi cargo</button></div>';
  if (sinResp.length) h += '<div class="card alerta"><div class="t1">Sin responsable</div><div class="links">' + sinResp.map(f => '<button class="btn s" data-show="' + esc(f.id) + '">' + esc((f.venue || f.id) + ' ' + dm(f)) + '</button>').join('') + '</div></div>';
  if (!gs.length) return h + '<div class="card"><div class="t1">' + (S.mio ? 'No tenés nada a cargo sin resolver' : 'Está todo resuelto') + '</div><div class="t2">No falta nada en los shows de los próximos ' + DIAS_RESOLVER + ' días.</div></div>';
  [['v', 'Urgente', 'bad', 'ya pasó la fecha sugerida'], ['s', 'Staff sin cubrir', 'warn', 'tocá + para elegir'], ['p', 'Más adelante', '', '']].forEach(x => {
    if (S.tF && S.tF !== x[0]) return;
    const ys = gs.filter(g => g.cat === x[0]); if (!ys.length) return;
    h += '<div class="grupo"><h2 class="sec ' + x[2] + '">' + x[1] + '</h2><span>' + x[3] + '</span></div><div class="card">' + ys.map(g => filaTarea(g, gs.indexOf(g))).join('') + '</div>';
  });
  if (S.tF && !c(S.tF)) h += '<div class="vacio">Nada en este grupo. <button class="btn s" data-t="filtro" data-x="' + S.tF + '">Ver todo</button></div>';
  return h;
}

/* ---------- Archivos y links de un pendiente ---------- */
const nuevaK = () => 'A' + uid().replace(/[^0-9a-z]/gi, '').slice(-14);
function adjVista(f, i) {
  let xs = ((((S.datos.adj || {})[f.id]) || {})[i] || []).map(a => Object.assign({}, a));
  S.cola.forEach(o => {
    const op = o.op; if (op.tipo !== 'adjunto' || op.show !== f.id || op.i !== i) return;
    if (op.accion === 'agregar' && !xs.some(a => a.k === op.k)) xs.push({ k: op.k, clase: op.clase, n: op.nombre || op.url, u: op.clase === 'link' ? op.url : '', pend: true });
    if (op.accion === 'quitar') xs = xs.filter(a => a.k !== op.k);
  });
  return xs;
}
function notaPen(x) {
  const lug = x.r === 'Rider' || x.r === 'Backline';
  return '<label for="pNota">' + (lug ? 'Qué hay en el lugar' : 'Nota') + '</label><textarea id="pNota" placeholder="' + (lug ? 'Lo que mandó el lugar: consola, monitores, equipos, qué hay que llevar…' : 'Quién, cómo, qué falta…') + '">' + esc(x.d) + '</textarea>';
}
function extrasPen(f, x) {
  if (x.r === 'Comidas') return cardHosp(f, true) + alimHtml(f);
  if (x.r === 'Anunciado' && !x.ok) { const ya = posteosVista().find(p => p.show === f.id && p.anuncio && p.estado === 'Programado');
    return '<div class="adj">' + (ya ? '<div class="t2">Anuncio programado: ' + esc(ya.cuenta + ' · ' + diaLargo(ya.fecha)) + '. Al marcarlo publicado se tilda solo.</div><button class="btn s" data-po="ver" data-id="' + esc(ya.id) + '">Ver posteo</button>' : '<button class="btn s" data-po="anuncio" data-x="' + esc(f.id) + '">Programar anuncio</button>') + '</div>'; }
  if (!ADJ_ITEMS[x.r] || !S.datos.adj) return '';
  const xs = adjVista(f, x.r), r = esc(x.r);
  return (x.r === 'Seguros' ? segHtml(f) : '') + '<div class="adj"><label>' + ADJ_ITEMS[x.r] + ' · archivos y links</label>' + (xs.length ? xs.map(a =>
    '<div class="ad"><span class="chip">' + (a.clase === 'link' ? 'Link' : 'Archivo') + '</span>' + (a.u ? '<a href="' + esc(a.u) + '" target="_blank" rel="noopener">' + esc(a.n) + '</a>' : '<span>' + esc(a.n) + '</span>') +
    (a.pend ? '<span class="pend">⏳</span>' : '') + '<button class="btn s peligro" data-t="adjX" data-k="' + esc(a.k) + '" data-i="' + r + '" aria-label="Sacar ' + esc(a.n) + '">✕</button></div>').join('') : '<div class="t2">Nada adjunto todavía.</div>') +
    (S.adjLink === x.r ? '<input id="adjUrl" type="url" placeholder="https://…" autocapitalize="off" style="margin-top:8px"><input id="adjNom" placeholder="Nombre (opcional)" style="margin-top:8px">' +
      '<div class="accesos"><button data-t="adjLinkC">Cancelar</button><button class="pri" data-t="adjLinkG" data-i="' + r + '">Guardar link</button></div>'
      : '<div class="accesos"><label class="subir">Adjuntar archivo<input type="file" id="adjF" data-i="' + r + '" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"></label><button data-t="adjLink" data-i="' + r + '">Agregar link</button></div>') +
    '<div class="t2">Se sube solo, sin tocar Guardar. Sin señal queda en espera.</div></div>';
}
/** Planilla para la aseguradora: la arma la Base en Drive (Google Sheets). Los DNI no pasan por el celu. */
function segHtml(f) {
  const s = (S.seg || {})[f.id];
  return '<div class="adj"><label>Planilla para la aseguradora</label>' +
    (s ? '<div class="ad"><span class="chip">Sheets</span><a href="' + esc(s.url) + '" target="_blank" rel="noopener">Abrir planilla · ' + s.n + (s.n === 1 ? ' persona' : ' personas') + '</a></div>' +
      (s.faltan.length ? '<div class="seguro bad">Faltan datos de ' + esc(s.faltan.join(', ')) + ': completalos en la Base de staff y actualizá.</div>' : '') : '') +
    '<div class="accesos"><button data-t="seguro"' + (S.segCargando === f.id ? ' disabled' : '') + '>' + (S.segCargando === f.id ? 'Armando la planilla…' : s ? 'Actualizar planilla' : 'Armar planilla para el seguro') + '</button></div>' +
    '<div class="t2">Google Sheets con nombre, DNI, nacimiento, nacionalidad y rol de todos los que van. Se descarga en Excel o PDF desde Sheets. Necesita señal.</div></div>';
}
async function crudoB64(file) {
  return new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = mal; r.readAsDataURL(file); });
}
async function subirAdj(f, i, file) {
  if (file.size > 10 * 1048576) { toast(file.name + ' pesa más de 10 MB: subilo a Drive y agregá el link.'); return; }
  const img = /^image\/(jpeg|png|webp|heic|heif)/.test(file.type);
  let b64, mime = file.type || 'application/octet-stream', nombre = file.name || 'archivo';
  try { if (img) { b64 = await fotoB64(file); mime = 'image/jpeg'; nombre = nombre.replace(/\.[^.]+$/, '') + '.jpg'; } else b64 = await crudoB64(file); }
  catch (e) { b64 = await crudoB64(file); } // si la foto no se puede achicar (p. ej. HEIC), va como está
  await encolar({ uid: uid(), tipo: 'adjunto', show: f.id, i: i, accion: 'agregar', k: nuevaK(), clase: 'archivo', nombre: nombre, archivo: { b64: b64, mime: mime } }, (f.venue || f.id) + ' · ' + i + ': ' + nombre, true);
}

/* ---------- Restricciones alimentarias ---------- */
function alimDe(nombre) {
  let a = Object.assign({ r: '', d: '' }, (S.datos.alim || {})[nombre.toLowerCase()]);
  S.cola.forEach(o => { if (o.op.tipo === 'alim' && o.op.nombre.toLowerCase() === nombre.toLowerCase()) a = { r: o.op.r, d: o.op.d, pend: true }; });
  return a;
}
function alimHtml(f) {
  if (!S.datos.alim) return '';
  const vistos = {}, gente = conSeguro(f).filter(x => !vistos[x.nombre.toLowerCase()] && (vistos[x.nombre.toLowerCase()] = 1));
  if (!gente.length) return '<div class="adj"><label>Restricciones alimentarias</label><div class="t2">Cuando haya gente cargada en Staff, acá anotás si alguien es celíaco, vegetariano, vegano u otra cosa.</div></div>';
  const rs = gente.map(x => ({ n: x.nombre, a: alimDe(x.nombre) }));
  const res = ALIM_OP.map(o => { const k = rs.filter(y => y.a.r === o).length; return k ? k + ' ' + ALIM_PL[o][k > 1 ? 1 : 0] : ''; }).filter(Boolean).join(' · ');
  return '<div class="adj"><label>Restricciones alimentarias · ' + (res || 'nadie con restricciones') + '</label>' + rs.map(y =>
    '<div class="al"><span class="nom">' + esc(y.n) + (y.a.pend ? ' <span class="pend">⏳</span>' : '') + '</span><select data-al="' + esc(y.n) + '" aria-label="Restricción de ' + esc(y.n) + '"><option value="">Ninguna</option>' +
    ALIM_OP.map(o => '<option' + (o === y.a.r ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>' +
    (y.a.r === 'Otro' ? '<input data-alo="' + esc(y.n) + '" value="' + esc(y.a.d) + '" placeholder="¿Cuál? Ej.: sin lactosa" aria-label="Otra restricción de ' + esc(y.n) + '">' : '') + '</div>').join('') +
    '<div class="t2">Se guarda al momento y queda para los próximos shows.</div></div>';
}
async function guardarAlim(f, nombre, r, d) {
  await encolar({ uid: uid(), tipo: 'alim', show: f.id, nombre: nombre, r: r, d: r === 'Otro' ? d : '' }, 'Alimentación · ' + nombre + ': ' + (r ? r + (d ? ' (' + d + ')' : '') : 'ninguna'));
}

/** Aplica en lo bajado un cambio que la Base ya aceptó (lo llama la sincronización). */
function alSubir(op, x) {
  if (op.tipo === 'paso') { const P = (S.datos.pasos = S.datos.pasos || {}), c = (P[op.clave] = P[op.clave] || {}), f = (c[op.fecha] = c[op.fecha] || {}); f[pasoK(op.paso)] = { hecho: !!op.v, quien: S.datos.yo.nombre, cuando: '' }; }
  if ((op.tipo === 'paso' && op.v) || (op.tipo === 'hoja' && op.avisar)) fetch('/push/ya', { method: 'POST' }).catch(() => {}); // que el aviso salga ya, no en 5 min
  if (op.tipo === 'pago' && S.pagos && S.pagos[op.show]) { const P = S.pagos[op.show]; if (op.estado) P.estado = op.estado; else { const p = P.personas.find(y => y.nombre.toLowerCase() === op.persona.toLowerCase()); if (p) { p.pagado = !!op.v; p.quien = S.datos.yo.nombre; } if (P.personas.every(y => y.pagado)) P.estado = 'Pagado'; } DB.set('pagos', S.pagos); }
  if (op.tipo === 'adjunto') {
    const s = (S.datos.adj = S.datos.adj || {})[op.show] = (S.datos.adj[op.show] || {}), l = s[op.i] = (s[op.i] || []).filter(a => a.k !== op.k);
    if (op.accion === 'agregar' && x.adjunto) l.push({ k: x.adjunto.k, clase: x.adjunto.clase, n: x.adjunto.n, u: x.adjunto.u, quien: x.adjunto.quien });
  }
  if (op.tipo === 'cobro' && S.datos.fin) { const y = S.datos.fin.shows.find(z => z.id === op.show); if (y) { if ('v' in op.cambios) y.cobro = op.cambios.v; if ('notas' in op.cambios) y.notas = op.cambios.notas; } }
  if (op.tipo === 'cobro' && S.conta) { const y = S.conta.filas.find(z => z.id === op.show); if (y) { if ('v' in op.cambios) y.cobro = op.cambios.v; if ('notas' in op.cambios) y.notas = op.cambios.notas; } }
  if (op.tipo === 'resp') alSubirResp(op, x);
  if (op.tipo === 'acceso') alSubirAcceso(op, x);
  if (op.tipo === 'banda') alSubirBanda(op);
  if (op.tipo === 'liq') alSubirLiq(op, x);
  if (op.tipo === 'conv') alSubirConv(op, x);
  if (op.tipo === 'mb') alSubirMb(op); // misbandas.js
  if (op.tipo === 'setlist' && x.setlist) (S.datos.setlists = S.datos.setlists || {})[op.show] = x.setlist;
  if (op.tipo === 'alim') (S.datos.alim = S.datos.alim || {})[op.nombre.toLowerCase()] = { r: op.r, d: op.d };
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-t]'); if (!t || !S.datos) return;
  const a = t.dataset.t;
  if (a === 'dia') { S.hoyDia = t.dataset.x; render(); return; }
  if (a === 'filtro') { S.tF = S.tF === t.dataset.x ? '' : t.dataset.x; render(); return; }
  if (a === 'tic') {
    const g = TAREAS[+t.dataset.x]; if (!g) return;
    t.disabled = true;
    const antes = g.xs.map(y => ({ f: y.f, x: y.x, v: y.x.v || 'Falta' }));
    for (const y of g.xs) await cambiarPend(y.f, y.x, { v: 'Resuelto' });
    toast(g.r + ' resuelto' + (g.xs.length > 1 ? ' en ' + g.xs.length + ' fechas (' + g.xs.map(y => y.f.venue || y.f.id).join(', ') + ')' : '') + '.', async () => { for (const a of antes) await cambiarPend(a.f, a.x, { v: a.v }); });
    return;
  }
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) return;
  if (a === 'seguro') {
    if (!navigator.onLine) { toast('Necesitás señal para armar la planilla.'); return; }
    S.segCargando = f.id; renderQuieto();
    try {
      const r = await api({ op: 'seguro', show: f.id }, 120000);
      if (r.ok) { (S.seg = S.seg || {})[f.id] = r.seguro; toast('Planilla lista: ' + r.seguro.n + (r.seguro.n === 1 ? ' persona.' : ' personas.')); }
      else toast(r.msg || 'No pude armar la planilla.');
    } catch (e) { toast('No pude armar la planilla: probá de nuevo con mejor señal.'); }
    S.segCargando = ''; renderQuieto(); return;
  }
  if (a === 'adjLink') { S.adjLink = t.dataset.i; renderQuieto(); const i = $('#adjUrl'); if (i) i.focus(); return; }
  if (a === 'adjLinkC') { S.adjLink = ''; renderQuieto(); return; }
  if (a === 'adjLinkG') {
    const url = $('#adjUrl').value.trim(), nom = $('#adjNom').value.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { toast('Pegá un link que empiece con https://'); return; }
    S.adjLink = ''; renderQuieto();
    await encolar({ uid: uid(), tipo: 'adjunto', show: f.id, i: t.dataset.i, accion: 'agregar', k: nuevaK(), clase: 'link', nombre: nom, url: url }, (f.venue || f.id) + ' · ' + t.dataset.i + ': link ' + (nom || url)); return;
  }
  if (a === 'adjX') {
    const x = adjVista(f, t.dataset.i).find(y => y.k === t.dataset.k); if (!x) return;
    if (!confirm('¿Sacar ' + x.n + ' de ' + t.dataset.i + '?' + (x.clase === 'archivo' && !x.pend ? ' El archivo queda guardado en Drive.' : ''))) return;
    const o = S.cola.find(c => c.op.tipo === 'adjunto' && c.op.k === x.k && c.op.accion === 'agregar');
    if (o && !S.sync) { await DB.sacar(o.uid); S.cola = await DB.cola(); render(); return; } // todavía no se había subido
    await encolar({ uid: uid(), tipo: 'adjunto', show: f.id, i: t.dataset.i, accion: 'quitar', k: x.k, nombre: x.n }, (f.venue || f.id) + ' · ' + t.dataset.i + ': − ' + x.n);
  }
});

document.addEventListener('change', async ev => {
  const t = ev.target; if (!S.datos) return;
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) return;
  if (t.id === 'adjF' && t.files.length) {
    const fs = [...t.files], i = t.dataset.i; t.value = '';
    for (const file of fs) { try { await subirAdj(f, i, file); } catch (e) { toast('No pude leer ' + file.name + ': ' + e.message); } }
    return;
  }
  if (t.dataset.al !== undefined) {
    const n = t.dataset.al, prev = alimDe(n);
    if (t.value === 'Otro') { // primero se escribe cuál
      S.datos.alim = S.datos.alim || {}; S.datos.alim[n.toLowerCase()] = { r: 'Otro', d: prev.r === 'Otro' ? prev.d : '' };
      renderQuieto(); const i = document.querySelector('[data-alo="' + CSS.escape(n) + '"]'); if (i) i.focus(); return;
    }
    await guardarAlim(f, n, t.value, ''); return;
  }
  if (t.dataset.alo !== undefined) { const d = t.value.trim(); if (d) await guardarAlim(f, t.dataset.alo, 'Otro', d); }
});
