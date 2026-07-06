import type { GridSpec } from './types';

/**
 * Choose a rows x cols grid whose piece count is close to the target and
 * whose cells are as close to square as possible for the given image aspect
 * ratio. Pure function of its inputs, so the piece count for a given
 * (puzzle, difficulty) pair is deterministic even though piece *shapes* are
 * re-randomized per session.
 */
export function computeGrid(imageWidth: number, imageHeight: number, targetPieceCount: number): GridSpec {
  if (!(imageWidth > 0) || !(imageHeight > 0)) {
    throw new Error('computeGrid: image dimensions must be positive');
  }
  const target = Math.max(4, Math.round(targetPieceCount));
  const aspect = imageWidth / imageHeight;

  let best: GridSpec = { rows: 2, cols: 2, pieceCount: 4 };
  let bestScore = Infinity;

  // Ideal row count for square cells is sqrt(target / aspect); search around it.
  const maxRows = Math.max(3, Math.ceil(Math.sqrt(target / Math.min(aspect, 4)) * 2) + 1);
  for (let rows = 2; rows <= maxRows; rows++) {
    const ideal = target / rows;
    const candidates = new Set([Math.floor(ideal), Math.ceil(ideal)]);
    for (const cols of candidates) {
      if (cols < 2) continue;
      const count = rows * cols;
      const countErr = Math.abs(count - target) / target;
      const cellAspect = (imageWidth / cols) / (imageHeight / rows);
      const shapeErr = Math.abs(Math.log(cellAspect));
      const score = countErr + shapeErr * 1.5;
      if (score < bestScore) {
        bestScore = score;
        best = { rows, cols, pieceCount: count };
      }
    }
  }
  return best;
}
