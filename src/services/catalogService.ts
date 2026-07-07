import type { Catalog, Category, Difficulty, DifficultyConfig, Puzzle } from '../types';
import { getSupabase } from './supabase';

/**
 * Fetch the versioned content catalog from Postgres. Returns null on any
 * failure so callers can fall back to the local cache / placeholder catalog.
 */
export async function fetchRemoteCatalog(): Promise<Catalog | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  try {
    const [categoriesRes, puzzlesRes, configsRes] = await Promise.all([
      supabase.from('categories').select('*').order('sort_order'),
      supabase.from('puzzles').select('*').order('sort_order'),
      supabase.from('difficulty_configs').select('*'),
    ]);
    if (categoriesRes.error || puzzlesRes.error || configsRes.error) {
      console.warn('catalog: fetch failed', categoriesRes.error ?? puzzlesRes.error ?? configsRes.error);
      return null;
    }

    const categories: Category[] = (categoriesRes.data ?? []).map((row: any) => ({
      id: String(row.id),
      name: row.name,
      sortOrder: row.sort_order ?? 0,
      isComingSoon: !!row.is_coming_soon,
      thumbnailUrl: row.thumbnail_url ?? null,
      locked: !!row.locked,
      coinPrice: row.coin_price ?? null,
    }));

    const puzzles: Puzzle[] = (puzzlesRes.data ?? []).map((row: any) => ({
      id: String(row.id),
      categoryId: String(row.category_id),
      name: row.name,
      imageUrl: row.image_url,
      thumbnailUrl: row.thumbnail_url ?? row.image_url,
      imageWidth: row.image_width,
      imageHeight: row.image_height,
      source: row.source === 'user_upload' ? 'user_upload' : 'curated',
      ownerUserId: row.owner_user_id ?? null,
      sortOrder: row.sort_order ?? 0,
      locked: !!row.locked,
      coinPrice: row.coin_price ?? null,
      status: row.status === 'pending' || row.status === 'rejected' ? row.status : 'approved',
    }));

    // User uploads store a PATH into the private user-uploads bucket (RLS
    // means only the owner/admin ever receives these rows) — sign them so
    // <Image>/Skia can load them like any URL.
    const uploadPaths = puzzles.filter((p) => p.source === 'user_upload' && !p.imageUrl.startsWith('http'));
    if (uploadPaths.length > 0) {
      const { data: signed } = await supabase.storage
        .from('user-uploads')
        .createSignedUrls(uploadPaths.map((p) => p.imageUrl), 60 * 60 * 12);
      if (signed) {
        const byPath = new Map(signed.filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
        for (const p of uploadPaths) {
          const url = byPath.get(p.imageUrl);
          if (url) {
            p.thumbnailUrl = url;
            p.imageUrl = url;
          }
        }
      }
    }

    const difficultyConfigs: DifficultyConfig[] = (configsRes.data ?? []).map((row: any) => ({
      puzzleId: String(row.puzzle_id),
      difficulty: row.difficulty as Difficulty,
      targetPieceCount: row.target_piece_count,
      starTimeThresholdsSeconds:
        Array.isArray(row.star_time_thresholds) && row.star_time_thresholds.length >= 2
          ? [row.star_time_thresholds[0], row.star_time_thresholds[1]]
          : null,
    }));

    return {
      version: new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      source: 'remote',
      categories,
      puzzles,
      difficultyConfigs,
    };
  } catch (err) {
    console.warn('catalog: fetch threw', err);
    return null;
  }
}
