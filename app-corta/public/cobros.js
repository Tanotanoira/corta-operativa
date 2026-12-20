/* Corta · Seña y saldo por show (seguimiento de cobro) — tarjeta "Cobro" en el Resumen del show y aviso en Hoy.
 * - Solo para Tano y el responsable de una producción (la Base manda f.plata solo a quien corresponde).
 * - Con seña o saldo cargados, el estado (Sin cobrar / Parcial / Cobrado) se calcula solo.
 * - Funciona sin señal: lo cargado se ve con "⏳ sin subir".
 */
const COB_VACIO = { sena: '', senaVence: '', senaCob: '', saldo: '', saldoVence: '', saldoCob: '', moneda: '' };

function cobroVistaShow(f) {
  if (!f.plata) return null;
  const p = Object.assign({}, COB_VACIO, f.plata, { id: f.id });
  S.cola.filter(o => o.op.tipo === 'plata' && o.op.show === f.id).forEach(o => { Object.assign(p, o.op.cambios); p.pend = true; });
  const partes = [['sena', 'senaCob'], ['saldo', 'saldoCob']].filter(x => Number(p[x[0]]) > 0);
  if (partes.length && p.pend) { const n = partes.filter(x => p[x[1]]).length; p.v = n === partes.length ? 'Cobrado' : n ? 'Parcial' : 'Sin cobrar'; }
  return p;
}
const montoCob = (p, n) => (p.moneda === 'USD' ? 'US$ ' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : plata(n));
const ddmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
function chipVence(vence, cob) {
  if (cob) return '<span class="chip ok">Cobrado ' + ddmm(cob) + '</span>';
  if (!vence) return '<span class="chip">Sin fecha</span>';
  const d = diasHasta(vence);
  if (d < 0) return '<span class="chip bad">Venció hace ' + -d + (d === -1 ? ' día' : ' días') + '</span>';
  if (d === 0) return '<span class="chip warn">Vence hoy</span>';
  return '<span class="chip' + (d <= 3 ? ' warn' : '') + '">Vence ' + ddmm(vence) + '</span>';
}
const chipCobro = v => v === 'Cobrado' ? '<span class="chip ok">Cobrado</span>' : v === 'Parcial' ? '<span class="chip warn">Parcial</span>' : '<span class="chip bad">Sin cobrar</span>';

function filaCobro(p, nombre, k) {
  const m = Number(p[k]) > 0;
  return '<div class="kv cob"><span>' + nombre + '</span><span class="cob-d">' + (m ? '<b class="num">' + montoCob(p, p[k]) + '</b>' + chipVence(p[k + 'Vence'], p[k + 'Cob']) : '<span class="t2">[A COMPLETAR]</span>') + '</span></div>' +
    (m && !p[k + 'Cob'] ? '<button class="btn s" data-cb="cobre" data-k="' + k + '">Cobré ' + (k === 'sena' ? 'la seña' : 'el saldo') + '</button>' : '') +
    (m && p[k + 'Cob'] && p.id && !p.pend ? '<div class="accesos">' + botonRec('cobro', p.id, k) + '</div>' : '');
}

function cardCobro(f) {
  const p = cobroVistaShow(f); if (!p) return '';
  let h = '<h2 class="sec">Cobro ' + chipCobro(p.v) + (p.pend ? ' <span class="chip warn">⏳ sin subir</span>' : '') + '</h2><div class="card">';
  if (S.cobEd === f.id) return h + formCobro(p) + '</div>';
  const hay = Number(p.sena) > 0 || Number(p.saldo) > 0;
  if (!hay) h += '<div class="t2">Sin seña ni saldo cargados.' + (p.notas ? ' Nota: ' + esc(p.notas) : '') + '</div>';
  else {
    h += filaCobro(p, 'Seña', 'sena') + filaCobro(p, 'Saldo', 'saldo');
    h += '<div class="kv"><span>Total</span><span class="num">' + montoCob(p, (Number(p.sena) || 0) + (Number(p.saldo) || 0)) + '</span></div>';
    if (p.notas) h += '<div class="t2" style="margin-top:6px">' + esc(p.notas) + '</div>';
  }
  h += '<div class="accesos"><button data-cb="editar">' + (hay ? 'Editar' : 'Cargar seña y saldo') + '</button>' + (f.conta ? '<a class="btn" href="' + esc(f.conta) + '" target="_blank" rel="noopener">Liquidación</a>' : '') + '</div></div>';
  return h;
}

function formCobro(p) {
  const op = (v, t, s) => '<option value="' + v + '"' + (s ? ' selected' : '') + '>' + t + '</option>';
  const bloque = (k, t) => '<div class="t1" style="margin-top:12px">' + t + '</div>' +
    '<label for="cb_' + k + '">Monto</label><input id="cb_' + k + '" inputmode="decimal" autocomplete="off" value="' + esc(p[k] === '' ? '' : String(p[k]).replace('.', ',')) + '" placeholder="[A COMPLETAR]">' +
    '<div class="r2i"><div><label for="cb_' + k + 'Vence">Vence</label><input id="cb_' + k + 'Vence" type="date" value="' + esc(p[k + 'Vence']) + '"></div>' +
    '<div><label for="cb_' + k + 'Cob">Cobrado el</label><input id="cb_' + k + 'Cob" type="date" value="' + esc(p[k + 'Cob']) + '"></div></div>';
  return '<label for="cb_moneda">Moneda</label><select id="cb_moneda">' + op('ARS', 'Pesos', p.moneda !== 'USD') + op('USD', 'Dólares', p.moneda === 'USD') + '</select>' +
    bloque('sena', 'Seña') + bloque('saldo', 'Saldo') +
    '<div class="accesos"><button data-cb="cerrar">Cancelar</button><button class="pri" data-cb="guardar">Guardar</button></div>';
}

/** Hoy: lo que venció o vence en 7 días, de todos los shows que la persona puede ver. */
function cardCobrosHoy() {
  const xs = [];
  ((S.datos && S.datos.fechas) || []).forEach(f => {
    const p = cobroVistaShow(f); if (!p) return;
    [['sena', 'Seña'], ['saldo', 'Saldo']].forEach(([k, t]) => { if (Number(p[k]) > 0 && !p[k + 'Cob'] && p[k + 'Vence'] && diasHasta(p[k + 'Vence']) <= 7) xs.push({ f, p, k, t, d: diasHasta(p[k + 'Vence']) }); });
  });
  if (!xs.length) return '';
  xs.sort((a, b) => a.d - b.d);
  return '<h2 class="sec">Cobros que vencen</h2><div class="card">' + xs.map(x => '<button class="fila-inv" data-show="' + esc(x.f.id) + '"><span class="ni"><span class="t1">' + esc(x.f.artista) + ' · ' + esc(x.f.venue || SIN_LUGAR) + '</span><span class="t2">' + x.t + ' ' + montoCob(x.p, x.p[x.k]) + '</span></span><span class="chips">' + chipVence(x.p[x.k + 'Vence'], '') + '</span></button>').join('') + '</div>';
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-cb]'); if (!t || !S.datos) return;
  const a = t.dataset.cb, f = S.datos.fechas.find(x => x.id === S.show); if (!f || !f.plata) return;
  const p = cobroVistaShow(f), base = {}; Object.keys(COB_VACIO).forEach(k => { base[k] = p[k]; });
  if (a === 'editar') { S.cobEd = f.id; renderQuieto(); return; }
  if (a === 'cerrar') { S.cobEd = ''; renderQuieto(); return; }
  if (a === 'cobre') {
    const k = t.dataset.k;
    await encolar({ uid: uid(), tipo: 'plata', show: f.id, base: base, cambios: { [k + 'Cob']: hoyISO() } }, f.id + ' · ' + (k === 'sena' ? 'seña' : 'saldo') + ' cobrado hoy');
    toast((k === 'sena' ? 'Seña' : 'Saldo') + ' marcado como cobrado hoy.', () => encolar({ uid: uid(), tipo: 'plata', show: f.id, base: Object.assign({}, base, { [k + 'Cob']: hoyISO() }), cambios: { [k + 'Cob']: '' } }, f.id + ' · deshacer cobro'));
    return;
  }
  if (a === 'guardar') {
    const val = id => ($('#cb_' + id).value || '').trim(), num = s => { if (/[^\d\s,.$]/.test(s.replace(/US\$|\$/g, ''))) return NaN; const x = s.replace(/[^\d,.]/g, ''); if (!x) return ''; const n = Number(x.replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : NaN; };
    const nuevo = { moneda: val('moneda'), sena: num(val('sena')), senaVence: val('senaVence'), senaCob: val('senaCob'), saldo: num(val('saldo')), saldoVence: val('saldoVence'), saldoCob: val('saldoCob') };
    if (Number.isNaN(nuevo.sena) || Number.isNaN(nuevo.saldo)) { marcarFalta([Number.isNaN(nuevo.sena) ? '#cb_sena' : '#cb_saldo'], 'Poné solo el número (ej. 150.000).'); return; }
    if (nuevo.moneda === 'ARS' && !p.moneda) nuevo.moneda = ''; // pesos por defecto: no hace falta escribirlo
    const cambios = {}; Object.keys(nuevo).forEach(k => { if (String(nuevo[k]) !== String(p[k] == null ? '' : p[k])) cambios[k] = nuevo[k]; });
    S.cobEd = '';
    if (!Object.keys(cambios).length) { renderQuieto(); return; }
    await encolar({ uid: uid(), tipo: 'plata', show: f.id, base: base, cambios: cambios }, f.id + ' · cobro (' + Object.keys(cambios).join(', ') + ')');
  }
});
