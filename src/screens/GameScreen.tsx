import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSharedValue } from 'react-native-reanimated';

import { absoluteFill, colors } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { maybeShowInterstitialAfterCompletion } from '../services/ads';
import { startMusic, stopMusic } from '../services/music';
import { loadSavedSession } from '../services/storage';
import { progressKey } from '../services/progressService';
import { useCatalogStore } from '../state/useCatalogStore';
import { useProgressStore } from '../state/useProgressStore';
import { useSessionStore } from '../state/useSessionStore';
import { getStarThresholds, getTargetPieceCount } from '../utils/difficulty';
import { isPuzzleGateUnlocked } from '../utils/progressSelectors';
import { CompletionOverlay } from '../components/game/CompletionOverlay';
import { GameHUD } from '../components/game/GameHUD';
import { PauseMenu } from '../components/game/PauseMenu';
import { PuzzleCanvas } from '../components/game/PuzzleCanvas';

type Props = NativeStackScreenProps<RootStackParamList, 'Game'>;

export function GameScreen({ navigation, route }: Props) {
  const catalog = useCatalogStore((s) => s.catalog);
  const status = useSessionStore((s) => s.status);
  const progress = useProgressStore((s) => s.progress);

  const zoom = useSharedValue(1);
  const [booted, setBooted] = useState(false);
  const [recenterNonce, setRecenterNonce] = useState(0);

  const puzzle = catalog.puzzles.find((p) => p.id === route.params.puzzleId);

  // Start (or resume) the session for this route.
  useEffect(() => {
    if (!puzzle) return;
    let cancelled = false;
    void (async () => {
      const saved = await loadSavedSession();
      if (cancelled) return;
      const resume =
        saved && saved.puzzleId === puzzle.id && saved.difficulty === route.params.difficulty
          ? saved
          : null;
      useSessionStore.getState().start({
        puzzle,
        difficulty: route.params.difficulty,
        targetPieceCount: getTargetPieceCount(catalog, puzzle.id, route.params.difficulty),
        starThresholds: getStarThresholds(catalog, puzzle, route.params.difficulty),
        tabStyle: route.params.tabStyle,
        // ?? true: routes mounted before this param existed (hot reload).
        rotationEnabled: route.params.rotationEnabled ?? true,
        resume,
      });
      setBooted(true);
    })();
    return () => {
      cancelled = true;
      useSessionStore.getState().reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle?.id, route.params.difficulty, route.params.tabStyle, route.params.rotationEnabled]);

  // 1-second game timer while playing.
  useEffect(() => {
    if (status !== 'playing') return;
    const interval = setInterval(() => useSessionStore.getState().tick(), 1000);
    return () => clearInterval(interval);
  }, [status]);

  // Interstitial ad at the natural break after completion (every 2nd finish;
  // silently does nothing in Expo Go / on web).
  useEffect(() => {
    if (status === 'completed') maybeShowInterstitialAfterCompletion();
  }, [status]);

  // Background music for the whole game scene (respects the Music toggle).
  useEffect(() => {
    startMusic();
    return () => stopMusic();
  }, []);

  // Android hardware back opens the pause menu instead of leaving mid-game.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const s = useSessionStore.getState().status;
      if (s === 'playing') {
        useSessionStore.getState().pause();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const nextPuzzle = useMemo(() => {
    if (!puzzle) return null;
    const categoryPuzzles = catalog.puzzles
      .filter((p) => p.categoryId === puzzle.categoryId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const index = categoryPuzzles.findIndex((p) => p.id === puzzle.id);
    if (index < 0 || index + 1 >= categoryPuzzles.length) return null;
    const candidate = categoryPuzzles[index + 1];
    // Completing the current puzzle unlocks the gate, but coin-locked
    // puzzles still need the (stubbed) unlock, so exclude them here.
    const mockUnlocked = useProgressStore.getState().mockUnlockedIds.includes(candidate.id);
    if (candidate.locked && !mockUnlocked) return null;
    if (!isPuzzleGateUnlocked(categoryPuzzles, useProgressStore.getState().progress, index + 1)) return null;
    return candidate;
  }, [puzzle, catalog, status]); // status: recompute after completion updates progress

  // Defensive: the puzzle disappeared from the catalog (e.g. remote refresh).
  useEffect(() => {
    if (!puzzle) navigation.goBack();
  }, [puzzle, navigation]);
  if (!puzzle) return null;

  const bestTimeSeconds = progress[progressKey(puzzle.id, route.params.difficulty)]?.bestTimeSeconds ?? null;

  return (
    <View style={styles.root}>
      <PuzzleCanvas zoom={zoom} recenterNonce={recenterNonce} />
      <GameHUD zoom={zoom} onRecenter={() => setRecenterNonce((n) => n + 1)} />

      {!booted && (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}

      {status === 'paused' && (
        <PauseMenu
          onResume={() => useSessionStore.getState().resumePlay()}
          onRestart={() => useSessionStore.getState().restart()}
          onGiveUp={() => {
            useSessionStore.getState().giveUp();
            navigation.goBack();
          }}
          onSettings={() => navigation.navigate('Settings')}
        />
      )}

      {status === 'completed' && (
        <CompletionOverlay
          bestTimeSeconds={bestTimeSeconds}
          hasNextPuzzle={nextPuzzle != null}
          onReplay={() => useSessionStore.getState().restart()}
          onNext={() => {
            if (nextPuzzle) {
              navigation.replace('Game', {
                puzzleId: nextPuzzle.id,
                difficulty: route.params.difficulty,
                tabStyle: route.params.tabStyle,
                rotationEnabled: route.params.rotationEnabled ?? true,
              });
            }
          }}
          onBackToLevels={() => navigation.goBack()}
          onLeaderboard={() =>
            navigation.navigate('Leaderboard', {
              puzzleId: puzzle.id,
              difficulty: route.params.difficulty,
            })
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvasBackground },
  loading: {
    ...absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvasBackground,
  },
});
