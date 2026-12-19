/* Hoja de ruta en PDF, armada en el celu con el diseño de las HDR de Corta (la de La Grecia Rosario + Córdoba, dic 2026).
 * Una página por día, angosta y del alto justo; datos generales después del primer día y notas de producción después del último.
 * jsPDF y los logos se bajan recién la primera vez que se toca PDF y quedan guardados para usarlo sin señal. */
const HP = { W: 306, M: 20, osc: [17, 18, 22], rosa: [232, 23, 77], rosaF: [253, 232, 238], gris: [118, 118, 126], linea: [228, 228, 232], fondoT: [241, 241, 243], azul: [26, 86, 219], tx: [17, 18, 22] };
const MES3 = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const MES_L = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

function cargarJs(src, listo) {
  if (listo()) return Promise.resolve();
  return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('sin ' + src)); document.head.appendChild(s); });
}
// Helvetica del PDF solo tiene Latin-1 (+ comillas, guiones, viñeta): lo demás se cambia o se saca
const limpio = t => String(t || '').replace(/→|->/g, '›').replace(/←/g, '‹').replace(/[\u2018\u2019]/g, "'").replace(/\t/g, ' ')
  .replace(/[^\n\x20-\x7E\u00A0-\u00FF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, '');
const mapsUrl = d => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d);
const wazeUrl = d => 'https://waze.com/ul?navigate=yes&q=' + encodeURIComponent(d);
const telUrl = t => 'tel:' + String(t).replace(/[^\d+]/g, '');
/** "Radio Boing · Buscan a…" → la primera parte en negrita, como en la HDR. */
function conCabeza(t, sep) {
  t = limpio(t).trim(); if (!t) return [];
  const m = (sep || /^(.{1,48}?)(:\s| · |\. )/).exec(t);
  if (m) return [{ t: m[1] + (m[2].trim() === ':' ? ':' : ''), b: 1 }, { t: (m[2].trim() === ':' ? ' ' : m[2]) + t.slice(m[0].length) }];
  return t.length <= 32 ? [{ t: t, b: 1 }] : [{ t: t }];
}
const links = dir => dir ? [{ t: ' ' }, { t: 'Google Maps', u: mapsUrl(dir) }, { t: ' · ' }, { t: 'Waze', u: wazeUrl(dir) }] : [];

/** Lienzo: con doc = null solo mide (para saber el alto de la página); con doc dibuja. */
function lienzo(doc, medidor) {
  const D = doc || medidor, W = HP.W, M = HP.M;
  const c = { y: 0, dib: !!doc };
  const fuente = (b, tam, col) => { D.setFont('helvetica', b ? 'bold' : 'normal'); D.setFontSize(tam); if (doc && col) doc.setTextColor.apply(doc, col); };
  c.rect = (x, y, w, h, col, r) => { if (!doc) return; doc.setFillColor.apply(doc, col); r ? doc.roundedRect(x, y, w, h, r, r, 'F') : doc.rect(x, y, w, h, 'F'); };
  c.texto = (t, x, y, o) => { if (doc) doc.text(t, x, y, o || {}); };
  c.ancho = (t, b, tam, esp) => { fuente(b, tam); return D.getTextWidth(t) + (esp || 0) * Math.max(0, t.length - 1); };
  /** Párrafo con partes en negrita y links; devuelve el alto usado. */
  c.rico = (partes, x, y, ancho, tam, lh, col) => {
    const pal = [];
    partes.forEach(p => (p.u ? [String(p.t)] : String(p.t).split(/(\s+)/)).forEach(w => { if (w) pal.push({ t: w, b: p.b, u: p.u, col: p.col }); })); // un link no se corta
    const lineas = [[]]; let usado = 0;
    pal.forEach(w => {
      if (w.t.indexOf('\n') >= 0) { w.t.split('\n').slice(1).forEach(() => lineas.push([])); usado = 0; return; }
      const a = c.ancho(w.t, w.b, tam);
      if (/^\s+$/.test(w.t)) { if (lineas[lineas.length - 1].length) { lineas[lineas.length - 1].push({ t: ' ', a: a }); usado += a; } return; }
      if (usado + a > ancho && usado > 0) { const l = lineas[lineas.length - 1]; while (l.length && l[l.length - 1].t === ' ') l.pop(); lineas.push([]); usado = 0; }
      lineas[lineas.length - 1].push(Object.assign({ a: a }, w)); usado += a;
    });
    lineas.forEach((l, i) => {
      let xx = x; const yy = y + tam * 0.82 + i * lh;
      l.forEach(w => {
        if (doc && w.t !== ' ') {
          fuente(w.b, tam, w.u ? HP.azul : (w.col || col || HP.tx)); doc.text(w.t, xx, yy);
          if (w.u) { doc.setDrawColor.apply(doc, HP.azul); doc.setLineWidth(0.4); doc.line(xx, yy + 1.2, xx + w.a, yy + 1.2); doc.link(xx - 1, yy + 3, w.a + 2, -(tam + 6), { url: w.u }); }
        }
        xx += w.a;
      });
    });
    return lineas.length * lh;
  };
  c.parrafo = (partes, tam, lh, despues, col) => { c.y += c.rico(partes, M, c.y, W - 2 * M, tam || 7.4, lh || 10, col) + (despues === undefined ? 6 : despues); };
  c.seccion = t => {
    c.rect(M, c.y, W - 2 * M, 18, HP.osc, 5); fuente(1, 6.3, [255, 255, 255]); c.texto(limpio(t).toUpperCase(), M + 10, c.y + 11.6, { charSpace: 1.6 }); c.y += 28;
  };
  c.pastilla = t => {
    t = limpio(t).toUpperCase(); const a = c.ancho(t, 1, 6.6, 0.5) + 20;
    c.rect(M, c.y, a, 15, HP.rosa, 7.5); fuente(1, 6.6, [255, 255, 255]); c.texto(t, M + 10, c.y + 10.1, { charSpace: 0.5 }); c.y += 24;
  };
  c.titulo = (t, tam, col) => { fuente(1, tam, col || HP.tx); const ls = D.splitTextToSize(limpio(t).toUpperCase(), W - 2 * M); ls.forEach((l, i) => c.texto(l, M, c.y + tam * 0.8 + i * tam * 1.08)); c.y += ls.length * tam * 1.08; };
  c.imprescindible = t => {
    fuente(1, 7.4); const ls = D.splitTextToSize('IMPRESCINDIBLE: ' + limpio(t).toUpperCase(), W - 2 * M - 18), h = ls.length * 10 + 14;
    c.rect(M, c.y, W - 2 * M, h, HP.rosaF, 4); fuente(1, 7.4, HP.rosa); ls.forEach((l, i) => c.texto(l, M + 9, c.y + 13 + i * 10)); c.y += h + 10;
  };
  /** Tabla de un bloque de horarios: HORA | título | DUR. */
  c.tabla = (b, ancla) => {
    const x1 = M + 5, x2 = M + 60, x3 = W - M - 5, anc = x3 - 30 - x2;
    c.rect(M, c.y, W - 2 * M, 16, HP.fondoT); fuente(1, 5.6, HP.gris);
    c.texto('HORA', x1, c.y + 10.4, { charSpace: 1.1 }); c.texto(limpio(b.titulo || 'Horarios').toUpperCase(), x2, c.y + 10.4, { charSpace: 1.1 }); c.texto('DUR.', x3, c.y + 10.4, { align: 'right', charSpace: 1.1 });
    c.y += 16;
    b.filas.forEach(r => {
      const partes = conCabeza(r.q || '');
      if (r.dir) { if (partes.length && !/[.:]\s*$/.test(partes[partes.length - 1].t)) partes.push({ t: '.' }); partes.push({ t: ' ' + limpio(r.dir) + '.' }); partes.push.apply(partes, links(r.dir)); }
      const h = Math.max(c.rico(partes, x2, c.y + 6, anc, 6.9, 9.2), 9.2) + 12;
      if (doc) {
        fuente(1, 6.8, HP.tx); doc.text(limpio(r.h || ''), x1, c.y + 6 + 6.9 * 0.82, { maxWidth: x2 - x1 - 6 });
        const du = durDe(r); if (du) { fuente(0, 6.4, HP.gris); doc.text(limpio(du), x3, c.y + 6 + 6.9 * 0.82, { align: 'right' }); }
        doc.setDrawColor.apply(doc, HP.linea); doc.setLineWidth(0.6); doc.line(M, c.y + h, W - M, c.y + h);
      }
      c.y += h;
    });
    c.y += ancla === false ? 0 : 14;
  };
  return c;
}

/** Arma y baja (o comparte) el PDF de la hoja de ruta del show o gira. */
async function pdfHoja(f, soloDoc) { // soloDoc: devuelve el PDF sin descargar (pruebas)
  try { await Promise.all([cargarJs('/vendor/jspdf.umd.min.js', () => window.jspdf), cargarJs('/hdrlogos.js', () => typeof HDR_LOGOS !== 'undefined')]); }
  catch (e) { toast('Para el primer PDF hace falta señal (se baja una sola vez).'); return; }
  const clave = claveHoja(f), dias = diasHoja(clave), g = (hojaVista(clave).general || {}).d, W = HP.W, M = HP.M;
  if (!dias.length && !g) { toast('La hoja de ruta está vacía.'); return; }
  const art = limpio(f.artista || 'Corta Producciones'), tit = limpio(tituloHoja(f));
  const fechas = dias.map(x => fechaDe(x.d.fecha)).filter(Boolean);
  const d0 = fechas[0], d1 = fechas[fechas.length - 1];
  const rango = !d0 ? '' : d0.getTime() === d1.getTime() ? d0.getDate() + ' DE ' + MES_L[d0.getMonth()] + ' ' + d0.getFullYear()
    : d0.getMonth() === d1.getMonth() && d0.getFullYear() === d1.getFullYear() ? d0.getDate() + ' AL ' + d1.getDate() + ' DE ' + MES_L[d0.getMonth()] + ' ' + d0.getFullYear()
    : d0.getDate() + ' DE ' + MES3[d0.getMonth()] + ' AL ' + d1.getDate() + ' DE ' + MES3[d1.getMonth()] + ' ' + d1.getFullYear();

  // qué va en cada página
  const paginas = dias.length ? dias.map((x, i) => ({ dia: x.d, general: i === 0 && g, notas: i === dias.length - 1 && g && g.notas })) : [{ general: g, notas: g.notas }];
  const { jsPDF } = window.jspdf, medidor = new jsPDF({ unit: 'pt', format: [W, 800] });
  let doc = null;

  const pagina = (c, p, n) => {
    // cabecera
    const T = limpio(('HDR ' + tit).toUpperCase());
    c.y = 0; const hT = (() => { medidor.setFont('helvetica', 'bold'); medidor.setFontSize(15); return medidor.splitTextToSize(T, W - 2 * M); })();
    const alto = 62 + hT.length * 17 + (rango ? 0 : -14);
    c.rect(0, 0, W, alto, HP.osc);
    if (c.dib) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(255, 255, 255); doc.text(art.toUpperCase() + ' · HOJA DE RUTA', M, 25, { charSpace: 1.3 });
      doc.setFontSize(15); hT.forEach((l, i) => doc.text(l, M, 50 + i * 17));
      if (rango) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9.4); doc.text(rango, M, 50 + hT.length * 17 + 4); }
    }
    c.y = alto + 14;
    const d = p.dia;
    if (d) {
      if (d.encHora || d.encLugar) {
        c.seccion('Punto de encuentro');
        c.parrafo([{ t: limpio([d.encHora ? d.encHora + ' hs' : '', d.encLugar].filter(Boolean).join(' · ')), b: 1 }], 7.6, 10, 1);
        if (d.encLugar) c.parrafo(links(d.encLugar).slice(1), 6.9, 9, 10); else c.y += 8;
      }
      const dt = fechaDe(d.fecha);
      c.pastilla(dt ? DIAS_LARGOS[dt.getDay()] + ' ' + dt.getDate() + ' ' + MES3[dt.getMonth()] : 'Fecha a confirmar');
      c.titulo(d.titulo || 'Sin título', 15);
      if (d.ciudad) { c.y += 1; c.titulo(d.ciudad, 7.3, HP.gris); }
      c.y += 9;
      if (d.dir) c.parrafo([{ t: 'Dirección:', b: 1 }, { t: ' ' + limpio(d.dir) + '.' }].concat(links(d.dir)), 7.2, 9.6);
      if (d.acceso) c.parrafo([{ t: 'Acceso:', b: 1 }, { t: ' ' + limpio(d.acceso) }], 7.2, 9.6);
      const ho = d.hotel || {};
      if (ho.nombre || ho.dir) c.parrafo([{ t: 'Hotel:', b: 1 }, { t: ' ' + limpio([ho.nombre, ho.dir].filter(Boolean).join(', ')) + '.' }].concat(links(ho.dir || ho.nombre),
        ho.tel ? [{ t: ' · ' }, { t: limpio(ho.tel), u: telUrl(ho.tel) }] : [],
        ho.checkin || ho.checkout ? [{ t: '\n' + [ho.checkin ? 'Check-in ' + limpio(ho.checkin) : '', ho.checkout ? 'Check-out ' + limpio(ho.checkout) : ''].filter(Boolean).join(' · ') }] : [],
        ho.reserva ? [{ t: '\nReserva: ' }, { t: limpio(ho.reserva), b: 1 }] : [],
        ho.notas ? [{ t: '\n' + limpio(ho.notas) }] : []), 7.2, 9.6);
      (d.tramos || []).filter(x => x.num || x.desde || x.hasta || x.sale).forEach(x => {
        const ruta = [x.desde, x.hasta].filter(Boolean).map(limpio).join(' a ');
        const hs = [x.sale ? 'sale ' + limpio(x.sale) : '', x.llega ? 'llega ' + limpio(x.llega) : ''].filter(Boolean).join(', ');
        c.parrafo([{ t: limpio(x.tipo || 'Viaje') + (x.num ? ' ' + limpio(x.num) : '') + ':', b: 1 }, { t: ' ' + [ruta, hs].filter(Boolean).join(' · ') + '.' }]
          .concat(x.reserva ? [{ t: ' Reserva: ' }, { t: limpio(x.reserva), b: 1 }] : [], x.quienes ? [{ t: '\nViajan: ' + limpio(x.quienes) }] : [], x.notas ? [{ t: '\n' + limpio(x.notas) }] : []), 7.2, 9.6);
      });
      if (d.traslados) c.parrafo([{ t: 'Traslados:', b: 1 }, { t: ' ' + limpio(d.traslados) }], 7.2, 9.6);
      c.y += 6;
      d.bloques.filter(b => b.filas.length).forEach((b, i, bs) => c.tabla(b, i === bs.length - 1));
      if (d.notas) { c.parrafo([{ t: 'Notas del día:', b: 1 }, { t: ' ' + limpio(d.notas) }], 7.2, 9.6, 14); }
    }
    const G = p.general;
    if (G) {
      if (G.checklist && G.checklist.length) {
        c.seccion('Checklist de equipo');
        G.checklist.filter(x => x.imp).forEach(x => c.imprescindible(x.t));
        G.checklist.filter(x => !x.imp).forEach(x => c.parrafo(conCabeza(x.t), 7.3, 9.8, 7));
        c.y += 6;
      }
      if (G.viajan) { c.seccion('Equipo que viaja'); c.parrafo([].concat.apply([], limpio(G.viajan).split('\n').filter(l => l.trim()).map((l, i) => (i ? [{ t: '\n' }] : []).concat(conCabeza(l, /^(.{1,30}?)(:\s)/)))), 7.3, 9.8, 12); }
      if (G.contactos && G.contactos.length) {
        c.seccion('Contactos de producción');
        G.contactos.forEach(k => c.parrafo((k.rol ? [{ t: limpio(k.rol) + ':', b: 1 }, { t: ' ' }] : []).concat([{ t: limpio(k.nombre) }], k.tel ? [{ t: ' · ' }, { t: limpio(k.tel), u: telUrl(k.tel) }] : []), 7.3, 9.8, 4));
        c.y += 10;
      }
    }
    if (p.notas) { c.seccion('Notas de producción'); c.parrafo([].concat.apply([], limpio(p.notas).split('\n').filter(l => l.trim()).map((l, i) => (i ? [{ t: '\n' }] : []).concat(conCabeza(l, /^(.{1,30}?)(:\s)/)))), 7.3, 9.8, 12); }
    // pie con logos
    c.y = Math.max(c.y + 10, 330);
    const hP = 58; c.rect(M, c.y, W - 2 * M, hP, HP.osc, 9);
    if (c.dib) {
      const L = HDR_LOGOS, pone = (lg, h, xc) => { const w = lg.w * h / lg.h; doc.addImage(lg.src, 'PNG', xc - w / 2, c.y + (hP - h) / 2, w, h); };
      pone(L.corta, 26, W / 2); // en todas las hojas, solo Corta Producciones
      doc.setFont('helvetica', 'normal'); doc.setFontSize(5.8); doc.setTextColor.apply(doc, HP.gris);
      doc.text([art, tit, n + '/' + paginas.length, 'Horarios ART'].join(' · '), W / 2, c.y + hP + 14, { align: 'center' });
    }
    c.y += hP + 24;
    return c.y;
  };

  paginas.forEach((p, i) => {
    const alto = pagina(lienzo(null, medidor), p, i + 1);
    if (!doc) doc = new jsPDF({ unit: 'pt', format: [W, alto], compress: !soloDoc }); else doc.addPage([W, alto]);
    pagina(lienzo(doc), p, i + 1);
  });
  doc.setProperties({ title: 'HDR ' + art + ' - ' + tit, author: 'Corta Producciones' });
  const nombre = ('HDR ' + art + ' - ' + tit + (rango ? ' ' + rango : '')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
  if (soloDoc) return doc;
  const blob = doc.output('blob');
  // en el celu, compartir (WhatsApp, Guardar en Archivos); en la compu, descargar
  try {
    const file = new File([blob], nombre, { type: 'application/pdf' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: nombre }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
