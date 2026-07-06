import { DIFFICULTY_TARGET_PIECES } from '../config/constants';
import { computeGrid } from '../engine';
import type { Catalog, Difficulty, GridSpec, Puzzle } from '../types';
import { defaultStarThresholds } from './stars';

export function getTargetPieceCount(catalog: Catalog, puzzleId: string, difficulty: Difficulty): number {
  const config = catalog.difficultyConfigs.find((c) => c.puzzleId === puzzleId && c.difficulty === difficulty);
  return config?.targetPieceCount ?? DIFFICULTY_TARGET_PIECES[difficulty];
}

/**
 * The grid (and therefore the actual piece count shown in the Difficulty
 * Picker) is deterministic per (puzzle, difficulty): pure function of the
 * image aspect ratio and the target count.
 */
export function getEffectiveGrid(puzzle: Puzzle, targetPieceCount: number): GridSpec {
  return computeGrid(puzzle.imageWidth, puzzle.imageHeight, targetPieceCount);
}

export function getStarThresholds(catalog: Catalog, puzzle: Puzzle, difficulty: Difficulty): [number, number] {
  const config = catalog.difficultyConfigs.find((c) => c.puzzleId === puzzle.id && c.difficulty === difficulty);
  if (config?.starTimeThresholdsSeconds) return config.starTimeThresholdsSeconds;
  const grid = getEffectiveGrid(puzzle, getTargetPieceCount(catalog, puzzle.id, difficulty));
  return defaultStarThresholds(difficulty, grid.pieceCount);
}
