/* Fase 2 del plan de velocidad (docs/plan-velocidad-lectura-directa.md): lectura directa de la Base desde Cloudflare.
 * Módulo del Worker para hablar con Google con la cuenta de servicio (solo LECTOR de la Base):
 *  - tokenGoogle(env): firma un JWT RS256 con la clave de env.GSHEETS_SA (secreto de Cloudflare, JSON de la cuenta de
 *    servicio, lo carga Tano con `npx wrangler secret put GSHEETS_SA`) y lo cambia por un token de acceso. Se guarda
 *    en memoria hasta 55 min.
 *  - leerRangos(env, id, rangos): spreadsheets.values:batchGet en UN pedido, con los valores crudos (UNFORMATTED_VALUE,
 *    fechas como número de serie) y los que se ven (FORMATTED_VALUE), como getValues/getDisplayValues de Apps Script.
 *  - leerLinks(env, id, rango): los links de las celdas (lo que Apps Script saca de getRichTextValues / =HYPERLINK).
 * Nunca escribe: la cuenta de servicio es Lector y los cambios siguen por Apps Script.
 */
const ALCANCE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
let tokenGuardado = null; // { t, vence } en memoria del Worker

const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlTxt = s => b64url(new TextEncoder().encode(s));

function cuentaServicio(env) {
  if (!env.GSHEETS_SA) throw new Error('Falta el secreto GSHEETS_SA (cuenta de servicio de Google) en Cloudflare');
  const sa = typeof env.GSHEETS_SA === 'string' ? JSON.parse(env.GSHEETS_SA) : env.GSHEETS_SA;
  if (!sa.client_email || !sa.private_key) throw new Error('GSHEETS_SA no parece una clave de cuenta de servicio (falta client_email o private_key)');
  return sa;
}

async function clavePrivada(pem) {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

/** JWT firmado para pedir el token (RFC 7523, como lo pide Google). */
export async function jwtGoogle(sa, ahora = Date.now()) {
  const iat = Math.floor(ahora / 1000);
  const cab = b64urlTxt(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64urlTxt(JSON.stringify({ iss: sa.client_email, scope: ALCANCE, aud: sa.token_uri || 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await clavePrivada(sa.private_key), new TextEncoder().encode(cab + '.' + cuerpo));
  return cab + '.' + cuerpo + '.' + b64url(firma);
}

let tokenEnCamino = null; // varios pedidos en paralelo con el Worker recién arrancado: un solo pedido de token
export async function tokenGoogle(env, f = fetch) {
  if (tokenGuardado && tokenGuardado.vence > Date.now() + 60000) return tokenGuardado.t;
  if (!tokenEnCamino) tokenEnCamino = pedirToken(env, f).finally(() => { tokenEnCamino = null; });
  return tokenEnCamino;
}
async function pedirToken(env, f) {
  const sa = cuentaServicio(env);
  const r = await f(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + (await jwtGoogle(sa))
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('Google no dio el token: ' + (j.error_description || j.error || r.status));
  tokenGuardado = { t: j.access_token, vence: Date.now() + Math.min(55 * 60, j.expires_in || 3600) * 1000 };
  return tokenGuardado.t;
}
export function olvidarToken() { tokenGuardado = null; tokenEnCamino = null; }

async function pedir(env, url, f) {
  const r = await f(url, { headers: { Authorization: 'Bearer ' + (await tokenGoogle(env, f)) } });
  if (r.status === 401) { olvidarToken(); }
  if (!r.ok) { let m = ''; try { m = (await r.json()).error.message; } catch (e) {} throw new Error('Sheets ' + r.status + (m ? ': ' + m : '') + (r.status === 403 ? ' (¿la Base está compartida como Lector con la cuenta de servicio?)' : '')); }
  return r.json();
}

/** {rango: {vals, disp}}: valores crudos (fechas = número de serie) y como se ven, de varios rangos en dos pedidos en paralelo. */
export async function leerRangos(env, id, rangos, f = fetch) {
  const q = (render) => SHEETS + id + '/values:batchGet?' + rangos.map(r => 'ranges=' + encodeURIComponent(r)).join('&') +
    '&majorDimension=ROWS&valueRenderOption=' + render + '&dateTimeRenderOption=SERIAL_NUMBER';
  const [u, d] = await Promise.all([pedir(env, q('UNFORMATTED_VALUE'), f), pedir(env, q('FORMATTED_VALUE'), f)]);
  const out = {};
  rangos.forEach((r, i) => { out[r] = { vals: (u.valueRanges[i] || {}).values || [], disp: (d.valueRanges[i] || {}).values || [] }; });
  return out;
}

const linkDe = v => v.hyperlink || ((v.textFormatRuns || []).map(t => t.format && t.format.link && t.format.link.uri).find(Boolean)) || '';
const matrizLinks = d => ((d || {}).rowData || []).map(r => (r.values || []).map(linkDe));

/** Links de las celdas de un rango: matriz de textos ('' si no hay). Toma el link de la celda o el del primer tramo de texto. */
export async function leerLinks(env, id, rango, f = fetch) {
  const url = SHEETS + id + '?includeGridData=true&ranges=' + encodeURIComponent(rango) +
    '&fields=' + encodeURIComponent('sheets(data(startRow,startColumn,rowData(values(hyperlink,textFormatRuns(format(link(uri)))))))');
  const j = await pedir(env, url, f);
  return matrizLinks((((j.sheets || [])[0] || {}).data || [])[0]);
}

/** Links de varios rangos, cada uno en una pestaña distinta, en UN pedido (cuenta como una sola lectura de la cuota).
 *  Devuelve una matriz por rango, en el mismo orden. */
export async function leerLinksVarios(env, id, rangos, f = fetch) {
  if (!rangos.length) return [];
  const url = SHEETS + id + '?includeGridData=true&' + rangos.map(r => 'ranges=' + encodeURIComponent(r)).join('&') +
    '&fields=' + encodeURIComponent('sheets(properties(title),data(startRow,startColumn,rowData(values(hyperlink,textFormatRuns(format(link(uri)))))))');
  const j = await pedir(env, url, f), porHoja = {};
  (j.sheets || []).forEach(s => { porHoja[s.properties.title] = matrizLinks((s.data || [])[0]); });
  return rangos.map(r => porHoja[hojaDeRango(r)] || []);
}
export const hojaDeRango = r => { const m = /^'((?:[^']|'')+)'!|^([^!]+)!/.exec(r); return m ? (m[1] ? m[1].replace(/''/g, "'") : m[2]) : r; };

/** Nombres de las pestañas de la planilla (un pedido). Lo usa datos.js para no pedir pestañas que no existen
 *  (una sola que falte hace fallar todo el batchGet). */
export async function leerTitulos(env, id, f = fetch) {
  const j = await pedir(env, SHEETS + id + '?fields=' + encodeURIComponent('sheets.properties.title'), f);
  return (j.sheets || []).map(s => s.properties.title);
}

/** Número de serie de Sheets → fecha (como la devuelve getValues en la zona de la Base). */
export function fechaDeSerie(n, tz = 'America/Argentina/Buenos_Aires') {
  // Sheets cuenta días desde 1899-12-30 en la zona de la planilla; se arma la fecha local de esa zona
  const ms = Math.round((n - 25569) * 86400000); // a "UTC como si fuera local"
  const d = new Date(ms);
  const enZona = new Date(d.toLocaleString('en-US', { timeZone: tz }));
  const enUtc = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(ms - (enZona - enUtc));
}
