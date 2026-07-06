import { STAR_SECONDS_PER_PIECE } from '../config/constants';
import type { Difficulty } from '../types';

/** Default thresholds when the catalog doesn't specify them for a puzzle. */
export function defaultStarThresholds(difficulty: Difficulty, pieceCount: number): [number, number] {
  const [threePerPiece, twoPerPiece] = STAR_SECONDS_PER_PIECE[difficulty];
  return [Math.round(pieceCount * threePerPiece), Math.round(pieceCount * twoPerPiece)];
}

/** thresholds = [maxSecondsForThreeStars, maxSecondsForTwoStars]. */
export function computeStars(elapsedSeconds: number, thresholds: [number, number]): number {
  if (elapsedSeconds <= thresholds[0]) return 3;
  if (elapsedSeconds <= thresholds[1]) return 2;
  return 1;
}
