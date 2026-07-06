import { generateEdgeSet, EdgeSet } from './edges';
import { computeGrid } from './grid';
import { hashSeed, mulberry32 } from './rng';
import type { CubicSegment, PieceGeometry, PuzzleGeometry, TabStyle, Vec2 } from './types';

/**
 * Procedural interlocking jigsaw geometry (CLAUDE.md §4.1).
 *
 * World units == the imageWidth/imageHeight passed in, so the assembled
 * puzzle occupies the rect (0, 0, imageWidth, imageHeight) in world space.
 * Each piece's outline is emitted as a closed SVG path in *local* piece
 * coordinates centered on its cell center, which makes rotation-about-center
 * trivial for the renderer.
 */

export interface GenerateOptions {
  imageWidth: number;
  imageHeight: number;
  targetPieceCount: number;
  /** Number, or any string (hashed) — same seed reproduces identical shapes. */
  seed: number | string;
  tabStyle?: TabStyle;
}

type Side = 'top' | 'right' | 'bottom' | 'left';

interface CellRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorldCubic {
  c1: Vec2;
  c2: Vec2;
  to: Vec2;
}

/**
 * Map a normalized edge point (u along the edge, v perpendicular) into world
 * space for a given side of a cell. The +v conventions match EdgeSet docs:
 * horizontal edges point +v downward (toward the row below), vertical edges
 * point +v rightward (toward the column to the right).
 */
function transformEdgePoint(u: number, v: number, side: Side, cell: CellRect, tabScale: number): Vec2 {
  switch (side) {
    case 'top':
      return { x: cell.x + u * cell.width, y: cell.y + v * tabScale };
    case 'bottom':
      return { x: cell.x + u * cell.width, y: cell.y + cell.height + v * tabScale };
    case 'right':
      return { x: cell.x + cell.width + v * tabScale, y: cell.y + u * cell.height };
    case 'left':
      return { x: cell.x + v * tabScale, y: cell.y + u * cell.height };
  }
}

/**
 * Convert an edge shape into world-space cubics for one side of one cell.
 * `reversed` walks the shape end-to-start (controls swapped), which is how
 * the second neighbor — or the clockwise outline's bottom/left sides —
 * traverse a shared edge. Exported for the engine smoke test, which verifies
 * that two neighbors emit the identical world-space curve.
 */
export function edgeToWorldCubics(
  segments: CubicSegment[],
  side: Side,
  cell: CellRect,
  tabScale: number,
  reversed: boolean,
): { start: Vec2; cubics: WorldCubic[] } {
  const t = (p: Vec2) => transformEdgePoint(p.x, p.y, side, cell, tabScale);

  if (!reversed) {
    return {
      start: t({ x: 0, y: 0 }),
      cubics: segments.map((s) => ({ c1: t(s.c1), c2: t(s.c2), to: t(s.to) })),
    };
  }

  // Start point of segment i is the previous segment's endpoint.
  const starts: Vec2[] = [{ x: 0, y: 0 }];
  for (let i = 0; i < segments.length - 1; i++) starts.push(segments[i].to);

  const cubics: WorldCubic[] = [];
  for (let i = segments.length - 1; i >= 0; i--) {
    cubics.push({ c1: t(segments[i].c2), c2: t(segments[i].c1), to: t(starts[i]) });
  }
  return { start: t(segments[segments.length - 1].to), cubics };
}

const fmt = (n: number): string => String(Math.round(n * 1000) / 1000);

function buildPiece(
  row: number,
  col: number,
  rows: number,
  cols: number,
  cellWidth: number,
  cellHeight: number,
  tabScale: number,
  edges: EdgeSet,
): PieceGeometry {
  const cell: CellRect = { x: col * cellWidth, y: row * cellHeight, width: cellWidth, height: cellHeight };
  const cx = cell.x + cellWidth / 2;
  const cy = cell.y + cellHeight / 2;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const track = (p: Vec2) => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  };
  const local = (p: Vec2): Vec2 => ({ x: p.x - cx, y: p.y - cy });

  const cmds: string[] = [];
  const start = local({ x: cell.x, y: cell.y });
  track(start);
  cmds.push(`M ${fmt(start.x)} ${fmt(start.y)}`);

  const emitSide = (shape: CubicSegment[] | null, side: Side, reversed: boolean, straightEnd: Vec2) => {
    if (!shape) {
      // Border edge: straight line to the side's end corner.
      const p = local(straightEnd);
      track(p);
      cmds.push(`L ${fmt(p.x)} ${fmt(p.y)}`);
      return;
    }
    const { cubics } = edgeToWorldCubics(shape, side, cell, tabScale, reversed);
    for (const c of cubics) {
      const c1 = local(c.c1);
      const c2 = local(c.c2);
      const to = local(c.to);
      // Control points included in bounds: a safe over-approximation.
      track(c1);
      track(c2);
      track(to);
      cmds.push(`C ${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(to.x)} ${fmt(to.y)}`);
    }
  };

  // Clockwise outline (screen coordinates, y down): top L->R, right T->B,
  // bottom R->L (reversed), left B->T (reversed).
  emitSide(row === 0 ? null : edges.horizontal[row - 1][col], 'top', false, {
    x: cell.x + cellWidth,
    y: cell.y,
  });
  emitSide(col === cols - 1 ? null : edges.vertical[row][col], 'right', false, {
    x: cell.x + cellWidth,
    y: cell.y + cellHeight,
  });
  emitSide(row === rows - 1 ? null : edges.horizontal[row][col], 'bottom', true, {
    x: cell.x,
    y: cell.y + cellHeight,
  });
  emitSide(col === 0 ? null : edges.vertical[row][col - 1], 'left', true, {
    x: cell.x,
    y: cell.y,
  });
  cmds.push('Z');

  const hitRadius = Math.hypot(Math.max(-minX, maxX), Math.max(-minY, maxY));

  return {
    id: `${row}-${col}`,
    row,
    col,
    pathSvg: cmds.join(' '),
    correctX: cx,
    correctY: cy,
    imageOffsetX: -cx,
    imageOffsetY: -cy,
    boundsLocal: { left: minX, top: minY, right: maxX, bottom: maxY },
    hitRadius,
  };
}

export function generatePuzzleGeometry(opts: GenerateOptions): PuzzleGeometry {
  const tabStyle: TabStyle = opts.tabStyle ?? 'classic';
  const seed = typeof opts.seed === 'number' ? opts.seed >>> 0 : hashSeed(opts.seed);
  const { rows, cols, pieceCount } = computeGrid(opts.imageWidth, opts.imageHeight, opts.targetPieceCount);

  const rng = mulberry32(seed);
  const edges = generateEdgeSet(rows, cols, tabStyle, rng);

  const cellWidth = opts.imageWidth / cols;
  const cellHeight = opts.imageHeight / rows;
  const tabScale = Math.min(cellWidth, cellHeight);

  const pieces: PieceGeometry[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      pieces.push(buildPiece(row, col, rows, cols, cellWidth, cellHeight, tabScale, edges));
    }
  }

  return {
    seed,
    tabStyle,
    rows,
    cols,
    pieceCount,
    puzzleWidth: opts.imageWidth,
    puzzleHeight: opts.imageHeight,
    cellWidth,
    cellHeight,
    pieces,
  };
}
