/* Corta · Invitados y acreditaciones de prensa por show (pestaña "Invitados" del detalle).
 * - Dos listas en la misma pestaña: Invitados y Prensa, cada una por orden alfabético, con el total de personas (+ acompañantes).
 * - La cargan los que ven el show (Tano, responsables y road manager). Funciona sin señal: lo nuevo se ve con ⏳ y se sube solo.
 * - "Copiar lista" anda sin señal (texto para mandar por WhatsApp). "Exportar a Sheets" arma o actualiza la planilla del show.
 */
const LISTAS_INV = ['Invitados', 'Prensa'];
const ESTADOS_INV = ['Pendiente', 'Confirmado', 'No va'];
const azInv = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });

function invitadosVista(f) {
  const base = (((S.datos && S.datos.invitados) || {})[f.id] || []).map(x => Object.assign({}, x));
  S.cola.filter(o => o.op.tipo === 'invitado').forEach(o => {
    const op = o.op;
    if (op.accion === 'crear' && op.show === f.id && !base.some(x => x.id === op.id)) base.push(Object.assign({ id: op.id, show: f.id, acomp: 0, estado: 'Pendiente', rev: 0, nuevo: true, pend: true }, op.datos));
    const x = base.find(y => y.id === op.id); if (!x) return;
    x.pend = true;
    if (op.accion === 'editar') Object.assign(x, op.cambios);
    if (op.accion === 'borrar') x.borrado = true;
  });
  return base.filter(x => !x.borrado);
}
const personasInv = xs => xs.filter(x => x.estado !== 'No va').reduce((t, x) => t + 1 + (Number(x.acomp) || 0), 0);
const cuentaInv = f => invitadosVista(f).length;

function chipInv(x) {
  if (x.estado === 'Confirmado') return '<span class="chip ok">Confirmado</span>';
  if (x.estado === 'No va') return '<span class="chip">No va</span>';
  return '<span class="chip warn">Pendiente</span>';
}

function filaInv(f, x) {
  const sub = [x.lista === 'Prensa' ? x.medio : x.de ? 'De parte de ' + x.de : '', x.notas].filter(Boolean).join(' · ');
  return '<button class="fila-inv' + (x.estado === 'No va' ? ' apagada' : '') + '" data-iv="editar" data-id="' + esc(x.id) + '">' +
    '<span class="ni"><span class="t1">' + esc(x.nombre) + (Number(x.acomp) ? ' <span class="acomp">+' + Number(x.acomp) + '</span>' : '') + '</span>' +
    (sub ? '<span class="t2">' + esc(sub) + '</span>' : '') + '</span>' +
    '<span class="chips">' + (x.pend ? '<span class="chip warn">⏳ sin subir</span>' : '') + chipInv(x) + '</span></button>';
}

function formInv(f, x, lista) {
  const v = x || { lista: lista, nombre: '', acomp: 0, de: '', medio: '', estado: 'Pendiente', notas: '' };
  const prensa = v.lista === 'Prensa';
  const op = (val, t, sel) => '<option value="' + esc(val) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>';
  return '<div class="cont form-inv"><div class="t1">' + (x ? 'Editar' : prensa ? 'Acreditación de prensa' : 'Invitado nuevo') + '</div>' +
    '<label for="iNom">Nombre y apellido</label><input id="iNom" value="' + esc(v.nombre) + '" autocomplete="off" autocapitalize="words">' +
    '<div class="r2i"><div><label for="iAc">Acompañantes</label><select id="iAc">' + [0, 1, 2, 3, 4, 5, 6, 8, 10].map(n => op(n, n ? '+' + n : 'Ninguno', Number(v.acomp) === n)).join('') + '</select></div>' +
    '<div><label for="iEs">Estado</label><select id="iEs">' + ESTADOS_INV.map(e => op(e, e, v.estado === e)).join('') + '</select></div></div>' +
    (prensa ? '<label for="iDe">Medio</label><input id="iDe" value="' + esc(v.medio) + '" autocomplete="off" placeholder="Diario, radio, cuenta">'
      : '<label for="iDe">De parte de <span class="opc">(opcional)</span></label><input id="iDe" value="' + esc(v.de) + '" autocomplete="off" placeholder="Banda, venue, prensa">') +
    '<label for="iNo">Notas <span class="opc">(opcional)</span></label><input id="iNo" value="' + esc(v.notas) + '" autocomplete="off">' +
    '<div class="accesos">' + (x ? '<button class="peligro" data-iv="sacar" data-id="' + esc(x.id) + '">Sacar</button>' : '') + '<button data-iv="cerrar">Cancelar</button><button class="pri" data-iv="guardar" data-id="' + esc(x ? x.id : '') + '" data-lista="' + esc(v.lista) + '">Guardar</button></div></div>';
}

function tabInvitados(f) {
  const xs = invitadosVista(f), ed = S.invEd || '';
  let h = '';
  LISTAS_INV.forEach(l => {
    const ys = xs.filter(x => (x.lista || 'Invitados') === l).sort(azInv), n = personasInv(ys);
    h += '<div class="col-inv"><h2 class="sec">' + l + ' <span class="cuenta">' + (n === 1 ? '1 persona' : n + ' personas') + '</span></h2><div class="card">' +
      ys.map(x => ed === x.id ? formInv(f, x) : filaInv(f, x)).join('') +
      (!ys.length && ed !== 'nuevo:' + l ? '<div class="t2">' + (l === 'Prensa' ? 'Sin acreditaciones cargadas.' : 'Sin invitados cargados.') + '</div>' : '') +
      (ed === 'nuevo:' + l ? formInv(f, null, l) : '') + '</div>' +
      (ed !== 'nuevo:' + l ? '<button class="btn" data-iv="nuevo" data-lista="' + l + '">+ ' + (l === 'Prensa' ? 'Prensa' : 'Invitado') + '</button>' : '') + '</div>';
  });
  const url = (S.invUrl || {})[f.id];
  h = '<div class="listas-inv">' + h + '</div>' +
    '<div class="accesos acc-inv"><button data-iv="copiar"' + (xs.length ? '' : ' disabled') + '>Copiar lista</button>' +
    '<button class="pri" data-iv="exportar"' + (xs.length && !S.invExp ? '' : ' disabled') + '>' + (S.invExp ? 'Armando la planilla…' : 'Exportar a Sheets') + '</button></div>' +
    (url ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">Abrir la planilla</a>' : '') +
    '<div class="t2" style="margin:8px 2px">La planilla tiene Invitados y Prensa lado a lado, cada una de la A a la Z, sin los que no van. Se actualiza siempre la misma.</div>';
  return h;
}

function textoInv(f) {
  const xs = invitadosVista(f).filter(x => x.estado !== 'No va');
  const linea = x => '• ' + x.nombre + (Number(x.acomp) ? ' +' + x.acomp : '') + (x.lista === 'Prensa' && x.medio ? ' (' + x.medio + ')' : '');
  return [f.artista + ' · ' + (f.venue || '') + ' · ' + fechaCorta(f)].concat(LISTAS_INV.map(l => {
    const ys = xs.filter(x => (x.lista || 'Invitados') === l).sort(azInv);
    return ys.length ? '\n' + l.toUpperCase() + ' (' + personasInv(ys) + ')\n' + ys.map(linea).join('\n') : '';
  }).filter(Boolean)).join('\n');
}

function invitadoSubido(op) {
  const todos = S.datos.invitados = S.datos.invitados || {}, l = todos[op.show] = todos[op.show] || [];
  if (op.accion === 'crear' && !l.some(y => y.id === op.id)) l.push(Object.assign({ id: op.id, show: op.show, acomp: 0, estado: 'Pendiente', rev: 1, quien: S.datos.yo.nombre }, op.datos));
  const y = l.find(z => z.id === op.id); if (!y) return;
  if (op.accion === 'editar') { Object.assign(y, op.cambios); y.rev = (y.rev || 0) + 1; }
  if (op.accion === 'borrar') todos[op.show] = l.filter(z => z !== y);
}

const leerInv = () => ({ nombre: ($('#iNom').value || '').trim().replace(/\s+/g, ' '), acomp: Number($('#iAc').value) || 0, estado: $('#iEs').value, campo: ($('#iDe').value || '').trim(), notas: ($('#iNo').value || '').trim() });

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-iv]'); if (!t || !S.datos) return;
  const a = t.dataset.iv, f = S.datos.fechas.find(x => x.id === S.show); if (!f) return;
  if (a === 'nuevo') { S.invEd = 'nuevo:' + t.dataset.lista; renderQuieto(); const i = $('#iNom'); if (i) i.focus(); return; }
  if (a === 'editar') { S.invEd = t.dataset.id; renderQuieto(); return; }
  if (a === 'cerrar') { S.invEd = ''; renderQuieto(); return; }
  if (a === 'guardar') {
    const v = leerInv(); if (!v.nombre) { marcarFalta(['#iNom'], 'Poné el nombre.'); return; }
    const lista = t.dataset.lista, extra = lista === 'Prensa' ? { medio: v.campo } : { de: v.campo };
    S.invEd = '';
    if (!t.dataset.id) {
      const datos = Object.assign({ lista: lista, nombre: v.nombre, acomp: v.acomp, estado: v.estado, notas: v.notas }, extra);
      await encolar({ uid: uid(), tipo: 'invitado', accion: 'crear', id: 'I-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 10), show: f.id, datos: datos }, f.id + ' · ' + lista + ': + ' + v.nombre);
      return;
    }
    const x = invitadosVista(f).find(y => y.id === t.dataset.id); if (!x) return;
    const nuevo = Object.assign({ nombre: v.nombre, acomp: v.acomp, estado: v.estado, notas: v.notas }, extra), cambios = {};
    Object.keys(nuevo).forEach(k => { if (String(nuevo[k] == null ? '' : nuevo[k]) !== String(x[k] == null ? '' : x[k])) cambios[k] = nuevo[k]; });
    if (!Object.keys(cambios).length) { renderQuieto(); return; }
    await encolar({ uid: uid(), tipo: 'invitado', accion: 'editar', id: x.id, show: f.id, base: x.nuevo ? null : x.rev, cambios: cambios }, f.id + ' · ' + x.nombre + ' (' + Object.keys(cambios).join(', ') + ')');
    return;
  }
  if (a === 'sacar') {
    const x = invitadosVista(f).find(y => y.id === t.dataset.id); if (!x) return;
    S.invEd = '';
    if (x.nuevo) { // todavía no se subió: se descarta de la cola
      for (const o of S.cola.filter(o => o.op.tipo === 'invitado' && o.op.id === x.id)) await DB.sacar(o.uid);
      S.cola = await DB.cola(); renderQuieto();
    } else await encolar({ uid: uid(), tipo: 'invitado', accion: 'borrar', id: x.id, show: f.id }, f.id + ' · sacar a ' + x.nombre);
    const datos = { lista: x.lista, nombre: x.nombre, acomp: x.acomp, de: x.de, medio: x.medio, estado: x.estado, notas: x.notas };
    toast('Sacaste a ' + x.nombre + ' de ' + x.lista + '.', () => encolar({ uid: uid(), tipo: 'invitado', accion: 'crear', id: 'I-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 10), show: f.id, datos: datos }, f.id + ' · ' + x.lista + ': + ' + x.nombre));
    return;
  }
  if (a === 'copiar') { const s = textoInv(f); try { await navigator.clipboard.writeText(s); toast('Lista copiada.'); } catch (e) { prompt('Copiá la lista:', s); } return; }
  if (a === 'exportar') {
    if (!navigator.onLine) { toast('Para exportar hace falta señal. "Copiar lista" anda sin señal.'); return; }
    if (S.cola.some(o => o.op.tipo === 'invitado' && o.op.show === f.id)) { toast('Primero se suben los cambios de la lista; probá en un momento.'); sincronizar(); return; }
    S.invExp = true; renderQuieto();
    try {
      const r = await api({ op: 'invitadosSheet', show: f.id }, 90000);
      if (r.ok) { (S.invUrl = S.invUrl || {})[f.id] = r.url; toast('Planilla lista: ' + r.invitados + ' invitados y ' + r.prensa + ' de prensa.'); }
      else toast(r.msg || 'No se pudo exportar.');
    } catch (e) { toast('No se pudo exportar: probá de nuevo con señal.'); }
    S.invExp = false; renderQuieto();
  }
});
