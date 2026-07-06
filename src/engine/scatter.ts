import { mulberry32, randInt, randRange } from './rng';
import type { PiecePlacement, PuzzleGeometry, RectT, Vec2 } from './types';

export interface ScatterResult {
  placements: Record<string, PiecePlacement>;
  /** World rect containing the board plus every scattered piece (camera fit). */
  bounds: RectT;
}

/**
 * Netflix-style spawn: pieces land scattered on the open canvas around the
 * board frame (no separate tray). Slots are generated on concentric
 * rectangular rings around the board, shuffled, then jittered. With
 * `rotationEnabled` every piece spawns at a random rotation in 90° steps;
 * otherwise all pieces spawn upright (easy/medium, or hard with the toggle
 * off). The rng draw happens either way so positions are identical across
 * both modes for the same seed.
 */
export function computeScatterLayout(
  geometry: PuzzleGeometry,
  seed: number,
  rotationEnabled = true,
): ScatterResult {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const { puzzleWidth: W, puzzleHeight: H } = geometry;
  // Tight ring spacing: pieces hug the board so the initial view stays
  // dominated by the image instead of empty canvas.
  const step = Math.max(geometry.cellWidth, geometry.cellHeight) * 1.12;

  const slots: Vec2[] = [];
  let ring = 1;
  while (slots.length < geometry.pieces.length && ring <= 40) {
    const left = -ring * step;
    const top = -ring * step;
    const right = W + ring * step;
    const bottom = H + ring * step;
    const nx = Math.max(2, Math.round((right - left) / step));
    const ny = Math.max(2, Math.round((bottom - top) / step));
    for (let i = 0; i <= nx; i++) {
      const x = left + (i * (right - left)) / nx;
      slots.push({ x, y: top }, { x, y: bottom });
    }
    for (let j = 1; j < ny; j++) {
      const y = top + (j * (bottom - top)) / ny;
      slots.push({ x: left, y }, { x: right, y });
    }
    ring++;
  }

  // Fisher–Yates shuffle with the seeded rng.
  for (let i = slots.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    const tmp = slots[i];
    slots[i] = slots[j];
    slots[j] = tmp;
  }

  const placements: Record<string, PiecePlacement> = {};
  let minX = 0;
  let minY = 0;
  let maxX = W;
  let maxY = H;
  geometry.pieces.forEach((piece, index) => {
    const slot = slots[index % slots.length];
    const spawnRotation = randInt(rng, 0, 3) * 90;
    const placement: PiecePlacement = {
      x: slot.x + randRange(rng, -step * 0.18, step * 0.18),
      y: slot.y + randRange(rng, -step * 0.18, step * 0.18),
      rotation: rotationEnabled ? spawnRotation : 0,
      locked: false,
    };
    placements[piece.id] = placement;
    if (placement.x < minX) minX = placement.x;
    if (placement.x > maxX) maxX = placement.x;
    if (placement.y < minY) minY = placement.y;
    if (placement.y > maxY) maxY = placement.y;
  });

  // Bounds from the ACTUAL placements (plus a piece-sized margin), not the
  // theoretical ring extent — keeps the camera fit tight.
  const margin = step;
  return {
    placements,
    bounds: {
      x: minX - margin,
      y: minY - margin,
      width: maxX - minX + 2 * margin,
      height: maxY - minY + 2 * margin,
    },
  };
}
