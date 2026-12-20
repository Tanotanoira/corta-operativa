/* Pulido (19/12): "Qué cambió desde tu última entrada", clima en Hoy y link de avance para el venue. */

/* ---------- Qué cambió ---------- */
/** Foto de lo que importa de cada show, para comparar entre entradas. */
function fotoDatos(d) {
  const out = {};
  (d.fechas || []).forEach(f => {
    if (f.nuevo) return;
    const hj = (d.hdrs || {})[f.gira || f.id] || {};
    out[f.id] = { v: f.venue || '', a: f.artista || '', fe: f.fecha || '', e: f.estado || '', r: (f.resp || []).join(', '),
      st: (f.staff || []).filter(x => x.nombre).map(x => x.puesto + '|' + x.nombre + '|' + x.conf),
      ok: (f.reqs || []).filter(q => ['Sí', 'Resuelto', 'N/A'].indexOf(q.v) >= 0).map(q => q.r),
      hj: Object.keys(hj).map(p => p + ':' + hj[p].rev).sort().join(',') };
  });
  return out;
}
function difFotos(a, b) {
  const out = [], n = (f, id) => (f.v || id) + (f.a ? ' · ' + f.a : '');
  Object.keys(b).forEach(id => {
    const x = a[id], y = b[id];
    if (!x) { out.push({ id: id, t: 'Fecha nueva: ' + n(y, id) + (y.fe ? ' · ' + y.fe.split('-').reverse().slice(0, 2).join('/') : '') }); return; }
    if (x.fe !== y.fe) out.push({ id: id, t: n(y, id) + ': cambió la fecha (' + (y.fe ? y.fe.split('-').reverse().slice(0, 2).join('/') : 'a confirmar') + ')' });
    if (x.e !== y.e) out.push({ id: id, t: n(y, id) + ': ' + (x.e || 'sin estado') + ' → ' + (y.e || 'sin estado') });
    if (x.v !== y.v && x.v) out.push({ id: id, t: x.v + ' ahora es ' + (y.v || 'a confirmar') });
    if (x.r !== y.r) out.push({ id: id, t: n(y, id) + ': responsables ' + (y.r || 'sin asignar') });
    const sx = new Set(x.st), sy = new Set(y.st), per = s => { const [p, nom, c] = s.split('|'); return { p, nom, c }; };
    y.st.filter(s => !sx.has(s)).forEach(s => { const q = per(s), antes = x.st.map(per).find(z => z.p === q.p && z.nom === q.nom);
      out.push({ id: id, t: n(y, id) + ': ' + (antes ? q.nom + ' en ' + q.p + ' → ' + (q.c === 'Sí' ? 'confirmó' : q.c === 'No' ? 'dijo que no' : q.c) : q.nom + ' se sumó a ' + q.p + (q.c === 'Sí' ? ' (confirmado)' : '')) }); });
    x.st.filter(s => !sy.has(s)).forEach(s => { const q = per(s); if (!y.st.map(per).some(z => z.p === q.p && z.nom === q.nom)) out.push({ id: id, t: n(y, id) + ': ' + q.nom + ' salió de ' + q.p }); });
    y.ok.filter(r => x.ok.indexOf(r) < 0).forEach(r => out.push({ id: id, t: n(y, id) + ': ' + r + ' resuelto' }));
    x.ok.filter(r => y.ok.indexOf(r) < 0).forEach(r => out.push({ id: id, t: n(y, id) + ': ' + r + ' volvió a pendiente' }));
    if (x.hj !== y.hj && y.hj) out.push({ id: id, t: n(y, id) + ': cambió la hoja de ruta' });
  });
  Object.keys(a).forEach(id => { if (!b[id]) out.push({ id: '', t: n(a[id], id) + ' ya no está en tus fechas (terminó, se canceló o pasó a otro equipo)' }); });
  return out;
}
/** Se llama cada vez que bajan datos nuevos. La primera vez solo guarda la foto. */
async function alBajarDatos(d) {
  const ya = await DB.get('fotoVista'), nueva = fotoDatos(d);
  if (!ya) { await DB.set('fotoVista', nueva); S.cambios = []; return; }
  S.cambios = difFotos(ya, nueva);
}
function cardCambios() {
  const xs = S.cambios || []; if (!xs.length) return '';
  const ver = S.cambiosTodos ? xs : xs.slice(0, 6);
  return '<div class="card cambios"><div class="fila" style="justify-content:space-between"><div class="t1">Qué cambió desde tu última entrada · ' + xs.length + '</div><button class="btn s" data-cm="listo">Listo, visto</button></div>' +
    ver.map(x => x.id ? '<button class="stf" data-show="' + esc(x.id) + '"><span class="cu2"><span>' + esc(x.t) + '</span></span><span class="t2">›</span></button>' : '<div class="t2" style="padding:6px 0">' + esc(x.t) + '</div>').join('') +
    (xs.length > ver.length ? '<button class="btn s" data-cm="todos">Ver los ' + xs.length + '</button>' : '') + '</div>';
}

/* ---------- Clima (Open-Meteo, sin clave; queda guardado para verlo sin señal) ---------- */
const CLIMA_COD = c => c === 0 ? 'Despejado' : c <= 2 ? 'Algo nublado' : c === 3 ? 'Nublado' : c <= 48 ? 'Niebla' : c <= 57 ? 'Llovizna' : c <= 67 ? 'Lluvia' : c <= 77 ? 'Nieve' : c <= 82 ? 'Chaparrones' : c <= 86 ? 'Nieve' : 'Tormenta';
async function pedirClima(ciudad, iso) {
  const k = norm(ciudad) + '|' + iso, cache = S.climaCache = S.climaCache || (await DB.get('clima')) || {}, x = cache[k];
  if (x && (Date.now() - x.ts < 3 * 3600000 || !navigator.onLine)) return x;
  if (!navigator.onLine || S.climaPidiendo === k) return x || null;
  S.climaPidiendo = k;
  try {
    // CABA no la encuentra; con el filtro de país, "Montevideo" daba un pueblo del Chaco: se busca en todo el mundo y se prefiere
    // Argentina si la primera es de acá o si hay una ciudad argentina grande con ese nombre (San Juan → San Juan y no Puerto Rico)
    const nom = /^(caba|capital federal|ciudad (autonoma )?de buenos aires|c\.a\.b\.a\.?)$/.test(norm(ciudad).trim()) ? 'Buenos Aires' : ciudad.split(',')[0].trim();
    const rs = (await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=10&language=es&format=json&name=' + encodeURIComponent(nom))).json()).results || [];
    const g = rs[0] && rs[0].country_code === 'AR' ? rs[0] : rs.find(x => x.country_code === 'AR' && (x.population || 0) >= 50000) || rs[0];
    if (!g) { cache[k] = { ts: Date.now(), nada: true }; }
    else {
      const r = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + g.latitude + '&longitude=' + g.longitude + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,wind_speed_10m_max&timezone=America%2FArgentina%2FBuenos_Aires&start_date=' + iso + '&end_date=' + iso)).json();
      const d = r.daily || {};
      cache[k] = d.time && d.time.length ? { ts: Date.now(), lugar: g.name + (g.admin1 ? ', ' + g.admin1 : ''), max: d.temperature_2m_max[0], min: d.temperature_2m_min[0], lluvia: d.precipitation_probability_max[0], viento: d.wind_speed_10m_max[0], cod: d.weather_code[0] } : { ts: Date.now(), nada: true };
    }
    await DB.set('clima', cache);
  } catch (e) { /* sin clima: no es grave */ }
  S.climaPidiendo = '';
  return cache[k] || null;
}
function cardClima(f) {
  const n = diasA(f); if (!f.ciudad || !f.fecha || n === null || n < 0 || n > 15) return '';
  const k = norm(f.ciudad) + '|' + f.fecha, x = (S.climaCache || {})[k];
  if (!x || Date.now() - x.ts > 3 * 3600000) setTimeout(async () => { const y = await pedirClima(f.ciudad, f.fecha); if (y && !y.nada && S.vista === 'hoy') render(); }, 0);
  if (!x || x.nada) return '';
  const r = v => Math.round(Number(v));
  return '<div class="card clima"><div class="t1">Clima · ' + esc(x.lugar) + (n === 0 ? ' · hoy' : n === 1 ? ' · mañana' : ' · en ' + n + ' días') + '</div>' +
    '<div class="clima-d"><b>' + r(x.max) + '°</b><span>/ ' + r(x.min) + '°</span><span>' + CLIMA_COD(x.cod) + '</span></div>' +
    '<div class="t2">Lluvia ' + (x.lluvia == null ? '–' : r(x.lluvia) + '%') + ' · viento ' + r(x.viento) + ' km/h' + (x.lluvia >= 50 ? ' · <b>ojo si es al aire libre</b>' : '') + '</div></div>';
}

/* ---------- Link de avance para el venue ---------- */
const puedeAvance = f => S.datos.yo.esTano || (f.resp || []).some(r => mismaPersona(r, S.datos.yo.nombre));
const botonAvance = f => puedeAvance(f) ? '<button class="btn s" data-avc="link" data-x="' + esc(f.id) + '">' + (S.avCargando === f.id ? 'Armando…' : 'Link para el venue') + '</button>' : '';
function avanceInfo(f) {
  const u = (S.avUrl || {})[f.id]; if (!u) return '';
  return '<div class="card"><div class="t1">Link de avance para el venue</div><div class="t2">Solo lectura: fecha, horarios, qué está listo y qué falta, comidas y contacto de producción. Sin plata ni datos del staff.</div>' +
    '<div class="accesos"><button class="pri" data-copiar="' + esc(u) + '">Copiar link</button><a href="' + esc(u) + '" target="_blank" rel="noopener">Ver</a><button data-avc="renovar" data-x="' + esc(f.id) + '">Renovar (anula el anterior)</button></div></div>';
}
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-cm],[data-avc]'); if (!t || !S.datos) return;
  if (t.dataset.cm === 'todos') { S.cambiosTodos = true; render(); return; }
  if (t.dataset.cm === 'listo') { await DB.set('fotoVista', fotoDatos(S.datos)); S.cambios = []; S.cambiosTodos = false; render(); return; }
  if (t.dataset.avc) {
    if (!navigator.onLine) { toast('El link lo arma la Base: hace falta señal.'); return; }
    const id = t.dataset.x, ren = t.dataset.avc === 'renovar';
    if (ren && !confirm('¿Renovar el link? El que ya mandaste deja de andar.')) return;
    S.avCargando = id; render();
    try { const r = await api({ op: 'avanceLink', show: id, renovar: ren }, 60000); if (r.ok) { (S.avUrl = S.avUrl || {})[id] = r.url; toast(ren ? 'Link renovado.' : 'Link listo: copialo y mandáselo al venue.'); } else toast(r.msg || 'No se pudo armar el link.'); }
    catch (e) { toast('No se pudo armar el link: ' + (e.message || e)); }
    S.avCargando = ''; render();
  }
});
