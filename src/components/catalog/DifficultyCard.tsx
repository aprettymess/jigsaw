import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { DIFFICULTY_LABELS } from '../../config/constants';
import { colors, fontSize, radius, spacing } from '../../config/theme';
import type { Difficulty, GridSpec, PuzzleProgress } from '../../types';
import { formatTime } from '../../utils/format';
import { StarRating } from '../common/StarRating';

interface Props {
  difficulty: Difficulty;
  grid: GridSpec;
  best: PuzzleProgress | undefined;
  selected: boolean;
  onPress: () => void;
}

/**
 * Shows the ACTUAL computed piece count for this image before the player
 * commits (it varies by aspect ratio — CLAUDE.md §3 Difficulty Picker).
 */
export function DifficultyCard({ difficulty, grid, best, selected, onPress }: Props) {
  return (
    <TouchableOpacity
      style={[styles.card, selected && styles.selected]}
      activeOpacity={0.8}
      onPress={onPress}
    >
      <Text style={styles.label}>{DIFFICULTY_LABELS[difficulty]}</Text>
      <Text style={styles.pieces}>{grid.pieceCount} pieces</Text>
      <View style={styles.bestRow}>
        <StarRating stars={best?.bestStars ?? 0} size={13} />
        <Text style={styles.bestTime}>
          {best?.bestTimeSeconds != null ? formatTime(best.bestTimeSeconds) : '--:--'}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  label: { color: colors.text, fontSize: fontSize.md, fontWeight: '800' },
  pieces: { color: colors.textDim, fontSize: fontSize.sm, textAlign: 'center' },
  bestRow: { alignItems: 'center', gap: 2 },
  bestTime: { color: colors.textDim, fontSize: fontSize.xs },
});
