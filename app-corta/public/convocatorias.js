/* Convocatorias (Más → Convocatorias): festivales a los que postular, mercados (BIME, FIM, MICA…) y convocatorias abiertas.
 * Lo nuevo lo suma solo la búsqueda semanal (GitHub, lunes 9 hs). Acá se triagean: Para postular, Postulado, Quedamos… con artistas, cierre y notas.
 * Funciona sin señal (Convocatorias.js en la Base). */
const CV_ESTADOS = ['Nueva', 'Para postular', 'Postulado', 'Quedamos', 'No quedamos', 'Descartado'];
const CV_NIVEL = { Nueva: 'warn', 'Para postular': 'bad', Postulado: '', Quedamos: 'ok', 'No quedamos': '', Descartado: '' };
function convLista() {
  const xs = ((S.datos && S.datos.conv) || []).map(x => Object.assign({}, x));
  S.cola.filter(o => o.op.tipo === 'conv').forEach(o => {
    const op = o.op;
    if (op.accion === 'crear' && !xs.some(x => x.id === op.id)) xs.unshift(Object.assign({ id: op.id, estado: 'Nueva', rev: 1, pend: true, encontrado: 'Cargada por ' + S.datos.yo.nombre }, op.datos));
    const x = xs.find(y => y.id === op.id); if (!x) return;
    x.pend = true; if (op.accion === 'editar') Object.assign(x, op.cambios);
    if (op.accion === 'hecho') x.hecho = op.v ? (x.hecho || S.datos.yo.nombre + ' · ahora') : '';
  });
  return xs;
}
const esPost = x => x.tipo === 'Mercado'; // Postulaciones = mercados y showcases; el resto queda en Convocatorias
const convNuevas = () => convLista().filter(x => !esPost(x) && x.estado === 'Nueva' && !x.hecho).length;
const postPorHacer = () => convLista().filter(x => esPost(x) && !x.hecho && ['Descartado', 'No quedamos'].indexOf(x.estado) < 0).length;
const diasCierre = x => x.cierre ? diasHasta(x.cierre) : null;

const vistaConv = () => vistaCv(false), vistaPost = () => vistaCv(true);
function vistaCv(post) {
  const k = post ? 'pvF' : 'cvF', xs = convLista().filter(x => esPost(x) === post), f = S[k] || 'abiertas', vivo = x => ['Descartado', 'No quedamos'].indexOf(x.estado) < 0;
  const grupos = post ? [['abiertas', 'Por hacer', x => !x.hecho && vivo(x)], ['hechas', 'Hechas', x => !!x.hecho], ['todas', 'Todas', x => x.estado !== 'Descartado']]
    : [['abiertas', 'Para mirar', x => !x.hecho && ['Nueva', 'Para postular'].indexOf(x.estado) >= 0], ['postulado', 'Postulados', x => x.estado === 'Postulado'], ['resultado', 'Resultados', x => ['Quedamos', 'No quedamos'].indexOf(x.estado) >= 0], ['hechas', 'Hechas', x => !!x.hecho], ['todas', 'Todas', x => x.estado !== 'Descartado']];
  let h = '<div class="t2" style="margin:0 4px 10px">' + (post ? 'Mercados y showcases del calendario de postulaciones, por fecha de cierre. Tildá cada una cuando la postulación está hecha.' : 'Los lunes se suman solas las convocatorias nuevas que aparecen en las noticias. Marcá las que van y con qué artista, y tildá las que ya están hechas.') + '</div>' +
    '<div class="seg">' + grupos.map(g => '<button data-cv="filtro" data-k="' + k + '" data-x="' + g[0] + '" class="' + (f === g[0] ? 'on' : '') + '">' + g[1] + ' <span class="nb">' + xs.filter(g[2]).length + '</span></button>').join('') + '</div>';
  const ys = xs.filter((grupos.find(g => g[0] === f) || grupos[0])[2]).sort((a, b) => {
    const da = diasCierre(a), db = diasCierre(b);
    return (a.estado === 'Nueva') - (b.estado === 'Nueva') || (da === null ? 9999 : da < 0 ? 9000 : da) - (db === null ? 9999 : db < 0 ? 9000 : db);
  });
  if (S.cvEd === 'nueva') h += formConv(null, post);
  else h += '<div class="accesos"><button class="pri" data-cv="nueva">+ Cargar ' + (post ? 'un mercado' : 'una') + ' a mano</button></div>';
  h += ys.length ? ys.map(tarjetaConv).join('') : '<div class="vacio">Nada en este grupo.</div>';
  return h;
}
function tarjetaConv(x) {
  const d = diasCierre(x), abierto = S.cvEd === x.id;
  const cierre = x.cierre ? '<span class="chip ' + (d !== null && d < 0 ? '' : d <= 7 ? 'bad' : d <= 21 ? 'warn' : '') + '">' + (d < 0 ? 'Cerró' : d === 0 ? 'Cierra hoy' : 'Cierra ' + (d === 1 ? 'mañana' : 'en ' + d + ' días')) + '</span>' : '<span class="chip">Cierre [A COMPLETAR]</span>';
  return '<div class="card conv"><div class="fila" style="align-items:flex-start"><div style="flex:1;min-width:0"><div class="t1">' + (x.link ? '<a href="' + esc(x.link) + '" target="_blank" rel="noopener">' + esc(x.nombre) + '</a>' : esc(x.nombre)) + (x.pend ? ' <span class="pend">⏳</span>' : '') + '</div>' +
    '<div class="t2">' + esc([x.tipo, x.donde, x.fecha].filter(Boolean).join(' · ')) + '</div>' + (x.fuente ? '<div class="t2">' + esc(x.fuente) + '</div>' : '') + '</div></div>' +
    '<label class="tilde cv-hecho"><input type="checkbox" data-cvh="' + esc(x.id) + '"' + (x.hecho ? ' checked' : '') + '><span>' + (x.hecho ? 'Hecha · ' + esc(x.hecho) : 'Marcar como hecha') + '</span></label>' +
    '<div class="faltan"><span class="chip ' + (CV_NIVEL[x.estado] || '') + '">' + esc(x.estado) + '</span>' + (x.hecho ? '<span class="chip ok">Hecha</span>' : cierre) + (x.artistas ? x.artistas.split(/\s*,\s*/).map(a => '<span class="chip">' + esc(a) + '</span>').join('') : '') + '</div>' +
    (x.notas && !abierto ? '<div class="t2 nota-c">' + esc(x.notas) + '</div>' : '') +
    (abierto ? formConv(x) : '<div class="accesos">' + (x.estado === 'Nueva' ? '<button data-cv="estado" data-x="' + esc(x.id) + '" data-cvv="Para postular">Va: para postular</button><button data-cv="estado" data-x="' + esc(x.id) + '" data-cvv="Descartado">Descartar</button>' : '') +
      '<button data-cv="editar" data-x="' + esc(x.id) + '">Editar</button></div>') + '</div>';
}
function formConv(x, post) {
  const v = x || { estado: 'Para postular', tipo: post ? 'Mercado' : 'Festival' }, arts = [...new Set(S.datos.fechas.map(f => f.artista).filter(a => a && !/corta/i.test(a)))].sort(), ya = (v.artistas || '').split(/\s*,\s*/).filter(Boolean);
  const op = (val, sel) => '<option' + (val === sel ? ' selected' : '') + '>' + esc(val) + '</option>';
  return '<div class="panel form-conv">' + (x ? '' : '<label for="cvNom">Nombre</label><input id="cvNom" autocomplete="off" placeholder="Festival, mercado o convocatoria"><label for="cvLink">Link <span class="opc">(opcional)</span></label><input id="cvLink" type="url" inputmode="url" placeholder="https://">' +
      '<div class="r2i"><div><label for="cvTipo">Tipo</label><select id="cvTipo">' + ['Festival', 'Mercado', 'Convocatoria', 'Otro'].map(t => op(t, v.tipo)).join('') + '</select></div><div><label for="cvDonde">Dónde</label><input id="cvDonde" autocomplete="off"></div></div>') +
    '<div class="r2i"><div><label for="cvEst">Estado</label><select id="cvEst">' + CV_ESTADOS.map(t => op(t, v.estado)).join('') + '</select></div><div><label for="cvCierre">Cierre</label><input id="cvCierre" type="date" value="' + esc(v.cierre || '') + '"></div></div>' +
    '<label>Artistas</label><div class="chips-sel">' + arts.map(a => '<label class="tilde"><input type="checkbox" data-cva="' + esc(a) + '"' + (ya.indexOf(a) >= 0 ? ' checked' : '') + '><span>' + esc(a) + '</span></label>').join('') + '</div>' +
    '<label for="cvNotas">Notas <span class="opc">(qué piden, cuánto sale, quién lo carga)</span></label><textarea id="cvNotas" rows="3">' + esc(v.notas || '') + '</textarea>' +
    '<div class="accesos"><button data-cv="cerrar">Cancelar</button><button class="pri" data-cv="guardar" data-x="' + esc(x ? x.id : '') + '">Guardar</button></div></div>';
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-cv]'); if (!t || !S.datos) return;
  const a = t.dataset.cv, x = t.dataset.x, xs = convLista(), y = xs.find(z => z.id === x);
  if (a === 'filtro') { S[t.dataset.k || 'cvF'] = x; render(); return; }
  if (a === 'nueva') { S.cvEd = 'nueva'; render(); const i = $('#cvNom'); if (i) i.focus(); return; }
  if (a === 'editar') { S.cvEd = x; render(); return; }
  if (a === 'cerrar') { S.cvEd = ''; render(); return; }
  if (a === 'estado' && y) { await encolar({ uid: uid(), tipo: 'conv', accion: 'editar', id: y.id, base: y.rev, cambios: { estado: t.dataset.cvv } }, 'Convocatoria ' + y.nombre + ': ' + t.dataset.cvv); /* data-cvv: data-v lo usa la barra de abajo */ return; }
  if (a === 'guardar') {
    const g = s => ($(s) || {}).value || '', arts = [...document.querySelectorAll('[data-cva]')].filter(i => i.checked).map(i => i.dataset.cva).join(', ');
    const d = { estado: g('#cvEst'), cierre: g('#cvCierre'), notas: g('#cvNotas').trim(), artistas: arts };
    if (!y) {
      Object.assign(d, { nombre: g('#cvNom').trim(), link: g('#cvLink').trim(), tipo: g('#cvTipo'), donde: g('#cvDonde').trim() });
      if (!d.nombre) { marcarFalta(['#cvNom'], 'Falta el nombre.'); return; }
      if (d.link && !/^https?:\/\//.test(d.link)) { marcarFalta(['#cvLink'], 'El link tiene que empezar con https://'); return; }
      S.cvEd = ''; await encolar({ uid: uid(), tipo: 'conv', accion: 'crear', id: 'C-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 10), datos: d }, 'Convocatoria nueva: ' + d.nombre); return;
    }
    const cambios = {}; Object.keys(d).forEach(k => { if (String(d[k]) !== String(y[k] || '')) cambios[k] = d[k]; });
    S.cvEd = ''; if (Object.keys(cambios).length) await encolar({ uid: uid(), tipo: 'conv', accion: 'editar', id: y.id, base: y.rev, cambios }, 'Convocatoria ' + y.nombre + ': ' + (cambios.estado || 'cambios')); else render();
  }
});

document.addEventListener('change', async ev => {
  const t = ev.target.closest('[data-cvh]'); if (!t || !S.datos) return;
  const y = convLista().find(z => z.id === t.dataset.cvh); if (!y) return;
  await encolar({ uid: uid(), tipo: 'conv', accion: 'hecho', id: y.id, v: t.checked }, (esPost(y) ? 'Postulación ' : 'Convocatoria ') + y.nombre + (t.checked ? ': hecha' : ': otra vez por hacer'));
});

function alSubirConv(op, x) {
  if (op.tipo !== 'conv' || !x.conv) return;
  const l = S.datos.conv = (S.datos.conv || []).filter(y => y.id !== x.conv.id); l.unshift(x.conv);
}
