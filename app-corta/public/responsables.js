/* Responsables de cada fecha o gira desde la app (Responsables.js en la Base).
 * Tano cambia Responsable, 2° y 3°. El Responsable o el 2° pueden poner un 3° (reemplazo). En una gira se puede aplicar a toda la gira. */
function respDe(f) {
  let r = (f.resp3 || [f.respP || f.resp[0] || '', f.resp[1] || '', '']).slice(0, 3);
  S.cola.forEach(o => { if (o.op.tipo === 'resp' && (o.op.show === f.id || (o.op.gira && o.op.gira === f.gira))) r = o.op.r.slice(0, 3); });
  return r.map(x => x || '');
}
const respPend = f => S.cola.some(o => o.op.tipo === 'resp' && (o.op.show === f.id || (o.op.gira && o.op.gira === f.gira)));
function puedeResp(f) { const yo = S.datos.yo, r = respDe(f); return yo.esTano || r.slice(0, 2).some(x => x && x.toLowerCase() === yo.nombre.toLowerCase()); }

function kvResp(f) {
  const r = respDe(f), txt = ['Responsable', '2°', '3° (reemplazo)'].map((t, k) => r[k] ? (k ? t + ': ' : '') + r[k] : '').filter(Boolean).join(' · ') || 'Sin responsable';
  let h = '<div class="kv"><span>Responsables</span><span>' + esc(txt) + (respPend(f) ? ' <span class="chip warn">⏳ sin subir</span>' : '') +
    (puedeResp(f) && S.respEd !== f.id ? ' <button class="btn s" data-rs="abrir">Cambiar</button>' : '') + '</span></div>';
  if (S.respEd === f.id) h += panelResp(f, r);
  return h;
}

function panelResp(f, r) {
  const tano = S.datos.yo.esTano, gente = [...new Set((S.datos.equipo || []).concat(S.datos.tano || []).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const sel = (k, t) => '<label for="rs' + k + '">' + t + '</label><select id="rs' + k + '"' + (!tano && k < 2 ? ' disabled' : '') + '><option value="">' + (k ? 'Nadie' : 'Sin asignar') + '</option>' +
    [...new Set(gente.concat(r[k] ? [r[k]] : []))].map(n => '<option' + (n === r[k] ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  return '<div class="panel resp">' + sel(0, 'Responsable') + sel(1, '2° responsable') + sel(2, '3° responsable (reemplazo)') +
    (tano ? '' : '<p class="t2">El Responsable y el 2° los asigna Tano. Vos podés sumar un 3° si necesitás un reemplazo.</p>') +
    (f.gira ? '<label class="tilde" for="rsGira"><input type="checkbox" id="rsGira" checked><span>Para toda la gira ' + esc((S.datos.giras[f.gira] || {}).nombre || f.gira) + '</span></label>' : '') +
    '<div class="accesos"><button data-rs="cerrar">Cancelar</button><button class="pri" data-rs="guardar">Guardar</button></div></div>';
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-rs]'); if (!t || !S.datos) return;
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) return;
  const a = t.dataset.rs;
  if (a === 'abrir') { S.respEd = f.id; render(); return; }
  if (a === 'cerrar') { S.respEd = ''; render(); return; }
  if (a === 'guardar') {
    const antes = respDe(f), r = [0, 1, 2].map(k => ($('#rs' + k) || {}).value || '');
    if (r[0] && r[0] === r[1]) { toast('El Responsable y el 2° tienen que ser personas distintas.'); return; }
    const todaGira = f.gira && $('#rsGira') && $('#rsGira').checked;
    S.respEd = '';
    if (r.join('|') === antes.join('|')) { render(); return; }
    const op = Object.assign({ uid: uid(), tipo: 'resp', r: r, base: antes }, todaGira ? { gira: f.gira } : { show: f.id });
    await encolar(op, (todaGira ? f.gira : f.id) + ' · responsables: ' + (r.filter(Boolean).join(', ') || 'sin asignar'));
  }
});

/** Cuando la Base confirma: actualizo lo bajado (la fecha o todas las de la gira). */
function alSubirResp(op, x) {
  if (op.tipo !== 'resp' || !x.resp) return;
  S.datos.fechas.filter(f => op.gira ? f.gira === op.gira : f.id === op.show).forEach(f => { f.resp3 = x.resp.slice(0, 3); f.resp = x.resp.filter(Boolean); f.respP = x.resp[0]; });
  if (op.gira && S.datos.giras[op.gira]) { S.datos.giras[op.gira].resp3 = x.resp.slice(0, 3); S.datos.giras[op.gira].resp = x.resp[0]; }
}
