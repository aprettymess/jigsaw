import type { Difficulty } from '../types';
import { getBackendMode } from './backend';
import { getLocalApiBaseUrl } from './localApi';
import { getSupabase } from './supabase';
import { useAuthStore } from '../state/useAuthStore';

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  bestTimeSeconds: number;
  bestStars: number;
  /** Fewest moves (par = piece count); null until synced with new schema. */
  bestMoves?: number | null;
  /** Set when this row belongs to the current player. */
  isMe?: boolean;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  /** The player's global rank (may exceed entries.length), or null. */
  myRank: number | null;
}

/**
 * Global rankings per (puzzle, difficulty). Derived entirely from the synced
 * user_progress data — completing/replaying puzzles feeds the board with no
 * separate submission step. Supabase mode uses the SECURITY DEFINER RPCs
 * from migration 0002; local dev mode asks the Express server.
 */
export async function fetchLeaderboard(
  puzzleId: string,
  difficulty: Difficulty,
): Promise<LeaderboardResult | null> {
  const mode = getBackendMode();

  if (mode === 'supabase') {
    const supabase = getSupabase();
    if (!supabase) return null;
    try {
      const [board, rank] = await Promise.all([
        supabase.rpc('get_leaderboard', {
          p_puzzle_id: puzzleId,
          p_difficulty: difficulty,
          p_limit: 50,
        }),
        supabase.rpc('get_my_rank', { p_puzzle_id: puzzleId, p_difficulty: difficulty }),
      ]);
      if (board.error) {
        console.warn('leaderboard: fetch failed', board.error);
        return null;
      }
      const myRank = rank.error ? null : (rank.data as number | null);
      const entries: LeaderboardEntry[] = (board.data ?? []).map((row: any, i: number) => ({
        rank: Number(row.rank ?? i + 1),
        displayName: row.display_name ?? 'Player',
        bestTimeSeconds: row.best_time_seconds,
        bestStars: row.best_stars ?? 0,
        bestMoves: row.best_moves ?? null,
        isMe: myRank != null && Number(row.rank) === Number(myRank),
      }));
      return { entries, myRank: myRank != null ? Number(myRank) : null };
    } catch (err) {
      console.warn('leaderboard: threw', err);
      return null;
    }
  }

  if (mode === 'local') {
    const base = getLocalApiBaseUrl();
    if (!base) return null;
    try {
      const res = await fetch(
        `${base}/api/leaderboard?puzzleId=${encodeURIComponent(puzzleId)}&difficulty=${encodeURIComponent(difficulty)}`,
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        entries: Array<LeaderboardEntry & { userId: string }>;
      };
      const myId = useAuthStore.getState().userId;
      const entries = (data.entries ?? []).map((e) => ({ ...e, isMe: e.userId === myId }));
      return { entries, myRank: entries.find((e) => e.isMe)?.rank ?? null };
    } catch {
      return null;
    }
  }

  return null; // guest mode: no shared board to rank against
}
