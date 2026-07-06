import { DIFFICULTIES } from '../types';
import type { Difficulty, Puzzle, PuzzleProgress } from '../types';
import { progressKey } from '../services/progressService';

export function getProgress(
  progress: Record<string, PuzzleProgress>,
  puzzleId: string,
  difficulty: Difficulty,
): PuzzleProgress | undefined {
  return progress[progressKey(puzzleId, difficulty)];
}

/** Completed at ANY difficulty — the sequential-gating rule's condition. */
export function isPuzzleCompleted(progress: Record<string, PuzzleProgress>, puzzleId: string): boolean {
  return DIFFICULTIES.some((d) => getProgress(progress, puzzleId, d)?.completed);
}

/**
 * Sequential gating within a category: the first puzzle is always unlocked;
 * each next puzzle unlocks when the previous one is completed at any
 * difficulty (CLAUDE.md §3, Level Select).
 */
export function isPuzzleGateUnlocked(
  sortedCategoryPuzzles: Puzzle[],
  progress: Record<string, PuzzleProgress>,
  index: number,
): boolean {
  if (index <= 0) return true;
  return isPuzzleCompleted(progress, sortedCategoryPuzzles[index - 1].id);
}

export function categoryCompletion(
  categoryPuzzles: Puzzle[],
  progress: Record<string, PuzzleProgress>,
): { completed: number; total: number } {
  const completed = categoryPuzzles.filter((p) => isPuzzleCompleted(progress, p.id)).length;
  return { completed, total: categoryPuzzles.length };
}

export function bestStarsFor(
  progress: Record<string, PuzzleProgress>,
  puzzleId: string,
  difficulty: Difficulty,
): number {
  return getProgress(progress, puzzleId, difficulty)?.bestStars ?? 0;
}
