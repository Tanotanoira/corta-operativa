/* Avisos push desde el Worker (B1): Web Push con WebCrypto, sin librerías.
 * - VAPID (RFC 8292): JWT ES256 firmado con VAPID_PRIVATE; VAPID_SUBJECT es el contacto (secreto en Cloudflare).
 * - Cifrado del contenido (RFC 8291, aes128gcm).
 * - procesarCola(env): le pide a la Base los avisos pendientes (op pushCola, con PUSH_TOKEN; en la Base solo está su huella),
 *   los manda y devuelve el resultado (op pushHecho): las suscripciones que el navegador dio de baja (404/410) se borran. */
const enc = new TextEncoder();
export const b64uDec = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
export const b64uEnc = b => { let s = ''; new Uint8Array(b).forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unir = (...xs) => { const n = xs.reduce((a, x) => a + x.length, 0), o = new Uint8Array(n); let i = 0; xs.forEach(x => { o.set(x, i); i += x.length; }); return o; };

async function hkdf(salt, ikm, info, largo) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, largo * 8));
}

/** Firma VAPID para el origen del servicio de push (vale 12 horas). */
export async function vapid(env, aud) {
  const pub = b64uDec(env.VAPID_PUBLIC);
  const clave = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE, x: b64uEnc(pub.slice(1, 33)), y: b64uEnc(pub.slice(33, 65)), ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const cab = b64uEnc(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const cuerpo = b64uEnc(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT })));
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clave, enc.encode(cab + '.' + cuerpo));
  return 'vapid t=' + cab + '.' + cuerpo + '.' + b64uEnc(firma) + ', k=' + env.VAPID_PUBLIC;
}

/** Cifra el texto para una suscripción {p256dh, auth} (aes128gcm, un solo registro). */
export async function cifrar(sub, texto) {
  const uaPub = b64uDec(sub.p256dh), auth = b64uDec(sub.auth);
  const yo = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const yoPub = new Uint8Array(await crypto.subtle.exportKey('raw', yo.publicKey));
  const ua = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: ua }, yo.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, unir(enc.encode('WebPush: info\0'), uaPub, yoPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, unir(enc.encode(texto), new Uint8Array([2]))));
  return unir(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([yoPub.length]), yoPub, ct); // rs = 4096
}

/** Manda un aviso. Devuelve el código HTTP del servicio de push (201 = entregado al servicio). */
export async function enviar(env, it, firmas) {
  const aud = new URL(it.endpoint).origin;
  if (!firmas[aud]) firmas[aud] = await vapid(env, aud);
  const r = await fetch(it.endpoint, {
    method: 'POST', body: await cifrar(it, JSON.stringify(it.payload)),
    headers: { Authorization: firmas[aud], 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(it.ttl || 86400), Urgency: it.urgente ? 'high' : 'normal' }
  });
  return r.status;
}

/** Cola de la Base → servicio de push → resultado a la Base. */
export async function procesarCola(env, script) {
  if (!env.PUSH_TOKEN || !env.VAPID_PRIVATE) return { error: 'faltan claves' };
  const pedir = async cuerpo => (await fetch(script, { method: 'POST', body: JSON.stringify(Object.assign({ token: env.PUSH_TOKEN }, cuerpo)), redirect: 'follow' })).json();
  const c = await pedir({ op: 'pushCola' });
  if (!c.ok) return { error: c.error || 'base' };
  const firmas = {}, res = [];
  for (const it of c.items || []) {
    let st = 0; try { st = await enviar(env, it, firmas); } catch (e) { st = -1; }
    res.push({ id: it.id, sub: it.sub, status: st });
  }
  if (res.length) await pedir({ op: 'pushHecho', res });
  return { enviados: res.filter(x => x.status >= 200 && x.status < 300).length, total: res.length };
}
