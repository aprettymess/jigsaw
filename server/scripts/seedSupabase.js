/**
 * Seeds the Supabase cloud catalog from server/images/ — uploads each image
 * to the public `puzzle-images` bucket and registers categories/puzzles.
 * Idempotent: re-running skips puzzles that already exist.
 *
 * Usage (secret key via env only — NEVER commit it):
 *   $env:SUPABASE_URL="https://<ref>.supabase.co"
 *   $env:SUPABASE_SECRET_KEY="sb_secret_..."
 *   node server/scripts/seedSupabase.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sizeOf from 'image-size';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMAGES_DIR = path.join(__dirname, '..', 'images');

const BASE = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SECRET_KEY;
if (!BASE || !KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY env vars first.');
  process.exit(1);
}
const HEADERS = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const prettyName = (s) =>
  s.replace(/[-_]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

async function rest(pathname, options = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    ...options,
    headers: { ...HEADERS, 'Content-Type': 'application/json', ...(options.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${options.method ?? 'GET'} ${pathname} -> ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function uploadImage(storagePath, filePath) {
  const res = await fetch(`${BASE}/storage/v1/object/puzzle-images/${storagePath}`, {
    method: 'POST',
    headers: {
      ...HEADERS,
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'x-upsert': 'true',
    },
    body: fs.readFileSync(filePath),
  });
  if (!res.ok) throw new Error(`upload ${storagePath} -> ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return `${BASE}/storage/v1/object/public/puzzle-images/${storagePath}`;
}

const folders = fs
  .readdirSync(IMAGES_DIR, { withFileTypes: true })
  .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
  .map((e) => e.name)
  .sort();

let created = 0;
let skipped = 0;
for (const [folderIndex, folder] of folders.entries()) {
  const dir = path.join(IMAGES_DIR, folder);
  let config = {};
  try {
    config = JSON.parse(fs.readFileSync(path.join(dir, '_category.json'), 'utf8'));
  } catch {}
  const overrides = config.puzzles ?? {};
  const categoryName = typeof config.name === 'string' ? config.name : prettyName(folder);

  // Upsert category on its unique name; return the row either way.
  const [category] = await rest(`/rest/v1/categories?on_conflict=name`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify([
      {
        name: categoryName,
        sort_order: Number.isFinite(config.sortOrder) ? config.sortOrder : folderIndex,
        is_coming_soon: !!config.comingSoon,
        locked: !!config.locked,
        coin_price: Number.isFinite(config.coinPrice) ? config.coinPrice : null,
      },
    ]),
  });
  console.log(`category "${categoryName}" -> ${category.id}`);

  const files = fs
    .readdirSync(dir)
    .filter((f) => MIME[path.extname(f).toLowerCase()])
    .sort();
  for (const [fileIndex, file] of files.entries()) {
    const baseName = path.basename(file, path.extname(file));
    const override = overrides[file] ?? overrides[baseName] ?? {};
    const name = typeof override.name === 'string' ? override.name : prettyName(baseName);

    const existing = await rest(
      `/rest/v1/puzzles?category_id=eq.${category.id}&name=eq.${encodeURIComponent(name)}&select=id`,
    );
    if (existing.length > 0) {
      skipped++;
      continue;
    }

    const full = path.join(dir, file);
    const dims = sizeOf(full);
    const publicUrl = await uploadImage(`${folder}/${file}`, full);
    await rest(`/rest/v1/puzzles`, {
      method: 'POST',
      body: JSON.stringify([
        {
          category_id: category.id,
          name,
          image_url: publicUrl,
          thumbnail_url: publicUrl,
          image_width: dims.width,
          image_height: dims.height,
          source: 'curated',
          sort_order: Number.isFinite(override.sortOrder) ? override.sortOrder : fileIndex,
          locked: !!override.locked,
          coin_price: Number.isFinite(override.coinPrice) ? override.coinPrice : null,
          status: 'approved',
        },
      ]),
    });
    created++;
    console.log(`  + ${name} (${dims.width}x${dims.height})`);
  }
}
console.log(`\nDone: ${created} puzzles created, ${skipped} already existed.`);
