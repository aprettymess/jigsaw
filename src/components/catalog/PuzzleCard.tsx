import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '../../config/theme';
import { DIFFICULTIES } from '../../types';
import type { Puzzle, PuzzleProgress } from '../../types';
import { bestStarsFor } from '../../utils/progressSelectors';
import { StarRating } from '../common/StarRating';
import { LockedOverlay } from './LockedOverlay';

interface Props {
  puzzle: Puzzle;
  index: number;
  progress: Record<string, PuzzleProgress>;
  gateLocked: boolean;
  coinLocked: boolean;
  onPress: () => void;
}

export function PuzzleCard({ puzzle, index, progress, gateLocked, coinLocked, onPress }: Props) {
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={onPress}>
      <Image source={{ uri: puzzle.thumbnailUrl }} style={styles.thumb} resizeMode="cover" />
      <View style={styles.meta}>
        <Text style={styles.name} numberOfLines={1}>
          {index + 1}. {puzzle.name}
        </Text>
        <View style={styles.starsRow}>
          {DIFFICULTIES.map((d) => (
            <StarRating key={d} stars={bestStarsFor(progress, puzzle.id, d)} size={11} />
          ))}
        </View>
      </View>
      {gateLocked && <LockedOverlay caption="Complete the previous puzzle to unlock" />}
      {!gateLocked && coinLocked && <LockedOverlay coinPrice={puzzle.coinPrice} />}
      {puzzle.status === 'pending' && (
        <View style={styles.statusRibbon}>
          <Text style={styles.statusText}>In review</Text>
        </View>
      )}
      {puzzle.status === 'rejected' && (
        <View style={[styles.statusRibbon, styles.statusRejected]}>
          <Text style={styles.statusText}>Rejected</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    margin: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  thumb: { width: '100%', aspectRatio: 4 / 3 },
  meta: { padding: spacing.sm + 2, gap: 4 },
  name: { color: colors.text, fontSize: fontSize.sm, fontWeight: '700' },
  starsRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' },
  statusRibbon: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  statusRejected: { backgroundColor: colors.danger },
  statusText: { color: '#20242B', fontSize: fontSize.xs, fontWeight: '800' },
});
