import type { PuzzleGeometry, TabStyle } from '../types';
import { generatePuzzleGeometry } from '../engine';
import { getSupabase } from './supabase';

/**
 * User-uploaded custom images (CLAUDE.md §6.2) — SERVICE STUBS ONLY.
 *
 * The full upload flow (image picker -> Storage upload -> moderation ->
 * catalog row) is intentionally NOT built yet: the content-moderation
 * decision is flagged as an open question that must be resolved before the
 * flow is implemented (see README "Open questions"). The pieces below are
 * the seams the flow will plug into.
 */

/** STUB: would use expo-image-picker (not yet a dependency, by design). */
export async function pickImageStub(): Promise<'not_implemented'> {
  return 'not_implemented';
}

/** STUB: would upload to the private `user-uploads` Storage bucket. */
export async function uploadImageStub(_localUri: string): Promise<'not_implemented'> {
  return 'not_implemented';
}

/**
 * Request piece geometry from the `generate-geometry` Edge Function — the
 * server-side path for user uploads. Falls back to running the identical
 * generator locally when Supabase is not configured (same module, same
 * output), which is also what curated puzzles use.
 */
export async function requestGeometry(params: {
  imageWidth: number;
  imageHeight: number;
  targetPieceCount: number;
  seed: number;
  tabStyle: TabStyle;
}): Promise<PuzzleGeometry> {
  const supabase = getSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('generate-geometry', { body: params });
      if (!error && data) return data as PuzzleGeometry;
      console.warn('upload: edge geometry failed, falling back to local', error);
    } catch (err) {
      console.warn('upload: edge geometry threw, falling back to local', err);
    }
  }
  return generatePuzzleGeometry(params);
}
