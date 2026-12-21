/* Google Sheets API simulada sobre la Base del simulador (pruebas/simulador): para comparar lo que lee el Worker
 * (app-corta/datos.js) con lo que lee Apps Script, sobre LA MISMA Base de prueba. No sale a internet.
 * Responde como la API real en lo que importa para la comparación:
 *  - token de Google (oauth2) y values:batchGet con UNFORMATTED_VALUE (fechas = número de serie en la zona de la planilla)
 *    o FORMATTED_VALUE (como getDisplayValues);
 *  - recorta celdas vacías al final de cada fila y filas vacías al final (como la API real);
 *  - una pestaña que no existe hace fallar TODO el batchGet con 400 "Unable to parse range" (como la API real);
 *  - includeGridData: link de cada celda (texto con link o =HYPERLINK) en `hyperlink`, uno o varios rangos;
 *  - la lista de pestañas (fields=sheets.properties.title).
 * Archivo .cjs a propósito: el CI corre como prueba cada pruebas/worker/*.mjs, y esto no es una prueba. */
'use strict';

const colNum = s => s.split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0);

function serie(d, tz) { // Date → número de serie de Sheets, contando en la zona de la planilla
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(d).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second, d.getMilliseconds()) - Date.UTC(1899, 11, 30)) / 86400000;
}

function googleDe(B, op = {}) {
  const tz = op.tz || 'America/Argentina/Buenos_Aires';
  const pedidos = [];
  const json = (x, st) => new Response(JSON.stringify(x), { status: st || 200, headers: { 'Content-Type': 'application/json' } });

  /** "'Shows'!A1:ZZ" → {hoja, r1, c1, r2, c2} recortado a lo que tiene datos; null si la pestaña no existe. */
  function rango(a1) {
    const m = /^(?:'((?:[^']|'')+)'|([^!]+))!([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(a1);
    if (!m) throw new Error('rango no simulado: ' + a1);
    const sh = B.ss.getSheetByName(m[1] ? m[1].replace(/''/g, "'") : m[2]); if (!sh) return null;
    const ultF = sh.getLastRow(), ultC = sh.getLastColumn();
    const r1 = +(m[4] || 1), c1 = colNum(m[3]), r2 = Math.min(m[6] ? +m[6] : ultF, ultF), c2 = Math.min(m[5] ? colNum(m[5]) : c1, ultC);
    return { sh, r1, c1, r2, c2 };
  }
  const recortar = filas => { // la API no manda lo vacío del final
    const vac = x => x === '' || x === null || x === undefined;
    const out = filas.map(f => { const g = f.slice(); while (g.length && vac(g[g.length - 1])) g.pop(); return g; });
    while (out.length && !out[out.length - 1].length) out.pop();
    return out;
  };

  return {
    pedidos,
    async fetch(url) {
      url = String(url); pedidos.push(url);
      if (url.includes('oauth2')) return json({ access_token: 'token-simulado', expires_in: 3600 });
      const u = new URL(url);
      if (url.includes('values:batchGet')) {
        const crudo = u.searchParams.get('valueRenderOption') === 'UNFORMATTED_VALUE';
        const rs = u.searchParams.getAll('ranges').map(a1 => [a1, rango(a1)]);
        const falta = rs.find(x => !x[1]);
        if (falta) return json({ error: { code: 400, message: 'Unable to parse range: ' + falta[0] } }, 400);
        return json({ valueRanges: rs.map(([a1, r]) => {
          if (r.r2 < r.r1 || r.c2 < r.c1) return { range: a1 };
          const g = r.sh.getRange(r.r1, r.c1, r.r2 - r.r1 + 1, r.c2 - r.c1 + 1);
          const v = crudo ? g.getValues().map(f => f.map(x => x instanceof Date ? serie(x, tz) : x)) : g.getDisplayValues();
          const values = recortar(v);
          return values.length ? { range: a1, values } : { range: a1 };
        }) });
      }
      if (url.includes('includeGridData')) { // uno o varios rangos; la respuesta va por pestaña, con su título
        const rs = u.searchParams.getAll('ranges').map(rango);
        if (rs.some(r => !r)) return json({ error: { code: 400, message: 'Unable to parse range' } }, 400);
        return json({ sheets: rs.map(r => {
          const props = { title: r.sh.getName() };
          if (r.r2 < r.r1 || r.c2 < r.c1) return { properties: props, data: [{ startRow: r.r1 - 1, startColumn: r.c1 - 1 }] };
          const g = r.sh.getRange(r.r1, r.c1, r.r2 - r.r1 + 1, r.c2 - r.c1 + 1), rich = g.getRichTextValues(), fo = g.getFormulas();
          const rowData = rich.map((fila, i) => ({ values: fila.map((rt, j) => {
            const l = (rt && rt.getLinkUrl()) || ((/^=HYPERLINK\("([^"]+)"/i.exec(fo[i][j] || '') || [])[1]) || '';
            return l ? { hyperlink: l } : {};
          }) }));
          return { properties: props, data: [{ startRow: r.r1 - 1, startColumn: r.c1 - 1, rowData }] };
        }) });
      }
      if (u.searchParams.get('fields') === 'sheets.properties.title') return json({ sheets: B.ss.getSheets().map(h => ({ properties: { title: h.getName() } })) });
      return json({ error: { code: 404, message: 'no simulado: ' + url } }, 404);
    }
  };
}

module.exports = { googleDe, serie };
