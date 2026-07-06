/**
 * Engine-local types. This folder is pure TypeScript with no React Native
 * imports so the same code can run in the app, in Node (smoke tests), and in
 * the Supabase Edge Function copy (supabase/functions/_shared/pieceGenerator.ts).
 */

export type TabStyle = 'classic' | 'geometric' | 'minimal';

export interface Vec2 {
  x: number;
  y: number;
}

export interface RectT {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * One cubic bezier segment. The start point is implicit: the previous
 * segment's `to` (or the shape's origin for the first segment).
 */
export interface CubicSegment {
  c1: Vec2;
  c2: Vec2;
  to: Vec2;
}

/**
 * An edge shape lives in normalized edge space: the straight boundary runs
 * from (0,0) to (1,0); v (the y component) is the perpendicular offset,
 * with +v pointing toward the second of the two cells sharing the edge.
 * Both neighboring pieces are built from the same shape, so they interlock
 * by construction.
 */
export type EdgeShape = CubicSegment[];

export interface GridSpec {
  rows: number;
  cols: number;
  pieceCount: number;
}

export interface PieceGeometry {
  id: string;
  row: number;
  col: number;
  /** Closed SVG path in piece-local coordinates, origin at the cell center. */
  pathSvg: string;
  /** Correct slot center, in puzzle (world) coordinates. */
  correctX: number;
  correctY: number;
  /** Where to draw the full source image, in piece-local coordinates. */
  imageOffsetX: number;
  imageOffsetY: number;
  /** Local-space bounds of the outline including tab overhang. */
  boundsLocal: { left: number; top: number; right: number; bottom: number };
  /** Radius (from piece center) that fully contains the piece; used for hit tests. */
  hitRadius: number;
}

export interface PuzzleGeometry {
  seed: number;
  tabStyle: TabStyle;
  rows: number;
  cols: number;
  pieceCount: number;
  puzzleWidth: number;
  puzzleHeight: number;
  cellWidth: number;
  cellHeight: number;
  pieces: PieceGeometry[];
}

export interface PiecePlacement {
  x: number;
  y: number;
  /** Degrees, 0 = correct orientation. */
  rotation: number;
  locked: boolean;
}
