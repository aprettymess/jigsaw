/**
 * Generates sample puzzle images (pure Node, no dependencies) so the game is
 * playable before any real images are dropped into server/images/. Safe to
 * delete the generated folders/files at any time.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMAGES_DIR = path.join(__dirname, '..', 'images');

const W = 1024;
const H = 768;

// --- minimal PNG encoder ----------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** pixelFn(x, y) must return [r, g, b] with components 0..255. */
function encodePng(width, height, pixelFn) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y);
      raw[o++] = clamp255(r);
      raw[o++] = clamp255(g);
      raw[o++] = clamp255(b);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

// --- scenes ------------------------------------------------------------------

function sunsetRidge(x, y) {
  const t = y / H;
  let c = t < 0.55 ? mix([255, 168, 87], [126, 60, 143], t / 0.55) : mix([126, 60, 143], [38, 24, 66], (t - 0.55) / 0.45);
  const sun = Math.hypot(x - W * 0.62, y - H * 0.42);
  if (sun < 66) c = mix([255, 244, 214], c, sun / 66);
  const ridge1 = H * 0.62 + 60 * Math.sin(x / 130) + 24 * Math.sin(x / 41 + 2);
  const ridge2 = H * 0.78 + 40 * Math.sin(x / 90 + 5) + 16 * Math.sin(x / 27);
  if (y > ridge2) c = [22, 16, 38];
  else if (y > ridge1) c = [54, 34, 74];
  return c;
}

function oceanDawn(x, y) {
  const horizon = H * 0.52;
  if (y < horizon) {
    let c = mix([255, 214, 153], [92, 158, 199], 1 - y / horizon);
    const sun = Math.hypot(x - W * 0.5, y - horizon + 40);
    if (sun < 54) c = mix([255, 250, 230], c, sun / 54);
    return c;
  }
  const d = (y - horizon) / (H - horizon);
  let c = mix([70, 140, 178], [16, 48, 84], d);
  const wave = Math.sin(y / 7 + Math.sin(x / 53) * 3.2) * Math.sin(x / 19 + y / 11);
  c = mix(c, [214, 236, 244], Math.max(0, wave - 0.72) * 2.4);
  if (Math.abs(x - W * 0.5) < 60 * (1 - d)) c = mix(c, [255, 226, 168], 0.35 * (1 - d));
  return c;
}

function forestHills(x, y) {
  let c = mix([214, 236, 222], [140, 196, 219], y / H);
  const cloud =
    Math.hypot(x - W * 0.24, (y - H * 0.16) * 2.1) < 64 || Math.hypot(x - W * 0.72, (y - H * 0.22) * 2.1) < 84;
  if (cloud) c = [248, 250, 248];
  const hills = [
    [H * 0.5, 140, 88, [116, 168, 98]],
    [H * 0.66, 90, 55, [74, 132, 76]],
    [H * 0.84, 60, 34, [40, 92, 56]],
  ];
  for (const [base, span, wobble, color] of hills) {
    const edge = base + wobble * Math.sin(x / span) + (wobble / 2) * Math.sin(x / (span / 2.7) + 1.4);
    if (y > edge) c = color;
  }
  return c;
}

function colorGrid(x, y) {
  const gx = Math.floor(x / 128);
  const gy = Math.floor(y / 128);
  let c = hsl((gx * 47 + gy * 79) % 360, 0.62, (gx + gy) % 2 === 0 ? 0.52 : 0.36);
  if ((x + y) % 256 < 22) c = mix(c, [255, 255, 255], 0.45);
  const cx = x % 128;
  const cy = y % 128;
  if (Math.hypot(cx - 64, cy - 64) < 26) c = hsl((gx * 47 + gy * 79 + 180) % 360, 0.7, 0.6);
  return c;
}

function plasmaSwirl(x, y) {
  const v =
    Math.sin(x / 63) +
    Math.sin(y / 47) +
    Math.sin((x + y) / 89) +
    Math.sin(Math.hypot(x - W / 2, y - H / 2) / 53);
  return hsl(((v + 4) / 8) * 360, 0.72, 0.5);
}

function bubbles(x, y) {
  let c = mix([26, 32, 58], [64, 42, 96], (x + y) / (W + H));
  for (const [bx, by, r, hue] of BUBBLES) {
    const d = Math.hypot(x - bx, y - by);
    if (d < r) {
      const ring = d / r;
      c = mix(hsl(hue, 0.75, 0.62), hsl(hue, 0.8, 0.3), ring * ring);
      if (Math.hypot(x - (bx - r * 0.35), y - (by - r * 0.35)) < r * 0.22) c = mix(c, [255, 255, 255], 0.6);
    }
  }
  return c;
}

const BUBBLES = (() => {
  const rand = mulberry32(20260704);
  const list = [];
  for (let i = 0; i < 26; i++) {
    list.push([rand() * W, rand() * H, 34 + rand() * 84, Math.floor(rand() * 360)]);
  }
  return list;
})();

// --- write files --------------------------------------------------------------

export function generateSampleImages({ log = console.log } = {}) {
  const scenes = [
    ['Nature Samples', 'sunset-ridge', sunsetRidge],
    ['Nature Samples', 'ocean-dawn', oceanDawn],
    ['Nature Samples', 'forest-hills', forestHills],
    ['Abstract Samples', 'color-grid', colorGrid],
    ['Abstract Samples', 'plasma-swirl', plasmaSwirl],
    ['Abstract Samples', 'bubbles', bubbles],
  ];
  const written = [];
  for (const [folder, name, fn] of scenes) {
    const dir = path.join(IMAGES_DIR, folder);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.png`);
    if (fs.existsSync(file)) continue;
    fs.writeFileSync(file, encodePng(W, H, fn));
    written.push(file);
    log(`  wrote ${path.relative(path.join(IMAGES_DIR, '..'), file)}`);
  }
  return written;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  console.log('Generating sample puzzle images...');
  const written = generateSampleImages();
  console.log(written.length ? `Done (${written.length} files).` : 'All sample images already exist.');
}
