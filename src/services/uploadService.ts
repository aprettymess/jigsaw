import * as ImagePicker from 'expo-image-picker';

import type { PuzzleGeometry, TabStyle } from '../types';
import { generatePuzzleGeometry } from '../engine';
import { getSupabase } from './supabase';

/**
 * User-uploaded custom images (CLAUDE.md §6.2) — FULL PIPELINE:
 *
 *   pick photo -> upload to the private `user-uploads` bucket
 *              -> register a 'pending' puzzle in the "My Photos" category
 *              -> trigger the moderate-image Edge Function
 *                   (SafeSearch auto-verdict when VISION_API_KEY is set,
 *                    otherwise manual review in the in-app Admin screen)
 *
 * Owners can always see and play their own uploads (they are private to
 * them); 'rejected' uploads are blocked from play and flagged in the UI.
 */

export interface UploadResult {
  ok: boolean;
  message?: string;
  puzzleId?: string;
}

export async function pickAndUploadImage(): Promise<UploadResult> {
  const supabase = getSupabase();
  if (!supabase) {
    return { ok: false, message: 'Photo uploads need Supabase configured (see README).' };
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) return { ok: false, message: 'Sign in first (Account screen).' };

  // 1. Pick.
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { ok: false, message: 'Photo library permission was denied.' };
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    exif: false,
  });
  if (picked.canceled || !picked.assets?.length) return { ok: false, message: 'No photo selected.' };
  const asset = picked.assets[0];
  if (!asset.width || !asset.height) return { ok: false, message: 'Could not read image size.' };

  try {
    // 2. Upload to the private bucket under the user's own folder (RLS).
    const path = `${userId}/${Date.now()}.jpg`;
    const bytes = await fetch(asset.uri).then((r) => r.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from('user-uploads')
      .upload(path, bytes, { contentType: asset.mimeType ?? 'image/jpeg' });
    if (uploadError) return { ok: false, message: `Upload failed: ${uploadError.message}` };

    // 3. Register the puzzle (status 'pending' is enforced by RLS).
    const { data: category, error: catError } = await supabase
      .from('categories')
      .select('id')
      .eq('name', 'My Photos')
      .maybeSingle();
    if (catError || !category) {
      return { ok: false, message: 'The "My Photos" category is missing — apply migration 0002.' };
    }
    const { data: puzzle, error: insertError } = await supabase
      .from('puzzles')
      .insert({
        category_id: category.id,
        name: `My Photo ${new Date().toLocaleDateString()}`,
        image_url: path, // storage path; the catalog fetch signs it per-user
        image_width: asset.width,
        image_height: asset.height,
        source: 'user_upload',
        owner_user_id: userId,
        status: 'pending',
      })
      .select('id')
      .single();
    if (insertError || !puzzle) {
      return { ok: false, message: `Could not register the puzzle: ${insertError?.message}` };
    }

    // 4. Kick moderation (non-fatal if it fails: stays pending for admins).
    try {
      await supabase.functions.invoke('moderate-image', { body: { puzzleId: puzzle.id } });
    } catch (err) {
      console.warn('upload: moderation trigger failed (stays pending)', err);
    }

    return {
      ok: true,
      puzzleId: puzzle.id,
      message: 'Uploaded! Your photo appears under "My Photos" (visible only to you).',
    };
  } catch (err) {
    return { ok: false, message: `Upload failed: ${String(err)}` };
  }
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
