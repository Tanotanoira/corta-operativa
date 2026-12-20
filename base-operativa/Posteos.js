/** Posteos programados (redes): calendario propio, aparte del de las fechas.
 *  - Pestaña "Posteos" de la Base (encabezados en la fila 1): un posteo por fila con día, hora, cuenta, formato, copy,
 *    colaboradores, responsable de publicarlo, estado, show relacionado (opcional), imágenes y notas.
 *  - Las imágenes van a la carpeta "Posteos (app)" (junto a la Base), compartida con el equipo. La miniatura queda en
 *    una columna oculta para verla en la app sin señal.
 *  - Lo ve y carga todo el equipo. Editan o borran Tano, quien lo cargó o el responsable; "Publicado" lo marca cualquiera.
 *  - Mail diario (enviarRecordatorios): a cada responsable, los posteos de hoy y de mañana que siguen sin publicar.
 */
const POST = {
  hoja: 'Posteos',
  carpeta: 'Posteos (app)',
  enc: ['ID', 'Fecha', 'Hora', 'Cuenta', 'Formato', 'Copy', 'Colaboradores', 'Responsable', 'Estado', 'Show', 'Imágenes', 'Material', 'Link publicado', 'Notas', 'Cargado por', 'Creado', 'Última modificación', 'Rev', 'Miniatura', 'Anuncio'], // Anuncio (Sí): al publicarlo se marca Anunciado en el show (va al final: columnas nuevas siempre al final)
  formatos: ['Post', 'Carrusel', 'Reel', 'Historia'],
  estados: ['Programado', 'Publicado', 'Cancelado'],
  editables: ['Fecha', 'Hora', 'Cuenta', 'Formato', 'Copy', 'Colaboradores', 'Responsable', 'Show', 'Material', 'Notas', 'Anuncio'],
  maxImg: 10,
  diasAtras: 7,     // la app baja lo de la última semana y todo lo que viene
  diasMini: 45      // miniaturas: hasta 45 días para adelante
};
// campo de la app ↔ columna
const POST_CAMPO = { fecha: 'Fecha', hora: 'Hora', cuenta: 'Cuenta', formato: 'Formato', copy: 'Copy', colab: 'Colaboradores', resp: 'Responsable', show: 'Show', material: 'Material', notas: 'Notas', anuncio: 'Anuncio' };

function hojaPosteos_(ss) {
  let h = ss.getSheetByName(POST.hoja);
  if (h) { // pestaña vieja: le faltan las columnas nuevas del final
    const n = POST.enc.length, ya = h.getRange(1, 1, 1, Math.max(h.getLastColumn(), 1)).getDisplayValues()[0];
    if (ya.length < n || !String(ya[n - 1] || '').trim()) { if (h.getMaxColumns() < n) h.insertColumnsAfter(h.getMaxColumns(), n - h.getMaxColumns()); h.getRange(1, n).setValue(POST.enc[n - 1]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff'); }
    return h;
  }
  h = ss.insertSheet(POST.hoja);
  const n = POST.enc.length, c = nm => POST.enc.indexOf(nm) + 1;
  h.getRange(1, 1, 1, n).setValues([POST.enc]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  h.setFrozenRows(1);
  h.getRange(2, c('Fecha'), h.getMaxRows() - 1, 1).setNumberFormat('dd/mm/yyyy');
  ['Hora', 'Copy', 'Colaboradores', 'Imágenes', 'Notas', 'Miniatura'].forEach(nm => h.getRange(2, c(nm), h.getMaxRows() - 1, 1).setNumberFormat('@'));
  h.getRange(2, c('Formato'), h.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(POST.formatos, true).setAllowInvalid(true).build());
  h.getRange(2, c('Estado'), h.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(POST.estados, true).setAllowInvalid(false).build());
  h.getRange(2, c('Copy'), h.getMaxRows() - 1, 1).setWrap(true);
  h.setColumnWidth(c('Copy'), 360); h.setColumnWidth(c('Imágenes'), 240);
  h.hideColumns(c('Rev')); h.hideColumns(c('Miniatura'));
  return h;
}

/** [{fila, id, fecha (aaaa-mm-dd), ...}] */
function leerPosteos_(ss) {
  const h = ss.getSheetByName(POST.hoja); if (!h) return [];
  const n = h.getLastRow() - 1; if (n < 1) return [];
  const enc = h.getRange(1, 1, 1, h.getLastColumn()).getDisplayValues()[0].map(x => x.trim());
  const rg = h.getRange(2, 1, n, enc.length), vals = rg.getValues(), disp = rg.getDisplayValues();
  const out = [];
  vals.forEach((v, k) => {
    const g = nm => { const c = enc.indexOf(nm); return c < 0 ? '' : String(disp[k][c] || '').trim(); };
    const id = g('ID'); if (!id) return;
    const f = v[enc.indexOf('Fecha')];
    out.push({
      fila: k + 2, id: id, fecha: f instanceof Date ? Utilities.formatDate(f, APP.tz, 'yyyy-MM-dd') : '', hora: g('Hora'), cuenta: g('Cuenta'), formato: g('Formato'),
      copy: String(v[enc.indexOf('Copy')] || ''), colab: g('Colaboradores'), resp: g('Responsable'), estado: g('Estado') || 'Programado', show: g('Show'),
      imgs: g('Imágenes').split(/\s*\n\s*/).filter(Boolean), material: g('Material'), link: g('Link publicado'), notas: String(v[enc.indexOf('Notas')] || ''),
      quien: g('Cargado por'), rev: Number(g('Rev')) || 0, mini: g('Miniatura'), anuncio: g('Anuncio') === 'Sí'
    });
  });
  return out;
}

/** Lo que baja a la app: la última semana y todo lo que viene (sin fecha también). */
function posteosApp_(ss) {
  const hoy = Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd');
  const desde = Utilities.formatDate(new Date(Date.now() - POST.diasAtras * 86400000), APP.tz, 'yyyy-MM-dd');
  const hasta = Utilities.formatDate(new Date(Date.now() + POST.diasMini * 86400000), APP.tz, 'yyyy-MM-dd');
  return leerPosteos_(ss)
    .filter(p => !p.fecha || p.fecha >= desde || (p.estado === 'Programado' && p.fecha < hoy)) // lo atrasado sin publicar sigue apareciendo
    .map(p => { const o = Object.assign({}, p); delete o.fila; if (!(o.fecha && o.fecha >= desde && o.fecha <= hasta)) o.mini = ''; return o; })
    .sort((a, b) => ((a.fecha || '9999') + a.hora).localeCompare((b.fecha || '9999') + b.hora));
}

function siguientePosteo_(ps) { let m = 0; ps.forEach(p => { const x = /^P(\d+)$/i.exec(p.id); if (x) m = Math.max(m, +x[1]); }); return 'P' + String(m + 1).padStart(2, '0'); }

const puedeEditarPost_ = (yo, p) => yo.esTano || [p.quien, p.resp].some(n => n && n.toLowerCase() === yo.nombre.toLowerCase());

/** Valor de la app → celda. */
function valorPost_(campo, v) {
  if (campo === 'fecha') return fechaAlta_(v);
  if (campo === 'hora') { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? String(+m[1]).padStart(2, '0') + ':' + m[2] : ''; }
  if (campo === 'anuncio') return v === true || v === 'true' || v === 'Sí' ? 'Sí' : '';
  if (campo === 'copy' || campo === 'notas') return textoCelda_(String(v || '').slice(0, 5000));
  return textoCelda_(txtAlta_(v, 300));
}

function carpetaPosteos_() {
  const raiz = DriveApp.getFileById(BASE_ID).getParents().next();
  const it = raiz.getFoldersByName(POST.carpeta), c = it.hasNext() ? it.next() : raiz.createFolder(POST.carpeta);
  try { // el equipo puede abrir y bajar las imágenes para postear
    const ya = c.getEditors().map(u => u.getEmail().toLowerCase());
    equipo_(base_()).forEach(p => { if (p.mail && ya.indexOf(p.mail) < 0) { try { c.addEditor(p.mail); } catch (e) {} } });
  } catch (e) { console.error(e); }
  return c;
}

/** Posteo por ID o por id provisorio de la app. */
function buscarPost_(ss, ref) {
  const id = /^P\d+$/i.test(ref || '') ? ref : idDeCid_(ref);
  return id ? leerPosteos_(ss).find(p => p.id === id) || null : null;
}

/** op.tipo 'posteo': accion crear {cid, datos} | editar {post, base (rev), cambios} | estado {post, v, link} | borrar {post} */
function opPosteo_(yo, op) {
  const ss = base_(), h = hojaPosteos_(ss), c = nm => POST.enc.indexOf(nm) + 1, ahora = new Date();
  if (op.accion === 'crear') {
    const ya = idDeCid_(op.cid); if (ya) return { estado: 'ok', id: ya, resumen: 'Posteo ' + ya + ' (ya estaba cargado)' };
    const d = op.datos || {}, ps = leerPosteos_(ss), id = siguientePosteo_(ps), fila = Math.max(h.getLastRow() + 1, 2);
    const fila1 = POST.enc.map(nm => '');
    Object.keys(POST_CAMPO).forEach(k => { if (d[k] != null) fila1[c(POST_CAMPO[k]) - 1] = valorPost_(k, d[k]); });
    fila1[c('ID') - 1] = id; fila1[c('Estado') - 1] = 'Programado';
    if (POST.formatos.indexOf(d.formato) < 0) fila1[c('Formato') - 1] = 'Post';
    fila1[c('Cargado por') - 1] = yo.nombre; fila1[c('Creado') - 1] = ahora; fila1[c('Última modificación') - 1] = ahora; fila1[c('Rev') - 1] = 1;
    h.getRange(fila, 1, 1, POST.enc.length).setValues([fila1]);
    guardarCid_(op.cid, id);
    return { estado: 'ok', id: id, resumen: 'Posteo nuevo ' + id + ' · ' + (d.cuenta || '') + ' · ' + (d.fecha || 'sin fecha') + (d.hora ? ' ' + d.hora : '') };
  }
  const p = buscarPost_(ss, op.post);
  if (!p) return op.accion === 'borrar' ? { estado: 'ok', resumen: 'Borrar posteo ' + op.post + ': ya no estaba' } : { estado: 'error', msg: 'No encuentro el posteo ' + op.post };
  const marca = () => { h.getRange(p.fila, c('Última modificación')).setValue(ahora); h.getRange(p.fila, c('Rev')).setValue(p.rev + 1); };
  if (op.accion === 'estado') {
    if (POST.estados.indexOf(op.v) < 0) return { estado: 'error', msg: 'Estado desconocido' };
    h.getRange(p.fila, c('Estado')).setValue(op.v);
    if (op.link != null) h.getRange(p.fila, c('Link publicado')).setValue(textoCelda_(txtAlta_(op.link, 500)));
    marca();
    return { estado: 'ok', resumen: p.id + ' → ' + op.v, antes: p.estado };
  }
  if (!puedeEditarPost_(yo, p)) return { estado: 'error', msg: 'Lo cambian Tano, quien lo cargó (' + (p.quien || '?') + ') o el responsable' };
  if (op.accion === 'editar') {
    if (op.base != null && Number(op.base) !== p.rev) { const a = Object.assign({}, p); delete a.fila; delete a.mini; return { estado: 'conflicto', msg: 'Mientras tanto alguien cambió el posteo ' + p.id + '.', actual: a }; }
    const cambios = op.cambios || {}, antes = [];
    Object.keys(cambios).forEach(k => {
      const col = POST_CAMPO[k]; if (!col || POST.editables.indexOf(col) < 0) return;
      antes.push(col + ': ' + String(p[k === 'colab' ? 'colab' : k] || '').slice(0, 60));
      h.getRange(p.fila, c(col)).setValue(valorPost_(k, cambios[k]));
    });
    marca();
    return { estado: 'ok', resumen: p.id + ' editado (' + Object.keys(cambios).join(', ') + ')', antes: antes.join(' · ') };
  }
  if (op.accion === 'borrar') { // como en Eliminados: no se borra, queda Cancelado con nota
    h.getRange(p.fila, c('Estado')).setValue('Cancelado');
    h.getRange(p.fila, c('Notas')).setValue([p.notas, 'Borrado desde la app por ' + yo.nombre + ' el ' + Utilities.formatDate(ahora, APP.tz, 'dd/MM HH:mm')].filter(Boolean).join('\n'));
    marca();
    return { estado: 'ok', resumen: 'Posteo ' + p.id + ' cancelado (borrado desde la app)', antes: p.estado };
  }
  return { estado: 'error', msg: 'Acción desconocida' };
}

/** op.tipo 'posteoImg': accion agregar {post, b64, mime, mini} | quitar {post, url}. Una imagen por cambio (pueden pesar). */
function opPosteoImg_(yo, op) {
  const ss = base_(), h = hojaPosteos_(ss), c = nm => POST.enc.indexOf(nm) + 1, p = buscarPost_(ss, op.post);
  if (!p) return { estado: 'error', msg: 'No encuentro el posteo ' + op.post + ' (¿se subió?)' };
  if (!puedeEditarPost_(yo, p)) return { estado: 'error', msg: 'Lo cambian Tano, quien lo cargó o el responsable' };
  let imgs = p.imgs.slice(), resumen;
  if (op.accion === 'quitar') {
    imgs = imgs.filter(u => u !== op.url); // el archivo queda en la carpeta: no se borra
    if (!imgs.length || p.imgs[0] === op.url) h.getRange(p.fila, c('Miniatura')).setValue(op.mini && op.mini.length < 45000 ? op.mini : '');
    resumen = p.id + ': − imagen';
  } else {
    if (imgs.some(u => u.indexOf('#' + op.uid.slice(0, 8)) >= 0)) return { estado: 'ok', resumen: 'Imagen ya subida' };
    if (imgs.length >= POST.maxImg) return { estado: 'error', msg: 'Hasta ' + POST.maxImg + ' imágenes por posteo' };
    if (!op.b64) return { estado: 'error', msg: 'Falta la imagen' };
    const ext = /png/.test(op.mime || '') ? '.png' : '.jpg';
    const nombre = p.id + ' · ' + (p.fecha || 'sin fecha') + ' · ' + (p.cuenta || 'posteo') + ' · ' + (imgs.length + 1) + ext;
    const f = carpetaPosteos_().createFile(Utilities.newBlob(Utilities.base64Decode(op.b64), op.mime || 'image/jpeg', nombre));
    imgs.push(f.getUrl() + '#' + op.uid.slice(0, 8)); // la marca evita duplicar si el cambio llega dos veces
    if (!p.mini && op.mini && op.mini.length < 45000) h.getRange(p.fila, c('Miniatura')).setValue(op.mini);
    resumen = p.id + ': + imagen (' + imgs.length + ')';
  }
  h.getRange(p.fila, c('Imágenes')).setValue(imgs.join('\n'));
  h.getRange(p.fila, c('Última modificación')).setValue(new Date()); h.getRange(p.fila, c('Rev')).setValue(p.rev + 1);
  return { estado: 'ok', resumen: resumen, imgs: imgs };
}

/** Mail diario: a cada responsable, sus posteos de hoy y mañana sin publicar (sin responsable: a Tano). */
function recordatoriosPosteos_(ss, mails) {
  const hoy = Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd'), man = Utilities.formatDate(new Date(Date.now() + 86400000), APP.tz, 'yyyy-MM-dd');
  const ps = leerPosteos_(ss).filter(p => p.estado === 'Programado' && (p.fecha === hoy || p.fecha === man));
  if (!ps.length) return;
  const por = {};
  ps.forEach(p => { const m = mails[(p.resp || '').toLowerCase()] || OWNER; (por[m] = por[m] || []).push(p); });
  const e = s => String(s || '').replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
  Object.keys(por).forEach(m => {
    const xs = por[m].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
    const bloque = p => '<div style="border-top:1px solid #ddd;padding:10px 0"><b>' + (p.fecha === hoy ? 'HOY' : 'Mañana') + (p.hora ? ' ' + e(p.hora) : '') + ' · ' + e(p.cuenta || 'Sin cuenta') + ' · ' + e(p.formato) + '</b> (' + e(p.id) + ')' +
      (p.resp ? '' : '<br><span style="color:#b3261e">Sin responsable asignado.</span>') +
      (p.colab ? '<br>Colaboradores: ' + e(p.colab) : '') +
      '<br><br><div style="white-space:pre-wrap;background:#f6f6f7;padding:10px;border-radius:8px">' + (e(p.copy) || '<i>Sin copy</i>') + '</div>' +
      (p.imgs.length ? '<br>' + p.imgs.map((u, k) => '<a href="' + e(u.split('#')[0]) + '">Imagen ' + (k + 1) + '</a>').join(' · ') : '<br><span style="color:#b3261e">Sin imagen cargada.</span>') +
      (p.material ? ' · <a href="' + e(p.material) + '">Material</a>' : '') + '</div>';
    MailApp.sendEmail({
      to: m,
      subject: '[Corta] Posteos: ' + xs.filter(p => p.fecha === hoy).length + ' hoy, ' + xs.filter(p => p.fecha === man).length + ' mañana',
      htmlBody: '<div style="font-family:Arial;font-size:14px;line-height:1.5">' + xs.map(bloque).join('') + '<br><a href="' + APP.url + '">Abrir la app</a> (sección Posteos) para copiar el copy y marcarlo publicado.</div>',
      name: 'Corta Producciones'
    });
  });
}
