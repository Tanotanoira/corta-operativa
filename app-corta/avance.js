/* Página de avance para el venue (solo lectura): la arma el Worker con lo que devuelve la Base (Avance.js, doGet ?avance=). */
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)); return DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()] + ' de ' + m[1]; };

export function paginaAvance(a) {
  const fila = (k, v) => v ? '<div class="kv"><span>' + esc(k) + '</span><span>' + v + '</span></div>' : '';
  const tel = a.contacto && a.contacto.tel ? ' · <a href="tel:' + esc(a.contacto.tel.replace(/[^\d+]/g, '')) + '">' + esc(a.contacto.tel) + '</a>' : '';
  const c = a.comidas;
  let h = '<header><div class="marca">CORTA PRODUCCIONES · AVANCE</div><h1>' + esc(a.artista || 'Show') + '</h1><div class="sub">' + esc([a.venue, a.ciudad].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="pill">' + esc(fechaLarga(a.fecha) || a.fechaTxt || 'Fecha a confirmar') + '</div></header><main>';
  h += '<section><h2>Datos</h2>' + fila('Estado', esc(a.estado)) + fila('Formato', esc(a.formato)) + fila('Dirección', a.dir ? esc(a.dir) + ' · <a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.dir) + '">Mapa</a>' : '') + fila('Acceso / carga', esc(a.acceso)) +
    fila('Producción', a.contacto ? esc(a.contacto.nombre) + tel : '') + '</section>';
  h += '<section><h2>Horarios</h2>' + (a.horarios.length ? '<table>' + a.horarios.map(r => '<tr><td class="h">' + esc(r.h) + (r.fin ? '–' + esc(r.fin) : '') + '</td><td>' + esc(r.q) + '</td></tr>').join('') + '</table>' : '<p class="mut">Todavía no están cargados. Te avisamos apenas estén.</p>') + '</section>';
  if (a.reqs.length) h += '<section><h2>Estado</h2>' + a.reqs.map(r => '<div class="kv"><span>' + esc(r.r) + '</span><span class="chip ' + (r.v === 'Listo' ? 'ok' : r.v === 'Pendiente' ? 'warn' : '') + '">' + esc(r.v) + '</span></div>').join('') + '</section>';
  if (c && c.total) h += '<section><h2>Comidas</h2>' + fila('Total', String(c.total)) + fila('Comunes', String(c.comunes)) + c.grupos.map(g => fila(g.t, g.n + (g.detalle.length ? ' (' + esc(g.detalle.join('; ')) + ')' : ''))).join('') + (c.sinCargar ? '<p class="mut">' + c.sinCargar + ' persona(s) por confirmar.</p>' : '') + '</section>';
  h += '</main><footer>Actualizado ' + esc(a.act) + '. Página de solo lectura armada por Corta Producciones.</footer>';
  return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Avance · ' + esc(a.artista) + ' · ' + esc(a.venue) + '</title><style>' +
    'body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0e0e10;color:#f4f4f5}header{background:#000;padding:28px 20px 22px}.marca{font-size:11px;letter-spacing:2px;color:#FF5A1F;font-weight:700}' +
    'h1{margin:8px 0 4px;font-size:26px}.sub{color:#9b9ba3}.pill{display:inline-block;margin-top:12px;background:#FF5A1F;color:#fff;border-radius:999px;padding:6px 12px;font-weight:600;font-size:14px}' +
    'main{max-width:720px;margin:0 auto;padding:8px 16px 24px}section{background:#18181c;border:1px solid #26262c;border-radius:14px;padding:14px 16px;margin:14px 0}h2{font-size:13px;letter-spacing:1.5px;text-transform:uppercase;color:#9b9ba3;margin:0 0 8px}' +
    '.kv{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #26262c}.kv:last-child{border:0}.kv span:first-child{color:#9b9ba3}a{color:#ff7a47}' +
    'table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #26262c}td.h{width:110px;font-variant-numeric:tabular-nums;font-weight:600}.mut{color:#9b9ba3}' +
    '.chip{border-radius:999px;padding:2px 10px;font-size:13px;background:#26262c}.chip.ok{background:#14532d;color:#bbf7d0}.chip.warn{background:#713f12;color:#fde68a}footer{text-align:center;color:#9b9ba3;font-size:12px;padding:0 16px 32px}' +
    '</style></head><body>' + h + '</body></html>';
}
