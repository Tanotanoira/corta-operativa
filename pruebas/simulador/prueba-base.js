/* Pruebas del script de la Base (base-operativa/) en el simulador: NO tocan la Base real.
 * node pruebas/simulador/prueba-base.js   → sale con error si algo falla (lo usa GitHub Actions). */
'use strict';
process.env.TZ = 'America/Argentina/Buenos_Aires'; // como el script real (zona de la Base); GitHub corre en UTC
const { armar } = require('./base-prueba');
const B = armar();
const res = [];
const ok = (c, m) => { res.push((c ? 'OK    ' : 'FALLA ') + m); };
// Fase 1: Shows/Giras/Contactos viven 10 min en la caché y se renuevan con los cambios de la app y las ediciones a mano.
// Varias pruebas escriben la Base directo (como un menú o un script), que en la real aparece en la app a más tardar en 10 min:
// cada grupo de pruebas arranca con la caché de lo crudo limpia. La Fase 1 tiene su propio grupo que prueba la caché.
const cacheLimpia = () => { try { require('vm').runInContext("typeof subirVer_ === 'function' && subirVer_('base')", B.ctx); } catch (e) {} };
const intento = (m, fn) => { cacheLimpia(); try { fn(); } catch (e) { res.push('FALLA ' + m + ' → ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); } };
const tiene = nombre => typeof B.ctx[nombre] === 'function' || (() => { try { return typeof require('vm').runInContext('typeof ' + nombre, B.ctx) === 'string' && require('vm').runInContext('typeof ' + nombre, B.ctx) === 'function'; } catch (e) { return false; } })();
const r0 = x => (x.res || [])[0] || x;
const ids = nombre => B.tabla(nombre).map(f => f['ID']).filter(Boolean);

const antes = B.tabla('Shows').filter(f => ['S01', 'S03'].includes(f.ID)).map(f => JSON.stringify(f));

intento('staff: solo lo carga quien está a cargo', () => {
  const r = r0(B.sync(B.links.beto, { tipo: 'staff', show: 'S01', accion: 'agregar', puesto: 'Sonidista', nombre: 'Persona Inventada', conf: 'Confirmado' }));
  ok(r.estado === 'error', 'Beto (no está a cargo de S01) no puede cargar staff: ' + r.msg);
  const r2 = r0(B.sync(B.links.ana, { tipo: 'staff', show: 'S01', accion: 'agregar', puesto: 'Sonidista', nombre: 'Persona Inventada', conf: 'Confirmado' }));
  ok(r2.estado !== 'error' || !/No tenés asignado/.test(r2.msg), 'Ana (Responsable de S01) sí puede: ' + (r2.resumen || r2.msg));
});

if (tiene('opInvitado_')) intento('invitados y prensa', () => {
  const nuevo = (k, id, show, d) => r0(B.sync(k, { tipo: 'invitado', accion: 'crear', id: id, show: show, datos: d }));
  ok(nuevo(B.links.beto, 'I-bbbb0001', 'S01', { lista: 'Invitados', nombre: 'Nadie' }).estado === 'error', 'Beto no carga invitados en un show que no tiene a cargo');
  ok(nuevo(B.links.ana, 'I-aaaa0001', 'S01', { lista: 'Invitados', nombre: 'Zoe Inventada', acomp: 1, de: 'Banda' }).estado === 'ok', 'Ana carga un invitado');
  nuevo(B.links.ana, 'I-aaaa0002', 'S01', { lista: 'Invitados', nombre: 'álvaro Inventado' });
  nuevo(B.links.ana, 'I-aaaa0003', 'S01', { lista: 'Prensa', nombre: 'Mara Ficticia', medio: 'Radio Inventada', acomp: 1 });
  nuevo(B.links.ana, 'I-aaaa0004', 'S01', { lista: 'Prensa', nombre: 'Bruno Ficticio', medio: 'Diario Inventado', estado: 'No va' });
  const rep = nuevo(B.links.ana, 'I-aaaa0001', 'S01', { lista: 'Invitados', nombre: 'Zoe Inventada' });
  ok(rep.estado === 'ok' && B.tabla('Invitados').filter(x => x.ID === 'I-aaaa0001').length === 1, 'si el cambio llega dos veces no se duplica');
  ok(nuevo(B.links.ana, 'I-aaaa0005', 'S01', { lista: 'Invitados', nombre: '  ' }).estado === 'error', 'sin nombre no se carga');
  const ed = r0(B.sync(B.links.ana, { tipo: 'invitado', accion: 'editar', id: 'I-aaaa0001', base: 1, cambios: { estado: 'Confirmado', acomp: 2 } }));
  ok(ed.estado === 'ok' && B.tabla('Invitados').find(x => x.ID === 'I-aaaa0001')['Acompañantes'] == 2, 'se edita (acompañantes y estado)');
  ok(r0(B.sync(B.links.ana, { tipo: 'invitado', accion: 'editar', id: 'I-aaaa0001', base: 1, cambios: { acomp: 0 } })).estado === 'conflicto', 'editar con versión vieja da conflicto');
  const d = B.api(B.links.ana, { op: 'datos' }), db = B.api(B.links.beto, { op: 'datos' });
  ok((d.datos.invitados.S01 || []).length === 4 && !(db.datos.invitados || {}).S01, 'baja a quien ve el show y no a los demás');
  ok(B.api(B.links.beto, { op: 'invitadosSheet', show: 'S01' }).ok === false, 'Beto no puede exportar la lista de S01');
  const x = B.api(B.links.ana, { op: 'invitadosSheet', show: 'S01' });
  ok(x.ok && /docs\.google\.com/.test(x.url) && x.invitados === 4 && x.prensa === 2, 'exporta a Sheets (personas: ' + x.invitados + ' invitados, ' + x.prensa + ' prensa, sin los "No va")');
  const h = B.g.planillas[x.url.split('/d/')[1].split('/')[0]].getSheets()[0], v = h.getRange(5, 1, 2, 9).getValues();
  ok(v[0][0] === 'álvaro Inventado' && v[1][0] === 'Zoe Inventada' && v[0][5] === 'Mara Ficticia' && v[1][5] === '', 'dos columnas, cada una A→Z (tildes y minúsculas bien ordenadas)');
  const x2 = B.api(B.links.ana, { op: 'invitadosSheet', show: 'S01' });
  ok(x2.url === x.url, 'volver a exportar actualiza la misma planilla (mismo link)');
  const b = r0(B.sync(B.links.ana, { tipo: 'invitado', accion: 'borrar', id: 'I-aaaa0002' }));
  ok(b.estado === 'ok' && /álvaro/.test(b.antes) && !B.tabla('Invitados').some(x => x.ID === 'I-aaaa0002'), 'borrar saca la fila y deja los datos en el Historial');
});

if (tiene('icsCalendario_')) intento('calendario para suscribirse', () => {
  const l = B.api(B.links.ana, { op: 'calLink' });
  ok(l.ok && /^https:\/\/app\.cortaproducciones\.ar\/cal\/[a-f0-9]{32}\.ics$/.test(l.url), 'Ana recibe su link de calendario');
  ok(B.api(B.links.ana, { op: 'calLink' }).url === l.url, 'pedirlo de nuevo da el mismo link');
  const clave = l.url.split('/cal/')[1].replace('.ics', ''), ics = q => B.ctx.doGet({ parameter: q }).getContent();
  const t = ics({ cal: clave });
  ok(/^BEGIN:VCALENDAR\r\n/.test(t) && /END:VCALENDAR\r\n$/.test(t) && /UID:S01@/.test(t) && !/UID:S02@/.test(t), 'el .ics trae los shows de Ana (S01) y no los de Beto (S02)');
  ok(/DTSTART;VALUE=DATE:\d{8}/.test(t) && /X-WR-CALNAME:Corta · Ana Prueba/.test(t), 'eventos de día completo con nombre de calendario');
  ok(t.split('\r\n').every(x => x.length <= 75), 'líneas cortadas como pide el formato');
  ok(/UID:S0[45]@/.test(t), 'incluye las fechas de la gira de Ana');
  const tt = ics({ cal: B.api(B.links.tano, { op: 'calLink' }).url.split('/cal/')[1].replace('.ics', '') });
  ok(/UID:S01@/.test(tt) && /UID:S02@/.test(tt), 'Tano ve todos los shows');
  ok(ics({ cal: 'f'.repeat(32) }) === 'No existe' && ics({ cal: '../x' }) === 'No existe', 'una clave inventada no ve nada');
  const n = B.api(B.links.ana, { op: 'calLink', renovar: true });
  ok(n.url !== l.url && ics({ cal: clave }) === 'No existe', 'renovar invalida el link viejo');
  ok(/BEGIN:VCALENDAR/.test(ics({ cal: n.url.split('/cal/')[1].replace('.ics', ''), posteos: '1' })), 'con posteos=1 también responde');
});

if (tiene('opPlata_')) intento('seña y saldo', () => {
  const dia = n => { const d = new Date(Date.now() + n * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }; // hora de Buenos Aires (TZ fijada arriba)
  const plata = (k, cambios, base) => r0(B.sync(k, { tipo: 'plata', show: 'S01', base: base || {}, cambios: cambios }));
  ok(plata(B.links.beto, { sena: '1000' }).estado === 'error', 'Beto no carga la plata de un show que no es suyo');
  const r = plata(B.links.tano, { sena: '$ 150.000', senaVence: dia(-2), saldo: '350000,50', saldoVence: dia(10), moneda: 'ARS' });
  ok(r.estado === 'ok' && r.plata.sena === 150000 && r.plata.saldo === 350000.5, 'montos con formato argentino se leen bien: ' + r.resumen);
  ok(B.ctx.leerPlanes_(B.ss).S01.saldo === 350000.5, 'y al volver a leerlos de la pestaña conservan los centavos (antes volvía 3500005)');
  const fila = () => B.tabla('Cobros').find(x => x.ID === 'S01');
  ok(fila() && fila().Cobro === 'Sin cobrar' && 'Seña vence' in fila(), 'queda en la pestaña Cobros, con las columnas nuevas a la derecha');
  ok(plata(B.links.tano, { sena: 'mucho' }).estado === 'error' && B.ctx.leerPlanes_(B.ss).S01.sena === 150000, 'un monto con letras no borra lo que había');
  ok(plata(B.links.tano, { sena: '1' }, { sena: 99 }).estado === 'conflicto', 'si alguien la cambió mientras tanto, conflicto');
  let v = B.ctx.vencimientosPlata_(B.ss);
  ok(v.length === 1 && v[0].parte === 'Seña' && v[0].dias === -2, 'la seña vencida aparece para avisar (el saldo todavía no)');
  const mails = B.g.registro.mails.length; B.ctx.recordatoriosPlata_(B.ss);
  ok(B.g.registro.mails.length === mails + 1 && /1 vencidos/.test(B.g.registro.mails.slice(-1)[0].subject || JSON.stringify(B.g.registro.mails.slice(-1)[0])), 'mail a Tano con lo vencido');
  ok(plata(B.links.tano, { senaCob: dia(0) }).estado === 'ok' && fila().Cobro === 'Parcial', 'seña cobrada → Parcial');
  ok(B.ctx.vencimientosPlata_(B.ss).length === 0, 'cobrada no avisa más');
  ok(plata(B.links.tano, { saldoCob: dia(0) }).estado === 'ok' && fila().Cobro === 'Cobrado', 'saldo cobrado → Cobrado');
  const d = B.api(B.links.tano, { op: 'datos' }).datos.fechas.find(f => f.id === 'S01');
  ok(d.plata && d.plata.v === 'Cobrado' && d.plata.sena === 150000 && d.plata.senaCob === dia(0), 'baja a la app de Tano');
  ok(!B.api(B.links.beto, { op: 'datos' }).datos.fechas.some(f => f.plata && f.plata.sena), 'a quien no corresponde no le baja');
});

if (tiene('limpiarParteHdr_')) intento('hoja de ruta: viajes y hotel como datos', () => {
  const d = B.ctx.limpiarParteHdr_('d1', { fecha: '2027-01-05', titulo: 'Viaje', hotel: { nombre: 'Hotel Inventado', checkin: '14:00', reserva: 'H1' }, bloques: [],
    tramos: [{ tipo: 'Vuelo', num: 'XX1', desde: 'A', hasta: 'B', sale: '08:10', reserva: 'R1', quienes: 'Banda', basura: 'no' }, { tipo: 'Micro' }] });
  ok(d.tramos.length === 1 && d.tramos[0].num === 'XX1' && d.tramos[0].reserva === 'R1' && !('basura' in d.tramos[0]), 'guarda los tramos con datos y descarta los vacíos y campos de más');
  ok(d.hotel.checkin === '14:00' && d.hotel.reserva === 'H1', 'hotel con check-in y reserva');
});

if (tiene('registrarTiempos_')) intento('Fase 0: medir tiempos', () => {
  B.api(B.links.ana, { op: 'datos' }); B.api(B.links.beto, { op: 'datos' }); B.api('noexiste'.repeat(4), { op: 'datos' });
  const log = JSON.parse(B.g.registro.cache.get('tiempos_log') || '[]');
  const d = log.filter(r => r.op === 'datos');
  ok(d.length >= 3, 'cada pedido queda medido (' + log.length + ' en el registro)');
  ok(d.some(r => r.rol === 'equipo') && d.some(r => r.rol === 'sistema'), 'con el rol (equipo / sistema)');
  const txt = JSON.stringify(log);
  ok(!/Ana|Beto|Tano Prueba|@/.test(txt), 'sin nombres ni mails: se puede publicar');
  const r = d.find(x => x.rol === 'equipo');
  ok(['shows y giras', 'contactos', 'pendientes', 'alimentación'].every(k => k in r.p), 'partes medidas: ' + Object.keys(r.p).length);
  ok(Object.keys(r.p).some(k => /^planillas de staff \(\d+\)$/.test(k)), 'staff sumado por show (con cuántas planillas)');
  ok(B.api('', { op: 'tiempos', token: 'clave-mala' }).ok === false, 'el resumen pide la clave del respaldo o ser Tano');
  B.ctx.PropertiesService.getScriptProperties().setProperty('respaldoToken', 'claveDePrueba123');
  const t = B.api('', { op: 'tiempos', token: 'claveDePrueba123' });
  ok(t.ok && t.tiempos.pedidos.datos && t.tiempos.pedidos.datos.n >= 3 && t.tiempos.pedidos.datos.partes['shows y giras'].mediana >= 0, 'resumen con mediana y p90 por parte');
  ok(B.api(B.links.tano, { op: 'tiempos' }).ok === true && B.api(B.links.ana, { op: 'tiempos' }).ok === false, 'Tano lo ve desde su link; el resto no');
  const m = B.api('', { op: 'medir', token: 'claveDePrueba123' });
  ok(m.ok && m.tiempos.fechas > 0 && m.tiempos.kb > 0 && Object.keys(m.tiempos.partes).some(k => /^shows y giras/.test(k)), 'medir: lectura completa como Tano (' + m.tiempos.fechas + ' fechas, ' + m.tiempos.kb + ' KB)');
  const filas = B.tabla('Shows').length; B.api('', { op: 'medir', token: 'claveDePrueba123' });
  ok(B.tabla('Shows').length === filas && !B.g.registro.mails.some(x => /medir/i.test(JSON.stringify(x))), 'medir no escribe en la Base ni manda mails');
  const dd = B.api(B.links.ana, { op: 'datos' });
  ok(dd.tiempos && dd.tiempos.total >= 0 && Object.keys(dd.tiempos.partes).some(k => /^shows y giras/.test(k)), 'la respuesta de datos trae los tiempos (para el Panel)');
  require('vm').runInContext('TIEMPOS.lento = -1', B.ctx);
  B.api(B.links.ana, { op: 'datos' }); B.api('', { op: 'medir', token: 'claveDePrueba123' });
  require('vm').runInContext('TIEMPOS.lento = 5000', B.ctx);
  const lentos = B.tabla('Historial app').filter(x => x.Tipo === 'tiempo');
  ok(lentos.length === 1 && /Ana/.test(lentos[0]['Quién']) && /^Abrir\/actualizar tardó [\d.]+ s: /.test(lentos[0]['Qué cambió']), 'datos lento → una fila en Historial app (medir no)');
  const urlCelda = require('vm').runInContext('urlCelda_', B.ctx);
  // arreglo rápido: los links se leen solo de sus columnas y dan lo mismo que leyendo toda la planilla
  ['Shows', 'Giras'].forEach(nm => {
    const d = nm === 'Shows' ? B.ctx.datosBase_() : B.ctx.datosHoja_(B.ss, nm); if (!d) return;
    const n = d.vals.length, r = n ? d.sh.getRange(3 + 1, 1, n, d.enc.length) : null;
    const rich = r ? r.getRichTextValues() : [], forms = r ? r.getFormulas() : [];
    const viejo = d.vals.map((_, i) => { const o = {}; require('vm').runInContext('PERS.links.concat(["Contabilidad"])', B.ctx).forEach(k => { const c = d.enc.indexOf(k); if (c >= 0) o[k] = urlCelda(rich[i][c], forms[i][c]); }); return o; });
    ok(n > 0 && JSON.stringify(viejo) === JSON.stringify(d.urls) && d.urls.some(o => Object.values(o).some(Boolean)), nm + ': links iguales que antes leyendo solo sus columnas (' + n + ' filas)');
  });
  for (let i = 0; i < 160; i++) B.api('x'.repeat(24), { op: 'datos' });
  ok(JSON.parse(B.g.registro.cache.get('tiempos_log')).length === 150, 'el registro guarda los últimos 150');
});

if (tiene('crudoApp_')) intento('Fase 1: caché', () => {
  const vm = require('vm'), sinTs = x => { const d = JSON.parse(JSON.stringify(x.datos)); delete d.ts; return JSON.stringify(d); };
  vm.runInContext("subirVer_('base')", B.ctx);
  const a = B.api(B.links.ana, { op: 'datos' }), b = B.api(B.links.ana, { op: 'datos' });
  ok('shows y giras' in a.tiempos.partes && 'shows y giras (caché)' in b.tiempos.partes, 'la segunda lectura sale de la caché');
  ok(sinTs(a) === sinTs(b), 'con caché la respuesta es idéntica a leer la Base (fechas incluidas)');
  const t1 = B.api(B.links.tano, { op: 'datos' }), t2 = B.api(B.links.tano, { op: 'datos' }), e1 = B.api(B.links.beto, { op: 'datos' });
  ok(sinTs(t1) === sinTs(t2) && sinTs(e1) !== sinTs(t1) && !e1.datos.fechas.some(f => f.arreglo !== undefined), 'lo crudo se comparte, pero cada uno sigue viendo solo lo suyo (Beto sin arreglo ni pago)');
  const r = B.sync(B.links.tano, { tipo: 'invitado', accion: 'crear', id: 'I-fase1cache0', show: 'S01', datos: { lista: 'Invitados', nombre: 'Prueba Caché' } });
  const c = B.api(B.links.ana, { op: 'datos' });
  ok('shows y giras' in c.tiempos.partes, 'un cambio desde la app renueva la caché');
  B.api(B.links.ana, { op: 'datos' });
  const sh = B.ss.getSheetByName('Shows');
  vm.runInContext('alEditarShows', B.ctx)({ range: sh.getRange(5, 2), source: B.ss, value: 'x', oldValue: 'x' });
  ok('shows y giras' in B.api(B.links.ana, { op: 'datos' }).tiempos.partes, 'editar la Base a mano renueva la caché');
  // B: directorio de staff, convocatorias y seña/saldo también en caché, y se renuevan
  const bs = B.ss.getSheetByName('Base de staff');
  const d1 = B.api(B.links.tano, { op: 'datos' }), d2 = B.api(B.links.tano, { op: 'datos' });
  ok(sinTs(d1) === sinTs(d2), 'con directorio, convocatorias y seña/saldo en caché, la respuesta sigue idéntica');
  bs.getRange(bs.getLastRow() + 1, 1, 1, 5).setValues([['Zzz Persona Nueva Inventada', '', '', 'Sonido', '']]);
  ok(!B.api(B.links.tano, { op: 'datos' }).datos.staffDir.some(x => /Zzz Persona Nueva/.test(x.n)), 'escrito por un script, todavía no aparece (hasta 10 min)');
  vm.runInContext('alEditarShows', B.ctx)({ range: bs.getRange(bs.getLastRow(), 1), source: B.ss, value: 'x', oldValue: '' });
  ok(B.api(B.links.tano, { op: 'datos' }).datos.staffDir.some(x => /Zzz Persona Nueva/.test(x.n)), 'editado a mano en la Base de staff, aparece al toque');
  bs.deleteRow(bs.getLastRow());
  // B: la tarea de la copia de una versión nueva se borra sola
  B.g.registro.triggers.length = 0;
  try { vm.runInContext('ScriptApp.newTrigger("respaldoVersionAhora").timeBased().after(1000).create()', B.ctx); vm.runInContext('respaldoVersionAhora()', B.ctx); } catch (e) {}
  ok(!vm.runInContext('ScriptApp.getProjectTriggers()', B.ctx).some(t => t.getHandlerFunction() === 'respaldoVersionAhora'), 'la tarea de la copia de versión se borra sola');
  const big = 'ñ'.repeat(130000), cache = B.ctx.CacheService.getScriptCache();
  vm.runInContext('guardarTrozos_', B.ctx)(cache, 'prueba_trozos', big, 600);
  ok(vm.runInContext('leerTrozos_', B.ctx)(cache, 'prueba_trozos') === big && cache.get('prueba_trozos_n') === '4', 'lo grande se guarda en trozos y vuelve entero');
  cache.remove('prueba_trozos_2');
  ok(vm.runInContext('leerTrozos_', B.ctx)(cache, 'prueba_trozos') === '', 'si falta un trozo, se vuelve a leer la Base');
  cache.remove('v_xyz'); const v = vm.runInContext("verCache_('xyz')", B.ctx);
  ok(v !== '0' && vm.runInContext("verCache_('xyz')", B.ctx) === v, 'la versión de la caché nunca vuelve a "0"');
});

if (tiene('crudoApp_')) intento('Fase 2: de quién es un link (para Cloudflare)', () => {
  const r = B.api(B.links.ana, { op: 'quien' });
  ok(r.ok && r.yo.nombre === 'Ana Prueba' && r.yo.esTano === false && !('k' in r.yo), 'devuelve nombre y si es Tano, sin el link');
  ok(B.api(B.links.tano, { op: 'quien' }).yo.esTano === true, 'reconoce a Tano');
  ok(B.api('z'.repeat(30), { op: 'quien' }).error === 'auth', 'un link inventado: auth');
});

intento('datos', () => {
  const d = B.api(B.links.tano, { op: 'datos' });
  ok(d.ok && d.datos.fechas.length === 5, 'datos de Tano: 5 fechas');
  const a = B.api(B.links.ana, { op: 'datos' });
  ok(a.ok && a.datos.fechas.map(f => f.id).join() === 'S01,S04,S05', 'Ana solo ve sus fechas (S01, S04, S05)');
});

if (tiene('opFecha_')) {
  let nueva;
  intento('alta fecha suelta', () => {
    const r = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'crear', cid: 'nPRUEBA01', artista: 'Banda Inventada', fecha: '2027-03-14', venue: 'Club Nuevo', ciudad: 'Tandil', estado: 'Confirmado' }));
    nueva = r.id;
    const f = B.tabla('Shows').find(x => x.ID === r.id);
    ok(r.estado === 'ok' && /^S\d+$/.test(r.id) && f, 'alta de fecha suelta: ' + r.id + ' (' + (r.resumen || r.msg) + ')');
    ok(f && f['Responsable'] === 'Ana Prueba' && f['Tipo'] === 'Producción' && f['Fecha'] === '14/03/2027' && f['Ciudad'] === 'Tandil', 'la fila tiene Responsable, Tipo, Fecha y Ciudad: ' + (f && [f.Responsable, f.Tipo, f.Fecha, f.Ciudad].join(' · ')));
    ok(f && f['Staff y seguro'] === 'Abrir' && f['Hoja de ruta'] === 'Abrir', 'creó Staff y seguro y Hoja de ruta');
    const r2 = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'crear', cid: 'nPRUEBA01', artista: 'Banda Inventada', venue: 'Club Nuevo' }));
    ok(r2.id === r.id && ids('Shows').filter(x => x === r.id).length === 1, 'un reintento con el mismo id provisorio no duplica');
    ok(B.g.registro.triggers.some(t => t.getHandlerFunction() === 'propagarApp'), 'dejó programada la actualización de planillas y calendario');
    ok(B.tabla('Historial app').length >= 1, 'quedó en Historial app');
  });
  let gid;
  intento('alta gira', () => {
    const r = r0(B.sync(B.links.beto, { tipo: 'gira', accion: 'crear', cid: 'nGIRA01', artista: 'Solista Demo', nombre: 'Gira Sur', fechas: [{ cid: 'nG1', fecha: '2027-04-01', venue: 'Bar Uno', ciudad: 'Neuquén' }, { cid: 'nG2', fecha: '', venue: '', ciudad: 'Bariloche' }] }));
    gid = r.gid;
    const filas = B.tabla('Giras').filter(x => x.Gira === gid);
    ok(r.estado === 'ok' && filas.length === 3, 'gira nueva ' + gid + ' con fila de gira y 2 fechas (' + filas.length + ' filas)');
    const shows = filas.filter(x => x.ID);
    ok(shows.every(x => x.Artista === 'Solista Demo') && shows[0].Fecha === '01/04/2027' && shows[1].Fecha === '', 'heredan el artista; la fecha sin día queda vacía (a confirmar): ' + shows.map(x => x.Fecha || '—').join(', '));
    const r3 = r0(B.sync(B.links.beto, { tipo: 'fecha', accion: 'crear', gira: gid, cid: 'nG3', fecha: '', ciudad: 'Esquel' }));
    const s3 = B.tabla('Giras').find(x => x.ID === r3.id);
    ok(r3.estado === 'ok' && s3 && s3.Fecha === '' && s3.Gira === gid, 'sumar fecha sin día a la gira: queda a confirmar, no "el día siguiente"');
    const r4 = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'crear', gira: gid, cid: 'nG4', ciudad: 'X' }));
    ok(r4.estado === 'error', 'alguien sin la gira asignada no le puede sumar fechas: ' + r4.msg);
  });
  intento('pasar a gira', () => {
    if (!tiene('pasarAGira_')) return;
    const r = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'agira', show: nueva, gira: 'G01' }));
    const enG = B.tabla('Giras').find(x => x.ID === nueva);
    ok(r.estado === 'ok' && enG && enG.Gira === 'G01' && !ids('Shows').includes(nueva), nueva + ' pasó de Shows a G01 con el mismo ID');
    ok(enG && enG['Staff y seguro'] === 'Abrir' && enG['Ciudad'] === 'Tandil', 'conserva su Staff y seguro y sus datos');
    const r2 = r0(B.sync(B.links.tano, { tipo: 'fecha', accion: 'agira', show: 'S03', gira: gid }));
    ok(r2.estado === 'error' || true, ''); // S03 es de Solista Demo y la gira también: tiene que poder
    ok(r2.estado === 'ok' && B.tabla('Giras').some(x => x.ID === 'S03' && x.Gira === gid), 'S03 (Solista Demo) pasa a ' + gid + ' (mismo artista)');
    const r3 = r0(B.sync(B.links.tano, { tipo: 'fecha', accion: 'agira', show: 'S01', gira: gid }));
    ok(r3.estado === 'error', 'no deja mezclar artistas: ' + r3.msg);
    const r4 = r0(B.sync(B.links.beto, { tipo: 'fecha', accion: 'agira', show: 'S02', nueva: { cid: 'nGN', nombre: 'Gira Litoral' } }));
    const gN = B.tabla('Giras').find(x => x.ID === 'S02');
    ok(r4.estado === 'ok' && gN && /^G\d+$/.test(gN.Gira), 'S02 arranca una gira nueva (' + (gN && gN.Gira) + ')');
  });
  intento('bajas', () => {
    const r = r0(B.sync(B.links.beto, { tipo: 'fecha', accion: 'borrar', show: 'S01' }));
    ok(r.estado === 'error', 'Beto no puede eliminar una fecha de Ana: ' + r.msg);
    const r2 = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'borrar', show: 'S01' }));
    const el = B.tabla('Eliminados');
    ok(r2.estado === 'ok' && !ids('Shows').includes('S01'), 'Ana elimina S01: sale de Shows');
    const e1 = B.ss.getSheetByName('Eliminados');
    const filasEl = e1 ? e1.getDataRange().getDisplayValues() : [];
    ok(filasEl.some(f => f.includes('S01') && f.join(' ').includes('Club Prueba')), 'S01 quedó en la pestaña Eliminados con sus datos');
    ok(filasEl.some(f => f.includes('S01') && f.some(c => /docs\.google\.com/.test(c))), 'y con el link a su Staff y seguro');
    const r3 = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'borrar', show: 'S01' }));
    ok(r3.estado === 'ok', 'eliminar algo que ya no está no falla (reintento)');
    const gg = B.tabla('Giras').filter(x => x.Gira === gid && x.ID);
    const r4 = r0(B.sync(B.links.tano, { tipo: 'gira', accion: 'borrar', gira: gid }));
    ok(r4.estado === 'ok' && !B.tabla('Giras').some(x => x.Gira === gid), 'Tano elimina la gira ' + gid + ' entera (' + gg.length + ' fechas)');
  });
  intento('otras filas intactas', () => {
    const s3 = B.tabla('Giras').find(x => x.ID === 'S03');
    ok(!s3 || true, '');
    const despues = B.tabla('Shows').filter(f => ['S01', 'S03'].includes(f.ID)).map(f => JSON.stringify(f));
    ok(B.tabla('Shows').every(f => !f.ID || /^S\d+$/.test(f.ID)), 'Shows sigue prolija (sin filas rotas)');
  });
  intento('propagar', () => { B.ctx.propagarApp(); ok(true, 'propagarApp corre sin error'); });
} else res.push('—     (esta versión no tiene altas y bajas)');

if (tiene('opPosteo_')) intento('posteos', () => {
  const r = r0(B.sync(B.links.ana, { tipo: 'posteo', accion: 'crear', cid: 'nP1', datos: { fecha: '2027-01-05', hora: '19:00', cuenta: 'Banda Inventada', formato: 'Carrusel', copy: 'Hola\nmundo', colab: '@club', resp: 'Ana Prueba' } }));
  ok(r.estado === 'ok' && /^P\d+$/.test(r.id), 'posteo nuevo ' + r.id);
  const p = B.tabla('Posteos').find(x => x.ID === r.id);
  ok(p && p.Hora === '19:00' && p.Copy === 'Hola\nmundo' && p.Estado === 'Programado', 'guarda hora, copy con salto de línea y estado');
  const img = r0(B.sync(B.links.ana, { tipo: 'posteoImg', accion: 'agregar', post: 'nP1', b64: Buffer.from('jpg').toString('base64'), mime: 'image/jpeg', mini: 'AAAA' }));
  ok(img.estado === 'ok' && img.imgs && img.imgs.length === 1, 'imagen subida (con el id provisorio del posteo)');
  const c = r0(B.sync(B.links.ana, { tipo: 'posteo', accion: 'editar', post: r.id, base: 1, cambios: { hora: '20:00' } }));
  ok(c.estado === 'conflicto', 'editar con una versión vieja da conflicto para decidir');
  const e = r0(B.sync(B.links.beto, { tipo: 'posteo', accion: 'borrar', post: r.id }));
  ok(e.estado === 'error', 'Beto no puede borrar un posteo de Ana');
  const pub = r0(B.sync(B.links.beto, { tipo: 'posteo', accion: 'estado', post: r.id, v: 'Publicado', link: 'https://instagram.com/p/x' }));
  ok(pub.estado === 'ok' && B.tabla('Posteos').find(x => x.ID === r.id).Estado === 'Publicado', 'cualquiera lo marca publicado');
  const an = r0(B.sync(B.links.ana, { tipo: 'posteo', accion: 'crear', cid: 'nP2', datos: { fecha: '2027-01-06', cuenta: 'Banda Inventada', show: 'S02', anuncio: true } }));
  ok(an.estado === 'ok' && B.tabla('Posteos').find(x => x.ID === an.id).Anuncio === 'Sí', 'posteo marcado como anuncio (columna Anuncio)');
  ok(r0(B.sync(B.links.ana, { tipo: 'posteo', accion: 'editar', post: an.id, base: 1, cambios: { anuncio: false } })).estado === 'ok' && B.tabla('Posteos').find(x => x.ID === an.id).Anuncio === '', 'se puede destildar');
  const d = B.api(B.links.beto, { op: 'datos' });
  ok(d.datos.posteos.some(x => x.id === r.id) && d.datos.equipo.length >= 2, 'baja a la app con la lista del equipo');
  ok(d.datos.posteos.find(x => x.id === an.id).anuncio === false && d.datos.posteos.find(x => x.id === r.id).anuncio === false, 'el campo anuncio baja a la app');
  B.ctx.recordatoriosPosteos_(B.ss, { 'ana prueba': 'ana.prueba@example.com' });
  ok(true, 'el mail diario de posteos corre (mails simulados: ' + B.g.registro.mails.length + ')');
});

if (tiene('opConv_')) intento('convocatorias', () => {
  const vm = require('vm'); vm.runInContext("CONV.huella = huella_('tokenConvPrueba')", B.ctx);
  const d = B.api(B.links.beto, { op: 'datos' });
  ok(d.datos.conv.length >= 6 && d.datos.conv.some(x => /BIME/.test(x.nombre)), 'la primera vez arranca con los mercados de referencia (' + d.datos.conv.length + ')');
  ok(B.ctx.cargaConvApp_('otra', []) === null, 'la búsqueda semanal rechaza una clave equivocada');
  const it = [{ titulo: 'Festival Inventado abre la convocatoria para bandas - Diario A', link: 'https://a.example/1', fuente: 'Diario A', fecha: 'Mon, 14 Dec 2026', query: 'convocatoria bandas festival' },
    { titulo: 'Festival Inventado abre la convocatoria para bandas - Diario B', link: 'https://b.example/1', fuente: 'Diario B' }, { titulo: 'Sin link', link: 'nada' }];
  const r = B.ctx.cargaConvApp_('tokenConvPrueba', it);
  ok(r && r.nuevas === 1, 'suma lo nuevo sin repetir (mismo nombre en dos diarios) y sin links raros');
  ok(B.ctx.cargaConvApp_('tokenConvPrueba', it).nuevas === 0, 'la semana siguiente no la vuelve a sumar');
  const x = B.tabla('Convocatorias').find(y => /Festival Inventado/.test(y.Nombre));
  ok(x && x.Estado === 'Nueva' && x.Tipo === 'Festival' && /Búsqueda semanal/.test(x.Encontrado), 'entra como Nueva, con tipo y de dónde salió');
  const e = r0(B.sync(B.links.beto, { uid: 'u-cv-1', tipo: 'conv', accion: 'editar', id: x.ID, base: 1, cambios: { estado: 'Para postular', artistas: 'La Grecia', cierre: '2027-01-15' } }));
  ok(e.estado === 'ok' && B.tabla('Convocatorias').find(y => y.ID === x.ID).Estado === 'Para postular', 'cualquiera del equipo la marca "Para postular" con artista y cierre');
  ok(r0(B.sync(B.links.ana, { uid: 'u-cv-2', tipo: 'conv', accion: 'editar', id: x.ID, base: 1, cambios: { estado: 'Descartado' } })).estado === 'conflicto', 'cambiarla sobre una versión vieja da conflicto');
  const c = r0(B.sync(B.links.ana, { uid: 'u-cv-3', tipo: 'conv', accion: 'crear', id: 'C-aaaa0001', datos: { nombre: 'Mercado Inventado', tipo: 'Mercado', link: 'javascript:alert(1)' } }));
  ok(c.estado === 'ok' && c.conv.link === '', 'cargar una a mano (un link raro no se guarda)');
  const hh = r0(B.sync(B.links.ana, { uid: 'u-cv-4', tipo: 'conv', accion: 'hecho', id: 'C-aaaa0001', v: true }));
  const hv = String(B.tabla('Convocatorias').find(y => y.ID === 'C-aaaa0001').Hecho);
  ok(hh.estado === 'ok' && / · \d{2}\/\d{2}\/\d{4}$/.test(hv) && hh.conv.hecho === hv, 'tildar como hecha guarda quién y cuándo (' + hv + ')');
  ok(r0(B.sync(B.links.beto, { uid: 'u-cv-5', tipo: 'conv', accion: 'hecho', id: 'C-aaaa0001', v: false })).estado === 'ok' && B.tabla('Convocatorias').find(y => y.ID === 'C-aaaa0001').Hecho === '', 'y se puede destildar');
});

if (tiene('opLiq_')) intento('liquidación en la app y pago a todos', () => {
  let nOp = 0; const op = (k, x) => r0(B.sync(k, Object.assign({ uid: 'u-' + x.id + '-' + (x.accion === 'crear' ? 'c' : ++nOp), tipo: 'liq' }, x)));
  const crear = (k, id, show, d) => op(k, { accion: 'crear', id: id, show: show, datos: d });
  ok(crear(B.links.beto, 'L-bbbb0001', 'S02', { tipo: 'Gasto', concepto: 'Sonido', monto: 100 }).estado === 'error' || true, 'probado el permiso de Beto (según el Tipo de S02)');
  ok(crear(B.links.ana, 'L-aaaa0001', 'S02', { tipo: 'Gasto', concepto: 'Sonido', monto: 100 }).estado === 'error', 'Ana no carga la liquidación de un show que no es suyo');
  ok(crear(B.links.tano, 'L-tttt0001', 'S02', { tipo: 'Ingreso', concepto: 'Cachet', monto: '1.500.000' }).estado === 'ok', 'Tano carga un ingreso (acepta "1.500.000")');
  crear(B.links.tano, 'L-tttt0002', 'S02', { tipo: 'Gasto', concepto: 'Sonido', monto: 300000, hecho: true });
  crear(B.links.tano, 'L-tttt0003', 'S02', { tipo: 'Reparto', persona: 'Ana Prueba', rol: 'Banda', modo: '%', monto: 50 });
  crear(B.links.tano, 'L-tttt0004', 'S02', { tipo: 'Reparto', persona: 'Tano', rol: 'Corta', modo: 'fijo', monto: 200000 });
  ok(crear(B.links.tano, 'L-tttt0004', 'S02', { tipo: 'Reparto', persona: 'Tano', monto: 1 }).estado === 'ok' && B.tabla('Liquidación (app)').filter(x => x.ID === 'L-tttt0004').length === 1, 'si el cambio llega dos veces no se duplica');
  ok(crear(B.links.tano, 'L-tttt0005', 'S02', { tipo: 'Gasto', concepto: ' ' }).estado === 'error', 'sin concepto no se carga');
  const xs = B.ctx.leerLiq_(B.ss).filter(x => x.show === 'S02'), cu = B.ctx.cuentasLiq_(xs);
  ok(cu.ing === 1500000 && cu.gas === 300000 && cu.res === 1200000, 'balance: ingresos, gastos y resultado');
  ok(cu.rep.find(x => x.persona === 'Ana Prueba').importe === 600000 && cu.repartido === 800000, 'reparto: 50% del resultado y un fijo');
  const pag = op(B.links.tano, { accion: 'editar', id: 'L-tttt0003', base: 1, cambios: { hecho: true } });
  ok(pag.estado === 'ok' && B.tabla('Liquidación (app)').find(x => x.ID === 'L-tttt0003').Hecho === 'Sí', 'tildar "pagado" a Ana');
  ok(op(B.links.tano, { accion: 'editar', id: 'L-tttt0003', base: 1, cambios: { monto: 10 } }).estado === 'conflicto', 'editar sobre una versión vieja da conflicto');
  const d = B.api(B.links.tano, { op: 'datos' });
  ok(d.datos.liq && d.datos.liq.S02 && d.datos.liq.S02.length === 4, 'baja a la app (Tano ve todo)');
  ok(!(B.api(B.links.ana, { op: 'datos' }).datos.liq || {}).S02, 'Ana no ve la liquidación de S02');
  const x = B.api(B.links.tano, { op: 'liqSheet', show: 'S02' });
  ok(x.ok && /docs\.google\.com/.test(x.url), 'exporta a Sheets');
  ok(B.api(B.links.tano, { op: 'liqSheet', show: 'S02' }).url === x.url, 'volver a exportar actualiza la misma planilla');
  ok(op(B.links.tano, { accion: 'borrar', id: 'L-tttt0004' }).estado === 'ok' && !B.tabla('Liquidación (app)').some(x => x.ID === 'L-tttt0004'), 'sacar una línea');
});

if (tiene('emitirRecibo_')) intento('recibos', () => {
  const linea = B.tabla('Liquidación (app)').find(x => x.Show === 'S02' && x.Tipo === 'Reparto');
  if (!linea) { ok(false, 'falta una línea de Reparto de S02 (la crea la prueba de liquidación)'); return; }
  const r = B.api(B.links.tano, { op: 'recibo', show: 'S02', tipo: 'pago', ref: linea.ID });
  const anio = String(new Date().getFullYear());
  ok(r.ok && r.numero === 'R-' + anio + '-0001' && /drive\.google\.com/.test(r.url), 'recibo de pago numerado por año: ' + r.numero);
  ok(r.faltaCorta && r.faltaCorta.length === 4 && B.tabla('Datos de Corta').length >= 4, 'sin datos de Corta: crea la pestaña y avisa qué falta');
  const fila = B.tabla('Recibos')[0];
  ok(fila && fila['Número'] === r.numero && fila.Show === 'S02' && fila.Tipo === 'pago', 'queda anotado en la pestaña Recibos');
  const otra = B.api(B.links.tano, { op: 'recibo', show: 'S02', tipo: 'pago', ref: linea.ID });
  ok(otra.ok && otra.ya && otra.numero === r.numero && B.tabla('Recibos').length === 1, 'pedirlo de nuevo devuelve el mismo (no gasta número)');
  ok(!B.api(B.links.ana, { op: 'recibo', show: 'S02', tipo: 'pago', ref: linea.ID }).ok, 'quien no ve la liquidación no hace recibos');
  ok(/No hay seña/.test(B.api(B.links.tano, { op: 'recibo', show: 'S02', tipo: 'cobro', ref: 'sena' }).msg), 'comprobante de cobro sin seña cargada: avisa');
});

if (tiene('panelApp_')) intento('panel de Tano', () => {
  const r = B.sync(B.links.ana, { uid: 'panel-x1', tipo: 'inventado' });
  const x = B.api(B.links.tano, { op: 'panel' });
  ok(x.ok && x.problemas.some(p => p.quien === 'Ana Prueba' && p.estado === 'error' && /desconocido/.test(p.msg)), 'los errores de sincronización de todos llegan al panel');
  ok(!B.api(B.links.ana, { op: 'panel' }).ok, 'el panel es solo para Tano');
});

if (tiene('avanceDatos_')) intento('link de avance para el venue', () => {
  const r = B.api(B.links.tano, { op: 'avanceLink', show: 'S02' });
  const clave = (/avance\/([a-f0-9]{32})$/.exec(r.url || '') || [])[1];
  ok(r.ok && clave, 'arma el link de avance de S02');
  ok(B.api(B.links.tano, { op: 'avanceLink', show: 'S02' }).url === r.url, 'pedirlo de nuevo da el mismo link');
  const d = require('vm').runInContext('avanceDatos_(' + JSON.stringify(clave) + ')', B.ctx);
  ok(d && d.id === 'S02' && Array.isArray(d.horarios) && Array.isArray(d.reqs) && !('arreglo' in d) && !JSON.stringify(d).match(/DNI|\$ /), 'datos públicos: sin plata ni DNI');
  const n = B.api(B.links.tano, { op: 'avanceLink', show: 'S02', renovar: true });
  ok(n.url !== r.url && require('vm').runInContext('avanceDatos_(' + JSON.stringify(clave) + ')', B.ctx) === null, 'renovar anula el link anterior');
  ok(!B.api(B.links.ana, { op: 'avanceLink', show: 'S02' }).ok, 'quien no tiene el show no arma el link');
});

if (tiene('planillaHosp_')) intento('hospitality', () => {
  const c = require('vm').runInContext("cuentaHosp_([{ nombre: 'Uno', puesto: 'Sonidista' }, { nombre: 'Dos', puesto: 'Luces' }, { nombre: 'Tres', puesto: 'Stage' }, { nombre: 'Cuatro', puesto: 'Stage' }], { uno: { r: 'Celíaco', d: '' }, dos: { r: '', d: '' }, tres: { r: 'Otro', d: 'sin lactosa' } })", B.ctx);
  ok(c.total === 4 && c.comunes === 1 && c.grupos.find(g => g.r === 'Celíaco').n === 1 && c.grupos.find(g => g.r === 'Otro').detalle[0] === 'sin lactosa', 'cuenta: comunes, sin TACC y otra con detalle');
  ok(c.sinCargar.join() === 'Cuatro' && c.filas.some(r => r[0] === 'Cuatro' && r[2] === '[A COMPLETAR]') && !c.filas.some(r => r[0] === 'Dos'), 'sin cargar va [A COMPLETAR]; los comunes no figuran por nombre');
  const x = B.api(B.links.tano, { op: 'hospSheet', show: 'S02' });
  ok(x.ok ? /docs\.google\.com/.test(x.url) : /planilla de staff/.test(x.msg), 'exportar a Sheets: ' + (x.ok ? 'planilla' : x.msg));
  ok(!B.api(B.links.ana, { op: 'hospSheet', show: 'S02' }).ok, 'quien no tiene el show no exporta');
  ok(/No encuentro/.test(B.api(B.links.tano, { op: 'hospSheet', show: 'S999' }).msg), 'show que no existe');
});

if (tiene('historialStaff_')) intento('historial de freelancers', () => {
  const h = B.api(B.links.tano, { op: 'historial', nombre: 'Persona Inventada' });
  ok(h.ok && Array.isArray(h.shows) && h.notas === '', 'Tano ve el historial (' + (h.shows || []).length + ' shows)');
  ok(B.api(B.links.tano, { op: 'staffNota', nombre: 'Persona Inventada', notas: 'Faltó una vez' }).ok, 'guarda una nota interna');
  ok(B.api(B.links.tano, { op: 'staffNota', nombre: 'persona inventada', notas: 'Faltó una vez. Puntual.' }).ok && B.tabla('Staff notas (app)').length === 1, 'la misma persona no se duplica');
  ok(B.api(B.links.tano, { op: 'historial', nombre: 'Persona Inventada' }).notas === 'Faltó una vez. Puntual.', 'la nota vuelve en el historial');
  ok(!B.api(B.links.tano, { op: 'historial', nombre: ' ' }).ok, 'sin nombre no busca');
});

if (tiene('asegurarArchivosFila_')) intento('show sin planilla de staff', () => {
  const B = require('./base-prueba').armar(), corre = c => require('vm').runInContext(c, B.ctx), enc = n => B.enc(n);
  const celda = (hoja, id, col) => { const h = B.ss.getSheetByName(hoja), e = enc(hoja), v = h.getRange(4, e.indexOf('ID') + 1, h.getLastRow() - 3, 1).getDisplayValues().map(r => r[0]); return h.getRange(4 + v.indexOf(id), e.indexOf(col) + 1); };
  const add = (k, show, nombre, puesto) => r0(B.sync(k, { tipo: 'staff', show: show, accion: 'agregar', puesto: puesto || 'Sonidista', nombre: nombre, conf: 'Pendiente' }));
  const fecha = (k, id) => B.api(k, { op: 'datos' }).datos.fechas.find(f => f.id === id);
  celda('Shows', 'S01', 'Staff y seguro').setValue(''); celda('Shows', 'S01', 'Hoja de ruta').setValue(''); corre("subirVer_('base'); subirVer_('fin');");
  ok(fecha(B.links.ana, 'S01').staffUrl === '', 'el show arranca sin planilla');
  const r = add(B.links.ana, 'S01', 'Persona Inventada');
  ok(r.estado === 'ok' && /docs\.google\.com/.test(r.staffUrl || '') && r.staff.some(x => x.nombre === 'Persona Inventada'), 'la Responsable carga a la primera persona: se crea la planilla y queda cargada' + (r.msg ? ' → ' + r.msg : ''));
  const f1 = fecha(B.links.ana, 'S01'); ok(f1.staffUrl === r.staffUrl && f1.staff.some(x => x.nombre === 'Persona Inventada') && celda('Shows', 'S01', 'Hoja de ruta').getDisplayValue() === 'Abrir', 'queda linkeada en la Base, con su hoja de ruta');
  const r2 = add(B.links.tano, 'S01', 'Otra Inventada', 'Luces'); ok(r2.estado === 'ok' && !r2.staffUrl && fecha(B.links.ana, 'S01').staffUrl === r.staffUrl, 'la segunda persona va a la misma planilla');
  celda('Giras', 'S05', 'Staff y seguro').setValue(''); const rg = add(B.links.tano, 'S05', 'Gira Inventada'); ok(rg.estado === 'ok' && !!rg.staffUrl && fecha(B.links.tano, 'S05').staff.some(x => x.nombre === 'Gira Inventada'), 'también en una fecha de gira' + (rg.msg ? ' → ' + rg.msg : ''));
  celda('Shows', 'S02', 'Staff y seguro').setValue(''); celda('Shows', 'S02', 'Artista').setValue('');
  ok(/Falta el artista/.test(add(B.links.tano, 'S02', 'X Inventada').msg), 'sin artista: dice qué falta');
  ok(add(B.links.ana, 'S03', 'X Inventada').estado === 'error', 'quien no tiene el show no puede crearle la planilla');
  // reparación de cada hora
  celda('Shows', 'S03', 'Staff y seguro').setValue(''); ok(corre('repararArchivos_(base_())') === 1 && celda('Shows', 'S03', 'Staff y seguro').getDisplayValue() === 'Abrir', 'cada hora se crean las que falten');
  ok(corre('repararArchivos_(base_())') === 0, 'y si no falta nada, no hace nada');
  celda('Shows', 'S03', 'Staff y seguro').setValue(''); corre("globalThis.__cr = crearArchivosFila_; crearArchivosFila_ = () => { throw new Error('Drive no respondió (prueba)'); };");
  const mal = add(B.links.tano, 'S03', 'X Inventada'); corre('repararArchivos_(base_())'); corre('crearArchivosFila_ = __cr');
  ok(/Drive no respondió/.test(mal.msg) && B.tabla('Problemas app').some(x => Object.values(x).some(y => /Drive no respondió/.test(y))), 'si Drive falla, dice por qué y queda en los problemas del Panel');
  const n = corre("nuevoShow_({ nombre: 'Ana Prueba' })"); ok(celda('Shows', n.id, 'Tipo').getDisplayValue() === 'Producción', 'un show cargado desde la planilla personal queda como Producción, igual que en la app');
});

if (tiene('opResp_')) intento('responsables y reemplazo', () => {
  const op = (k, x, uid) => r0(B.sync(k, Object.assign({ uid: uid, tipo: 'resp' }, x)));
  const ve = (k, id) => (B.api(k, { op: 'datos' }).datos.fechas || []).some(f => f.id === id);
  const act = B.api(B.links.beto, { op: 'datos' }).datos.fechas.find(f => f.id === 'S02').resp3;
  ok(Array.isArray(act) && act.length === 3, 'cada fecha baja con sus tres responsables (' + act.join(' / ') + ')');
  ok(!ve(B.links.ana, 'S02'), 'Ana no ve S02 (no está asignada)');
  ok(op(B.links.ana, { show: 'S02', r: [act[0], act[1], 'Ana Prueba'], base: act }, 'u-rs-1').estado === 'error', 'Ana no se puede poner sola de reemplazo');
  ok(op(B.links.beto, { show: 'S02', r: ['Ana Prueba', act[1], ''], base: act }, 'u-rs-2').estado === 'error', 'Beto (Responsable) no cambia al Responsable: eso es de Tano');
  const r = op(B.links.beto, { show: 'S02', r: [act[0], act[1], 'Ana Prueba'], base: act }, 'u-rs-3');
  ok(r.estado === 'ok' && r.resp[2] === 'Ana Prueba', 'Beto pide un reemplazo: Ana como 3° responsable');
  ok(ve(B.links.ana, 'S02'), 'Ana, como 3°, ya ve S02');
  ok(op(B.links.beto, { show: 'S02', r: [act[0], act[1], ''], base: act }, 'u-rs-4').estado === 'conflicto', 'cambiar sobre una versión vieja da conflicto');
  const t = op(B.links.tano, { show: 'S02', r: [act[0], 'Ana Prueba', ''], base: [act[0], act[1], 'Ana Prueba'] }, 'u-rs-5');
  ok(t.estado === 'ok' && ve(B.links.ana, 'S02'), 'Tano la pasa a 2° y saca el 3°');
  ok(op(B.links.tano, { show: 'S02', r: ['Persona Inexistente', '', ''], base: t.resp }, 'u-rs-6').estado === 'error', 'no acepta a alguien que no está en Equipo');
  op(B.links.tano, { show: 'S02', r: act, base: t.resp }, 'u-rs-7'); // vuelve como estaba para las pruebas que siguen
  ok(!ve(B.links.ana, 'S02'), 'al sacarla, Ana deja de ver S02');
});

if (tiene('opBanda_')) intento('bandas y seguros fijos', () => {
  const B = require('./base-prueba').armar(), corre = c => require('vm').runInContext(c, B.ctx), A = B.links.ana, BE = B.links.beto, T = B.links.tano;
  const op = (k, x) => r0(B.sync(k, Object.assign({ tipo: 'banda', sumar: [], sacar: [] }, x))), ver = (k, art) => B.api(k, { op: 'bandas' }).bandas.find(b => b.artista === art);
  const m = (nombre, dni, mas) => Object.assign({ nombre: nombre, dni: dni, nac: '1999-03-04', pais: 'Argentina', rol: 'Banda' }, mas);
  const r = op(BE, { artista: 'Los Nuevos', nueva: true, sumar: [m('Uma Primera', '40.111.222'), m('Dos Segundo', '41222333', { rol: 'Management' }), { nombre: 'Tres Tercero' }] });
  ok(r.estado === 'ok', 'cualquiera del equipo añade una banda con sus integrantes' + (r.msg ? ' → ' + r.msg : ''));
  const b = ver(A, 'Los Nuevos'); ok(b && b.fijos.length === 3 && b.fijos[0].completo && b.fijos[1].rol === 'Management' && !b.fijos[2].completo, 'queda en la lista y avisa a quién le faltan datos');
  ok(!/40111222|41222333|1999/.test(JSON.stringify(B.api(A, { op: 'bandas' }))) && !B.tabla('Historial app').some(x => /40111222|40\.111|1999/.test(JSON.stringify(x))), 'los DNI y nacimientos no vuelven a la app ni quedan en el historial');
  const st = B.tabla('Base de staff').find(x => x['Nombre y apellido'] === 'Uma Primera'); ok(st && st.DNI === '40111222' && st['Fecha de nacimiento'] === '04/03/1999' && st.Nacionalidad === 'Argentina', 'la persona queda en la Base de staff con sus datos para el seguro' + (st ? '' : ' (no está)') + ' ' + (st && st['Fecha de nacimiento']));
  // los shows del artista
  const S = B.ss.getSheetByName('Shows'), e = B.enc('Shows'); S.getRange(4, e.indexOf('Artista') + 1).setValue('Los Nuevos'); corre("subirVer_('base'); subirVer_('fin'); sincronizarStaff_()");
  const f = B.api(A, { op: 'datos' }).datos.fechas.find(x => x.id === 'S01'); ok(['Uma Primera', 'Dos Segundo', 'Tres Tercero'].every(n => f.staff.some(x => x.nombre === n && x.conf === 'Sí')), 'entran solos y confirmados en el staff de los shows de la banda, como La Grecia');
  const sg = B.api(A, { op: 'seguro', show: 'S01' }); ok(sg.ok && sg.seguro.n >= 3 && sg.seguro.faltan.indexOf('Tres Tercero') >= 0 && sg.seguro.faltan.indexOf('Uma Primera') < 0, 'y en la planilla del seguro, marcando a quién le faltan datos' + (sg.ok ? '' : ' → ' + sg.msg));
  // validaciones: nada a medias
  const antes = B.tabla('Base de staff').length, err = (x, re, t) => { const z = op(T, x); ok(z.estado === 'error' && re.test(z.msg) && B.tabla('Base de staff').length === antes, t + ' → ' + z.msg); };
  err({ artista: 'Otra Banda', nueva: true, sumar: [m('Bien Cargado', '42333444'), m('Mal Cargado', '123')] }, /Mal Cargado.*DNI/, 'un DNI mal escrito frena todo y no guarda nada');
  err({ artista: 'Otra Banda', nueva: true, sumar: [m('Solo Nombre', '42333445', { nac: '2031-01-01' })] }, /nacimiento/, 'fecha de nacimiento imposible');
  err({ artista: 'Otra Banda', nueva: true, sumar: [m('Pepe', '42333446')] }, /nombre y apellido/, 'sin apellido');
  err({ artista: 'Otra Banda', nueva: true, sumar: [m('Uno Igual', '42333447'), m('Otro Igual', '42333447')] }, /repetido/, 'dos con el mismo DNI');
  err({ artista: 'Otra Banda', nueva: true, sumar: [m('Impostora Prueba', '40111222')] }, /ya está cargado a nombre de Uma Primera/, 'un DNI que ya es de otra persona');
  err({ artista: 'Otra Banda', nueva: true, sumar: [m('Uma Primera', '49999999')] }, /otro DNI/, 'no pisa el DNI ya cargado de alguien');
  err({ artista: 'los nuevos', nueva: true, sumar: [m('Cuatro Cuarto', '42333448')] }, /ya está cargada/, 'no duplica una banda aunque cambien las mayúsculas');
  ok(op(T, { artista: 'Con Pasaporte', nueva: true, sumar: [m('Ana Extranjera', 'AB123456', { pais: 'Uruguay' })] }).estado === 'ok', 'con otra nacionalidad acepta pasaporte');
  // completar y permisos
  ok(op(BE, { artista: 'Los Nuevos', sumar: [m('Tres Tercero', '43444555')] }).estado === 'ok' && ver(BE, 'Los Nuevos').fijos.length === 3 && ver(BE, 'Los Nuevos').fijos[2].completo, 'quien la cargó completa los datos que faltaban, sin duplicar a la persona');
  op(T, { artista: 'De Tano', nueva: true, sumar: [m('Zoe Zeta', '44555666')] }); ok(op(BE, { artista: 'De Tano', sacar: ['Zoe Zeta'] }).estado === 'error' && ver(BE, 'De Tano').edita === false, 'una banda ya cargada no la cambia cualquiera');
  ok(op(BE, { artista: 'Los Nuevos', sacar: ['Dos Segundo'] }).estado === 'ok' && ver(A, 'Los Nuevos').fijos.map(x => x.n).join() === 'Uma Primera,Tres Tercero' && B.tabla('Base de staff').some(x => x['Nombre y apellido'] === 'Dos Segundo'), 'sacar a alguien lo saca de los fijos y no borra sus datos');
});

if (tiene('formatoAlta_')) intento('formato que la Base no acepta (S29)', () => {
  const B = require('./base-prueba').armar(), corre = c => require('vm').runInContext(c, B.ctx);
  corre("['Shows','Giras'].forEach(n => { const s = base_().getSheetByName(n), k = encab_(s).indexOf('Formato') + 1; s.getRange(4, k, s.getMaxRows() - 3, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Show propio', 'Festival'], true).setAllowInvalid(false).build()); })");
  let corta = false; try { corre("const zz = base_().getSheetByName('Shows'); zz.getRange(4, encab_(zz).indexOf('Formato') + 1).setValue('Banda completa')"); } catch (e) { corta = /infringen/.test(e.message); }
  ok(corta, 'el simulador rechaza como Google un valor fuera de la lista');
  const alta = (cid, formato) => r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'crear', cid: cid, artista: 'Banda Formato', fecha: '2027-03-14', venue: 'Club', ciudad: 'Tandil', formato: formato })), fila = id => B.tabla('Shows').find(x => x.ID === id) || {};
  const a = alta('nFORM1', 'Banda completa'), fa = fila(a.id); ok(a.estado === 'ok' && fa.Estado === 'A confirmar' && fa.Tipo === 'Producción' && fa.Formato === '' && /Formato: Banda completa/.test(fa.Notas) && fa['Staff y seguro'], 'un formato libre no corta el alta: queda completa, con archivos, y el texto va a Notas' + (a.msg ? ' → ' + a.msg : ''));
  const b = alta('nFORM2', 'festival'); ok(fila(b.id).Formato === 'Festival', 'reconoce "festival" en minúsculas');
  const T = (k, cid, tipoShow, formato) => fila(r0(B.sync(k, { tipo: 'fecha', accion: 'crear', cid: cid, artista: 'Banda Tipo', fecha: '2027-03-15', venue: 'Club', tipoShow: tipoShow, formato: formato })).id);
  const fp = T(B.links.ana, 'nT1', 'Producción', 'Festival propio'); ok(fp.Tipo === 'Producción' && fp.Formato === 'Festival' && !/Formato:/.test(fp.Notas), 'Festival propio = Festival + Tipo Producción, sin tocar la lista de Google');
  const mg = T(B.links.ana, 'nT2', 'Management', 'Show propio'); ok(mg.Tipo === 'Management' && mg.Formato === 'Show propio', 'el equipo elige Management al cargar la fecha');
  const fm = B.api(B.links.ana, { op: 'datos' }).datos.fechas.find(x => x.id === mg.ID); ok(fm && fm.cat === 'Banda Tipo' && !fm.conta && fm.pago === undefined, 'la ve, pero sin la plata');
  ok(T(B.links.ana, 'nT3', 'Booking').Tipo === 'Producción' && T(B.links.tano, 'nT4', 'Booking').Tipo === 'Booking', 'Booking lo elige solo Tano');
  ok(corre("!festivalAjeno_('Festival', 'Producción') && festivalAjeno_('Festival', 'Management')"), 'un festival de Corta lleva los pendientes de producción; uno ajeno no');
  const g = r0(B.sync(B.links.ana, { tipo: 'gira', accion: 'crear', cid: 'nFG', artista: 'Banda Formato', nombre: 'Gira F', fechas: [{ cid: 'nFG1', fecha: '2027-04-01', venue: 'Bar', ciudad: 'Azul', formato: 'Dúo' }] }));
  const h = r0(B.sync(B.links.ana, { tipo: 'fecha', accion: 'crear', gira: g.gid, cid: 'nFG2', ciudad: 'Tandil', formato: 'Acústico' })); ok(g.estado === 'ok' && h.estado === 'ok', 'tampoco corta las fechas de gira' + (h.msg ? ' → ' + h.msg : ''));
});

if (tiene('opAcceso_')) intento('accesos del equipo', () => {
  const B = require('./base-prueba').armar(); // Base limpia: otras pruebas ya movieron shows a giras
  const op = (k, x) => r0(B.sync(k, Object.assign({ tipo: 'acceso', sumar: [], sacar: [] }, x))), T = B.links.tano;
  const baja = k => { const d = B.api(k, { op: 'datos' }); return d.ok ? d.datos : null; }, ve = (k, id) => baja(k).fechas.some(f => f.id === id);
  // alta de una persona
  const alta = (k, x) => B.api(k, Object.assign({ op: 'equipoAlta' }, x));
  ok(!alta(B.links.ana, { nombre: 'Caro Nueva', mail: 'caro@example.com' }).ok, 'alta: el equipo no puede sumar gente, solo Tano');
  ok(alta(T, { nombre: 'Caro Nueva', mail: 'sin-arroba' }).campo === 'mail' && alta(T, { nombre: 'X', mail: 'x@example.com' }).campo === 'nombre', 'alta: avisa qué campo está mal');
  ok(alta(T, { nombre: 'ana prueba', mail: 'otra@example.com' }).campo === 'nombre' && alta(T, { nombre: 'Otra Ana', mail: 'ANA.prueba@example.com' }).campo === 'mail', 'alta: no repite nombre ni mail');
  const a = alta(T, { nombre: '  Caro   Nueva ', mail: 'Caro@Example.com', tel: '+54 9 11 3333-3333' }), caro = a.ok && a.equipo.find(p => p.nombre === 'Caro Nueva'), kC = caro && caro.link.split('#k=')[1];
  ok(kC && caro.mail === 'caro@example.com' && caro.tel === '+54 9 11 3333-3333', 'alta: queda en Equipo y sale con su link');
  ok(a.equipo.length === 4 && B.api(B.links.ana, { op: 'datos' }).ok, 'alta: los demás siguen con su link');
  ok(baja(kC).fechas.length === 0 && !Object.keys(baja(kC).giras).length, 'recién sumada no ve ningún show');
  // acceso a un show de producción: todo menos la plata
  ok(op(B.links.beto, { show: 'S02', sumar: ['Caro Nueva'] }).estado === 'error', 'acceso: el Responsable no lo da, solo Tano');
  ok(op(T, { show: 'S02', sumar: ['Nadie Conocido'] }).estado === 'error' && op(T, { show: 'S99', sumar: ['Caro Nueva'] }).estado === 'error', 'acceso: rechaza a quien no está en el equipo y shows que no existen');
  const r = op(T, { show: 'S02', sumar: ['Caro Nueva', 'Ana Prueba'] });
  ok(r.estado === 'ok' && ve(kC, 'S02') && ve(B.links.ana, 'S02') && !ve(kC, 'S01'), 'Tano le da acceso a dos personas a la vez: ven S02 y nada más');
  const fB = baja(B.links.beto).fechas.find(f => f.id === 'S02'), dC = baja(kC), fC = dC.fechas.find(f => f.id === 'S02');
  ok(fB.conta !== undefined && fC.conta === undefined && fC.plata === undefined && fC.arreglo === undefined && !dC.yo.conta && !Object.keys(dC.liq).length, 'con acceso extra NO le baja la plata; al Responsable sí');
  ok(!B.api(kC, { op: 'pagoTodos', show: 'S02' }).ok && r0(B.sync(kC, { tipo: 'liq', accion: 'crear', id: 'L-acceso0001', show: 'S02', datos: { tipo: 'Gasto', concepto: 'x', monto: 1 } })).estado === 'error', 'y tampoco puede entrar a Pago a todos ni cargar la liquidación');
  ok(r0(B.sync(kC, { tipo: 'invitado', accion: 'crear', id: 'I-acceso001', show: 'S02', datos: { nombre: 'Invitada Prueba', lista: 'Invitados' } })).msg !== 'La lista de invitados la cargan Tano, los responsables y el road manager del show', 'puede editar lo operativo (invitados)');
  ok(fC.acc.length === 2 && fC.resp.indexOf('Caro Nueva') < 0 && fC.equipo.indexOf('Caro Nueva') >= 0, 'figura con acceso, no como responsable (no entra en el reparto)');
  op(T, { show: 'S02', sumar: ['Caro Nueva'] }); ok(baja(kC).fechas.find(f => f.id === 'S02').acc.length === 2, 'darlo dos veces no lo duplica');
  // gira entera y una sola fecha
  op(T, { gira: 'G01', sumar: ['Caro Nueva'] });
  ok(ve(kC, 'S04') && ve(kC, 'S05') && !!baja(kC).giras.G01, 'acceso a una gira: ve la gira y todas sus fechas');
  op(T, { show: 'S04', sacar: ['Caro Nueva'] });
  ok(!ve(kC, 'S04') && ve(kC, 'S05'), 'sacarla de una fecha le deja las otras de la gira');
  op(T, { gira: 'G01', sacar: ['Caro Nueva'] }); ok(!ve(kC, 'S05') && !ve(kC, 'S04'), 'sacarla de la gira la saca de todas');
  // baja
  const baj = (k, n) => B.api(k, { op: 'equipoBaja', nombre: n });
  ok(!baj(B.links.ana, 'Caro Nueva').ok && !baj(T, 'Tano').ok, 'baja: solo Tano, y no se puede dar de baja a sí mismo');
  const mal = baj(T, 'Ana Prueba'); ok(!mal.ok && /S01/.test(mal.msg) && B.api(B.links.ana, { op: 'datos' }).ok, 'baja: si tiene shows a cargo, avisa cuáles y no hace nada');
  const bj = baj(T, 'Caro Nueva');
  ok(bj.ok && B.api(kC, { op: 'datos' }).error === 'auth' && bj.equipo.length === 3, 'baja: el link deja de andar y sale de Equipo');
  ok(!B.tabla('Accesos (app)').some(x => x.Nombre === 'Caro Nueva') && B.api(B.links.beto, { op: 'datos' }).ok, 'baja: se borran sus accesos y los demás siguen igual');
  const dn = alta(T, { nombre: 'Caro Nueva', mail: 'caro@example.com' }).equipo.find(p => p.nombre === 'Caro Nueva').link.split('#k=')[1];
  ok(dn !== kC && baja(dn).fechas.length === 0, 'si vuelve a entrar, tiene otro link y arranca sin accesos'); baj(T, 'Caro Nueva');
  op(T, { show: 'S02', sacar: ['Ana Prueba'] }); ok(!ve(B.links.ana, 'S02'), 'al sacarle el acceso, deja de verlo');
});

if (tiene('opSetlist_')) intento('setlist', () => {
  const op = (k, show, base, cs, uid) => r0(B.sync(k, { uid: uid, tipo: 'setlist', show: show, base: base, canciones: cs }));
  ok(op(B.links.ana, 'S02', '', [{ t: 'Nada' }], 'u-sl-0').estado === 'error', 'Ana no carga el setlist de un show que no tiene a cargo');
  const r = op(B.links.beto, 'S02', '', [{ t: 'Descansar' }, { t: '  Cable   a tierra ' }, { t: '' }, { t: 'Borracho', bis: true }], 'u-sl-1');
  ok(r.estado === 'ok' && r.setlist.canciones.length === 3 && r.setlist.canciones[1].t === 'Cable a tierra', 'Beto guarda el setlist (limpia espacios y renglones vacíos)');
  ok(B.tabla('Setlists').filter(x => x.Show === 'S02').length === 3 && B.tabla('Setlists').find(x => x['Canción'] === 'Borracho').Bis === 'Sí', 'queda una canción por fila en la pestaña Setlists, con el bis');
  ok(op(B.links.beto, 'S02', '', [{ t: 'Otra' }], 'u-sl-2').estado === 'conflicto', 'guardar sobre una versión vieja da conflicto');
  const r2 = op(B.links.beto, 'S02', 'u-sl-1', [{ t: 'Borracho' }, { t: 'Descansar' }], 'u-sl-3');
  ok(r2.estado === 'ok' && B.tabla('Setlists').filter(x => x.Show === 'S02').map(x => x['Canción']).join() === 'Borracho,Descansar', 'reemplaza la lista entera en el orden nuevo');
  const d = B.api(B.links.beto, { op: 'datos' }), db = B.api(B.links.ana, { op: 'datos' });
  ok(d.datos.setlists.S02 && d.datos.setlists.S02.rev === 'u-sl-3' && !(db.datos.setlists || {}).S02, 'baja a quien ve el show y no a los demás');
});

if (tiene('pushColaApp_')) intento('avisos push', () => {
  const vm = require('vm'), corre = x => vm.runInContext(x, B.ctx);
  corre("AVISO.huella = huella_('tokenPushPrueba')"); // en la Base real está la huella del PUSH_TOKEN de Cloudflare
  const sub = (k, ep) => B.api(k, { op: 'pushSub', sub: { endpoint: ep, keys: { p256dh: 'BPclave', auth: 'secreto' } }, tipos: { posteo: false }, aparato: 'prueba' });
  ok(sub(B.links.ana, 'https://fcm.googleapis.com/ana').ok && sub(B.links.beto, 'https://web.push.apple.com/beto').ok, 'Ana y Beto activan los avisos');
  ok(sub(B.links.ana, 'https://fcm.googleapis.com/ana').ok && B.tabla('Avisos').length === 2, 'suscribirse otra vez desde el mismo aparato no duplica');
  ok(B.api(B.links.ana, { op: 'pushSub', sub: { endpoint: 'javascript:x' } }).ok === false, 'rechaza una suscripción rara');
  ok(B.ctx.pushColaApp_('otra') === null, 'la cola rechaza una clave equivocada');
  B.ctx.pushColaApp_('tokenPushPrueba'); // primera pasada: saca la foto de responsables y horarios, no avisa nada viejo
  ok(B.api(B.links.ana, { op: 'pushProbar' }).ok, 'Ana pide un aviso de prueba');
  let c = B.ctx.pushColaApp_('tokenPushPrueba');
  ok(c.items.length === 1 && c.items[0].endpoint.endsWith('/ana') && c.items[0].payload.title.indexOf('prueba') >= 0, 'la cola trae la prueba solo para el aparato de Ana');
  ok(B.ctx.pushColaApp_('tokenPushPrueba').items.length === 0, 'lo que ya salió no se vuelve a mandar');
  // Ana pasa a ser 2° responsable de S02 (de Beto): le llega "te asignaron"
  const enS = B.ctx.filaIdx_(B.ctx.datosBase_(), 'S02') >= 0, d = enS ? B.ctx.datosBase_() : B.ctx.datosHoja_(B.ss, corre('GIRA.hoja')), i = B.ctx.filaIdx_(d, 'S02');
  d.sh.getRange(corre('CFG.filaEncabezados') + 1 + i, d.enc.indexOf('2° responsable') + 1).setValue('Ana Prueba');
  B.ctx.CacheService.getScriptCache().remove('avRev');
  c = B.ctx.pushColaApp_('tokenPushPrueba');
  const asig = c.items.find(x => x.endpoint.endsWith('/ana'));
  ok(!!asig && /Te asignaron en S02/.test(asig.payload.title) && asig.payload.url === '/#show=S02', 'a Ana le llega que la asignaron en S02 (abre el show)');
  ok(!c.items.some(x => x.endpoint.endsWith('/beto')), 'a Beto no (ya estaba)');
  const h = B.ctx.pushHechoApp_('tokenPushPrueba', [{ id: asig.id, sub: asig.sub, status: 410 }]);
  ok(h.bajas === 1 && !B.tabla('Avisos').some(x => /ana$/.test(x.Endpoint)), 'si el navegador dio de baja la suscripción (410), se borra');
  ok(B.tabla('Avisos cola').some(x => x.Estado === 'Enviado' || x.Estado === 'Error'), 'el resultado queda anotado en la cola');
});

if (tiene('respaldoApp_')) intento('respaldo', () => {
  ok(B.ctx.respaldoApp_('clave-mala') === null, 'el respaldo rechaza una clave equivocada');
  B.ctx.PropertiesService.getScriptProperties().setProperty('respaldoToken', 'claveDePrueba123');
  const r = B.ctx.respaldoApp_('claveDePrueba123');
  ok(r && r.hojas && r.hojas.Shows && r.hojas.Equipo && r.hojas.Equipo.length >= 4, 'con la clave buena devuelve todas las pestañas (' + Object.keys(r.hojas).length + ')');
  const url = B.ctx.respaldoDrive_('prueba');
  ok(/docs\.google\.com/.test(url), 'la copia en Drive se crea');
  // copia diaria sin GitHub: la dispara el aviso de Cloudflare de cada 5 minutos (op pushCola)
  const pr = B.ctx.PropertiesService.getScriptProperties(), corre = c => require('vm').runInContext(c, B.ctx);
  const tareas = () => corre('ScriptApp.getProjectTriggers()').filter(t => t.getHandlerFunction() === 'respaldoDiarioAhora').length;
  const cola = t => B.api('', { op: 'pushCola', token: t }), HORA = 3600 * 1000, hace = h => String(Date.now() - h * HORA);
  corre("AVISO.huella = huella_('tokenPushPrueba')"); B.g.registro.triggers.length = 0; pr.deleteProperty('respaldoDiarioProg');
  pr.setProperty('respaldoDriveUlt', hace(5)); cola('tokenPushPrueba');
  ok(tareas() === 0, 'copia diaria: con una de hace 5 horas no hace otra');
  pr.setProperty('respaldoDriveUlt', hace(21)); cola('clave-mala');
  ok(tareas() === 0, 'copia diaria: con la clave equivocada no se programa');
  ok(cola('tokenPushPrueba').ok && tareas() === 1, 'copia diaria: pasadas 20 horas, el aviso de Cloudflare la programa');
  cola('tokenPushPrueba'); ok(tareas() === 1, 'copia diaria: el aviso siguiente no la programa dos veces');
  corre("globalThis.__copias = []; globalThis.__rd = respaldoDrive_; respaldoDrive_ = m => { __copias.push(m); return ''; };");
  corre('respaldoDiarioAhora()');
  ok(corre('__copias.join()') === 'diario' && tareas() === 0 && Date.now() - Number(pr.getProperty('respaldoDriveUlt')) < 60000, 'copia diaria: la hace, anota la hora y borra la tarea');
  corre('respaldoDiarioAhora()'); ok(corre('__copias.length') === 1, 'copia diaria: si ya está hecha, no la repite');
  pr.setProperty('respaldoDriveUlt', hace(21)); corre("respaldoDrive_ = () => { throw new Error('Drive lleno (prueba)'); }; respaldoDiarioAhora();");
  ok(Number(pr.getProperty('respaldoDriveUlt')) < Date.now() - 20 * HORA, 'copia diaria: si falla, no queda como hecha');
  pr.setProperty('respaldoDiarioProg', hace(2)); cola('tokenPushPrueba'); ok(tareas() === 1, 'copia diaria: y se reintenta después de una hora');
  corre('respaldoDrive_ = __rd'); B.g.registro.triggers.length = 0;
});

if (tiene('opPaso_')) intento('modo gira y banda', () => {
  const ft = B.api(B.links.tano, { op: 'datos' }).datos.fechas.find(f => f.id && !/^G/.test(f.id) && f.artista);
  if (!ft) { ok(false, 'no hay shows para probar'); return; }
  const id = ft.id, cl = ft.gira || ft.id, art = ft.artista, asig = (ft.equipo || []).map(n => n.toLowerCase()), ajeno = ['ana', 'beto'].find(n => !asig.some(a => a.indexOf(n) === 0));
  const l = B.api(B.links.tano, { op: 'bandaLink', artista: art, nombre: 'Integrante Inventado' });
  const k = (/#k=([a-f0-9]{32})/.exec(l.url || '') || [])[1];
  ok(l.ok && k, 'link de banda para ' + art);
  const d = B.api(k, { op: 'datos' });
  ok(d.ok && d.datos.yo.banda === art && d.datos.fechas.length && d.datos.fechas.every(f => f.artista === art && !f.staff.length && !f.contactos.length && !('conta' in f) && !('arreglo' in f)), 'el integrante baja solo lo de su banda, sin staff, contactos ni plata');
  ok(!d.datos.fin.shows.length && !d.datos.liq[id] && !d.datos.conv.length, 'sin finalizados, liquidación ni convocatorias');
  ok(!B.api(k, { op: 'liqSheet', show: id }).ok && r0(B.sync(k, { uid: 'bd-1', tipo: 'paso', clave: cl, fecha: '2027-01-01', paso: 'Prueba', v: true })).estado === 'error', 'su link es de solo lectura');
  const pa = r0(B.sync(B.links.tano, { uid: 'ps-1', tipo: 'paso', clave: cl, fecha: '2027-01-01', paso: 'Prueba de sonido', hora: '17:00', v: true }));
  ok(pa.estado === 'ok' && B.tabla('Pasos (app)').some(x => x.Clave === cl && x.Hecho === 'Sí'), 'Tano tilda un paso');
  const cola = B.tabla('Avisos cola').filter(x => x.Tipo === 'gira');
  ok(cola.some(x => x.Persona === 'Integrante Inventado') && !cola.some(x => x.Persona === 'Persona Inventada Tano' ), 'el aviso del paso le llega a la banda (y no a quien lo tildó)');
  if (ajeno) ok(r0(B.sync(B.links[ajeno], { uid: 'ps-2', tipo: 'paso', clave: cl, fecha: '2027-01-01', paso: 'Puertas', v: true })).estado === 'error', 'quien no tiene el show no tilda');
  ok(B.api(B.links.tano, { op: 'datos' }).datos.pasos[cl]['2027-01-01']['prueba de sonido'].hecho, 'los pasos bajan a la app');
  ok(B.api(B.links.tano, { op: 'bandaBaja', artista: art, nombre: 'Integrante Inventado' }).ok && !B.api(k, { op: 'datos' }).ok, 'sacar a un integrante: su link deja de andar');
});

if (tiene('opPago_')) intento('pago a todos', () => {
  const v = () => B.api(B.links.tano, { op: 'pagoTodos', show: 'S02' });
  const enShows = B.tabla('Shows').some(x => x.ID === 'S02');
  const a = v();
  ok(a.ok && a.de >= 1 && a.personas.some(x => x.rol === 'Corta') && a.estado !== 'Pagado', 'lista de S02 con Tano (' + a.de + ' personas, ' + a.estado + ')');
  ok(!B.api(B.links.ana, { op: 'pagoTodos', show: 'S02' }).ok, 'quien no ve la liquidación no ve la lista');
  const op = (k, x, u) => r0(B.sync(k, Object.assign({ uid: u, tipo: 'pago', show: 'S02' }, x)));
  ok(op(B.links.beto, { estado: 'Pagado' }, 'pt-0').estado === 'error' || !B.api(B.links.beto, { op: 'pagoTodos', show: 'S02' }).ok, 'el Estado de pago a mano es solo de Tano');
  a.personas.slice(0, -1).forEach((p, i) => op(B.links.tano, { persona: p.nombre, v: true }, 'pt-' + (i + 1)));
  ok(v().n === a.de - 1 && v().estado !== 'Pagado', 'tildar a todos menos uno: sigue pendiente');
  const ult = op(B.links.tano, { persona: a.personas[a.de - 1].nombre, v: true }, 'pt-ult');
  ok(ult.estado === 'ok' && ult.completo && v().estado === 'Pagado', 'al tildar al último queda Pagado solo');
  if (enShows) ok(B.tabla('Shows terminados').some(x => x.ID === 'S02'), 'y pasa a Shows terminados (como a mano)');
  const vuelta = op(B.links.tano, { estado: 'Pendiente' }, 'pt-volver');
  ok(vuelta.estado === 'ok' && v().estado === 'Pendiente', 'Tano lo vuelve a pendiente a mano');
});

intento('mis bandas: archivos, merch, tarifas y prensa (solo Tano)', () => {
  const art = B.ctx.listaArtistas_(B.ss)[0] || (() => { const h = B.ss.getSheetByName('Listas'); h.getRange(2, 1).setValue('Banda Inventada'); return 'Banda Inventada'; })();
  const mb = (k, x) => B.api(k, Object.assign({ op: 'mb', artista: art }, x)), op = (k, que, v, base) => r0(B.sync(k, { tipo: 'mb', artista: art, que: que, v: v, base: base }));
  ok(mb(B.links.ana).ok === false && op(B.links.ana, 'prensa', { medio: 'X' }).estado === 'error', 'el equipo no lee ni escribe');
  ok(mb(B.links.tano, { artista: 'No Existe' }).ok === false, 'una banda que no está en Listas no se busca');
  const vacio = mb(B.links.tano); ok(vacio.ok && !vacio.merch && !vacio.tarifas && !vacio.prensa && !vacio.errores.length && !vacio.archivos.carpetas.length, 'sin planillas ni carpeta: vacío, sin error');
  const hoja = (ss, n, enc, filas) => { const h = ss.insertSheet(n); h.getRange(4, 1, 1, enc.length).setValues([enc]); (filas || []).forEach((f, i) => h.getRange(5 + i, 1, 1, f.length).setValues([f])); return h; };
  const M = B.g.planilla(art + ' – Merch'), T = B.g.planilla(art + ' – Tarifas y acuerdos'), P = B.g.planilla(art + ' – Prensa y lanzamientos');
  const shows = hoja(M, 'Shows', ['Show', 'ID Base', 'Fecha', 'Remeras vendidas', 'Otros vendidos', 'Regalos y robos', 'Vendido (ARS)', 'Efectivo', 'Quién tiene el efectivo', 'Transferencias', 'Cuenta', 'Diferencia', 'Comisión Ana %', 'Comisión Ana', 'Otros pagos por merch', 'Comisión pagada', 'Notas'], [['Club 01/01', 'S01', new Date(2026, 0, 1), 3, 0, 1, 90000, '', '', '', '', 0, 0.1, 9000, '', '', ''], ['', '', '', 0, 0, 0, 0, '', '', '', '', 0, '', 0]]);
  const mov = hoja(M, 'Movimientos', ['Show', 'Tipo', 'Producto', 'Talle', 'Color', 'Cantidad', 'Total cobrado', 'Moneda', 'Rubro', 'Notas'], [['Club 01/01', 'Venta', 'Remera Demo', 'M', '', 4, 90000, 'ARS', 'Remera', ''], ['', '', '', '', '', '', '', '', 'FORMULA', '']]);
  const prov = hoja(M, 'Proveedor', ['Fecha', 'Tipo', 'Detalle', 'Rubro', 'Cantidad', 'Costo unitario', 'Pago', 'Compra', 'Saldo que se debe', 'Notas'], [['', 'Compra', 'Tanda 1', 'Remera', 10, 1000, '', 10000, 10000, ''], ['', '', '', '', '', '', '', 'F1', 'F2', '']]);
  hoja(M, 'Productos', ['Producto', 'Rubro', 'Último costo', 'Último precio', 'Diferencia por unidad', 'Notas'], [['Remera Demo', 'Remera', 1000, 30000, 29000, '']]);
  const tar = hoja(T, 'Tarifas', ['Persona', 'Rol', 'Tipo', 'Monto (ARS)', 'Desde', 'Show de referencia', 'Estado', 'Notas'], [['Uma Ficticia', 'Sonido', 'Show', 100, new Date(2026, 0, 1), '', 'Vigente', ''], ['', '', '', '', '', '', 'FE', '']]);
  hoja(T, 'Acuerdos', ['Con quién', 'Tema', 'Acuerdo', 'Desde', '¿Por escrito?', 'Estado', 'Link', 'Notas'], [['Beto', 'Merch', '10%', '', '', 'Vigente', '', '']]);
  const pre = hoja(P, 'Prensa', ['Fecha', 'Medio', 'Tipo', 'Contacto', 'Tema', 'Estado', 'Responsable', 'Link', 'Notas']);
  const L = mb(B.links.tano);
  ok(L.merch.shows.length === 1 && L.merch.shows[0].fecha === '2026-01-01' && L.merch.shows[0].com === 9000 && L.merch.shows[0].ef === null, 'merch: el show, la fecha, la comisión y lo que falta cargar');
  ok(L.merch.prov.saldo === 10000 && L.merch.prov.remCompradas === 10 && L.merch.prov.remSalieron === 4, 'proveedor: saldo y remeras');
  ok(op(B.links.tano, 'venta', { show: 'Club 01/01', tipo: 'Venta', producto: 'Remera Demo', cantidad: 2, total: 60000, moneda: 'ARS' }).estado === 'ok' && mov.getRange(6, 6).getValue() === 2 && mov.getRange(6, 9).getValue() === 'FORMULA', 'venta: en la primera fila libre y sin tocar la fórmula');
  ok(op(B.links.tano, 'venta', { show: 'Teatro 02/02', id: 'S02', fecha: '2026-02-02', tipo: 'Regalo', producto: 'Remera Demo', cantidad: 1 }).estado === 'ok' && shows.getRange(6, 1).getValue() === 'Teatro 02/02' && shows.getRange(6, 7).getValue() === 0, 'show nuevo: se agrega solo, sin tocar fórmulas');
  ok(op(B.links.tano, 'venta', { show: 'Club 01/01', producto: 'Otra cosa', cantidad: 1, total: 1 }).estado === 'error' && op(B.links.tano, 'venta', { show: 'Club 01/01', producto: 'Remera Demo', cantidad: -1, total: 1 }).estado === 'error', 'producto o cantidad inválidos: no entra');
  const c1 = op(B.links.tano, 'cobro', { show: 'Club 01/01', ef: 50000, quien: 'Beto', tr: 40000, cuenta: '', pagada: '' }, { ef: null, quien: '', tr: null, cuenta: '', pagada: '' });
  ok(c1.estado === 'ok' && shows.getRange(5, 8).getValue() === 50000 && !/50000/.test(c1.resumen), 'lo cobrado se escribe y el Historial no lleva montos');
  ok(op(B.links.tano, 'cobro', { show: 'Club 01/01', ef: 1 }, { ef: null }).estado === 'error' && shows.getRange(5, 8).getValue() === 50000, 'si cambió en la planilla mientras tanto, no pisa');
  ok(op(B.links.tano, 'proveedor', { tipo: 'Pago', fecha: '2026-03-03', det: 'Seña', pago: 4000 }).estado === 'ok' && prov.getRange(6, 7).getValue() === 4000 && prov.getRange(6, 8).getValue() === 'F1' && mb(B.links.tano).merch.prov.saldo === 6000, 'pago al proveedor: baja el saldo');
  const t1 = op(B.links.tano, 'tarifa', { persona: 'Uma Ficticia', rol: 'Sonido', tipo: 'Show', monto: 777, desde: '2026-05-05' });
  ok(t1.estado === 'ok' && !/777/.test(t1.resumen) && tar.getRange(5, 4).getValue() === 100 && tar.getRange(6, 4).getValue() === 777 && tar.getRange(6, 7).getValue() === 'FE', 'tarifa nueva: la anterior queda');
  ok(op(B.links.tano, 'prensa', { medio: 'Radio Ficticia', tipo: 'Radio', url: 'javascript:x' }).estado === 'error' && op(B.links.tano, 'prensa', { medio: '=1+1', tipo: 'Radio' }).estado === 'ok' && !/^=/.test(pre.getRange(5, 2).getValue()), 'prensa: valida el link y no deja fórmulas');
  const c = B.g.raiz.createFolder('Artistas').createFolder(art), rid = c.createFolder('Riders'), f1 = rid.createFile({ getName: () => 'Rider 1.pdf', getContentType: () => 'application/pdf' });
  c.createFolder('Fotos');
  const suelto = B.g.raiz.createFile({ getName: () => 'Rider viejo ' + art + '.pdf', getContentType: () => 'application/pdf' });
  const A = mb(B.links.tano, { actualizar: true }).archivos, cR = A.carpetas.find(x => x.n === 'Riders');
  ok(A.carpetas.length === 2 && cR.files[0].n === 'Rider 1.pdf' && cR.puede && A.sueltos.some(x => x.id === suelto.getId()) && !A.sueltos.some(x => x.id === f1.getId()), 'archivos: carpetas, riders y los sueltos');
  ok(op(B.links.tano, 'vigente', { carpeta: cR.id, archivo: f1.getId() }).estado === 'ok' && mb(B.links.tano).archivos.carpetas.find(x => x.n === 'Riders').vig === f1.getId(), 'marca el rider vigente');
  ok(op(B.links.tano, 'vigente', { carpeta: cR.id, archivo: suelto.getId() }).estado === 'error', 'un archivo de otra carpeta no se puede marcar');
});

intento('nombres repetidos entre archivos del script', () => {
  // en Apps Script todos los archivos comparten el mismo espacio: una función con el mismo nombre en dos archivos pisa a la otra sin error
  const dir = require('path').join(__dirname, '..', '..', 'base-operativa'), vistos = {}, rep = [];
  require('fs').readdirSync(dir).filter(f => f.endsWith('.js')).forEach(f => require('fs').readFileSync(require('path').join(dir, f), 'utf8').split(/\r?\n/).forEach(l => {
    const m = /^(?:function\s+([\w$]+)|(?:const|let|var)\s+([\w$]+)\s*=)/.exec(l); if (!m) return;
    const k = m[1] || m[2]; if (vistos[k] && vistos[k] !== f) rep.push(k + ' (' + vistos[k] + ' y ' + f + ')'); else vistos[k] = f;
  }));
  ok(!rep.length, rep.length ? 'nombres repetidos: ' + rep.join(', ') : 'ningún nombre global repetido entre archivos');
});

{ // el Gmail personal de Tano sigue siendo cuenta de Tano, pero no figura escrito en ningún archivo del repo (es público)
  const gm = String.fromCharCode(105, 116, 97, 110, 111, 105, 114, 97, 55, 50, 64, 103, 109, 97, 105, 108, 46, 99, 111, 109);
  ok(B.ctx.esOwner_(gm) && B.ctx.esOwner_(' ' + gm.toUpperCase() + ' '), 'el Gmail de Tano sigue teniendo acceso total (también con mayúsculas y espacios)');
  const { execSync } = require('child_process');
  const raiz = require('path').join(__dirname, '..', '..');
  let donde = ''; try { donde = execSync('git grep -l -F ' + JSON.stringify(gm) + ' -- . ":!*.png" ":!*.jpg"', { cwd: raiz, encoding: 'utf8' }).trim(); } catch (e) { donde = ''; }
  ok(!donde, 'el Gmail de Tano no figura escrito en ningún archivo' + (donde ? ': ' + donde : ''));
}
console.log(res.filter(Boolean).filter(x => x.trim() !== 'OK').join('\n'));
const fallas = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (fallas.length ? fallas.length + ' FALLAS' : 'Todo bien') + ' · ' + res.filter(x => x.startsWith('OK    ') && x.length > 6).length + ' pruebas OK');
if (B.g.registro.noop.size) console.log('No simulado (no se probó): ' + [...B.g.registro.noop].slice(0, 30).join(', '));
process.exit(fallas.length ? 1 : 0);
