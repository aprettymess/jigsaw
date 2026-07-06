/**
 * Generates the game's sound effects as small WAV files (pure Node, no deps).
 * Run: node scripts/generateSounds.js   (idempotent; overwrites)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, '..', 'assets', 'sounds');
const RATE = 22050;

function toWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const tone = (freq, seconds, decay, amp = 0.5) => {
  const n = Math.round(seconds * RATE);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    out[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * decay) * amp;
  }
  return out;
};

const concat = (...parts) => {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float64Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

// snap: short bright click — piece locking into place.
const snap = tone(1240, 0.055, 70, 0.55);

// hint: soft two-tone blip.
const hint = concat(tone(560, 0.07, 40, 0.4), tone(840, 0.09, 40, 0.4));

// complete: little ascending arpeggio (C5 E5 G5 C6).
const complete = concat(
  tone(523.25, 0.12, 14, 0.42),
  tone(659.25, 0.12, 14, 0.42),
  tone(783.99, 0.12, 14, 0.42),
  tone(1046.5, 0.3, 8, 0.45),
);

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, samples] of [
  ['snap', snap],
  ['hint', hint],
  ['complete', complete],
]) {
  const file = path.join(OUT_DIR, `${name}.wav`);
  fs.writeFileSync(file, toWav(samples));
  console.log(`wrote ${path.relative(path.join(OUT_DIR, '..', '..'), file)}`);
}
