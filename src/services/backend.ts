import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Catalog, Difficulty, Profile, PuzzleProgress } from '../types';
import { ensureSignedIn, fetchOrCreateProfile, updateCoinBalance } from './authService';
import { fetchRemoteCatalog } from './catalogService';
import {
  fetchLocalCatalog,
  isLocalApiReachable,
  localFetchProfile,
  localPullProgress,
  localPushProgress,
  localUpdateCoinBalance,
} from './localApi';
import { progressKey, pullAll, pushAll, pushOne, RemoteProgressRow } from './progressService';
import { isSupabaseConfigured } from './supabase';

/**
 * Single seam between the stores and whichever backend is live:
 *
 *   1. Supabase   — when .env is configured (production path, CLAUDE.md §8)
 *   2. Local dev  — the Express server in server/ ("host it locally for now")
 *   3. Guest      — no backend at all; AsyncStorage only, fully offline
 *
 * Supabase intentionally outranks the local server so filling in .env is the
 * only step needed to switch over later.
 */

export type BackendMode = 'supabase' | 'local' | 'guest';

let mode: BackendMode = 'guest';

export function getBackendMode(): BackendMode {
  return mode;
}

const LOCAL_USER_KEY = '@jigsaw/local-user-id';

async function getOrCreateLocalUserId(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(LOCAL_USER_KEY);
    if (existing) return existing;
  } catch (err) {
    console.warn('backend: could not read local user id', err);
  }
  const id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  try {
    await AsyncStorage.setItem(LOCAL_USER_KEY, id);
  } catch (err) {
    console.warn('backend: could not persist local user id', err);
  }
  return id;
}

/** Catalog priority mirrors user priority: Supabase, then local server. */
export async function fetchCatalogFromBackend(): Promise<Catalog | null> {
  if (isSupabaseConfigured()) {
    const remote = await fetchRemoteCatalog();
    if (remote) return remote;
  }
  return fetchLocalCatalog();
}

export async function resolveUser(): Promise<{ userId: string | null; mode: BackendMode }> {
  if (isSupabaseConfigured()) {
    const userId = await ensureSignedIn();
    if (userId) {
      mode = 'supabase';
      return { userId, mode };
    }
  }
  if (await isLocalApiReachable()) {
    const userId = await getOrCreateLocalUserId();
    mode = 'local';
    return { userId, mode };
  }
  mode = 'guest';
  return { userId: null, mode };
}

export async function fetchProfileFromBackend(userId: string, fallback: Profile): Promise<Profile | null> {
  if (mode === 'supabase') return fetchOrCreateProfile(userId, fallback);
  if (mode === 'local') return localFetchProfile(userId, fallback);
  return null;
}

export async function pushCoinBalance(userId: string, coinBalance: number): Promise<void> {
  if (mode === 'supabase') return updateCoinBalance(userId, coinBalance);
  if (mode === 'local') return localUpdateCoinBalance(userId, coinBalance);
}

export async function pullProgressFromBackend(userId: string): Promise<RemoteProgressRow[] | null> {
  if (mode === 'supabase') return pullAll(userId);
  if (mode === 'local') return localPullProgress(userId);
  return null;
}

export async function pushAllProgress(
  userId: string,
  progress: Record<string, PuzzleProgress>,
): Promise<void> {
  if (mode === 'supabase') return pushAll(userId, progress);
  if (mode === 'local') {
    const rows: RemoteProgressRow[] = Object.entries(progress).map(([key, value]) => {
      const sep = key.lastIndexOf(':');
      return {
        puzzleId: key.slice(0, sep),
        difficulty: key.slice(sep + 1) as Difficulty,
        completed: value.completed,
        bestStars: value.bestStars,
        bestTimeSeconds: value.bestTimeSeconds,
        bestMoves: value.bestMoves ?? null,
      };
    });
    return localPushProgress(userId, rows);
  }
}

export async function pushOneProgress(
  userId: string,
  puzzleId: string,
  difficulty: Difficulty,
  progress: PuzzleProgress,
): Promise<void> {
  if (mode === 'supabase') return pushOne(userId, puzzleId, difficulty, progress);
  if (mode === 'local') {
    return localPushProgress(userId, [
      {
        puzzleId,
        difficulty,
        completed: progress.completed,
        bestStars: progress.bestStars,
        bestTimeSeconds: progress.bestTimeSeconds,
        bestMoves: progress.bestMoves ?? null,
      },
    ]);
  }
}

export { progressKey };
