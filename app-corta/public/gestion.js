/* Pendientes, calendario y fichas de lugares. Todo se ve y se carga también sin señal. */

/* ---------- Pendientes ---------- */
const REQ_OK = ['Sí', 'Resuelto', 'N/A'];
const DIAS_RESOLVER = 30, DIAS_EXTRA = 7;
const hayPend = () => !!(S.datos && S.datos.pendCfg); // datos guardados antes de esta versión: solo lectura
const isoMas = (iso, n) => { const d = fechaDe(iso); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const diasHasta = iso => Math.round((fechaDe(iso) - fechaDe(hoyISO())) / 86400000);

/** Requisitos y tareas del show con lo pendiente de subir aplicado. r, v y d se llaman igual que en los requisitos de la Base. */
function pendientes(f) {
  const cfg = S.datos.pendCfg || [], reg = (S.datos.pend || {})[f.id] || {};
  const xs = (f.reqs || []).map(q => { const c = cfg.find(y => y.i === q.r) || { g: 'Técnica', dias: null }, g = reg[q.r] || {}; return { r: q.r, v: q.v || 'No', d: q.d || '', resp: g.resp || '', vence: g.vence || '', g: c.g, dias: c.dias, extra: false, staff: esDeStaff(q.r) }; })
    .concat(cfg.filter(c => c.extra).map(c => { const g = reg[c.i] || {}; return { r: c.i, v: g.v || 'No', d: g.d || '', resp: g.resp || '', vence: g.vence || '', g: c.g, dias: c.dias, extra: true, staff: false }; }));
  S.cola.forEach(o => { if (o.op.tipo === 'pendiente' && o.op.show === f.id) { const x = xs.find(y => y.r === o.op.i); if (x) Object.assign(x, o.op.cambios, { pend: true }); } });
  xs.forEach(x => {
    x.auto = f.fecha && x.dias !== null ? isoMas(f.fecha, -x.dias) : '';
    x.limite = x.vence || x.auto; x.ok = REQ_OK.indexOf(x.v) >= 0; x.faltan = x.limite ? diasHasta(x.limite) : null;
  });
  return xs;
}
/** Lo que hay que mirar ya: los requisitos que faltan y las tareas con responsable o fecha que vencen en la semana. */
const faltantes = f => pendientes(f).filter(x => !x.ok && (!x.extra || (tomada(x) && x.faltan !== null && x.faltan <= DIAS_EXTRA)));

const esMio = (f, x) => { const yo = S.datos.yo.nombre.toLowerCase(); return x.resp ? x.resp.toLowerCase() === yo : f.resp.some(r => r.toLowerCase() === yo); };
/** Una tarea que nadie tomó ni fechó no se muestra en rojo ni en Hoy: hay shows que no la llevan. */
const tomada = x => !x.extra || !!(x.resp || x.vence);
const nivel = x => x.ok || x.faltan === null || !tomada(x) ? '' : x.faltan < 0 ? 'bad' : x.faltan <= 3 ? 'warn' : '';
function textoLimite(x) {
  if (x.faltan === null) return '';
  const d = fechaDe(x.limite), n = x.faltan;
  if (n < 0 && !tomada(x)) return '';
  return n === 0 ? 'vence hoy' : n === 1 ? 'vence mañana' : n === -1 ? 'venció ayer' : n < 0 ? 'venció hace ' + -n + ' días' : 'para el ' + DIAS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
}

function cardPendientes(f) {
  const xs = pendientes(f), edita = hayPend(), falta = faltantes(f).length, tareas = xs.filter(x => !x.ok).length - falta;
  const grupos = [...new Set((S.datos.pendCfg || []).map(c => c.g).concat(xs.map(x => x.g)))];
  return '<h3>Pendientes · ' + (falta ? (falta === 1 ? 'falta 1' : 'faltan ' + falta) : tareas ? 'lo principal está listo' : 'todo listo') + (tareas ? ' · ' + tareas + (tareas === 1 ? ' tarea más' : ' tareas más') : '') + '</h3>' + grupos.map(g => {
    const ys = xs.filter(x => x.g === g).sort((a, b) => a.ok - b.ok || (a.limite || '9999').localeCompare(b.limite || '9999')); if (!ys.length) return '';
    return '<div class="card"><div class="fila" style="justify-content:space-between"><div class="t1">' + esc(g) + '</div><div class="t2">' + ys.filter(x => x.ok).length + ' de ' + ys.length + '</div></div>' + ys.map(x => filaPend(f, x, edita)).join('') + '</div>';
  }).join('');
}
function filaPend(f, x, edita) {
  const abierto = S.pen === x.r && edita && !x.staff, na = x.v === 'N/A';
  const sub = [x.staff ? '' : x.resp, x.ok ? '' : textoLimite(x), x.d].filter(Boolean).join(' · ');
  const cu = '<span class="pn">' + esc(x.r) + (x.pend ? ' <span class="pend">⏳</span>' : '') + '</span>' + (sub ? '<span class="det2 ' + nivel(x) + '">' + esc(sub) + '</span>' : '');
  const chip = na ? '<span class="chip">No aplica</span>' : x.staff && !x.ok ? '<span class="chip">Staff ›</span>' : '';
  if (!edita) return '<div class="pen' + (x.ok ? ' ok' : '') + '"><span class="tic">' + (x.ok ? '✓' : '') + '</span><div class="cu">' + cu + '</div>' + chip + '</div>';
  if (x.staff) return '<div class="pen' + (x.ok ? ' ok' : '') + '"><span class="tic auto">' + (x.ok ? '✓' : '') + '</span><button class="cu" data-tab="staff">' + cu + '</button>' + chip + '</div>';
  let h = '<div class="pen' + (x.ok ? ' ok' : '') + (abierto ? ' ab' : '') + '"><button class="tic" data-p="tic" data-i="' + esc(x.r) + '" aria-pressed="' + x.ok + '" aria-label="' + (x.ok ? 'Volver a dejar pendiente: ' : 'Marcar resuelto: ') + esc(x.r) + '">' + (x.ok ? '✓' : '') + '</button>' +
    '<button class="cu" data-p="abrir" data-i="' + esc(x.r) + '" aria-expanded="' + abierto + '">' + cu + '</button>' + chip + '</div>';
  if (abierto) {
    const op = (v, t, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>', eq = f.equipo || f.resp, gente = eq.concat(x.resp && eq.indexOf(x.resp) < 0 ? [x.resp] : []);
    h += '<div class="panel"><div class="r2i"><div><label for="pEst">Estado</label><select id="pEst">' + op('No', 'Falta', !x.ok) + op('Resuelto', 'Resuelto', x.ok && !na) + op('N/A', 'No aplica', na) + '</select></div>' +
      '<div><label for="pVence">Fecha límite</label><input id="pVence" type="date" value="' + esc(x.limite) + '"></div></div>' +
      '<label for="pResp">Responsable</label><select id="pResp">' + op('', 'Sin asignar', !x.resp) + gente.map(n => op(n, n, n === x.resp)).join('') + '</select>' +
      '<label for="pNota">Nota</label><textarea id="pNota" placeholder="Quién, cómo, qué falta…">' + esc(x.d) + '</textarea>' +
      '<div class="accesos"><button data-p="cerrar">Cancelar</button><button class="pri" data-p="guardar" data-i="' + esc(x.r) + '">Guardar</button></div></div>';
  }
  return h;
}
/** Manda solo los campos que cambiaron: dos personas pueden tocar cosas distintas del mismo pendiente. */
async function cambiarPend(f, x, nuevo) {
  const base = { v: x.v, d: x.d, resp: x.resp, vence: x.vence }, cambios = {};
  Object.keys(nuevo).forEach(k => { if (nuevo[k] !== base[k]) cambios[k] = nuevo[k]; });
  if (!Object.keys(cambios).length) { render(); return; }
  const est = { No: 'falta', Resuelto: 'resuelto', 'N/A': 'no aplica' }, dice = [cambios.v ? est[cambios.v] : '', 'resp' in cambios ? cambios.resp || 'sin responsable' : '', 'vence' in cambios ? 'fecha límite' : '', 'd' in cambios ? 'nota' : ''].filter(Boolean).join(', ');
  await encolar({ uid: uid(), tipo: 'pendiente', show: f.id, i: x.r, base: base, cambios: cambios }, (f.venue || f.id) + ' · ' + x.r + ': ' + dice);
}
/** Aplica en lo bajado un cambio que la Base ya aceptó, hasta que llegue la próxima bajada. */
function aplicarPend(op) {
  const f = S.datos.fechas.find(x => x.id === op.show); if (!f) return;
  const q = f.reqs.find(r => r.r === op.i), p = S.datos.pend = S.datos.pend || {}, g = (p[op.show] = p[op.show] || {})[op.i] = Object.assign({}, p[op.show][op.i]);
  Object.keys(op.cambios).forEach(k => { if (q && (k === 'v' || k === 'd')) q[k] = op.cambios[k]; else g[k] = op.cambios[k]; });
}

/* ---------- Fichas de lugares ---------- */
/** {rev, d, quien, pend} del lugar del show, o null si el show no tiene lugar definido. */
function lugarVista(f) {
  if (!f || !f.lug || !S.datos.lugares) return null;
  let x = S.datos.lugares[f.lug] || { rev: '', d: null };
  S.cola.forEach(o => { if (o.op.tipo === 'lugar' && o.op.clave === f.lug) x = { rev: o.op.uid, d: o.op.datos, quien: S.datos.yo.nombre, pend: true }; });
  return x;
}
/** Para el mapa: la dirección de la ficha; si no hay, el nombre del lugar y la ciudad. */
function dirMapa(f) {
  const l = lugarVista(f), dir = l && l.d && l.d.dir; if (!dir) return lugar(f);
  return f.ciudad && norm(dir).indexOf(norm(f.ciudad)) < 0 ? dir + ', ' + f.ciudad : dir;
}
const verLugar = d => (d.dir ? ficha('lugar', 'Dirección', '<b>' + esc(d.dir) + '</b>') : '') + (d.acceso ? ficha('armado', 'Acceso y carga', '<div class="pre">' + esc(d.acceso) + '</div>') : '') +
  (d.tecnico || d.tel ? ficha('prueba', 'Contacto técnico', '<b>' + esc(d.tecnico || d.tel) + '</b>' + (d.tel ? '<div class="mapas"><a href="tel:' + esc(d.tel.replace(/[^\d+]/g, '')) + '">Llamar</a><a target="_blank" rel="noopener" href="https://wa.me/' + esc(telWA(d.tel)) + '">WhatsApp</a></div>' : '')) : '') +
  (d.notas ? ficha('hora', 'De la última vez', '<div class="pre">' + esc(d.notas) + '</div>') : '');
function cardLugar(f) {
  const l = lugarVista(f); if (!l) return '';
  let h = '<h3>Lugar</h3><div class="card">';
  if (S.lugEd === f.id) {
    // ficha nueva: arranca con lo que ya esté en la hoja de ruta de ese día
    const hd = !l.d && S.datos.hdrs && (hojaVista(claveHoja(f))[f.id] || {}).d, d = l.d || { dir: (hd && hd.dir) || '', acceso: (hd && hd.acceso) || '' };
    const c = (id, t, v, ph, x) => '<label for="' + id + '">' + t + '</label><input id="' + id + '" value="' + esc(v || '') + '" placeholder="' + esc(ph) + '"' + (x || '') + '>', a = (id, t, v, ph) => '<label for="' + id + '">' + t + '</label><textarea id="' + id + '" placeholder="' + esc(ph) + '">' + esc(v || '') + '</textarea>';
    return h + '<div class="t1">' + esc(f.venue) + '</div><div class="t2">Sirve para todos los shows en este lugar.</div>' + c('lDir', 'Dirección', d.dir, 'Calle, número y ciudad') + a('lAcc', 'Acceso y carga', d.acceso, 'Entrada técnica, estacionamiento, escaleras…') +
      c('lTec', 'Contacto técnico', d.tecnico, 'Nombre') + c('lTel', 'Teléfono', d.tel, 'Teléfono', ' type="tel"') + a('lNot', 'Notas para la próxima', d.notas, 'Qué funcionó, qué faltó, a tener en cuenta…') +
      '<div class="accesos"><button data-p="lugCerrar">Cancelar</button><button class="pri" data-p="lugGuardar">Guardar ficha</button></div></div>';
  }
  const ver = l.d ? verLugar(l.d) : '';
  h += '<div class="fila" style="justify-content:space-between"><div><div class="t1">' + esc(f.venue) + (l.pend ? ' <span class="pend">⏳</span>' : '') + '</div>' + (l.quien && ver ? '<div class="t2">Última edición: ' + esc(l.quien) + '</div>' : '') + '</div><button class="btn s" data-p="lugEditar">' + (ver ? 'Editar' : 'Cargar ficha') + '</button></div>';
  return h + (ver ? '<div style="margin-top:12px">' + ver + '</div>' : '<div class="t2" style="margin-top:6px">Dirección, acceso, contacto técnico y notas. Queda para la próxima vez y completa la hoja de ruta.</div>') + '</div>';
}

/** Redibuja sin perder la posición del panel derecho en la compu. */
function renderQuieto() { const d = document.querySelector('.det'), y = d ? d.scrollTop : 0; render(); const n = document.querySelector('.det'); if (n) n.scrollTop = y; }

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-p]'); if (!t || !S.datos) return;
  const a = t.dataset.p;
  if (a === 'mio') { S.mio = !!t.dataset.x; render(); return; }
  if (a === 'mes') { const [y, m] = S.mes.split('-').map(Number), d = new Date(y, m - 1 + +t.dataset.x, 1); S.mes = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); S.dia = ''; render(); return; }
  if (a === 'hoy') { S.mes = hoyISO().slice(0, 7); S.dia = ''; render(); return; }
  if (a === 'dia') { S.dia = S.dia === t.dataset.x ? '' : t.dataset.x; render(); return; }
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) return;
  const x = t.dataset.i && pendientes(f).find(y => y.r === t.dataset.i), val = id => $(id).value.trim();
  if (a === 'tic') { await cambiarPend(f, x, { v: x.ok ? 'No' : 'Resuelto' }); return; }
  if (a === 'abrir') { S.pen = S.pen === x.r ? '' : x.r; renderQuieto(); return; }
  if (a === 'cerrar') { S.pen = ''; renderQuieto(); return; }
  if (a === 'guardar') {
    const v = val('#pEst'), vence = val('#pVence');
    const nuevo = { v: v === 'Resuelto' && x.v === 'Sí' ? 'Sí' : v, d: val('#pNota'), resp: val('#pResp'), vence: vence === x.auto ? '' : vence };
    S.pen = ''; renderQuieto(); await cambiarPend(f, x, nuevo); return;
  }
  if (a === 'lugEditar') { S.lugEd = f.id; renderQuieto(); return; }
  if (a === 'lugCerrar') { S.lugEd = ''; renderQuieto(); return; }
  if (a === 'lugGuardar') {
    const d = { dir: val('#lDir'), acceso: val('#lAcc'), tecnico: val('#lTec'), tel: val('#lTel'), notas: val('#lNot') }, l = lugarVista(f);
    S.lugEd = ''; renderQuieto(); await encolar({ uid: uid(), tipo: 'lugar', show: f.id, clave: f.lug, base: l.rev, datos: d }, 'Ficha de ' + f.venue);
  }
});

/* ---------- Calendario ---------- */
function vistaCalendario(fs) {
  if (!S.mes) S.mes = hoyISO().slice(0, 7);
  const [y, m] = S.mes.split('-').map(Number), n = new Date(y, m, 0).getDate(), hueco = (new Date(y, m - 1, 1).getDay() + 6) % 7, hoy = hoyISO();
  const iso = d => S.mes + '-' + String(d).padStart(2, '0'), de = {}, viaje = {}, ch = {}, esMes = k => (k || '').slice(0, 7) === S.mes;
  fs.forEach(f => { if (f.fecha) (de[f.fecha] = de[f.fecha] || []).push(f); });
  // días de viaje: están en la hoja de ruta y no tienen show
  [...new Set(fs.map(claveHoja))].forEach(c => diasHoja(c).forEach(x => { if (x.d.fecha && !(de[x.d.fecha] || []).some(f => claveHoja(f) === c)) (viaje[x.d.fecha] = viaje[x.d.fecha] || []).push({ d: x.d, f: fs.find(f => claveHoja(f) === c), parte: x.parte }); }));
  choques().forEach(c => { if (c.shows.some(f => fs.indexOf(f) >= 0)) (ch[c.shows[0].fecha] = ch[c.shows[0].fecha] || []).push(c.nombre); });
  let h = '<div class="card cal"><div class="cmes"><button class="icono" data-p="mes" data-x="-1" aria-label="Mes anterior">‹</button><div class="t1">' + MESES[m - 1] + ' ' + y + '</div><button class="icono" data-p="mes" data-x="1" aria-label="Mes siguiente">›</button></div><div class="grilla">' +
    ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => '<span class="ds">' + d + '</span>').join('') + '<span></span>'.repeat(hueco);
  const libres = [];
  for (let d = 1; d <= n; d++) {
    const k = iso(d), xs = de[k] || [], vs = viaje[k] || [], sem = new Date(y, m - 1, d).getDay();
    if ((sem === 5 || sem === 6) && k >= hoy && !xs.length && !vs.length) libres.push(d);
    const dice = xs.map(f => f.artista + ' en ' + (f.venue || f.ciudad || 'a confirmar')).concat(vs.map(v => v.d.titulo), ch[k] ? ['choque de agenda'] : []).join(', ');
    h += '<button data-p="dia" data-x="' + k + '" class="' + [k === hoy ? 'hoyd' : '', k === S.dia ? 'on' : '', k < hoy ? 'pas' : '', xs.length ? 'con' : '', ch[k] ? 'choca' : ''].filter(Boolean).join(' ') + '" aria-label="' + esc(d + ' de ' + MESES[m - 1] + (dice ? ': ' + dice : '')) + '"><b>' + d + '</b><span class="pts">' +
      xs.slice(0, 3).map(f => '<i style="--c:' + colorCat(f.cat || f.artista) + '" class="' + (f.estado === 'Confirmado' ? '' : 'aconf') + '"></i>').join('') + (vs.length ? '<i class="vj"></i>' : '') + '</span></button>';
  }
  const delMes = fs.filter(f => esMes(f.fecha)), cats = [...new Set(delMes.map(f => f.cat || f.artista))];
  h += '</div><div class="ley">' + cats.map(c => '<span><i style="--c:' + colorCat(c) + '"></i>' + esc(c) + '</span>').join('') + (delMes.some(f => f.estado !== 'Confirmado') ? '<span><i class="aconf" style="--c:var(--mut)"></i>A confirmar</span>' : '') +
    (Object.keys(viaje).some(esMes) ? '<span><i class="vj"></i>Viaje</span>' : '') + (Object.keys(ch).some(esMes) ? '<span><i class="ck"></i>Choque</span>' : '') + '</div>' +
    (libres.length ? '<div class="t2" style="margin-top:8px">Viernes y sábados sin fecha' + (S.datos.yo.esTano ? '' : ' tuya') + (S.filtro ? ' de ' + esc(S.filtro) : '') + ': ' + libres.join(', ') + '</div>' : '') +
    (S.mes !== hoy.slice(0, 7) ? '<button class="btn s" data-p="hoy" style="margin-top:10px">Volver a este mes</button>' : '') + '</div>';
  const dias = S.dia ? [S.dia] : [...new Set(Object.keys(de).concat(Object.keys(viaje)))].filter(esMes).sort();
  let l = '';
  dias.forEach(k => {
    if (ch[k]) l += '<div class="card alerta"><div class="t1">Choque el ' + esc(fechaLarga(k)) + '</div><div class="t2">' + esc(ch[k].join(', ')) + ' en más de un show.</div></div>';
    l += (de[k] || []).map(tarjeta).join('') + (viaje[k] || []).map(v => { const d = fechaDe(k); return '<div class="card tap" data-show="' + esc(v.f.id) + '" data-tab="hoja" data-parte-hoja="' + esc(v.parte) + '"><div class="fila"><div class="dia"><div class="d">' + d.getDate() + '</div><div class="s">' + DIAS[d.getDay()] + '</div></div><div class="ic">' + ico('viaje') + '</div><div style="flex:1;min-width:0"><div class="t1">' + esc(v.d.titulo || 'Día de gira') + '</div><div class="t2">' + esc([v.f.artista, v.d.ciudad].filter(Boolean).join(' · ')) + '</div></div></div></div>'; }).join('');
  });
  return h + (l || '<div class="vacio">' + (S.dia ? 'Nada cargado el ' + esc(fechaLarga(S.dia)) + '.' : 'No hay fechas en ' + MESES[m - 1] + '.') + '</div>');
}
