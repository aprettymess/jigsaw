import type { Catalog, Category, Puzzle } from '../types';

/**
 * PLACEHOLDER CONTENT — bundled catalog used when Supabase is not configured
 * (and as the instant first paint before a remote fetch resolves).
 *
 * Images are picsum.photos placeholders (seeded => stable per puzzle).
 * Replace with the real AI-generated catalog hosted in Supabase Storage; no
 * client code changes are needed to add content once the backend is live
 * (CLAUDE.md §6.1).
 */

const img = (seed: string) => `https://picsum.photos/seed/${seed}/1200/900`;
const thumb = (seed: string) => `https://picsum.photos/seed/${seed}/400/300`;

const categories: Category[] = [
  { id: 'cat-nature', name: 'Nature', sortOrder: 0, isComingSoon: false, thumbnailUrl: thumb('nature-1'), locked: false, coinPrice: null },
  { id: 'cat-animals', name: 'Animals', sortOrder: 1, isComingSoon: false, thumbnailUrl: thumb('animals-1'), locked: false, coinPrice: null },
  { id: 'cat-cities', name: 'Cityscapes', sortOrder: 2, isComingSoon: false, thumbnailUrl: thumb('cities-1'), locked: false, coinPrice: null },
  // Locked collection: renders the "Get This Collection" pattern; unlock is a stub (§9).
  { id: 'cat-fantasy', name: 'Fantasy Worlds', sortOrder: 3, isComingSoon: false, thumbnailUrl: thumb('fantasy-1'), locked: true, coinPrice: 1500 },
  // Coming-soon state: category card renders but is not playable.
  { id: 'cat-space', name: 'Deep Space', sortOrder: 4, isComingSoon: true, thumbnailUrl: null, locked: false, coinPrice: null },
];

function makePuzzles(categoryId: string, seedPrefix: string, names: string[], lockedIndex = -1): Puzzle[] {
  return names.map((name, i) => ({
    id: `${categoryId}-p${i + 1}`,
    categoryId,
    name,
    imageUrl: img(`${seedPrefix}-${i + 1}`),
    thumbnailUrl: thumb(`${seedPrefix}-${i + 1}`),
    imageWidth: 1200,
    imageHeight: 900,
    source: 'curated' as const,
    ownerUserId: null,
    sortOrder: i,
    locked: i === lockedIndex,
    coinPrice: i === lockedIndex ? 500 : null,
    status: 'approved' as const,
  }));
}

const puzzles: Puzzle[] = [
  ...makePuzzles('cat-nature', 'nature', ['Misty Forest', 'Alpine Lake', 'Autumn Trail', 'Desert Dunes', 'Waterfall']),
  ...makePuzzles('cat-animals', 'animals', ['Red Panda', 'Ocean Turtle', 'Snow Owl', 'Fox in Winter'], 3),
  ...makePuzzles('cat-cities', 'cities', ['Harbor Lights', 'Old Town', 'Neon District', 'Rooftop Dawn']),
  ...makePuzzles('cat-fantasy', 'fantasy', ['Dragon Peaks', 'Crystal Cavern', 'Sky Citadel']),
];

export const placeholderCatalog: Catalog = {
  version: 'placeholder-1',
  fetchedAt: new Date(0).toISOString(),
  source: 'placeholder',
  categories,
  puzzles,
  // Empty: piece counts and star thresholds fall back to the defaults in
  // src/config/constants.ts, derived per image aspect ratio.
  difficultyConfigs: [],
};
