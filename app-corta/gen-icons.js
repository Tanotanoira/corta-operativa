// Genera los íconos PNG de la app (sin dependencias): fondo negro, círculo naranja Corta y una "C" blanca.
const fs = require('fs'), zlib = require('zlib'), path = require('path');
function crc32(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  let crc = 0xFFFFFFFF; for (const b of buf) crc = t[(crc ^ b) & 0xFF] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(size, maskable) {
  const raw = Buffer.alloc((size * 4 + 1) * size), c = size / 2;
  const rCirc = maskable ? size * 0.5 : size * 0.46, rOut = size * 0.27, rIn = size * 0.17;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 17, g = 17, b = 17, a = maskable ? 255 : 0;
      const sub = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
      let cov = 0, white = 0;
      for (const [sx, sy] of sub) {
        const dx = x + sx - c, dy = y + sy - c, d = Math.hypot(dx, dy);
        const inCirc = maskable ? true : d <= rCirc;
        if (!inCirc) continue;
        cov++;
        const ang = Math.atan2(dy, dx);
        if (d <= rOut && d >= rIn && !(dx > 0 && Math.abs(ang) < 0.75)) white++;
      }
      if (cov) {
        const k = white / 4, o = cov / 4;
        r = Math.round(255 * k + 0xFF * (o - k)); g = Math.round(255 * k + 0x5A * (o - k)); b = Math.round(255 * k + 0x1F * (o - k));
        if (o < 1 && !maskable) { r = Math.round(r / o); g = Math.round(g / o); b = Math.round(b / o); }
        a = maskable ? 255 : Math.round(255 * o);
      }
      const p = y * (size * 4 + 1) + 1 + x * 4; raw[p] = r; raw[p + 1] = g; raw[p + 2] = b; raw[p + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const dir = path.join(__dirname, 'public', 'icons');
fs.writeFileSync(path.join(dir, 'icon-192.png'), png(192, false));
fs.writeFileSync(path.join(dir, 'icon-512.png'), png(512, false));
fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), png(512, true));
fs.writeFileSync(path.join(dir, 'apple-touch-icon.png'), png(180, true));
console.log('íconos ok');
