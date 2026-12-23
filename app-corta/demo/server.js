/* Demo local de la app con DATOS INVENTADOS. No toca la Base: cambia la dirección de la API por una falsa en memoria.
 * Uso: node app-corta/demo/server.js  →  http://localhost:4173/#k=demodemodemodemodemodemo
 * Esta carpeta no se publica (wrangler solo sube public/). */
const http = require('http'), fs = require('fs'), path = require('path');
const PUB = path.join(__dirname, '..', 'public'), PORT = Number(process.env.PORT) || 4173;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/** Pago a todos de la demo (como PagoTodos.js): staff que fue + Tano. */
const pagosDemo = {};
function demoPT(id) { return pagosDemo[id] = pagosDemo[id] || { estado: 'Pendiente', personas: ['Fran Inventado', 'Juana Prueba', 'Beto Ejemplo', 'Persona Demo'].map((n, i) => ({ nombre: n, rol: ['Productor de campo', 'Sonidista', 'Monitorista', 'Corta'][i], pagado: false, quien: '' })) }; }
const PUESTOS = ['Productor de campo', 'Sonidista', 'Monitorista', 'Luces', 'Stage', 'Fotógrafo'];
const REQ = ['Rider', 'Backline', 'Flyer/logos enviados', 'Sonidista', 'Monitorista', 'Luces', 'Stage', 'Fotógrafo', 'Seguros', 'Invitados', 'Pasajes', 'Comidas'];
const dir = [['Juana Prueba', 'Sonidista', '11 5555-0101'], ['Beto Ejemplo', 'Monitorista', '11 5555-0102'], ['Caro Demo', 'Luces', '11 5555-0103'], ['Dani Ficticio', 'Stage', '11 5555-0104'], ['Eli Muestra', 'Fotógrafo', '11 5555-0105'], ['Fran Inventado', 'Productor de campo', '11 5555-0106']];
const tel = n => (dir.find(x => x[0] === n) || [])[2] || '';
const seg = n => ({ seguro: n === 'Juana Prueba' ? 'Póliza OK' : n === 'Caro Demo' ? 'Pedido' : 'Pendiente', sinDatos: !!n && (n === 'Beto Ejemplo' || !tel(n)) });
const st = o => PUESTOS.map(p => { const x = o[p]; return x === 'No va' ? { puesto: p, nombre: '', conf: 'No va', tel: '' } : { puesto: p, nombre: x ? x[0] : '', conf: x ? x[1] : 'Pendiente', tel: x ? tel(x[0]) : '', ...seg(x && x[0]) }; });
const HOJA = 'HOJA DE RUTA (ejemplo)\n\nCitación equipo: 13:00\nArmado: 14:00\nPrueba de sonido: 17:30\nPuertas: 20:00\nShow: 21:30\nDesarme: 23:30\n\nHotel: Hotel Ejemplo, Av. Siempreviva 123\nIngreso de carga por calle lateral.';
let n = 100;
function show(en, artista, venue, ciudad, o) {
  const staff = st(o.staff || {}), falta = o.falta || [];
  const reqs = REQ.map(r => {
    if (PUESTOS.includes(r)) { const x = staff.find(y => y.puesto === r); return { r, v: x.conf === 'No va' ? 'N/A' : x.nombre && x.conf === 'Sí' ? 'Sí' : 'No', d: x.nombre }; }
    return { r, v: falta.includes(r) ? 'No' : 'Sí', d: '' };
  });
  const faltan = reqs.filter(r => r.v === 'No');
  return { id: 'S' + (++n), gira: o.gira || '', fecha: en === null ? '' : dia(en), fechaTxt: '', artista, venue, ciudad, formato: o.formato || 'Banda completa', estado: o.estado || 'Confirmado',
    resp: o.resp || ['Persona Demo'], falta: faltan.map(r => r.r).join(', '), pct: Math.round(100 * (REQ.length - faltan.length) / REQ.length) + '%', notas: o.notas || '', reqs,
    hdr: 'https://example.com/hoja', hdrId: 'h1', staffUrl: 'https://example.com/staff', staff,
    clave: o.clave || '', pago: 'Pendiente',
    tipo: o.gira ? 'Gira' : 'Management', cat: o.cat || artista, arreglo: 'Ejemplo', conta: '' };
}
const F = 'Fran Inventado', J = 'Juana Prueba', B = 'Beto Ejemplo', C = 'Caro Demo', D = 'Dani Ficticio', E = 'Eli Muestra';
const fechas = [
  show(1, 'Los Ejemplos', 'Teatro Demo', 'CABA', { staff: { 'Productor de campo': [F, 'Sí'], Sonidista: [J, 'Sí'], Monitorista: [B, 'Pendiente'], Luces: [C, 'Sí'], Stage: [D, 'Sí'], 'Fotógrafo': 'No va' }, falta: ['Invitados'], notas: 'Carga por el portón lateral hasta las 15.\nLa sala presta el backline de batería.' }),
  show(6, 'Luna Ficticia', 'Club Muestra', 'La Plata', { staff: { Sonidista: [J, 'Pendiente'], Luces: [C, 'Sí'] }, falta: ['Seguros', 'Backline'], resp: [] }),
  show(6, 'Fiesta Inventada', 'Galpón Prueba', 'CABA', { cat: 'Corta Producciones', staff: { 'Productor de campo': [F, 'Sí'], Sonidista: [J, 'Sí'], Monitorista: 'No va', Luces: [C, 'No'], Stage: [D, 'Sí'], 'Fotógrafo': [E, 'Sí'] } }),
  show(19, 'Los Ejemplos', 'Anfiteatro Uno', 'Rosario', { gira: 'G1', staff: { Sonidista: [J, 'Sí'], Monitorista: [B, 'Sí'], Luces: [C, 'Sí'], Stage: [D, 'Sí'], 'Fotógrafo': 'No va' }, falta: ['Seguros'] }),
  show(20, 'Los Ejemplos', 'Sala Dos', 'Córdoba', { gira: 'G1', staff: { Sonidista: [J, 'Sí'], Monitorista: [B, 'Pendiente'] }, falta: ['Seguros', 'Rider'] }),
  show(22, 'Los Ejemplos', 'Patio Tres', 'Mendoza', { gira: 'G1', staff: { Sonidista: [J, 'Pendiente'] }, falta: ['Seguros', 'Rider', 'Flyer/logos enviados'], estado: 'A confirmar' }),
  show(50, 'Luna Ficticia', 'Festival Cuatro', 'Mar del Plata', { falta: ['Rider', 'Backline', 'Flyer/logos enviados', 'Seguros', 'Invitados'], estado: 'A confirmar', clave: 'Ines Ejemplo (Festival Cuatro) · ines@example.com', notas: 'Cargado por Persona Demo.' }),
  show(null, 'Luna Ficticia', '', 'Salta', { falta: REQ, estado: 'A confirmar' })
];
const datos = { yo: { nombre: 'Persona Demo', esTano: true }, fechas, giras: { G1: { gid: 'G1', nombre: 'Gira de Ejemplo', artista: 'Los Ejemplos', fechas: '', hdr: '', resp: 'Persona Demo' } }, hojas: { h1: HOJA },
  staffDir: dir.map(x => ({ n: x[0], rol: x[1], tel: x[2] })), puestos: PUESTOS, conf: ['Pendiente', 'Sí', 'No', 'No va'],
  gastos: [{ art: 'Los Ejemplos', rm: 'Persona Demo', opciones: fechas.filter(f => f.artista === 'Los Ejemplos').map(f => f.id + ' · ' + f.venue), lista: [{ show: 'S101 · Teatro Demo', concepto: 'Peajes', monto: '$ 12.000', pagado: 'Persona Demo', fecha: '1/12/2026', foto: '' }] }], adj: {}, alim: { 'juana prueba': { r: 'Vegetariano', d: '' } },
  fin: { giras: { G0: { nombre: 'Gira Pasada de Ejemplo', fin: dia(-18) } }, shows: [
    { id: 'S090', fecha: dia(-4), artista: 'Los Ejemplos', venue: 'Club Viejo', ciudad: 'CABA', tipo: 'Management', cat: 'Los Ejemplos', cobro: 'Sin cobrar', notas: '', pago: 'Pendiente', conta: 'https://example.com/liq' },
    { id: 'S089', fecha: dia(-11), artista: 'Fiesta Inventada', venue: 'Galpón Pasado', ciudad: 'CABA', tipo: 'Producción', cat: 'Corta Producciones', cobro: 'Parcial', notas: 'Cobramos la seña; falta el saldo de la ticketera.', pago: 'Pendiente', conta: 'https://example.com/liq' },
    { id: 'S085', gira: 'G0', fecha: dia(-20), artista: 'Luna Ficticia', venue: 'Teatro del Sur', ciudad: 'Bahía Blanca', tipo: 'Gira', cat: 'Luna Ficticia', cobro: 'Cobrado', notas: '', pago: 'Pagado', conta: '' },
    { id: 'S084', gira: 'G0', fecha: dia(-21), artista: 'Luna Ficticia', venue: 'Sala Costa', ciudad: 'Mar del Plata', tipo: 'Gira', cat: 'Luna Ficticia', cobro: 'Sin cobrar', notas: '', pago: 'Pendiente', conta: '' }] } };
datos.equipo = ['Persona Demo', 'Otra Persona'];
// Seña y saldo (en la Base: Plata.js). Montos inventados.
{ const d = n => { const x = new Date(Date.now() + n * 86400000); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const f = fechas.find(x => x.id === 'S101'); if (f) f.plata = { sena: 150000, senaVence: d(-2), senaCob: '', saldo: 350000, saldoVence: d(5), saldoCob: '', moneda: '', v: 'Sin cobrar', notas: '' }; }
// Invitados y prensa (en la Base: Invitados.js). Nombres inventados.
datos.invitados = { S101: [
  { id: 'I-demo0001', show: 'S101', lista: 'Invitados', nombre: 'Lucía Inventada', acomp: 1, de: 'Banda', medio: '', estado: 'Confirmado', notas: '', quien: 'Persona Demo', rev: 1 },
  { id: 'I-demo0002', show: 'S101', lista: 'Invitados', nombre: 'Diego Ficticio', acomp: 0, de: 'Venue', medio: '', estado: 'Pendiente', notas: '', quien: 'Persona Demo', rev: 1 },
  { id: 'I-demo0003', show: 'S101', lista: 'Prensa', nombre: 'Carla Ejemplo', acomp: 1, de: '', medio: 'Radio Inventada', estado: 'Confirmado', notas: 'Fotos en las 3 primeras', quien: 'Persona Demo', rev: 1 }
] };
datos.posteos = [
  { id: 'P01', fecha: dia(0), hora: '19:00', cuenta: 'Los Ejemplos', formato: 'Carrusel', copy: 'MAÑANA 🔥 Teatro Demo, CABA.\nÚltimas entradas en la bio.\n#LosEjemplos', colab: '@teatrodemo, @cortaproducciones', resp: 'Persona Demo', estado: 'Programado', show: 'S101', imgs: [], material: '', link: '', notas: '', quien: 'Persona Demo', rev: 1, mini: '' },
  { id: 'P02', fecha: dia(3), hora: '12:30', cuenta: 'Corta Producciones', formato: 'Post', copy: 'Fiesta Inventada vuelve al Galpón Prueba. Anticipadas ya a la venta.', colab: '@fiestainventada', resp: 'Otra Persona', estado: 'Programado', show: 'S103', imgs: [], material: '', link: '', notas: '', quien: 'Otra Persona', rev: 1, mini: '' }];
const CONTA = { ts: '19/12 07:00', url: 'https://example.com/resumen', filas: [
  { fecha: dia(-4), id: 'S090', artista: 'Los Ejemplos', evento: 'Club Viejo', tipo: 'Management', total: 450000, corta: 67500, pago: 'Pendiente', url: 'https://example.com/liq', cobro: 'Sin cobrar', notas: '' },
  { fecha: dia(-11), id: 'S089', artista: 'Fiesta Inventada', evento: 'Galpón Pasado', tipo: 'Producción', respNom: 'Otra Persona', segNom: '', resp: 1610000, seg: 0, tuyo: 0, total: 2300000, corta: 690000, pago: 'Pendiente', url: 'https://example.com/liq', cobro: 'Parcial', notas: '' },
  { fecha: dia(-20), id: 'S085', artista: 'Luna Ficticia', evento: 'Teatro del Sur', tipo: 'Management', total: 800000, corta: 120000, pago: 'Pagado', url: '', cobro: 'Cobrado', notas: '' },
  { fecha: dia(-21), id: 'S084', artista: 'Luna Ficticia', evento: 'Sala Costa', tipo: 'Management', total: 600000, corta: 90000, pago: 'Pendiente', url: '', cobro: 'Sin cobrar', notas: '' }] };
/* HojaRuta.js de verdad, con una planilla en memoria. Con k=otra… entra otra persona; con k=ajena… una sin shows asignados. */
const nuevaHoja = () => { const filas = []; return { getLastRow: () => filas.length, getMaxRows: () => 1000, setFrozenRows() {}, hideSheet() {}, getRange: (f, c, n) => { const r = { setValues: v => { v.forEach((x, i) => { filas[f - 1 + i] = x; }); return r; }, getValues: () => filas.slice(f - 1, f - 1 + n), setNumberFormat: () => r, setFontWeight: () => r, setBackground: () => r, setFontColor: () => r }; return r; } }; };
const hojas = {}, ssFalsa = { getSheetByName: n => hojas[n] || null, insertSheet: n => hojas[n] = nuevaHoja() };
const LARGO = { 'Flyer/logos enviados': 'Logos / gráfica', Seguros: 'Seguros AP' }, ENC = ['ID', 'Gira', 'Contacto clave', 'Evento / Venue', 'Ciudad', 'Artista', 'Última modificación'].concat(REQ.flatMap(r => [LARGO[r] || r, 'Detalle ' + r]));
/** El show de la demo leído y escrito como si fuera una fila de la Base. */
const filaFalsa = f => ({ getRange: (fila, c) => {
  const nm = ENC[c - 1], q = f.reqs.find(r => (LARGO[r.r] || r.r) === nm), det = f.reqs.find(r => 'Detalle ' + r.r === nm);
  const r = { getDisplayValue: () => q ? q.v : det ? det.d : { ID: f.id, Gira: f.gira, 'Contacto clave': f.clave, 'Evento / Venue': f.venue, Ciudad: f.ciudad, Artista: f.artista }[nm] || '', getDisplayValues: () => [ENC.map(() => '')], setNumberFormat: () => r, setValue: v => { if (q) q.v = v; else if (det) det.d = v; } };
  return r;
} });
const HR = require('vm').createContext({ console, CFG: { filaEncabezados: 1 }, numId_: id => +String(id).replace(/\D/g, ''), encab_: sh => sh.enc, GIRA: { colGira: 'Gira', hoja: 'Giras', hojaTerm: 'x', req: ['Comidas', 'Pasajes'] }, REQUISITOS: REQ.map(r => LARGO[r] || r), ETIQ_REQ: { 'Logos / gráfica': 'Flyer/logos enviados', 'Seguros AP': 'Seguros' }, STF: { req: { Sonidista: 'Sonidista', Monitorista: 'Monitorista', Luces: 'Luces', Stage: 'Stage', 'Fotógrafo': 'Fotógrafo' } }, nombreDetalle_: r => 'Detalle ' + ({ 'Logos / gráfica': 'Flyer/logos enviados', 'Seguros AP': 'Seguros' }[r] || r), tanoP_: () => ({ nombre: 'Persona Demo' }), asignados_: () => ['persona demo', 'otra persona'], base_: () => ssFalsa, SpreadsheetApp: { flush() {} },
  showApp_: (ss, id, yo) => { const f = fechas.find(x => x.id === id); return f ? { puede: !yo.ajena, enc: ENC, fila: 1, sh: filaFalsa(f) } : null; },
  datosHoja_: (ss, h) => h === 'Giras' ? { vals: fechas.filter(f => f.gira), urls: [] } : null, giraFila_: (d, i) => d.vals[i].gira, asignados_: () => ['persona demo', 'otra persona'], idFila_: (d, i) => d.vals[i].id });
['HojaRuta.js', 'Pendientes.js', 'Lugares.js', 'Contactos.js'].forEach(a => require('vm').runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'base-operativa', a), 'utf8'), HR));
fechas.forEach(f => { f.lug = HR.claveLugar_(f.venue, f.ciudad); f.equipo = [...new Set(f.resp.concat('Persona Demo', 'Otra Persona'))]; });
const OPS = { hoja: 'opHoja_', pendiente: 'opPendiente_', lugar: 'opLugar_', contacto: 'opContacto_' };
/* Pestaña Contactos en memoria, leída y escrita por Contactos.js de verdad. */
const CENC = ['ID', 'Show', 'Rol', 'Nombre', 'Empresa', 'Teléfono', 'Mail', 'Notas', 'Clave'], cg = [CENC];
hojas.Contactos = { enc: CENC, getLastRow: () => cg.length, getMaxRows: () => 1000, getRange: (a, c, n = 1, m = 1) => { const z = { getDisplayValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => String((cg[a - 1 + i] || [])[c - 1 + j] || ''))), getFormula: () => '', copyTo() {}, setNumberFormat: () => z, setValue: v => { (cg[a - 1] = cg[a - 1] || [])[c - 1] = v; return z; } }; return z; } };
fechas.forEach((f, i) => { if (f.clave || !f.venue) return; cg.push([f.id, '', 'Venue / Programación', 'Gabi Contacto', f.venue, '+54 9 11 5555-0199', 'gabi@example.com', 'Atiende después de las 14.', 'Cdemo' + i + 'a'], [f.id, '', 'Técnica', 'Hugo Sala', '', '[A COMPLETAR]', '', '', 'Cdemo' + i + 'b']); });
const contactosDe = f => { const m = HR.porId_(HR.datosContactos_(ssFalsa)); return (m[f.id] || []).concat(m[f.gira] || []).map(c => ({ id: c.ID, k: c.Clave, rol: c.Rol, nombre: c.Nombre, empresa: c.Empresa, tel: c['Teléfono'], mail: c.Mail, notas: c.Notas })); };
const quien = k => /^banda/.test(k) ? { nombre: 'Integrante Demo', banda: 'Los Ejemplos' } : /^otra/.test(k) ? { nombre: 'Otra Persona' } : /^ajena/.test(k) ? { nombre: 'Persona Ajena', ajena: true } : { nombre: 'Persona Demo', esTano: true };
const fl = (h, q, dur, dir) => ({ h, q, dur: dur || '', dir: dir || '' });
const semilla = (clave, parte, d) => HR.opHoja_(quien(''), { uid: 'semilla' + clave + parte, clave, parte, base: '', datos: d });
semilla('S101', 'S101', { fecha: dia(1), titulo: 'Teatro Demo', ciudad: 'CABA', encHora: '13:00', encLugar: 'Sala de ensayo, Av. Siempreviva 123', bloques: [{ titulo: 'Teatro Demo', filas: [fl('14:00', 'Equipo técnico: llegada al venue y armado'), fl('16:30', 'Llegada de músicos. Prueba de sonido', '1 h 30'), fl('20:00', 'Puertas'), fl('21:00', 'Show Los Ejemplos', '1 h 30'), fl('Al cierre', 'Desarme y liberación de camarín')] }] });
semilla('G1', 'S104', { fecha: dia(19), titulo: 'Anfiteatro Uno', ciudad: 'Rosario', encHora: '07:00', encLugar: 'Terminal de Ómnibus de Retiro, Buenos Aires', dir: 'Av. Ejemplo 1000, Rosario', acceso: 'Carga por calle lateral, portón 2.', hotel: { nombre: 'Hotel Ejemplo', dir: 'Calle Falsa 123, Rosario', tel: '+54 9 11 5555-0177', notas: '3 dobles y 2 singles. Desayuno incluido.' }, traslados: 'coordinados por producción local.', bloques: [
  { titulo: 'Viaje y hotel', filas: [fl('08:00', 'Salida en micro. Plataformas 1 a 14.'), fl('12:25', 'Llegada. Traslado al hotel.', '', 'Terminal de Ómnibus, Rosario'), fl('12:45', 'Check-in', '', 'Hotel Ejemplo, Rosario'), fl('13:00', 'Almuerzo en el hotel')] },
  { titulo: 'Anfiteatro Uno', filas: [fl('16:00', 'Equipo técnico: llegada y armado'), fl('16:30', 'Prueba de sonido', '1 h 30'), Object.assign(fl('18:00', 'Vuelta al hotel'), { fin: '19:30' }), fl('20:00', 'Puertas'), fl('21:00', 'Show Los Ejemplos', '1 h 30'), fl('23:00', 'Cena en el venue')] }] });
semilla('G1', 'vuelta', { fecha: dia(23), titulo: 'Vuelta a Buenos Aires', ciudad: 'Mendoza → Retiro', encHora: '02:15', encLugar: 'Lobby del Hotel Muestra, Mendoza', bloques: [{ titulo: 'Salidas', filas: [fl('03:30', 'Grupo A: músicos. Plataformas 6 a 15.'), fl('04:00', 'Grupo B: equipo técnico. Plataforma a definir.')] }] });
semilla('G1', 'general', { checklist: [{ t: 'guitarra de backup', imp: true }, { t: '2 pedaleras, bajo, redoblante, platos y pedal' }], viajan: 'Músicos: cinco personas.\nStaff: Juana (sonido), Dani (stage).', contactos: [{ rol: 'Producción local · Rosario', nombre: 'Gabi Contacto', tel: '+54 9 11 5555-0199' }], notas: 'Chequear plataforma y punto de bajada con los pasajes.' });
const demoYo = { nombre: 'Persona Demo', esTano: true };
HR.opLugar_(demoYo, { uid: 'lugar1', show: 'S105', clave: 'salados|cordoba', base: '', datos: { dir: 'Bv. Ejemplo 450, Córdoba', acceso: 'Carga por el pasaje de atrás, hasta las 16. Hay 8 escalones.', tecnico: 'Hugo Sala', tel: '+54 9 11 5555-0198', notas: 'Llevar zapatilla larga: hay un solo toma en escenario.' } });
[['S101', 'Invitados', 'Otra Persona'], ['S102', 'Backline', 'Persona Demo']].forEach(x => HR.opPendiente_(demoYo, { uid: 'p' + x[0], show: x[0], i: x[1], base: {}, cambios: { resp: x[2] } }));
const uidsHechos = {};
/* Altas y bajas de la demo: mismas reglas que Altas.js (Responsable = quien carga; elimina Tano o el Responsable; la única fecha de una gira no se elimina sola). */
const cids = {}, eliminados = [];
let nG = 1;
function altaDemo(op, yo) {
  if (uidsHechos[op.uid]) return { uid: op.uid, estado: 'ok', repetido: true };
  const ok = x => { uidsHechos[op.uid] = 1; return Object.assign({ uid: op.uid, estado: 'ok' }, x); }, mal = msg => ({ uid: op.uid, estado: 'error', msg });
  const nueva = (x, art, gid) => { const f = show(null, art, x.venue || '', x.ciudad || '', { gira: gid || '', estado: x.estado || 'A confirmar', formato: x.formato || '', falta: REQ, resp: [yo.nombre], cat: gid || op.tipoShow === 'Management' ? art : 'Corta Producciones' }); if (!gid) { f.tipo = op.tipoShow || 'Producción'; if (f.formato === 'Festival propio') f.formato = 'Festival'; } f.fecha = x.fecha || ''; f.respP = yo.nombre; f.lug = HR.claveLugar_(f.venue, f.ciudad); f.equipo = [yo.nombre]; f.contactos = []; fechas.push(f); fechas.sort((a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : 1); if (x.cid) cids[x.cid] = f.id; return f.id; };
  const resp = f => f.respP != null ? f.respP : f.resp[0];
  if (op.tipo === 'fecha' && op.accion === 'crear') {
    if (!op.gira) { if (!op.artista) return mal('Falta el artista'); return ok({ id: nueva(op, op.artista) }); }
    const gid = datos.giras[op.gira] ? op.gira : cids[op.gira], g = datos.giras[gid]; if (!g) return mal('No encuentro la gira');
    return ok({ id: nueva(op, g.artista, gid), gid });
  }
  if (op.tipo === 'gira' && op.accion === 'crear') {
    const gid = 'G' + (++nG); datos.giras[gid] = { gid, nombre: op.nombre || 'Gira', artista: op.artista, fechas: '', hdr: '', resp: yo.nombre }; cids[op.cid] = gid;
    return ok({ gid, ids: op.fechas.map(x => nueva(x, op.artista, gid)) });
  }
  if (op.tipo === 'fecha' && op.accion === 'agira') {
    const id = cids[op.show] || op.show, f = fechas.find(x => x.id === id); if (!f) return mal('No encuentro ' + op.show);
    if (f.gira) return ok({ gid: f.gira });
    if (!yo.esTano && resp(f) !== yo.nombre) return mal('Solo Tano o el Responsable pueden pasarla a una gira');
    let gid = op.gira ? (datos.giras[op.gira] ? op.gira : cids[op.gira]) : cids[op.nueva && op.nueva.cid];
    if (!gid && op.nueva) { gid = 'G' + (++nG); datos.giras[gid] = { gid, nombre: op.nueva.nombre || 'Gira ' + f.artista, artista: f.artista, fechas: '', hdr: '', resp: resp(f) }; cids[op.nueva.cid] = gid; }
    const g = datos.giras[gid]; if (!g) return mal('No encuentro la gira');
    if (g.artista !== f.artista) return mal(f.id + ' es de ' + f.artista + ' y la gira es de ' + g.artista);
    Object.assign(f, { gira: gid, tipo: 'Gira', cat: f.artista }); return ok({ gid });
  }
  if (op.tipo === 'fecha' && op.accion === 'borrar') {
    const id = cids[op.show] || op.show, i = fechas.findIndex(f => f.id === id); if (i < 0) return ok({});
    if (!yo.esTano && resp(fechas[i]) !== yo.nombre) return mal('Solo Tano o el Responsable pueden eliminarla');
    if (fechas[i].gira && fechas.filter(f => f.gira === fechas[i].gira).length <= 1) return mal('Es la única fecha de la gira: eliminá la gira entera');
    eliminados.push(fechas.splice(i, 1)[0]); return ok({});
  }
  if (op.tipo === 'gira' && op.accion === 'borrar') {
    const gid = cids[op.gira] || op.gira, g = datos.giras[gid]; if (!g) return ok({});
    if (!yo.esTano && g.resp !== yo.nombre) return mal('Solo Tano o el Responsable de la gira pueden eliminarla');
    delete datos.giras[gid]; for (let i = fechas.length - 1; i >= 0; i--) if (fechas[i].gira === gid) eliminados.push(fechas.splice(i, 1)[0]);
    return ok({});
  }
  return mal('Acción desconocida');
}
/* Posteos de la demo: mismas reglas que Posteos.js (editan Tano, quien lo cargó o el responsable; conflicto si cambió la versión). */
let nP = 2;
function posteoDemo(op, yo) {
  if (uidsHechos[op.uid]) return { uid: op.uid, estado: 'ok', repetido: true };
  const ok = x => { uidsHechos[op.uid] = 1; return Object.assign({ uid: op.uid, estado: 'ok' }, x); }, mal = msg => ({ uid: op.uid, estado: 'error', msg });
  const ps = datos.posteos;
  if (op.tipo === 'posteo' && op.accion === 'crear') { if (cids[op.cid]) return ok({ id: cids[op.cid] }); const id = 'P' + String(++nP).padStart(2, '0'); ps.push(Object.assign({ id, estado: 'Programado', quien: yo.nombre, rev: 1, imgs: [], mini: '', link: '' }, op.datos, { formato: op.datos.formato || 'Post' })); cids[op.cid] = id; return ok({ id }); }
  const p = ps.find(x => x.id === (cids[op.post] || op.post)); if (!p) return mal('No encuentro el posteo ' + op.post);
  const puede = yo.esTano || [p.quien, p.resp].includes(yo.nombre);
  if (op.tipo === 'posteo' && op.accion === 'estado') { p.estado = op.v; if (op.link != null) p.link = op.link; p.rev++; return ok({}); }
  if (!puede) return mal('Lo cambian Tano, quien lo cargó (' + p.quien + ') o el responsable');
  if (op.tipo === 'posteo' && op.accion === 'editar') { if (op.base != null && op.base !== p.rev) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto alguien cambió el posteo ' + p.id + '.', actual: Object.assign({}, p, { mini: '' }) }; Object.assign(p, op.cambios); p.rev++; return ok({}); }
  if (op.tipo === 'posteo' && op.accion === 'borrar') { p.estado = 'Cancelado'; p.rev++; return ok({}); }
  if (op.tipo === 'posteoImg' && op.accion === 'agregar') { p.imgs.push('https://example.com/imagen-demo-' + p.imgs.length + '#' + op.uid.slice(0, 8)); if (!p.mini) p.mini = op.mini; p.rev++; return ok({ imgs: p.imgs }); }
  if (op.tipo === 'posteoImg' && op.accion === 'quitar') { p.imgs = p.imgs.filter(u => u !== op.url); if (!p.imgs.length) p.mini = ''; p.rev++; return ok({ imgs: p.imgs }); }
  return mal('Acción desconocida');
}
/* Mis bandas: datos inventados de "Los Ejemplos"; la otra banda, sin planillas. */
const MBD = { shows: [{ n: 'Club Pasado 12/10', id: 'S090', fecha: '2026-10-12', rem: 24, otros: 3, reg: 2, vendido: 780000, ef: 300000, quien: 'Uma', tr: 460000, cuenta: 'demo.mp', dif: -20000, com: 0, otrosPagos: 0, pagada: '', notas: '' }, { n: 'Sala Nueva 01/12', id: 'S091', fecha: '2026-12-01', rem: 10, otros: 0, reg: 0, vendido: 350000, ef: null, quien: '', tr: null, cuenta: '', dif: 0, com: 35000, otrosPagos: 0, pagada: '', notas: '' }],
  mov: [{ fecha: '2026-11-02', tipo: 'Pago', det: 'Seña tanda 2', rubro: '', cant: 0, costo: 0, pago: 200000 }, { fecha: '', tipo: 'Compra', det: 'Remeras tanda 1', rubro: 'Remera', cant: 30, costo: 10000, pago: 0 }],
  tar: [{ persona: 'Leo Inventado', rol: 'Sonido', tipo: 'Show', monto: 150000, desde: '2026-09-03', show: '', estado: 'Vigente', notas: '' }, { persona: 'Leo Inventado', rol: 'Sonido', tipo: 'Show', monto: 120000, desde: '2026-03-01', show: 'Club Pasado', estado: 'Anterior', notas: '' }],
  pre: [{ fecha: '2026-12-10', medio: 'Radio Ficticia', tipo: 'Entrevista', contacto: '', tema: 'Disco nuevo', estado: 'Confirmado', url: 'https://example.com/nota', notas: '' }], vig: '' };
function mbDemo(art) {
  const base = { ok: true, artistas: ['Los Ejemplos', 'Luna Ficticia'], artista: art, errores: [], ts: '23/12 19:00', merch: null, tarifas: null, prensa: null }, car = (id, n, files, subs, puede) => ({ id: id, n: n, u: 'https://drive.google.com/drive/folders/' + id, subs: subs || [], total: files.length, files: files, puede: !!puede, vig: puede ? MBD.vig : '' });
  if (art !== 'Los Ejemplos') return Object.assign(base, { archivos: { url: 'https://drive.google.com/drive/folders/demo', carpetas: [car('luRiders', 'Riders', [], [], true)], sueltos: [], compartidas: [] } });
  const f = (id, n, d) => ({ id: id, n: n, u: 'https://drive.google.com/file/d/' + id + '/view', t: 'application/pdf', f: d }), compras = MBD.mov.filter(m => m.tipo === 'Compra').reduce((a, m) => a + m.cant * m.costo, 0), pagos = MBD.mov.reduce((a, m) => a + m.pago, 0);
  return Object.assign(base, { archivos: { url: 'https://drive.google.com/drive/folders/demo', carpetas: [car('exFotos', 'Fotos', [], [{ n: 'Show Club', u: 'https://drive.google.com/drive/folders/f1' }]), car('exGraf', 'Grafica', []), car('exRiders', 'Riders', [f('r2', 'Rider Los Ejemplos 2026.pdf', '2026-09-01'), f('r1', 'Rider viejo con un nombre larguísimo que no entra en una línea del celular.pdf', '2026-05-20')], [], true)], sueltos: [f('s1', 'Backline Los Ejemplos.pdf', '2026-04-21')], compartidas: [{ n: 'Los Ejemplos @ Club', u: 'https://drive.google.com/drive/folders/c1', de: 'foto@example.com', f: '2026-11-22' }] },
    merch: { url: 'https://docs.google.com/spreadsheets/d/demo-merch/edit', shows: MBD.shows, prov: { compras: compras, pagos: pagos, saldo: compras - pagos, mov: MBD.mov, remCompradas: 30, remSalieron: 36 }, prods: [{ n: 'Remera Demo', rubro: 'Remera', costo: 10000, precio: 35000 }, { n: 'Gorra Demo', rubro: 'Gorra', costo: null, precio: 15000 }] },
    tarifas: { url: 'https://docs.google.com/spreadsheets/d/demo-tarifas/edit', lista: MBD.tar, acuerdos: [{ con: 'Encargada de merch', tema: 'Comisión', txt: '10% de lo vendido', desde: '', escrito: '', estado: 'A confirmar', url: '', notas: '' }] },
    prensa: { url: 'https://docs.google.com/spreadsheets/d/demo-prensa/edit', lista: MBD.pre, lanz: [{ t: 'Disco Nuevo', formato: 'Disco', fecha: '2027-03-01', estado: 'En preparación', sello: 'Sello Demo', contacto: '', url: '', notas: '', pasos: [{ p: 'Master', v: 'Listo' }, { p: 'Arte', v: 'En curso' }, { p: 'Video', v: '' }, { p: 'Gacetilla', v: 'Falta' }, { p: 'Registro SADAIC', v: '' }] }], graf: [{ id: 'S01', n: 'Club Demo', fecha: '2099-01-20', hasta: '2026-12-05', dis: 'Uma', estado: 'Pendiente', url: '', notas: '', piezas: [{ p: 'Post', v: 'Listo' }, { p: 'Historia', v: 'Falta' }, { p: '1920x720', v: '' }, { p: '640x640', v: '' }] }], cont: [{ n: 'Contacto Demo', emp: 'Medio Demo', rol: 'Prensa', mail: 'prensa@example.com', notas: '' }] } });
}
function mbSync(op) {
  const v = op.v;
  if (op.que === 'venta') { let s = MBD.shows.find(x => x.n === v.show); if (!s) MBD.shows.push(s = Object.assign({}, MBD.shows[1], { n: v.show, id: v.id, fecha: v.fecha, rem: 0, vendido: 0, com: 0 })); if (v.tipo === 'Venta') { s.rem += v.cantidad; s.vendido += v.total; } else s.reg += v.cantidad; }
  else if (op.que === 'cobro') { const s = MBD.shows.find(x => x.n === v.show); ['ef', 'tr'].forEach(k => { s[k] = v[k] === '' ? null : v[k]; }); s.quien = v.quien; s.cuenta = v.cuenta; s.pagada = v.pagada; s.dif = (s.ef || 0) + (s.tr || 0) - s.vendido; }
  else if (op.que === 'proveedor') MBD.mov.unshift({ fecha: v.fecha, tipo: v.tipo, det: v.det, rubro: v.rubro || '', cant: v.cantidad || 0, costo: v.costo || 0, pago: v.pago || 0 });
  else if (op.que === 'tarifa') { MBD.tar.forEach(x => { if (x.persona === v.persona && x.rol === v.rol) x.estado = 'Anterior'; }); MBD.tar.push({ persona: v.persona, rol: v.rol, tipo: v.tipo, monto: v.monto, desde: v.desde, show: v.show, estado: 'Vigente', notas: v.notas }); }
  else if (op.que === 'prensa') MBD.pre.unshift(Object.assign({}, v)); else if (op.que === 'vigente') MBD.vig = v.archivo;
  return { uid: op.uid, estado: 'ok' };
}
function sync(op, yo) {
  if (op.tipo === 'mb') return yo.esTano ? mbSync(op) : { uid: op.uid, estado: 'error', msg: 'Mis bandas es solo para Tano' };
  if (OPS[op.tipo]) { if (uidsHechos[op.uid]) return { uid: op.uid, estado: 'ok', repetido: true }; const r = HR[OPS[op.tipo]](yo, op); delete r.tocado; delete r.contacto; if (r.estado === 'ok') uidsHechos[op.uid] = 1; return Object.assign(r, { uid: op.uid }); }
  if (op.tipo === 'cobro') { const y = datos.fin.shows.find(z => z.id === op.show); if (y) Object.assign(y, op.cambios.v ? { cobro: op.cambios.v } : {}, 'notas' in op.cambios ? { notas: op.cambios.notas } : {}); return { uid: op.uid, estado: 'ok' }; }
  if (yo.banda) return { uid: op.uid, estado: 'error', msg: 'Tu link es de solo lectura.' };
  if (op.tipo === 'paso') { // mismas reglas que GiraDia.js
    const k = String(op.paso).trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80), P = (datos.pasos = datos.pasos || {}), c = (P[op.clave] = P[op.clave] || {}), f = (c[op.fecha] = c[op.fecha] || {});
    f[k] = { hecho: !!op.v, quien: yo.nombre, cuando: op.fecha + ' 12:00' }; return { uid: op.uid, estado: 'ok' };
  }
  if (op.tipo === 'pago') { // mismas reglas que PagoTodos.js
    const P = demoPT(op.show);
    if (op.estado) { if (!yo.esTano) return { uid: op.uid, estado: 'error', msg: 'El Estado de pago lo cambia solo Tano' }; P.estado = op.estado; return { uid: op.uid, estado: 'ok' }; }
    const p = P.personas.find(x => x.nombre.toLowerCase() === String(op.persona).toLowerCase()); if (!p) return { uid: op.uid, estado: 'error', msg: 'No está en la lista' };
    p.pagado = !!op.v; p.quien = yo.nombre; if (P.personas.every(x => x.pagado)) P.estado = 'Pagado'; return { uid: op.uid, estado: 'ok' };
  }
  if (op.tipo === 'conv') { // mismas reglas que Convocatorias.js
    const C = (datos.conv = datos.conv || []), ya = C.find(x => x.id === op.id);
    if (op.accion === 'crear') { if (ya) return { uid: op.uid, estado: 'ok', conv: ya }; const x = Object.assign({ id: op.id, rev: 1, encontrado: 'Cargada por ' + yo.nombre }, op.datos); C.unshift(x); return { uid: op.uid, estado: 'ok', conv: x }; }
    if (!ya) return { uid: op.uid, estado: 'error', msg: 'No encuentro esa convocatoria' };
    if (op.accion === 'hecho') { ya.hecho = op.v ? (ya.hecho || yo.nombre + ' · hoy') : ''; return { uid: op.uid, estado: 'ok', conv: ya }; }
    if (Number(op.base) !== ya.rev) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto alguien la cambió.', actual: ya };
    Object.assign(ya, op.cambios, { rev: ya.rev + 1 }); return { uid: op.uid, estado: 'ok', conv: ya };
  }
  if (op.tipo === 'liq') { // mismas reglas que Liquidacion.js
    const L = (datos.liq = datos.liq || {}), todas = Object.values(L).flat(), ya = todas.find(x => x.id === op.id), show = ya ? ya.show : op.show;
    if (op.accion === 'crear') { if (ya) return { uid: op.uid, estado: 'ok', linea: ya }; const x = Object.assign({ id: op.id, show: show, rev: 1, quien: yo.nombre, hecho: false, modo: 'fijo', moneda: 'ARS' }, op.datos); (L[show] = L[show] || []).push(x); return { uid: op.uid, estado: 'ok', linea: x }; }
    if (!ya) return { uid: op.uid, estado: op.accion === 'borrar' ? 'ok' : 'error', msg: 'No encuentro esa línea' };
    if (op.accion === 'borrar') { L[show] = L[show].filter(x => x.id !== op.id); return { uid: op.uid, estado: 'ok' }; }
    if (Number(op.base) !== ya.rev) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto alguien cambió esa línea.', actual: ya };
    Object.assign(ya, op.cambios, { rev: ya.rev + 1 }); return { uid: op.uid, estado: 'ok', linea: ya };
  }
  if (op.tipo === 'banda') { // reglas completas en Bandas.js
    let b = BANDAS.find(x => x.artista.toLowerCase() === op.artista.toLowerCase()); if (op.nueva && b && b.fijos.length) return { uid: op.uid, estado: 'error', msg: op.artista + ' ya está cargada' };
    if (!b) BANDAS.push(b = { artista: op.artista, edita: true, fijos: [] });
    b.fijos = b.fijos.filter(x => !op.sacar.includes(x.n) && !op.sumar.some(m => m.nombre === x.n)).concat(op.sumar.map(m => ({ n: m.nombre, rol: m.rol, completo: !!(m.dni && m.nac && m.pais) })));
    return { uid: op.uid, estado: 'ok', artista: op.artista };
  }
  if (op.tipo === 'acceso') { // mismas reglas que Accesos.js
    if (!yo.esTano) return { uid: op.uid, estado: 'error', msg: 'Los accesos los da Tano.' };
    const fs2 = fechas.filter(f => op.gira ? f.gira === op.gira : f.id === op.show); if (!fs2.length) return { uid: op.uid, estado: 'error', msg: 'No encuentro ' + (op.gira || op.show) };
    fs2.forEach(f => { f.acc = [...new Set((f.acc || []).filter(x => !op.sacar.includes(x)).concat(op.sumar))]; });
    return { uid: op.uid, estado: 'ok', acc: fs2[0].acc };
  }
  if (op.tipo === 'resp') { // mismas reglas que Responsables.js
    const fs2 = fechas.filter(f => op.gira ? f.gira === op.gira : f.id === op.show); if (!fs2.length) return { uid: op.uid, estado: 'error', msg: 'No encuentro ' + (op.gira || op.show) };
    const act = (fs2[0].resp3 || [fs2[0].resp[0] || '', fs2[0].resp[1] || '', '']).map(x => x || '');
    if ((op.base || []).join('|') !== act.join('|')) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto cambiaron los responsables.', actual: act };
    const esResp = act.slice(0, 2).some(x => x.toLowerCase() === yo.nombre.toLowerCase());
    if (!yo.esTano && !(esResp && op.r[0] === act[0] && op.r[1] === act[1])) return { uid: op.uid, estado: 'error', msg: 'El Responsable y el 2° los cambia Tano.' };
    fs2.forEach(f => { f.resp3 = op.r.slice(0, 3); f.resp = op.r.filter(Boolean); });
    return { uid: op.uid, estado: 'ok', resp: op.r.slice(0, 3) };
  }
  if (op.tipo === 'setlist') { // mismas reglas que Setlists.js
    const ya = (datos.setlists = datos.setlists || {})[op.show] || { rev: '', canciones: [] };
    if (String(op.base || '') !== ya.rev) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto alguien cambió el setlist de ' + op.show + '.', actual: ya };
    const s = datos.setlists[op.show] = { rev: op.uid, quien: yo.nombre, canciones: (op.canciones || []).filter(c => c.t) };
    return { uid: op.uid, estado: 'ok', setlist: s };
  }
  if (op.tipo === 'alim') { datos.alim[op.nombre.toLowerCase()] = { r: op.r, d: op.d }; return { uid: op.uid, estado: 'ok' }; }
  if (op.tipo === 'adjunto') { // en la demo el archivo no se guarda: queda un link falso
    const s = datos.adj[op.show] = datos.adj[op.show] || {}, l = s[op.i] = (s[op.i] || []).filter(a => a.k !== op.k);
    if (op.accion === 'quitar') return { uid: op.uid, estado: 'ok' };
    const a = { k: op.k, clase: op.clase, n: op.nombre || op.url, u: op.clase === 'link' ? op.url : 'https://example.com/archivo-demo', quien: yo.nombre }; l.push(a);
    return { uid: op.uid, estado: 'ok', adjunto: Object.assign({ show: op.show, i: op.i }, a) };
  }
  if (op.tipo === 'fecha' || op.tipo === 'gira') return altaDemo(op, yo);
  if (op.tipo === 'plata') { // mismas reglas que Plata.js
    if (uidsHechos[op.uid]) return { uid: op.uid, estado: 'ok', repetido: true };
    const f = fechas.find(x => x.id === op.show); if (!f || !f.plata) return { uid: op.uid, estado: 'error', msg: 'La plata la cargan Tano o el responsable' };
    const choca = Object.keys(op.cambios).filter(k => k in (op.base || {}) && String(op.base[k]) !== String(f.plata[k]));
    if (choca.length) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto alguien cambió la plata de ' + f.id + '.', actual: Object.assign({}, f.plata) };
    Object.assign(f.plata, op.cambios);
    const partes = [['sena', 'senaCob'], ['saldo', 'saldoCob']].filter(x => Number(f.plata[x[0]]) > 0), n = partes.filter(x => f.plata[x[1]]).length;
    if (partes.length) f.plata.v = n === partes.length ? 'Cobrado' : n ? 'Parcial' : 'Sin cobrar';
    uidsHechos[op.uid] = 1; return { uid: op.uid, estado: 'ok', plata: Object.assign({}, f.plata) };
  }
  if (op.tipo === 'invitado') { // mismas reglas que Invitados.js
    if (uidsHechos[op.uid]) return { uid: op.uid, estado: 'ok', repetido: true };
    const l = datos.invitados[op.show] = datos.invitados[op.show] || [], x = l.find(y => y.id === op.id);
    if (op.accion === 'crear') { if (!x) l.push(Object.assign({ id: op.id, show: op.show, acomp: 0, de: '', medio: '', estado: 'Pendiente', notas: '', quien: yo.nombre, rev: 1 }, op.datos)); }
    else if (!x) { if (op.accion !== 'borrar') return { uid: op.uid, estado: 'error', msg: 'No encuentro a esa persona en la lista' }; }
    else if (op.accion === 'editar') { if (op.base != null && op.base !== x.rev) return { uid: op.uid, estado: 'conflicto', msg: 'Mientras tanto alguien cambió a ' + x.nombre + ' en la lista.', actual: Object.assign({}, x) }; Object.assign(x, op.cambios); x.rev++; }
    else if (op.accion === 'borrar') l.splice(l.indexOf(x), 1);
    uidsHechos[op.uid] = 1; return { uid: op.uid, estado: 'ok' };
  }
  if (op.tipo === 'posteo' || op.tipo === 'posteoImg') return posteoDemo(op, yo); // en la Base: Posteos.js // altas y bajas (en la Base: Altas.js)
  if (op.tipo === 'gasto') { datos.gastos[0].lista.unshift({ show: op.show, concepto: op.concepto, monto: '$ ' + op.monto, pagado: op.pagado, fecha: op.fecha, foto: '' }); return { uid: op.uid, estado: 'ok' }; }
  const f = fechas.find(x => x.id === op.show), nom = op.accion === 'agregar' ? op.nombre : op.base.nombre, base = f.staff.find(x => x.puesto === op.puesto && x.nombre === nom);
  if (op.accion === 'agregar' && !base) { const v = f.staff.find(x => x.puesto === op.puesto && !x.nombre), y = { puesto: op.puesto, nombre: op.nombre, conf: op.conf, tel: tel(op.nombre), ...seg(op.nombre) }; if (v) Object.assign(v, y); else f.staff.push(y); }
  else if (op.accion === 'quitar') Object.assign(base, { nombre: '', conf: 'Pendiente', tel: '', ...seg('') });
  else base.conf = op.conf;
  return { uid: op.uid, estado: 'ok', staff: f.staff };
}
datos.conv = [
  { id: 'C-demo1', nombre: 'Festival Inventado 2027 abre la convocatoria para bandas', tipo: 'Festival', donde: 'Rosario', fecha: 'Marzo 2027', cierre: dia(5) /* fecha local: con UTC, de 21 a 24 hs daba 6 días */, link: 'https://example.com/festival', fuente: 'Diario Ejemplo', estado: 'Nueva', artistas: '', notas: '', encontrado: 'Búsqueda semanal', rev: 1 },
  { id: 'C-demo2', nombre: 'Mercado de Música de Prueba', tipo: 'Mercado', donde: 'Bogotá', fecha: 'Mayo 2027', cierre: '', link: 'https://example.com/mercado', fuente: '', estado: 'Para postular', artistas: 'Los Ejemplos', notas: 'Piden EPK y video en vivo', encontrado: 'Lista inicial', rev: 1 }
];
const CLAVE_PUSH = (() => { const e = require('crypto').createECDH('prime256v1'); e.generateKeys(); return e.getPublicKey('base64url'); })();
datos.equipo = datos.equipo || ['Otra Persona'];
const BANDAS = [{ artista: 'Los Ejemplos', edita: false, fijos: [{ n: 'Uma Ficticia', rol: 'Banda', completo: true }, { n: 'Leo Inventado', rol: 'Banda', completo: false }] }, { artista: 'Luna Ficticia', edita: true, fijos: [] }];
const EQ = [{ nombre: 'Persona Demo', mail: 'demo@example.com', tel: '' }].concat(datos.equipo.filter(n => n !== 'Persona Demo').map(n => ({ nombre: n, mail: n.toLowerCase().replace(/ /g, '.') + '@example.com', tel: '' })));
const linkDemo = x => Object.assign({ link: 'http://localhost:4173/#k=' + (x.nombre === 'Persona Demo' ? 'demodemodemodemodemodemo' : 'otra' + x.nombre.replace(/[^A-Za-z]/g, '').padEnd(22, 'x')) }, x);
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x').pathname;
  if (u === '/api-demo') {
    let b = ''; q.on('data', c => b += c).on('end', () => {
      const p = JSON.parse(b), yo = quien(p.k); datos.fin.shows.forEach(x => { x.liq = !!yo.esTano; });
      const x = yo.banda && ['datos', 'sync', 'pushSub', 'pushProbar'].indexOf(p.op) < 0 ? { ok: false, msg: 'Tu link es de solo lectura.' }
    : p.op === 'bandaLink' ? (((datos.banda = datos.banda || {})[p.artista] = [...new Set((datos.banda[p.artista] || []).concat(p.nombre))]), { ok: true, url: 'http://localhost:4173/#k=banda' + 'x'.repeat(26), nombre: p.nombre, artista: p.artista })
    : p.op === 'bandaLista' ? { ok: true, nombres: (datos.banda || {})[p.artista] || [] } : p.op === 'bandaBaja' ? (((datos.banda || {})[p.artista] = ((datos.banda || {})[p.artista] || []).filter(n => n !== p.nombre)), { ok: true })
    : p.op === 'datos' && yo.banda ? { ok: true, datos: Object.assign({}, datos, { fechas: fechas.filter(f => f.artista === yo.banda).map(f => Object.assign({}, f, { staff: [], contactos: [], reqs: [], resp: [], equipo: [], staffUrl: '', hdr: '', notas: '' })), yo: { nombre: yo.nombre, esTano: false, banda: yo.banda, conta: false }, fin: { shows: [] }, posteos: [], conv: [], liq: {}, gastos: [], staffDir: [], pendCfg: [], pend: {}, alim: {}, adj: {}, invitados: {}, roles: require('vm').runInContext('CONT.roles', HR), hdrs: HR.hdrsApp_(ssFalsa, fechas.filter(f => f.artista === yo.banda), datos.giras), lugares: HR.lugaresApp_(ssFalsa, fechas) }) }
    : p.op === 'quien' ? { ok: true, yo: { nombre: yo.nombre, esTano: !!yo.esTano } }
    : p.op === 'bandas' ? { ok: true, bandas: BANDAS.map(b => Object.assign({}, b, { edita: yo.esTano || b.edita })) }
    : p.op === 'links' ? { ok: true, equipo: EQ.map(linkDemo) }
    : p.op === 'equipoAlta' ? (EQ.some(x => x.mail === p.mail) ? { ok: false, campo: 'mail', msg: 'Ese mail ya está en el equipo.' } : (EQ.push({ nombre: p.nombre, mail: p.mail, tel: p.tel }), datos.equipo.push(p.nombre), { ok: true, equipo: EQ.map(linkDemo) }))
    : p.op === 'equipoBaja' ? (p.nombre === 'Otra Persona' ? { ok: false, msg: 'Otra Persona figura a cargo de S01. Poné a otra persona primero.' } : (EQ.splice(EQ.findIndex(x => x.nombre === p.nombre), 1), datos.equipo = datos.equipo.filter(n => n !== p.nombre), { ok: true, equipo: EQ.map(linkDemo), aviso: '' }))
    : p.op === 'pagoTodos' ? Object.assign({ ok: true, id: p.show, esTano: true }, demoPT(p.show), { n: demoPT(p.show).personas.filter(y => y.pagado).length, de: demoPT(p.show).personas.length }) : p.op === 'avanceLink' ? { ok: true, url: 'https://app.cortaproducciones.ar/avance/' + (p.renovar ? 'b' : 'a').repeat(32) } : p.op === 'mb' ? (yo.esTano ? mbDemo(p.artista) : { ok: false, msg: 'Mis bandas es solo para Tano' }) : p.op === 'panel' ? { ok: true, ts: '19/12 20:00', anio: { y: '2026', n: 12, total: 18500000, corta: 4200000, ts: '19/12 08:00' }, problemas: [{ cuando: '2026-12-18 14:02', quien: 'Persona Demo', tipo: 'staff', estado: 'conflicto', msg: 'Mientras tanto alguien puso a Juana en "No".' }] } : p.op === 'recibo' ? { ok: true, numero: 'R-2026-000' + (datos.nRec = (datos.nRec || 0) + 1), url: 'https://drive.google.com/file/d/demo-recibo-' + p.ref + '/view', faltaCorta: ['CUIT'] } : p.op === 'historial' ? { ok: true, nombre: p.nombre, notas: (datos.notasStaff || {})[p.nombre] || '', notasQuien: '', shows: [{ id: 'S090', fecha: '2026-10-12', artista: 'Los Ejemplos', venue: 'Club Pasado', puesto: 'Sonidista', conf: 'Sí' }, { id: 'S091', fecha: '2026-11-02', artista: 'Luna Ficticia', venue: 'Bar Viejo', puesto: 'Luces', conf: 'Pendiente' }] }
    : p.op === 'staffNota' ? ((datos.notasStaff = datos.notasStaff || {})[p.nombre] = p.notas, { ok: true }) : p.op === 'hospSheet' ? { ok: true, url: 'https://docs.google.com/spreadsheets/d/demo-hosp-' + p.show + '/edit' } : p.op === 'liqSheet' ? { ok: true, url: 'https://docs.google.com/spreadsheets/d/demo-liq-' + p.show + '/edit' } : p.op === 'pushSub' ? { ok: true, tipos: p.tipos } : p.op === 'pushProbar' ? { ok: true } : p.op === 'calLink' ? { ok: true, url: 'https://app.cortaproducciones.ar/cal/' + require('crypto').randomBytes(16).toString('hex') + '.ics', mail: 'demo@example.com', invitado: true } : p.op === 'invitadosSheet' ? (() => { const l = (datos.invitados[p.show] || []).filter(y => y.estado !== 'No va'), n = t => l.filter(y => (y.lista === 'Prensa') === t).reduce((a, y) => a + 1 + (+y.acomp || 0), 0); return { ok: true, url: 'https://docs.google.com/spreadsheets/d/demo-invitados-' + p.show + '/edit', invitados: n(false), prensa: n(true) }; })() : p.op === 'conta' ? { ok: true, conta: CONTA } : p.op === 'seguro' ? { ok: true, seguro: { url: 'https://example.com/seguro-demo', n: 5, faltan: ['Beto Ejemplo'], ts: new Date().toISOString() } } : p.op === 'datos' ? { ok: true, datos: Object.assign({}, datos, { fechas: fechas.map(f => { const o = Object.assign({}, f, { contactos: contactosDe(f) }); if (!yo.esTano) { delete o.arreglo; delete o.pago; delete o.conta; delete o.plata; } return o; }), roles: require('vm').runInContext('CONT.roles', HR), yo: { nombre: yo.nombre, esTano: !!yo.esTano, conta: !!yo.esTano }, hdrs: HR.hdrsApp_(ssFalsa, fechas, datos.giras), pendCfg: HR.pendCfg_(yo), pend: HR.pendApp_(ssFalsa, yo, fechas), lugares: HR.lugaresApp_(ssFalsa, fechas) }) } : p.op === 'sync' ? { ok: true, res: p.ops.map(o => sync(o, yo)) } : { ok: true, equipo: [{ nombre: 'Persona Demo', mail: '', tel: '', link: 'https://example.com/#k=demo' }] };
      setTimeout(() => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(x)); }, 300);
    }); return;
  }
  // avisos push: clave pública de prueba (la real está en Cloudflare)
  if (u === '/push/clave') { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ key: CLAVE_PUSH })); return; }
  if (u === '/push/ya') { r.setHeader('Content-Type', 'application/json'); r.end('{"ok":true}'); return; }
  if (u === '/sw.js' && !process.env.DEMO_SW) { r.statusCode = 404; r.end(); return; } // sin service worker: siempre lo último (DEMO_SW=1 lo activa para probar sin señal)
  const f = path.join(PUB, u === '/' ? 'index.html' : path.normalize(u));
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; r.end(); return; }
  let c = fs.readFileSync(f);
  if (u === '/app.js') { const s = c.toString(), t = s.replace(/const API = '[^']+'/, "const API = '/api-demo'"); if (s === t) { r.statusCode = 500; r.end('no encontré la API'); return; } c = t; }
  r.setHeader('Content-Type', TIPOS[path.extname(f)] || 'application/octet-stream'); r.setHeader('Cache-Control', 'no-store'); r.end(c);
}).listen(PORT, '127.0.0.1', () => console.log('Demo en http://localhost:' + PORT + '/#k=demodemodemodemodemodemo'));
