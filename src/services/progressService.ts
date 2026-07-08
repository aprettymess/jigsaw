import type { Difficulty, PuzzleProgress } from '../types';
import { getSupabase } from './supabase';

export interface RemoteProgressRow {
  puzzleId: string;
  difficulty: Difficulty;
  completed: boolean;
  bestStars: number;
  bestTimeSeconds: number | null;
  bestMoves: number | null;
}

export const progressKey = (puzzleId: string, difficulty: Difficulty): string => `${puzzleId}:${difficulty}`;

/**
 * Reconciliation rule (CLAUDE.md §5): highest-star-wins, applied per field —
 * best stars is the max, best time is the min, completed is the OR. Replay
 * only ever improves a record, locally and at sync time.
 */
export function mergeProgress(local: PuzzleProgress | undefined, remote: PuzzleProgress): PuzzleProgress {
  if (!local) return remote;
  const times = [local.bestTimeSeconds, remote.bestTimeSeconds].filter((t): t is number => t != null);
  const moves = [local.bestMoves, remote.bestMoves].filter((m): m is number => m != null);
  return {
    completed: local.completed || remote.completed,
    bestStars: Math.max(local.bestStars, remote.bestStars),
    bestTimeSeconds: times.length ? Math.min(...times) : null,
    bestMoves: moves.length ? Math.min(...moves) : null,
  };
}

export async function pullAll(userId: string): Promise<RemoteProgressRow[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from('user_progress').select('*').eq('user_id', userId);
    if (error) {
      console.warn('progress: pull failed', error);
      return null;
    }
    return (data ?? []).map((row: any) => ({
      puzzleId: String(row.puzzle_id),
      difficulty: row.difficulty as Difficulty,
      completed: !!row.completed,
      bestStars: row.best_stars ?? 0,
      bestTimeSeconds: row.best_time_seconds ?? null,
      bestMoves: row.best_moves ?? null,
    }));
  } catch (err) {
    console.warn('progress: pull threw', err);
    return null;
  }
}

/**
 * Pushes go through the merge_user_progress RPC (see the SQL migration), which
 * applies highest-star-wins per field ON THE SERVER. A blind upsert would let
 * a device with stale local state overwrite a better remote record — CLAUDE.md
 * §5 requires the merge rule at sync time too. (user_id comes from auth.uid()
 * server-side; it is not sent.)
 */
async function pushRows(
  rows: Array<{ puzzleId: string; difficulty: string; progress: PuzzleProgress }>,
): Promise<void> {
  const supabase = getSupabase();
  if (!supabase || !rows.length) return;
  try {
    const { error } = await supabase.rpc('merge_user_progress', {
      rows: rows.map((r) => ({
        puzzle_id: r.puzzleId,
        difficulty: r.difficulty,
        completed: r.progress.completed,
        best_stars: r.progress.bestStars,
        best_time_seconds: r.progress.bestTimeSeconds,
        best_moves: r.progress.bestMoves,
      })),
    });
    if (error) console.warn('progress: push failed', error);
  } catch (err) {
    console.warn('progress: push threw', err);
  }
}

export async function pushOne(
  _userId: string,
  puzzleId: string,
  difficulty: Difficulty,
  progress: PuzzleProgress,
): Promise<void> {
  return pushRows([{ puzzleId, difficulty, progress }]);
}

export async function pushAll(_userId: string, progress: Record<string, PuzzleProgress>): Promise<void> {
  return pushRows(
    Object.entries(progress).map(([key, value]) => {
      const sep = key.lastIndexOf(':');
      return { puzzleId: key.slice(0, sep), difficulty: key.slice(sep + 1), progress: value };
    }),
  );
}
