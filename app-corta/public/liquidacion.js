/* Liquidación en la app (estilo Bandit) + "Pago a todos" (Liquidacion.js en la Base).
 * Pestañas: Balance · Gastos · Ingresos · Reparto. Cada línea con su tilde (pagado / cobrado). El Reparto es el checklist de a quién
 * ya se le pagó (banda, staff, road manager, Tano…), con % del resultado o monto fijo. Funciona sin señal; "Exportar a Sheets" arma
 * la planilla del show en la carpeta de Contabilidad (de ahí se baja en Excel). */
const LQ_TABS = [['balance', 'Balance'], ['Gasto', 'Gastos'], ['Ingreso', 'Ingresos'], ['Reparto', 'Reparto']];
function liqLineas(id) {
  const xs = (((S.datos && S.datos.liq) || {})[id] || []).map(x => Object.assign({}, x));
  S.cola.filter(o => o.op.tipo === 'liq').forEach(o => {
    const op = o.op;
    if (op.accion === 'crear' && op.show === id && !xs.some(x => x.id === op.id)) xs.push(Object.assign({ id: op.id, show: id, rev: 1, pend: true, monto: 0, hecho: false, modo: 'fijo', orden: 0 }, op.datos));
    const x = xs.find(y => y.id === op.id); if (!x) return;
    x.pend = true;
    if (op.accion === 'editar') Object.assign(x, op.cambios);
    if (op.accion === 'borrar') x.borrada = true;
  });
  return xs.filter(x => !x.borrada).sort((a, b) => (a.orden || 0) - (b.orden || 0));
}
function liqCuentas(xs) {
  const s = (t, f) => xs.filter(x => x.tipo === t && (!f || f(x))).reduce((a, x) => a + (Number(x.monto) || 0), 0);
  const ing = s('Ingreso'), gas = s('Gasto'), res = ing - gas;
  const rep = xs.filter(x => x.tipo === 'Reparto').map(x => Object.assign({}, x, { importe: x.modo === '%' ? Math.round(res * (Number(x.monto) || 0)) / 100 : Number(x.monto) || 0 }));
  return { ing, gas, res, cob: s('Ingreso', x => x.hecho), pag: s('Gasto', x => x.hecho), rep, repartido: rep.reduce((a, x) => a + x.importe, 0) };
}
/** "Pago a todos": cuántos del reparto ya cobraron. */
function pagoATodos(id) { const r = liqLineas(id).filter(x => x.tipo === 'Reparto'); return r.length ? { n: r.filter(x => x.hecho).length, de: r.length } : null; }
/** ¿Esta persona puede ver la liquidación de este show? (lo decide la Base: baja solo lo que se puede ver) */
function puedeLiqId(id) {
  if (S.datos.yo.esTano) return true;
  const f = S.datos.fechas.find(x => x.id === id), y = (S.datos.fin && S.datos.fin.shows || []).find(x => x.id === id);
  return !!((f && f.conta) || (y && y.liq));
}
const botonLiq = (id, chico) => puedeLiqId(id) ? '<button class="' + (chico ? 'chip' : 'btn s') + '" data-lq="abrir" data-x="' + esc(id) + '">' + (chico ? 'Liquidación en la app' : 'Liquidación') + (() => { const p = pagoATodos(id); return p ? ' · pagado ' + p.n + '/' + p.de : ''; })() + '</button>' : '';

function liqInfo(id) {
  const f = S.datos.fechas.find(x => x.id === id) || (S.datos.fin && S.datos.fin.shows || []).find(x => x.id === id) || (S.conta && S.conta.filas.find(x => x.id === id)) || { id: id };
  return { id: id, venue: f.venue || f.evento || id, artista: f.artista || '', fecha: f.fecha || '' };
}

function vistaLiq() {
  const id = S.liqId, i = liqInfo(id), xs = liqLineas(id), c = liqCuentas(xs), tab = S.liqTab || 'balance', d = fechaDe(i.fecha);
  let h = '<button class="volver" data-lq="volver">< Volver</button><div class="cab">' + avatar(i.artista, 48) + '<div><h2>' + esc(i.venue) + '</h2><div class="t2">' + esc([i.artista, d ? DIAS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1) : '', id].filter(Boolean).join(' · ')) + '</div></div></div>';
  h += '<div class="seg seg4">' + LQ_TABS.map(t => { const m = t[0] === 'balance' ? c.res : t[0] === 'Reparto' ? c.repartido : t[0] === 'Gasto' ? c.gas : c.ing; return '<button data-lq="tab" data-x="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '<small>' + plata(m) + '</small></button>'; }).join('') + '</div>';
  if (tab === 'balance') {
    const p = pagoATodos(id);
    h += '<div class="resu"><div><span>Ingresos</span><b>' + plata(c.ing) + '</b></div><div><span>Gastos</span><b>' + plata(c.gas) + '</b></div><div><span>Resultado</span><b class="' + (c.res < 0 ? 'bad' : '') + '">' + plata(c.res) + '</b></div>' +
      '<div><span>Reparto pagado</span><b class="' + (p && p.n < p.de ? 'warn' : '') + '">' + (p ? p.n + ' de ' + p.de : '–') + '</b></div></div><div class="links">' + botonPT(id) + '</div>';
    h += '<div class="card"><div class="kv"><span>Cobrado</span><span>' + plata(c.cob) + ' de ' + plata(c.ing) + '</span></div><div class="kv"><span>Gastos pagados</span><span>' + plata(c.pag) + ' de ' + plata(c.gas) + '</span></div>' +
      '<div class="kv"><span>Repartido</span><span>' + plata(c.repartido) + (Math.abs(c.res - c.repartido) > 0.5 ? ' · sin repartir ' + plata(c.res - c.repartido) : '') + '</span></div></div>';
    const otros = liqOtros(id);
    h += '<div class="accesos"><button data-lq="exportar"' + (S.lqExp ? ' disabled' : '') + '>' + (S.lqExp ? 'Exportando…' : 'Exportar a Sheets') + '</button>' + (S.lqUrl && S.lqUrl.id === id ? '<a href="' + esc(S.lqUrl.url) + '" target="_blank" rel="noopener">Abrir planilla</a>' : '') +
      (otros.length && !xs.length ? '<button data-lq="copiar" data-x="' + esc(otros[0].id) + '">Copiar de ' + esc(otros[0].venue || otros[0].id) + '</button>' : '') + '</div>';
    if (!xs.length) h += '<div class="t2" style="margin:8px 4px">Cargá ingresos, gastos y el reparto en sus pestañas. Lo que falte figura como [A COMPLETAR].</div>';
    return h;
  }
  const ys = xs.filter(x => x.tipo === tab), rep = tab === 'Reparto' ? c.rep : null;
  h += '<div class="card">' + (ys.length ? ys.map(x => filaLiq(x, rep)).join('') : '<div class="t2">' + (tab === 'Reparto' ? 'Sumá a quién hay que pagarle: banda, staff, road manager, vos.' : 'Sin ' + (tab === 'Gasto' ? 'gastos' : 'ingresos') + ' cargados.') + '</div>') + '</div>';
  if (S.lqEd && S.lqEd.tipo === tab) h += formLiq(S.lqEd);
  else h += '<div class="accesos"><button class="pri" data-lq="nuevo" data-x="' + tab + '">+ ' + (tab === 'Reparto' ? 'Persona' : tab) + '</button>' + (tab === 'Reparto' ? '<button data-lq="sugeridos">Sumar banda y equipo</button>' : '') + '</div>';
  return h;
}
function filaLiq(x, rep) {
  const r = rep ? rep.find(y => y.id === x.id) : null, mon = r ? r.importe : Number(x.monto) || 0;
  const sub = rep ? [x.rol, x.modo === '%' ? x.monto + '% del resultado' : 'fijo'].filter(Boolean).join(' · ') : [x.detalle, x.vence ? 'vence ' + x.vence.split('-').reverse().join('/') : ''].filter(Boolean).join(' · ');
  return '<div class="fila-liq' + (x.hecho ? ' hecha' : '') + '"><button class="tic' + (x.hecho ? ' on' : '') + '" data-lq="hecho" data-x="' + esc(x.id) + '" aria-pressed="' + !!x.hecho + '" aria-label="' + (x.tipo === 'Ingreso' ? 'Cobrado' : 'Pagado') + ': ' + esc(x.persona || x.concepto) + '"></button>' +
    '<button class="cu" data-lq="editar" data-x="' + esc(x.id) + '"><b>' + esc(x.persona || x.concepto) + (x.pend ? ' <span class="pend">⏳</span>' : '') + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</button><span class="monto">' + plata(mon) + '</span>' + ((x.tipo === 'Reparto' || (x.tipo === 'Gasto' && x.persona)) && mon > 0 && !x.pend ? botonRec('pago', x.show || S.liqId, x.id) : '') + '</div>';
}
function formLiq(e) {
  const rep = e.tipo === 'Reparto', v = e.v;
  const gente = [...new Set((S.datos.equipo || []).concat(S.datos.tano || [], S.datos.staffDir ? S.datos.staffDir.map(p => p.n) : []))];
  return '<div class="card form-liq"><div class="t1">' + (e.id ? 'Editar' : rep ? 'Persona del reparto' : e.tipo === 'Gasto' ? 'Gasto nuevo' : 'Ingreso nuevo') + '</div>' +
    (rep ? '<label for="lqPer">Persona</label><input id="lqPer" list="lqGente" value="' + esc(v.persona || '') + '" autocomplete="off"><datalist id="lqGente">' + gente.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<label for="lqRol">Rol</label><input id="lqRol" value="' + esc(v.rol || '') + '" placeholder="Banda, sonido, road manager, Corta…" autocomplete="off">' +
      '<div class="r2i"><div><label for="lqModo">Cómo</label><select id="lqModo"><option value="%"' + (v.modo === '%' ? ' selected' : '') + '>% del resultado</option><option value="fijo"' + (v.modo !== '%' ? ' selected' : '') + '>Monto fijo</option></select></div>' +
      '<div><label for="lqMonto">' + (v.modo === '%' ? 'Porcentaje' : 'Monto') + '</label><input id="lqMonto" inputmode="decimal" value="' + esc(v.monto != null && v.monto !== '' ? v.monto : '') + '"></div></div>'
      : '<label for="lqCon">Concepto</label><input id="lqCon" value="' + esc(v.concepto || '') + '" autocomplete="off" placeholder="' + (e.tipo === 'Gasto' ? 'Sonido, traslado, catering…' : 'Cachet, entradas, merch…') + '">' +
      '<div class="r2i"><div><label for="lqMonto">Monto</label><input id="lqMonto" inputmode="decimal" value="' + esc(v.monto != null && v.monto !== '' ? v.monto : '') + '" placeholder="Ej.: 150000"></div><div><label for="lqVence">Vence <span class="opc">(opcional)</span></label><input id="lqVence" type="date" value="' + esc(v.vence || '') + '"></div></div>' +
      '<label for="lqDet">' + (e.tipo === 'Gasto' ? 'Detalle del pago' : 'Detalle del cobro') + ' <span class="opc">(opcional)</span></label><input id="lqDet" value="' + esc(v.detalle || '') + '" autocomplete="off">') +
    '<label class="tilde" for="lqHecho"><input type="checkbox" id="lqHecho"' + (v.hecho ? ' checked' : '') + '><span>' + (e.tipo === 'Ingreso' ? 'Cobrado' : 'Pagado') + '</span></label>' +
    '<div class="accesos">' + (e.id ? '<button class="peligro" data-lq="borrar">Sacar</button>' : '') + '<button data-lq="cancelar">Cancelar</button><button class="pri" data-lq="guardar">Guardar</button></div></div>';
}
const lqNum = s => { const t = String(s || '').trim().replace(/\s|\$/g, ''); if (!t) return 0; const n = Number(/,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/[.,](?=\d{3}(\D|$))/g, '')); return isFinite(n) ? n : NaN; };
/** Otros shows del mismo artista con liquidación cargada (para copiar la estructura). */
function liqOtros(id) {
  const a = liqInfo(id).artista;
  return Object.keys((S.datos && S.datos.liq) || {}).filter(k => k !== id && S.datos.liq[k].length).map(liqInfo).filter(x => !a || x.artista === a).sort((x, y) => (y.fecha || '').localeCompare(x.fecha || ''));
}
async function liqOp(op, txt) { await encolar(Object.assign({ uid: uid(), tipo: 'liq' }, op), txt); }

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-lq]'); if (!t || !S.datos) return;
  const a = t.dataset.lq, x = t.dataset.x, id = S.liqId;
  if (a === 'abrir') { S.liqVolver = { vista: S.vista, show: S.show }; S.liqId = x; S.liqTab = 'balance'; S.lqEd = null; S.vista = 'liq'; render(); window.scrollTo(0, 0); return; }
  if (a === 'volver') { const v = S.liqVolver || { vista: 'conta' }; S.vista = v.vista === 'liq' ? 'conta' : v.vista; if (v.show) S.show = v.show; S.lqEd = null; render(); return; }
  if (a === 'tab') { S.liqTab = x; S.lqEd = null; render(); return; }
  const xs = liqLineas(id);
  if (a === 'hecho') { const y = xs.find(z => z.id === x); if (!y) return; await liqOp({ accion: 'editar', id: y.id, show: id, base: y.rev, cambios: { hecho: !y.hecho } }, id + ' · ' + (y.persona || y.concepto) + ': ' + (y.hecho ? 'sin tilde' : y.tipo === 'Ingreso' ? 'cobrado' : 'pagado')); return; }
  if (a === 'nuevo') { S.lqEd = { tipo: x, v: { modo: x === 'Reparto' ? '%' : 'fijo' } }; render(); return; }
  if (a === 'editar') { const y = xs.find(z => z.id === x); if (y) { S.lqEd = { tipo: y.tipo, id: y.id, rev: y.rev, v: Object.assign({}, y) }; render(); } return; }
  if (a === 'cancelar') { S.lqEd = null; render(); return; }
  if (a === 'borrar') { const e = S.lqEd; S.lqEd = null; await liqOp({ accion: 'borrar', id: e.id, show: id }, id + ' · liquidación: sacar ' + (e.v.persona || e.v.concepto)); return; }
  if (a === 'guardar') {
    const e = S.lqEd, rep = e.tipo === 'Reparto', g = s => ($(s) || {}).value || '';
    const d = { tipo: e.tipo, monto: lqNum(g('#lqMonto')), hecho: !!($('#lqHecho') || {}).checked };
    if (rep) Object.assign(d, { persona: g('#lqPer').trim(), rol: g('#lqRol').trim(), modo: g('#lqModo') }); else Object.assign(d, { concepto: g('#lqCon').trim(), vence: g('#lqVence'), detalle: g('#lqDet').trim() });
    if (rep ? !d.persona : !d.concepto) { marcarFalta([rep ? '#lqPer' : '#lqCon'], rep ? 'Falta la persona.' : 'Falta el concepto.'); return; }
    if (isNaN(d.monto)) { marcarFalta(['#lqMonto'], 'Escribí solo el número, por ejemplo 150000.'); return; }
    S.lqEd = null;
    if (e.id) { const cambios = {}; Object.keys(d).forEach(k => { if (String(d[k]) !== String(e.v[k] == null ? '' : e.v[k])) cambios[k] = d[k]; }); if (Object.keys(cambios).length) await liqOp({ accion: 'editar', id: e.id, show: id, base: e.rev, cambios }, id + ' · liquidación: ' + (d.persona || d.concepto)); else render(); }
    else await liqOp({ accion: 'crear', id: 'L-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 10), show: id, datos: Object.assign(d, { orden: xs.length + 1 }) }, id + ' · liquidación: ' + (d.persona || d.concepto) + ' ' + plata(d.monto));
    return;
  }
  if (a === 'sugeridos') {
    const f = S.datos.fechas.find(z => z.id === id), ya = xs.filter(z => z.tipo === 'Reparto').map(z => (z.persona || '').toLowerCase());
    const gente = (f ? (f.staff || []).filter(s => s.nombre && /^(Sí|Confirmado)$/i.test(s.conf)).map(s => ({ persona: s.nombre, rol: s.puesto })) : []).concat(S.datos.tano ? [{ persona: S.datos.tano, rol: 'Corta' }] : []);
    const nuevos = gente.filter((p, k, all) => ya.indexOf(p.persona.toLowerCase()) < 0 && all.findIndex(q => q.persona.toLowerCase() === p.persona.toLowerCase()) === k);
    if (!nuevos.length) { toast('Ya están todos los del staff confirmado.'); return; }
    for (let k = 0; k < nuevos.length; k++) await liqOp({ accion: 'crear', id: 'L-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 10), show: id, datos: { tipo: 'Reparto', persona: nuevos[k].persona, rol: nuevos[k].rol, modo: 'fijo', monto: 0, hecho: false, orden: xs.length + k + 1 } }, id + ' · reparto: ' + nuevos[k].persona);
    toast('Sumé ' + nuevos.length + ': completá cuánto le toca a cada uno.'); return;
  }
  if (a === 'copiar') {
    const ys = liqLineas(x); if (!ys.length) return;
    for (let k = 0; k < ys.length; k++) { const y = ys[k]; await liqOp({ accion: 'crear', id: 'L-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 10), show: id, datos: { tipo: y.tipo, concepto: y.concepto, persona: y.persona, rol: y.rol, modo: y.modo, monto: y.monto, moneda: y.moneda, detalle: '', vence: '', hecho: false, orden: k + 1 } }, id + ' · copiado de ' + x); }
    toast('Copié ' + ys.length + ' líneas de ' + x + '. Revisá los montos.'); return;
  }
  if (a === 'exportar') {
    if (!navigator.onLine) { toast('Para exportar hace falta señal.'); return; }
    if (S.cola.some(o => o.op.tipo === 'liq' && o.op.show === id)) { toast('Esperá a que se suba lo que cargaste y probá de nuevo.'); sincronizar(); return; }
    S.lqExp = true; render();
    try { const r = await api({ op: 'liqSheet', show: id }, 90000); if (r.ok) { S.lqUrl = { id: id, url: r.url }; toast('Planilla actualizada.'); } else toast(r.msg || 'No se pudo exportar.'); }
    catch (err) { toast('No se pudo exportar: probá con mejor señal.'); }
    S.lqExp = false; render();
  }
});
document.addEventListener('change', e => { if (e.target.id === 'lqModo' && S.lqEd) { S.lqEd.v.modo = e.target.value; S.lqEd.v.persona = ($('#lqPer') || {}).value; S.lqEd.v.rol = ($('#lqRol') || {}).value; S.lqEd.v.monto = ($('#lqMonto') || {}).value; render(); } });

function alSubirLiq(op, x) {
  if (op.tipo !== 'liq') return;
  const l = (S.datos.liq = S.datos.liq || {})[op.show] = (S.datos.liq[op.show] || []).filter(y => y.id !== op.id);
  if (op.accion !== 'borrar' && x.linea) l.push(x.linea);
}
