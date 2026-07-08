export type {
  TabStyle,
  Vec2,
  RectT,
  CubicSegment,
  EdgeShape,
  GridSpec,
  PieceGeometry,
  PuzzleGeometry,
  PiecePlacement,
} from '../engine/types';
import type { PiecePlacement, TabStyle } from '../engine/types';

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
export const TAB_STYLES: TabStyle[] = ['classic', 'geometric', 'minimal'];

// ---------------------------------------------------------------------------
// Catalog (static definition data, fetched from backend and cached locally)
// ---------------------------------------------------------------------------

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  isComingSoon: boolean;
  thumbnailUrl: string | null;
  locked: boolean;
  coinPrice: number | null;
}

export interface Puzzle {
  id: string;
  categoryId: string;
  name: string;
  imageUrl: string;
  thumbnailUrl: string;
  imageWidth: number;
  imageHeight: number;
  source: 'curated' | 'user_upload';
  ownerUserId: string | null;
  sortOrder: number;
  locked: boolean;
  coinPrice: number | null;
  /** Moderation state; curated content is always 'approved'. */
  status: 'pending' | 'approved' | 'rejected';
}

export interface DifficultyConfig {
  puzzleId: string;
  difficulty: Difficulty;
  targetPieceCount: number;
  /** [maxSecondsForThreeStars, maxSecondsForTwoStars]; null = use defaults. */
  starTimeThresholdsSeconds: [number, number] | null;
}

export interface Catalog {
  version: string;
  fetchedAt: string;
  source: 'placeholder' | 'cache' | 'remote';
  categories: Category[];
  puzzles: Puzzle[];
  difficultyConfigs: DifficultyConfig[];
}

// ---------------------------------------------------------------------------
// Session (runtime data, resumable across app restarts)
// ---------------------------------------------------------------------------

export type SessionStatus = 'idle' | 'playing' | 'paused' | 'completed';

export interface SavedSession {
  puzzleId: string;
  difficulty: Difficulty;
  seed: number;
  tabStyle: TabStyle;
  targetPieceCount: number;
  starThresholds: [number, number];
  placements: Record<string, PiecePlacement>;
  pieceOrder: string[];
  moveCount: number;
  elapsedSeconds: number;
  /** Optional for saves written before hints existed. */
  hintsRemaining?: number;
  /** Optional for saves written before rotation became hard-only/toggleable. */
  rotationEnabled?: boolean;
  savedAt: string;
}

export interface CompletionResult {
  stars: number;
  timeSeconds: number;
  moveCount: number;
  /** Theoretical minimum moves = piece count (competitive benchmark). */
  parMoves: number;
  coinsAwarded: number;
  isNewBestStars: boolean;
  isNewBestTime: boolean;
  isNewBestMoves: boolean;
}

// ---------------------------------------------------------------------------
// Persistent save data (per user, per puzzle, per difficulty)
// ---------------------------------------------------------------------------

export interface PuzzleProgress {
  completed: boolean;
  bestStars: number;
  bestTimeSeconds: number | null;
  /** Fewest moves ever used to finish (par = piece count); null = never. */
  bestMoves: number | null;
}

export interface Profile {
  userId: string;
  displayName: string;
  coinBalance: number;
  isAnonymous: boolean;
  /** Set once the account is linked to email/Google; null for guests. */
  email: string | null;
  /** Moderator: unlocks the in-app Admin screen (profiles.is_admin). */
  isAdmin: boolean;
}
