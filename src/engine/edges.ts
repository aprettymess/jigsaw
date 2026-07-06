import { Rng } from './rng';
import { buildEdgeSegments } from './tabStyles';
import type { EdgeShape, TabStyle } from './types';

/**
 * Every internal edge shape is generated exactly once and shared by both
 * neighboring pieces (CLAUDE.md §4.1 step 3).
 *
 * - horizontal[row][col]: edge between cells (row, col) and (row+1, col),
 *   for row in 0..rows-2. +v in edge space points toward (row+1) — downward.
 * - vertical[row][col]: edge between cells (row, col) and (row, col+1),
 *   for col in 0..cols-2. +v points toward (col+1) — rightward.
 *   u runs top -> bottom for vertical edges.
 */
export interface EdgeSet {
  horizontal: EdgeShape[][];
  vertical: EdgeShape[][];
}

export function generateEdgeSet(rows: number, cols: number, style: TabStyle, rng: Rng): EdgeSet {
  const horizontal: EdgeShape[][] = [];
  for (let row = 0; row < rows - 1; row++) {
    const rowShapes: EdgeShape[] = [];
    for (let col = 0; col < cols; col++) {
      rowShapes.push(buildEdgeSegments(style, rng));
    }
    horizontal.push(rowShapes);
  }

  const vertical: EdgeShape[][] = [];
  for (let row = 0; row < rows; row++) {
    const rowShapes: EdgeShape[] = [];
    for (let col = 0; col < cols - 1; col++) {
      rowShapes.push(buildEdgeSegments(style, rng));
    }
    vertical.push(rowShapes);
  }

  return { horizontal, vertical };
}
