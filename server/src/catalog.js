import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import sizeOf from 'image-size';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x';

const prettyName = (s) =>
  s
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

function readCategoryConfig(dir) {
  const configPath = path.join(dir, '_category.json');
  if (!fs.existsSync(configPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.warn(`[catalog] ignoring malformed ${configPath}: ${err.message}`);
    return {};
  }
}

/**
 * Build the catalog by scanning imagesDir. Each subfolder is a category; each
 * image file inside it is a puzzle. Ids are derived from folder/file names so
 * they stay stable across restarts (progress keys survive).
 *
 * Optional per-folder `_category.json`:
 * {
 *   "name": "Display Name", "sortOrder": 2, "comingSoon": false,
 *   "locked": true, "coinPrice": 1500,
 *   "puzzles": { "some-file.jpg": { "name": "...", "locked": true, "coinPrice": 500 } }
 * }
 */
export function buildCatalog(imagesDir) {
  const categories = [];
  const puzzles = [];
  const fingerprint = [];

  if (!fs.existsSync(imagesDir)) {
    return { version: 'local-empty', categories, puzzles, difficultyConfigs: [] };
  }

  const folders = fs
    .readdirSync(imagesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  folders.forEach((folder, folderIndex) => {
    const dir = path.join(imagesDir, folder);
    const config = readCategoryConfig(dir);
    const catSlug = slug(folder);
    const categoryId = `local-cat-${catSlug}`;
    const puzzleOverrides = config.puzzles && typeof config.puzzles === 'object' ? config.puzzles : {};

    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && IMAGE_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));

    const categoryPuzzles = [];
    files.forEach((file, fileIndex) => {
      const fullPath = path.join(dir, file);
      let dims;
      try {
        dims = sizeOf(fullPath);
      } catch (err) {
        console.warn(`[catalog] skipping unreadable image ${fullPath}: ${err.message}`);
        return;
      }
      if (!dims?.width || !dims?.height) {
        console.warn(`[catalog] skipping ${fullPath}: could not read dimensions`);
        return;
      }

      const stat = fs.statSync(fullPath);
      fingerprint.push(`${folder}/${file}:${stat.size}:${Math.round(stat.mtimeMs)}`);

      const baseName = path.basename(file, path.extname(file));
      const override = puzzleOverrides[file] ?? puzzleOverrides[baseName] ?? {};
      const imageUrl = '/images/' + [folder, file].map(encodeURIComponent).join('/');

      categoryPuzzles.push({
        id: `local-${catSlug}-${slug(baseName)}`,
        categoryId,
        name: typeof override.name === 'string' ? override.name : prettyName(baseName),
        imageUrl,
        thumbnailUrl: imageUrl,
        imageWidth: dims.width,
        imageHeight: dims.height,
        source: 'curated',
        ownerUserId: null,
        sortOrder: Number.isFinite(override.sortOrder) ? override.sortOrder : fileIndex,
        locked: !!override.locked,
        coinPrice: Number.isFinite(override.coinPrice) ? override.coinPrice : null,
        status: 'approved',
      });
    });

    categoryPuzzles.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    puzzles.push(...categoryPuzzles);

    categories.push({
      id: categoryId,
      name: typeof config.name === 'string' ? config.name : prettyName(folder),
      sortOrder: Number.isFinite(config.sortOrder) ? config.sortOrder : folderIndex,
      isComingSoon: config.comingSoon != null ? !!config.comingSoon : categoryPuzzles.length === 0,
      thumbnailUrl: categoryPuzzles[0]?.thumbnailUrl ?? null,
      locked: !!config.locked,
      coinPrice: Number.isFinite(config.coinPrice) ? config.coinPrice : null,
    });
  });

  categories.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  const version =
    'local-' + crypto.createHash('sha1').update(fingerprint.join('|')).digest('hex').slice(0, 12);

  // difficultyConfigs intentionally empty: piece counts + star thresholds fall
  // back to the client defaults in src/config/constants.ts, derived per image
  // aspect ratio. Add rows here later if specific puzzles need custom tuning.
  return { version, categories, puzzles, difficultyConfigs: [] };
}
