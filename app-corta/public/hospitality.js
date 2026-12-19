/* Pedido de hospitality por show (B5): sale del staff que va y de las restricciones alimentarias cargadas.
 * Solo lo necesario para la comida. Tarjeta en el Resumen del show, en Hoy el día del show y en el pendiente Comidas.
 * "Copiar para el venue" anda sin señal; "Exportar a Sheets" la arma la Base. */
const HOSP_G = [['Vegetariano', 'Vegetarianas'], ['Vegano', 'Veganas'], ['Celíaco', 'Sin TACC (celíacos)'], ['Otro', 'Otras']];

function hospCuenta(f) {
  const al = S.datos.alim || {}, vistos = {};
  const gente = conSeguro(f).filter(x => !vistos[x.nombre.toLowerCase()] && (vistos[x.nombre.toLowerCase()] = 1));
  const out = { total: gente.length, comunes: 0, grupos: HOSP_G.map(g => ({ r: g[0], titulo: g[1], n: 0, quienes: [], detalle: [] })), sinCargar: [] };
  gente.forEach(x => {
    const k = x.nombre.toLowerCase(), cargado = k in al || S.cola.some(o => o.op.tipo === 'alim' && o.op.nombre.toLowerCase() === k), a = alimDe(x.nombre);
    if (!cargado) { out.sinCargar.push(x.nombre); return; }
    if (!a.r) { out.comunes++; return; }
    const g = out.grupos.find(y => y.r === a.r); if (!g) { out.comunes++; return; }
    g.n++; g.quienes.push(x.nombre); if (a.r === 'Otro' && a.d) g.detalle.push(a.d);
  });
  return out;
}

function hospTexto(f, conNombres) {
  const c = hospCuenta(f), d = fechaDe(f.fecha);
  const l = ['Pedido de hospitality · ' + [f.artista, f.venue, d ? DIAS[d.getDay()] + ' ' + d.toLocaleDateString('es-AR') : ''].filter(Boolean).join(' · '), '', 'Comidas: ' + c.total, '• Comunes: ' + c.comunes];
  c.grupos.filter(g => g.n).forEach(g => l.push('• ' + g.titulo + ': ' + g.n + (g.detalle.length ? ' (' + g.detalle.join('; ') + ')' : '') + (conNombres ? ' · ' + g.quienes.join(', ') : '')));
  if (c.sinCargar.length) l.push('• Restricciones sin confirmar: ' + c.sinCargar.length + ' [A COMPLETAR]');
  return l.join('\n');
}

function cardHosp(f, compacta) {
  if (!S.datos.alim) return '';
  const c = hospCuenta(f); if (!c.total) return '';
  const res = c.grupos.filter(g => g.n).map(g => g.n + ' ' + g.titulo.toLowerCase());
  const u = S.hospUrl && S.hospUrl.id === f.id ? S.hospUrl.url : '';
  return '<div class="card hosp"><div class="t1">Hospitality · ' + c.total + (c.total === 1 ? ' comida' : ' comidas') + '</div>' +
    '<div class="t2">' + esc([c.comunes + (c.comunes === 1 ? ' común' : ' comunes')].concat(res).join(' · ')) + '</div>' +
    (c.sinCargar.length ? '<div class="seguro bad">[A COMPLETAR] Falta la restricción de ' + esc(c.sinCargar.join(', ')) + (compacta ? '' : ': cargala en el pendiente Comidas') + '.</div>' : '') +
    '<label class="tilde"><input type="checkbox" id="hospNom"' + (S.hospNom ? ' checked' : '') + '> Con nombres (solo si el venue lo pide)</label>' +
    '<div class="accesos"><button data-hosp="copiar" data-x="' + esc(f.id) + '">Copiar para el venue</button>' +
    '<button data-hosp="sheet" data-x="' + esc(f.id) + '"' + (S.hospCargando === f.id ? ' disabled' : '') + '>' + (S.hospCargando === f.id ? 'Armando…' : 'Exportar a Sheets') + '</button>' +
    (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">Abrir planilla</a>' : '') + '</div></div>';
}

document.addEventListener('change', ev => { if (ev.target.id === 'hospNom') S.hospNom = ev.target.checked; });
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-hosp]'); if (!t || !S.datos) return;
  const f = S.datos.fechas.find(x => x.id === t.dataset.x); if (!f) return;
  if (t.dataset.hosp === 'copiar') { const s = hospTexto(f, S.hospNom); try { await navigator.clipboard.writeText(s); toast('Pedido copiado.'); } catch (e) { prompt('Copiá el pedido:', s); } return; }
  if (!navigator.onLine) { toast('Para exportar a Sheets hace falta señal. Copiar anda igual.'); return; }
  S.hospCargando = f.id; render();
  try { const r = await api({ op: 'hospSheet', show: f.id }, 90000); if (r.ok) { S.hospUrl = { id: f.id, url: r.url }; toast('Planilla de hospitality lista.'); } else toast(r.msg || 'No se pudo exportar.'); }
  catch (e) { toast('No se pudo exportar: ' + (e.message || e)); }
  S.hospCargando = ''; render();
});
