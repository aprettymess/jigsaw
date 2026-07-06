import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Catalog, SavedSession } from '../types';

const KEYS = {
  savedSession: '@jigsaw/saved-session',
  catalogCache: '@jigsaw/catalog-cache',
};

async function getJSON<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    console.warn(`storage: failed to read ${key}`, err);
    return null;
  }
}

async function setJSON(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`storage: failed to write ${key}`, err);
  }
}

// --- In-progress session (resume after app close, CLAUDE.md §5) ------------

export function loadSavedSession(): Promise<SavedSession | null> {
  return getJSON<SavedSession>(KEYS.savedSession);
}

export function saveSavedSession(session: SavedSession): Promise<void> {
  return setJSON(KEYS.savedSession, session);
}

export async function clearSavedSession(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEYS.savedSession);
  } catch (err) {
    console.warn('storage: failed to clear saved session', err);
  }
}

// --- Catalog cache (offline play with previously-cached puzzles) -----------

export function loadCachedCatalog(): Promise<Catalog | null> {
  return getJSON<Catalog>(KEYS.catalogCache);
}

export function saveCachedCatalog(catalog: Catalog): Promise<void> {
  return setJSON(KEYS.catalogCache, catalog);
}
