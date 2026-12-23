/** "Mis bandas" (pedido de Tano, 23/12): archivos, merch, tarifas y prensa de cada banda, en la app. SOLO Tano.
 *  - Las planillas y las carpetas viven en Drive y se buscan por nombre: "<Artista> – Merch", "<Artista> – Tarifas y acuerdos",
 *    "<Artista> – Prensa y lanzamientos" y Artistas/<Artista>. Así sirve para cualquier banda y no hay IDs en el repo (es público).
 *  - op 'mb' (lectura): {artistas, artista, archivos, merch, tarifas, prensa}. Es un pedido aparte: no pesa en la bajada de siempre.
 *  - op sync 'mb': suma filas a esas planillas (venta, cuenta del proveedor, tarifa, nota de prensa), carga lo cobrado de un show
 *    y marca el rider o la gacetilla vigente. Escribe solo columnas de carga: las fórmulas no se tocan.
 */
const MB = {
  raiz: 'Artistas', enc: 4, seg: 1800, maxArch: 40, maxSueltos: 20,
  plan: { merch: 'Merch', tarifas: 'Tarifas y acuerdos', prensa: 'Prensa y lanzamientos' },
  vigentes: ['riders', 'prensa'], sueltos: ['rider', 'input', 'backline', 'stage plot', 'gacetilla', 'prensa', 'logo', 'press', 'fotos']
};
const mbNorm_ = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const mbQ_ = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const mbLista_ = it => { const out = []; while (it.hasNext() && out.length < 300) out.push(it.next()); return out; };

function mbArtistas_() { return listaArtistas_(base_()); }

/** La planilla más nueva con ese nombre exacto, o null. */
function mbPlanilla_(art, clave) {
  const n = art + ' – ' + MB.plan[clave];
  const fs = mbLista_(DriveApp.searchFiles("title = '" + mbQ_(n) + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false and 'me' in owners"));
  return fs.sort((a, b) => b.getLastUpdated() - a.getLastUpdated())[0] || null;
}

/** Filas de una pestaña (encabezados en la fila 4) como objetos; `clave` es la columna que no puede estar vacía. */
function mbTabla_(ss, nombre, clave) {
  const sh = ss.getSheetByName(nombre); if (!sh) return [];
  const n = sh.getLastRow() - MB.enc; if (n < 1) return [];
  const enc = sh.getRange(MB.enc, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(x => x.trim()), tz = ss.getSpreadsheetTimeZone();
  return sh.getRange(MB.enc + 1, 1, n, enc.length).getValues().map((r, k) => {
    const o = { fila: MB.enc + 1 + k };
    enc.forEach((h, j) => { if (h) o[h] = r[j] instanceof Date ? Utilities.formatDate(r[j], tz, 'yyyy-MM-dd') : r[j]; });
    return o;
  }).filter(o => String(o[clave] === undefined ? '' : o[clave]).trim());
}
const mbNum_ = x => typeof x === 'number' ? x : 0;
const mbNumN_ = x => typeof x === 'number' ? x : null; // vacío = no cargado (no es 0)
const mbTxt_ = x => String(x === null || x === undefined ? '' : x).trim();

function mbMerch_(art) {
  const f = mbPlanilla_(art, 'merch'); if (!f) return null;
  const ss = SpreadsheetApp.openById(f.getId());
  const colCom = r => Object.keys(r).find(k => /^Comisión /.test(k) && !/%$|pagada$/.test(k)); // "Comisión <encargada>"
  const shows = mbTabla_(ss, 'Shows', 'Show').map(r => ({ n: mbTxt_(r.Show), id: mbTxt_(r['ID Base']), fecha: mbTxt_(r.Fecha), rem: mbNum_(r['Remeras vendidas']), otros: mbNum_(r['Otros vendidos']), reg: mbNum_(r['Regalos y robos']),
    vendido: mbNum_(r['Vendido (ARS)']), ef: mbNumN_(r.Efectivo), quien: mbTxt_(r['Quién tiene el efectivo']), tr: mbNumN_(r.Transferencias), cuenta: mbTxt_(r.Cuenta), dif: mbNum_(r.Diferencia), com: mbNum_(r[colCom(r)]), otrosPagos: mbNum_(r['Otros pagos por merch']), pagada: mbTxt_(r['Comisión pagada']), notas: mbTxt_(r.Notas) }));
  const mov = mbTabla_(ss, 'Proveedor', 'Tipo').map(r => ({ fecha: mbTxt_(r.Fecha), tipo: mbTxt_(r.Tipo), det: mbTxt_(r.Detalle), rubro: mbTxt_(r.Rubro), cant: mbNum_(r.Cantidad), costo: mbNum_(r['Costo unitario']), pago: mbNum_(r.Pago) }));
  const compras = mov.filter(m => m.tipo === 'Compra').reduce((a, m) => a + m.cant * m.costo, 0), pagos = mov.filter(m => m.tipo === 'Pago').reduce((a, m) => a + m.pago, 0);
  const salieron = mbTabla_(ss, 'Movimientos', 'Show').filter(r => mbTxt_(r.Rubro) === 'Remera').reduce((a, r) => a + mbNum_(r.Cantidad), 0);
  return { url: f.getUrl(), shows: shows, prov: { compras: compras, pagos: pagos, saldo: compras - pagos, mov: mov.slice(-40).reverse(), remCompradas: mov.filter(m => m.tipo === 'Compra' && m.rubro === 'Remera').reduce((a, m) => a + m.cant, 0), remSalieron: salieron },
    prods: mbTabla_(ss, 'Productos', 'Producto').map(r => ({ n: mbTxt_(r.Producto), rubro: mbTxt_(r.Rubro), costo: mbNumN_(r['Último costo']), precio: mbNumN_(r['Último precio']) })) };
}

function mbTarifas_(art) {
  const f = mbPlanilla_(art, 'tarifas'); if (!f) return null;
  const ss = SpreadsheetApp.openById(f.getId());
  return { url: f.getUrl(),
    lista: mbTabla_(ss, 'Tarifas', 'Persona').map(r => ({ persona: mbTxt_(r.Persona), rol: mbTxt_(r.Rol), tipo: mbTxt_(r.Tipo), monto: mbNum_(r['Monto (ARS)']), desde: mbTxt_(r.Desde), show: mbTxt_(r['Show de referencia']), estado: mbTxt_(r.Estado), notas: mbTxt_(r.Notas) })),
    acuerdos: mbTabla_(ss, 'Acuerdos', 'Con quién').map(r => ({ con: mbTxt_(r['Con quién']), tema: mbTxt_(r.Tema), txt: mbTxt_(r.Acuerdo), desde: mbTxt_(r.Desde), escrito: mbTxt_(r['¿Por escrito?']), estado: mbTxt_(r.Estado), url: mbTxt_(r.Link), notas: mbTxt_(r.Notas) })) };
}

function mbPrensa_(art) {
  const f = mbPlanilla_(art, 'prensa'); if (!f) return null;
  const ss = SpreadsheetApp.openById(f.getId());
  return { url: f.getUrl(),
    lista: mbTabla_(ss, 'Prensa', 'Medio').map(r => ({ fecha: mbTxt_(r.Fecha), medio: mbTxt_(r.Medio), tipo: mbTxt_(r.Tipo), contacto: mbTxt_(r.Contacto), tema: mbTxt_(r.Tema), estado: mbTxt_(r.Estado), url: mbTxt_(r.Link), notas: mbTxt_(r.Notas) })).reverse(),
    lanz: mbTabla_(ss, 'Lanzamientos', 'Título').map(r => ({ t: mbTxt_(r.Título), formato: mbTxt_(r.Formato), fecha: mbTxt_(r.Fecha), estado: mbTxt_(r.Estado), sello: mbTxt_(r['Sello o distribuidora']), contacto: mbTxt_(r.Contacto), url: mbTxt_(r.Link), notas: mbTxt_(r.Notas),
      pasos: ['Master', 'Arte', 'Video', 'Gacetilla', 'Registro SADAIC'].map(p => ({ p: p, v: mbTxt_(r[p]) })) })),
    graf: mbTabla_(ss, 'Gráfica por show', 'Show').map(r => ({ id: mbTxt_(r.ID), n: mbTxt_(r.Show), fecha: mbTxt_(r.Fecha), hasta: mbTxt_(r['Anunciar hasta']), dis: mbTxt_(r['Diseñador']), estado: mbTxt_(r['Estado del anuncio']), url: mbTxt_(r.Carpeta), notas: mbTxt_(r.Notas),
      piezas: ['Post', 'Historia', '1920x720', '640x640'].map(p => ({ p: p, v: mbTxt_(r[p]) })) })),
    cont: mbTabla_(ss, 'Contactos', 'Empresa').map(r => ({ n: mbTxt_(r.Nombre), emp: mbTxt_(r.Empresa), rol: mbTxt_(r.Rol), mail: mbTxt_(r.Mail), notas: mbTxt_(r.Notas) })) };
}

const mbArchivo_ = f => ({ id: f.getId(), n: f.getName(), u: f.getUrl(), t: f.getMimeType(), f: Utilities.formatDate(f.getLastUpdated(), APP.tz, 'yyyy-MM-dd') });
/** Carpeta Artistas/<Artista> de Tano. Nunca una compartida por otra persona con el mismo nombre. */
function mbCarpeta_(art) {
  const raices = mbLista_(DriveApp.searchFolders("title = '" + MB.raiz + "' and trashed = false and 'me' in owners"));
  for (const r of raices) { const c = mbLista_(r.getFolders()).find(x => mbNorm_(x.getName()) === mbNorm_(art)); if (c) return c; }
  return null;
}
/** Palabras del nombre para buscar lo que está suelto o compartido ("Cata Ammaturo" también es Catalina Ammaturo). */
const mbPalabras_ = art => { const p = art.split(/\s+/).filter(w => w.length >= 4); return p.length ? p : [art]; };

function mbArchivos_(art) {
  const c = mbCarpeta_(art), vistos = {}, out = { url: c ? c.getUrl() : '', carpetas: [], sueltos: [], compartidas: [] };
  if (c) mbLista_(c.getFolders()).sort((a, b) => a.getName().localeCompare(b.getName(), 'es')).forEach(s => {
    const nombre = s.getName(), fs = mbLista_(s.getFiles()).map(mbArchivo_).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : a.n.localeCompare(b.n, 'es')));
    fs.forEach(f => { vistos[f.id] = 1; });
    const puede = MB.vigentes.indexOf(mbNorm_(nombre)) >= 0;
    out.carpetas.push({ id: s.getId(), n: nombre, u: s.getUrl(), subs: mbLista_(s.getFolders()).map(x => ({ n: x.getName(), u: x.getUrl() })), total: fs.length, files: fs.slice(0, MB.maxArch), puede: puede, vig: puede ? propsP_().getProperty('mbvig_' + s.getId()) || '' : '' });
  });
  const pal = '(' + mbPalabras_(art).map(w => "title contains '" + mbQ_(w) + "'").join(' or ') + ')';
  try {
    out.sueltos = mbLista_(DriveApp.searchFiles(pal + ' and (' + MB.sueltos.map(w => "title contains '" + w + "'").join(' or ') + ") and trashed = false and mimeType != 'application/vnd.google-apps.spreadsheet'"))
      .filter(f => !vistos[f.getId()]).map(mbArchivo_).sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, MB.maxSueltos);
  } catch (e) { console.error('mb sueltos: ' + e); }
  try {
    out.compartidas = mbLista_(DriveApp.searchFolders(pal + ' and sharedWithMe = true and trashed = false')).map(x => { let d = ''; try { d = x.getOwner().getEmail(); } catch (e) {} return { n: x.getName(), u: x.getUrl(), de: d, f: Utilities.formatDate(x.getDateCreated(), APP.tz, 'yyyy-MM-dd') }; })
      .sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, MB.maxSueltos);
  } catch (e) { console.error('mb compartidas: ' + e); }
  return out;
}

const mbClave_ = (art, p) => 'mb_' + p + '_' + mbNorm_(art).replace(/[^a-z0-9]/g, '');
/** op 'mb': {artista, actualizar}. Cada parte por separado: si una falla, las otras se ven igual. */
function mbApp_(yo, req) {
  if (!yo.esTano) return { ok: false, msg: 'Mis bandas es solo para Tano' };
  const arts = mbArtistas_(), art = arts.find(a => mbNorm_(a) === mbNorm_(req.artista)); if (!art) return { ok: false, msg: 'No encuentro esa banda en Listas', artistas: arts };
  const r = { ok: true, artistas: arts, artista: art, errores: [], ts: Utilities.formatDate(new Date(), APP.tz, 'dd/MM HH:mm') };
  [['archivos', mbArchivos_], ['merch', mbMerch_], ['tarifas', mbTarifas_], ['prensa', mbPrensa_]].forEach(([p, fn]) => {
    const k = mbClave_(art, p);
    try { if (req.actualizar) CacheService.getScriptCache().remove(k); r[p] = p === 'archivos' ? cacheJson_(k, () => fn(art), MB.seg) : fn(art); } // las planillas se leen siempre: Tano también las edita a mano
    catch (e) { console.error('mb ' + p + ': ' + e); r[p] = null; r.errores.push(p); }
  });
  return r;
}

/* ---------- Cambios desde la app ---------- */
/** Escribe en la primera fila libre (columna `clave` vacía) solo las columnas dadas. */
function mbSumar_(ss, hoja, clave, datos) {
  const sh = ss.getSheetByName(hoja); if (!sh) throw new Error('A la planilla le falta la pestaña ' + hoja);
  const enc = sh.getRange(MB.enc, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(x => x.trim()), c = enc.indexOf(clave) + 1;
  Object.keys(datos).forEach(h => { if (enc.indexOf(h) < 0) throw new Error('A ' + hoja + ' le falta la columna ' + h); });
  const n = Math.max(sh.getLastRow() - MB.enc, 0), v = n ? sh.getRange(MB.enc + 1, c, n, 1).getDisplayValues() : [];
  let ult = v.length; while (ult > 0 && !v[ult - 1][0].trim()) ult--; // después de la última cargada: un hueco en el medio no se rellena
  const fila = MB.enc + 1 + ult; if (fila > sh.getMaxRows()) sh.insertRowAfter(sh.getMaxRows());
  Object.keys(datos).forEach(h => { const x = datos[h]; if (x === '' || x === null || x === undefined) return; sh.getRange(fila, enc.indexOf(h) + 1).setValue(textoCelda_(x)); });
  return fila;
}
const mbFecha_ = s => { if (!s) return ''; const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s)); if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) throw new Error('Revisá la fecha.'); return new Date(+m[1], +m[2] - 1, +m[3]); };
const mbMonto_ = (x, que, vacio) => { if ((x === '' || x === null || x === undefined) && vacio) return ''; const n = Number(x); if (!isFinite(n) || n < 0 || n > 1e11 || (n === 0 && !vacio)) throw new Error('Revisá ' + que + '.'); return n; };
const mbCorto_ = (x, n) => mbTxt_(x).slice(0, n || 120);

/** op sync 'mb': {artista, que: venta | cobro | proveedor | tarifa | prensa | vigente, v: {...}} */
function opMb_(yo, op) {
  if (!yo.esTano) return { estado: 'error', msg: 'Mis bandas es solo para Tano' };
  const art = mbArtistas_().find(a => mbNorm_(a) === mbNorm_(op.artista)), v = op.v || {}; if (!art) return { estado: 'error', msg: 'No encuentro esa banda en Listas' };
  const abrir = clave => { const f = mbPlanilla_(art, clave); if (!f) throw new Error('No encuentro la planilla "' + art + ' – ' + MB.plan[clave] + '" en tu Drive'); return SpreadsheetApp.openById(f.getId()); };
  if (op.que === 'vigente') {
    const c = mbCarpeta_(art), s = c && mbLista_(c.getFolders()).find(x => x.getId() === String(v.carpeta)); if (!s || MB.vigentes.indexOf(mbNorm_(s.getName())) < 0) return { estado: 'error', msg: 'No encuentro esa carpeta' };
    const f = v.archivo ? mbLista_(s.getFiles()).find(x => x.getId() === String(v.archivo)) : null; if (v.archivo && !f) return { estado: 'error', msg: 'Ese archivo ya no está en la carpeta' };
    if (f) propsP_().setProperty('mbvig_' + s.getId(), f.getId()); else propsP_().deleteProperty('mbvig_' + s.getId());
    CacheService.getScriptCache().remove(mbClave_(art, 'archivos'));
    return { estado: 'ok', resumen: art + ' · ' + s.getName() + ': vigente ' + (f ? f.getName() : 'ninguno') };
  }
  if (op.que === 'venta') {
    const tipo = ['Venta', 'Regalo', 'Robo'].indexOf(v.tipo) >= 0 ? v.tipo : 'Venta', show = mbCorto_(v.show, 60), prod = mbCorto_(v.producto, 60), cant = mbMonto_(v.cantidad, 'la cantidad'), total = tipo === 'Venta' ? mbMonto_(v.total, 'el total cobrado') : '';
    if (!show) return { estado: 'error', msg: 'Elegí el show' }; if (cant !== Math.floor(cant)) return { estado: 'error', msg: 'La cantidad es un número entero' };
    const ss = abrir('merch'); if (!mbTabla_(ss, 'Productos', 'Producto').some(p => mbNorm_(p.Producto) === mbNorm_(prod))) return { estado: 'error', msg: 'Ese producto no está en la pestaña Productos' };
    if (!mbTabla_(ss, 'Shows', 'Show').some(x => mbNorm_(x.Show) === mbNorm_(show))) mbSumar_(ss, 'Shows', 'Show', { Show: show, 'ID Base': mbCorto_(v.id, 10), Fecha: mbFecha_(v.fecha) });
    mbSumar_(ss, 'Movimientos', 'Show', { Show: show, Tipo: tipo, Producto: prod, Talle: mbCorto_(v.talle, 10), Color: mbCorto_(v.color, 30), Cantidad: cant, 'Total cobrado': total, Moneda: total === '' ? '' : ['ARS', 'UYU', 'USD'].indexOf(v.moneda) >= 0 ? v.moneda : 'ARS', Notas: mbCorto_(v.notas, 200) });
    return { estado: 'ok', resumen: art + ' · merch ' + show + ': ' + tipo.toLowerCase() + ' ' + cant + ' ' + prod };
  }
  if (op.que === 'cobro') {
    const ss = abrir('merch'), sh = ss.getSheetByName('Shows'), x = mbTabla_(ss, 'Shows', 'Show').find(y => mbNorm_(y.Show) === mbNorm_(v.show)); if (!x) return { estado: 'error', msg: 'No encuentro ese show en la planilla de merch' };
    const enc = sh.getRange(MB.enc, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(y => y.trim()), base = op.base || {}, cols = { ef: 'Efectivo', quien: 'Quién tiene el efectivo', tr: 'Transferencias', cuenta: 'Cuenta', pagada: 'Comisión pagada' };
    const cambios = Object.keys(cols).filter(k => k in v && String(v[k]) !== String(base[k] === undefined || base[k] === null ? '' : base[k]));
    const pisa = cambios.find(k => String(x[cols[k]] === undefined ? '' : x[cols[k]]) !== String(base[k] === undefined || base[k] === null ? '' : base[k])); // alguien lo tocó en la planilla
    if (pisa) return { estado: 'error', msg: cols[pisa] + ' cambió en la planilla mientras tanto (ahora dice ' + (x[cols[pisa]] === '' ? 'vacío' : x[cols[pisa]]) + '). Actualizá y volvé a cargarlo.' };
    const val = {}; cambios.forEach(k => { val[k] = k === 'ef' || k === 'tr' ? mbMonto_(v[k], cols[k], true) : k === 'pagada' ? (v[k] === 'Sí' ? 'Sí' : v[k] === 'No' ? 'No' : '') : mbCorto_(v[k], 60); });
    cambios.forEach(k => sh.getRange(x.fila, enc.indexOf(cols[k]) + 1).setValue(textoCelda_(val[k])));
    return { estado: 'ok', resumen: art + ' · merch ' + x.Show + ': ' + (cambios.map(k => cols[k]).join(', ') || 'sin cambios') }; // sin montos: el Historial lo ve el equipo
  }
  if (op.que === 'proveedor') {
    const compra = v.tipo === 'Compra', det = mbCorto_(v.det, 120); if (!det) return { estado: 'error', msg: 'Poné el detalle' };
    const d = { Fecha: mbFecha_(v.fecha), Tipo: compra ? 'Compra' : 'Pago', Detalle: det };
    if (compra) { d.Rubro = ['Remera', 'Gorra', 'Buzo', 'Sticker', 'Púa'].indexOf(v.rubro) >= 0 ? v.rubro : 'Remera'; d.Cantidad = mbMonto_(v.cantidad, 'la cantidad'); d['Costo unitario'] = mbMonto_(v.costo, 'el costo'); } else d.Pago = mbMonto_(v.pago, 'el pago');
    mbSumar_(abrir('merch'), 'Proveedor', 'Tipo', d);
    return { estado: 'ok', resumen: art + ' · proveedor de merch: ' + d.Tipo.toLowerCase() + ' ' + det };
  }
  if (op.que === 'tarifa') {
    const p = mbCorto_(v.persona, 60), rol = mbCorto_(v.rol, 60); if (!p || !rol) return { estado: 'error', msg: 'Poné la persona y el rol' };
    if (!v.desde) return { estado: 'error', msg: 'Poné desde cuándo corre' };
    mbSumar_(abrir('tarifas'), 'Tarifas', 'Persona', { Persona: p, Rol: rol, Tipo: mbCorto_(v.tipo, 30) || 'Show', 'Monto (ARS)': mbMonto_(v.monto, 'el monto'), Desde: mbFecha_(v.desde), 'Show de referencia': mbCorto_(v.show, 60), Notas: mbCorto_(v.notas, 200) });
    return { estado: 'ok', resumen: art + ' · tarifa nueva de ' + p + ' (' + rol + ')' }; // el monto no va al Historial: lo ve el equipo
  }
  if (op.que === 'prensa') {
    const m = mbCorto_(v.medio, 80), u = mbTxt_(v.url); if (!m) return { estado: 'error', msg: 'Poné el medio' };
    if (u && (!/^https?:\/\/\S+$/i.test(u) || u.length > 1500)) return { estado: 'error', msg: 'El link no es válido' };
    mbSumar_(abrir('prensa'), 'Prensa', 'Medio', { Fecha: mbFecha_(v.fecha), Medio: m, Tipo: mbCorto_(v.tipo, 40), Contacto: mbCorto_(v.contacto, 120), Tema: mbCorto_(v.tema, 160), Estado: mbCorto_(v.estado, 30), Responsable: yo.nombre, Link: u, Notas: mbCorto_(v.notas, 300) });
    return { estado: 'ok', resumen: art + ' · prensa: ' + m };
  }
  return { estado: 'error', msg: 'Cambio desconocido' };
}
