/**
 * Generates app icon / adaptive icon / splash (pure Node, no deps).
 * PLACEHOLDER branding: a jigsaw-piece mark on the app's dark palette —
 * replace with real art before store submission if desired.
 * Run: node scripts/generateBranding.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'assets');

// --- minimal RGBA PNG encoder -------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

/** pixelFn(x, y) -> [r, g, b, a] 0..255 */
function encodePng(size, pixelFn) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (1 + size * 4));
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      raw[o++] = clamp(r);
      raw[o++] = clamp(g);
      raw[o++] = clamp(b);
      raw[o++] = clamp(a);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const lerp = (a, b, t) => a + (b - a) * t;

// --- the jigsaw-piece mark ------------------------------------------------------

/**
 * Classic piece: rounded square with a tab bulging from the top edge and a
 * blank notch cut into the right edge. All geometry in unit space (0..1),
 * scaled per asset. Signed-distance-ish membership test.
 */
function pieceMask(u, v) {
  // body: rounded square 0.22..0.78
  const L = 0.22;
  const R = 0.78;
  const rad = 0.06;
  const inRect = (() => {
    const cx = Math.min(Math.max(u, L + rad), R - rad);
    const cy = Math.min(Math.max(v, L + rad), R - rad);
    const dx = u - cx;
    const dy = v - cy;
    return u >= L && u <= R && v >= L && v <= R && dx * dx + dy * dy <= rad * rad + 1e-9
      ? true
      : u >= L + rad && u <= R - rad && v >= L && v <= R
        ? true
        : v >= L + rad && v <= R - rad && u >= L && u <= R;
  })();
  // tab out of the top edge
  const tab = dist(u, v, 0.5, L - 0.055) <= 0.085;
  // blank notch cut into the right edge
  const notch = dist(u, v, R + 0.02, 0.5) <= 0.085;
  return (inRect || tab) && !notch;
}
const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy);

const BG = [16, 20, 24]; // #101418
const TOP = [92, 165, 245]; // light primary
const BOT = [47, 111, 184]; // primaryDark

function markPixel(u, v, opaqueBg) {
  // soft supersampling: 4 taps
  let hit = 0;
  for (const [du, dv] of [
    [-0.0015, -0.0015],
    [0.0015, -0.0015],
    [-0.0015, 0.0015],
    [0.0015, 0.0015],
  ]) {
    if (pieceMask(u + du, v + dv)) hit++;
  }
  const cover = hit / 4;
  if (cover === 0) return opaqueBg ? [...BG, 255] : [0, 0, 0, 0];
  const t = (v - 0.16) / 0.68;
  const r = lerp(TOP[0], BOT[0], t);
  const g = lerp(TOP[1], BOT[1], t);
  const b = lerp(TOP[2], BOT[2], t);
  if (opaqueBg) {
    return [lerp(BG[0], r, cover), lerp(BG[1], g, cover), lerp(BG[2], b, cover), 255];
  }
  return [r, g, b, 255 * cover];
}

fs.mkdirSync(OUT, { recursive: true });
const assets = [
  ['icon.png', 1024, true, 1.0],
  ['adaptive-icon.png', 1024, false, 0.72], // Android safe zone: shrink toward center
  ['splash.png', 1024, false, 0.9],
];
for (const [name, size, opaque, scale] of assets) {
  const png = encodePng(size, (x, y) => {
    // scale about the center so the adaptive foreground fits the safe zone
    const u = (x / size - 0.5) / scale + 0.5;
    const v = (y / size - 0.5) / scale + 0.5;
    return markPixel(u, v, opaque);
  });
  fs.writeFileSync(path.join(OUT, name), png);
  console.log(`wrote assets/${name} (${png.length} bytes)`);
}
