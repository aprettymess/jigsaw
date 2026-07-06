import type { Difficulty, TabStyle } from '../types';

/**
 * Difficulty -> target piece count. These are starting points inside the
 * ranges from the design brief (Easy ~20-35, Medium ~60-90, Hard ~150-225)
 * and are expected to be tuned during playtesting. The actual count for a
 * given puzzle is derived from these plus the image aspect ratio, and is
 * deterministic per (puzzle, difficulty).
 */
export const DIFFICULTY_TARGET_PIECES: Record<Difficulty, number> = {
  easy: 30,
  medium: 72,
  hard: 180,
};

/**
 * Default star thresholds expressed as seconds-per-piece:
 * [threeStarMax, twoStarMax]. Multiplied by the actual piece count when a
 * puzzle has no explicit thresholds in the catalog. Easy is relaxed, hard is
 * tight, per the brief's "timer pressure" column.
 */
export const STAR_SECONDS_PER_PIECE: Record<Difficulty, [number, number]> = {
  easy: [8, 16],
  medium: [6, 12],
  hard: [5, 10],
};

/** Coins granted on completion (design-only economy, see CLAUDE.md §9). */
export const COIN_REWARD: Record<Difficulty, number> = {
  easy: 50,
  medium: 150,
  hard: 400,
};

/**
 * Snap tolerances — the single place to tune them (per CLAUDE.md §4.3 these
 * need on-device tuning; do not scatter magic numbers elsewhere).
 *
 * Position tolerance is defined in *screen* pixels and converted to world
 * units at the current zoom level, clamped so that zoomed far out a piece
 * can never snap from more than a fraction of a cell away.
 */
export const SNAP_CONFIG = {
  positionToleranceScreenPx: 44,
  positionToleranceMaxCellFraction: 0.5,
  rotationToleranceDeg: 15,
};

/** Primary rotation control rotates in fixed steps (see README: open questions). */
export const ROTATION_STEP_DEG = 90;

export const CAMERA = {
  minZoom: 0.05,
  maxZoom: 6,
  /** Extra margin factor when fitting the scatter area on first layout. */
  fitPadding: 1.02,
  /**
   * The initial camera never zooms out so far that the board occupies less
   * than this fraction of the limiting screen dimension — the board should
   * dominate the screen; far-flung pieces are reached by panning (or the
   * re-center button).
   */
  initialBoardFraction: 0.66,
};

/** Ghost guide image opacity inside the board frame (Settings toggle). */
export const GHOST_PREVIEW_OPACITY = 0.09;

/** Hints per puzzle session: each auto-places one random piece. */
export const HINTS_PER_GAME = 3;

export const DEFAULT_TAB_STYLE: TabStyle = 'classic';

/** Autosave the in-progress session every N timer ticks (seconds). */
export const SESSION_AUTOSAVE_INTERVAL_S = 10;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const TAB_STYLE_LABELS: Record<TabStyle, string> = {
  classic: 'Classic',
  geometric: 'Geometric',
  minimal: 'Minimal',
};
