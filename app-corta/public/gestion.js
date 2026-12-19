/* Pendientes, calendario y fichas de lugares. Todo se ve y se carga también sin señal. */

/* ---------- Pendientes ---------- */
const REQ_OK = ['Sí', 'Resuelto', 'N/A'];
const DIAS_RESOLVER = 30, DIAS_EXTRA = 7;
const hayPend = () => !!(S.datos && S.datos.pendCfg); // datos guardados antes de esta versión: solo lectura
const isoMas = (iso, n) => { const d = fechaDe(iso); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const diasHasta = iso => Math.round((fechaDe(iso) - fechaDe(hoyISO())) / 86400000);

/** Requisitos y tareas del show con lo pendiente de subir aplicado. r, v y d se llaman igual que en los requisitos de la Base. */
function pendientes(f) {
  if (f.nuevo) return []; // fecha sin subir: todavía no tiene pendientes en la Base
  const cfg = S.datos.pendCfg || [], reg = (S.datos.pend || {})[f.id] || {};
  const xs = (f.reqs || []).map(q => { const c = cfg.find(y => y.i === q.r) || { g: 'Técnica', dias: null }, g = reg[q.r] || {}; return { r: q.r, v: q.v || 'No', d: q.d || '', resp: g.resp || '', vence: g.vence || '', g: c.g, dias: c.dias, extra: false, staff: esDeStaff(q.r) }; })
    .concat(cfg.filter(c => c.extra && !(c.soloPropios && /festival/i.test(f.formato || ''))).map(c => { const g = reg[c.i] || {}; return { r: c.i, v: g.v || 'No', d: g.d || '', resp: g.resp || '', vence: g.vence || '', g: c.g, dias: c.dias, extra: true, siempre: !!c.siempre, porFecha: !!c.porFecha, staff: false }; }));
  S.cola.forEach(o => { if (o.op.tipo === 'pendiente' && o.op.show === f.id) { const x = xs.find(y => y.r === o.op.i); if (x) Object.assign(x, o.op.cambios, { pend: true }); } });
  // staff: misma regla que la Base, con lo que todavía no se subió
  const st = f.staffUrl ? staffVista(f) : [];
  xs.filter(x => x.staff).forEach(x => {
    const g = st.filter(y => y.puesto === x.r), con = g.filter(y => y.nombre); if (!g.length) return;
    x.v = !con.length ? (g.some(y => y.conf === 'No va') ? 'N/A' : 'No') : con.some(y => y.conf === 'Sí') && !con.some(y => y.conf !== 'Sí' && y.conf !== 'No va') ? 'Resuelto' : 'No';
    x.d = con.filter(y => y.conf !== 'No va').map(y => y.nombre + (y.conf === 'Sí' ? '' : y.conf === 'No' ? ' (dijo que no)' : ' (sin confirmar)')).join(' · ');
    x.pend = g.some(y => y.pend);
  });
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
const tomada = x => !x.extra || x.siempre || !!(x.resp || x.vence); // "siempre": tareas que van en todos los shows (¿Anunciado?)
const nivel = x => x.ok || x.faltan === null || !tomada(x) ? '' : x.faltan < 0 ? 'bad' : x.faltan <= 3 ? 'warn' : '';
function textoLimite(x) {
  if (x.faltan === null) return '';
  const d = fechaDe(x.limite), n = x.faltan;
  if (n < 0 && !tomada(x)) return '';
  // "atrasado": pasó la fecha sugerida (el show todavía no pasó)
  return n === 0 ? 'para hoy' : n === 1 ? 'para mañana' : n === -1 ? 'atrasado 1 día' : n < 0 ? 'atrasado ' + -n + ' días' : 'para el ' + DIAS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
}

function cardPendientes(f) {
  const xs = pendientes(f), edita = hayPend(), falta = faltantes(f).length, tareas = xs.filter(x => !x.ok).length - falta;
  const grupos = [...new Set((S.datos.pendCfg || []).map(c => c.g).concat(xs.map(x => x.g)))];
  return '<h2 class="sec">Pendientes · ' + (falta ? (falta === 1 ? 'falta 1' : 'faltan ' + falta) : tareas ? 'lo principal está listo' : 'todo listo') + (tareas ? ' · ' + tareas + (tareas === 1 ? ' tarea más' : ' tareas más') : '') + '</h2>' + grupos.map(g => {
    const ys = xs.filter(x => x.g === g).sort((a, b) => a.ok - b.ok || (a.limite || '9999').localeCompare(b.limite || '9999')); if (!ys.length) return '';
    return '<div class="card"><div class="fila" style="justify-content:space-between"><div class="t1">' + esc(g) + '</div><div class="t2">' + ys.filter(x => x.ok).length + ' de ' + ys.length + '</div></div>' + ys.map(x => filaPend(f, x, edita)).join('') + '</div>';
  }).join('');
}
function filaPend(f, x, edita) {
  const abierto = S.pen === x.r && edita, na = x.v === 'N/A';
  const sub = [x.staff ? '' : x.resp, x.ok ? '' : textoLimite(x), x.d].filter(Boolean).join(' · ');
  const cu = '<span class="pn">' + esc(x.r) + (x.pend ? ' <span class="pend">⏳</span>' : '') + '</span>' + (sub ? '<span class="det2 ' + nivel(x) + '">' + esc(sub) + '</span>' : '');
  const chip = na ? '<span class="chip">No aplica</span>' : '';
  if (!edita) return '<div class="pen' + (x.ok ? ' ok' : '') + '"><span class="tic">' + (x.ok ? '✓' : '') + '</span><div class="cu">' + cu + '</div>' + chip + '</div>';
  if (x.staff) {
    const rot = ' data-p="abrir" data-i="' + esc(x.r) + '" aria-expanded="' + abierto + '"';
    return '<div class="pen' + (x.ok ? ' ok' : '') + '"><button class="tic auto"' + rot + ' aria-label="Elegir o confirmar ' + esc(x.r) + '">' + (x.ok ? '✓' : '+') + '</button><button class="cu"' + rot + '>' + cu + '</button>' + chip + '</div>' +
      (abierto ? '<div class="panel">' + (f.staffUrl ? puestoHtml(f, x.r, staffVista(f)) : '<div class="t2" style="padding-top:8px">Este show todavía no tiene planilla de staff.</div>') + '</div>' : '');
  }
  let h = '<div class="pen' + (x.ok ? ' ok' : '') + (abierto ? ' ab' : '') + '"><button class="tic" data-p="tic" data-i="' + esc(x.r) + '" aria-pressed="' + x.ok + '" aria-label="' + (x.ok ? 'Volver a dejar pendiente: ' : 'Marcar resuelto: ') + esc(x.r) + '">' + (x.ok ? '✓' : '') + '</button>' +
    '<button class="cu" data-p="abrir" data-i="' + esc(x.r) + '" aria-expanded="' + abierto + '">' + cu + '</button>' + chip + '</div>';
  if (abierto) {
    const op = (v, t, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>', eq = f.equipo || f.resp, gente = eq.concat(x.resp && eq.indexOf(x.resp) < 0 ? [x.resp] : []);
    h += '<div class="panel">' + (x.r === 'Seguros' ? resumenSeguro(f) : '') + '<div class="r2i"><div><label for="pEst">Estado</label><select id="pEst">' + op('No', x.r === 'Anunciado' ? 'No' : 'Falta', !x.ok) + op('Resuelto', x.r === 'Anunciado' ? 'Sí' : 'Resuelto', x.ok && !na) + op('N/A', 'No aplica', na) + '</select></div>' +
      '<div><label for="pVence">Fecha límite</label><input id="pVence" type="date" value="' + esc(x.limite) + '"></div></div>' +
      '<label for="pResp">Responsable</label><select id="pResp">' + op('', 'Sin asignar', !x.resp) + gente.map(n => op(n, n, n === x.resp)).join('') + '</select>' +
      notaPen(x) + extrasPen(f, x) + (x.porFecha ? '' : tildeGira('pGira', otrasGira(f).length, 'Estado y responsable también en')) + // Anunciado: cada fecha de la gira va aparte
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
  let h = '<h2 class="sec">Lugar</h2><div class="card">';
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

/* ---------- Toda la gira junta ---------- */
/** Las otras fechas de la misma gira que todavía no pasaron. */
const otrasGira = f => f.gira ? S.datos.fechas.filter(g => g.gira === f.gira && g.id !== f.id && (diasA(g) === null || diasA(g) >= 0)) : [];
const nFechas = n => n === 1 ? 'la otra fecha' : 'las otras ' + n + ' fechas';
const tildeGira = (id, n, t) => n ? '<label class="tilde" for="' + id + '"><input type="checkbox" id="' + id + '"><span>' + t + ' ' + nFechas(n) + ' de la gira</span></label>' : '';
/** Fechas de la gira donde se puede sumar a la persona: no se pisa a otra, ni un "No va", ni a quien dijo que no. */
function fechasPara(f, puesto, nombre, conf) {
  return otrasGira(f).filter(g => g.staffUrl).filter(g => {
    const xs = staffVista(g).filter(x => x.puesto === puesto), suya = xs.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
    if (suya) return suya.conf !== conf && suya.conf === 'Pendiente';
    return !xs.some(x => (x.nombre && x.conf !== 'No') || (!x.nombre && x.conf === 'No va'));
  });
}
const avisoGira = (hechas, total) => toast(hechas ? 'También en ' + hechas + (hechas === 1 ? ' fecha más' : ' fechas más') + ' de la gira.' + (hechas < total ? ' Las que ya tenían otra cosa cargada no se tocaron.' : '') : 'Las otras fechas ya tenían algo cargado: no se tocaron.');
async function staffGira(f, puesto, nombre, conf) {
  const gs = fechasPara(f, puesto, nombre, conf); for (const g of gs) await opStaff(g, 'agregar', puesto, nombre, conf);
  avisoGira(gs.length, otrasGira(f).length);
}
/** "No lleva" en el resto de la gira: solo donde no hay nadie cargado. */
const fechasNoVa = (f, puesto) => otrasGira(f).filter(g => g.staffUrl && !staffVista(g).some(x => x.puesto === puesto && (x.nombre || x.conf === 'No va')));
/** Abre un pendiente; si es de staff y no hay nadie, va directo a elegir. */
function abrirPen(f, r) {
  const x = f && hayPend() && pendientes(f).find(y => y.r === r); S.pen = x ? r : '';
  S.agregando = x && x.staff && f.staffUrl && !x.d && x.v !== 'N/A' ? r : '';
}

/* ---------- Seguro del staff ---------- */
const conSeguro = f => staffVista(f).filter(x => x.nombre && x.conf !== 'No' && x.conf !== 'No va');
function chipSeguro(x) {
  if (x.seguro === undefined || x.conf === 'No' || x.conf === 'No va') return ''; // recién cargado sin señal: todavía no se sabe
  return x.seguro === 'Póliza OK' ? '<span class="chip ok">Asegurado</span>' : x.sinDatos ? '<span class="chip bad">Faltan datos para el seguro</span>' : x.seguro === 'Pedido' ? '<span class="chip warn">Seguro pedido</span>' : '<span class="chip">Seguro sin pedir</span>';
}
function resumenSeguro(f) {
  const vistos = {}, xs = conSeguro(f).filter(x => x.seguro !== undefined && !vistos[x.nombre.toLowerCase()] && (vistos[x.nombre.toLowerCase()] = 1)); if (!xs.length) return '';
  const de = q => xs.filter(q).map(x => x.nombre), ok = de(x => x.seguro === 'Póliza OK'), faltan = de(x => x.seguro !== 'Póliza OK' && x.sinDatos), pedido = de(x => x.seguro === 'Pedido' && !x.sinDatos), sin = de(x => x.seguro !== 'Póliza OK' && x.seguro !== 'Pedido' && !x.sinDatos);
  const l = (t, ns, c) => ns.length ? '<div class="seguro ' + c + '"><b>' + t + '</b> ' + esc(ns.join(', ')) + '</div>' : '';
  return '<div class="t2" style="margin-top:8px">Seguro: ' + ok.length + ' de ' + xs.length + ' con póliza</div>' + l('Faltan datos:', faltan, 'bad') + l('Sin pedir:', sin, '') + l('Pedido:', pedido, '') + (ok.length ? l('Asegurados:', ok, '') : '') +
    (faltan.length ? '<div class="t2">Les falta DNI o fecha de nacimiento en la Base de staff: pasales el formulario de alta.</div>' : '');
}

/* ---------- Contactos ---------- */
const dato = x => { const t = String(x || '').trim(); return t === '[A COMPLETAR]' ? '' : t; };
const CAMPOS_CONT = ['rol', 'nombre', 'empresa', 'tel', 'mail', 'notas'];
function ponerContacto(lista, f, op) {
  const c = lista.find(x => x.k === op.k); if (c) return Object.assign(c, op.cambios);
  if (op.nuevo && (op.para === f.id || (f.gira && op.para === f.gira))) { const n = Object.assign({ id: op.para, k: op.k }, op.cambios); lista.push(n); return n; }
}
function contactosVista(f) {
  const xs = f.contactos.map(c => Object.assign({}, c));
  S.cola.forEach(o => { if (o.op.tipo === 'contacto') { const c = ponerContacto(xs, f, o.op); if (c) c.pend = true; } });
  return xs;
}
/** Los de toda la gira los cambia quien tiene la gira asignada (lo controla también la Base). */
const editaContacto = (f, c) => !!(S.datos.roles && c.k && (c.id === f.id || S.datos.giras[f.gira]));
const notaAuto = t => /^(cargad[oa] (por|desde)|gira creada por|pasado desde) [^.]*\.?$/i.test(String(t || '').trim());
function contactoHtml(f, c) {
  const tel = dato(c.tel).replace(/[^\d+]/g, ''), mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dato(c.mail)) ? dato(c.mail) : '', edita = editaContacto(f, c), nom = dato(c.nombre) || dato(c.empresa) || '[A COMPLETAR]';
  const ac = (tel ? '<a href="tel:' + esc(tel) + '">Llamar</a><a href="https://wa.me/' + esc(telWA(c.tel)) + '" target="_blank" rel="noopener">WhatsApp</a>' : edita ? '<button data-p="contEditar" data-i="' + esc(c.k) + '">Cargar teléfono</button>' : '') + (mail ? '<a href="mailto:' + esc(mail) + '">Mail</a>' : '');
  return '<div class="cont"><div class="fila"><div class="cu"><div class="t1">' + esc(nom) + (c.pend ? ' <span class="pend">⏳</span>' : '') + '</div><div class="t2">' + esc([dato(c.rol), dato(c.nombre) ? dato(c.empresa) : '', c.id === f.gira && f.gira ? 'toda la gira' : ''].filter(Boolean).join(' · ')) + '</div></div>' +
    (edita ? '<button class="btn s" data-p="contEditar" data-i="' + esc(c.k) + '" aria-label="Editar a ' + esc(nom) + '">Editar</button>' : '') + '</div>' +
    (dato(c.notas) && !notaAuto(c.notas) ? '<div class="pre t2">' + esc(c.notas) + '</div>' : '') + (ac ? '<div class="accesos">' + ac + '</div>' : '') + '</div>';
}
function formContacto(f, c, previo) {
  // un "Contacto clave" escrito a mano se reemplaza al cargar el primero: se trae para no perderlo
  const d = c || { rol: '', notas: previo, mail: (/[^\s@·(]+@[^\s@·)]+\.[a-z]{2,}/i.exec(previo) || [''])[0] };
  const inp = (id, t, v, x) => '<label for="' + id + '">' + t + '</label><input id="' + id + '" value="' + esc(dato(v)) + '" autocomplete="off"' + (x || '') + '>';
  return '<div class="cont"><div class="t1">' + (c ? 'Editar contacto' : 'Contacto nuevo') + '</div><label for="cRol">Rol</label><select id="cRol"><option value="">Elegir</option>' + S.datos.roles.map(r => '<option' + (r === d.rol ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select>' +
    inp('cNom', 'Nombre', d.nombre) + inp('cEmp', 'Empresa o lugar', d.empresa) + inp('cTel', 'Teléfono', d.tel, ' type="tel"') + inp('cMail', 'Mail', d.mail, ' type="email" autocapitalize="off"') + '<label for="cNot">Notas</label><textarea id="cNot">' + esc(dato(d.notas)) + '</textarea>' +
    (!c && S.datos.giras[f.gira] ? '<label class="tilde" for="cGira"><input type="checkbox" id="cGira"><span>Sirve para toda la gira</span></label>' : '') +
    '<div class="accesos"><button data-p="contCerrar">Cancelar</button><button class="pri" data-p="contGuardar">Guardar contacto</button></div></div>';
}
function tabContactos(f) {
  const xs = contactosVista(f), previo = xs.length ? '' : dato(f.clave);
  return '<div class="card">' + xs.map(c => S.contEd === c.k && editaContacto(f, c) ? formContacto(f, c) : contactoHtml(f, c)).join('') +
    (!xs.length && S.contEd !== 'nuevo' ? '<div class="t2">' + (previo ? 'En la Base figura: <span style="color:var(--tx)">' + esc(previo) + '</span>' : 'Sin contactos cargados.') + '</div>' : '') +
    (S.contEd === 'nuevo' ? formContacto(f, null, previo) : '') + '</div>' + (S.datos.roles && S.contEd !== 'nuevo' ? '<button class="btn" data-p="contEditar" data-i="nuevo">+ Agregar contacto</button>' : '');
}

/* ---------- Lo importante del show ---------- */
function cardImportante(f) {
  const c = contactosVista(f)[0], notas = dato(f.notas) && !notaAuto(f.notas) ? f.notas : '';
  const h = (notas ? '<div class="pre nota">' + esc(notas) + '</div>' : '') + (f.arreglo !== undefined ? kv('Arreglo (solo Tano)', f.arreglo || f.tipo || '[A COMPLETAR]') + kv('Pago (solo Tano)', f.pago) : '') +
    (c ? contactoHtml(f, c) : dato(f.clave) ? kv('Contacto', f.clave) : '');
  return h ? '<h2 class="sec">Lo importante</h2><div class="card">' + h + '</div>' : '';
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
  if (a === 'abrir') {
    if (S.pen === x.r) S.pen = S.agregando = ''; else abrirPen(f, x.r);
    renderQuieto(); return;
  }
  if (a === 'cerrar') { S.pen = ''; renderQuieto(); return; }
  if (a === 'guardar') {
    const v = val('#pEst'), vence = val('#pVence');
    const nuevo = { v: v === 'Resuelto' && x.v === 'Sí' ? 'Sí' : v, d: val('#pNota'), resp: val('#pResp'), vence: vence === x.auto ? '' : vence };
    const gira = $('#pGira') && $('#pGira').checked ? otrasGira(f) : [];
    S.pen = ''; renderQuieto(); await cambiarPend(f, x, nuevo);
    let n = 0;
    for (const g of gira) {
      const y = pendientes(g).find(z => z.r === x.r); if (!y) continue;
      const c = {};
      if (v !== y.v && !(v === 'Resuelto' && y.v === 'Sí') && (v !== 'No' || x.ok)) c.v = v; // "Falta" solo se copia si recién se lo volvió a abrir
      if (nuevo.resp && nuevo.resp !== y.resp && (g.equipo || g.resp).indexOf(nuevo.resp) >= 0) c.resp = nuevo.resp;
      if (Object.keys(c).length) { n++; await cambiarPend(g, y, c); }
    }
    if (gira.length) toast(n ? 'También en ' + n + (n === 1 ? ' fecha más' : ' fechas más') + ' de la gira.' : 'Las otras fechas ya estaban así.');
    return;
  }
  if (a === 'staffGira') { const [p, n, c] = t.dataset.x.split('|'); t.disabled = true; await staffGira(f, p, n, c); return; }
  if (a === 'novaGira') {
    const p = t.dataset.x, gs = fechasNoVa(f, p); if (!confirm('¿La gira no lleva ' + p + '? Se marca en esta fecha y en ' + (gs.length === 1 ? 'otra más.' : 'otras ' + gs.length + '.'))) return;
    for (const g of [f].concat(gs)) await opStaff(g, 'agregar', p, '', 'No va');
    avisoGira(gs.length, otrasGira(f).length); return;
  }
  if (a === 'contEditar') { S.contEd = t.dataset.i; S.tab = 'contactos'; renderQuieto(); const c = $('#cNom'); if (c) c.closest('.cont').scrollIntoView({ block: 'nearest' }); return; }
  if (a === 'contCerrar') { S.contEd = ''; renderQuieto(); return; }
  if (a === 'contGuardar') {
    const c = contactosVista(f).find(y => y.k === S.contEd), d = { rol: val('#cRol'), nombre: val('#cNom'), empresa: val('#cEmp'), tel: val('#cTel'), mail: val('#cMail'), notas: val('#cNot') };
    if (!d.nombre && !d.empresa) { marcarFalta(['#cNom', '#cEmp'], 'Poné el nombre o la empresa.'); return; }
    const base = {}, cambios = {}; CAMPOS_CONT.forEach(k => { base[k] = c ? dato(c[k]) : ''; if (d[k] !== base[k]) cambios[k] = d[k]; });
    const op = { uid: uid(), tipo: 'contacto', show: f.id, k: c ? c.k : 'C' + uid().replace(/[^0-9a-z]/gi, '').slice(-12), nuevo: !c, para: c ? c.id : $('#cGira') && $('#cGira').checked ? f.gira : f.id, base: base, cambios: cambios };
    S.contEd = ''; renderQuieto(); if (Object.keys(cambios).length) await encolar(op, (f.venue || f.id) + ' · contacto ' + (d.nombre || d.empresa)); return;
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
