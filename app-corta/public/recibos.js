/* Recibos en PDF (B7): botón "Recibo" en cada pago a una persona (Reparto / Gasto con persona) de la liquidación en la app
 * y en la seña / saldo cobrados. Los arma la Base (numerados por año, en Drive); necesita señal y que la línea ya esté subida. */
const botonRec = (tipo, show, ref) => '<button class="btn s rec" data-rec="' + tipo + '" data-s="' + esc(show) + '" data-x="' + esc(ref) + '">' + (S.recCargando === show + ref ? 'Armando…' : 'Recibo') + '</button>' +
  ((S.recUrl || {})[show + ref] ? '<a class="btn s rec" href="' + esc(S.recUrl[show + ref].url) + '" target="_blank" rel="noopener">' + esc(S.recUrl[show + ref].numero) + '</a>' : '');

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-rec]'); if (!t || !S.datos) return;
  ev.stopPropagation();
  const show = t.dataset.s, ref = t.dataset.x;
  if (!navigator.onLine) { toast('El recibo lo arma la Base: hace falta señal.'); return; }
  if (S.cola.some(o => (o.op.tipo === 'liq' && o.op.id === ref) || (o.op.tipo === 'plata' && o.op.show === show))) { toast('Esperá a que se suba el cambio y probá de nuevo.'); return; }
  S.recCargando = show + ref; render();
  try {
    const r = await api({ op: 'recibo', show: show, tipo: t.dataset.rec, ref: ref }, 90000);
    if (r.ok) {
      (S.recUrl = S.recUrl || {})[show + ref] = { url: r.url, numero: r.numero };
      toast(r.ya ? 'Ese recibo ya estaba: ' + r.numero + '.' : 'Recibo ' + r.numero + ' listo' + (r.faltaCorta && r.faltaCorta.length ? '. Ojo: faltan datos de Corta (' + r.faltaCorta.join(', ') + ') en la pestaña "Datos de Corta".' : '.'));
    } else toast(r.msg || 'No se pudo armar el recibo.');
  } catch (e) { toast('No se pudo armar el recibo: ' + (e.message || e)); }
  S.recCargando = ''; render();
}, true);
