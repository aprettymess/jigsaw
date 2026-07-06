import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '../../config/theme';
import { useAuthStore } from '../../state/useAuthStore';
import { formatCoins } from '../../utils/format';

/**
 * Cosmetic coin display (CLAUDE.md §9 — monetization is design-only in this
 * build; coins are earned on completion but there is no store to spend them).
 */
export function CoinBalance() {
  const coinBalance = useAuthStore((s) => s.profile.coinBalance);
  return (
    <View style={styles.chip}>
      <Text style={styles.coin}>{'●'}</Text>
      <Text style={styles.amount}>{formatCoins(coinBalance)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  coin: { color: colors.accent, fontSize: fontSize.sm },
  amount: { color: colors.text, fontSize: fontSize.sm, fontWeight: '700' },
});
