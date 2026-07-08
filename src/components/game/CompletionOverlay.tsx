import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { absoluteFill, colors, fontSize, radius, spacing } from '../../config/theme';
import { useSessionStore } from '../../state/useSessionStore';
import { formatTime } from '../../utils/format';
import { Button } from '../common/Button';

interface Props {
  bestTimeSeconds: number | null;
  hasNextPuzzle: boolean;
  onReplay: () => void;
  onNext: () => void;
  onBackToLevels: () => void;
  onLeaderboard: () => void;
}

export function CompletionOverlay({
  bestTimeSeconds,
  hasNextPuzzle,
  onReplay,
  onNext,
  onBackToLevels,
  onLeaderboard,
}: Props) {
  const puzzle = useSessionStore((s) => s.puzzle);
  const result = useSessionStore((s) => s.lastResult);
  if (!puzzle || !result) return null;

  return (
    <Animated.View entering={FadeIn.duration(400)} style={styles.backdrop}>
      <View style={styles.panel}>
        <Text style={styles.title}>Puzzle Complete!</Text>

        {/* Completed image reveal */}
        <Animated.View entering={ZoomIn.delay(150).duration(400)}>
          <Image source={{ uri: puzzle.imageUrl }} style={styles.reveal} resizeMode="cover" />
        </Animated.View>

        {/* Animated star rating */}
        <View style={styles.starsRow}>
          {[1, 2, 3].map((i) => (
            <Animated.Text
              key={i}
              entering={ZoomIn.delay(400 + i * 250).duration(350)}
              style={[styles.star, { color: i <= result.stars ? colors.accent : colors.border }]}
            >
              ★
            </Animated.Text>
          ))}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{formatTime(result.timeSeconds)}</Text>
            <Text style={styles.statLabel}>{result.isNewBestTime ? 'time — new best!' : 'time'}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>
              {bestTimeSeconds != null ? formatTime(bestTimeSeconds) : '--:--'}
            </Text>
            <Text style={styles.statLabel}>best time</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{result.moveCount}</Text>
            <Text style={styles.statLabel}>
              {result.isNewBestMoves ? `moves (min ${result.parMoves}) — best!` : `moves (min ${result.parMoves})`}
            </Text>
          </View>
        </View>

        <Text style={styles.coins}>+{result.coinsAwarded} coins</Text>

        <View style={styles.buttons}>
          {hasNextPuzzle && <Button label="Next Puzzle" onPress={onNext} />}
          <Button label="Leaderboard" variant="secondary" onPress={onLeaderboard} />
          <Button label="Replay" variant="secondary" onPress={onReplay} />
          <Button label="Back to Levels" variant="ghost" onPress={onBackToLevels} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  panel: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
  },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: '800' },
  reveal: { width: 260, height: 195, borderRadius: radius.md },
  starsRow: { flexDirection: 'row', gap: spacing.sm },
  star: { fontSize: 44, lineHeight: 50 },
  statsRow: { flexDirection: 'row', gap: spacing.lg },
  stat: { alignItems: 'center' },
  statValue: { color: colors.text, fontSize: fontSize.lg, fontWeight: '800' },
  statLabel: { color: colors.textDim, fontSize: fontSize.xs },
  coins: { color: colors.accent, fontSize: fontSize.md, fontWeight: '800' },
  buttons: { alignSelf: 'stretch', gap: spacing.sm },
});
