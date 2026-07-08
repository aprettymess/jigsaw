import { create } from 'zustand';

import {
  COIN_REWARD,
  HINTS_PER_GAME,
  ROTATION_STEP_DEG,
  SESSION_AUTOSAVE_INTERVAL_S,
  SNAP_CONFIG,
} from '../config/constants';
import { computeScatterLayout, generatePuzzleGeometry, hashSeed, isSnapped, normalizeDeg } from '../engine';
import { pushOneProgress } from '../services/backend';
import { completeFeedback, hintFeedback, snapFeedback } from '../services/feedback';
import { clearSavedSession, saveSavedSession } from '../services/storage';
import type {
  CompletionResult,
  Difficulty,
  PiecePlacement,
  Puzzle,
  PuzzleGeometry,
  RectT,
  SavedSession,
  SessionStatus,
  TabStyle,
} from '../types';
import { computeStars } from '../utils/stars';
import { useAuthStore } from './useAuthStore';
import { useProgressStore } from './useProgressStore';

export interface StartSessionParams {
  puzzle: Puzzle;
  difficulty: Difficulty;
  targetPieceCount: number;
  starThresholds: [number, number];
  tabStyle: TabStyle;
  /** Hard-only mechanic: easy/medium pass false so pieces spawn upright. */
  rotationEnabled: boolean;
  /** Restore a previously-saved in-progress session (same puzzle+difficulty). */
  resume?: SavedSession | null;
}

interface SessionState {
  status: SessionStatus;
  puzzle: Puzzle | null;
  difficulty: Difficulty | null;
  targetPieceCount: number;
  starThresholds: [number, number];
  tabStyle: TabStyle;
  seed: number;
  geometry: PuzzleGeometry | null;
  scatterBounds: RectT | null;
  placements: Record<string, PiecePlacement>;
  /** Render/z-order of UNLOCKED pieces; last entry draws on top. */
  pieceOrder: string[];
  lockedCount: number;
  moveCount: number;
  elapsedSeconds: number;
  selectedPieceId: string | null;
  lastResult: CompletionResult | null;
  hintsRemaining: number;
  rotationEnabled: boolean;

  start: (params: StartSessionParams) => void;
  grabPiece: (id: string) => void;
  dropPiece: (id: string, x: number, y: number, zoom: number) => void;
  rotatePiece: (id: string, zoom: number) => void;
  useHint: () => void;
  /** +1 hint, earned by watching a rewarded ad. */
  addBonusHint: () => void;
  selectPiece: (id: string | null) => void;
  pause: () => void;
  resumePlay: () => void;
  tick: () => void;
  restart: () => void;
  giveUp: () => void;
  reset: () => void;
}

function newInstanceSeed(puzzleId: string, difficulty: Difficulty): number {
  // Re-randomized per session so replays get fresh shapes (§4.1 step 5);
  // stored in the saved session so resume regenerates identical geometry.
  return hashSeed(`${puzzleId}:${difficulty}:${Date.now()}:${Math.random()}`);
}

function buildSavedSession(state: SessionState): SavedSession | null {
  if (!state.puzzle || !state.difficulty) return null;
  return {
    puzzleId: state.puzzle.id,
    difficulty: state.difficulty,
    seed: state.seed,
    tabStyle: state.tabStyle,
    targetPieceCount: state.targetPieceCount,
    starThresholds: state.starThresholds,
    placements: state.placements,
    pieceOrder: state.pieceOrder,
    moveCount: state.moveCount,
    elapsedSeconds: state.elapsedSeconds,
    hintsRemaining: state.hintsRemaining,
    rotationEnabled: state.rotationEnabled,
    savedAt: new Date().toISOString(),
  };
}

function persist(state: SessionState): void {
  const saved = buildSavedSession(state);
  if (saved) void saveSavedSession(saved);
}

export const useSessionStore = create<SessionState>((set, get) => ({
  status: 'idle',
  puzzle: null,
  difficulty: null,
  targetPieceCount: 0,
  starThresholds: [0, 0],
  tabStyle: 'classic',
  seed: 0,
  geometry: null,
  scatterBounds: null,
  placements: {},
  pieceOrder: [],
  lockedCount: 0,
  moveCount: 0,
  elapsedSeconds: 0,
  selectedPieceId: null,
  lastResult: null,
  hintsRemaining: HINTS_PER_GAME,
  rotationEnabled: true,

  start: (params) => {
    const resume = params.resume ?? null;
    const seed = resume ? resume.seed : newInstanceSeed(params.puzzle.id, params.difficulty);
    const tabStyle = resume ? resume.tabStyle : params.tabStyle;
    const targetPieceCount = resume ? resume.targetPieceCount : params.targetPieceCount;
    // Old saves (pre-flag) were all rotation-enabled; default true keeps them
    // solvable (rotated pieces still need the rotate control).
    const rotationEnabled = resume ? (resume.rotationEnabled ?? true) : params.rotationEnabled;

    // Deterministic per seed: resume regenerates the exact same shapes, so
    // only placements/timer need to be persisted, never the geometry itself.
    const geometry = generatePuzzleGeometry({
      imageWidth: params.puzzle.imageWidth,
      imageHeight: params.puzzle.imageHeight,
      targetPieceCount,
      seed,
      tabStyle,
    });
    const scatter = computeScatterLayout(geometry, seed, rotationEnabled);

    let placements = scatter.placements;
    let pieceOrder = geometry.pieces.map((p) => p.id);
    let moveCount = 0;
    let elapsedSeconds = 0;
    let hintsRemaining = HINTS_PER_GAME;

    if (resume) {
      const idsMatch = geometry.pieces.every((p) => resume.placements[p.id] != null);
      if (idsMatch) {
        placements = resume.placements;
        pieceOrder = resume.pieceOrder.filter((id) => !resume.placements[id]?.locked);
        moveCount = resume.moveCount;
        elapsedSeconds = resume.elapsedSeconds;
        hintsRemaining = resume.hintsRemaining ?? HINTS_PER_GAME;
      }
    }

    const lockedCount = Object.values(placements).filter((p) => p.locked).length;

    set({
      status: 'playing',
      puzzle: params.puzzle,
      difficulty: params.difficulty,
      targetPieceCount,
      starThresholds: resume ? resume.starThresholds : params.starThresholds,
      tabStyle,
      seed,
      geometry,
      scatterBounds: scatter.bounds,
      placements,
      pieceOrder: pieceOrder.filter((id) => !placements[id]?.locked),
      lockedCount,
      moveCount,
      elapsedSeconds,
      selectedPieceId: null,
      lastResult: null,
      hintsRemaining,
      rotationEnabled,
    });
    persist(get());
  },

  grabPiece: (id) => {
    const state = get();
    if (state.status !== 'playing' || state.placements[id]?.locked) return;
    set({
      pieceOrder: [...state.pieceOrder.filter((pid) => pid !== id), id],
      selectedPieceId: id,
    });
  },

  dropPiece: (id, x, y, zoom) => {
    const state = get();
    const geometry = state.geometry;
    const piece = geometry?.pieces.find((p) => p.id === id);
    const prev = state.placements[id];
    if (state.status !== 'playing' || !geometry || !piece || !prev || prev.locked) return;

    const minCell = Math.min(geometry.cellWidth, geometry.cellHeight);
    const candidate = { x, y, rotation: prev.rotation };
    // Snap is checked against the piece's OWN slot only — pieces never snap
    // to incorrect slots (§4.4).
    const snapped = isSnapped(candidate, piece, zoom, minCell, SNAP_CONFIG);

    const placement: PiecePlacement = snapped
      ? { x: piece.correctX, y: piece.correctY, rotation: 0, locked: true }
      : { ...candidate, locked: false };
    // Incorrect drops stay where dropped (open UX call — see README).

    const placements = { ...state.placements, [id]: placement };
    const lockedCount = state.lockedCount + (snapped ? 1 : 0);

    set({
      placements,
      lockedCount,
      pieceOrder: snapped ? state.pieceOrder.filter((pid) => pid !== id) : state.pieceOrder,
      // Move counter increments on every drop, correct or not (§4.4).
      moveCount: state.moveCount + 1,
      selectedPieceId: snapped ? null : state.selectedPieceId,
    });

    if (snapped) snapFeedback();
    if (lockedCount === geometry.pieceCount) {
      finishSession(set, get);
    } else {
      persist(get());
    }
  },

  rotatePiece: (id, zoom) => {
    const state = get();
    const geometry = state.geometry;
    const piece = geometry?.pieces.find((p) => p.id === id);
    const prev = state.placements[id];
    if (!state.rotationEnabled) return;
    if (state.status !== 'playing' || !geometry || !piece || !prev || prev.locked) return;

    const rotation = normalizeDeg(prev.rotation + ROTATION_STEP_DEG);
    const candidate = { x: prev.x, y: prev.y, rotation };
    const minCell = Math.min(geometry.cellWidth, geometry.cellHeight);
    // A piece already sitting on its slot can lock the moment its rotation
    // becomes correct.
    const snapped = isSnapped(candidate, piece, zoom, minCell, SNAP_CONFIG);

    const placement: PiecePlacement = snapped
      ? { x: piece.correctX, y: piece.correctY, rotation: 0, locked: true }
      : { ...candidate, locked: false };
    const placements = { ...state.placements, [id]: placement };
    const lockedCount = state.lockedCount + (snapped ? 1 : 0);

    set({
      placements,
      lockedCount,
      pieceOrder: snapped ? state.pieceOrder.filter((pid) => pid !== id) : state.pieceOrder,
      selectedPieceId: snapped ? null : state.selectedPieceId,
    });

    if (snapped) snapFeedback();
    if (lockedCount === geometry.pieceCount) {
      finishSession(set, get);
    } else {
      persist(get());
    }
  },

  useHint: () => {
    const state = get();
    const geometry = state.geometry;
    if (state.status !== 'playing' || !geometry || state.hintsRemaining <= 0) return;
    const candidates = state.pieceOrder.filter((id) => !state.placements[id]?.locked);
    if (candidates.length === 0) return;
    // Deliberately Math.random, not the seeded rng: hints are a runtime aid,
    // not part of the reproducible puzzle instance.
    const id = candidates[Math.floor(Math.random() * candidates.length)];
    const piece = geometry.pieces.find((p) => p.id === id);
    if (!piece) return;

    const placements = {
      ...state.placements,
      [id]: { x: piece.correctX, y: piece.correctY, rotation: 0, locked: true },
    };
    const lockedCount = state.lockedCount + 1;
    set({
      placements,
      lockedCount,
      pieceOrder: state.pieceOrder.filter((pid) => pid !== id),
      selectedPieceId: state.selectedPieceId === id ? null : state.selectedPieceId,
      hintsRemaining: state.hintsRemaining - 1,
      // A hint counts as a move: beating par should require skill, not hints.
      moveCount: state.moveCount + 1,
    });
    hintFeedback();
    if (lockedCount === geometry.pieceCount) {
      finishSession(set, get);
    } else {
      persist(get());
    }
  },

  addBonusHint: () => {
    const state = get();
    if (state.status !== 'playing' && state.status !== 'paused') return;
    set({ hintsRemaining: Math.min(state.hintsRemaining + 1, 9) });
    persist(get());
  },

  selectPiece: (id) => {
    const state = get();
    if (id !== null && state.placements[id]?.locked) return;
    set({ selectedPieceId: id });
  },

  pause: () => {
    if (get().status !== 'playing') return;
    set({ status: 'paused' });
    persist(get());
  },

  resumePlay: () => {
    if (get().status !== 'paused') return;
    set({ status: 'playing' });
  },

  tick: () => {
    const state = get();
    if (state.status !== 'playing') return;
    const elapsedSeconds = state.elapsedSeconds + 1;
    set({ elapsedSeconds });
    if (elapsedSeconds % SESSION_AUTOSAVE_INTERVAL_S === 0) persist(get());
  },

  restart: () => {
    const state = get();
    if (!state.puzzle || !state.difficulty) return;
    void clearSavedSession();
    // Fresh seed => fresh shapes and scatter for the same puzzle (§4.1).
    get().start({
      puzzle: state.puzzle,
      difficulty: state.difficulty,
      targetPieceCount: state.targetPieceCount,
      starThresholds: state.starThresholds,
      tabStyle: state.tabStyle,
      rotationEnabled: state.rotationEnabled,
    });
  },

  giveUp: () => {
    void clearSavedSession();
    get().reset();
  },

  reset: () => {
    set({
      status: 'idle',
      puzzle: null,
      difficulty: null,
      geometry: null,
      scatterBounds: null,
      placements: {},
      pieceOrder: [],
      lockedCount: 0,
      moveCount: 0,
      elapsedSeconds: 0,
      selectedPieceId: null,
      lastResult: null,
      hintsRemaining: HINTS_PER_GAME,
      rotationEnabled: true,
    });
  },
}));

function finishSession(
  set: (partial: Partial<SessionState>) => void,
  get: () => SessionState,
): void {
  const state = get();
  if (!state.puzzle || !state.difficulty) return;

  const stars = computeStars(state.elapsedSeconds, state.starThresholds);
  const coinsAwarded = COIN_REWARD[state.difficulty];

  const bests = useProgressStore
    .getState()
    .applyResult(state.puzzle.id, state.difficulty, stars, state.elapsedSeconds, state.moveCount);
  const userId = useAuthStore.getState().userId;
  if (userId) void pushOneProgress(userId, state.puzzle.id, state.difficulty, bests.merged);
  useAuthStore.getState().addCoins(coinsAwarded);
  completeFeedback();
  void clearSavedSession();

  set({
    status: 'completed',
    selectedPieceId: null,
    lastResult: {
      stars,
      timeSeconds: state.elapsedSeconds,
      moveCount: state.moveCount,
      // Theoretical minimum: every piece placed with a single correct move.
      parMoves: state.geometry?.pieceCount ?? 0,
      coinsAwarded,
      isNewBestStars: bests.isNewBestStars,
      isNewBestTime: bests.isNewBestTime,
      isNewBestMoves: bests.isNewBestMoves,
    },
  });
}
