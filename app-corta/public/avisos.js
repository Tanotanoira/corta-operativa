/* Avisos push (Más → Avisos): activar en este aparato, elegir qué avisos, probar.
 * La suscripción se guarda en la Base (pestaña "Avisos"); el Worker manda la cola cada 5 minutos (push.js).
 * Tocar un aviso abre el show (/#show=S17 o mensaje del service worker). */
const AV_TIPOS = [['asignado', 'Te asignaron en un show'], ['hoja', 'Cambió un horario de la hoja de ruta de un show tuyo'], ['pendiente', 'Mañana vence un pendiente'], ['posteo', 'Un posteo sale en una hora'], ['cobro', 'Una seña o un saldo se venció', true], ['gira', 'Gira: cada paso tildado, cambios de horario y recordatorios del día']];
const avCfg = () => { try { const x = JSON.parse(localStorage.getItem('avisos') || 'null'); return x && S.datos && x.de === S.datos.yo.nombre ? x : null; } catch (e) { return null; } };
const avGuardar = x => { try { localStorage.setItem('avisos', JSON.stringify(x)); } catch (e) {} };
const avIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const avInstalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const avSoporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64uU8 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const avAparato = () => (/Android/.test(navigator.userAgent) ? 'Android' : avIOS() ? 'iPhone/iPad' : /Windows/.test(navigator.userAgent) ? 'PC Windows' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'Otro') + ' · ' + (/Edg\//.test(navigator.userAgent) ? 'Edge' : /Chrome\//.test(navigator.userAgent) ? 'Chrome' : /Firefox\//.test(navigator.userAgent) ? 'Firefox' : 'Safari');

async function avMandar(sub, tipos, baja) {
  const r = await api({ op: 'pushSub', sub: sub.toJSON(), tipos: tipos, aparato: avAparato(), baja: !!baja }, 30000);
  if (!r.ok) throw new Error(r.msg || 'La Base no lo guardó');
  return r;
}

async function avActivar() {
  if (!navigator.onLine) { toast('Para activar los avisos hace falta señal.'); return; }
  S.avOcupado = true; render();
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(perm === 'denied' ? 'Los avisos están bloqueados para la app: habilitalos en la configuración del navegador.' : 'No se activaron los avisos.'); return; }
    const reg = await navigator.serviceWorker.ready;
    const { key } = await (await fetch('/push/clave', { cache: 'no-store' })).json();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uU8(key) });
    const tipos = {}; AV_TIPOS.forEach(t => { tipos[t[0]] = !(t[2] && !S.datos.yo.esTano); });
    const r = await avMandar(sub, tipos);
    avGuardar({ on: true, tipos: r.tipos || tipos, de: S.datos.yo.nombre });
    toast('Avisos activados en este aparato.');
  } catch (e) { toast('No se pudieron activar: ' + (e.message || e)); }
  finally { S.avOcupado = false; render(); }
}

async function avDesactivar() {
  S.avOcupado = true; render();
  try {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (sub) { try { await avMandar(sub, {}, true); } catch (e) {} await sub.unsubscribe(); }
    avGuardar({ on: false, tipos: (avCfg() || {}).tipos || {}, de: S.datos.yo.nombre });
    toast('Avisos desactivados en este aparato.');
  } catch (e) { toast('No se pudo: ' + (e.message || e)); }
  finally { S.avOcupado = false; render(); }
}

async function avTipo(tipo, si) {
  const x = avCfg(); if (!x || !x.on) return;
  const antes = Object.assign({}, x.tipos); x.tipos[tipo] = si; avGuardar(x); render();
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await avMandar(sub, x.tipos); }
  catch (e) { x.tipos = antes; avGuardar(x); render(); toast('Para cambiarlo hace falta señal.'); }
}

function vistaAvisos() {
  const x = avCfg(), tano = S.datos.yo.esTano;
  let h = '<div class="card"><div class="t1">Avisos en este aparato</div><div class="t2" style="margin-top:6px">Te llegan aunque la app esté cerrada. Se activan en cada celu o compu por separado.</div>';
  if (!avSoporta() || (avIOS() && !avInstalada())) {
    return h + (avIOS() ? '<div class="banner info" style="margin-top:12px">En iPhone los avisos solo andan con la app instalada: en Safari tocá <b>Compartir</b> → <b>Agregar a inicio</b>, abrí la app desde el ícono y volvé acá.</div>'
      : '<div class="banner info" style="margin-top:12px">Este navegador no recibe avisos. Probá con Chrome, Edge o Firefox.</div>') + '</div>';
  }
  if (Notification.permission === 'denied') h += '<div class="banner" style="margin-top:12px">Los avisos están bloqueados para esta app. Habilitalos en la configuración del navegador (permisos del sitio) y volvé a activarlos.</div>';
  h += x && x.on
    ? '<div class="accesos" style="margin-top:12px"><button class="btn" data-av="probar"' + (S.avOcupado ? ' disabled' : '') + '>Probar aviso</button><button class="btn" data-av="off"' + (S.avOcupado ? ' disabled' : '') + '>Desactivar</button></div></div>'
    : '<button class="btn p" data-av="on" style="margin-top:12px"' + (S.avOcupado ? ' disabled' : '') + '>' + (S.avOcupado ? 'Activando…' : 'Activar avisos') + '</button></div>';
  if (x && x.on) h += '<h2 class="sec">Qué avisos</h2><div class="card">' + AV_TIPOS.filter(t => !t[2] || tano).map(t =>
    '<label class="tilde" for="av-' + t[0] + '"><input type="checkbox" id="av-' + t[0] + '" data-avt="' + t[0] + '"' + (x.tipos[t[0]] !== false ? ' checked' : '') + '><span>' + esc(t[1]) + '</span></label>').join('') + '</div>';
  return h;
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-av]'); if (!t || !S.datos) return;
  const a = t.dataset.av;
  if (a === 'on') avActivar();
  if (a === 'off') avDesactivar();
  if (a === 'probar') {
    if (!navigator.onLine) { toast('Para probar hace falta señal.'); return; }
    const r = await api({ op: 'pushProbar' }, 30000);
    if (!r.ok) { toast(r.msg || 'No se pudo.'); return; }
    try { await fetch('/push/ya', { method: 'POST' }); } catch (e) {}
    toast('Listo: en unos segundos te llega (si tarda, como mucho 5 minutos).');
  }
});
document.addEventListener('change', e => { const t = e.target.dataset && e.target.dataset.avt; if (t) avTipo(t, e.target.checked); });

/* Abrir el show de un aviso: al tocarlo con la app abierta (mensaje del service worker) o al abrirla desde el aviso (/#show=S17). */
function avAbrir(id) {
  let n = 0;
  const ir = () => {
    if (!S.datos) { if (n++ < 40) setTimeout(ir, 250); return; }
    if (!S.datos.fechas.some(f => f.id === id)) return;
    S.show = id; S.tab = 'resumen'; S.volverA = 'hoy'; S.vista = typeof ancho === 'function' && ancho() ? 'fechas' : 'show'; render(); window.scrollTo(0, 0);
  };
  ir();
}
(() => {
  const m = /[#&]show=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (m) { history.replaceState(null, '', '/'); avAbrir(decodeURIComponent(m[1])); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.abrir) avAbrir(e.data.abrir); });
})();
