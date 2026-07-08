/**
 * Generates the subtle ambient background-music loop (pure Node, no deps).
 * ~19s seamless loop: soft detuned sine pads over a slow I–vi–IV–V progression
 * with a gentle low drone. Deliberately quiet and low-motion so it sits under
 * the gameplay sounds. Run: node scripts/generateMusic.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'assets', 'sounds', 'music-loop.wav');
const RATE = 22050;

// Four bars, 4.8s each — C major pad progression (frequencies in Hz).
const BARS = [
  [130.81, 261.63, 329.63, 392.0], // C3 C4 E4 G4  (I)
  [110.0, 261.63, 329.63, 440.0], //  A2 C4 E4 A4  (vi)
  [87.31, 261.63, 349.23, 440.0], //  F2 C4 F4 A4  (IV)
  [98.0, 246.94, 392.0, 493.88], //   G2 B3 G4 B4  (V)
];
const BAR_SECONDS = 4.8;
const N_PER_BAR = Math.round(BAR_SECONDS * RATE);
const TOTAL = N_PER_BAR * BARS.length;

const samples = new Float64Array(TOTAL);

for (let bar = 0; bar < BARS.length; bar++) {
  const freqs = BARS[bar];
  const next = BARS[(bar + 1) % BARS.length];
  for (let i = 0; i < N_PER_BAR; i++) {
    const t = i / RATE;
    const globalIndex = bar * N_PER_BAR + i;
    // Crossfade the last 0.8s of each bar into the next chord (also makes
    // the loop seam bar4 -> bar1 inaudible).
    const xfStart = BAR_SECONDS - 0.8;
    const mixNext = t > xfStart ? (t - xfStart) / 0.8 : 0;
    let v = 0;
    for (let k = 0; k < freqs.length; k++) {
      const amp = k === 0 ? 0.32 : 0.2; // low drone slightly louder
      v += chordVoice(freqs[k], globalIndex / RATE) * amp * (1 - mixNext);
      v += chordVoice(next[k], globalIndex / RATE) * amp * mixNext;
    }
    // Slow amplitude LFO for gentle breathing (period = full loop, seamless).
    const lfo = 0.85 + 0.15 * Math.sin((2 * Math.PI * globalIndex) / TOTAL);
    samples[globalIndex] = v * lfo * 0.16; // overall: quiet
  }
}

/** A pad voice: detuned sine pair + soft octave shimmer. */
function chordVoice(freq, t) {
  return (
    Math.sin(2 * Math.PI * freq * t) * 0.6 +
    Math.sin(2 * Math.PI * (freq * 1.003) * t) * 0.6 +
    Math.sin(2 * Math.PI * freq * 2 * t) * 0.12
  );
}

// 16-bit PCM WAV
const data = Buffer.alloc(TOTAL * 2);
for (let i = 0; i < TOTAL; i++) {
  data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * 2);
}
const header = Buffer.alloc(44);
header.write('RIFF', 0, 'ascii');
header.writeUInt32BE ? null : null;
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVE', 8, 'ascii');
header.write('fmt ', 12, 'ascii');
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36, 'ascii');
header.writeUInt32LE(data.length, 40);
fs.writeFileSync(OUT, Buffer.concat([header, data]));
console.log(`wrote ${path.relative(path.join(__dirname, '..'), OUT)} (${((36 + data.length) / 1024 / 1024).toFixed(2)} MB, ${(TOTAL / RATE).toFixed(1)}s loop)`);
