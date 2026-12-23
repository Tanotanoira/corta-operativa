/** Bandas y seguros fijos desde la app (pedido de Tano, 22/12): cualquiera de Corta añade una banda con sus integrantes, y esas personas
 *  quedan fijas en el staff y en el seguro de todos los shows del artista, como La Grecia (Listas, columna D "Siempre van" → Fijos.js).
 *  - Añadir una banda nueva, o completar una que todavía no tiene integrantes: cualquiera del equipo.
 *    Cambiar una que ya los tiene: Tano, quien la cargó o quien tiene shows de ese artista (puedeBanda_).
 *  - Los datos los carga alguien de Corta, nunca cada músico por su cuenta: un error de tipeo en el DNI deja a esa persona sin entrar.
 *    Por eso se valida todo antes de escribir, y si algo está mal no se guarda nada.
 *  - Los DNI y nacimientos entran pero no vuelven a la app: solo se dice si están completos. Tampoco van al Historial.
 *  - Nunca pisa un dato ya cargado de una persona: completa lo vacío y, si el DNI no coincide, avisa.
 */
const BANDAF = { max: 20 };
const minus_ = s => String(s || '').trim().toLowerCase();

/** Filas de la Base de staff: [{fila, nombre, dni, nac, rol, tel, pais}] */
function staffFilas_(ss) {
  return staffConNacionalidad_(ss).map((r, k) => ({ fila: k + 2, nombre: String(r[0] || '').trim(), dni: String(r[1] || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(), nac: r[2], rol: String(r[3] || '').trim(), tel: String(r[4] || '').trim(), pais: String(r[8] || '').trim() })).filter(x => x.nombre);
}
function filaLista_(sh, art) {
  const n = sh.getLastRow() - 1, v = n > 0 ? sh.getRange(2, 1, n, 1).getDisplayValues() : [], k = v.findIndex(r => minus_(r[0]) === minus_(art));
  return k < 0 ? 0 : k + 2;
}
function editaBanda_(ss, yo, art, tieneFijos) {
  return !!yo.esTano || !tieneFijos || propsP_().getProperty('bandaCargo_' + minus_(art)) === minus_(yo.nombre) || puedeBanda_(ss, yo, art);
}

/** op 'bandas': [{artista, edita, fijos: [{n, rol, completo}]}]. Sin DNI ni nacimientos. */
function bandasApp_(yo) {
  const ss = base_(), sh = listasBase_(ss), n = sh.getLastRow() - 1, st = {}; if (n < 1) return { ok: true, bandas: [] };
  staffFilas_(ss).forEach(x => { st[minus_(x.nombre)] = x; });
  return { ok: true, bandas: listaArtistas_(ss).map(a => { const f = fijosDe_(a); return { artista: a, edita: editaBanda_(ss, yo, a, f.length > 0),
    fijos: f.map(x => { const s = st[minus_(x)] || {}; return { n: x, rol: s.rol || FIJOS.puestoSinRol, completo: !!(s.dni && s.nac && s.pais) }; }) }; }) };
}

/** Un integrante validado, o {campo, msg}. */
function integrante_(m) {
  const nombre = String(m.nombre || '').trim().replace(/\s+/g, ' '), pais = String(m.pais || '').trim().slice(0, 40), arg = /^argentin/i.test(pais) || !pais;
  const dni = String(m.dni || '').replace(/[\s.\-]/g, '').toUpperCase(), rol = String(m.rol || '').trim().slice(0, 40) || FIJOS.puestoSinRol, tel = String(m.tel || '').trim().slice(0, 30);
  if (!/^\S+ \S/.test(nombre) || nombre.length > 60 || /[,;=<>"\n]/.test(nombre)) return { campo: 'nombre', msg: (nombre || 'Un integrante') + ': poné nombre y apellido, sin comas.' };
  if (dni && !(arg ? /^\d{7,8}$/ : /^[A-Z0-9]{5,14}$/).test(dni)) return { campo: 'dni', msg: nombre + ': revisá el ' + (arg ? 'DNI (7 u 8 números).' : 'documento.') };
  let nac = null;
  if (m.nac) {
    const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.nac); nac = x ? new Date(+x[1], +x[2] - 1, +x[3]) : null;
    const edad = nac ? (Date.now() - nac.getTime()) / 31557600000 : -1;
    if (!nac || nac.getDate() !== +x[3] || edad < 10 || edad > 95) return { campo: 'nac', msg: nombre + ': revisá la fecha de nacimiento.' };
  }
  return { ok: true, nombre: nombre, dni: dni, nac: nac, pais: pais, rol: rol, tel: tel };
}

/** op sync 'banda': {artista, nueva, sumar: [{nombre, dni, nac, pais, rol, tel}], sacar: [nombres]} */
function opBanda_(yo, op) {
  const ss = base_(), sh = listasBase_(ss), art = String(op.artista || '').trim().replace(/\s+/g, ' ');
  if (art.length < 2 || art.length > 60 || /[=<>"\n]/.test(art)) return { estado: 'error', msg: 'Poné el nombre de la banda.' };
  let fila = filaLista_(sh, art); const nombreArt = fila ? sh.getRange(fila, 1).getDisplayValue().trim() : art, ya = fijosDe_(nombreArt);
  if (op.nueva && ya.length) return { estado: 'error', msg: nombreArt + ' ya está cargada con ' + ya.length + ' integrantes.' };
  if (!editaBanda_(ss, yo, nombreArt, ya.length > 0)) return { estado: 'error', msg: 'A ' + nombreArt + ' la cambian Tano, quien la cargó o quien tiene sus shows.' };
  // 1) validar todo
  const sumar = (Array.isArray(op.sumar) ? op.sumar : []).map(integrante_), mal = sumar.find(x => !x.ok), sacar = (Array.isArray(op.sacar) ? op.sacar : []).map(minus_);
  if (mal) return { estado: 'error', msg: mal.msg };
  if (sumar.some((x, k) => sumar.some((y, j) => j < k && (minus_(y.nombre) === minus_(x.nombre) || (x.dni && x.dni === y.dni))))) return { estado: 'error', msg: 'Hay un integrante repetido (nombre o DNI).' };
  const quedan = ya.filter(x => sacar.indexOf(minus_(x)) < 0), st = staffFilas_(ss), plan = [];
  for (const x of sumar) {
    const porDni = x.dni && st.find(s => s.dni === x.dni), porNom = st.find(s => minus_(s.nombre) === minus_(x.nombre));
    if (porDni && minus_(porDni.nombre) !== minus_(x.nombre)) return { estado: 'error', msg: 'El DNI de ' + x.nombre + ' ya está cargado a nombre de ' + porDni.nombre + '. Revisalo.' };
    if (porNom && porNom.dni && x.dni && porNom.dni !== x.dni) return { estado: 'error', msg: x.nombre + ' ya está en la Base de staff con otro DNI. Revisalo en la Base antes de seguir.' };
    plan.push({ x: x, s: porNom || null });
  }
  const lista = quedan.concat(sumar.map(x => x.nombre).filter(n => !quedan.some(q => minus_(q) === minus_(n))));
  if (!lista.length && !sacar.length) return { estado: 'error', msg: 'Sumá al menos un integrante.' };
  if (lista.length > BANDAF.max) return { estado: 'error', msg: 'Son demasiados: hasta ' + BANDAF.max + ' integrantes.' };
  // 2) escribir: personas y después la lista
  const bs = ss.getSheetByName('Base de staff'); let libre = bs.getLastRow() + 1;
  plan.forEach(({ x, s }) => {
    const f = s ? s.fila : libre++, poner = (col, v, fmt) => { if (!v) return; const c = bs.getRange(f, col); if (c.getDisplayValue().trim()) return; if (fmt) c.setNumberFormat(fmt); c.setValue(v); };
    if (!s) poner(1, x.nombre, '@');
    poner(2, x.dni, '@'); poner(3, x.nac, 'dd/mm/yyyy'); poner(4, x.rol); poner(5, x.tel, '@'); poner(NAC.col, x.pais);
    if (!s) { poner(7, 'Fijo'); poner(8, 'Integrante de ' + nombreArt + '. Cargado desde la app por ' + yo.nombre); }
  });
  if (!fila) { let k = sh.getLastRow(); while (k > 1 && !sh.getRange(k, 1).getDisplayValue().trim()) k--; fila = k + 1; sh.getRange(fila, 1).setValue(nombreArt); }
  if (sh.getRange('D1').getDisplayValue().trim() !== FIJOS.col) sh.getRange('D1').setValue(FIJOS.col);
  sh.getRange(fila, 4).setValue(lista.join(', '));
  if (!ya.length) propsP_().setProperty('bandaCargo_' + minus_(nombreArt), minus_(yo.nombre));
  SpreadsheetApp.flush(); FIJOS_CACHE_ = null;
  return { estado: 'ok', artista: nombreArt, resumen: 'Banda ' + nombreArt + ': ' + lista.length + ' fijos' + (sumar.length ? ' · sumó a ' + sumar.map(x => x.nombre).join(', ') : '') + (sacar.length ? ' · sacó a ' + ya.filter(x => sacar.indexOf(minus_(x)) >= 0).join(', ') : ''), antes: ya.join(', ') };
}
