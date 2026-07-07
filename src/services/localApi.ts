import { NativeModules, Platform } from 'react-native';

import type { Catalog, Profile } from '../types';
import type { RemoteProgressRow } from './progressService';

/**
 * Client for the local development backend (server/ in the repo root): an
 * Express server that scans server/images/ into a catalog and persists
 * progress/profiles to a JSON file. It stands in for Supabase while the
 * backend is hosted locally; the Supabase path in services/ is untouched and
 * takes over when .env is configured (see services/backend.ts for priority).
 */

const LOCAL_API_PORT = Number(process.env.EXPO_PUBLIC_LOCAL_API_PORT ?? 4000);
const FETCH_TIMEOUT_MS = 4000;

/**
 * The dev machine's address, derived from wherever Metro served the JS bundle
 * from (works in Expo Go on LAN, emulators, and USB — no config needed).
 * Override with EXPO_PUBLIC_LOCAL_API_URL for special network setups.
 * Returns null in release builds (bundle loaded from file://), where the
 * local dev server concept does not apply.
 */
export function getLocalApiBaseUrl(): string | null {
  const override = process.env.EXPO_PUBLIC_LOCAL_API_URL;
  if (override) return override.replace(/\/+$/, '');

  // Web build: the page host IS the dev machine.
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:${LOCAL_API_PORT}`;
    }
    return null;
  }

  const sourceCode = NativeModules?.SourceCode as
    | { scriptURL?: string; getConstants?: () => { scriptURL?: string } }
    | undefined;
  const scriptURL = sourceCode?.scriptURL ?? sourceCode?.getConstants?.().scriptURL;
  if (!scriptURL) return null;
  const match = /^https?:\/\/([^/:]+)/.exec(scriptURL);
  if (!match) return null;
  return `http://${match[1]}:${LOCAL_API_PORT}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  const base = getLocalApiBaseUrl();
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!res.ok) {
      console.warn(`localApi: ${path} -> HTTP ${res.status}`);
      return null;
    }
    return (await res.json()) as T;
  } catch {
    // Server not running / device on a different network — callers fall back.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let reachableCache: { at: number; value: boolean } | null = null;

export async function isLocalApiReachable(): Promise<boolean> {
  const now = Date.now();
  if (reachableCache && now - reachableCache.at < 10_000) return reachableCache.value;
  const health = await request<{ ok: boolean }>('/api/health');
  const value = health?.ok === true;
  reachableCache = { at: now, value };
  return value;
}

export async function fetchLocalCatalog(): Promise<Catalog | null> {
  const base = getLocalApiBaseUrl();
  if (!base) return null;
  const data = await request<{
    version: string;
    categories: Catalog['categories'];
    puzzles: Catalog['puzzles'];
    difficultyConfigs: Catalog['difficultyConfigs'];
  }>('/api/catalog');
  if (!data) return null;
  if (!Array.isArray(data.categories) || !Array.isArray(data.puzzles)) return null;

  const absolute = (url: string | null): string | null =>
    url && url.startsWith('/') ? `${base}${url}` : url;

  return {
    version: data.version ?? 'local',
    fetchedAt: new Date().toISOString(),
    source: 'remote',
    categories: data.categories.map((c) => ({ ...c, thumbnailUrl: absolute(c.thumbnailUrl) })),
    puzzles: data.puzzles.map((p) => ({
      ...p,
      imageUrl: absolute(p.imageUrl) ?? p.imageUrl,
      thumbnailUrl: absolute(p.thumbnailUrl) ?? p.thumbnailUrl,
    })),
    difficultyConfigs: Array.isArray(data.difficultyConfigs) ? data.difficultyConfigs : [],
  };
}

export async function localPullProgress(userId: string): Promise<RemoteProgressRow[] | null> {
  const data = await request<{ rows: RemoteProgressRow[] }>(
    `/api/progress/${encodeURIComponent(userId)}`,
  );
  return data && Array.isArray(data.rows) ? data.rows : null;
}

export async function localPushProgress(userId: string, rows: RemoteProgressRow[]): Promise<void> {
  if (!rows.length) return;
  await request(`/api/progress/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body: JSON.stringify({ rows }),
  });
}

export async function localFetchProfile(userId: string, fallback: Profile): Promise<Profile | null> {
  const data = await request<{ userId: string; displayName: string; coinBalance: number }>(
    `/api/profile/${encodeURIComponent(userId)}?name=${encodeURIComponent(fallback.displayName)}`,
  );
  if (!data) return null;
  return {
    userId,
    displayName: data.displayName ?? fallback.displayName,
    coinBalance: data.coinBalance ?? 0,
    isAnonymous: true,
    email: null,
    isAdmin: false,
  };
}

export async function localUpdateCoinBalance(userId: string, coinBalance: number): Promise<void> {
  await request(`/api/profile/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body: JSON.stringify({ coinBalance }),
  });
}
