import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import express from 'express';

import { buildCatalog } from './catalog.js';
import { JsonStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
export const IMAGES_DIR = path.join(ROOT, 'images');
const DATA_FILE = path.join(ROOT, 'data', 'db.json');

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';

fs.mkdirSync(IMAGES_DIR, { recursive: true });
const store = new JsonStore(DATA_FILE);
const app = express();

app.use(cors());
app.use(express.json({ limit: '256kb' }));

// Rebuild the catalog at most every 2s so dropping in new images is picked up
// on the next app refresh without rescanning on every request.
let catalogCache = { at: 0, value: null };
function getCatalog() {
  const now = Date.now();
  if (!catalogCache.value || now - catalogCache.at > 2000) {
    catalogCache = { at: now, value: buildCatalog(IMAGES_DIR) };
  }
  return catalogCache.value;
}

app.get('/api/health', (_req, res) => {
  const catalog = getCatalog();
  res.json({
    ok: true,
    name: 'jigsaw-local-server',
    version: catalog.version,
    categories: catalog.categories.length,
    puzzles: catalog.puzzles.length,
  });
});

app.get('/api/catalog', (_req, res) => {
  res.json(getCatalog());
});

app.get('/api/progress/:userId', (req, res) => {
  res.json({ rows: store.getProgressRows(req.params.userId) });
});

app.put('/api/progress/:userId', (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
  if (!rows) {
    res.status(400).json({ error: 'body must be { rows: [...] }' });
    return;
  }
  res.json({ rows: store.mergeProgressRows(req.params.userId, rows) });
});

app.get('/api/leaderboard', (req, res) => {
  const { puzzleId, difficulty } = req.query;
  if (typeof puzzleId !== 'string' || typeof difficulty !== 'string') {
    res.status(400).json({ error: 'puzzleId and difficulty query params required' });
    return;
  }
  res.json({ entries: store.getLeaderboard(puzzleId, difficulty) });
});

app.get('/api/profile/:userId', (req, res) => {
  const fallbackName = typeof req.query.name === 'string' ? req.query.name : 'Player';
  const profile = store.getProfile(req.params.userId, fallbackName);
  res.json({ userId: profile.userId, displayName: profile.displayName, coinBalance: profile.coinBalance });
});

app.put('/api/profile/:userId', (req, res) => {
  const profile = store.updateProfile(req.params.userId, req.body ?? {});
  res.json({ userId: profile.userId, displayName: profile.displayName, coinBalance: profile.coinBalance });
});

app.use(
  '/images',
  express.static(IMAGES_DIR, {
    fallthrough: false,
    maxAge: '5m',
    setHeaders: (res) => res.setHeader('Access-Control-Allow-Origin', '*'),
  }),
);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err?.statusCode ?? err?.status ?? 500;
  if (status >= 500) {
    console.error('[server] error:', err);
    res.status(500).json({ error: 'internal error' });
    return;
  }
  // Client errors from express.json (400), express.static (403/404), etc.
  res.status(status).json({ error: err?.message ?? 'request error' });
});

function lanAddresses() {
  const results = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) results.push({ name, address: entry.address });
    }
  }
  return results;
}

app.listen(PORT, HOST, () => {
  const catalog = getCatalog();
  console.log('');
  console.log('jigsaw local backend running');
  console.log(`  images folder : ${IMAGES_DIR}`);
  console.log(`  catalog       : ${catalog.categories.length} categories, ${catalog.puzzles.length} puzzles (${catalog.version})`);
  console.log(`  data file     : ${DATA_FILE}`);
  console.log('  listening on  :');
  console.log(`    http://localhost:${PORT}`);
  for (const { name, address } of lanAddresses()) {
    console.log(`    http://${address}:${PORT}  (${name})`);
  }
  console.log('');
  console.log('The app finds this server automatically through the Metro host —');
  console.log('run "npm start" in the project root and open the app in Expo Go');
  console.log('on a device connected to the same network.');
  if (catalog.puzzles.length === 0) {
    console.log('');
    console.log('No images yet: drop .jpg/.png/.webp files into subfolders of the');
    console.log(`images folder (subfolder name = category), or run "npm run seed"`);
    console.log('to generate sample puzzles.');
  }
  console.log('');
});
