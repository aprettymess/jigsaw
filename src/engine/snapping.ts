import type { PieceGeometry, PiecePlacement } from './types';

export function normalizeDeg(angle: number): number {
  const m = angle % 360;
  return m < 0 ? m + 360 : m;
}

/** Smallest absolute angular difference in degrees, in [0, 180]. */
export function angleDiffDeg(a: number, b: number): number {
  const d = Math.abs(normalizeDeg(a) - normalizeDeg(b)) % 360;
  return d > 180 ? 360 - d : d;
}

export interface SnapConfig {
  positionToleranceScreenPx: number;
  positionToleranceMaxCellFraction: number;
  rotationToleranceDeg: number;
}

/**
 * A piece snaps only when BOTH position and rotation are within tolerance of
 * its true slot (CLAUDE.md §4.3). Position tolerance is screen-constant:
 * converted from screen px to world units at the current zoom, clamped so a
 * zoomed-out view can't snap pieces from absurd distances.
 */
export function isSnapped(
  placement: Pick<PiecePlacement, 'x' | 'y' | 'rotation'>,
  piece: Pick<PieceGeometry, 'correctX' | 'correctY'>,
  zoom: number,
  minCellDimension: number,
  cfg: SnapConfig,
): boolean {
  const worldTol = Math.min(
    cfg.positionToleranceScreenPx / Math.max(zoom, 1e-6),
    minCellDimension * cfg.positionToleranceMaxCellFraction,
  );
  const dx = placement.x - piece.correctX;
  const dy = placement.y - piece.correctY;
  if (dx * dx + dy * dy > worldTol * worldTol) return false;
  return angleDiffDeg(placement.rotation, 0) <= cfg.rotationToleranceDeg;
}
