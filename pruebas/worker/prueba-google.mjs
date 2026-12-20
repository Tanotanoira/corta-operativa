// Prueba del módulo de Google del Worker (app-corta/google.js), Fase 2 del plan de velocidad.
// Clave RSA generada acá (de prueba) y Google simulado: no sale a internet ni usa la cuenta real.
process.env.TZ = 'America/Argentina/Buenos_Aires';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { jwtGoogle, tokenGoogle, olvidarToken, leerRangos, leerLinks, fechaDeSerie } from '../../app-corta/google.js';
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const sa = { client_email: 'lector@proyecto-prueba.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
const env = { GSHEETS_SA: JSON.stringify(sa) };
const dec = s => JSON.parse(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());

const jwt = await jwtGoogle(sa, Date.UTC(2026, 11, 20, 12));
const [c, b, f] = jwt.split('.'), v = createVerify('RSA-SHA256'); v.update(c + '.' + b);
ok(v.verify(publicKey, Buffer.from(f.replace(/-/g, '+').replace(/_/g, '/'), 'base64')), 'el JWT está bien firmado (RS256)');
const cu = dec(b);
ok(cu.iss === sa.client_email && cu.scope === 'https://www.googleapis.com/auth/spreadsheets.readonly' && cu.exp - cu.iat === 3600, 'pide solo LECTURA de planillas, por 1 hora');

let pedidos = [];
const google = async (url, o = {}) => {
  pedidos.push(String(url));
  if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok-' + pedidos.length, expires_in: 3599 }));
  if (!(o.headers || {}).Authorization) return new Response('{}', { status: 401 });
  if (String(url).includes('values:batchGet')) {
    const unf = url.includes('UNFORMATTED');
    return new Response(JSON.stringify({ valueRanges: [{ values: unf ? [['S01', 46376, 1500.5]] : [['S01', '20/12/2026', '$ 1.500,50']] }, { values: [] }] }));
  }
  if (String(url).includes('includeGridData')) return new Response(JSON.stringify({ sheets: [{ data: [{ rowData: [{ values: [{ hyperlink: 'https://docs.google.com/a' }, { textFormatRuns: [{ format: {} }, { format: { link: { uri: 'https://docs.google.com/b' } } }] }, {}] }] }] }] }));
  return new Response('{}', { status: 404 });
};
olvidarToken();
const t1 = await tokenGoogle(env, google), t2 = await tokenGoogle(env, google);
ok(t1 === t2 && pedidos.filter(u => u.includes('oauth2')).length === 1, 'el token se reutiliza (un solo pedido a Google por hora)');
pedidos = [];
const r = await leerRangos(env, 'ID_BASE', ["'Shows'!A4:BZ", "Giras!A4:BZ"], google);
ok(pedidos.length === 2 && pedidos.every(u => decodeURIComponent(u).includes("ranges='Shows'!A4:BZ") && decodeURIComponent(u).includes('ranges=Giras!A4:BZ')), 'todas las pestañas en un pedido (crudo y como se ve, en paralelo)');
ok(r["'Shows'!A4:BZ"].vals[0][1] === 46376 && r["'Shows'!A4:BZ"].disp[0][2] === '$ 1.500,50' && r['Giras!A4:BZ'].vals.length === 0, 'valores crudos y como se ven, como getValues/getDisplayValues');
const l = await leerLinks(env, 'ID_BASE', "'Shows'!AA4:AE", google);
ok(JSON.stringify(l) === JSON.stringify([['https://docs.google.com/a', 'https://docs.google.com/b', '']]), 'links de celda y de texto con link');
const d = fechaDeSerie(46376);
ok(d.getTime() === new Date(2026, 11, 20).getTime(), 'número de serie → la misma fecha que getValues (' + d.toISOString() + ')');
ok(fechaDeSerie(46376.75).getTime() === new Date(2026, 11, 20, 18).getTime(), 'con hora también');
let err = ''; try { await tokenGoogle({}, google); } catch (e) { err = e.message; }
olvidarToken(); try { await tokenGoogle({}, google); } catch (e) { err = e.message; }
ok(/Falta el secreto GSHEETS_SA/.test(err), 'sin la clave cargada avisa claro');
console.log(res.join('\n')); const fa = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (fa.length ? fa.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - fa.length) + ' pruebas OK'); process.exit(fa.length ? 1 : 0);
