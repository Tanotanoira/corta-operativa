/* Setlist por show (B2): tarjeta arriba de la Hoja, editor (pegar lista, ↑↓, bis, copiar de otro show) y PDF como el de la banda:
 * A4, Helvetica/Arial Bold en mayúsculas, encabezado "ARTISTA EN CIUDAD DD/MM" y "1 / 2" con raya, canciones grandes numeradas 01., 02.…
 * Se guarda entero en la Base (Setlists.js) con la cola de siempre: anda sin señal. */
function setlistDe(id) {
  let x = ((S.datos && S.datos.setlists) || {})[id] || { rev: '', canciones: [] };
  S.cola.forEach(o => { if (o.op.tipo === 'setlist' && o.op.show === id) x = { rev: o.op.uid, canciones: o.op.canciones, pend: true }; });
  return x;
}
/** Shows del mismo artista con setlist, el más reciente primero (para copiar). */
function setlistsParaCopiar(f) {
  return S.datos.fechas.filter(g => g.id !== f.id && g.artista === f.artista && setlistDe(g.id).canciones.length)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
}
const slTitulo = (f) => { const d = fechaDe(f.fecha); return (f.artista + (f.ciudad ? ' en ' + f.ciudad : '') + (d ? ' ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') : '')).toUpperCase(); };
const slNum = k => String(k + 1).padStart(2, '0') + '.';

function cardSetlist(f) {
  if (S.slEd && S.slEd.show === f.id) return editorSetlist(f);
  const x = setlistDe(f.id), cs = x.canciones;
  let h = '<h2 class="sec">Setlist</h2><div class="card setlist">';
  if (!cs.length) {
    const otro = setlistsParaCopiar(f)[0];
    return h + '<div class="t2">Todavía no hay setlist para este show.</div><div class="accesos" style="margin-top:10px"><button class="btn p" data-sl="editar">Cargar setlist</button>' +
      (otro ? '<button class="btn" data-sl="copiar" data-de="' + esc(otro.id) + '">Copiar el de ' + esc(otro.venue || otro.id) + ' ' + dm(otro) + '</button>' : '') + '</div></div>';
  }
  let bisYa = false;
  h += '<ol class="sl-lista">' + cs.map((c, k) => { const raya = c.bis && !bisYa; if (c.bis) bisYa = true; return (raya ? '<li class="sl-bis" aria-hidden="true"><span>Bis</span></li>' : '') + '<li><b>' + slNum(k) + '</b> ' + esc(c.t) + '</li>'; }).join('') + '</ol>' +
    (x.pend ? '<div class="t2">⏳ sin subir</div>' : '') +
    '<div class="accesos" style="margin-top:10px"><button data-sl="editar">Editar</button><button data-sl="pdf">Compartir PDF</button><button data-sl="texto">Copiar setlist</button></div></div>';
  return h;
}

function editorSetlist(f) {
  const e = S.slEd, cs = e.canciones, otros = setlistsParaCopiar(f);
  let h = '<h2 class="sec">Setlist · editar</h2><div class="card setlist">' +
    '<label for="slPegar">Pegar lista <span class="opc">(una canción por renglón; reemplaza la de abajo)</span></label><textarea id="slPegar" rows="4" placeholder="Descansar&#10;Cable a tierra&#10;…"></textarea>' +
    '<div class="accesos" style="margin:8px 0 12px"><button data-sl="pegar">Usar esta lista</button>' + (otros.length ? '<select id="slDe" aria-label="Copiar de otro show">' + otros.map(g => '<option value="' + esc(g.id) + '">' + esc((g.venue || g.id) + ' ' + dm(g)) + '</option>').join('') + '</select><button data-sl="copiarDe">Copiar de ese show</button>' : '') + '</div>';
  h += cs.length ? '<ol class="sl-ed">' + cs.map((c, k) => '<li><span class="n">' + slNum(k) + '</span><input data-slt="' + k + '" value="' + esc(c.t) + '" aria-label="Canción ' + (k + 1) + '">' +
    '<label class="bis"><input type="checkbox" data-slb="' + k + '"' + (c.bis ? ' checked' : '') + '> bis</label>' +
    '<button class="ic" data-sl="sube" data-k="' + k + '" aria-label="Subir"' + (k ? '' : ' disabled') + '>↑</button><button class="ic" data-sl="baja" data-k="' + k + '" aria-label="Bajar"' + (k < cs.length - 1 ? '' : ' disabled') + '>↓</button>' +
    '<button class="ic" data-sl="saca" data-k="' + k + '" aria-label="Sacar">×</button></li>').join('') + '</ol>' : '<div class="t2">Sin canciones todavía.</div>';
  h += '<button class="btn s" data-sl="suma" style="margin-top:8px">+ Canción</button><div class="t2" style="margin-top:8px">"bis": desde esa canción va separado con una raya.</div>' +
    '<div class="accesos" style="margin-top:12px"><button data-sl="cancelar">Cancelar</button><button class="pri" data-sl="guardar">Guardar</button></div></div>';
  return h;
}

const slDeTexto = t => String(t || '').split(/\r?\n/).map(l => l.replace(/^\s*(\d{1,2}[.)-]?\s+)/, '').trim()).filter(l => l && !/^[-–—_=*]{2,}$/.test(l))
  .reduce((a, l) => { if (/^bis:?$/i.test(l)) { a.bis = true; return a; } a.xs.push({ t: l, bis: a.bis }); return a; }, { xs: [], bis: false }).xs;

/** Páginas del PDF: como mucho 9 canciones y el alto que entra (un título largo ocupa dos renglones). */
function slPaginas(doc, cs) {
  const pags = []; let p = [], alto = 0;
  cs.forEach((c, k) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(36);
    const ls = doc.splitTextToSize(limpio(c.t).toUpperCase(), 470), h = 61 + (ls.length - 1) * 31 + (c.bis && (!k || !cs[k - 1].bis) ? 34 : 0);
    if (p.length && (p.length >= 9 || alto + h > 600)) { pags.push(p); p = []; alto = 0; }
    p.push({ k: k, ls: ls, raya: c.bis && (!k || !cs[k - 1].bis) }); alto += h;
  });
  if (p.length) pags.push(p);
  return pags;
}

async function setlistPdf(f, soloDoc) {
  await Promise.all([cargarJs('/vendor/jspdf.umd.min.js', () => window.jspdf)]);
  const cs = setlistDe(f.id).canciones, { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'pt', format: 'a4', compress: !soloDoc });
  const W = 595.28, H = 841.89, M = 32, tit = limpio(slTitulo(f)), pags = slPaginas(doc, cs);
  pags.forEach((p, n) => {
    if (n) doc.addPage();
    doc.setTextColor(0, 0, 0); doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
    doc.text(tit, M, 42); doc.text((n + 1) + ' / ' + pags.length, W - M, 42, { align: 'right' });
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.8); doc.line(M, 51, W - M, 51);
    // bloque centrado: ancho de la canción más larga y alto total
    doc.setFontSize(36); const anchoT = Math.max(...p.map(x => Math.max(...x.ls.map(l => doc.getTextWidth(l)))));
    const bloqueW = 58 + anchoT, x0 = Math.max(M + 10, (W - bloqueW) / 2);
    const altoB = p.reduce((a, x) => a + 61 + (x.ls.length - 1) * 31 + (x.raya ? 34 : 0), 0) - 25;
    let y = Math.max(110, 51 + (H - 51 - altoB) / 2 - 40);
    p.forEach(x => {
      if (x.raya) { doc.setLineWidth(1.5); doc.line(x0, y + 4, x0 + bloqueW, y + 4); y += 34; }
      doc.setFontSize(27); doc.text(slNum(x.k), x0 + 46, y + 30, { align: 'right' });
      doc.setFontSize(36); x.ls.forEach((l, i) => doc.text(l, x0 + 58, y + 30 + i * 31));
      y += 61 + (x.ls.length - 1) * 31;
    });
  });
  doc.setProperties({ title: 'Setlist ' + tit, author: 'Corta Producciones' });
  if (soloDoc) return doc;
  const nombre = ('Setlist ' + tit).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() + '.pdf', blob = doc.output('blob');
  try {
    const file = new File([blob], nombre, { type: 'application/pdf' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: nombre }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

function setlistTexto(f) {
  let bisYa = false;
  return '*' + slTitulo(f) + '*\n' + setlistDe(f.id).canciones.map((c, k) => { const r = c.bis && !bisYa ? '— BIS —\n' : ''; if (c.bis) bisYa = true; return r + slNum(k) + ' ' + c.t; }).join('\n');
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-sl]'); if (!t || !S.datos) return;
  const f = S.datos.fechas.find(x => x.id === S.show); if (!f) return;
  const a = t.dataset.sl, e = S.slEd, k = +t.dataset.k;
  const leer = () => { if (!e) return; document.querySelectorAll('[data-slt]').forEach(i => { e.canciones[+i.dataset.slt].t = i.value; }); document.querySelectorAll('[data-slb]').forEach(i => { e.canciones[+i.dataset.slb].bis = i.checked; }); };
  if (a === 'editar') { const x = setlistDe(f.id); S.slEd = { show: f.id, base: x.rev, canciones: x.canciones.map(c => Object.assign({}, c)) }; render(); return; }
  if (a === 'copiar') { const x = setlistDe(f.id); S.slEd = { show: f.id, base: x.rev, canciones: setlistDe(t.dataset.de).canciones.map(c => Object.assign({}, c)) }; render(); toast('Copiado. Revisalo y tocá Guardar.'); return; }
  if (a === 'pdf') { t.disabled = true; try { await setlistPdf(f); } catch (err) { console.error(err); toast('No se pudo armar el PDF.'); } t.disabled = false; return; }
  if (a === 'texto') { const s = setlistTexto(f); try { await navigator.clipboard.writeText(s); toast('Setlist copiado.'); } catch (err) { prompt('Copiá el setlist:', s); } return; }
  if (!e) return;
  leer();
  if (a === 'pegar') { const xs = slDeTexto(($('#slPegar') || {}).value); if (!xs.length) { toast('Pegá al menos una canción.'); return; } e.canciones = xs; render(); return; }
  if (a === 'copiarDe') { const id = ($('#slDe') || {}).value; if (id) { e.canciones = setlistDe(id).canciones.map(c => Object.assign({}, c)); render(); } return; }
  if (a === 'sube' && k > 0) { const c = e.canciones; [c[k - 1], c[k]] = [c[k], c[k - 1]]; render(); return; }
  if (a === 'baja' && k < e.canciones.length - 1) { const c = e.canciones; [c[k + 1], c[k]] = [c[k], c[k + 1]]; render(); return; }
  if (a === 'saca') { e.canciones.splice(k, 1); render(); return; }
  if (a === 'suma') { e.canciones.push({ t: '', bis: e.canciones.length ? e.canciones[e.canciones.length - 1].bis : false }); render(); const is = document.querySelectorAll('[data-slt]'); if (is.length) is[is.length - 1].focus(); return; }
  if (a === 'cancelar') { S.slEd = null; render(); return; }
  if (a === 'guardar') {
    const cs = e.canciones.map(c => ({ t: c.t.replace(/\s+/g, ' ').trim(), bis: !!c.bis })).filter(c => c.t);
    S.slEd = null;
    await encolar({ uid: uid(), tipo: 'setlist', show: f.id, base: e.base, canciones: cs }, f.id + ' · setlist (' + cs.length + ' canciones)');
  }
});
