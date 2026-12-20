/* Grilla de Instagram (B4): en Posteos, vista "Grilla" por cuenta, 3 columnas como el perfil, de lo más nuevo a lo más viejo.
 * Programados con borde y chip; ↑ / ↓ cambian el orden de los que todavía no salieron intercambiando día y hora, con Deshacer.
 * Usa las miniaturas que guarda posteos.js (los publicados viejos que no bajaron no se ven). */
const ordenPost = p => (p.fecha || '9999-99-99') + ' ' + (p.hora || '99:99');

function grillaPosteos(ps) {
  const cuentas = [...new Set(ps.filter(p => p.estado !== 'Cancelado').map(p => p.cuenta || 'Sin cuenta'))].sort();
  if (!cuentas.length) return '<div class="vacio">No hay posteos para armar la grilla.</div>';
  if (cuentas.indexOf(S.pCuenta) < 0) S.pCuenta = cuentas[0];
  const xs = ps.filter(p => p.estado !== 'Cancelado' && (p.cuenta || 'Sin cuenta') === S.pCuenta).sort((a, b) => ordenPost(b).localeCompare(ordenPost(a)));
  const movibles = xs.filter(p => p.estado === 'Programado');
  let h = '<div class="chips-cuenta">' + cuentas.map(c => '<button class="chip' + (c === S.pCuenta ? ' on' : '') + '" data-gr="cuenta" data-x="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>';
  h += '<div class="grilla">' + xs.map(p => {
    const m = miniSrc(p), prog = p.estado === 'Programado', i = movibles.indexOf(p), ed = prog && puedeEditarPost(p);
    return '<div class="gcel' + (prog ? ' prog' : '') + '"><button class="gimg" data-po="ver" data-id="' + esc(p.id) + '" aria-label="' + esc((p.cuenta || '') + ' · ' + diaLargo(p.fecha)) + '">' +
      (m ? '<img alt="" src="' + m + '">' : '<span>' + esc(p.formato || 'Post') + '</span>') + '</button>' +
      '<div class="gpie"><span>' + esc(p.fecha ? p.fecha.slice(8) + '/' + p.fecha.slice(5, 7) : 's/f') + (prog ? ' · Prog.' : '') + '</span>' +
      (ed ? '<span><button data-gr="sube" data-x="' + esc(p.id) + '"' + (i > 0 ? '' : ' disabled') + ' aria-label="Más nuevo">↑</button><button data-gr="baja" data-x="' + esc(p.id) + '"' + (i >= 0 && i < movibles.length - 1 ? '' : ' disabled') + ' aria-label="Más viejo">↓</button></span>' : '') + '</div></div>';
  }).join('') + '</div><div class="t2" style="margin-top:8px">↑ / ↓ intercambian día y hora con el posteo programado de al lado. Los publicados no se mueven.</div>';
  return h;
}

async function cambiarFechaPost(p, a, base) { // base null: sin control de versión (Deshacer, o si ya hay otro cambio esperando)
  if (p.nuevo || S.cola.some(o => o.op.tipo === 'posteo' && o.op.post === p.id)) base = null;
  await encolar({ uid: uid(), tipo: 'posteo', accion: 'editar', post: p.id, base: base, cambios: { fecha: a.fecha, hora: a.hora } }, 'Grilla · ' + (p.cuenta || '') + ': ' + p.id + ' pasa a ' + diaLargo(a.fecha) + (a.hora ? ' ' + a.hora : ''));
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-gr]'); if (!t || !S.datos) return;
  if (t.dataset.gr === 'cuenta') { S.pCuenta = t.dataset.x; render(); return; }
  const ps = posteosVista(), xs = ps.filter(p => p.estado === 'Programado' && (p.cuenta || 'Sin cuenta') === S.pCuenta).sort((a, b) => ordenPost(b).localeCompare(ordenPost(a)));
  const i = xs.findIndex(p => p.id === t.dataset.x), j = t.dataset.gr === 'sube' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= xs.length) return;
  const a = xs[i], b = xs[j];
  if (!puedeEditarPost(a) || !puedeEditarPost(b)) { toast('Los cambian Tano, quien los cargó o el responsable.'); return; }
  const fa = { fecha: a.fecha, hora: a.hora }, fb = { fecha: b.fecha, hora: b.hora };
  await cambiarFechaPost(a, fb, a.rev); await cambiarFechaPost(b, fa, b.rev);
  toast('Cambiaste el orden.', async () => { await cambiarFechaPost(a, fa, null); await cambiarFechaPost(b, fb, null); });
});
