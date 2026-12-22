/* Accesos del equipo (Accesos.js en la Base): Tano le da acceso a cualquier show o gira a las personas que quiera, y suma o da de baja
 * gente del equipo. El acceso extra muestra y deja editar todo lo operativo, nunca la plata. Dar acceso anda sin señal (cola);
 * sumar o dar de baja a alguien necesita señal, porque crea o corta su link. */
const igualN = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
/** Los que ya lo ven por estar a cargo: responsables, road manager y Tano. */
const aCargo = f => [...new Set(respDe(f).concat((f.equipo || []).filter(n => !(f.acc || []).some(x => igualN(x, n)))).concat(S.datos.tano || []).filter(Boolean))];
function accDe(f) {
  let a = (f.acc || []).slice();
  S.cola.forEach(o => { if (o.op.tipo === 'acceso' && (o.op.show === f.id || (o.op.gira && o.op.gira === f.gira))) a = a.filter(x => !o.op.sacar.some(y => igualN(x, y))).concat(o.op.sumar.filter(y => !a.some(x => igualN(x, y)))); });
  return a;
}
const accPend = f => S.cola.some(o => o.op.tipo === 'acceso' && (o.op.show === f.id || (o.op.gira && o.op.gira === f.gira)));

function kvAcceso(f) {
  const a = accDe(f), tano = S.datos.yo.esTano;
  if (esBanda() || f.nuevo || (!tano && !a.length)) return '';
  let h = '<div class="kv"><span>También con acceso</span><span>' + (a.length ? esc(a.join(', ')) : 'Nadie más') + (accPend(f) ? ' <span class="chip warn">⏳ sin subir</span>' : '') +
    (tano && S.accEd !== f.id ? ' <button class="btn s" data-acc="abrir">Dar acceso</button>' : '') + '</span></div>';
  if (tano && S.accEd === f.id) h += panelAcceso(f, a);
  return h;
}
function panelAcceso(f, a) {
  const ya = aCargo(f), gente = (S.datos.equipo || []).filter(n => !ya.some(x => igualN(x, n))).sort((x, y) => x.localeCompare(y, 'es'));
  return '<div class="panel acc"><p class="t2">Ven y editan todo lo operativo: hoja de ruta, staff, contactos y pendientes. No ven la plata.' + (ya.length ? ' Ya lo ven: ' + esc(ya.join(', ')) + '.' : '') + '</p>' +
    (gente.length ? gente.map((n, k) => '<label class="tilde" for="ac' + k + '"><input type="checkbox" id="ac' + k + '" data-n="' + esc(n) + '"' + (a.some(x => igualN(x, n)) ? ' checked' : '') + '><span>' + esc(n) + '</span></label>').join('') : '<p class="t2">Todo el equipo ya lo ve.</p>') +
    (f.gira ? '<label class="tilde" for="acGira"><input type="checkbox" id="acGira" checked><span><b>Para toda la gira ' + esc((S.datos.giras[f.gira] || {}).nombre || f.gira) + '</b></span></label>' : '') +
    '<button class="enl" data-acc="equipo">¿Falta alguien? Sumalo al equipo</button>' +
    '<div class="accesos"><button data-acc="cerrar">Cancelar</button><button class="pri" data-acc="guardar">Guardar</button></div></div>';
}

function formEquipo() {
  if (!S.eqAlta) return '<div class="accesos" style="margin:0 0 12px"><button class="pri" data-acc="nueva">+ Sumar persona</button></div>';
  const v = S.eqAlta, e = v.err || {}, campo = (id, t, tipo, extra) => '<label for="eq_' + id + '">' + t + '</label><input id="eq_' + id + '" type="' + tipo + '" value="' + esc(v[id] || '') + '"' + (e.campo === id ? ' class="err" aria-invalid="true"' : '') + ' ' + extra + '>' + (e.campo === id ? '<div class="errm">' + esc(e.msg) + '</div>' : '');
  return '<div class="card"><div class="t1">Sumar persona al equipo</div>' + campo('nombre', 'Nombre (como la van a ver en la app)', 'text', 'autocomplete="off" maxlength="40"') + campo('mail', 'Mail de Google (para abrir los archivos de Drive)', 'email', 'autocomplete="off" autocapitalize="none"') + campo('tel', 'WhatsApp (opcional)', 'tel', 'autocomplete="off" placeholder="+54 9 11 …"') +
    (e.msg && !e.campo ? '<div class="errm">' + esc(e.msg) + '</div>' : '') +
    '<p class="t2" style="margin-top:12px">No ve ningún show hasta que le des acceso. Sí ve el directorio del staff con sus teléfonos, los posteos y las convocatorias, como todo el equipo.</p>' +
    '<div class="accesos"><button data-acc="cancelarNueva">Cancelar</button><button class="pri" data-acc="sumar"' + (S.eqCargando ? ' disabled' : '') + '>' + (S.eqCargando ? 'Sumando…' : 'Sumar') + '</button></div></div>';
}
/** El directorio de nombres de la app sale de lo bajado: se actualiza sin esperar la próxima bajada. */
function equipoActualizado(eq) { S.equipo = eq; S.datos.equipo = eq.map(p => p.nombre).filter(n => !igualN(n, S.datos.tano) && !igualN(n, S.datos.yo.nombre)); DB.set('datos', S.datos); }

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-acc]'); if (!t || !S.datos || !S.datos.yo.esTano) return;
  const a = t.dataset.acc, f = S.datos.fechas.find(x => x.id === S.show);
  if (a === 'abrir' && f) { S.accEd = f.id; render(); return; }
  if (a === 'cerrar') { S.accEd = ''; render(); return; }
  if (a === 'equipo') { S.accEd = ''; S.vista = 'equipo'; S.eqAlta = {}; render(); window.scrollTo(0, 0); return; }
  if (a === 'guardar' && f) {
    const antes = accDe(f), gira = f.gira && $('#acGira') && $('#acGira').checked, sumar = [], sacar = [];
    document.querySelectorAll('.panel.acc input[data-n]').forEach(c => { const n = c.dataset.n, ya = antes.some(x => igualN(x, n)); if (c.checked && (!ya || gira)) sumar.push(n); if (!c.checked && ya) sacar.push(n); });
    S.accEd = '';
    const cambia = sacar.length || sumar.some(n => !antes.some(x => igualN(x, n))) || (gira && sumar.some(n => S.datos.fechas.some(x => x.gira === f.gira && !accDe(x).some(y => igualN(y, n)))));
    if (!cambia) { render(); return; }
    const txt = [sumar.length ? 'acceso a ' + sumar.join(', ') : '', sacar.length ? 'sin acceso: ' + sacar.join(', ') : ''].filter(Boolean).join(' · ');
    await encolar(Object.assign({ uid: uid(), tipo: 'acceso', sumar: sumar, sacar: sacar }, gira ? { gira: f.gira } : { show: f.id }), (gira ? f.gira : f.id) + ' · ' + txt); return;
  }
  if (a === 'nueva') { S.eqAlta = {}; render(); const n = $('#eq_nombre'); if (n) n.focus(); return; }
  if (a === 'cancelarNueva') { S.eqAlta = null; render(); return; }
  if (a === 'sumar') {
    if (S.eqCargando) return;
    const v = { nombre: $('#eq_nombre').value.trim(), mail: $('#eq_mail').value.trim(), tel: $('#eq_tel').value.trim() }; S.eqAlta = v;
    if (!v.nombre) v.err = { campo: 'nombre', msg: 'Falta el nombre.' }; else if (!/^\S+@\S+\.\S+$/.test(v.mail)) v.err = { campo: 'mail', msg: 'Revisá el mail.' }; else if (!navigator.onLine) v.err = { msg: 'Necesitás señal para sumar a alguien: se crea su link.' };
    if (v.err) { render(); return; }
    S.eqCargando = true; render();
    try { const r = await api({ op: 'equipoAlta', nombre: v.nombre, mail: v.mail, tel: v.tel }); if (r.ok) { S.eqAlta = null; equipoActualizado(r.equipo); toast(v.nombre + ' ya está en el equipo. Mandale su link y dale acceso a sus shows.'); } else v.err = { campo: r.campo, msg: r.msg || 'No se pudo sumar.' }; }
    catch (e) { v.err = { msg: 'No llegó la respuesta. Fijate en la lista si quedó antes de probar de nuevo.' }; S.equipo = null; }
    S.eqCargando = false; render(); return;
  }
  if (a === 'baja') {
    const n = t.dataset.x; if (!navigator.onLine) { toast('Necesitás señal para dar de baja.'); return; }
    if (!confirm('¿Dar de baja a ' + n + '? Su link deja de andar y pierde el acceso a los archivos. Lo que cargó queda.')) return;
    t.disabled = true;
    try { const r = await api({ op: 'equipoBaja', nombre: n }, 180000); if (r.ok) { equipoActualizado(r.equipo); toast(r.aviso || n + ' ya no tiene acceso.'); } else toast(r.msg || 'No se pudo dar de baja.'); }
    catch (e) { toast('No llegó la respuesta: fijate en la lista.'); S.equipo = null; }
    render();
  }
});

/** Cuando la Base confirma. */
function alSubirAcceso(op, x) {
  if (op.tipo !== 'acceso' || !x.acc) return;
  S.datos.fechas.filter(f => op.gira ? f.gira === op.gira : f.id === op.show).forEach(f => {
    f.acc = (f.acc || []).filter(n => !op.sacar.some(y => igualN(n, y))).concat(op.sumar.filter(y => !(f.acc || []).some(n => igualN(n, y))));
    f.equipo = [...new Set((f.equipo || []).filter(n => !op.sacar.some(y => igualN(n, y)) || respDe(f).some(r => igualN(r, n))).concat(op.sumar))];
  });
}
