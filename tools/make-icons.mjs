// Малює іконки PWA (захід сонця над Везувієм і затокою) без сторонніх бібліотек.
// node tools/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(w, h, px) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const [r, g, b] = px(x, y); raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3); } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const SKY1 = hex('#0d3b66'), SKY2 = hex('#f4a259'), SUN = hex('#ffd166'), VOLC = hex('#3d2c4e'), SEA1 = hex('#13507f'), SEA2 = hex('#0a2a47');

// u,v у [0,1]; повертає колір сцени
function scene(u, v) {
  const horizon = 0.66;
  const ridge = 0.40 + 0.17 * Math.max(0, 1 - Math.abs(u - 0.40) / 0.30) ** 1.4 * 1  // Везувій
              - 0.05 * Math.max(0, 1 - Math.abs(u - 0.47) / 0.05)                    // кратер
              + 0.06 * Math.max(0, 1 - Math.abs(u - 0.22) / 0.16);                   // Сомма
  const mountainTop = horizon - Math.max(0, ridge - 0.40) - 0.05 * Math.max(0, 1 - Math.abs(u - 0.40) / 0.55);
  if (v >= horizon) {                                    // море з доріжкою сонця
    let c = mix(SEA1, SEA2, (v - horizon) / (1 - horizon));
    const band = Math.sin((v - horizon) * 90) > 0.55 && Math.abs(u - 0.68) < 0.10 * (1 - (v - horizon) * 1.2);
    return band ? mix(c, SUN, 0.75) : c;
  }
  if (v >= mountainTop) return VOLC;
  const d = Math.hypot(u - 0.68, v - 0.50);
  if (d < 0.13) return SUN;
  const sky = mix(SKY1, SKY2, Math.max(0, (v - 0.10) / (horizon - 0.10)) ** 1.6);
  return d < 0.20 ? mix(sky, SUN, (0.20 - d) / 0.07 * 0.35) : sky;
}
function render(size, pad = 0) {
  const S = 3;                                          // суперсемплінг
  return png(size, size, (x, y) => {
    let acc = [0, 0, 0];
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const u = ((x + (i + .5) / S) / size - pad) / (1 - 2 * pad), v = ((y + (j + .5) / S) / size - pad) / (1 - 2 * pad);
      const c = (u < 0 || u > 1 || v < 0 || v > 1) ? SKY1 : scene(u, v);
      acc = acc.map((a, k) => a + c[k]);
    }
    return acc.map(a => Math.round(a / S / S));
  });
}
writeFileSync('icons/icon-192.png', render(192));
writeFileSync('icons/icon-512.png', render(512));
writeFileSync('icons/icon-maskable-512.png', render(512, 0.1));
writeFileSync('icons/apple-touch-icon.png', render(180));
console.log('icons ok');
