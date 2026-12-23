/* Quién está usando la app en este dispositivo. Abrir el link de otra persona (p. ej. para probarlo antes de mandarlo) cambiaba de
 * usuario sin avisar y parecía que se habían borrado los shows (Tano, 23/12). Ahora pregunta, y siempre se ve con quién entraste. */
async function mirarLinkOtro() {
  const o = S.linkOtro; if (!o) return;
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ op: 'quien', k: o.k }), redirect: 'follow' }), j = await r.json();
    if (j.ok && j.yo) { o.nombre = j.yo.nombre; if (S.datos && igualN(o.nombre, S.datos.yo.nombre) ) { S.linkOtro = null; S.authMal = ''; S.k = o.k; await DB.set('k', o.k); render(true); sincronizar(); return; } } // la misma persona, con el link renovado: sigue como si nada
    else if (j.error === 'auth') o.mal = true;
  } catch (e) {} // sin señal: se pregunta sin el nombre
  render(true);
}
/** Entra con otro link: se borra del dispositivo todo lo de la persona anterior. */
async function cambiarPersona(k) {
  if (S.cola.length && S.datos && !S.authMal) { toast('Tenés ' + S.cola.length + ' por subir. Esperá a que se suba antes de cambiar de link.'); return; }
  await DB.tx('kv', 'readwrite', s => { s.clear(); s.put(k, 'k'); });
  location.replace('/');
}
function avisoPersona() {
  const o = S.linkOtro, yo = S.datos && S.datos.yo; let h = '';
  if (o && yo) h += '<div class="card" role="alert"><div class="t1">' + (o.mal ? 'Ese link ya no anda' : 'Abriste el link de ' + esc(o.nombre || 'otra persona')) + '</div><div class="t2" style="margin:6px 0 0">En este dispositivo entraste como <b>' + esc(yo.nombre) + '</b>.' + (o.mal ? '' : ' Si cambiás, vas a ver solo los shows de ' + esc(o.nombre || 'esa persona') + '.') + '</div>' +
    '<div class="accesos"><button class="pri" data-per="seguir">Seguir como ' + esc(yo.nombre) + '</button>' + (o.mal ? '' : '<button data-per="cambiar">Entrar como ' + esc(o.nombre || 'esa persona') + '</button>') + '</div></div>';
  else if (yo && !esBanda() && S.ult && !S.datos.fechas.length && ['hoy', 'fechas', 'tareas'].indexOf(S.vista) >= 0) h += '<div class="card"><div class="t1">Entraste como ' + esc(yo.nombre) + '</div><div class="t2" style="margin:6px 0 0">Todavía no tenés shows a cargo ni te dieron acceso a ninguno. Si no sos ' + esc(yo.nombre) + ', entrá con tu link.</div><div class="accesos"><button data-per="otro">Entrar con mi link</button></div></div>' + pideLink();
  return h;
}
const pideLink = () => S.pideLink ? '<div class="card"><label for="linkIn" style="margin-top:0">Pegá tu link personal</label><input id="linkIn" placeholder="https://app.cortaproducciones.ar/#k=…" autocomplete="off" autocapitalize="off"><button class="btn p" data-a="entrar" style="width:100%;margin-top:10px">Entrar</button></div>' : '';
/** En Más: con quién entraste. */
const quienSoy = () => S.datos ? '<div class="card"><div class="kv"><span>Entraste como <b style="color:var(--tx)">' + esc(S.datos.yo.nombre) + '</b></span><button class="btn s" data-per="otro">Cambiar de link</button></div></div>' + pideLink() : '';

document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-per]'); if (!t) return; const a = t.dataset.per;
  if (a === 'seguir') { S.linkOtro = null; render(); }
  if (a === 'cambiar') cambiarPersona(S.linkOtro.k);
  if (a === 'otro') { S.pideLink = !S.pideLink; render(); const i = $('#linkIn'); if (i) i.focus(); }
});
