/* Lectura nueva (Fase 2 del plan de velocidad): bajar los datos por Cloudflare (/api/datos) en vez de Apps Script.
 * Arranca APAGADA. La prende Tano en su Panel, por dispositivo, y solo si la última comparación dio igual.
 * Si falla o tarda más de 8 s, se baja como siempre (Apps Script) y no se vuelve a intentar por 10 minutos.
 * Los cambios (op 'sync') siguen siempre por Apps Script. */
const LEC = { max: 8000, pausa: 10 * 60000, hasta: 0, espera: 8000, viejas: 0, t: 0 };
const lecGet = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) || v; } catch (e) { return v; } };
// cuántos pedidos que no son bajar datos se hicieron y hasta cuál ya se bajó: queda guardado por si la app se cierra en el medio
const lecN = k => Number(localStorage.getItem(k)) || 0;
function marcarCambio() { try { localStorage.setItem('lecCambio', lecN('lecCambio') + 1); } catch (e) {} }
const lecturaPrendida = () => localStorage.getItem('lecturaDirecta') === '1';

async function pedirLectura(cuerpo, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { return await (await fetch('/api/datos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ k: S.k }, cuerpo)), signal: ctl.signal })).json(); }
  finally { clearTimeout(t); }
}

/** Lo que usa sincronizar(): misma respuesta que api({op: 'datos'}). */
async function bajarDatos() {
  const c = lecN('lecCambio'), visto = () => { try { localStorage.setItem('lecVisto', c); } catch (e) {} };
  if (lecturaPrendida() && S.datos && S.datos.yo && S.datos.yo.esTano && Date.now() > LEC.hasta) {
    try {
      const r = await pedirLectura({ fresco: c !== lecN('lecVisto') || LEC.viejas > 1 }, LEC.max);
      if (r && r.ok && r.datos && r.datos.fechas) {
        visto(); seguirSiVieja(r.vieja); const t = r.tiempos || {};
        return Object.assign(r, { tiempos: { total: t.total || 0, partes: { 'Planilla (lectura nueva)': t.base || 0, 'Otros archivos (Apps Script)': t.archivos || 0, 'Armar': t.armar || 0 } } });
      }
    } catch (e) {}
    LEC.hasta = Date.now() + LEC.pausa; // falló: como siempre, y se vuelve a probar en 10 minutos
  }
  const r = await api({ op: 'datos' }, 90000);
  if (r.ok && !lecturaPrendida()) visto(); // con la lectura nueva prendida, la copia sigue sin mis cambios: lo próximo va fresco
  return r;
}

/** Llegó algo viejo (staff, hojas, gastos o finalizados) que se está renovando por detrás: se vuelve a pedir en unos segundos.
 *  Si a la segunda sigue viejo, se pide fresco: si eso falla, baja como siempre. */
function seguirSiVieja(vieja) {
  clearTimeout(LEC.t);
  if (!vieja) { LEC.viejas = 0; return; }
  LEC.viejas++; LEC.t = setTimeout(sincronizar, LEC.espera);
}

/** Tano la ve en el Panel, con el interruptor. El equipo la ve en Más, solo para comparar con sus permisos: no cambia nada en su app. */
function cardLectura() {
  const esT = !!S.datos.yo.esTano;
  const u = lecGet('comparaLectura', [])[0], s = ms => ((ms || 0) / 1000).toFixed(1).replace('.', ',') + ' s', on = lecturaPrendida(), puede = on || (u && u.iguales);
  return '<h2 class="sec">Lectura nueva (en prueba)</h2><div class="card">' +
    '<div class="t2">' + (esT ? 'Baja los datos por un camino más rápido. Compará primero: tiene que traer lo mismo que la de siempre.' : 'Tocá "Comparar ahora" y mandale una captura del resultado a Tano. No cambia nada en tu app.') + '</div>' +
    (u ? '<div class="kv"><span>Última comparación</span><span class="chip ' + (u.iguales ? 'ok' : 'bad') + '" style="margin:0">' + (u.iguales ? 'Iguales' : u.n + (u.n === 1 ? ' diferencia' : ' diferencias')) + '</span></div>' +
      '<div class="kv"><span>Lectura nueva</span><span class="num">' + s(u.nueva) + '</span></div><div class="kv"><span>La de siempre</span><span class="num">' + s(u.siempre) + '</span></div>' +
      (u.dif && u.dif.length ? '<details><summary>Dónde difieren</summary><div class="t2" style="overflow-wrap:anywhere">' + u.dif.map(esc).join('<br>') + '</div></details>' : '') : '') +
    '<div class="accesos"><button data-lec="comparar"' + (S.lecCargando ? ' disabled' : '') + '>' + (S.lecCargando ? 'Comparando…' : 'Comparar ahora') + '</button></div>' + (!esT ? '' :
    '<label class="tilde"><input type="checkbox" data-lec="usar"' + (on ? ' checked' : '') + (puede ? '' : ' disabled') + '><span>Usar la lectura nueva en este dispositivo' + (puede ? '' : ' (se habilita cuando la comparación da igual)') + '</span></label>') + '</div>';
}

document.addEventListener('click', async ev => {
  if (!ev.target.closest('[data-lec="comparar"]') || S.lecCargando) return;
  if (!navigator.onLine) { toast('Sin señal: no se puede comparar.'); return; }
  S.lecCargando = true; render();
  try {
    const r = await pedirLectura({ comparar: true }, 120000);
    if (!r.ok) throw new Error(r.msg || r.error || 'sin respuesta');
    const dif = r.diferencias || [], t = r.tiempos || {};
    const u = { t: new Date().toISOString(), iguales: !!r.iguales, n: dif.length, dif: dif.slice(0, 20), nueva: t.worker && t.worker.total, siempre: t.appsScript };
    localStorage.setItem('comparaLectura', JSON.stringify([u].concat(lecGet('comparaLectura', [])).slice(0, 5)));
    if (!u.iguales && lecturaPrendida()) { localStorage.removeItem('lecturaDirecta'); toast('No dio igual: volviste a la lectura de siempre.'); }
  } catch (e) { toast('No se pudo comparar: ' + (e.name === 'AbortError' ? 'tardó demasiado.' : e.message || e)); }
  S.lecCargando = false; if (S.vista === 'panel' || S.vista === 'mas') render();
});
document.addEventListener('change', ev => {
  if (!ev.target.matches('[data-lec="usar"]')) return;
  if (ev.target.checked) { localStorage.setItem('lecturaDirecta', '1'); LEC.hasta = 0; } else localStorage.removeItem('lecturaDirecta');
  toast(ev.target.checked ? 'Lectura nueva prendida en este dispositivo.' : 'Volviste a la lectura de siempre.');
  render(); if (ev.target.checked) sincronizar();
});
