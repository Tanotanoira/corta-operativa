/* Bandas y seguros fijos (Bandas.js en la Base): cualquiera de Corta añade una banda con sus integrantes y quedan fijos en el staff y en
 * el seguro de todos sus shows. Los DNI se mandan pero nunca vuelven: la app solo sabe si los datos están completos.
 * Lo que se está escribiendo vive en memoria (S.bf), no en el teléfono, porque tiene datos personales. */
const vacioBf = () => ({ nombre: '', dni: '', nac: '', pais: 'Argentina', rol: 'Banda', tel: '' });

async function cargarBandas() {
  if (S.bfCarg) return; S.bfCarg = true;
  try { const r = await api({ op: 'bandas' }, 60000); if (r.ok) { S.bandas = r.bandas; S.bfMsg = ''; await DB.set('bandas', r.bandas); } else S.bfMsg = r.msg || 'No pude traer las bandas.'; }
  catch (e) { S.bfMsg = 'Hace falta señal para ver las bandas.'; if (!S.bandas) S.bandas = (await DB.get('bandas')) || null; }
  S.bfCarg = false; S.bfLeido = true;
  if (S.vista === 'alta' && S.alta) { leerAlta(); S.alta.rev++; }
  if (S.vista === 'bandas' || S.vista === 'alta') render(true);
}
/** Bandas de la Base más lo que todavía no se subió. */
function bandasVista() {
  const bs = (S.bandas || []).map(b => Object.assign({}, b, { fijos: b.fijos.slice() }));
  S.cola.filter(o => o.op.tipo === 'banda').forEach(({ op }) => {
    let b = bs.find(x => igualN(x.artista, op.artista)); if (!b) bs.push(b = { artista: op.artista, edita: true, fijos: [] });
    b.pend = true; b.fijos = b.fijos.filter(x => !op.sacar.some(n => igualN(n, x.n)) && !op.sumar.some(m => igualN(m.nombre, x.n))).concat(op.sumar.map(m => ({ n: m.nombre, rol: m.rol, completo: !!(m.dni && m.nac && m.pais) })));
  });
  return bs.sort((a, b) => a.artista.localeCompare(b.artista, 'es'));
}

function vistaBandas() {
  if (S.bf) return formBanda();
  if (!S.bfLeido) setTimeout(cargarBandas, 0);
  let h = '<button class="volver" data-v="mas">‹ Más</button><h2>Bandas</h2><div class="t2" style="margin:0 2px 12px">Los integrantes quedan fijos: entran solos en el staff y en el seguro de todos los shows de la banda.</div>' +
    '<div class="accesos" style="margin:0 0 14px"><button class="pri" data-bf="nueva">+ Añadir banda</button></div>' + (S.bfMsg ? '<div class="banner">' + esc(S.bfMsg) + '</div>' : '');
  if (!S.bandas && !S.bfMsg) return h + '<div class="vacio">Cargando…</div>';
  bandasVista().forEach(b => {
    const mal = b.fijos.filter(x => !x.completo).length;
    h += '<div class="card"><div class="fila">' + avatar(b.artista, 38) + '<div style="flex:1;min-width:0"><div class="t1">' + esc(b.artista) + (b.pend ? ' <span class="chip warn" style="margin:0">⏳ sin subir</span>' : '') + '</div><div class="t2">' +
      (b.fijos.length ? b.fijos.length + (b.fijos.length === 1 ? ' integrante fijo' : ' integrantes fijos') : 'Sin integrantes fijos') + (mal ? ' · <span style="color:var(--warn)">a ' + mal + (mal === 1 ? ' le faltan' : ' les faltan') + ' datos para el seguro</span>' : '') + '</div></div>' +
      (b.edita && !b.pend ? '<button class="btn s" data-bf="editar" data-x="' + esc(b.artista) + '">' + (b.fijos.length ? 'Editar' : 'Completar') + '</button>' : '') + '</div>' +
      (b.fijos.length ? '<details><summary>Ver integrantes</summary>' + b.fijos.map(x => '<div class="kv"><span style="color:var(--tx)">' + esc(x.n) + ' <span class="t2">· ' + esc(x.rol) + '</span></span><span class="chip ' + (x.completo ? 'ok' : 'warn') + '" style="margin:0">' + (x.completo ? 'Datos completos' : 'Faltan datos') + '</span></div>').join('') + '</details>' : '') + '</div>';
  });
  return h;
}

function formBanda() {
  const F = S.bf, e = F.err || {}, roles = [...new Set(['Banda', 'Management'].concat(S.datos.puestos || []))];
  const inp = (k, c, t, tipo, extra) => { const id = 'bf_' + k + '_' + c, mal = e.k === k && e.c === c; return '<div><label for="' + id + '">' + t + '</label><input id="' + id + '" type="' + tipo + '" value="' + esc(F.ms[k][c]) + '" ' + (extra || '') + (mal ? ' class="err" aria-invalid="true"' : '') + '>' + (mal ? '<div class="errm">' + esc(e.msg) + '</div>' : '') + '</div>'; };
  let h = '<button class="volver" data-bf="salir">‹ ' + (F.desdeAlta ? 'Nueva fecha' : 'Bandas') + '</button><h2>' + (F.nueva ? 'Añadir banda' : esc(F.artista)) + '</h2>';
  if (F.nueva) h += '<div class="card"><label for="bf_art" style="margin-top:0">Nombre de la banda o artista</label><input id="bf_art" value="' + esc(F.artista) + '" autocomplete="off" maxlength="60"' + (e.c === 'art' ? ' class="err" aria-invalid="true"' : '') + '>' + (e.c === 'art' ? '<div class="errm">' + esc(e.msg) + '</div>' : '') + '</div>';
  if (F.fijos.length) h += '<h2 class="sec">Ya están fijos</h2><div class="card">' + F.fijos.map(x => { const s = F.sacar.indexOf(x.n) >= 0; return '<div class="kv"><span style="color:' + (s ? 'var(--mut);text-decoration:line-through' : 'var(--tx)') + '">' + esc(x.n) + (x.completo || s ? '' : ' <span class="chip warn" style="margin:0">Faltan datos</span>') + '</span><span style="display:flex;gap:6px">' + (x.completo || s || F.ms.some(m => igualN(m.nombre, x.n)) ? '' : '<button class="btn s" data-bf="completar" data-x="' + esc(x.n) + '">Completar</button>') + '<button class="btn s' + (s ? '' : ' peligro') + '" data-bf="sacar" data-x="' + esc(x.n) + '">' + (s ? 'Dejar' : 'Sacar') + '</button></span></div>'; }).join('') +
    (F.sacar.length ? '<p class="t2">Deja de sumarse a los shows nuevos. En los que ya está cargado, sacalo desde Staff.</p>' : '') + '</div>';
  h += '<h2 class="sec">' + (F.fijos.length ? 'Sumar o completar' : 'Integrantes') + '</h2><div class="t2" style="margin:0 4px 10px">Copiá los datos del DNI, no de memoria: si hay un número mal, esa persona puede quedar sin seguro o sin entrar al lugar.</div>';
  F.ms.forEach((m, k) => {
    h += '<div class="card"><div class="fila" style="justify-content:space-between"><div class="t1">' + esc(m.nombre || 'Integrante ' + (k + 1)) + '</div>' + (F.ms.length > 1 || F.fijos.length ? '<button class="btn s peligro" data-bf="quitar" data-x="' + k + '" aria-label="Quitar a ' + esc(m.nombre || 'integrante ' + (k + 1)) + '">Quitar</button>' : '') + '</div>' +
      inp(k, 'nombre', 'Nombre y apellido', 'text', 'autocomplete="off" maxlength="60"' + (m.fijo ? ' readonly' : '')) + '<div class="grid2">' + inp(k, 'dni', 'DNI o pasaporte', 'text', 'autocomplete="off" maxlength="14"') + inp(k, 'nac', 'Nacimiento', 'date') + inp(k, 'pais', 'Nacionalidad', 'text', 'autocomplete="off" maxlength="40"') +
      '<div><label for="bf_' + k + '_rol">Rol</label><select id="bf_' + k + '_rol">' + roles.map(r => '<option' + (r === m.rol ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select></div></div>' + inp(k, 'tel', 'WhatsApp (opcional)', 'tel', 'autocomplete="off"') + '</div>';
  });
  return h + '<div class="accesos" style="margin:0 0 12px"><button data-bf="mas">+ Otro integrante</button></div>' + (e.msg && !e.c ? '<div class="errm" style="margin:0 4px 10px">' + esc(e.msg) + '</div>' : '') + '<div class="guardar"><button class="btn" data-bf="salir">Cancelar</button><button class="btn p" data-bf="guardar">Guardar</button></div>';
}
/** Pasa lo escrito en la pantalla a S.bf. */
function leerBf() {
  const F = S.bf, a = $('#bf_art'); if (a) F.artista = a.value.trim().replace(/\s+/g, ' ');
  F.ms.forEach((m, k) => ['nombre', 'dni', 'nac', 'pais', 'rol', 'tel'].forEach(c => { const x = document.getElementById('bf_' + k + '_' + c); if (x) m[c] = x.value.trim(); }));
}
const usadoBf = m => m.nombre || m.dni || m.nac || m.tel;
/** Mismas reglas que la Base (integrante_): acá, para avisar al lado del campo. */
function errorBf() {
  const F = S.bf;
  if (F.nueva) { if (F.artista.length < 2) return { c: 'art', msg: 'Poné el nombre de la banda.' }; const y = bandasVista().find(b => igualN(b.artista, F.artista)); if (y && y.fijos.length) return { c: 'art', msg: y.artista + ' ya está cargada. Buscala en la lista.' }; }
  for (let k = 0; k < F.ms.length; k++) {
    const m = F.ms[k]; if (!usadoBf(m)) continue;
    const arg = !m.pais || /^argentin/i.test(m.pais), dni = m.dni.replace(/[\s.\-]/g, '').toUpperCase(), edad = m.nac ? (Date.now() - fechaDe(m.nac)) / 31557600000 : 20;
    if (!/^\S+ +\S/.test(m.nombre) || /[,;=<>"]/.test(m.nombre)) return { k: k, c: 'nombre', msg: 'Nombre y apellido, sin comas.' };
    if (dni && !(arg ? /^\d{7,8}$/ : /^[A-Z0-9]{5,14}$/).test(dni)) return { k: k, c: 'dni', msg: arg ? 'Son 7 u 8 números.' : 'Revisá el documento.' };
    if (!(edad >= 10 && edad <= 95)) return { k: k, c: 'nac', msg: 'Revisá la fecha.' };
    if (F.ms.some((o, j) => j < k && usadoBf(o) && igualN(o.nombre, m.nombre))) return { k: k, c: 'nombre', msg: 'Está dos veces.' };
    if (dni && F.ms.some((o, j) => j < k && o.dni.replace(/[\s.\-]/g, '').toUpperCase() === dni)) return { k: k, c: 'dni', msg: 'Es el mismo DNI que otro integrante.' };
  }
  if (!F.ms.some(usadoBf) && !F.sacar.length) return { msg: 'Sumá al menos un integrante.' };
  return null;
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-bf]'); if (!t || !S.datos || esBanda()) return;
  const a = t.dataset.bf, x = t.dataset.x, F = S.bf; if (F) { leerBf(); F.err = null; }
  if (a === 'nueva') { S.bf = { nueva: true, artista: '', fijos: [], sacar: [], ms: [vacioBf()] }; render(); window.scrollTo(0, 0); $('#bf_art').focus(); return; }
  if (a === 'editar') { const b = bandasVista().find(y => y.artista === x); if (!b) return; S.bf = { nueva: false, artista: b.artista, fijos: b.fijos, sacar: [], ms: b.fijos.length ? [] : [vacioBf()] }; render(); window.scrollTo(0, 0); return; }
  if (!F) return;
  if (a === 'salir') { if (F.ms.some(usadoBf) && !confirm('¿Salir sin guardar? Se pierde lo que escribiste.')) return; S.bf = null; if (F.desdeAlta) volverAlAlta(); else render(); return; }
  if (a === 'mas') { F.ms.push(vacioBf()); render(); const n = document.getElementById('bf_' + (F.ms.length - 1) + '_nombre'); if (n) { n.scrollIntoView({ block: 'center' }); n.focus(); } return; }
  if (a === 'quitar') { F.ms.splice(+x, 1); S.formN++; render(); return; }
  if (a === 'completar') { const f = F.fijos.find(y => y.n === x); F.ms.push(Object.assign(vacioBf(), { nombre: x, rol: f ? f.rol : 'Banda', fijo: true })); render(); const n = document.getElementById('bf_' + (F.ms.length - 1) + '_dni'); if (n) { n.scrollIntoView({ block: 'center' }); n.focus(); } return; }
  if (a === 'sacar') { F.sacar = F.sacar.indexOf(x) >= 0 ? F.sacar.filter(n => n !== x) : F.sacar.concat(x); render(); return; }
  if (a === 'guardar') {
    F.err = errorBf(); if (F.err) { S.formN++; render(); const m = $('.err'); if (m) { m.scrollIntoView({ block: 'center' }); m.focus(); } return; }
    const ms = F.ms.filter(usadoBf), faltan = ms.filter(m => !m.dni || !m.nac || !m.pais).map(m => m.nombre);
    if (faltan.length && !confirm('A ' + faltan.join(', ') + (faltan.length === 1 ? ' le faltan' : ' les faltan') + ' datos para el seguro. ¿Guardar igual y completarlo después?')) return;
    const op = { uid: uid(), tipo: 'banda', artista: F.artista, nueva: F.nueva, sacar: F.sacar, sumar: ms.map(m => ({ nombre: m.nombre.replace(/\s+/g, ' '), dni: m.dni, nac: m.nac, pais: m.pais, rol: m.rol, tel: m.tel })) };
    S.bf = null; window.scrollTo(0, 0); if (F.desdeAlta) volverAlAlta(op.artista);
    await encolar(op, 'Banda ' + op.artista + (ms.length ? ' · ' + ms.map(m => m.nombre).join(', ') : '') + (op.sacar.length ? ' · sin ' + op.sacar.join(', ') : ''));
    toast('Guardado. En menos de una hora entran en el staff de los shows ya cargados.');
  }
});
/** Cuando la Base confirma: se vuelve a pedir la lista. */
function alSubirBanda(op) { if (op.tipo === 'banda') { S.bfLeido = false; if (S.vista === 'bandas') setTimeout(() => render(true), 0); } }
/** Al corregir un campo marcado, el aviso se va en el momento. */
document.addEventListener('input', ev => {
  const x = ev.target; if (!S.bf || !/^bf_/.test(x.id || '') || !x.classList.contains('err')) return;
  x.classList.remove('err'); x.removeAttribute('aria-invalid'); S.bf.err = null; const m = x.nextElementSibling; if (m && m.classList.contains('errm')) m.remove();
});
