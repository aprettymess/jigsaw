/**
 * Engine smoke test — pure Node, no React Native required.
 * Run: npm run test:engine   (npx tsx scripts/smokeTest.ts)
 *
 * Verifies the invariants the game depends on:
 *  1. grid fitting hits sensible rows/cols for each difficulty range
 *  2. geometry is deterministic per seed and re-randomized across seeds
 *  3. every piece path is a closed M...Z path
 *  4. neighboring pieces share the exact same world-space edge curve
 *  5. tab overhang stays within the tab-scale envelope
 *  6. scatter spawns every piece outside the board at 90°-step rotations
 *  7. snap tolerance accepts in-tolerance placements and rejects others
 */
import {
  computeGrid,
  computeScatterLayout,
  edgeToWorldCubics,
  generateEdgeSet,
  generatePuzzleGeometry,
  isSnapped,
  mulberry32,
} from '../src/engine';
import { SNAP_CONFIG } from '../src/config/constants';

let failures = 0;
function check(name: string, condition: boolean, detail = ''): void {
  if (condition) {
    console.log(`  ok  ${name}`);
  } else {
    failures++;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// --- 1. grid fitting ---------------------------------------------------------
console.log('\n[grid]');
{
  const g = computeGrid(1200, 900, 30);
  check('easy 4:3 lands near 30 pieces', Math.abs(g.pieceCount - 30) <= 5, JSON.stringify(g));
  const cellAspect = 1200 / g.cols / (900 / g.rows);
  check('easy cells are near-square', cellAspect > 0.7 && cellAspect < 1.4, `cellAspect=${cellAspect}`);

  const hard = computeGrid(1200, 900, 180);
  check('hard 4:3 lands near 180 pieces', Math.abs(hard.pieceCount - 180) <= 12, JSON.stringify(hard));

  const tall = computeGrid(900, 1600, 72);
  check('portrait medium lands near 72', Math.abs(tall.pieceCount - 72) <= 8, JSON.stringify(tall));
  check('portrait grid has more rows than cols', tall.rows > tall.cols, JSON.stringify(tall));
}

// --- 2. determinism ------------------------------------------------------------
console.log('\n[determinism]');
{
  const a = generatePuzzleGeometry({ imageWidth: 1200, imageHeight: 900, targetPieceCount: 30, seed: 7, tabStyle: 'classic' });
  const b = generatePuzzleGeometry({ imageWidth: 1200, imageHeight: 900, targetPieceCount: 30, seed: 7, tabStyle: 'classic' });
  const c = generatePuzzleGeometry({ imageWidth: 1200, imageHeight: 900, targetPieceCount: 30, seed: 8, tabStyle: 'classic' });
  check('same seed -> identical geometry', JSON.stringify(a) === JSON.stringify(b));
  check('different seed -> different shapes', JSON.stringify(a.pieces) !== JSON.stringify(c.pieces));
  check('piece count matches rows*cols', a.pieces.length === a.rows * a.cols);
}

// --- 3. path structure ----------------------------------------------------------
console.log('\n[paths]');
{
  for (const style of ['classic', 'geometric', 'minimal'] as const) {
    const geo = generatePuzzleGeometry({ imageWidth: 1000, imageHeight: 800, targetPieceCount: 24, seed: 42, tabStyle: style });
    const allClosed = geo.pieces.every((p) => p.pathSvg.startsWith('M ') && p.pathSvg.endsWith('Z'));
    check(`${style}: all paths closed`, allClosed);
    const allHaveBounds = geo.pieces.every(
      (p) => p.boundsLocal.left < p.boundsLocal.right && p.boundsLocal.top < p.boundsLocal.bottom && p.hitRadius > 0,
    );
    check(`${style}: bounds and hit radii sane`, allHaveBounds);
  }
}

// --- 4. shared edges interlock ---------------------------------------------------
console.log('\n[shared edges]');
{
  const rows = 4;
  const cols = 5;
  const cellW = 250;
  const cellH = 225;
  const tabScale = Math.min(cellW, cellH);
  const edges = generateEdgeSet(rows, cols, 'classic', mulberry32(99));

  // The bottom side of (r, c) and the top side of (r+1, c) use the same
  // horizontal edge on the same boundary line. Forward traversal from the
  // upper cell's perspective vs reversed from the lower must be the same
  // curve, point for point, walked in opposite directions.
  const shape = edges.horizontal[1][2]; // between (1,2) and (2,2)
  const upperCell = { x: 2 * cellW, y: 1 * cellH, width: cellW, height: cellH };
  const lowerCell = { x: 2 * cellW, y: 2 * cellH, width: cellW, height: cellH };

  const fromUpper = edgeToWorldCubics(shape, 'bottom', upperCell, tabScale, true);
  const fromLower = edgeToWorldCubics(shape, 'top', lowerCell, tabScale, false);

  // Reverse the lower cell's traversal and compare to the upper's.
  const pts = (r: { start: { x: number; y: number }; cubics: { c1: any; c2: any; to: any }[] }) => {
    const seq = [r.start];
    for (const c of r.cubics) seq.push(c.c1, c.c2, c.to);
    return seq;
  };
  const upperPts = pts(fromUpper);
  const lowerPts = pts(fromLower).reverse();
  const match =
    upperPts.length === lowerPts.length &&
    upperPts.every((p, i) => Math.abs(p.x - lowerPts[i].x) < 1e-9 && Math.abs(p.y - lowerPts[i].y) < 1e-9);
  check('neighbors traverse the identical world curve', match);
}

// --- 5. tab overhang envelope ------------------------------------------------------
console.log('\n[overhang]');
{
  const geo = generatePuzzleGeometry({ imageWidth: 1200, imageHeight: 900, targetPieceCount: 72, seed: 5, tabStyle: 'classic' });
  const maxOverhang = geo.pieces.reduce((acc, p) => {
    const halfW = geo.cellWidth / 2;
    const halfH = geo.cellHeight / 2;
    const over = Math.max(
      -p.boundsLocal.left - halfW,
      p.boundsLocal.right - halfW,
      -p.boundsLocal.top - halfH,
      p.boundsLocal.bottom - halfH,
    );
    return Math.max(acc, over);
  }, 0);
  const tabScale = Math.min(geo.cellWidth, geo.cellHeight);
  check('tabs overhang < 35% of tab scale', maxOverhang > 0 && maxOverhang < tabScale * 0.35, `overhang=${maxOverhang.toFixed(1)}, scale=${tabScale}`);
}

// --- 6. scatter --------------------------------------------------------------------
console.log('\n[scatter]');
{
  const geo = generatePuzzleGeometry({ imageWidth: 1200, imageHeight: 900, targetPieceCount: 180, seed: 11 });
  const { placements, bounds } = computeScatterLayout(geo, 11);
  const entries = Object.entries(placements);
  check('every piece has a spawn placement', entries.length === geo.pieces.length);
  check(
    'spawn rotations are 90° steps',
    entries.every(([, p]) => [0, 90, 180, 270].includes(p.rotation)),
  );
  const outsideBoard = entries.every(
    ([, p]) => p.x < 0 || p.x > geo.puzzleWidth || p.y < 0 || p.y > geo.puzzleHeight,
  );
  check('pieces spawn around (not on) the board', outsideBoard);
  const insideBounds = entries.every(
    ([, p]) => p.x >= bounds.x && p.x <= bounds.x + bounds.width && p.y >= bounds.y && p.y <= bounds.y + bounds.height,
  );
  check('pieces spawn within reported camera bounds', insideBounds);

  // Rotation is hard-only/toggleable: disabled -> upright spawns, same spots.
  const noRot = computeScatterLayout(geo, 11, false);
  check(
    'rotation disabled -> all pieces spawn upright',
    Object.values(noRot.placements).every((p) => p.rotation === 0),
  );
  check(
    'rotation flag does not change spawn positions',
    Object.entries(noRot.placements).every(
      ([id, p]) => p.x === placements[id].x && p.y === placements[id].y,
    ),
  );
}

// --- 7. snapping --------------------------------------------------------------------
console.log('\n[snapping]');
{
  const piece = { correctX: 500, correctY: 400 };
  const minCell = 200;
  const zoom = 1;
  check(
    'exact placement snaps',
    isSnapped({ x: 500, y: 400, rotation: 0 }, piece, zoom, minCell, SNAP_CONFIG),
  );
  check(
    'placement within tolerance snaps',
    isSnapped({ x: 500 + SNAP_CONFIG.positionToleranceScreenPx - 1, y: 400, rotation: 5 }, piece, zoom, minCell, SNAP_CONFIG),
  );
  check(
    'placement outside position tolerance does not snap',
    !isSnapped({ x: 500 + SNAP_CONFIG.positionToleranceScreenPx * 2, y: 400, rotation: 0 }, piece, zoom, minCell, SNAP_CONFIG),
  );
  check(
    'wrong rotation does not snap',
    !isSnapped({ x: 500, y: 400, rotation: 90 }, piece, zoom, minCell, SNAP_CONFIG),
  );
  check(
    '360° counts as correct rotation',
    isSnapped({ x: 500, y: 400, rotation: 360 }, piece, zoom, minCell, SNAP_CONFIG),
  );
  // Zoomed out, world tolerance grows but is clamped by cell fraction.
  check(
    'zoomed-out snap is clamped to a cell fraction',
    !isSnapped({ x: 500 + minCell, y: 400, rotation: 0 }, piece, 0.05, minCell, SNAP_CONFIG),
  );
}

console.log(failures === 0 ? '\nAll engine checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
