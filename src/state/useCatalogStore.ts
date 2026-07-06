import { create } from 'zustand';

import { placeholderCatalog } from '../data/placeholderCatalog';
import { fetchCatalogFromBackend } from '../services/backend';
import { loadCachedCatalog, saveCachedCatalog } from '../services/storage';
import type { Catalog } from '../types';

interface CatalogState {
  catalog: Catalog;
  status: 'loading' | 'ready';
  loadCatalog: () => Promise<void>;
}

/**
 * Catalog resolution order: bundled placeholder (instant) -> local cache
 * (offline play with previously-cached content) -> backend (Supabase or the
 * local dev server, freshest, then cached for next launch). CLAUDE.md §5
 * "static definition data".
 */
export const useCatalogStore = create<CatalogState>((set) => ({
  catalog: placeholderCatalog,
  status: 'loading',

  loadCatalog: async () => {
    const cached = await loadCachedCatalog();
    if (cached && cached.puzzles.length > 0) {
      set({ catalog: { ...cached, source: 'cache' } });
    }
    const remote = await fetchCatalogFromBackend();
    if (remote && remote.puzzles.length > 0) {
      set({ catalog: remote });
      await saveCachedCatalog(remote);
    }
    set({ status: 'ready' });
  },
}));
