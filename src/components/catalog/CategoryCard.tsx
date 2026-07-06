import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '../../config/theme';
import type { Category } from '../../types';
import { LockedOverlay } from './LockedOverlay';

interface Props {
  category: Category;
  completed: number;
  total: number;
  onPress: () => void;
}

export function CategoryCard({ category, completed, total, onPress }: Props) {
  const comingSoon = category.isComingSoon || total === 0;
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={onPress} disabled={comingSoon}>
      {category.thumbnailUrl ? (
        <Image source={{ uri: category.thumbnailUrl }} style={styles.thumb} resizeMode="cover" />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]} />
      )}
      <View style={styles.meta}>
        <Text style={styles.name} numberOfLines={1}>
          {category.name}
        </Text>
        <Text style={styles.progress}>{comingSoon ? '—' : `${completed}/${total} completed`}</Text>
      </View>
      {comingSoon && <LockedOverlay caption="Coming Soon" />}
      {!comingSoon && category.locked && (
        <LockedOverlay coinPrice={category.coinPrice} caption="Get This Collection" />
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
  thumbEmpty: { backgroundColor: colors.surfaceAlt },
  meta: { padding: spacing.sm + 2, gap: 2 },
  name: { color: colors.text, fontSize: fontSize.md, fontWeight: '700' },
  progress: { color: colors.textDim, fontSize: fontSize.xs },
});
