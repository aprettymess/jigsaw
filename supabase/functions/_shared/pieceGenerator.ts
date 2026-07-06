/**
 * Consolidated, dependency-free copy of the client piece-generation engine
 * for Deno Edge Functions.
 *
 * KEEP IN SYNC with src/engine/{rng,grid,tabStyles,edges,pieceGenerator}.ts —
 * the client and server MUST produce byte-identical geometry for the same
 * (dimensions, target count, seed, tabStyle) inputs, since curated puzzles
 * generate locally while user uploads may generate here (CLAUDE.md §6.2).
 */

export type TabStyle = 'classic' | 'geometric' | 'minimal';

export interface Vec2 {
  x: number;
  y: number;
}

export interface CubicSegment {
  c1: Vec2;
  c2: Vec2;
  to: Vec2;
}

export interface GridSpec {
  rows: number;
  cols: number;
  pieceCount: number;
}

export interface PieceGeometry {
  id: string;
  row: number;
  col: number;
  pathSvg: string;
  correctX: number;
  correctY: number;
  imageOffsetX: number;
  imageOffsetY: number;
  boundsLocal: { left: number; top: number; right: number; bottom: number };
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

export interface GenerateOptions {
  imageWidth: number;
  imageHeight: number;
  targetPieceCount: number;
  seed: number | string;
  tabStyle?: TabStyle;
}

// --- rng --------------------------------------------------------------------

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const randRange = (rng: Rng, min: number, max: number): number => min + rng() * (max - min);
const randSign = (rng: Rng): 1 | -1 => (rng() < 0.5 ? -1 : 1);

// --- grid -------------------------------------------------------------------

export function computeGrid(imageWidth: number, imageHeight: number, targetPieceCount: number): GridSpec {
  if (!(imageWidth > 0) || !(imageHeight > 0)) {
    throw new Error('computeGrid: image dimensions must be positive');
  }
  const target = Math.max(4, Math.round(targetPieceCount));
  const aspect = imageWidth / imageHeight;

  let best: GridSpec = { rows: 2, cols: 2, pieceCount: 4 };
  let bestScore = Infinity;

  const maxRows = Math.max(3, Math.ceil(Math.sqrt(target / Math.min(aspect, 4)) * 2) + 1);
  for (let rows = 2; rows <= maxRows; rows++) {
    const ideal = target / rows;
    const candidates = new Set([Math.floor(ideal), Math.ceil(ideal)]);
    for (const cols of candidates) {
      if (cols < 2) continue;
      const count = rows * cols;
      const countErr = Math.abs(count - target) / target;
      const cellAspect = imageWidth / cols / (imageHeight / rows);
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

// --- tab styles ---------------------------------------------------------------

class EdgeBuilder {
  private segments: CubicSegment[] = [];
  private px = 0;
  private py = 0;

  curveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    this.segments.push({ c1: { x: c1x, y: c1y }, c2: { x: c2x, y: c2y }, to: { x, y } });
    this.px = x;
    this.py = y;
  }

  lineTo(x: number, y: number): void {
    const { px, py } = this;
    this.curveTo(px + (x - px) / 3, py + (y - py) / 3, px + (2 * (x - px)) / 3, py + (2 * (y - py)) / 3, x, y);
  }

  build(flip: boolean): CubicSegment[] {
    if (!flip) return this.segments;
    return this.segments.map((s) => ({
      c1: { x: s.c1.x, y: -s.c1.y },
      c2: { x: s.c2.x, y: -s.c2.y },
      to: { x: s.to.x, y: -s.to.y },
    }));
  }
}

function classicEdge(rng: Rng): CubicSegment[] {
  const b = new EdgeBuilder();
  const mid = randRange(rng, 0.42, 0.58);
  const r = randRange(rng, 0.09, 0.12);
  const neck = r * randRange(rng, 0.5, 0.65);
  const headTop = randRange(rng, 0.2, 0.25);
  const cy = headTop - r;
  const k = 0.5523 * r;
  const kNeck = Math.min(k, cy * 0.8);
  const wave = randRange(rng, -0.015, 0.015);
  const a = mid - neck;
  const e = mid + neck;

  b.curveTo(a * 0.4, wave, a * 0.8, wave * 0.5, a, 0);
  b.curveTo(a, cy * 0.9, mid - r, cy - kNeck, mid - r, cy);
  b.curveTo(mid - r, cy + k, mid - k, headTop, mid, headTop);
  b.curveTo(mid + k, headTop, mid + r, cy + k, mid + r, cy);
  b.curveTo(mid + r, cy - kNeck, e, cy * 0.9, e, 0);
  b.curveTo(e + (1 - e) * 0.2, -wave * 0.5, e + (1 - e) * 0.6, -wave, 1, 0);
  return b.build(randSign(rng) < 0);
}

function geometricEdge(rng: Rng): CubicSegment[] {
  const b = new EdgeBuilder();
  const mid = randRange(rng, 0.45, 0.55);
  const baseW = randRange(rng, 0.06, 0.08);
  const topW = baseW * randRange(rng, 1.7, 2.1);
  const h = randRange(rng, 0.16, 0.2);

  b.lineTo(mid - baseW, 0);
  b.lineTo(mid - topW, h);
  b.lineTo(mid + topW, h);
  b.lineTo(mid + baseW, 0);
  b.lineTo(1, 0);
  return b.build(randSign(rng) < 0);
}

function minimalEdge(rng: Rng): CubicSegment[] {
  const b = new EdgeBuilder();
  const mid = randRange(rng, 0.46, 0.54);
  const w = randRange(rng, 0.12, 0.15);
  const h = randRange(rng, 0.12, 0.16);
  const kw = 0.5523 * w;
  const kh = 0.5523 * h;

  b.lineTo(mid - w, 0);
  b.curveTo(mid - w, kh, mid - kw, h, mid, h);
  b.curveTo(mid + kw, h, mid + w, kh, mid + w, 0);
  b.lineTo(1, 0);
  return b.build(randSign(rng) < 0);
}

function buildEdgeSegments(style: TabStyle, rng: Rng): CubicSegment[] {
  switch (style) {
    case 'geometric':
      return geometricEdge(rng);
    case 'minimal':
      return minimalEdge(rng);
    case 'classic':
    default:
      return classicEdge(rng);
  }
}

// --- edges ------------------------------------------------------------------

interface EdgeSet {
  horizontal: CubicSegment[][][];
  vertical: CubicSegment[][][];
}

function generateEdgeSet(rows: number, cols: number, style: TabStyle, rng: Rng): EdgeSet {
  const horizontal: CubicSegment[][][] = [];
  for (let row = 0; row < rows - 1; row++) {
    const rowShapes: CubicSegment[][] = [];
    for (let col = 0; col < cols; col++) rowShapes.push(buildEdgeSegments(style, rng));
    horizontal.push(rowShapes);
  }
  const vertical: CubicSegment[][][] = [];
  for (let row = 0; row < rows; row++) {
    const rowShapes: CubicSegment[][] = [];
    for (let col = 0; col < cols - 1; col++) rowShapes.push(buildEdgeSegments(style, rng));
    vertical.push(rowShapes);
  }
  return { horizontal, vertical };
}

// --- piece generation ---------------------------------------------------------

type Side = 'top' | 'right' | 'bottom' | 'left';

interface CellRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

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

function edgeToWorldCubics(
  segments: CubicSegment[],
  side: Side,
  cell: CellRect,
  tabScale: number,
  reversed: boolean,
): { start: Vec2; cubics: CubicSegment[] } {
  const t = (p: Vec2) => transformEdgePoint(p.x, p.y, side, cell, tabScale);

  if (!reversed) {
    return {
      start: t({ x: 0, y: 0 }),
      cubics: segments.map((s) => ({ c1: t(s.c1), c2: t(s.c2), to: t(s.to) })),
    };
  }

  const starts: Vec2[] = [{ x: 0, y: 0 }];
  for (let i = 0; i < segments.length - 1; i++) starts.push(segments[i].to);

  const cubics: CubicSegment[] = [];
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
      track(c1);
      track(c2);
      track(to);
      cmds.push(`C ${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(to.x)} ${fmt(to.y)}`);
    }
  };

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
