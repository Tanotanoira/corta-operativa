/* Corta · Mapa del día (en Hoy, idea de Master Tour): los lugares del día en orden, sacados de la hoja de ruta.
 * - Puntos: encuentro, viajes (desde/hasta), hotel, lugar del show y direcciones cargadas en los horarios.
 * - "Recorrido en Google Maps" con todos los puntos; "Cómo llegar" a cada uno; "Cerca del lugar" (farmacia, comida, cajero…).
 * - El mapa se ve solo si se pide y hay señal (no gasta datos sin querer). Sin señal quedan la lista y los links.
 */
const CERCA = [['Farmacia', 'farmacia'], ['Comida', 'restaurantes'], ['Cajero', 'cajero automático'], ['Estacionamiento', 'estacionamiento'], ['Súper', 'supermercado'], ['Guardia', 'hospital guardia']];
const gm = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const gmIr = q => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);

/** [{h, t, q, k}] en orden: h = hora, t = qué es, q = dirección para el mapa, k = ícono. */
function puntosDia(ds, shows) {
  const ps = [], ya = new Set(), add = (h, t, q, k, orden) => { q = String(q || '').trim(); if (!q || ya.has(q.toLowerCase())) return; ya.add(q.toLowerCase()); ps.push({ h: h || '', o: h || orden || '', n: ps.length, t: t, q: q, k: k }); };
  ds.forEach(d => {
    add(d.encHora, 'Punto de encuentro', d.encLugar, 'viaje');
    (d.tramos || []).forEach(x => { add(x.sale, 'Sale ' + [x.tipo, x.num].filter(Boolean).join(' '), x.desde, 'viaje'); add(x.llega, 'Llega', x.hasta, 'viaje', x.sale); });
    const ho = d.hotel || {}; add(ho.checkin, 'Hotel' + (ho.nombre ? ' · ' + ho.nombre : ''), ho.dir || (ho.nombre ? ho.nombre + ' ' + (d.ciudad || '') : ''), 'hotel');
    (d.bloques || []).forEach(b => (b.filas || []).forEach(r => add(r.h, r.q || 'Horario', r.dir, 'hora')));
    add('', 'Lugar' + (d.titulo ? ' · ' + d.titulo : ''), d.dir, 'lugar');
  });
  shows.forEach(f => { if (!ps.some(p => p.k === 'lugar')) add('', 'Lugar · ' + (f.venue || SIN_LUGAR), dato(f.venue) ? f.venue + ', ' + (f.ciudad || '') : '', 'lugar'); });
  return ps.sort((a, b) => (a.o || '99').localeCompare(b.o || '99') || a.n - b.n);
}

function cardMapaDia(ds, shows, iso) {
  const ps = puntosDia(ds, shows); if (!ps.length) return '';
  const lugar = ps.find(p => p.k === 'lugar') || ps[ps.length - 1];
  const ruta = ps.length > 1 ? 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(ps[0].q) + '&destination=' + encodeURIComponent(ps[ps.length - 1].q) +
    (ps.length > 2 ? '&waypoints=' + encodeURIComponent(ps.slice(1, -1).slice(0, 8).map(p => p.q).join('|')) : '') : '';
  const ver = S.mapaVer === iso;
  return '<h2 class="sec">Mapa del día</h2><div class="card mapa-dia">' +
    (ver ? (navigator.onLine ? '<iframe class="mapa-emb" title="Mapa de ' + esc(lugar.q) + '" loading="lazy" referrerpolicy="no-referrer" src="https://maps.google.com/maps?q=' + encodeURIComponent(lugar.q) + '&z=14&output=embed"></iframe>' : '<div class="t2">Sin señal: el mapa no carga, pero los links abren Google Maps si tenés los mapas guardados.</div>') : '') +
    ps.map(p => '<div class="pto"><span class="ic">' + ico(p.k) + '</span><span class="ni"><span class="t1">' + (p.h ? '<span class="num">' + esc(p.h) + '</span> · ' : '') + esc(p.t) + '</span><span class="t2">' + esc(p.q) + '</span></span>' +
      '<a class="btn s" href="' + esc(gmIr(p.q)) + '" target="_blank" rel="noopener">Cómo llegar</a></div>').join('') +
    '<div class="accesos">' + (ruta ? '<a class="btn p" href="' + esc(ruta) + '" target="_blank" rel="noopener">Recorrido en Google Maps</a>' : '') + '<button class="btn" data-mp="' + (ver ? '' : iso) + '">' + (ver ? 'Ocultar mapa' : 'Ver mapa') + '</button></div>' +
    '<div class="t2" style="margin:12px 0 6px">Cerca del lugar</div><div class="rapidos">' + CERCA.map(c => '<a class="chip" href="' + esc(gm(c[1] + ' cerca de ' + lugar.q)) + '" target="_blank" rel="noopener">' + c[0] + '</a>').join('') + '</div></div>';
}

document.addEventListener('click', e => { const t = e.target.closest('[data-mp]'); if (!t) return; S.mapaVer = t.dataset.mp; render(); });
