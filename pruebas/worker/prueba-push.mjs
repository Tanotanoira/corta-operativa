// Prueba de los avisos push del Worker (app-corta/push.js): cifrado aes128gcm (RFC 8291), firma VAPID y la vuelta con la Base simulada.
// El cifrado se descifra con node:crypto como lo haría el navegador; si está instalado `http_ece` (la librería de referencia), también con esa.
import crypto from 'node:crypto';
import { cifrar, vapid, procesarCola, b64uEnc, b64uDec } from '../../app-corta/push.js';
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);

// "navegador": par de claves y secreto de la suscripción
const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
const sub = { p256dh: b64uEnc(ua.getPublicKey()), auth: b64uEnc(crypto.randomBytes(16)) };
const texto = JSON.stringify({ title: 'Corta', body: 'Cambió el horario de S17 · ñandú ✓', url: '/#show=S17' });
const cuerpo = Buffer.from(await cifrar(sub, texto));

function descifrar(buf) {
  const salt = buf.subarray(0, 16), rs = buf.readUInt32BE(16), idl = buf[20], asPub = buf.subarray(21, 21 + idl), ct = buf.subarray(21 + idl);
  const ecdh = ua.computeSecret(asPub), auth = Buffer.from(b64uDec(sub.auth));
  const hk = (salt, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n));
  const ikm = hk(auth, ecdh, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]), 32);
  const cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const p = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return { rs, txt: p.subarray(0, p.lastIndexOf(2)).toString('utf8'), pad: p[p.length - 1] };
}
const d = descifrar(cuerpo);
ok(d.rs === 4096 && d.pad === 2, 'encabezado aes128gcm (rs 4096, delimitador de último registro)');
ok(d.txt === texto, 'el navegador descifra el aviso tal cual (con acentos y emojis)');
try {
  const mod = await import('http_ece'), ece = mod.decrypt ? mod : mod.default;
  const p = ece.decrypt(cuerpo, { version: 'aes128gcm', privateKey: ua, authSecret: sub.auth });
  ok(p.toString('utf8') === texto, 'la librería de referencia http_ece también lo descifra');
} catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') ok(false, 'http_ece: ' + e.message); }

// VAPID con claves de prueba
const v = crypto.createECDH('prime256v1'); v.generateKeys();
const env = { VAPID_PUBLIC: b64uEnc(v.getPublicKey()), VAPID_PRIVATE: b64uEnc(v.getPrivateKey()), VAPID_SUBJECT: 'mailto:prueba@example.com', PUSH_TOKEN: 'x'.repeat(32) };
const h = await vapid(env, 'https://fcm.googleapis.com');
const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
ok(!!m && m[4] === env.VAPID_PUBLIC, 'encabezado Authorization: vapid t=…, k=clave pública');
const pl = JSON.parse(Buffer.from(b64uDec(m[2])).toString());
ok(pl.aud === 'https://fcm.googleapis.com' && pl.sub === env.VAPID_SUBJECT && pl.exp > Date.now() / 1000, 'JWT con aud, sub y vencimiento');
const pubKey = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64uEnc(v.getPublicKey().subarray(1, 33)), y: b64uEnc(v.getPublicKey().subarray(33)) }, format: 'jwk' });
ok(crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pubKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(b64uDec(m[3]))), 'firma ES256 válida');

// vuelta completa con la Base y el servicio de push simulados
const pedidosBase = [], aPush = [];
globalThis.fetch = async (u, o) => {
  if (String(u).startsWith('https://script')) {
    const b = JSON.parse(o.body); pedidosBase.push(b);
    if (b.op === 'pushCola') return new Response(JSON.stringify({ ok: true, items: [
      { id: 'A1', sub: 2, endpoint: 'https://fcm.googleapis.com/x', p256dh: sub.p256dh, auth: sub.auth, payload: { title: 'Corta', body: 'hola' } },
      { id: 'A2', sub: 3, endpoint: 'https://web.push.apple.com/y', p256dh: sub.p256dh, auth: sub.auth, payload: { title: 'Corta', body: 'chau' } }] }));
    return new Response(JSON.stringify({ ok: true }));
  }
  aPush.push({ u: String(u), h: o.headers }); return new Response('', { status: String(u).includes('apple') ? 410 : 201 });
};
const r = await procesarCola(env, 'https://script.google.com/exec');
ok(pedidosBase[0].op === 'pushCola' && pedidosBase[0].token === env.PUSH_TOKEN, 'le pide la cola a la Base con su clave');
ok(aPush.length === 2 && aPush.every(x => x.h['Content-Encoding'] === 'aes128gcm' && /^vapid t=/.test(x.h.Authorization)), 'manda cada aviso cifrado y firmado');
ok(pedidosBase[1].op === 'pushHecho' && pedidosBase[1].res.find(x => x.id === 'A2').status === 410, 'devuelve a la Base qué suscripción se dio de baja (410)');
ok(r.enviados === 1 && r.total === 2, 'cuenta lo entregado');
ok((await procesarCola({}, 'x')).error === 'faltan claves', 'sin claves no hace nada');

console.log(res.join('\n')); const f = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (f.length ? f.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - f.length) + ' pruebas OK'); process.exit(f.length ? 1 : 0);
