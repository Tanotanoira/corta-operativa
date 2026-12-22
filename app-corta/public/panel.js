/* Panel de Tano (B3, solo Tano): números de la operativa con barras simples, sin librerías. Cada número se toca y abre el detalle.
 * Casi todo sale de lo bajado (anda sin señal); el resultado del año y los problemas de sincronización vienen de la Base (lo último guardado). */
const mesTxt = ym => { const [y, m] = ym.split('-').map(Number); return MESES[m - 1].slice(0, 3) + ' ' + String(y).slice(2); };

function datosPanel() {
  const fs = S.datos.fechas.filter(f => !f.nuevo), hoy = hoyISO(), prox = d => fs.filter(f => { const n = diasA(f); return n !== null && n >= 0 && n <= d; });
  const porMes = {}; fs.filter(f => f.fecha && f.fecha >= hoy.slice(0, 7)).forEach(f => { const k = f.fecha.slice(0, 7); (porMes[k] = porMes[k] || []).push(f); });
  const a30 = prox(30).map(f => ({ f: f, p: pctDe(f) })).filter(x => x.p !== null);
  const venc = {}; fs.forEach(f => { const n = diasA(f); if (n === null || n < 0) return; pendientes(f).filter(x => !x.ok && tomada(x) && x.faltan !== null && x.faltan < 0).forEach(x => { const r = x.resp || f.resp[0] || 'Sin responsable'; (venc[r] = venc[r] || []).push({ f: f, x: x }); }); });
  const staff = prox(15).map(f => ({ f: f, xs: pendientes(f).filter(x => x.staff && !x.ok) })).filter(y => y.xs.length);
  const cob = []; fs.forEach(f => { const p = typeof cobroVistaShow === 'function' && cobroVistaShow(f); if (!p) return; [['sena', 'Seña'], ['saldo', 'Saldo']].forEach(([k, t]) => { if (Number(p[k]) > 0 && !p[k + 'Cob'] && p[k + 'Vence']) { const n = diasHasta(p[k + 'Vence']); if (n <= 7) cob.push({ f: f, t: t, monto: Number(p[k]), vence: p[k + 'Vence'], n: n }); } }); });
  return { porMes: porMes, a30: a30, venc: venc, staff: staff, cob: cob.sort((a, b) => a.n - b.n) };
}

function barras(filas, clave) { // [[etiqueta, valor, detalleHtml]]
  const max = Math.max(1, ...filas.map(x => x[1]));
  return filas.map((x, i) => { const k = clave + i, ab = S.panAb === k;
    return '<button class="pbar" data-pn="' + k + '" aria-expanded="' + ab + '"><span>' + esc(x[0]) + '</span><i style="width:' + Math.round(100 * x[1] / max) + '%"></i><b>' + x[1] + '</b></button>' + (ab ? '<div class="pdet">' + x[2] + '</div>' : ''); }).join('');
}
const lnShow = (f, extra) => '<button class="stf" data-show="' + esc(f.id) + '"><span class="cu2"><b>' + esc(f.venue || f.id) + '</b><span class="t2">' + esc([f.artista, fechaCorta(f), extra].filter(Boolean).join(' · ')) + '</span></span><span class="t2">›</span></button>';

function vistaPanel() {
  if (!S.datos.yo.esTano) return '<div class="vacio">El panel es solo para Tano.</div>';
  if (!S.panLeido) { S.panLeido = true; setTimeout(async () => { S.panel = S.panel || (await DB.get('panel')) || null; if (S.vista === 'panel') render(); cargarPanel(); }, 0); }
  const d = datosPanel(), sv = S.panel || {}, num = (k, v, t, cls) => '<button class="pnum' + (cls ? ' ' + cls : '') + '" data-pn="' + k + '"><b>' + v + '</b><span>' + t + '</span></button>';
  const nVenc = Object.values(d.venc).reduce((a, x) => a + x.length, 0), prom = d.a30.length ? Math.round(d.a30.reduce((a, x) => a + x.p, 0) / d.a30.length) : null;
  let h = '<div class="pnums">' + num('pct', prom === null ? '–' : prom + '%', 'listo en promedio (próx. 30 días)') + num('venc', nVenc, 'pendientes vencidos', nVenc ? 'bad' : '') +
    num('staff', d.staff.length, 'shows con staff sin cubrir (15 días)', d.staff.length ? 'warn' : '') + num('cob', d.cob.length, 'cobros vencidos o por vencer', d.cob.some(x => x.n < 0) ? 'bad' : '') +
    num('anio', sv.anio ? plata(sv.anio.corta) : '–', 'resultado Corta ' + (sv.anio ? sv.anio.y : 'del año')) + num('prob', sv.problemas ? sv.problemas.length : '–', 'problemas de sincronización (30 días)', sv.problemas && sv.problemas.length ? 'warn' : '') + '</div>';
  const det = {
    pct: d.a30.sort((a, b) => a.p - b.p).map(x => lnShow(x.f, Math.round(x.p) + '% listo')).join('') || '<div class="t2">No hay shows en los próximos 30 días.</div>',
    venc: Object.keys(d.venc).length ? barras(Object.entries(d.venc).sort((a, b) => b[1].length - a[1].length).map(([r, xs]) => [r, xs.length, xs.map(y => lnShow(y.f, y.x.r + ' · venció hace ' + (-y.x.faltan) + ' d')).join('')]), 'vr') : '<div class="t2">Nada vencido.</div>',
    staff: d.staff.map(y => lnShow(y.f, 'falta ' + y.xs.map(x => x.r).join(', '))).join('') || '<div class="t2">Todo cubierto.</div>',
    cob: d.cob.map(x => lnShow(x.f, x.t + ' ' + plata(x.monto) + ' · ' + (x.n < 0 ? 'venció hace ' + (-x.n) + ' d' : x.n === 0 ? 'vence hoy' : 'vence en ' + x.n + ' d'))).join('') || '<div class="t2">Nada vencido ni por vencer.</div>',
    anio: sv.anio ? '<div class="kv"><span>Shows liquidados ' + sv.anio.y + '</span><span>' + sv.anio.n + '</span></div><div class="kv"><span>Total de los shows</span><span>' + plata(sv.anio.total) + '</span></div><div class="kv"><span>Para Corta</span><span>' + plata(sv.anio.corta) + '</span></div><div class="t2">Del Resumen de liquidaciones (' + esc(sv.anio.ts || '') + ').</div><button class="btn s" data-v="conta">Ver Contabilidad</button>' : '<div class="t2">Sin datos del Resumen todavía: tocá Actualizar con señal.</div>',
    prob: sv.problemas ? (sv.problemas.map(p => '<div class="kv"><span>' + esc(p.cuando + ' · ' + p.quien) + '</span><span class="t2">' + esc((p.estado === 'conflicto' ? 'Conflicto' : 'Error') + ' · ' + p.tipo + ': ' + p.msg) + '</span></div>').join('') || '<div class="t2">Sin problemas en los últimos 30 días.</div>') : '<div class="t2">Tocá Actualizar con señal.</div>'
  };
  const tit = { pct: '% listo · próximos 30 días', venc: 'Pendientes vencidos por responsable', staff: 'Staff sin cubrir · próximos 15 días', cob: 'Cobros vencidos o por vencer', anio: 'Resultado del año', prob: 'Problemas de sincronización' };
  if (S.panAb && det[S.panAb]) h += '<h2 class="sec">' + tit[S.panAb] + '</h2><div class="card pdet">' + det[S.panAb] + '</div>';
  h += cardVelocidad() + cardLectura();
  const meses = Object.keys(d.porMes).sort().slice(0, 12);
  h += '<h2 class="sec">Shows por mes</h2><div class="card">' + (meses.length ? barras(meses.map(m => { const xs = d.porMes[m], arts = {}; xs.forEach(f => { arts[f.artista] = (arts[f.artista] || 0) + 1; });
    return [mesTxt(m), xs.length, '<div class="t2">' + esc(Object.entries(arts).map(([a, n]) => a + ' ' + n).join(' · ')) + '</div>' + xs.map(f => lnShow(f)).join('')]; }), 'm') : '<div class="t2">Sin fechas cargadas.</div>') + '</div>';
  const arts = {}; meses.forEach(m => d.porMes[m].forEach(f => { arts[f.artista || 'Sin artista'] = (arts[f.artista || 'Sin artista'] || 0) + 1; }));
  h += '<h2 class="sec">Shows por artista</h2><div class="card">' + barras(Object.entries(arts).sort((a, b) => b[1] - a[1]).map(([a, n]) => [a, n, d.porMes && meses.flatMap(m => d.porMes[m]).filter(f => (f.artista || 'Sin artista') === a).map(f => lnShow(f)).join('')]), 'a') + '</div>';
  h += '<div class="accesos"><button data-pn="actualizar"' + (S.panCargando ? ' disabled' : '') + '>' + (S.panCargando ? 'Actualizando…' : 'Actualizar') + '</button></div><div class="t2">' + (sv.ts ? 'Resultado y problemas: ' + esc(sv.ts) + '. ' : '') + 'El resto se calcula con lo bajado (anda sin señal).</div>';
  return h;
}

async function cargarPanel() {
  if (!navigator.onLine || S.panCargando) return;
  S.panCargando = true; render();
  try { const r = await api({ op: 'panel' }, 120000); if (r.ok) { S.panel = r; await DB.set('panel', r); } else toast(r.msg || 'No se pudo actualizar el panel.'); }
  catch (e) { toast('No se pudo actualizar el panel: ' + (e.message || e)); }
  S.panCargando = false; if (S.vista === 'panel') render();
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-pn]'); if (!t || !S.datos) return;
  if (t.dataset.pn === 'actualizar') { await cargarPanel(); return; }
  S.panAb = S.panAb === t.dataset.pn ? '' : t.dataset.pn; render();
});

/* Velocidad (Fase 0 del plan de velocidad): cuánto tarda abrir/actualizar en este celu, de punta a punta,
 * cuánto de eso es la Base (Apps Script) y qué partes pesan más. Se guardan las últimas 10 en el dispositivo. */
function anotarTiempoDatos(ms, srv) {
  let l = []; try { l = JSON.parse(localStorage.getItem('tiemposDatos') || '[]'); } catch (e) {}
  l.unshift({ t: new Date().toISOString(), ms: ms, base: srv && srv.total || 0, partes: srv && srv.partes || {} });
  try { localStorage.setItem('tiemposDatos', JSON.stringify(l.slice(0, 10))); } catch (e) {}
}
function cardVelocidad() {
  let l = []; try { l = JSON.parse(localStorage.getItem('tiemposDatos') || '[]'); } catch (e) {}
  if (!l.length) return '<h2 class="sec">Velocidad</h2><div class="card"><div class="t2">Todavía no hay mediciones en este dispositivo: se anotan cada vez que la app abre o actualiza.</div></div>';
  const s = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s', med = xs => { const o = xs.slice().sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };
  const u = l[0], partes = Object.entries(u.partes || {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return '<h2 class="sec">Velocidad</h2><div class="card">' +
    '<div class="kv"><span>Abrir o actualizar (mediana de ' + l.length + ')</span><span class="num">' + s(med(l.map(x => x.ms))) + '</span></div>' +
    '<div class="kv"><span>De eso, la Base</span><span class="num">' + s(med(l.map(x => x.base))) + '</span></div>' +
    '<div class="t2" style="margin:10px 0 4px">Lo que más pesó la última vez</div>' + partes.map(([k, v]) => '<div class="kv"><span>' + esc(k) + '</span><span class="num">' + s(v) + '</span></div>').join('') +
    '<div class="t2" style="margin:10px 0 4px">Últimas veces</div>' + l.map(x => '<div class="kv"><span class="num">' + esc(new Date(x.t).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</span><span class="num">' + s(x.ms) + ' · Base ' + s(x.base) + '</span></div>').join('') + '</div>';
}
