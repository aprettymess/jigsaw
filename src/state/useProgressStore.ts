import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { mergeProgress, progressKey, RemoteProgressRow } from '../services/progressService';
import type { Difficulty, PuzzleProgress } from '../types';

interface ApplyResultInfo {
  isNewBestStars: boolean;
  isNewBestTime: boolean;
  isNewBestMoves: boolean;
  /** The stored (merged, best-of) record — callers push this to the backend. */
  merged: PuzzleProgress;
}

interface ProgressState {
  /** Keyed by `${puzzleId}:${difficulty}`. Mirrors the user_progress table. */
  progress: Record<string, PuzzleProgress>;
  /**
   * Cloud account this local mirror was last synced against; null while
   * playing as a guest / against the local dev server.
   */
  cloudOwnerId: string | null;
  /** Coin-locked puzzles "unlocked" via the mock dev unlock (§9 stub only). */
  mockUnlockedIds: string[];
  applyResult: (
    puzzleId: string,
    difficulty: Difficulty,
    stars: number,
    timeSeconds: number,
    moves: number,
  ) => ApplyResultInfo;
  mergeRemote: (rows: RemoteProgressRow[]) => void;
  /**
   * Must be called BEFORE syncing as `userId`. If the mirror belongs to a
   * DIFFERENT cloud account it is cleared first — otherwise account A's
   * pulled history would be pushed into account B's user_progress (and the
   * server merge is monotonic, so that contamination would be permanent).
   * Guest progress (owner null) intentionally carries into the first
   * signed-in account: that is the anonymous-upgrade path.
   */
  adoptCloudOwner: (userId: string) => void;
  mockUnlock: (id: string) => void;
}

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      progress: {},
      cloudOwnerId: null,
      mockUnlockedIds: [],

      applyResult: (puzzleId, difficulty, stars, timeSeconds, moves) => {
        const key = progressKey(puzzleId, difficulty);
        const prev = get().progress[key];
        const isNewBestStars = !prev || stars > prev.bestStars;
        const isNewBestTime = !prev || prev.bestTimeSeconds == null || timeSeconds < prev.bestTimeSeconds;
        const isNewBestMoves = !prev || prev.bestMoves == null || moves < prev.bestMoves;
        // "Replay only improves": merge keeps the best of old and new.
        // Pushing to the backend is the caller's job (useSessionStore) —
        // importing auth state here would create a require cycle.
        const next = mergeProgress(prev, {
          completed: true,
          bestStars: stars,
          bestTimeSeconds: timeSeconds,
          bestMoves: moves,
        });
        set((state) => ({ progress: { ...state.progress, [key]: next } }));

        return { isNewBestStars, isNewBestTime, isNewBestMoves, merged: next };
      },

      mergeRemote: (rows) => {
        set((state) => {
          const merged = { ...state.progress };
          for (const row of rows) {
            const key = progressKey(row.puzzleId, row.difficulty);
            merged[key] = mergeProgress(merged[key], {
              completed: row.completed,
              bestStars: row.bestStars,
              bestTimeSeconds: row.bestTimeSeconds,
              bestMoves: row.bestMoves ?? null,
            });
          }
          return { progress: merged };
        });
      },

      adoptCloudOwner: (userId) => {
        set((state) =>
          state.cloudOwnerId != null && state.cloudOwnerId !== userId
            ? { progress: {}, cloudOwnerId: userId }
            : { cloudOwnerId: userId },
        );
      },

      mockUnlock: (id) => {
        set((state) =>
          state.mockUnlockedIds.includes(id) ? state : { mockUnlockedIds: [...state.mockUnlockedIds, id] },
        );
      },
    }),
    {
      name: '@jigsaw/progress',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
